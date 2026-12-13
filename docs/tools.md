# Linkify tools

Use **Links** to manage links and **Tools** to open optional features. Switch workspaces at the top left. Personal tools use only your own links, including when you are an instance administrator. Switch to an organization before opening its tools. Guest accounts cannot enter the editor. The original shortener needs no new service.

Apply migrations 0019 through 0021 before serving this build. Back up the database and any external share objects together. The old one-page binary cannot safely write after the page primary key changes. Restore a matching pre-upgrade backup to roll back. Test the restore on a separate database first.

Run the authenticated monitor and cleanup endpoints described in [operations](operations.md). The monitor evaluates workflows and weekly reports. The cleanup job removes expired shares and retries failed object deletions. The example Vercel schedule runs daily. A one-minute wait can take a full day with that schedule. Choose a worker cadence appropriate for your deployment.

## Pages

Anyone with a regular account can publish personal pages. Owners and administrators manage organization pages and responses. A page depends on an active publisher. Republish under another active administrator before offboarding. Publish captures a version. Restore loads it as a draft and requires a separate publish action. The editor lists the 20 most recent publications and 500 most recent responses. Export responses before deletion.

Block boundaries are UTC. Preview uses the editor’s device time. Scheduled blocks are filtered on request. Only published blocks appear to visitors. Managed buttons track a link ID and disappear if the link goes away or becomes restricted. Check old pasted URLs before republishing. External images and embeds require a visitor click. Form consent is separate from optional analytics. Removing a page erases its history and responses. Protect database backups that may retain submitted addresses.

For a custom domain, enter its hostname, add the displayed TXT value at `_linkify.<host>` and choose **Verify DNS**. Provision HTTPS at the reverse proxy and forward the original host. **Check HTTPS** probes the public IPv4 endpoint. Linkify does not issue certificates. Limit the proxy on vanity domains to the public page, its event endpoint and required assets. Detach the domain before removing DNS.

## Secure shares

Personal accounts can send one bundle with up to 10 attachments totalling 1.5 MB. The server caps each encoded bundle at 3 MB, active storage at 50 MB per owner, lifetime at 30 days and reveals at 100. A GET never consumes a share. A successful authorized POST reserves one use before sending the response. A lost connection or incorrect fragment after that point can consume a use. There is no separate range or download URL. Downloads use an attachment filename and an octet-stream blob. Treat received files as untrusted.

AES-GCM encryption happens in the browser. The URL fragment holds the key. Anyone with the full URL can decrypt after satisfying the access policy. Labels, expiry, sizes and recipient settings remain visible to the server. The server cannot inspect ciphertext, recover lost keys or recall a downloaded copy. Structural checks are not a malware scanner. This implementation has not received an independent security audit. Set `LINKIFY_SHARING=off` to disable creation and retrieval.

Use one backend per installation. The default stores data in PostgreSQL. `SHARE_DIRECTORY` must be a private absolute path on a persistent host outside the web root. Vercel and Lambda refuse local storage. Alternatively set `SHARE_S3_URL` to an HTTPS bucket prefix with dedicated `SHARE_S3_KEY`, `SHARE_S3_SECRET` and `SHARE_S3_REGION`. Grant only read, write and delete on this prefix. Keep the bucket private. Retain the old configuration until its shares and cleanup queue are empty. Configure object version expiration and backup expiry separately. Revocation does not erase retained backups.

## Browser, mobile and commands

- Load [the unpacked extension](../integrations/browser) in Chrome or Edge. For Firefox run `node integrations/browser/firefox.mjs /tmp/linkify-firefox` with an unused output path and load its manifest as a temporary add-on. Set the HTTPS instance and optional workspace ID from the workspace URL. Use the context menu or toolbar to review a draft in Linkify. Shorten it there, then copy or open QR Studio. The extension stores no access credential or suggestions.
- Install the dashboard from a supporting browser. The share target accepts a URL or text containing a URL. Paste into the dashboard when the operating system does not offer a share target. The service worker does not cache private pages.
- [The macOS script](../integrations/shorten.sh) works as a Raycast script command or an Alfred Run Script action. Provide `LINKIFY_INSTANCE` and a user or workspace token with `links:write` through the local environment. It uses curl, jq and pbcopy. Revoke the credential in settings. QR PNG requests at `/api/qr/<code>` accept a bearer credential with `links:read`. Credential scope chooses the workspace.
- Register a Slack slash command at `/api/chat/slack` with `SLACK_SIGNING_SECRET` or a Discord interaction at `/api/chat/discord` with `DISCORD_PUBLIC_KEY`. Pass one URL. Signed commands return a private review link and require the user's dashboard session to save. For Teams outgoing webhooks set `TEAMS_WEBHOOK_SECRET` and use `/api/chat/teams`. The channel reply contains only the dashboard address. Do not send sensitive URLs in channels.
- Under Monitoring, configure a signed HTTPS webhook. For Zapier use Catch Raw Hook, for n8n use a Webhook node with raw body enabled, and for Make use a Custom Webhook with JSON pass-through. Verify the raw body’s HMAC-SHA256 hex digest against `x-linkify-signature` before dispatch. If the automation service changes the body, use a verifying relay. Store `id` as the deduplication key and branch on `event`. Return a 2xx after durable acceptance. Delivery retries up to five times. Check incidents for failures and remove the webhook to revoke future delivery.

## Shortcuts and campaigns

Use `https://your-host/go/ticket/42` or type `go` followed by a space and `ticket/42` in the extension. An exact team match takes priority over the workspace default. Multiple matching teams open a chooser. Numbers and slugs append one segment to a fixed host. Fallback, backup and routing targets keep their original URL. A shortcut never grants access. For literal single-label navigation, manage DNS, trusted TLS and browser search policy centrally. Test each client before using private queries. Public `/go` remains a normal short code.

Campaign URLs use `/c/<id>`. Choose **Create campaign QR** or use **Add campaign** in the bio editor. Those URLs use `via=qr` and `via=bio` to label visits. Send the matching `source` on conversion events. This measures the URL used and cannot distinguish a physical scan from a forwarded copy. Use public, unprotected links. A split test requires password-free targets. Random assignment is per visit. Traffic returns to A after the planned visit count or a manual stop. Counts are approximate under concurrent traffic. The experiment does not identify individuals or declare a winner. UTMs apply to plain destinations. A campaign visit and the underlying redirect are separate measurements. Client reports contain only impressions, visits and conversions. Anyone with the seven-day URL can read those counts until expiry or revocation.

Send events from a trusted server to `POST /api/tools` using JSON. Keep the per-campaign secret off public pages.

```json
{"action":"ingest","id":"CAMPAIGN_ID","token":"SERVER_ONLY","kind":"conversion","eventId":"order-142","variant":"A","consent":"yes","revenue":42}
```

Use `impression` for exposures. Repeated IDs for the same campaign and event type count once while retained. If supplied, `attributedAt` must be within seven days and after launch. The sender is responsible for matching a visit, excluding bots and supplying consent. The test console writes real events. Missing revenue leaves ROI unavailable. Campaign, shortcut and workflow event history defaults to 90 days. Report totals reflect retained events.

## Health and workflows

Inspect dependencies before editing, pausing, transferring or deleting. The queue checks matching destination URLs, monitoring failures, ownership, traffic and ended campaigns. A clean queue cannot establish that printed, external or encrypted references are safe to remove. Dismissals require a reason. Use Operations for reviewed bulk changes and recovery.

Start with a workflow recipe, set the link and threshold, and run a dry check. A definition can have up to eight ordered actions, each conditional on status. Waits apply before the next action. Activation is explicit. Each step rechecks permissions and trigger readiness. Three execution errors pause a sequence. Changing a destination creates a proposal. Handover requests require a human decision. Existing signed monitoring webhooks deliver notifications. Use a verifying relay to post to Slack. Exported definitions contain no webhook credentials. Treat proposed URLs as sensitive. Re-enabling a completed workflow starts a new run.

## Website analytics

Verify the site's DNS challenge and copy its script tag. To self-host the script, copy [linkify.js](../public/linkify.js) and add `data-instance="https://your-linkify-host"`. Allow that origin in the site's connection policy. The tracker checks explicit consent, Global Privacy Control and Do Not Track. After obtaining consent, set `window.linkifyConsent = true` and call `window.linkifyTrack()` once if the script already loaded. Use `window.linkifyTrack('signup','conversion')` for conversions and `window.linkifyTrack('pricing','custom')` for custom labels. Do not send personal data in labels. Set consent to false immediately on withdrawal.

The script sends the site ID, event type, label, event ID, referring hostname and consent flag. It omits credentials, URL paths and query strings. The collector uses the request origin, bot checks, rate limits, coarse device type and available country header. Configure proxy logging and trusted headers separately. No persistent visitor ID means counts cannot establish unique people or cross-device journeys. Origin checks cannot authenticate server clients. Totals update every 30 seconds. Breakdowns show the newest 500 groups. Retention is 1–365 days. Deleting the site deletes its events. Rollups are computed at query time.

Weekly reports require `RESEND_API_KEY` and `LINKIFY_REPORT_FROM`. Only a verified account may subscribe to its own report. Workspace delivery also requires an active administrator and enabled integrations. The website email counts events on sites the recipient owns. Health reports summarize visible managed links. Five failed deliveries pause the subscription.

## Design packages and connectors

Run `node --experimental-strip-types scripts/package.mjs` to print examples. API version 1 accepts a positive integer version, name and a single capability, either `theme` with five hex colours or `qr` with a validated design. Local installation is a data-only paste operation. Confirm access in the selected workspace. Upgrade by installing a higher version with the same name and kind. Rollback restores the preceding version. Removing a preset leaves previously published designs intact.

For a reviewed catalog, wrap a design in a JSON object with `publisher`, `release`, HTTPS `abuse` address and `design`. Run the package script with that file as its argument and `LINKIFY_SIGNING_KEY` pointing to an offline Ed25519 PEM key. Put the resulting signed objects in the `LINKIFY_CATALOG` JSON array and the public PEM in `LINKIFY_CATALOG_KEY`. Removing a signed entry withdraws the preset from editors. `LINKIFY_PLUGINS=off` disables package installation, editor presets and the analytics connector. No package code executes in Linkify.

Operators may set `LINKIFY_ANALYTICS_ENDPOINT` and `LINKIFY_ANALYTICS_SECRET` for a separate, public HTTPS service. Each transfer needs explicit approval and sends a delivery ID, site ID and aggregate counts. Verify the same signature as Monitoring. Keep connector credentials on the server. Storage providers use the S3 interface above.

## Verification and release limits

Local tests use disposable PostgreSQL and demo accounts. The README uses real browser captures with demo events, cropped and framed for presentation. Production DNS and certificates, S3, Resend, chat providers, store publication and physical phone share sheets require separate deployment checks.

The broader [roadmap](product-roadmap.md) still includes multi-touch attribution, richer dashboard customization, replay of historical workflows and community distribution. The catalog is operator-curated. There is no hosted submission service or executable plugin runtime. Lists currently load up to 500 records. Validate scale and retention against your deployment before rollout.

### Local verification

- Production build and TypeScript checks passed. All 65 unit tests and 120 integration tests passed against disposable PostgreSQL.
- Checked the tool directory, campaigns, workflows, health, shares, sites, themes, connected apps, shortcuts, page editor and public page in Chromium and Firefox at 320, 390 and 1440 CSS pixels. These were browser viewports, without physical phones.
- Exercised encrypted reveal, download and exhaustion, page publishing and signup, campaign reports and revocation, campaign QR and bio links, impact display, consent and request contents in Chromium.
- Upgraded a populated database, restored a backup to a separate database, raced two reveals and ran a local HTTPS S3-compatible mock through upload, unavailable storage, retry and deletion. The mock checked request signing presence and storage behavior. It did not validate a real provider’s permissions or signature implementation.
- Verified private Slack command handling with a signed fixture. No external chat messages or live email were sent.
