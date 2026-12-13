# Operations and programmable links

Use PostgreSQL 15 or newer. Apply all migrations through [0021](../drizzle/0021_tool_jobs.sql) with `npm run db:migrate` before deploying the new build. Every redirect server must understand conditional routes. Back up the database first. Keep using the normal shortening screen if you only need a personal link.

## Preview a change

Choose the workspace, then open **Tools → Operations → Routing & change sets**. Select a link you can edit. To start from a personal link, use **Links → ⋯ → History and monitoring → Routing, drafts & automation**.

The personal Links list starts with 12 rows and searches all links in the current personal view. **Show more links** expands to 50 and then adds up to 50 more at a time. Workspace directories have their own pagination.

Enter a destination or an ordered JSON rule list. **Stage and add another** collects up to 100 links. **Simulate** evaluates a hypothetical authorized visit without fetching a destination, reserving a click or persisting a draft. Password prompts, expiry, scheduling, caps and current backup state take precedence. An actual visitor must still pass access checks.

Rules combine conditions with AND. The first matching rule wins. Use lower-case device names, primary language, two-letter country, UTC instants (inclusive `after`, exclusive `before`) or `unknown`. An empty list selects the default. The simulator rejects shadowed rules. Country comes from `x-vercel-ip-country`. Set `ROUTING_RETURNING=on` only with a trusted proxy that strips incoming routing headers and supplies `x-linkify-consented: yes` and `x-linkify-returning` from an explicitly consented source. Privacy mode suppresses returning status. Routing conditions never authorize access.

**Save draft** captures the base revisions. **Review & simulate** shows the proposed configuration and current dependencies. **Apply draft** locks all targets and rechecks revisions and edit access. A single conflict aborts the transaction. **Roll back** makes a new revision and pauses newly created links. It preserves clicks, credentials and grants. An explicit publication rollback restores the original audience. See [controlled changes](controlled-changes.md) for protection and approval requirements. Rebuild stale drafts after reviewing intervening edits.

### Dependencies and monitoring

Register offline placements on a link. Scan an approved public site root or `https://github.com/owner/repository` to find absolute short URLs, source paths and fragments. Scans are manual and limited to 20 pages or text files, 256 KiB per response, and 500 matched references. Large Git trees may exceed the response limit. Only the connecting user can see scan evidence, and they must still have edit rights. Disconnect deletes that scan's evidence. Results older than seven days are marked stale. Referrer hints are domains inferred from retained visits when privacy and analytics permissions allow. Missing evidence is inconclusive.

Enable monitoring on the link and schedule [the runner](workspaces.md). Host changes and changes to a whitespace-normalized content digest generate review signals. Dynamic content can produce noise. Opt in individually to archive eligible public pages without passwords or query strings. Set `ARCHIVE_ENDPOINT` to an operator-controlled public HTTPS endpoint and `ARCHIVE_SECRET` to an independent signing key. Verify the hex HMAC-SHA256 of the raw JSON body against `x-linkify-signature`. The payload includes link ID, final host, digest and captured text. Treat it as untrusted content. Do not serve it as active HTML. Captures are independent of failover. Expiry and click alerts fire once through the existing event queue. A configured webhook enables external delivery.

## Large organizations

People & teams supports name, exact email, role, team and suspension filters. Pages contain 100 members or links. Team rosters reflect the current member page. Owners can create link roles combining `open,view,edit,stats`. Grant them from the link inspector. A member can request a known code without receiving destination details. Managers can approve 30 days of open access, deny or confirm existing grants. Use the inspector for revocation. Administration exports omit raw IPs, user agents and metadata.

Preview a CSV in **Tools → Operations → Bulk membership**. The header must be `email,action,role`. Use an existing account email, `invite` or `role`, and `member` or `guest`. Up to 10,000 rows fit within the 1.5 MB request limit. The first row per email wins. Changing someone to guest removes direct grants, teams and workspace credentials. The importer skips administrators for role changes, the operator, service users and SCIM identities. Start a reviewed job and run 25 rows at a time manually or use the scheduled runner. Pause, resume or cancel between transactions. A suspended or demoted operator blocks future batches. Removing membership clears the operator's jobs. Results contain sensitive seven-day invitation tokens. Deliver each privately. Keep `BETTER_AUTH_SECRET` stable until invitations expire.

## Links as Code

Use Node 24 and [the v1 schema](linkify.schema.json). Save a file named `linkify.yaml`.

```yaml
version: 1
links:
  handbook:
    code: guide
    url: https://example.org/guide
    rules:
      - device: mobile
        language: en
        url: https://example.org/mobile
    environments:
      staging:
        code: guide-stage
        url: https://staging.example.org/guide
```

```sh
npm run linkify -- validate
export LINKIFY_URL=https://links.example.org
# Supply LINKIFY_KEY from your secret manager.
LINKIFY_CONTEXT='{"device":"mobile","language":"en"}' npm run linkify -- diff
npm run linkify -- plan
npm run linkify -- apply PLAN_ID
npm run linkify -- drift
npm run linkify -- rollback PLAN_ID
LINKIFY_ENV=pr-42 npm run linkify -- preview
```

Use a workspace-bound key with `links:read` for simulation and drift detection. Writes also require `links:write`. Plans belong to the same actor and workspace. `LINKIFY_ENV` defaults to production. Environment and resource name identify a managed link. Choose distinct codes, since all workspaces share one redirect namespace. Omission leaves existing resources alone. Explicit `retire: true` pauses a managed link and clears its fallback. A preview prefixes the code and expires after 24 hours. Drift exits with status 2. CLI destinations are redacted. A URL may contain a variable such as `${LINKIFY_VAR_PATH}`. Expansion occurs locally. The resolved destination is visible to authorized editors, stored in history and sent to visitors. Never put credentials in a redirect.

[GitHub Actions](../.github/workflows/linkify.yml) checks manifests and optionally validates local documentation files and Markdown or HTML anchors with `LINKIFY_DOCS_ORIGIN` and `LINKIFY_DOCS_ROOT`. Set the repository variable `LINKIFY_URL` and secret `LINKIFY_READ_ONLY_KEY` for same-repository PR simulations. Forks run offline validation only. Protect the `linkify-deploy` environment and store `LINKIFY_DEPLOY_KEY` there for manual deployments from main. Use a separate preview workspace or instance for isolation. The MCP tool `investigate_links` supports `impact`, `broken`, `unused` and `offboarding`. Traffic requires analytics scope. Offboarding counts require organization administration.

## Identity and recovery

The optional connector binds one organization per installation. Set `SCIM_ORG_ID`, a random `SCIM_TOKEN` of at least 32 characters, and enable **Developer integrations** and **Enterprise sign-in and provisioning** under **Features**. Enable **Multiple teams** before synchronizing groups. Use bearer authentication at `/api/scim/v2/Users` and `/api/scim/v2/Groups`. Provision new accounts with email as `userName` and the immutable OIDC subject as `externalId`. Existing local emails cannot be claimed. Map group members by returned resource ID. Group creation grants viewer membership. SCIM supports lists, equality filters, create, replace, delete, active/displayName replacements and single group membership patches. Suspend with `active=false`. Membership and workspace keys are checked on each request. Personal data stays separate.

For organization sign-in set `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` and `OIDC_JWKS_URL`. Use HTTPS and register `/api/auth/callback/work` on the application origin. The provider must issue a signed ID token with matching issuer, audience, subject and verified email. Require MFA at the provider. This path is restricted to provisioned ordinary members. Keep independent local owners with TOTP and offline recovery material. For a drill, stop the test provider, verify a local sign-in and workspace access, then restore the provider and confirm suspended members remain blocked. Never disable last-owner protection. Service users receive a one-time 90-day API key. Grant only the team or link permissions they need. Suspend or remove the service membership to revoke access.

## Encrypted snapshots and restore drills

Install the PostgreSQL client tools on a backup worker. Set `PGHOST`, `PGDATABASE`, `PGUSER`, `PGPASSFILE` and `BACKUP_KEY` through a protected environment. Generate a 32-byte key with `openssl rand -hex 32`. Keep a second copy in a separate recovery vault, record the key version alongside each snapshot and test retrieval before rotating. Retain old keys while their snapshots exist. Default retention is 14 completed files per folder, configurable with `BACKUP_KEEP`.

Schedule the following command daily with cron or your platform scheduler, e.g. `15 2 * * *`. Monitor nonzero exits and the age of the last completed file. Copy snapshots off the host.

```sh
node scripts/snapshot.mjs backup /var/backups/linkify
```

The worker encrypts a custom-format pg_dump using AES-256-GCM. It includes accounts, ownership, grants, links, history, credentials and audit records. Restore only to a new isolated database with no application, external network or job runner attached.

```sh
set -eo pipefail
node scripts/snapshot.mjs verify "$SNAPSHOT"
createdb linkify_drill
time node scripts/snapshot.mjs restore "$SNAPSHOT" | pg_restore --exit-on-error --no-owner -d linkify_drill
psql linkify_drill -c 'select count(*) from links' -c 'select count(*) from memberships'
```

Record the backup cutoff, latest restored audit timestamp, missing writes and elapsed recovery time against your recovery objectives. Reconcile revoked memberships, keys, sessions, deleted links and pending deliveries using current authoritative records before considering any live cutover. Verify restricted, expired and paused links stay inaccessible. A drill must never replace a live database. Reconcile independently published static exports separately.
