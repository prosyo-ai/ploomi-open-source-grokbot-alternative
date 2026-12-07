# Public host

Serve the Compose stack on a domain, behind a TLS reverse proxy you run on the same machine.

## Reverse proxy and HTTPS

1. Point an `A`/`AAAA` record such as `app.example.com` at the machine and allow inbound TCP 80 and
   443.
2. Run a reverse proxy that terminates TLS and forwards to the web service on `127.0.0.1:5173`.
   With Caddy, which gets the certificate itself:

   ```Caddyfile
   app.example.com {
   	reverse_proxy 127.0.0.1:5173
   }
   ```

3. Set the public origin in `.env`:

   ```env
   NODE_ENV=production
   PLOOMI_HOST=app.example.com
   BETTER_AUTH_URL=https://app.example.com
   WEB_ORIGIN=https://app.example.com
   API_URL=https://app.example.com
   ```

   `NODE_ENV=production` turns on the sign-in rate limiter and refuses placeholder secrets.
4. Recreate the stack from the repository root:

   ```bash
   docker compose --env-file .env -f infra/compose/docker-compose.yml up -d --build
   ```

Once your account exists, set `SIGNUPS_ENABLED=false` (or a `SIGNUP_ALLOWLIST`) so nobody else can
sign up ([accounts](./self-host-accounts.md)), and run the same command again.

The web service proxies `/api`, `/rpc` and the computer screen routes to the API, so use the one
HTTPS origin for all of them and expose nothing but the reverse proxy: not the API port `3100`,
Postgres or the supervisor. Behind a cookie-based login gate, exempt only `/novnc/session/*`: a
screen iframe can lack the outer cookie even after the user signs in.

Runtime, sandbox and revision details stay on the API port at `/internal/health`, which the web
service does not route:

```bash
docker compose --env-file .env -f infra/compose/docker-compose.yml exec api   node -e "fetch('http://127.0.0.1:3100/internal/health').then(r=>r.text()).then(console.log)"
```

It reports a `"revision"` only when the images were built with
`docker compose ... build --build-arg GIT_SHA="$(git rev-parse HEAD)"`.

## Client addresses

Sessions, logs, and security events carry the caller's address. The API believes a forwarded
header only when the TCP peer is in `TRUSTED_PROXIES` (IPs, CIDR ranges, or hostnames such as a
Compose service name). It reads that header (`CLIENT_IP_HEADER`, default `x-forwarded-for`) right
to left past trusted hops. Anyone else is the TCP peer, so a client cannot choose its own address.
Unset, `TRUSTED_PROXIES` in a container is `local-networks`: loopback and every network the API
has an interface on. Outside a container it is loopback only, since the host's networks can hold
direct clients. `none` trusts no proxy. In Compose those networks are the stack's own, which hold the web container and the network
gateway a reverse proxy on the Docker host connects from, so a host proxy that sets
`X-Forwarded-For` (Caddy does; nginx needs `proxy_set_header X-Forwarded-For
$proxy_add_x_forwarded_for`) is believed without configuration. Bot computers are never on those
networks, so they cannot choose an address. For any other layout, list every proxy between the
internet and the API. Sign-in rate limits count per
client address, so a proxy that is not believed makes every user share one limit.

Have your reverse proxy resolve the client first: take the TCP peer and overwrite
`X-Forwarded-For` with it, so a client cannot add its own entries. Behind a CDN, the proxy has to
trust the CDN's published ranges and read its client header instead (for Cloudflare,
`CF-Connecting-IP`).

## Other layouts

API and worker need always-on processes; serverless request handlers are not sufficient. Use a
Node.js version supported by the root `package.json`, Postgres 16 or newer and, by default, a
persistent `DATA_DIR` volume shared by API and worker, with encrypted off-host backups. Homes stay
on that volume unless they are kept in
[object storage](./self-host-storage.md#bot-homes-in-object-storage). With object storage set from
the first start, `DATA_DIR` is only per-process scratch, so replicas can each use their own
non-persistent directory, unless you run Docker computers: they mount their cached home from
`DATA_DIR/homes`, so the API and worker that start them must share that directory on the same
host. The [data directory](./self-host-storage.md#data-directory) lists what each path holds.

Use the same HTTPS origin for the web app, `/api`, and `/rpc`, and preserve the authenticated
screen proxy routes. Choose a [computer provider](./self-host-sandbox-providers.md#choosing-a-provider)
appropriate to the service's trust boundary. `SIGNUPS_ENABLED` and `SIGNUP_ALLOWLIST` apply from
the environment on every API start.
