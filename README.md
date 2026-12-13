<div align="center">

<img src="docs/images/logo.svg" width="72" height="72" alt="Linkify logo">

# Linkify

**Short links on your own domain. Change where they go without reprinting a QR code.**

Linkify is a self-hosted link manager. Publish social pages, share files privately and measure campaigns from the same dashboard.<br>
When a team depends on a link, give it an owner, test new destinations and review changes before they go live.

[![CI](https://github.com/kanishka-sahoo/linkify/actions/workflows/ci.yml/badge.svg)](https://github.com/kanishka-sahoo/linkify/actions/workflows/ci.yml)

[Quick start](#quick-start) · [Roadmap](docs/product-roadmap.md) · [Features](#features) · [Link in bio](#link-in-bio) · [Workspaces](#workspaces) · [Upgrading](#upgrading-an-existing-installation) · [Deploy](#deploying-to-vercel) · [REST API](#rest-api) · [MCP server](#mcp-server)

<br>

<img src="docs/images/hero.webp" alt="The Linkify dashboard: a paste-to-shorten bar, 30-day click summary, and a table of links with trends, click counts and tags" width="100%">

</div>

<br>

## Features

Use **Links** in the header to create, edit and manage links. Choose **Tools** for publishing, monitoring, campaigns and automation. Both follow the workspace selected at the top left. Personal accounts can send one-time shares. Teams can set up internal shortcuts. You can keep using the basic shortener without configuring any of these tools.

<img src="docs/images/tools.webp" alt="Tools grouped by publishing, link management, measurement and customization" width="100%">


### Shorten in one step

Paste a URL and press <kbd>Enter</kbd>. The short link is ready to copy or turn into a QR code right away. Open **Options** when you need a custom code, a campaign, a schedule, a click limit, a password or tags.

<img src="docs/images/create.webp" alt="A freshly shortened link with Copy link and QR code buttons above the links table" width="100%">

### Link in bio

Share one address such as `https://go.example.com/bio/kira` on Instagram, TikTok, YouTube or a business card. Visitors can open your published page without a Linkify account.

<img src="docs/images/profiles.webp" alt="The same mobile profile in Iris, Lagoon and Midnight, with buttons for videos, a playlist, Instagram, a newsletter and bookings" width="100%">

1. Choose **Tools → Link in bio** and select a page or **New page**. Organization owners and administrators can open the same editor from their workspace’s **Tools**.
2. Add up to 20 blocks. Combine headings, photos, links, YouTube or Spotify embeds and a newsletter or contact form. Drag blocks or use the arrow buttons to reorder them.
3. Preview scheduled blocks, choose a theme and publish. **Save draft** keeps later edits private. Restore an earlier publication to the editor before publishing it again.

<img src="docs/images/bio.webp" alt="Bio editor with publishing history, domain settings, a custom theme and live preview" width="100%">

Unpublish before changing a handle. Managed buttons follow the current short code. Direct addresses are visible to visitors, so keep invitation tokens and private URLs off public pages.

### Secure shares

Bundle a note, links and attachments. Set an expiry, maximum reveals and optional password or verified email restriction. Browser encryption keeps the key in the URL fragment. Keep a copy of the complete URL. A lost key cannot be recovered.

<img src="docs/images/sharing.webp" alt="Secure share composer with attachments, expiry, usage limits, password and recipient controls" width="100%">

### Campaigns and website analytics

Give a campaign its own URL, schedule the launch and split traffic between two managed links. Compare visits, conversions and revenue, then publish a seven-day report with just the aggregate counts. Website analytics is a separate opt-in tool for verified sites.

<img src="docs/images/campaign.webp" alt="A newsletter campaign with a traffic split, conversion counts, spend and revenue" width="100%">

### Internal shortcuts and workflows

Give a team a shortcut such as `/go/handbook` or `/go/ticket/42`. Access follows membership and the underlying link’s permissions. **Link health** shows stale links, duplicates and managed references. **Workflows** turns events into notifications, handover requests or proposals that follow the existing review process.

See the [tools guide](docs/tools.md) for deployment settings, integration setup, privacy, limits and verification status.

### See where clicks come from

Every link has its own analytics: clicks and unique visitors over 7, 30 or 90 days or a year, compared with the previous period. Countries, referrers, browsers, operating systems and devices are broken down underneath, and bots are counted separately so they don't inflate the numbers. A raw click log is one tab away.

<img src="docs/images/analytics.webp" alt="Link analytics with a daily chart, click totals, countries and referrers" width="100%">

### Keyboard first

Press <kbd>Ctrl</kbd> <kbd>K</kbd> (or <kbd>⌘</kbd> <kbd>K</kbd>) to jump to any link or action. Titles edit inline, pausing a link can be undone, and the traffic chart can be inspected with the arrow keys.

<img src="docs/images/commands.webp" alt="The command menu listing actions such as New link and Import links, followed by matching short links" width="100%">

| Shortcut | Action |
| --- | --- |
| <kbd>Ctrl</kbd> <kbd>K</kbd> / <kbd>⌘</kbd> <kbd>K</kbd> | Search links and commands |
| <kbd>/</kbd> | Focus link search |
| <kbd>N</kbd> | Open the new link editor |
| <kbd>←</kbd> <kbd>→</kbd> | Inspect daily values when the traffic chart has focus |

### QR codes for print

Download a quick PNG from any link, or choose **Customize in QR Studio** to create branded codes. QR Studio is optional and starts off for personal accounts and workspaces.

<img src="docs/images/qr.webp" alt="A QR code dialog for /handbook with colour choices and a Download PNG button" width="100%">

Open **Tools → QR Studio** or enable it under **Features** in a shared workspace. Add logos, gradients, frames and captions. Export PNG, SVG or print-sized PDF files. Generate Wi-Fi, contact, calendar, payment, location and URL codes in your browser, or download a CSV batch as a ZIP.

<img src="docs/images/qr-studio.webp" alt="QR Studio with ink and gradient colours, a caption, print dimensions and a preview for the team handbook" width="100%">

Register a print run to give each location its own stable URL. **Inventory** flags changed destinations, records verification and lets you retire individual codes. QR visits count uses of a placement URL, including forwarded copies. See the [QR Studio guide](docs/qr-studio.md) for permissions, privacy and printing checks.

### Manage accounts and guest access

Instance administrators create accounts, manage personal links and can take over links when someone leaves. A read-only guest account can view analytics for selected owners. Organization links have their own permissions, even for instance administrators.

<img src="docs/images/users.webp" alt="Instance administration with user filters, search, a two-factor warning and account roles" width="100%">

### Security you can see

Passwords, TOTP two-factor and passkeys. Sessions, connected apps and API keys are listed in one place with clear ways to revoke them. Keys about to expire and failed sign-ins are flagged in the navigation, and security events read in plain language. Administrators must turn on two-factor before they can manage anything.

<img src="docs/images/settings.webp" alt="Account settings with security controls, sessions, connected apps, API keys and activity" width="100%">

### On your phone, in light and dark

The dashboard adapts to phone screens. Dark mode follows your system or a toggle.

<img src="docs/images/mobile.webp" alt="Mobile links list, grouped tools and dark-mode link analytics" width="100%">

<img src="docs/images/dark.webp" alt="Link analytics in dark mode" width="100%">

### Also included

<table>
<tr>
<td width="50%" valign="top">

**Link lifecycle.** Pause links, schedule when they start, expire them, cap clicks, and send inactive traffic to a fallback URL.

**Password protection.** Visitors enter a password before they're redirected. Five wrong guesses per link and IP lock that IP out for 15 minutes.

**Campaigns.** Duplicate links, compose UTM parameters, and save campaign presets in the browser.

**Tags and bulk edits.** Up to 10 tags per link, tag filters, CSV import and export, and bulk lifecycle, tag and ownership changes.

</td>
<td width="50%" valign="top">

**Privacy mode.** Per link, skip storing raw IP, city and user agent. Unique visitors are counted with a keyed hash.

**REST API.** Choose a workspace and grant an expiring key read, write or analytics access. Link creation is capped at 30 per hour per user.

**MCP server.** AI assistants such as Claude, ChatGPT, Claude Code and Cursor can create, edit, pause and delete links and read analytics. Connect by signing in with OAuth, or with an API key.

**Private by default.** Destination icons are bundled, QR codes are generated locally, and external destination checks and webhook delivery are opt-in.

</td>
</tr>
</table>

## Workspaces

Start in **Personal** to shorten URLs, create QR codes and view your own analytics. No organization or background worker is required. Select **Tools → History & monitoring** to inspect a link or **Tools → Workflows** to automate tasks.

### Share an internal link

Suppose everyone needs `/oncall`, but only Engineering should change where it goes.

1. Enable two-factor authentication in **Account settings**. Open **Personal → Start or join a team** and start Engineering. Linkify creates a shared workspace and its first team together. Your personal links stay separate.
2. Invite colleagues under **People**. New members join the team as viewers. Assign editor or lead roles to the people who maintain `/oncall`.
3. Create `/oncall` in Engineering with the members audience. To make it searchable, enable **Link directory** under **Features** and list the link.
4. When another group needs its own editors, enable **Multiple teams**, then add that group under **People & teams**. You can rename the workspace under **Features**. Enable **Org chart** independently to show reporting lines without changing permissions.

Workspace owners can also enable analytics, developer integrations and [enterprise sign-in](docs/operations.md). Instance administrators can manage accounts, review organizations and control new workspace creation from the account menu under **Instance administration**.

Opening a link and editing it are separate permissions. Anyone who follows a redirect can see the final URL, so protect sensitive content at the destination too. The [workspace guide](docs/workspaces.md) explains grants, access reviews and offboarding.

### Change a printed link safely

Imagine `/guide` is printed in 5,000 manuals. Register the print run on the link, then open **Routing, drafts & automation** when the guide moves.

1. Check the recorded placements and references. Scans can miss sources, especially offline copies.
2. Enter the new destination and simulate a mobile or desktop visit. Compare the draft with an earlier revision without adding clicks.
3. Save a draft. For a protected link, another manager must review and approve it. Publish immediately or schedule a UTC time.
4. If the destination is wrong, roll back the change. The short code and printed QR code stay the same. If someone has edited the link since publication, review the newer revision first.

### Optional tools

| Goal | Where to start |
| --- | --- |
| Manage a large directory | [Bulk invitations, custom roles, SCIM and OIDC](docs/operations.md) or [SAML and domain verification](docs/controlled-changes.md#identity-domains-and-cleanup) |
| Catch broken links | [Health checks and failover](docs/workspaces.md) and [one-time workflows](docs/controlled-changes.md#automations) for alerts, reassignment or proposed changes |
| Manage links from a repository | [Versioned manifests and CLI](docs/operations.md#links-as-code), [Terraform and MCP proposals](docs/controlled-changes.md#mcp-and-terraform) |
| Prepare for downtime | [Portable exports and signed snapshots](docs/controlled-changes.md#offline-recovery) for eligible public links, plus [encrypted database backups](docs/operations.md) for a full restore |

## Quick start

Use Node.js 24 and PostgreSQL 15 or newer. [Neon](https://neon.tech) is one hosted option.

```bash
git clone https://github.com/kanishka-sahoo/linkify.git
cd linkify
npm ci
cp .env.example .env   # then fill it in, see below
npm run db:migrate
npm run dev
```

Open `http://localhost:3000`. You'll be sent to `/setup`. Enter your `SETUP_SECRET` to create the owner account; registration then closes for good (enforced atomically in the database). The owner sets up two-factor in **Account settings** before managing links or users. Accounts an administrator creates must replace their temporary password at first sign-in.

### Configuration

| Variable | Required | Description |
| --- | :---: | --- |
| `DATABASE_URL` | ✓ | Postgres connection string |
| `BETTER_AUTH_SECRET` | ✓ | Long random string for signing sessions |
| `BETTER_AUTH_URL` | ✓ | The app's URL (`http://localhost:3000` locally) |
| `APP_BASE_URL` | ✓ | Public base used to build short URLs and QR codes, no trailing slash |
| `SETUP_SECRET` | ✓ | At least 32 random characters; needed once to create the first account |
| `CRON_SECRET` | ✓ | At least 32 random characters for cleanup and monitoring jobs |
| `TRUSTED_IP_HEADER` | | Header your proxy sets with the client IP (default `x-real-ip`, which Vercel sets) |
| `ANALYTICS_HASH_SECRET` | | Separate HMAC secret for unique-visitor counting; defaults to `BETTER_AUTH_SECRET` |
| `PASSKEY_RP_NAME` | | Name shown in passkey prompts (default `Linkify`) |
| `ANALYTICS_RETENTION_DAYS` | | Days of raw click data to keep (default 90) |
| `AUDIT_RETENTION_DAYS` | | Days of security events to keep (default 365) |

Keep `SETUP_SECRET`, `BETTER_AUTH_SECRET` and `CRON_SECRET` distinct. Set `LINKIFY_ORGANIZATIONS=off` to prevent new organization creation while keeping existing workspaces available. See [.env.example](.env.example) for optional identity, routing and archive settings.

### Database migrations

Migrations live in `drizzle/` and are committed. To change the schema, edit `src/lib/schema.ts`, run `npm run db:generate` to emit a migration, apply it with `npm run db:migrate`, and commit both. Use migrations for development databases too. A schema push alone omits the membership view, access functions and revision triggers.

### Upgrading an existing installation

Back up PostgreSQL 15 or newer and verify that you can restore it. Migration [0017](drizzle/0017_workspace_growth.sql) keeps existing organizations in multi-team mode and preserves their identity configuration. Migration [0018](drizzle/0018_bio_pages.sql) adds personal bio pages. Migration [0019](drizzle/0019_studio.sql) adds optional QR Studio, print inventory and resource events. [0020](drizzle/0020_platform.sql) gives existing pages stable IDs and preserves drafts and publications. [0021](drizzle/0021_tool_jobs.sql) adds share cleanup and workflow execution. Run `npm run db:migrate` before starting the new build. Restore the pre-upgrade backup before reverting to a single-page release. Existing links remain personal and receive a baseline revision. Existing API keys and OAuth grants remain personal too.

**Retire old redirect servers before creating organization links.** Older versions do not enforce workspace access rules. If you use OIDC, register `/api/auth/callback/work` on your application origin before switching over. Follow the [deployment and rollback guide](docs/controlled-changes.md#deployment) for the full sequence.

## Deploying to Vercel

1. Push the repo and import it in Vercel. The framework is detected automatically.
2. Set the [required variables](#configuration) in the project settings, with `APP_BASE_URL` and `BETTER_AUTH_URL` set to your production origin.
3. Apply migrations to the production database with `npm run db:migrate`, from a controlled release job or an operator shell.
4. Deploy. Country, city and IP fields fill in automatically from Vercel's request headers.

Normal builds never touch the database, so preview deployments can't migrate production by accident. `npm run db:migrate` applies committed migrations only and never falls back to `drizzle-kit push`. For a tightly controlled environment, `npm run build:with-migrations` is available explicitly. A database created earlier with `db:push` must be baselined by hand before adopting committed migrations.

`vercel.json` sets browser security headers and schedules `/api/internal/cleanup` daily, authenticated with `CRON_SECRET`. The job rolls the previous day's clicks into the `click_daily` table that analytics read from, then removes expired API keys and rate-limit rows, analytics older than `ANALYTICS_RETENTION_DAYS`, and security events older than `AUDIT_RETENTION_DAYS`.

### Scheduled publishing and monitoring

The included Vercel schedule runs `/api/internal/monitor` once a day. Scheduled drafts publish on the first eligible run after their requested time, which can mean a delay of up to a day. For more frequent checks, run `npm run monitor` on a persistent worker with `APP_BASE_URL` and `CRON_SECRET`. It polls roughly once a minute and also processes workflows, bulk jobs and health checks.

## REST API

Authenticate with `Authorization: Bearer <key>`. Choose a workspace and scopes when creating an expiring key in **Account settings → API keys**. Organization keys require integrations to be enabled and respect the current permissions of the key owner. JSON requests must use `Content-Type: application/json`.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/v1/links` | List links |
| `POST` | `/api/v1/links` | Create a link `{ url, code?, title?, tags?, status?, startsAt?, expiresAt?, expiredRedirectUrl?, maxClicks?, privacyEnabled?, password? }` |
| `GET` | `/api/v1/links/:id` | Get one link |
| `PATCH` | `/api/v1/links/:id` | Update fields (`password: null` removes protection) |
| `DELETE` | `/api/v1/links/:id` | Delete a link and its clicks |
| `GET` | `/api/v1/links/:id/stats?days=30` | Aggregated stats: series, countries, referrers, bot split |

```bash
curl -X POST https://your-domain/api/v1/links \
  -H "Authorization: Bearer lk_..." \
  -H "Content-Type: application/json" \
  -d '{"url": "https://example.com", "code": "launch", "expiresAt": "2030-08-01T00:00:00Z"}'
```

## MCP server

`POST /api/mcp` is a [Model Context Protocol](https://modelcontextprotocol.io) server, so AI assistants can manage links in plain language. Each connection belongs to one workspace. Personal credentials cannot access organization links, even for instance administrators. Each tool needs one of the credential's scopes, and `tools/list` shows only the tools it can call.

| Tool | Scope | Description |
| --- | --- | --- |
| `list_links` | `links:read` | List links, newest first; filter by text, tag or state (`active`, `paused`, `scheduled`, `expired`, `limit-reached`) |
| `get_link` | `links:read` | One link by id or short code, with its short URL and current state |
| `create_link` | `links:write` | Create a link (same fields as `POST /api/v1/links`; shares its 30/hour limit) |
| `update_link` | `links:write` | Change only the given fields: pause or resume, rename, retag, reschedule, `password: null` to remove protection |
| `delete_link` | `links:write` | Delete a link and its analytics |
| `get_link_stats` | `stats:read` | 1–365 day analytics: daily series, uniques, bots, outcomes, country, referrer, browser, OS, device |
| `get_click_log` | `stats:read` | Individual visits, newest first, paginated; privacy-mode links never include IP, city or user agent |
| `get_analytics_overview` | `stats:read` | 30-day totals and top links across everything the credential can see |
| `investigate_links` | `links:read` | Check dependencies, unhealthy links, unused references or offboarding impact. Traffic data also requires `stats:read` |
| `propose_migration` | `links:read` | Preview a hostname change across editable links |
| `propose_rollback` | `links:read` | Preview restoring the previous destinations of an applied migration |

Both proposal tools preview by default. Passing `save: true` also requires `links:write` and creates a draft for review in **More → Operations**. Neither tool publishes changes.

Direct link writes are audit-logged as `mcp.link.created`, `updated` and `deleted`. Requests with a browser `Origin` from another site are rejected.

### Connect with OAuth (Claude, ChatGPT and others)

Hosts that support remote MCP servers with OAuth only need the URL, `https://your-domain/api/mcp`:

- **Claude** (claude.ai, desktop, mobile): *Settings → Connectors → Add custom connector*, paste the URL, then **Connect**.
- **ChatGPT**: with developer mode on, create a custom connector with the URL and **OAuth** authentication.
- **Claude Code**: `claude mcp add --transport http linkify https://your-domain/api/mcp`, then `/mcp` to sign in.

The host opens a Linkify page where you sign in, select a workspace, choose which permissions to grant, and approve. Permission to change links starts unticked. Connected apps appear in **Account settings → Connected apps**, where you can disconnect them. Guests, and accounts that still need to change their password or (for admins) turn on two-factor, can't connect apps.

### Connect with an API key

```bash
claude mcp add --transport http linkify https://your-domain/api/mcp \
  --header "Authorization: Bearer lk_..."
```

Clients that take a JSON config (Claude Desktop, Cursor and others):

```json
{
  "mcpServers": {
    "linkify": {
      "type": "http",
      "url": "https://your-domain/api/mcp",
      "headers": { "Authorization": "Bearer lk_..." }
    }
  }
}
```

Grant only what the assistant needs. For example, `links:read` and `stats:read` for a reporting agent that can't change links.

<details>
<summary><b>Protocol details</b></summary>

<br>

The server uses Streamable HTTP with JSON responses and implements protocol **2026-07-28**: requests are stateless, each carrying its version and capabilities in `_meta` with the mirrored `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name` headers, and `server/discover` reports the server's versions and capabilities. Clients on 2024-11-05 through 2025-11-25 get the older `initialize` handshake on the same endpoint.

Authorization is OAuth 2.1 as the MCP spec describes it. A `401` from `/api/mcp` points to `/.well-known/oauth-protected-resource/api/mcp` (RFC 9728), which names this app as the authorization server (`/.well-known/oauth-authorization-server`, RFC 8414). Clients register at `/api/oauth/register` (RFC 7591), send the user to `/oauth/authorize` with a PKCE S256 challenge, and exchange the code at `/api/oauth/token`. Access tokens last an hour; refresh tokens rotate on every use and lapse after 30 days unused. `/api/oauth/revoke` (RFC 7009) disconnects an app. OAuth tokens (`lka_…`) only work on `/api/mcp`; API keys (`lk_…`) work on both the MCP server and the REST API.

</details>

## Development

```bash
npm run dev              # dev server on http://localhost:3000
npm run build            # generates the route tree and builds the integration test server
npm run typecheck
npm test                 # unit tests, no database needed
TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/linkify_test npm run test:integration
```

The signed SAML test requires OpenSSL. Integration tests in `tests/integration/` start the built server on a free port, run migrations against `TEST_DATABASE_URL`, and exercise it over HTTP: API-key auth and scopes, link ownership, click caps and password lockouts under concurrent requests, OAuth, the MCP server, and privacy mode. **Every table in that database is truncated**, so the harness refuses to run unless the database name ends in `_test`. Without `TEST_DATABASE_URL` the suite is skipped locally; in CI it fails instead. A throwaway database:

```bash
docker run -d --name linkify-test-pg -e POSTGRES_USER=linkify -e POSTGRES_PASSWORD=linkify \
  -e POSTGRES_DB=linkify_test -p 5432:5432 postgres:17-alpine
```

CI runs the build, typecheck, unit tests and integration tests on every pull request, and merging to `main` requires them to pass.

### Stack

| Layer | Choice |
| --- | --- |
| App | [TanStack Start](https://tanstack.com/start) (React 19, Vite) |
| UI | shadcn/ui, Tailwind CSS v4, Geist, hand-built SVG charts |
| Database | Postgres with [Drizzle ORM](https://orm.drizzle.team) |
| Auth | [better-auth](https://www.better-auth.com) with two-factor and passkey plugins |
| Hosting | Vercel |

<details>
<summary><b>Implementation notes</b></summary>

<br>

- Redirects return `302` with `cache-control: no-store`. Organizations can disable analytics while still enforcing click limits.
- A failure while recording a click never blocks the redirect; it's logged and skipped.
- Reserved codes: `dashboard`, `login`, `setup`, `api`.
- Rate limits are stored in Postgres, so they hold across serverless instances. Sign-in and two-factor endpoints, API keys, public visits, password guesses and link creation are all throttled.
- Browser responses include CSP, clickjacking, MIME-sniffing, referrer, permissions, opener and HSTS protections. TOTP QR codes are generated locally; the secret is never sent to an image service.
- CSV exports neutralize spreadsheet formula prefixes. API and dashboard responses expose only `passwordProtected`, never stored password hashes.
- Dashboard sparklines cover 30 UTC calendar days and scale to each link's peak, with a minimum scale of ten clicks; the click counts beside them are all-time totals. The analytics comparison uses the preceding window of the same length, including days with no traffic.

</details>

## Credits

Destination icons come from [Simple Icons](https://simpleicons.org), bundled with the app. The country map is adapted from [MapSVG](https://mapsvg.com/maps/world) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); run `node scripts/world-dots.mjs` to regenerate the dot grid from the pinned map package.
