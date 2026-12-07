# Self-hosting on restricted networks

The Compose stack builds its images from your checkout, so the first build downloads base
images from Docker Hub, npm packages, Debian packages and a few release binaries for the computer
image. Use a mirror you control when those sources are unreachable. These settings change
downloads only; model and remote computer providers still need network access.

| Failure                                      | Setting or action                                                           |
| -------------------------------------------- | --------------------------------------------------------------------------- |
| Cannot clone the repository                  | Clone from a Git mirror you control, or copy a checkout                     |
| Cannot pull Postgres, busybox or Tailscale   | `POSTGRES_IMAGE`, `BUSYBOX_IMAGE`, `TAILSCALE_IMAGE`, or `registry-mirrors` |
| Cannot pull base images during the build     | Docker daemon `registry-mirrors`                                            |
| The build cannot reach npm, Debian or GitHub | Build on a machine that can, then copy the images (below)                   |

## Container images

Set image overrides in `.env`. For mirrored Postgres or busybox, use
[digest-verified startup](#digest-verified-hub-mirror-startup) below:

```env
POSTGRES_IMAGE=registry.example.com/library/postgres@sha256:<trusted-postgres-digest>
BUSYBOX_IMAGE=registry.example.com/library/busybox@sha256:<trusted-busybox-digest>
```

For Docker Hub images, including the base images the build starts from, you can instead merge
`registry-mirrors` into the Docker daemon's existing JSON configuration, then restart Docker:

```json
{
  "registry-mirrors": ["https://mirror.example.com"]
}
```

## Building elsewhere

When the build itself cannot reach its package sources, build the images on a machine that can,
from the same commit and the same checkout path (or the same `COMPOSE_PROJECT_NAME`), so the image
names match:

```bash
docker compose --env-file .env -f infra/compose/docker-compose.yml build
```

Move the images with `docker save` and `docker load`, then start the stack on the restricted host
without building or pulling:

```bash
docker compose --env-file .env -f infra/compose/docker-compose.yml up -d --no-build --pull never
```

## Digest-verified Hub mirror startup

Treat a mirror as a transport, not as the source of truth. Obtain the expected `postgres:18` and
`busybox:1` digests from a trusted upstream or an out-of-band trusted workstation. Put the digest in
each mirrored image reference, then pull, compare the local repository digests, and start without
pulling again.

On Linux Docker Engine with the iptables firewall backend, first run
`sudo bash infra/compose/restrict-computer-egress.sh` from the repository root to install the host
rules for bot computers without starting containers.

After it succeeds, set `SANDBOX_COMPUTER_EGRESS=restricted` in `.env` and make sure the shell does
not override it with another value. The supervisor then refuses to start computers if it cannot
verify the rules, rather than falling back to open egress. Docker Desktop, rootless Docker and the
nftables backend cannot use these rules; use a supported host if you need this isolation. Choosing
`SANDBOX_COMPUTER_EGRESS=open` instead lets computers reach the host, LAN and cloud metadata. Do not
rely on the default `auto` for isolation: it can use open egress when rules are absent. See
[restricted computer egress](./self-host-docker-computers.md#restricted-computer-egress) for older
Docker and custom DNS requirements.

Replace every example value below before running it from the repository root:

```bash
(
set -euo pipefail

export POSTGRES_IMAGE='registry.example.com/library/postgres@sha256:<trusted-postgres-digest>'
export BUSYBOX_IMAGE='registry.example.com/library/busybox@sha256:<trusted-busybox-digest>'

docker compose --env-file .env -f infra/compose/docker-compose.yml pull postgres data-init

for image_ref in "$POSTGRES_IMAGE" "$BUSYBOX_IMAGE"; do
  expected_digest="${image_ref##*@}"
  docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$image_ref" |
    awk -F@ -v expected="$expected_digest" '$2 == expected { found=1 } END { exit !found }' || {
      echo "digest verification failed for $image_ref" >&2
      exit 1
    }
done

docker compose up --help | grep -- '--pull' >/dev/null || {
  echo 'Docker Compose with up --pull is required for verified no-repull startup.' >&2
  exit 1
}
docker compose --env-file .env -f infra/compose/docker-compose.yml up -d --build --pull never
)
```

This sequence fails before startup if pulling or inspection fails, or either image lacks the expected
digest. Save the same `POSTGRES_IMAGE` and `BUSYBOX_IMAGE` references in `.env` for later
restarts; the exports above apply only to this startup. Do not replace them with mutable mirror
tags.

Once downloads work, continue with [self-hosting](./self-host.md). For hosts without external
provider access, use local Docker computers and an operator-controlled model endpoint; see
[local models](./self-host-models.md#local-models).
