# Workspaces, revision history and monitoring

## Deploying an upgrade

Use PostgreSQL 15 or newer. Back up the database and run `npm run db:migrate` before starting the new build. Use the committed migrations. A schema push alone misses the access function, membership view and revision triggers. The migration captures a baseline for existing links. Plan for that write and the index builds on large installations. Retire older application instances before creating any organization data. A pre-workspace server can expose protected redirects.

Migration [0017](../drizzle/0017_workspace_growth.sql) preserves existing memberships, multi-team support and identity settings. Reporting lines start disabled.

## Choose what you need

The workspace switcher sits next to the Linkify logo. **Links** and **Tools** follow the selected workspace. **Account** opens your own settings and any installation controls your role allows. On a phone, use the avatar to open this menu.

See [optional features and QR Studio](qr-studio.md) for installation policy, team defaults, personal overrides and print inventory.

- **Personal** opens your own links, including when you are an instance administrator. Open **Tools → Features** to pin favorites, recent links or Operations. Shortcut choices follow your account. Favorites and recent selections are local to the browser. Unpinned views remain available under **More** in the workspace. The **Tools** directory also links directly to **Operations** and **History & monitoring**.
- **Account settings** manages your login and credentials. Instance administrators can open **Instance administration** from the same account menu. In **Users**, choose **Add member** for a regular account. **More** contains **Add guest** and **View all personal links**. The settings icon on your own row opens your account settings. **Organizations** lists shared workspaces and counts. Only joined workspaces can be opened. **Settings** controls new workspace creation. `LINKIFY_ORGANIZATIONS=off` overrides that switch. Invitations to existing workspaces still work.
- **Features** lets owners turn on analytics, the directory, developer integrations, multiple teams and the org chart independently. Team leads can pin Operations for their team under **People**. Shortcuts never grant permissions or stop jobs.
- **Multiple teams** preserves the first team and its roles. Assign new members to teams explicitly once enabled. The workspace and teams can have separate names. Multiple teams must stay enabled while more than one exists.
- **Org chart** lets owners and workspace administrators assign managers and parent teams. Members can search and expand branches. Guests cannot view the chart. Reporting lines grant no link access. Disabling the chart preserves the structure.
- **Enterprise sign-in and provisioning** requires [server configuration](operations.md) for one workspace and developer integrations. Keep a local owner with two-factor authentication for recovery.

## Set up an internal directory

1. Enable two-factor authentication in **Account settings**. Open **Personal → Start or join a team**, start Engineering and enable **Link directory** under **Features**.
2. Under **People**, invite an existing Linkify account by email. For a new employee, an instance administrator creates the account under **Users** first. Give the recipient the one-time token privately. They enter it under **Start or join a team** within seven days. It only works for that account. Reissuing an invitation replaces the old token.
3. The creator leads Engineering. New ordinary members join as viewers while the workspace is in single-team mode. Assign an editor. The owner and admin roles require MFA. A lead can manage membership within their team. An editor can create and edit team links. A viewer can follow the team's Open grants. Suspending a member revokes workspace credentials. Removing them also clears direct grants and team assignments. The removing administrator takes over their individually managed organization links.
4. Create an organization link with code `oncall`. Select Engineering during creation as a team lead or editor, or assign it through **More → Workspace admin**. New organization links allow full members to open them. Publish the link in the directory to make it searchable. The directory starts off, and publication starts unchecked.
5. Under Sharing, select a person or team and add individual permissions. Give an analyst **stats** for aggregate usage. Give a named guest **open** with a future expiry. Existing shared demo accounts cannot join organizations. A guest cannot browse the directory. **Shared with me** lists links visible through sharing.
6. Review effective access before revoking a grant. Removing one source of access can leave others active. For example, a direct grant can overlap a team grant. An administrator may reassign stewardship without seeing the private destination. Reassignments appear in activity.

**Opening and managing are separate.** A private audience requires an explicit Open grant. Publishing publicly requires permission and confirmation. A URL or QR code never grants membership. Anyone who follows a redirect can see the final URL. Protect the destination itself if its contents are sensitive.

The click CSV requires both log and export grants in an organization. Analytics are captured in privacy mode for organization links. With analytics disabled, visits are not recorded and only links with a click limit reserve a count. Turning collection off preserves existing data.

## Credentials and transfers

Choose a workspace when creating an API key in **Account settings** or approving an OAuth app. Existing keys and grants stay personal. API and MCP scopes are intersected with current permissions. A personal key cannot select a different workspace through request fields. Organization link metadata omits click counts. Use the statistics endpoint or MCP tools with the stats scope and grant. Disabling integrations blocks workspace credentials and webhook delivery. Disconnect or delete credentials in **Account settings** to revoke them permanently.

To move a personal link, open **History and monitoring** from its action menu. Review the transfer before confirming. The code, placements, lifecycle, password and click history move. Raw IP, city and user agent are cleared. The organization gets a new revision baseline. Prior personal revisions, monitoring configuration, incident records and backups are removed. Personal guest and integration access no longer applies. The audience becomes organization members. A printed QR code continues pointing to the same short URL and now requires sign-in.

## Restoring a link and exporting redirects

For a personal link, choose **⋯ → History and monitoring**. You can also open **Tools → History & monitoring** and select a link. In the link inspector, expand **Version history** for a link you can edit. Expand a revision to compare it to today's configuration. Restore creates a new revision, keeping permissions, current password, privacy, monitoring settings and counters. The history panel shows the most recent 100 revisions. An update between preview and restore requires a refresh. The personal analytics chart marks days when the link changed.

**Portable redirect exports** produces Nginx or Caddy rules and a manifest of included and skipped codes. Organization links require view and export grants. Restricted, password-protected, paused, scheduled, capped and backed-up links are omitted. URLs with credentials, query strings, fragments or unsafe syntax are also omitted. Review paths for embedded secrets. Static files are independent copies and must be replaced or removed after changes. They cannot enforce subsequent revocations.

## Run destination checks

Checks are opt-in per link. Open **Monitoring and failover** and save a policy. Leave backups blank for alerts only, or enter up to three approved URLs in order. **Check now** runs one check. The scheduled endpoint is `GET /api/internal/monitor` with a Bearer token matching `CRON_SECRET` of at least 32 characters.

- The included Vercel schedule runs once daily. For frequent checks, run `npm run monitor` as a separate long-running process with `APP_BASE_URL` and `CRON_SECRET`. It polls once a minute. Use `npm run monitor -- --once` for one run. Each invocation leases at most six due checks and twelve pending deliveries. A check becomes due ten minutes after the last lease. Actual cadence depends on scheduling and backlog.
- The worker makes HTTP or HTTPS requests to public IPv4 addresses on standard ports. It checks each redirect target, limits the chain to five requests, reads up to 256 KiB and allows five seconds per request. Optional expected text is matched against the primary response. The worker sends no visitor cookies. Enabling checks contacts those destinations from the installation.
- Three consecutive failures trigger an incident. The first healthy approved backup becomes active. If no backup passes, the primary remains selected unless a backup was already active. Automatic return requires two successful primary checks. Manual switching is available from the link panel. Password, audience and lifecycle checks still run before routing.
- The dashboard shows check status and incident history. For external notifications configure an HTTPS webhook. Copy the signing secret when saving. Saving settings replaces the endpoint and rotates the key. Verify the lowercase hex HMAC-SHA256 of the raw JSON body against `X-Linkify-Signature`. Events contain `id`, `linkId` and `event`. Deduplicate by event ID. Successful delivery requires HTTP 2xx. Failed deliveries retry up to five total attempts. Treat the database and backups as sensitive because the worker must read the signing key.
- Register printed material, documents and newsletters under **Where this link is used**. Retire old placements to keep an accurate inventory. Use [Operations](operations.md) to scan supported public sources.
