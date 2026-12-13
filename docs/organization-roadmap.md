# Linkify unified product roadmap

**Related roadmap** — [Phases 7–17](product-roadmap.md) cover QR and bio studios, secure sharing, integrations, internal shortcuts, campaigns, intelligence, automation, website analytics and plugins.

**Status** — Phases 0–6 have implementations available for local evaluation. See [workspaces](workspaces.md), [operations](operations.md) and [controlled changes and recovery](controlled-changes.md) for deployment, exercised scenarios and remaining release checks. The acceptance criteria below are release targets. Live hosting, enterprise identity providers, physical mobile devices and production load still require validation.

[Product](#1-product-outcome) · [Permissions](#2-ownership-and-authorization) · [Sharing](#3-sharing-and-discovery) · [Administration](#4-administration-at-scale) · [Migration](#5-implementation-in-this-repository) · [Delivery phases](#6-delivery-sequence-and-release-gates) · [Feature specifications](#7-feature-specifications)

## 1. Product outcome

Help people publish a short link, understand where it is used, change it safely and keep it working when a destination fails or a maintainer leaves.

| Pillar | Product scope | Delivery |
| --- | --- | --- |
| Core | Shortening, QR codes, campaign tags, privacy, analytics and lifecycle controls | Preserve from phase 0 onward |
| Collaboration | Workspaces, teams, RBAC, internal sharing and discovery | Phases 1–3 |
| Reliability | Revision history, rollback, health checks, automatic recovery and portable backups | Phases 1–3 and 6 |
| Intelligence | Dependency graph, impact analysis, simulation and historical replay | Phases 2–5 |
| Automation | Notifications, conditional routing, event rules and visual workflows | Phases 2–6 |
| Developer platform | Scoped REST and MCP, CLI, GitOps, Terraform and assisted investigations | Phases 2–6 |
| Governance | Audit, approvals, access reviews, identity sync and retention policies | Phases 1–5 |

A person can paste a URL and copy a short link immediately. A company can use the same installation as a searchable directory of trusted links, with accountable owners and access that follows team membership.

**First organization release** — Engineering owns `/oncall`. Every employee can find and open it. Only Engineering editors and leads can change the destination. An analyst can read aggregate usage. A contractor can open it for one week without browsing the directory. When the original creator leaves, the link keeps working. An administrator can explain every grant.

**First individual release** — A maintainer updates `/docs`, notices a bad destination and restores the previous revision without creating a team, enabling analytics or installing a worker.

### Adoption paths

| User need | What to set up | What stays out of the way |
| --- | --- | --- |
| Shorten a URL | Existing personal dashboard | Organization setup, teams, directory, policy screens |
| Maintain printed QR codes | Personal links, destination checks and approved backups | Directory, organization accounts, Git |
| Manage a documentation site | Personal API key, CLI and GitHub integration | Team roles, identity sync, visual builder |
| Collaborate with a few people | Create one organization, invite members, share directly | Teams, custom roles, identity provider |
| Publish an employee directory | Enable internal links and directory, publish selected links | Per-team setup, analytics, automation |
| Delegate to departments | Add teams, team-owned links and team roles | Custom roles, SSO, approval workflows |
| Administer thousands of people | Add bulk provisioning, identity sync and access reviews as needed | Any unused integrations or automation |

Keep one product and one permission system. These are examples, not editions or mutually exclusive modes. Keep the workspace switcher in a consistent location so a personal user can also find **Start or join a team**. Keep the active workspace visible during creation and bulk actions, and never silently move personal links. Keep quick creation to paste and Enter using the visible workspace default.

### Optional capabilities

- Personal users and organization owners can opt into monitoring, source discovery, automation, developer tools and recovery independently within operator policy. Explain what data leaves the installation before connecting an external service. No hosted account, AI provider or repository is required for manual use.
- Operators can disable organization creation. Organization owners choose teams, restricted redirects, directory, analytics, developer integrations, approvals and identity sync independently where possible. Show prerequisites in settings. Directory publication requires an audience. Team grants require teams. Neither SSO nor SMTP is required for basic collaboration.
- Start new organizations with member-only redirects, directory publication off, minimal analytics and manual membership. Public publishing requires an explicit permission and confirmation. Personal defaults stay unchanged.
- Enforce settings in server functions, APIs, MCP and jobs. Hiding navigation is only a convenience. Turning off analytics stops collection, with retention and deletion controlled separately. Keep lifecycle counters needed for click caps.
- Preview consequences before disabling a capability. Unpublishing the directory leaves direct links working. Block removal of teams with dependent grants or assets until reassigned. Disabling monitoring while a backup is active requires choosing a verified destination or pausing the link. Freeze scheduled jobs and revoke integration access when disconnected. Disabling restricted redirects must leave protected links restricted or paused. Never convert them to public. Keep authorization, revocation and administrative audit active whenever organizations exist.

## 2. Ownership and authorization

An account has a personal context and can join multiple organizations. Each organization is an isolation boundary. A team is a group inside one organization. Start with flat teams and allow several teams per person. Every organization link belongs to the organization, with an optional responsible team and a recorded creator. Changing the creator's membership never deletes the link.

### Role presets

Assign one organization role per membership and one team role per team membership. Use named permissions underneath so future custom roles need no changes to link handlers.

| Role | Scope | Default powers |
| --- | --- | --- |
| Instance administrator | Installation | Existing personal administration, account recovery and instance settings. No implicit access to new organization content |
| Owner | Organization | Admin powers, security policy, owner appointment, recovery, organization deletion, public publishing and permanent deletion of managed links |
| Admin | Organization | Invite, suspend and remove non-owners, manage teams, inspect audit and grant metadata, reassign stewardship with audit, publish managed links publicly when policy permits |
| Member | Organization | Use organization-wide links, create organization links, manage own unassigned creations until transferred |
| Guest | Organization | Only explicit, expiring grants. No member-wide audience, directory enumeration, creation or delegation |
| Lead | Team | Manage team membership within delegated limits, manage team links and internal grants |
| Editor | Team | Create, edit and pause team links |
| Viewer | Team | Open team-audience links and discover published entries for that team |

Owner and Admin include Member powers. Lead includes Editor, which includes Viewer. Team roles apply only to that team's resources. Organization guests cannot join teams in the first release. Existing shared demo guest accounts remain read-only in the legacy context and cannot become organization identities. Use named accounts for organization guests.

Administrative roles alone do not grant raw logs, a restricted redirect or unrestricted access to destination details. Admins who can reassign stewardship or change membership can indirectly obtain access. Audit these actions, notify affected leads and offer approval requirements for sensitive changes. Treat the self-hosting operator as trusted infrastructure.

### Independent actions on a link

| Grant or permission | Allows | Excludes |
| --- | --- | --- |
| Open | Follow the short link subject to lifecycle and password checks | Dashboard details, analytics |
| Discover | See a published title, code, description and responsible team when also allowed to open | Unpublished links and private metadata |
| View details | Inspect destination and ordinary settings | Secrets, analytics, edits |
| Analyze | Read aggregate counts and trends with a minimal link label | Raw events, export, destination configuration |
| Edit | View details, change destination, title and lifecycle, pause | Change audience, export, transfer, delete |
| Manage | Edit, share internally within delegation limits, unpublish and archive | Public publishing, permanent deletion, raw logs |
| Sensitive actions | Separately grant publish publicly, view raw events, export allowed fields, transfer stewardship, permanently delete or approve | Any action outside the explicit grant |

Managing or editing a destination inherently reveals its URL. Explain this in the share dialog. Opening a redirect also reveals its destination to the browser. The destination service must enforce its own access rules. Linkify cannot retract a URL someone already copied.

For the first release, owners can assign sensitive permissions explicitly to named members for managed resources. Require both the resource permission and the sensitive action where applicable. No role gets raw logs or export by default. An owner may grant these to themselves with a recorded audit event. Editing a link cannot change its audience, credentials, privacy settings or owning team.

**Evaluation order**

1. Resolve the real actor and resource on the server. Apply account restrictions, organization status, active membership, expiry, mandatory MFA and policy restrictions before grants. Public redirects are a distinct anonymous path.
2. Within one organization, combine applicable role permissions and unexpired direct or team grants. Default to deny. Organization restrictions override all grants. No negative per-user overrides in v1.
3. Intersect with credential scope and bound workspace for REST, OAuth and MCP. Existing credentials stay in their legacy context. Require fresh consent for organization access. Scope changes never survive removal from the organization.
4. Check the requested action, including sensitive fields, both when selecting rows and when writing. Recheck membership on execution of queued work. Changes committed before the next request must take effect on that request.
5. Restrict delegation to permitted roles and actions. No self-promotion, delegation beyond one's authority, guest resharing or removal of the final active owner. Serialize concurrent owner changes and cover instance-wide deactivation too.

Show **Why can this person access this link?** to authorized managers. List each source and expiry, including overlapping grants. Removing one source previews remaining access. Removing a member revokes all organization grants and team assignments. Rejoining starts fresh.

## 3. Sharing and discovery

The link panel has three controls. **Who can open** sets Public, Organization members, or Selected people and teams. **Who can manage** grants details, analysis, editing or management separately. **List in directory** makes the link searchable only to its authorized audience. An organization-wide audience covers full members and can be extended to named guests with expiring Open grants. A guest needs an active membership and a current grant. Copying a URL never adds a grant. Warn when sharing a public URL internally that anyone with the URL can use it.

- Share with a person, team or all full members. Support expiration, revoke now, access requests with a reason, approve or decline, and a review screen. Requests go to authorized managers without exposing private link details to outsiders.
- Offer My links, Shared with me, My teams and Directory as filtered views. Search by title, code, approved description, tags and team. Add favorites and recent links. Recheck access for search suggestions, counts, favorites and command palette results. Never expose a private destination in an unfurl.
- For restricted links, sign in and return only to the same local short code. Check membership before password prompts, fallback URLs, click reservation, logging or any destination response on GET and POST. Use a generic unavailable response for unauthorized signed-in users. Never cache restricted responses. QR scans follow the same path.
- Keep existing globally unique codes and URLs for the first release. Report collisions without identifying the owner. Later, allow verified organization domains with per-domain codes. Never route the same public URL differently based on the dashboard's active organization.

## 4. Administration at scale

| Workflow | First usable version | Expansion |
| --- | --- | --- |
| Onboard | Invite existing accounts or issue expiring, single-use invitations. Support manual delivery and optional email | CSV preview, deduplication, bulk invites, domain verification |
| Find and manage | Server-side search, stable cursor pagination, role, team and status filters | Saved filters, select all matching, dry run and bulk role changes |
| Delegate | Team leads manage existing eligible members within their team | Custom roles, delegated provisioning and approval rules |
| Offboard | Suspend immediately, show affected links, transfer unassigned stewardship, remove grants and revoke organization credentials | Bulk transfers, scheduled expiry and identity-provider deprovisioning |
| Review | Searchable audit trail and effective access per person or link | Periodic certifications, stale grants, export and notifications |
| Integrate | Manual management and scoped API access | OIDC SSO, SCIM users and groups, service accounts, optional SAML |

Bind invitations to a verified identity or explicitly approved account. Store token hashes, limit attempts and handle duplicate acceptance atomically. Do not equate an unverified email domain with membership. Require MFA for privileged organization roles. Preserve a tested recovery route before enforcing SSO.

Organization suspension and removal affect only that organization. Global account deactivation still invalidates all access. Show a transfer preview covering team ownership, personal grants, active integrations and pending approvals. Block orphaning the last owner. Retain the organization as custodian if a team or steward disappears.

For large jobs, persist the selected scope and actor, process bounded batches with idempotent retries, report progress and row-level failures, and allow cancellation between batches. Revalidate each batch. Prevent CSV imports from overwriting inaccessible codes. Identity sync needs stable external IDs, a preview, explicit ownership of synced fields, reconciliation and a guard against accidental mass removal.

## 5. Implementation in this repository

### Data model

Use additive Drizzle migrations. Keep Better Auth responsible for identity and sessions. Use Linkify-owned Drizzle tables for organization and team membership. This keeps the existing Better Auth signup, username, session and demo guest behavior intact and lets SQL enforce the same workspace boundary on reads and writes. Do not duplicate membership state in an authentication plugin.

| Records | Constraints and purpose |
| --- | --- |
| Organizations, memberships, invitations | Unique organization and user pair, role, state, expiry, inviter, hashed invitation token |
| Teams, team memberships | Unique team slug per organization, team role, composite references to active organization membership with status checked at runtime |
| Links | Optional organization ID, responsible team or steward, creator, audience, directory publication and revision. Require exactly one personal or organization ownership context |
| Link grants | Organization, link, exactly one membership or team, allowed actions, expiry, grantor. Organization-wide audience lives on the link |
| Audit, credentials, jobs | Explicit workspace binding, actor, action, resource, time, redacted change details and job correlation ID |
| Revisions and change sets | Immutable configuration snapshots, expected base revisions, actor, reason, approval and scheduled execution state. Start revision tracking for personal links in phase 1 |
| Monitoring and placements | Check policy, incident state, backup selection and source references scoped to the owning workspace. Store timestamps and bounded evidence |
| Automation and recovery | Versioned rule definitions, delivery attempts, deduplication keys, export manifests and restore verification results |
| Administration | Custom roles, permission bindings, access requests, retention rules and identity mappings |

Use composite foreign keys to prevent cross-organization team, grant and link references. Index both membership lookup directions, active grants by recipient and link, links by workspace and stable sort key, and audit by organization and time. Avoid fetching all users or checking permissions once per result row.

### Migration and enforcement

1. Capture current behavior in integration fixtures. Personal links currently reference users with cascading deletion in [schema.ts](../src/lib/schema.ts). Separate personal ownership from nullable creator attribution before allowing organization records. Never attach organization data to a cascading creator reference.
2. Replace the universal ownership predicate in [link-access.ts](../src/lib/link-access.ts) with action-specific queries and a shared decision model. Explicitly constrain legacy admin and guest queries to personal records before enabling organization writes. Audit unfiltered totals and joins too.
3. Consolidate authorization across [dashboard operations](../src/lib/links.ts), [link service](../src/lib/link-service.ts), [user administration](../src/lib/users.ts), REST, MCP, CSV, click logs and aggregate statistics. Split sensitive fields from ordinary edits. Reuse existing [account restrictions](../src/lib/account-policy.ts).
4. Update the [redirect handler](../src/routes/$code.ts) before creating restricted links. Keep the public path free of membership queries. Prevent a concurrent audience change from returning a stale public redirect by checking the revision at click reservation and fallback resolution.
5. Deploy readers and enforcement first. Verify existing URLs, analytics, guest grants, API keys and OAuth clients unchanged. Enable organization writes for a pilot only after all serving instances understand restrictions. Keep a rollback build that enforces restrictions. Never serve protected rows using older public-only code.
6. Offer explicit personal-to-organization transfer with a dry run showing audience, grants, historical analytics, integrations and retained codes. Require source and destination authority and confirmation. Do not carry legacy guest access across. Start with a single link, then support batches.

## 6. Delivery sequence and release gates

Each row is a planning window. Columns can ship independently when their dependencies pass. For example, a personal CLI release can proceed while identity sync is still in development. Phase numbers indicate build order, never a setup sequence for users.

| Phase | Link lifecycle and developer tools | Collaboration and governance | Release gate |
| --- | --- | --- | --- |
| 0 · Compatibility | Inventory redirect and mutation paths. Capture current analytics, QR, API and MCP behavior. Define a shared redirect evaluator | Choose membership storage, add legacy fixtures and action-specific queries | Existing suites pass. Two organizations in fixtures cannot see each other's records, totals or exports |
| 1 · Ownership and revisions | Per-link history, diff, restore and basic public redirect export | Workspace switcher, invitations, teams, roles, MFA, audit and offboarding | A solo user restores a revision. Removing one membership leaves personal data and other organizations intact |
| 2 · Reliable sharing | Scheduled runner, health checks, approved failover, incident notifications, webhooks and manually registered placements | Restricted redirects, directory, direct and team grants, expiry, effective access, transfer preview and scoped REST and MCP consent | First public organization release. Run the on-call scenario in section 1 and fail over a protected link without widening access |
| 3 · Impact and scale | Dependency graph, GitHub and site discovery, change sets, bulk rollback, backup snapshots and restore drills | Custom roles, bulk job controls, CSV preview, access requests, reviews, audit export and directory performance | A change preview identifies affected placements. Resume a large import without duplicates and stop it when the operator loses access |
| 4 · Programmable links | Conditional routing, simulator, CLI, GitHub Actions, drift detection and read-only MCP investigations | OIDC, SCIM, group mapping, service accounts and recovery drills | A pull request predicts routing changes without live traffic. After identity sync removes access, the next request fails. Recovery works during an outage |
| 5 · Controlled changes | Historical replay, scheduled changes, Terraform provider, MCP proposals and declarative workflows | Protected links, independent approvals, policy templates, retention controls, optional SAML and verified domains | A reviewer simulates, approves and reverses a cross-link change. Changing the proposal invalidates approval |
| 6 · Visual automation and resilience | Visual builder, community templates, portable adapters and optional standalone or distributed redirect serving | Delegated workflow administration, template review and recovery exercises | Repeat a workflow event without duplicate effects. Serve eligible links during a database outage and fail closed for unsupported policies |

**Priorities** — Deliver the smallest complete recovery and sharing journeys in phases 0–2 first. Next, connect published links to their dependencies before expanding the ways users can automate changes. Defer distributed serving until restore drills demonstrate a need and a safe revocation model.

See [Operations](operations.md) for the phase 3 and 4 deployment guide, supported integrations and recovery procedures.

### Implementation inventory through phase 2

[Migration 0009](../drizzle/0009_workspace_scope.sql) keeps existing user ownership and adds an exclusive organization ownership option. A composite foreign key keeps a link and its team in the same organization. Organization links have no personal owner, so deleting an account cannot cascade to those links. [Migration 0010](../drizzle/0010_collaboration.sql) adds revisions, grants, audit scope, credential binding and monitoring. [Migration 0011](../drizzle/0011_monitor_backups.sql) adds ordered backups and backup visit reporting.

| Entry point | Current enforcement |
| --- | --- |
| [Dashboard](../src/lib/links.ts) and link CSV | Lists and client-side exports use personal view scope. Inline edits, lifecycle changes, transfers, deletes and import replacements apply action predicates at write time. Global code collision checks only need IDs |
| [REST and MCP service](../src/lib/link-service.ts) and [MCP tools](../src/lib/mcp-tools.ts) | Existing credential scopes still apply. List, lookup, writes, stats and logs use workspace and action predicates. Overview totals join authorized links even for instance admins |
| [Click CSV](../src/routes/api/links.$code.clicks.ts) and [QR](../src/routes/api/qr/$code.ts) | Click CSV requires a session and account checks. Organization exports require both export and log access. Guest exports stay redacted. QR downloads require link view access through a session or a workspace-bound API key with `links:read` for both PNG and SVG |
| [Account handover](../src/lib/users.ts) | Counts and transfers use the personal owner ID, which is null on organization rows |
| [Redirect](../src/routes/$code.ts) | GET and POST share the [decision evaluator](../src/lib/link-domain.ts). Restricted links check current access before prompts, fallback or logging |
| [Organization query](../src/lib/link-access.ts) | Active membership gates team, steward and direct grants. Organization administration does not automatically grant destination or analytics access |

Apply the migration before deploying the new readers. Keep organization data out of deployments that still serve older builds, including rollbacks. The [workspace tests](../tests/integration/workspace-access.test.ts) exercise overlapping membership, expired and suspended access, constrained ownership and isolation from legacy credentials. The [collaboration suite](../tests/integration/collaboration.test.ts) covers the directory, grant expiry, restricted failover, transfers, restore and owner protection.

### Verification before rollout

- Run `npm run typecheck`, `npm test`, `npm run test:integration` against an isolated database and `npm run build`. Extend existing ownership, guest, handover, redirect, stats, API, OAuth and MCP suites.
- Exercise restricted links with signed-out, suspended, expired and wrong-organization visitors, including password POST, expired fallback, QR and click caps. Denials must reveal no destination or raw metadata and consume no clicks.
- Test overlapping grants, concurrent last-owner changes, owner deletion, duplicate invitations, stale sessions, disabled modules, cross-workspace CSV conflicts, analytics joins and credential revocation.
- Proposed scale test per organization — 10,000 members, 500 teams and 100,000 links. Measure first-page directory and member search at p95 under 300 ms with 25 concurrent clients in a documented staging environment. Compare public redirect latency with baseline and investigate regressions above 10%. These are targets to validate.
- Pilot first with a solo installation, a small team and a large synthetic directory. Track time to first link, time to onboard a team, failed transfers and unexpected access denials without collecting destination URLs or employee browsing histories.

## 7. Feature specifications

Sections 2–5 define the collaboration and administration requirements for every phase. The following specifications cover the eight link management features and how they work together.

### Shared implementation rules

- **One redirect decision.** Use the same evaluator for live redirects, previews and tests. Check the audience first, then apply lifecycle, password and click-limit rules before selecting an eligible destination or backup. Preserve existing fallback behavior for eligible visitors. Only live requests can consume a click, emit events or record analytics. Never call an external service in the redirect path.
- **One change process.** Dashboard, API, MCP, CLI and workflows submit changes through the same authorization and validation logic. Record expected revisions, affected links, actor and reason. Recheck permissions, policy and current revisions at execution. Keep ordinary single-link edits immediate unless approval is required.
- **Optional background work.** Provide a scheduled runner for checks, scans, deployments, exports and notifications. Use durable jobs, leases, bounded retries and idempotency keys. Show last successful run, overdue work and a manual retry. A missing runner must leave ordinary shortening and redirects working.
- **Minimum data.** Bound retention separately for analytics, incidents, revisions, source evidence, workflow runs and audit records. Never copy passwords, tokens or raw visitor details into diffs, prompts, templates or webhook payloads. Treat destination URLs and source paths as sensitive. Audit administrative exports and enforce deletion schedules.

### 7.1. Git for Links

**Phase 1** — Capture a baseline for existing links. Show who changed each field, when, through which client and why. Compare revisions and restore a prior configuration as a new revision. Overlay change markers on analytics when enabled.

**Phases 3 and 5** — Add drafts and atomic multi-link changes within a workspace, then scheduled publication, protected links and reviewer queues. Bind approval to the exact diff and base revisions. Require a different authorized reviewer when policy demands it. Send stale proposals back for review.

**Acceptance** — Restore ten destinations together. If one has changed since preview, commit none and identify the conflict. Preserve click counts, grants, current audience, passwords and privacy protections during rollback. Require a separate authorized operation for changes to those controls.

### 7.2. Self-healing links

**Phase 2** — Let owners opt into scheduled checks for unreachable hosts, timeouts, certificate failures, redirect loops, HTTP errors and missing expected content on otherwise successful pages. Use repeat failures and successful recovery checks to avoid switching repeatedly. Support alert-only mode, ordered approved backups, manual override and optional automatic return to primary. Keep incident history and count redirects served during failover when analytics permits.

**Phase 3** — Flag unexpected final hosts and significant content changes for review. Offer opt-in preservation through a self-hosted archive for permitted public pages. Keep archived copies out of automatic failover unless explicitly approved. Apply outbound network restrictions, time and size limits to checks, archive connectors, crawlers and webhooks, including every redirect. Do not fetch private destinations by default.

**Acceptance** — A transient failure leaves the primary active. A sustained outage switches once, alerts the responsible person or team and recovers after the configured threshold. A paused or unauthorized link never exposes a backup. Distinguish outage failover from the existing expiry fallback.

### 7.3. Link dependency graph

**Phase 2** — Register placements such as a brochure, newsletter or product QR code with a label, owner, date and optional quantity. Let users retire obsolete placements. Show the inventory before transfer, deletion or a destination edit.

**Phase 3** — Connect selected GitHub repositories and approved website roots. Index file paths, anchors and page references. Import referrer hints only when analytics permits. Store evidence source, last seen time and confidence. Distinguish confirmed references, inferred traffic and manual records. Display scan coverage and stale results so an empty scan never implies there are no dependencies.

**Phase 4** — Use the graph in pull request checks to flag deleted destinations, broken anchors and affected short codes. Respect source and link permissions on both sides of each relationship. Remove private source evidence on disconnection according to policy.

**Acceptance** — Removing a documentation page identifies its incoming short links, two README references and a registered print run. A user without repository access cannot see private paths, titles or counts. The preview remains useful with analytics disabled.

### 7.4. Routing, simulator and time travel

**Phase 4** — Add ordered rules for time, device, language and coarse region with explicit unknown and default branches. Use only inputs permitted by the workspace privacy policy. Allow returning-visitor rules only with an explicitly enabled, consented signal. Flag unreachable or conflicting branches. Simulate a proposed configuration against synthetic inputs and explain each decision. Mask destinations the reviewer cannot inspect.

**Phase 5** — Select a past revision and timestamp, supply historical inputs or replay permitted aggregate scenarios, and compare the result with a draft. Label missing historical membership, health or visitor context as unknown. Report estimates with coverage. Always apply today's permissions to the person running the simulation.

**Acceptance** — Test a future launch, an expired link, a mobile visitor, an unavailable primary and a revoked team grant. Simulated decisions match live evaluation under identical inputs without issuing redirects, reserving clicks, triggering automations or contacting destinations.

### 7.5. Links as Code

**Phase 4** — Publish a versioned schema for `linkify.yaml` and CLI commands `validate`, `plan`, `diff`, `apply` and `rollback`. Support environment overrides, stable resource IDs, secret references and scoped credentials. Add GitHub Actions for pull request previews, reference checks, deployment and expiring preview links. Flag drift between a manifest and live configuration. Require explicit deletion and ownership of managed resources.

**Phase 5** — Add a Terraform provider with import, refresh and lifecycle support. Reuse REST change sets, approval rules and revision checks. Keep unmanaged links untouched. Allow local CLI use without GitHub, Terraform or an organization.

**Acceptance** — Apply the same manifest twice with no second change. An intervening dashboard edit blocks a stale apply and shows the conflict. A preview credential cannot modify production. Removing a manifest entry never silently deletes a printed link.

### 7.6. MCP link intelligence

**Phase 2** — Preserve existing personal tools. Add explicit workspace consent and granular capabilities for organization tools. List enabled features and explain missing permissions without revealing inaccessible resources.

**Phase 4** — Provide read-only tools to prioritize broken links by permitted traffic, find unused links still referenced in source, trace affected placements and preview offboarding. Return evidence, check times and missing data so clients can distinguish no traffic from disabled analytics.

**Phase 5** — Generate reviewable migration and rollback proposals through the common change process. Separate proposing, approving and applying. Treat remote page and repository content as untrusted data. No embedded AI subscription is required.

**Acceptance** — Ask an MCP client to migrate a documentation domain. It returns an authorized diff, references and rollback plan. No write occurs during investigation. Revoking the grant before execution prevents the change.

### 7.7. Visual automation builder

**Phase 2** — Emit signed, scoped webhook events for destination incidents, recovery and link changes. Provide delivery history and retries. Keep notifications asynchronous.

**Phases 4–5** — Use the routing evaluator for visitor decisions. Separately define background workflows with triggers, conditions and actions. Support click milestones and traffic spikes when measurement is enabled, impending expiry, campaign end, owner departure and failed checks. Actions include notifying a team, calling a webhook, requesting reassignment or proposing an approved destination change.

**Phase 6** — Offer a visual editor and versioned declarative format with round-trip editing, dry runs, run history, pause, replay and community templates. Preview required permissions before enabling a template. Block cycles and bound execution depth. Run as a scoped identity and recheck permissions at every action.

**Acceptance** — Build a launch flow that sends early visitors to a waitlist and later visitors to the appropriate device destination. Separately schedule an expiry reminder. Duplicate delivery sends one reminder. Disabling analytics clearly marks traffic-dependent rules unavailable while time-based rules continue.

### 7.8. Portable links and disaster recovery

**Phase 1** — Export simple public redirects to Nginx and Caddy. Include a manifest with each exported or skipped link and reason. Exclude credentials, private audiences, signed destinations and any lifecycle or routing policy the target cannot enforce.

**Phase 3** — Add scheduled encrypted backups, integrity checks, retention, documented key recovery and isolated restore drills. Include ownership, grants, configuration and audit history. Restore with external jobs disabled and reconcile current revocations before serving. Record measured recovery time and data loss against operator-selected objectives.

**Phase 6** — Add Cloudflare Workers, Netlify and Vercel adapters, a static emergency site and a minimal standalone redirect server. Evaluate distributed read-only replicas using signed, expiring snapshots. Require a working invalidation channel or an explicitly accepted staleness window for eligible public links. Never distribute restricted links to an offline target that cannot enforce revocation.

**Acceptance** — Disconnect the primary database in a drill. Eligible public QR codes still resolve through the recovery target. Restricted, expired, capped and unsupported links stay unavailable. Reject a tampered snapshot. Reconnect and verify that deleted links remain deleted. Warn operators that independent static exports must be replaced or removed when access changes.

## 8. End-to-end release review

Use the same scenarios in release demos, regression tests and operator documentation.

| Scenario | Evidence of success |
| --- | --- |
| Personal link management | Search beyond the initial 12 results, expand the list, open a long code on mobile and verify that the full URL is copied. Check both [QR download formats](qr-studio.md#quick-downloads) with Studio disabled |
| Solo publisher | A fresh install creates a QR link in one step. History and rollback work without analytics, an organization or a scheduled runner |
| Internal directory | An employee finds `/oncall`, a contractor loses access at expiry and the team retains ownership after offboarding. No identity provider is required |
| Documentation migration | A pull request identifies affected links and print placements. The CLI and MCP show the same diff. A reviewer simulates it, approves it and can restore the old destinations |
| Production incident | A failed primary triggers one incident, an approved backup and an owner alert. The audit trail explains the switch and eventual recovery |
| Exit or outage | An operator verifies an export, serves eligible public links independently and restores the workspace without reactivating removed access |

Before each release, publish capability prerequisites, migration and rollback instructions, known limitations and the results of the relevant scenarios. Keep the default dashboard focused on shortening and finding links.
