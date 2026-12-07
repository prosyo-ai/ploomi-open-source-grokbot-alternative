import { AgentSkillFileInput } from "@ploomi/contracts";
import { deadlineSignal, parseSkillMd, retry } from "@ploomi/core";
import type { PluginTextReader } from "../plugin-connectors.js";
import {
  isTransientFetchError,
  MAX_SKILL_FILES,
  MAX_SKILL_FILES_BYTES,
  parsePluginDirectory,
  readPublicPluginText,
} from "../plugin-connectors.js";
import {
  isAgentSkillResourcePath,
  ownedBySkill,
  referencedSkillResources,
  skillFolder,
} from "../plugin-skill-resources.js";
import type { DirectorySkill, SkillDirectorySource } from "./skill-directory-source.js";
import { permissiveLicense } from "./skill-license.js";

/** A public repository that keeps each skill in a folder with a SKILL.md. */
export type SkillRepository = {
  id: string;
  label: string;
  homepage: string;
  /** The repository's https://github.com address. */
  repository: string;
  /** Folders that hold skills; every SKILL.md below one, at any depth, is a skill. */
  roots: string[];
};

/** Part of each revision, so a change to how skills are read reads every source again. */
const READER_VERSION = 1;
const MAX_SKILLS = 2_000;
const MAX_TREE_BYTES = 16_000_000;
const MAX_FILE_BYTES = 100_000;
const MAX_LICENSE_BYTES = 64_000;
const CONCURRENCY = 8;
const SOURCE_TIMEOUT_MS = 15 * 60_000;
const LICENSE_FILE = /^(?:licen[cs]e|copying)(?:\.(?:md|txt))?$/i;
const FULL_SHA = /^[a-f0-9]{40}$/;
// Text a skill keeps may hold tabs and line breaks, and no other control characters.
const CONTROL = /(?![\t\n\r])[\p{Cc}\p{Cs}]/u;

type Commit = { sha?: unknown; commit?: { tree?: { sha?: unknown } } };
type TreeEntry = { path?: unknown; type?: unknown; mode?: unknown; size?: unknown };
type License = { id: string; path: string; text: string };

function isMissing(error: unknown): boolean {
  return error instanceof Error && error.message === "Request failed: HTTP 404";
}

function parentOf(path: string): string {
  return path.slice(0, Math.max(0, path.lastIndexOf("/")));
}

function encodedPath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

/**
 * A collection read from a public repository: the skills under its roots that carry a permissive
 * license, in their own folder or the nearest one above, with the text files their SKILL.md refers
 * to. A skill the import path would refuse, or one past the limits of a skill in an account, is
 * left out. Nothing it reads is run.
 */
export function repositorySkillSource(
  repo: SkillRepository,
  read: PluginTextReader = readPublicPluginText,
): SkillDirectorySource {
  const repoPath = new URL(repo.repository).pathname.replace(/\/$/, "");
  return {
    id: repo.id,
    label: repo.label,
    homepage: repo.homepage,
    async fetch(state, signal) {
      const deadline = deadlineSignal(SOURCE_TIMEOUT_MS, signal);
      const text = (url: string, maxBytes: number) =>
        retry(() => read(url, maxBytes, deadline), {
          attempts: 3,
          signal: deadline,
          retryable: isTransientFetchError,
        });
      const [commit] = JSON.parse(
        await text(`https://api.github.com/repos${repoPath}/commits?per_page=1`, 512_000),
      ) as Commit[];
      const sha = commit?.sha;
      const treeSha = commit?.commit?.tree?.sha;
      if (typeof sha !== "string" || !FULL_SHA.test(sha))
        throw new Error("Could not resolve the collection's commit");
      if (typeof treeSha !== "string" || !FULL_SHA.test(treeSha))
        throw new Error("Could not resolve the collection's tree");
      const revision = `${READER_VERSION}:${sha}:${repo.roots.join(",")}`;
      if (state.revision === revision) return { kind: "unchanged" };

      const tree = JSON.parse(
        await text(
          `https://api.github.com/repos${repoPath}/git/trees/${treeSha}?recursive=1`,
          MAX_TREE_BYTES,
        ),
      ) as { truncated?: boolean; tree?: TreeEntry[] };
      if (tree.truncated || !Array.isArray(tree.tree))
        throw new Error("The collection's file list is incomplete");
      // Links and submodules are never followed.
      const sizes = new Map<string, number>();
      for (const entry of tree.tree) {
        if (typeof entry.path === "string" && entry.type === "blob" && entry.mode !== "120000")
          sizes.set(entry.path, typeof entry.size === "number" ? entry.size : 0);
      }
      const paths = [...sizes.keys()].sort();
      const documents = paths.filter(
        (path) =>
          path.endsWith("/SKILL.md") && repo.roots.some((root) => path.startsWith(`${root}/`)),
      );
      if (documents.length > MAX_SKILLS) throw new Error("The collection has too many skills");
      const documentSet = new Set(documents);
      const licenseFiles = new Map<string, string>();
      for (const path of paths) {
        const dir = parentOf(path);
        if (LICENSE_FILE.test(path.slice(dir ? dir.length + 1 : 0)) && !licenseFiles.has(dir))
          licenseFiles.set(dir, path);
      }
      const fileUrl = (path: string) =>
        `https://raw.githubusercontent.com${repoPath}/${sha}/${encodedPath(path)}`;

      const licenses = new Map<string, Promise<License | null>>();
      /** The license nearest a folder: its own, else that of the closest folder above with one. */
      function licenseFor(folder: string): Promise<License | null> {
        let dir = folder;
        while (!licenseFiles.has(dir) && dir) dir = parentOf(dir);
        const path = licenseFiles.get(dir);
        if (!path) return Promise.resolve(null);
        let license = licenses.get(path);
        if (!license) {
          license = (async () => {
            if ((sizes.get(path) ?? 0) > MAX_LICENSE_BYTES) return null;
            const body = await text(fileUrl(path), MAX_LICENSE_BYTES);
            const id = permissiveLicense(body);
            return id ? { id, path, text: body } : null;
          })();
          licenses.set(path, license);
        }
        return license;
      }

      async function readFiles(files: string[]): Promise<string[] | null> {
        const contents: string[] = [];
        try {
          for (const file of files) contents.push(await text(fileUrl(file), MAX_FILE_BYTES));
        } catch (error) {
          if (isMissing(error)) return null;
          throw error;
        }
        return contents;
      }

      async function readSkill(document: string): Promise<DirectorySkill | null> {
        const folder = skillFolder(document);
        const path = folder.slice(0, -1);
        if ((sizes.get(document) ?? 0) > MAX_FILE_BYTES) return null;
        const license = await licenseFor(path);
        if (!license) return null;
        const [content] = (await readFiles([document])) ?? [];
        const parsedDocument = content === undefined ? null : parseSkillMd(content);
        if (!content || !parsedDocument || "error" in parsedDocument || CONTROL.test(content))
          return null;
        const siblings = paths
          .filter((candidate) => ownedBySkill(candidate, document, documentSet))
          .map((candidate) => candidate.slice(folder.length));
        const licensePath = license.path.startsWith(folder)
          ? license.path.slice(folder.length)
          : "LICENSE.txt";
        const wanted = referencedSkillResources(parsedDocument.body, siblings).filter(
          (file) => file !== licensePath,
        );
        const sizeOf = (file: string) => sizes.get(`${folder}${file}`) ?? 0;
        if (
          wanted.length + 1 > MAX_SKILL_FILES ||
          wanted.some((file) => !isAgentSkillResourcePath(file) || sizeOf(file) > MAX_FILE_BYTES) ||
          wanted.reduce((sum, file) => sum + sizeOf(file), Buffer.byteLength(license.text)) >
            MAX_SKILL_FILES_BYTES
        )
          return null;
        const contents = await readFiles(wanted.map((file) => `${folder}${file}`));
        if (!contents) return null;
        const files = [
          ...wanted.map((file, index) => ({ path: file, content: contents[index]! })),
          { path: licensePath, content: license.text },
        ];
        if (files.some((file) => !AgentSkillFileInput.safeParse(file).success)) return null;
        let skill: ReturnType<typeof parsePluginDirectory>["skills"];
        try {
          // The checks an import makes, so the directory never offers a skill it would refuse.
          skill = parsePluginDirectory({
            files: [{ path: "SKILL.md", content }, ...files],
            resolvedSha: sha as string,
          }).skills;
        } catch {
          return null;
        }
        if (skill.length !== 1) return null;
        return {
          path,
          name: skill[0]!.name,
          description: skill[0]!.description.replace(/\s+/g, " ").trim(),
          content,
          files: Object.fromEntries(files.map((file) => [file.path, file.content])),
          license: license.id,
          url: `https://github.com${repoPath}/tree/${sha}/${encodedPath(path)}`,
        };
      }

      const skills: DirectorySkill[] = [];
      const queue = [...documents];
      await Promise.all(
        Array.from({ length: CONCURRENCY }, async () => {
          for (let document = queue.shift(); document; document = queue.shift()) {
            const skill = await readSkill(document);
            if (skill) skills.push(skill);
          }
        }),
      );
      return {
        kind: "full",
        revision,
        skills: skills.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)),
      };
    },
  };
}
