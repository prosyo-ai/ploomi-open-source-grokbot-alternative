import { ORPCError } from "@orpc/server";
import type { TransactionalEmail } from "@ploomi/adapter-kit";
import { parsePluginSource, previewPluginInstall } from "@ploomi/adapters";
import {
  emailLocale,
  pluginSubmissionAdminEmail,
  pluginSubmissionReceivedEmail,
  pluginSubmissionReviewedEmail,
} from "@ploomi/auth";
import type {
  PluginMarketplaceEntry,
  PluginSubmission,
  PluginSubmissionReview,
  PluginSubmissionStatus,
} from "@ploomi/contracts";
import { PLUGIN_SUBMISSIONS_PATH, PluginSubmissionInputSchema } from "@ploomi/contracts";
import { ClientError, pluginCategory } from "@ploomi/core";
import type { PluginSubmission as PluginSubmissionRow, PrismaClient } from "@ploomi/db";
import type { Context } from "hono";
import { Hono } from "hono";
import { readBoundedBody } from "../http/http-body.js";
import { throttleKey, windowCounter } from "../http/window-counter.js";
import type { RouterDeps } from "../router.js";
import { assertMcpRemoteEndpoint } from "./mcp-servers.js";
import { rethrowUnlessPluginSourceFailed } from "./plugin-installs.js";

const PLUGIN_REGISTRY = "Ploomi";
const MAX_BODY_BYTES = 32 * 1024;
const HOUR_MS = 60 * 60_000;
const SUBMISSIONS_PER_IP_PER_HOUR = 10;
// Anyone can type any address, so one inbox gets at most a few confirmations a day.
const CONFIRMATIONS_PER_EMAIL_PER_DAY = 3;
// Submissions are public and each one mails every admin, so one operator inbox gets a bounded
// number of review notices a day. Past it the submission is still queued for review; only the
// mail is skipped, which keeps a flood from burying the operator's inbox.
const ADMIN_NOTICES_PER_EMAIL_PER_DAY = 20;

type EmailDeps = Pick<RouterDeps, "email" | "onEmailError">;
type SourceRef = ReturnType<typeof parsePluginSource>;

// The provider tracks the send, so shutdown drains it; requests do not wait on delivery.
function sendLater({ email, onEmailError }: EmailDeps, message: Promise<TransactionalEmail>) {
  if (email) void message.then((built) => email.send(built)).catch((e) => onEmailError?.(e));
}

function sourceString(ref: SourceRef, pin: string | undefined): string {
  return ref.gitUrl + (pin ? `@${pin}` : "") + (ref.subdir ? `#${ref.subdir}` : "");
}

function browseUrl(source: string): string {
  const ref = parsePluginSource(source);
  return ref.ref || ref.subdir
    ? `${ref.gitUrl}/tree/${ref.ref ?? "HEAD"}${ref.subdir ? `/${ref.subdir}` : ""}`
    : ref.gitUrl;
}

function pluginSubmissionDto(row: PluginSubmissionRow): PluginSubmission {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    website: row.website,
    logo: row.logo,
    source: row.source ? browseUrl(row.source) : null,
    description: row.description,
    testing: row.testing,
    status: row.status as PluginSubmissionStatus,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
  };
}

type Issue = { field: string; message: string };

const issuesOf = (error: { issues: Array<{ path: PropertyKey[]; message: string }> }): Issue[] =>
  error.issues.map((issue) => ({
    field: issue.path.map(String).join("."),
    message: issue.message,
  }));

/** A plugin is matched to its pending resubmissions by repository. */
function submissionData(body: unknown) {
  const parsed = PluginSubmissionInputSchema.safeParse(body);
  if (!parsed.success) return { issues: issuesOf(parsed.error) };
  const { tested: _tested, ...input } = parsed.data;
  try {
    const ref = parsePluginSource(input.source);
    if (new URL(ref.gitUrl).hostname !== "github.com")
      throw new Error("Use a public GitHub repository");
    const source = sourceString(ref, ref.ref);
    return {
      match: { source },
      data: { ...input, source, website: input.website ?? null },
    };
  } catch (error) {
    return { issues: [{ field: "source", message: (error as Error).message }] };
  }
}

export function pluginSubmissionRoutes(
  deps: EmailDeps & {
    prisma: PrismaClient;
    adminEmails: readonly string[];
    webOrigin: string;
    clientIp: (c: Context) => string | undefined;
  },
) {
  const app = new Hono();
  const submissions = windowCounter(HOUR_MS);
  const confirmations = windowCounter(24 * HOUR_MS);
  const adminNotices = windowCounter(24 * HOUR_MS);
  const notifyAdmins = (row: PluginSubmissionRow) => {
    const reviewUrl = new URL("/admin/plugins", deps.webOrigin).href;
    for (const admin of deps.adminEmails) {
      if (adminNotices(admin.trim().toLowerCase()) > ADMIN_NOTICES_PER_EMAIL_PER_DAY) continue;
      sendLater(deps, pluginSubmissionAdminEmail(admin, row, reviewUrl));
    }
  };

  app.post(PLUGIN_SUBMISSIONS_PATH, async (c) => {
    if (submissions(throttleKey(deps.clientIp(c))) > SUBMISSIONS_PER_IP_PER_HOUR) {
      return c.json({ error: "Too many submissions. Try again later." }, 429, {
        "retry-after": String(HOUR_MS / 1000),
      });
    }
    const text = await readBoundedBody(c.req.raw, MAX_BODY_BYTES);
    if (text === null) return c.json({ error: "Submission is too large" }, 413);
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return c.json({ error: "Send the submission as JSON" }, 400);
    }
    const submission = submissionData(body);
    if (submission.issues) {
      return c.json({ error: "Invalid submission", issues: submission.issues }, 400);
    }
    const email = submission.data.email.toLowerCase();
    const data = { ...submission.data, email };
    const waiting = ["pending"];
    // The same author resubmitting while it waits updates theirs; anyone else's is kept apart.
    const pending = await deps.prisma.pluginSubmission.findFirst({
      where: { ...submission.match, email, status: { in: waiting } },
      select: { id: true },
    });
    // A submission reviewed since the lookup keeps what the admin saw; this becomes a new one.
    const updated =
      pending &&
      (
        await deps.prisma.pluginSubmission.updateMany({
          where: { id: pending.id, status: { in: waiting } },
          data,
        })
      ).count > 0;
    const row = updated
      ? await deps.prisma.pluginSubmission.findUniqueOrThrow({ where: { id: pending.id } })
      : await deps.prisma.pluginSubmission.create({ data });
    if (confirmations(email) <= CONFIRMATIONS_PER_EMAIL_PER_DAY) {
      sendLater(deps, pluginSubmissionReceivedEmail(email, emailLocale(null, c.req.raw.headers)));
    }
    if (!updated) notifyAdmins(row);
    return c.json({ id: row.id, status: row.status }, updated ? 200 : 201);
  });

  return app;
}

export async function listPluginSubmissions(
  prisma: PrismaClient,
  status: PluginSubmissionStatus,
): Promise<PluginSubmission[]> {
  const rows = await prisma.pluginSubmission.findMany({
    where: { status },
    orderBy: { createdAt: status === "pending" ? "asc" : "desc" },
    take: 200,
  });
  return rows.map(pluginSubmissionDto);
}

export async function reviewPluginSubmission(
  deps: EmailDeps & Pick<RouterDeps, "prisma" | "pluginRepoFetcher" | "remoteConnectors" | "env">,
  input: PluginSubmissionReview,
  signal?: AbortSignal,
): Promise<PluginSubmission> {
  const row = await deps.prisma.pluginSubmission.findUnique({ where: { id: input.id } });
  if (!row) throw new ORPCError("NOT_FOUND", { message: "Submission not found" });
  if (row.status !== "pending") throw new ORPCError("CONFLICT", { message: "Already reviewed" });
  let listing = {};
  if (input.decision === "approve" && row.source) {
    // Approval lists the commit that was checked, the same way the other registries pin theirs.
    const preview = await previewPluginInstall({
      source: row.source,
      signal,
      fetcher: deps.pluginRepoFetcher,
    }).catch((error) => {
      rethrowUnlessPluginSourceFailed(error, signal);
      throw new ClientError(
        "BAD_REQUEST",
        "Could not preview a supported plugin from this repository",
      );
    });
    for (const server of preview.mcpServers) await assertMcpRemoteEndpoint(server.endpoint, deps);
    if (preview.skipped.some((part) => part.kind !== "unsupported_field")) {
      throw new ORPCError("BAD_REQUEST", { message: "This plugin would only install in part" });
    }
    if (!preview.skills.length && !preview.mcpServers.length) {
      throw new ORPCError("BAD_REQUEST", { message: "This plugin has no skills or MCP servers" });
    }
    listing = {
      pinnedSource: sourceString(preview.source, preview.resolvedSha),
      hasConnector: preview.mcpServers.length > 0,
      skillCount: preview.skills.length,
    };
  }
  const status = input.decision === "approve" ? "approved" : "rejected";
  const reason = input.decision === "reject" ? input.reason : null;
  // During the preview another admin may decide or the author may resubmit; only the reviewed
  // version is decided, once.
  const decided = await deps.prisma.pluginSubmission.updateMany({
    where: { id: row.id, status: "pending", updatedAt: row.updatedAt },
    data: { ...listing, status, reason, reviewedAt: new Date() },
  });
  if (decided.count === 0)
    throw new ORPCError("CONFLICT", { message: "Changed or already reviewed. Reload to see it." });
  // The decision is saved: the author's language (English without an account) only shapes the email.
  sendLater(
    deps,
    deps.prisma.user
      .findUnique({ where: { email: row.email }, select: { locale: true } })
      .catch(() => null)
      .then((author) =>
        pluginSubmissionReviewedEmail(
          { email: row.email, name: row.name, status, reason },
          emailLocale(author?.locale),
        ),
      ),
  );
  return pluginSubmissionDto(
    await deps.prisma.pluginSubmission.findUniqueOrThrow({ where: { id: row.id } }),
  );
}

/** Newest approval per repository and folder. */
export async function approvedPluginEntries(
  prisma: PrismaClient,
): Promise<PluginMarketplaceEntry[]> {
  const rows = await prisma.pluginSubmission.findMany({
    where: { status: "approved", pinnedSource: { not: null } },
    orderBy: { reviewedAt: "desc" },
  });
  const listed = new Set<string>();
  return rows.flatMap((row) => {
    const source = row.pinnedSource!;
    const installedSource = sourceString(parsePluginSource(source), undefined);
    if (listed.has(installedSource)) return [];
    listed.add(installedSource);
    const name = row.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    return [
      {
        id: `${PLUGIN_REGISTRY}:${source}`,
        name,
        displayName: row.name,
        description: row.description,
        keywords: [],
        category: pluginCategory({ name, category: null }),
        logo: row.logo,
        homepage: row.website,
        domains: [],
        registry: PLUGIN_REGISTRY,
        source,
        installedSource,
        hasConnector: row.hasConnector,
        skillCount: row.skillCount,
      },
    ];
  });
}
