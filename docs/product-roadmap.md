# Linkify product roadmap, Phases 7–17

**Implementation status.** This continues [Phases 0–6](organization-roadmap.md). Phases 7 and 8 are available for local evaluation with [migration 0019](../drizzle/0019_studio.sql). See [feature controls, QR Studio and verification](qr-studio.md). Physical printing, device scans and production load remain release checks. Phases 9–17 have initial implementations in migrations 0020 and 0021. The [tools guide](tools.md) covers available flows and remaining release checks. The targets below describe the full roadmap.

**Product goal.** A creator can publish one page, print a QR code and measure which placements work. A business can adopt the same tools, delegate ownership, automate routine changes and see what a proposed change affects. A person who only shortens URLs still goes straight from paste to copy.

## Delivery sequence

Numbers give the recommended release order. The prerequisite column identifies work that actually blocks implementation. Independent tracks can proceed in parallel. Each phase lists its work in build order.

| Phase | First usable result | Prerequisites |
| --- | --- | --- |
| [7](#phase-7) | Turn on one new capability safely | Current release |
| [8](#phase-8) | Print a branded QR code and track its placement | 7 |
| [9](#phase-9) | Publish a branded, multi-page bio site | 7. QR cross-links use 8 |
| [10](#phase-10) | Share an expiring file, note or secret | 7 |
| [11](#phase-11) | Shorten and save from a browser or phone | 7. New QR formats use 8 |
| [12](#phase-12) | Resolve an internal shortcut with team permissions | 7. Browser integration uses 11 |
| [13](#phase-13) | Launch a campaign and measure conversions | 7. QR and page reporting use 8–9 |
| [14](#phase-14) | Preview the impact of a change across assets | 7. Connect each asset as it ships in 8–13 |
| [15](#phase-15) | Build, test and audit a multi-step workflow | 7. Connector, campaign and review actions use 11, 13 and 14 |
| [16](#phase-16) | Measure a website with optional cookieless analytics | 7 and the event model in 13 |
| [17](#phase-17) | Install a reviewed community theme or integration | 7, 9 and 11. Other extensions follow their host feature |

Start with **7 → 8 → 9** for a complete creator release. Begin storage and privacy design for 10 while building 8. Bring dependency records into each feature from its first release so 14 can concentrate on analysis. Implement conversion collection in 13 so campaigns work before the optional website tracker ships.

## How adoption works

| Starting point | User action | What changes |
| --- | --- | --- |
| Personal | Shorten a URL | No new setup, worker, storage service, tracking script or team required |
| Creator | Open QR Studio or Link in bio | Save personal designs, publish a page and pin the tools used most |
| Freelancer | Enable secure sharing | Configure only the storage and delivery methods needed |
| First team | Start a team and invite a colleague | Choose which tools the team uses. Personal assets stay personal until an explicit transfer |
| Multiple teams | Enable multiple teams and assign owners | Give teams separate assets, roles and defaults. Reporting lines remain informational |
| Agency | Create an isolated workspace for each client | Delegate access and publish scoped reports without exposing other clients |
| Enterprise | Enable required controls | Apply SSO, provisioning, approvals, retention, audit and installation policies |

### Rules shared by every phase

- **Separate availability, permission and navigation.** The operator controls which services can run. Personal users or workspace owners enable features within those limits. Team leads set defaults for their teams. Each user can pin or hide shortcuts. Every request still checks current access. Existing owner, editor, guest and administrator boundaries apply.
- **Preserve what already works.** Keep existing QR downloads, published bio URLs, short codes, redirects, integrations and analytics settings through upgrades. New modules start inactive. Hiding a tool never changes published content. Before disabling a service, show affected assets and jobs, explain what will stop and require an explicit choice about live content. Emergency revocation takes effect immediately.
- **Use existing application paths.** Extend workspace settings, RBAC, link revisions, approvals, audit, scoped APIs and the scheduled runner. Keep optional processing outside the redirect path. A storage, connector or analytics outage must not prevent ordinary redirects. If an access check cannot run, deny restricted access.
- **Connect resources by stable ID.** Record scope, owner, revision, publication state and references for managed assets. Distinguish an explicit link reference from a pasted URL. Preserve access checks on every redirect. Never publish a private destination, secret, form response or hidden dependency through a preview, export, extension or report.
- **Make installation requirements visible.** Show whether a feature needs a worker, DNS, storage, email delivery or credentials. Offer a setup test and actionable errors. Keep server secrets outside browser bundles, template exports, logs and screenshots.

<a id="phase-7"></a>
## Phase 7 · Optional features and shared infrastructure

**Build on** workspace preferences, organization switches, team shortcuts and existing operations. Avoid a migration that silently enables new modules for existing users.

1. Inventory existing controls and map them to capabilities. Define who can enable, use, publish, share, export and administer each resource. Reuse existing permissions where sufficient. Document the effective decision for overlapping teams.
2. Add one Features screen per scope with availability, setup status, prerequisites, personal pins, team defaults and disable previews. Provide direct links from the relevant creation flows. Use an existing tool as the first working example.
3. Define shared references and events for creation, publication, revision, ownership transfer, retirement and usage. Include scope, resource ID, event ID and time. Add a deduplication key for jobs. Keep private payloads out of general events.
4. Establish deployment fixtures for a fresh installation, an existing personal account, a single team and a multi-team organization. Record redirect latency, dashboard load time and worker backlog on these fixtures before adding modules.

**Release check.** Upgrade a populated 0018 database and compare public URLs, roles, pins and analytics choices. Hide a shortcut, disable a capability and revoke a role independently. Confirm the UI, direct URL, API and pending jobs reflect each distinct decision. Shortening works with all optional services offline.

<a id="phase-8"></a>
## Phase 8 · QR Studio and print inventory

**Build on** the existing [PNG and SVG downloads](qr-studio.md#quick-downloads), short-link editor and offline placement records.

1. Save reusable designs with logos, gradients, frames, brand colours and captions. Offer PNG, vector SVG and print-ready PDF with size, margin and contrast checks. Keep both quick formats available with Studio turned off.
2. Support dynamic short-link destinations and static Wi-Fi, vCard, calendar, payment and location payloads. Validate each format. Generate sensitive static payloads locally and exclude them from history and telemetry. Explain which printed codes cannot change.
3. Add CSV preview, per-row validation, resumable batch generation and a downloadable archive with a manifest. Allow one design to be used across several placements.
4. Track location, print run, quantity, owner, last verification and retirement. Use separate short URLs for attributed placements. Report QR-attributed visits separately from ordinary visits. A request to a URL cannot prove a camera scan. Static payloads generate no visit event.
5. Flag retired or outdated placements when the intended destination changes. Show which need a reprint and which can be updated by changing a managed link.

**Release check.** Print and decode representative sizes on iOS and Android. Change a dynamic destination without reprinting. Verify export fidelity, invalid CSV recovery, duplicate-job handling and placement attribution. Confirm a Wi-Fi password never reaches the server.

<a id="phase-9"></a>
## Phase 9 · Link-in-bio Studio

**Build on** the single personal page, four themes, private draft, live preview and publish controls.

1. Migrate to stable page IDs with multiple personal and team pages, explicit ownership, unique routes, revisions and rollback. Preserve each existing handle, draft and published version. Resolve managed short links by ID when possible and flag ambiguous or deleted targets.
2. Add drag-and-drop blocks with keyboard and touch alternatives. Include headings, text, buttons, images, social icons and allowlisted YouTube and Spotify embeds. Add brand presets, community theme imports and a switch to remove Linkify branding. Load external media on visitor request.
3. Support verified custom domains with ownership challenges, TLS status, conflict prevention and safe detachment. Add scheduled blocks, limited-time promotions, timezone previews and automatic expiry. Show the next scheduled run.
4. Add contact forms and newsletter signup with consent, spam controls, scoped submissions, export and deletion. Add optional page views, button clicks and signup conversions using the shared events. Keep page clicks distinct from downstream redirects.

**Release check.** Compare an upgraded live page with its previous version, publish a second team page, reorder on touch and keyboard, roll back and detach a domain. A draft, private URL or form response never appears in public HTML or metadata. Turning off analytics stops collection.

<a id="phase-10"></a>
## Phase 10 · Secure sharing

1. Define a share as a separately revocable resource with an owner, expiry, access policy, optional password and use limit. Start with expiring notes and one-time secrets. Require an explicit reveal action so message previews and crawlers cannot consume them.
2. Add private local storage for persistent hosts and S3-compatible storage for hosted deployments. Include upload limits, quotas, content checks, attachment-only downloads, cleanup retries and orphan detection. Disable local storage on ephemeral hosts.
3. Add file downloads and bundles containing files, links and notes. Support verified recipient email and approved email domains. Apply restrictions to every item, including direct download requests. Define when a use is consumed and how interrupted transfers behave.
4. Offer optional client-side encryption for supported types after a security review. Keep decryption keys out of server requests, analytics and logs. Explain lost-key recovery limits, inability to inspect encrypted content and backup retention.

**Release check.** Race two recipients against a one-use share. Exactly one reveal succeeds. Test preview bots, range requests, expiry during download, revocation, unauthorized recipients, exhausted quotas, storage outages and cleanup on both backends. Verify confidential content stays out of logs, caches and backups beyond the documented retention period.

<a id="phase-11"></a>
## Phase 11 · Browser, mobile and productivity integrations

1. Extend scoped OAuth and REST where needed for workspace selection, shortening, saving, QR generation and search. Provide revocation, minimal scopes, rate limits and self-hosted instance selection. Never embed an installation-wide key in a client.
2. Ship a browser extension for Chrome and Edge, then Firefox. Add context-menu shortening, save to a workspace, copy and QR generation. Offer an installable PWA with a mobile share target where supported and a paste fallback elsewhere.
3. Add Slack, Microsoft Teams and Discord commands, followed by Raycast and Alfred actions. Default sensitive responses to private replies. Recheck access before offering channel sharing.
4. Provide signed webhooks and supported recipes for Zapier, n8n and Make. Document delivery IDs, retries, revocation and connection health.

**Release check.** Exercise the same save-and-copy flow across supported browsers and mobile share flows. Switch instances and workspaces, revoke a token and confirm cached suggestions disappear. Test duplicate deliveries and unavailable providers. Track marketplace approval separately from local verification.

<a id="phase-12"></a>
## Phase 12 · Internal shortcuts and directory search

1. Add workspace-scoped aliases to the internal directory. Define reserved names, exact-match precedence, team-specific defaults and an explicit chooser when more than one team owns a match. Keep public short codes separate.
2. Support typed parameters such as `go/jira/1234` and `go/customer/acme`. Validate and encode substitutions into approved paths or query values. Keep the destination host fixed. Provide a preview with sample inputs.
3. Add permission-filtered autocomplete, search and recent shortcuts. Ship a browser keyword such as `go payroll` and a normal HTTPS fallback. Document managed DNS and HTTPS setup for installations that want literal `go/payroll` navigation. Test platform support before advertising it.
4. Route through existing audience, authentication, expiry and audit checks. Clear suggestions on sign-out, removal or workspace change. Keep private queries away from public search providers in supported entry flows.

**Release check.** Two teams resolve the same alias differently. An overlapping member sees a chooser. A removed employee loses search and redirect access. Test malformed parameters, unauthenticated deep links and the HTTPS fallback without the extension.

<a id="phase-13"></a>
## Phase 13 · Campaigns, experiments and client reports

**Build on** browser UTM presets, routing simulation, scheduled publication and existing click analytics.

1. Add shared campaign records with owner, dates, timezone, budget, currency, UTM templates and associated links, QR placements and landing pages. Import local presets on request. Preview and schedule launches and end-of-campaign destinations with existing approval rules.
2. Define impressions, visits, conversions and revenue events with deduplication, source, attribution window, consent and bot handling. Offer scoped conversion ingestion and a test console. Explain which figures are estimated or unavailable.
3. Add funnel views, channel comparisons, spend, cost per conversion and ROI. Show unavailable values when spend, revenue or attribution is missing. Avoid counting a bio button and its redirect as two campaign visits.
4. Add weighted A/B variants, assignment policy, a primary goal, planned sample size, uncertainty intervals, stopping rules and rollback. Preserve access controls ahead of routing. Suppress winner claims when evidence is insufficient.
5. Produce consolidated exports and explicitly published, aggregate-only client reports with expiry, revocation and previews. Keep private links, raw visitors, budgets and other clients out unless the report explicitly permits the relevant aggregate.

**Release check.** Reconcile a fixed dataset with known spend, duplicate conversions, bots and missing revenue. Simulate a launch, split and rollback. Test a revoked report and a viewer from another client. Analytics-disabled workspaces retain normal redirects and emit no tracking events.

<a id="phase-14"></a>
## Phase 14 · Link intelligence and governance

**Build on** [existing discovery, monitoring and placement evidence](operations.md#dependencies-and-monitoring).

1. Index managed references across links, QR placements, bio blocks, campaigns, aliases, bundles and workflows. Label manual records, observed referrals and external scans by source, confidence and freshness. Preserve the existing visibility rules for scan evidence.
2. Add **What uses this link?** to edit, transfer, pause and delete flows. List affected assets, owners, expected behaviour and recovery steps. Explain where coverage is incomplete. Never infer safety from a lack of observations.
3. Detect duplicate destinations, broken links, unexpected destination changes, missing or departed owners, stale campaigns and unused links. Preserve meaningful query parameters. Make inactivity thresholds configurable and distinguish disabled analytics from zero traffic.
4. Add an owner review queue, dismissals with reasons, cleanup suggestions and scheduled workspace health reports. Use reviewed bulk changes for reassignment, replacement and retirement. Require explicit approval for destructive actions.

**Release check.** Trace one destination through a printed QR, a bio block and a campaign. Confirm an editor sees the correct impact, a restricted user learns no hidden asset names, stale evidence is labelled and rollback restores valid references. Measure query time against a large workspace fixture.

<a id="phase-15"></a>
## Phase 15 · Visual automation builder

**Build on** the [one-shot workflow runner](controlled-changes.md#automations). Preserve version 1 imports and execution behaviour.

1. Add a versioned trigger, condition and action model. Start with a form editor and a readable summary. Add a visual canvas plus keyboard and phone-friendly list editing. Round-trip definitions between both editors and JSON.
2. Add recurring rules, bounded branching, waits, retries, deduplication, cycle checks, pause, replay, run history and failure notifications. Preview affected assets and permissions in a dry run. Recheck the execution identity and approval policy at each action.
3. Ship recipes for a 10,000-click Slack notification, outage failover, campaign-end redirect, employee handover and a 180-day inactivity review. Reuse existing failover and change approvals. A reporting manager needs explicit eligibility to receive ownership.
4. Provide import, export and community templates with connection placeholders, permission prompts and no embedded credentials. Imported workflows start paused.

**Release check.** Import a version 1 rule without changing its effect. Interrupt a multi-step run, resume it and replay the same event without duplicate notifications. Remove an operator midway and confirm the next action stops. A protected destination change still requires review.

<a id="phase-16"></a>
## Phase 16 · Privacy-first website analytics

1. Add verified sites and an optional lightweight first-party script for page views, conversions and custom events. Reuse the campaign event definitions. Keep site tracking independent of link analytics. Require an explicit site setup and show the exact data sent.
2. Default to cookieless collection without cross-site IDs or fingerprinting. Strip sensitive parameters, minimize referrers, apply consent and exclusion controls, and derive coarse geography and device categories before discarding unnecessary inputs. Document measurement limitations and operator responsibilities.
3. Add near-real-time activity, historical aggregates, bot filtering, geography, devices, referrer attribution, funnels and custom dashboards. Support scheduled email reports with permission checks at delivery time.
4. Extend configurable retention, rollups, export and deletion to raw and derived site data. Bound ingestion and queue size. Keep tracker load and collector outages independent of the customer site and Linkify redirects.

**Release check.** Inspect actual browser requests and stored records with collection enabled, disabled and consent denied. Check blocked scripts, bot traffic, duplicate events, retention expiry and revoked report recipients. Reconcile campaign and site conversions using the same fixture.

<a id="phase-17"></a>
## Phase 17 · Plugin SDK, themes and marketplace

1. Publish versioned manifests, compatibility ranges, capability declarations, documentation, examples, a local development harness and contract tests. Start with declarative bio themes and QR templates. Support direct installation without a hosted marketplace.
2. Add operator-approved extension points for analytics and storage providers. Evaluate custom redirect rules and authentication providers separately after isolation and recovery reviews. Keep core access checks authoritative and maintain local administrator recovery.
3. Require explicit permissions per installation and workspace, isolated execution, resource limits, scoped secrets, signed packages, version pinning, upgrade previews, rollback and an emergency disable switch. Do not execute arbitrary community code inside the web process.
4. Launch a searchable community catalog with publisher identity, compatibility, review status, release history, abuse reporting and revocation. Distinguish community submissions from maintained integrations.

**Release check.** Install a sample theme offline and a sandboxed connector in a test instance. Reject incompatible or untrusted updates, deny undeclared access, recover from a failing plugin and uninstall cleanly. The base application and ordinary redirects keep working with the catalog offline.

## Release process for every phase

1. **Design and scope.** Record the user flow, default state, permission matrix, deployment requirements, data collected, failure behaviour and rollback path. Resolve any product decision that affects public URLs, access or retention before freezing the schema.
2. **Implement one complete flow.** Ship the smallest useful path across migration, server enforcement, UI, audit and documentation behind the appropriate capability. Add import, bulk actions and integrations after the single-item path works.
3. **Verify upgrades.** Test fresh installation and upgrade from the previous release using an isolated populated PostgreSQL database. Use committed migrations. Run a backup and restore drill before irreversible changes. Record whether rollback requires restoring data or supports the previous binary.
4. **Verify behaviour.** Run `npm run build`, `npm run typecheck`, `npm test` and `npm run test:integration` with a disposable `TEST_DATABASE_URL` ending in `_test`. Add allow and deny cases, cross-workspace isolation, retries, concurrency and operator outages for each new action.
5. **Verify the interface.** Exercise the primary flow, empty states, errors, revocation and recovery at 320, 390, 768 and 1440 pixels. Check light and dark themes, keyboard focus, screen-reader names, touch targets, zoom and long text. Test Chromium, Firefox and WebKit. Include physical iOS and Android checks for camera, printing, share targets and platform-specific behaviour.
6. **Roll out gradually.** Compare latency and backlog with the Phase 7 baseline. Pilot with one personal account and a test organization. Document configuration, migration, disable behaviour and known limitations. Refresh README screenshots from the running build. Record external approvals, hardware checks and live provider tests separately from automated results.

### Cross-feature release scenarios

| Scenario | Evidence required before release |
| --- | --- |
| Minimal installation | Paste, shorten, copy, download PNG and SVG codes and follow an existing short URL with optional services off |
| Creator launch | Publish a page, print two placement codes, change a button, compare attributed visits and roll back without changing the printed URLs |
| Freelancer handoff | Send an encrypted file to a verified recipient, expire it, remove stored data and confirm no contents entered analytics |
| Team growth | Start personal, add a team, enable a second team and reporting lines, then remove a member. Check browser suggestions, shortcut access and scheduled actions |
| Agency campaign | Schedule a launch, record a conversion, share a client report, revoke it and prove another client cannot retrieve its data |
| Enterprise recovery | Preview a high-impact change, require approval, simulate an outage, pause automation, disable a plugin and restore from backup |

### Phase 9 rollout checks

[Migration 0020](../drizzle/0020_platform.sql) introduced stable page IDs. Verify that existing handles, drafts and publications survive an upgrade. Test the [page editor](tools.md#pages) on desktop and mobile, including address validation, draft-only edits and restoring a previous publication. Check feature controls, resource events and printed placements before a wider rollout.
