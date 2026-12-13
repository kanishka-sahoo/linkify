<div align="center">

<img src="docs/images/logo.svg" width="72" height="72" alt="Linkify logo">

# Linkify

**Short links on your own domain. Change where they go without reprinting a QR code.**

Linkify is a self-hosted link manager. Publish social pages, share files privately and measure campaigns from the same dashboard.<br>
When a team depends on a link, give it an owner, test new destinations and review changes before they go live.

[![CI](https://github.com/kanishka-sahoo/linkify/actions/workflows/ci.yml/badge.svg)](https://github.com/kanishka-sahoo/linkify/actions/workflows/ci.yml)

[Quick start](#quick-start) · [Guides](#guides) · [Features](#features) · [Link in bio](#link-in-bio) · [Workspaces](#workspaces) · [Upgrading](#upgrading-an-existing-installation) · [Deploy](#deploying-to-vercel) · [REST API](#rest-api) · [MCP server](#mcp-server)

<br>

<img src="docs/images/hero.webp" alt="The Linkify dashboard: a paste-to-shorten bar, 30-day click summary, and a table of links with trends, all-time click counts and creation dates" width="100%">

</div>

<br>

## Features

Choose **Personal** or an organization from the workspace switcher. **Links** and **Tools** follow that choice. Use **Find a tool** to search by task. Personal accounts can send secure shares, and teams can set up internal shortcuts.

Open **Account** at the top right for sign-in settings and, if you’re an administrator, installation controls. On a phone, tap your avatar.

<img src="docs/images/tools.webp" alt="Tools grouped by publishing, link management, measurement and customization" width="100%">

### Shorten in one step

In **Personal → Links**, paste a URL and press <kbd>Enter</kbd>. Choose **Copy link** or **QR code**. For a custom address, open **Options** beside the URL before shortening it. Enter a short code, title or tags, then expand **Campaign parameters**, **Availability** or **Protection** as needed.

<img src="docs/images/create.webp" alt="A freshly shortened link with Copy link and QR code buttons" width="100%">

### Find and edit links

Search by code, title, destination or tag. Search covers all your personal links, including rows you haven’t loaded. The first 12 matches appear initially. **Show more links** expands the list to 50, then adds up to 50 at a time. Select the displayed rows to edit, export or delete up to 100 links at once.

Select a short code to edit its destination, or select its click count for analytics. The **⋯** menu includes duplication, pause and history. On phones, **Filters** holds sorting, status and tag options.

### Link in bio

Share one address such as `https://go.example.com/bio/kira` on Instagram, TikTok, YouTube or a business card. Visitors can open your published page without a Linkify account.

<img src="docs/images/profiles.webp" alt="One profile previewed in Iris, Lagoon and Midnight with links to a demo, design kit, newsletter and Instagram" width="100%">

1. Open **Tools → Link in bio**. The first page starts as a blank draft. To create another, choose **New page**. Enter a [valid page address](docs/tools.md#pages) to enable **Save draft** and **Publish**.
2. Enter a display name and add 1–20 blocks before publishing. Combine headings, photos, links, YouTube or Spotify embeds and a newsletter or contact form. Drag blocks or use the arrow buttons to reorder them.
3. Preview scheduled blocks, choose a theme and publish. **Save draft** keeps later edits private. Restore an earlier publication to the editor before publishing it again.

<img src="docs/images/bio.webp" alt="Link in bio editor with a page address, four theme choices and a live profile preview" width="100%">

Unpublish before changing a handle. Managed buttons follow the current short code. Direct addresses are visible to visitors, so keep invitation tokens and private URLs off public pages.

### Secure shares

Bundle a note, links and attachments. Set an expiry, maximum reveals and optional password or verified email restriction. Browser encryption keeps the key in the URL fragment. Keep a copy of the complete URL. A lost key cannot be recovered.

<img src="docs/images/sharing.webp" alt="Secure share composer with attachments, expiry, usage limits, password and recipient controls" width="100%">

### Campaigns and website analytics

Give a campaign its own URL, schedule the launch and split traffic between two managed links. Compare visits, conversions and revenue, then publish a seven-day report with just the aggregate counts. Website analytics is a separate opt-in tool for verified sites.

<img src="docs/images/campaign.webp" alt="Spring newsletter campaign with a 50% traffic split, spend and conversion metrics" width="100%">

### Internal shortcuts and workflows

Give a team a shortcut such as `/go/handbook` or `/go/ticket/42`. Access follows membership and the underlying link’s permissions. **Link health** shows stale links, duplicates and managed references. **Workflows** turns events into notifications, handover requests or proposals that follow the existing review process.

See the [tools guide](docs/tools.md) for deployment settings, integration setup, privacy, limits and verification status.

### See where clicks come from

Open a link’s **Analytics** and choose 7, 30, 90 or 365 days. The click total includes human and bot traffic. The breakdown below the chart shows each separately. Unique visitors exclude bots. When the preceding period has clicks, select **Show previous period** to compare the two windows. Use **Click log** for individual visits.

<img src="docs/images/analytics.webp" alt="Link analytics with daily traffic, unique visitors and the human and bot click breakdown" width="100%">

### Keyboard first

On the personal Links page, open **Commands** and type a title, short code, destination, tag or action. Use <kbd>↑</kbd> and <kbd>↓</kbd> to move, <kbd>Enter</kbd> to open a result and <kbd>Esc</kbd> to close. Available actions depend on your permissions.

<img src="docs/images/commands.webp" alt="The command menu listing actions such as New link and Import links, followed by matching short links" width="100%">

| Shortcut | Action |
| --- | --- |
| <kbd>Ctrl</kbd> <kbd>K</kbd> / <kbd>⌘</kbd> <kbd>K</kbd> | Search links and commands |
| <kbd>/</kbd> | Focus link search |
| <kbd>N</kbd> | Open the new link editor |
| <kbd>←</kbd> <kbd>→</kbd> | Inspect daily values when the traffic chart has focus |

### QR codes for print

On a personal link, choose **⋯ → QR code**, pick a color and download **PNG** for screens or **SVG** for scalable artwork. Both work with QR Studio turned off. The code points to the short URL, so keep the same short code when you change its destination.

<img src="docs/images/qr.webp" alt="QR code for /launch with four colors and PNG and SVG downloads" width="100%">

For branded codes, choose **Customize in QR Studio** or **Tools → QR Studio**. If the studio is off, enable it under **Tools → Features**. Add logos, gradients, frames and captions. Export PNG, SVG or print-sized PDF files. Generate Wi-Fi, contact, calendar, payment, location and URL codes in your browser, or download a CSV batch as a ZIP.

<img src="docs/images/qr-studio.webp" alt="QR Studio showing a dynamic short link, print dimensions and a captioned preview" width="100%">

Register a print run to give each location its own stable URL. **Inventory** flags changed destinations, records verification and lets you retire individual codes. QR visits count uses of a placement URL, including forwarded copies. See the [QR Studio guide](docs/qr-studio.md) for permissions, privacy and printing checks.

### Manage accounts and guest access

Open **Account → Instance administration → Users** to add members. Choose **More → Add guest** or **More → View all personal links**. Instance administrators can also take over links when someone leaves. A read-only guest account can view analytics for selected owners. Organization links have their own permissions, even for instance administrators.

<img src="docs/images/users.webp" alt="Instance administration with Users, Organizations and Settings tabs, role filters and Add member" width="100%">

### Security you can see

Open **Account → Account settings** to manage passwords, TOTP two-factor authentication and passkeys. Sessions, connected apps and API keys are listed in one place with clear ways to revoke them. Keys about to expire and failed sign-ins are flagged in the navigation, and security events read in plain language. Administrators must turn on two-factor before they can manage anything.

<img src="docs/images/settings.webp" alt="Account settings with security controls, sessions, connected apps, API keys and activity" width="100%">

### On your phone, in light and dark

On phones, link rows become cards and the editor keeps its actions within reach. The theme follows your system until you use the sun or moon button. The interface respects reduced-motion preferences.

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

## Guides

| Task | Guide |
| --- | --- |
| Publish a page, share a file or measure a campaign | [Tools](docs/tools.md) |
| Export QR codes and manage print runs | [QR Studio](docs/qr-studio.md) |
| Set up a team, grant access or restore a link | [Workspaces](docs/workspaces.md) |
| Simulate routing changes, manage manifests or configure SSO | [Operations](docs/operations.md) |
| Review changes, schedule publishing or recover redirects | [Controlled changes](docs/controlled-changes.md) |
| Check delivery plans and remaining release checks | [Organization roadmap](docs/organization-roadmap.md) · [Product roadmap](docs/product-roadmap.md) |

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
| `GET` | `/api/qr/:code` | Download a QR image with `links:read`. Defaults to PNG. See [SVG and color options](docs/qr-studio.md#quick-downloads) |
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

Both proposal tools preview by default. Passing `save: true` also requires `links:write` and creates a draft for review in **Tools → Operations**. Neither tool publishes changes.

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

### Interface development

Use the shared [UI components](src/components/ui) and [theme tokens](src/styles.css). The [shadcn configuration](components.json) sets the registry style and import aliases. Check keyboard focus, nested dialogs, reduced motion, both themes and narrow viewports when changing shared controls. The [dashboard checks](docs/tools.md#dashboard-checks) cover large lists and touch layouts.

### Stack

| Layer | Choice |
| --- | --- |
| App | [TanStack Start](https://tanstack.com/start) (React 19, Vite) |
| UI | [shadcn/ui](https://ui.shadcn.com/) (Radix Mira, Mist, preset `b7CSh7k9a`), Tailwind CSS v4, Montserrat, Geist Mono and SVG charts |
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
