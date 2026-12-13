# Controlled changes, automation and recovery

## Deployment

Back up PostgreSQL and test restoration before upgrading. Use PostgreSQL 15 or newer and Node 24, run `npm ci`, `npm run db:migrate` and `npm run build`. Deploy the dashboard, redirect handlers and workers together. Migrations 0013–0016 add publishing controls, workflow events, reviewed public access and retention overrides. A schema push misses the SQL functions and triggers. For a deployment rollback, stop writers and workers, restore the pre-upgrade backup in isolation and reconcile later writes and revocations before switching traffic.

The ordinary Links page works with no organization, identity provider, monitor, Terraform installation or recovery server. For organizations see [workspace setup](workspaces.md). For CLI, scoped keys, OAuth and SCIM see [operations](operations.md). The OIDC callback for this version is `/api/auth/callback/work`. Register the new URI before switching over. Use HTTPS with a DNS hostname for passkeys. Local development can use `localhost`.

## Review a launch

1. An owner who manages a link can protect it under **Tools → Operations** in the selected workspace. Owners can also choose selected links, all public links or all organization links under **Publishing and retention**. Grant another person management on each affected link before enabling protection. Workspace administration alone does not grant destination access.
2. Open **Routing, drafts & automation** from the link inspector or select **Routing & change sets** in Operations. Edit the default URL or ordered routes. Choose visitor inputs and a UTC time. **Replay version** compares the selected revision with the edited draft. This estimates one authorized scenario. Current password requirements and counters apply. Historical membership, backup health and visitor history are unknown. No traffic is generated.
3. Stage more links if needed. Add a reason and optionally a future UTC publication time. Save the draft. A protected link rejects immediate configuration writes and deletion. The ordinary creation form still creates internal links. When the resulting public link is protected, publishing it creates a review draft. Restricting access is immediate. Configure backup destinations before enabling protection.
4. A different manager opens **Recent changes → Review & simulate**. Check destination changes, routing, audience, printed material and source coverage. Approve or reject. New managed links require a workspace owner or administrator for review. Changing items, timing or reason invalidates approval. An author can withdraw a pending draft.
5. The author or recorded reviewer can apply an eligible draft. Publication checks current permissions, any originating credential, policy and target revisions again. One conflict aborts the whole set. Rebuild stale drafts. **Roll back** restores the approved previous values if revisions still match. Newly created links are paused. An explicit publication rollback restores the original audience. Clicks and grants remain intact.

Run `npm run monitor` with `APP_BASE_URL` and `CRON_SECRET` for roughly minute-level polling. Alternatively schedule authenticated GET requests to `/api/internal/monitor`. Each tick checks up to ten due drafts and fifty eligible workflows before health checks. Scheduled times are earliest publication times. The included daily cron can delay them by a day. Missing approvals and conflicts leave a visible failure. Recheck permissions and reschedule or rebuild the draft.

## Automations

Open **Tools → Operations → Automation** for a single action. For a sequence with conditions and waits, use [Tools → Workflows](tools.md#health-and-workflows).

Choose a managed link. Pick a template or paste a version 1 definition under **Import or share**. Inspect the fields, run **Dry run** and enable it. Edit a copy using **Use template**. Review any destination before sharing the JSON.

```json
{
  "version": "1",
  "trigger": "expiry",
  "threshold": "7",
  "condition": "active",
  "effect": "notify",
  "destination": ""
}
```

Each definition handles one event on one link with one optional status condition and one action. There is no workflow chaining. Pause or resume pending definitions. **Replay event** rechecks eligibility and leaves a delivered event unchanged. Create a new definition to arm a new event. Execution uses the creator's current permissions.

| Trigger | Threshold |
| --- | --- |
| `expiry`, `ended` | Days remaining, or campaign expiry |
| `clicks`, `spike` | Cumulative clicks or redirected visits in the past hour. Organization traffic triggers require statistics access and analytics |
| `failure` | Consecutive failed checks on a monitored link |
| `departure` | Missing steward or departure after enabling the workflow |

Conditions are `any`, `active` and `paused`. Use a positive integer string as the threshold, including `"1"` for events without a threshold. A notification creates a link event and can reach a configured webhook. `webhook` requires a signed endpoint. Receivers should deduplicate retries by event ID. `reassign` flags the link under **Administration → Reassign stewardship**. `propose` creates a destination draft in Recent changes. A proposal remains subject to review and publication.

## Identity, domains and cleanup

- Configure `SCIM_ORG_ID`, enable integrations and provision ordinary users using SCIM. Set `SAML_ENTRY_POINT` to the HTTPS login service, `SAML_ISSUER` to the exact assertion issuer and `SAML_CERT` to the trusted signing certificate in PEM format. Literal `\n` separators are supported. Set `APP_BASE_URL` and `BETTER_AUTH_URL` to the same HTTPS origin. Use that origin as entity ID and audience, and its `/api/saml` path as the POST callback, Destination and Recipient. Sign both response and assertion. NameID must match the immutable SCIM external ID. Require MFA at the provider. Requests expire after five minutes. Keep a separate local owner with TOTP and offline recovery material.
- Under **Domain verification**, generate the TXT challenge and publish the exact value shown at `_linkify.<domain>`. Verify after propagation. Generating a new challenge clears verification. Domain control grants no membership or routing rights.
- Schedule `/api/internal/cleanup` with the same bearer secret. Set retention to zero for installation defaults or 1–3650 days for the organization. Override individual categories under **Retention by record type**. Installation limits on raw clicks and audit history still apply, by default 90 and 365 days. The current revision, pending changes and pending workflows are retained. Cleanup permanently removes expired records. Include separately stored archives, backups and exports in your deletion policy.

## MCP and Terraform

`propose_migration` accepts `from` and `to` hostnames. `propose_rollback` accepts the ID of your applied migration. Both preview by default. Saving with `save: true` requires write scope and creates a credential-bound draft. Open **Tools → Operations → Recent changes** to review and apply the draft. A revoked credential or intervening revision blocks publication.

Build the local provider in [terraform-provider](../terraform-provider) using `go test ./...` and `go build -o /absolute/plugin-dir/terraform-provider-linkify .`. Set `LINKIFY_URL` and `LINKIFY_KEY` in the environment. The key needs link read and write scopes. Point `TF_CLI_CONFIG_FILE` at a local CLI configuration containing the following block.

```hcl
provider_installation {
  dev_overrides {
    "local/linkify" = "/absolute/plugin-dir"
  }
  direct {}
}
```

Use a separate Terraform directory and protected state storage.

```hcl
terraform {
  required_providers {
    linkify = { source = "local/linkify" }
  }
}
provider "linkify" {}
resource "linkify_link" "docs" {
  name = "docs"
  code = "docs"
  url  = "https://example.org/guide"
}
```

Run `terraform plan` and `terraform apply` with the development override. Import existing managed resources with `terraform import linkify_link.docs production/docs`. Protected operations return the draft ID. Finish review and application in Operations, then refresh or import the new resource. Destroy retires the redirect by pausing it. Unmanaged links remain untouched.

## Offline recovery

The Links tab in Workspaces exports Nginx, Caddy, Cloudflare Workers, Netlify, Vercel and an emergency HTML page. Each export includes a JSON manifest explaining omissions. Check downloaded filenames, especially Netlify's `_redirects`. Review destination paths manually for secrets. Remove or replace every static copy after changes or revocations. These independent files have no automatic invalidation.

For a bounded outage window, distribute a signed snapshot to one or more standalone readers. Only simple active public redirects qualify. Restricted, protected, password-gated, scheduled, capped, routed and backup links are excluded. URLs with credentials, query strings or fragments are skipped. The snapshot is signed and readable. Protect it accordingly.

```sh
umask 077
openssl genpkey -algorithm Ed25519 -out recovery-private.pem
openssl pkey -in recovery-private.pem -pubout -out recovery-public.pem
export RECOVERY_TTL_SECONDS=300
RECOVERY_PRIVATE_KEY=recovery-private.pem node scripts/recovery.mjs sign redirects.json
export RECOVERY_PUBLIC_KEY=recovery-public.pem
node scripts/recovery.mjs verify redirects.json
node scripts/recovery.mjs serve redirects.json
```

Only the signer needs `DATABASE_URL` and the private key. Keep them off readers. The reader defaults to `127.0.0.1:3400`. Use a TLS proxy, synchronize clocks and replace files atomically. Both sides must explicitly accept 1–3600 seconds of possible staleness. Refresh well before expiry. Removing a link can take up to that window to reach disconnected readers. An invalid or expired snapshot returns 503. Unknown codes return 404. Recovery redirects do not record analytics. Use [encrypted database backups](operations.md) for a full restore.

## Local verification and release checks

The production build was exercised with isolated PostgreSQL 17 databases. Run `npm test`, `npm run typecheck` and `npm run test:integration` after building. Set `TEST_DATABASE_URL` to a disposable database ending in `_test`. The suite truncates its data. The signed SAML test also requires OpenSSL.

| Area | Local evidence |
| --- | --- |
| Chromium at desktop and mobile sizes | Fresh setup, password replacement, TOTP, virtual passkey, shortening, QR, analytics, keys, invitations, teams, suspension and resumption, guest restrictions |
| Collaboration | Editor draft, independent simulation, scheduled publication, anonymous redirect before and after approval, rollback, access review, custom role, service key, bulk invitation and audit downloads |
| Automation | Template validation, dry run, pause and replay, duplicate suppression, reassignment request and resolution |
| Integrations | Local signed SAML responses and replay rejection, local DNS TXT mismatch and match, Terraform create, plan, update, import and retire |
| Recovery | Export downloads, database pause, eligible redirect, excluded codes, modified snapshot rejection and deletion after refresh |

Before production rollout, exercise the organization's actual identity providers, public DNS and hosting targets. Test physical iOS and Android browsers, accessibility tooling, representative organization sizes, and the production scheduler and recovery time objectives. Local Chromium viewport coverage does not certify every device, role combination or provider.
