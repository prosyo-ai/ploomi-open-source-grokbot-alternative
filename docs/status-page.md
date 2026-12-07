# Status page

Ploomi serves its own public status page: whether each part of the server works now and its uptime
over the last 90 days. It needs no sign-in and loads none of the app.

## Where it lives

- `/status.html` on the app's own address always works.
- `PLOOMI_STATUS_HOST=status.example.com`, set on the web service, makes the web server accept
  requests for that name as well as `PLOOMI_HOST`, for a reverse proxy that serves the status page
  on its own host. `infra/compose/docker-compose.yml` does not pass it to the web service, so add
  it to that service's `environment` in a `docker-compose.override.yml`.
- The data is public JSON at `GET /api/status` (cached for 15 seconds), for anything else that wants
  to show it.

The page reads the status when it opens and again whenever its tab comes back into view.

## What is checked

The worker checks every minute, as one queued job (`status.probe`) that schedules the next round
when it finishes, so only one worker checks at a time however many run. A worker that starts
schedules the first round, keeping one already queued.

| Component       | Check                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------- |
| Web app         | `GET /` on the public address (`WEB_ORIGIN`) answers.                                                   |
| API             | `GET /health` on the public address answers.                                                            |
| Database        | `SELECT 1` answers.                                                                                     |
| Background jobs | The check itself runs as a job. More than 25 jobs left waiting five minutes past due shows it degraded. |
| Email           | The mail server accepts a connection (SMTP only), at most every 10 minutes.                             |
| Bot computers   | The computer provider's own health check, for a provider that declares one (Docker computers do).       |

A check slower than 3 seconds shows the component degraded; one that fails or takes 10 seconds
shows an outage. A component appears once it has been checked, so a server without email never
lists it.

If no check has run for five minutes, background jobs show an outage, and the minutes no check ran
count as down when checks resume.

## Uptime

Each day keeps how many checks ran, how many found the component degraded, and how many found it
down. Uptime is the share of checks that did not find it down; degraded counts as up. A day is red
when more than 5% of its checks were down, amber when any check was down or degraded, and grey when
nothing was checked.

## Settings

| Variable             | Where | Meaning                                                                       |
| -------------------- | ----- | ----------------------------------------------------------------------------- |
| `PLOOMI_STATUS_HOST` | web   | An extra host name the web server accepts, for serving the status page on it. |

Checks reach the web app and API through `WEB_ORIGIN`, the way people do, so the worker must be able
to reach that address.
