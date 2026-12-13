# Optional features and QR Studio

## Quick downloads

For a personal link, open **Links → ⋯ → QR code**. Choose Ink, Cobalt, Pine or Plum and download a 512 × 512 PNG or a scalable SVG. The preview and both files use the selected color on white. The workspace link inspector’s **Download QR** button saves a PNG directly. Neither flow needs QR Studio.

![Quick QR preview and both download formats](images/qr.webp)

### Download through the API

Use the short **code**, without its leading slash, in `GET /api/qr/:code`. An API key needs `links:read` and view access to the link. The key determines the workspace. A signed-in browser can specify the workspace with `org`.

```sh
curl --fail --show-error --silent \
  -H "Authorization: Bearer $LINKIFY_KEY" \
  "$LINKIFY_URL/api/qr/launch?format=svg&color=Cobalt" \
  --output launch.svg
```

Set `LINKIFY_URL` to your installation’s origin and supply `LINKIFY_KEY` from your secret manager. Omit `format` for PNG. Color names are case-sensitive. An omitted or unrecognized color produces black ink. Both responses set `Cache-Control: private, no-store`.

## Enable only what you use

Choose **Customize in QR Studio** in the dialog to start with that link, or open **Tools → QR Studio**. Personal activation affects your account. For team work, switch to a workspace and open **Tools → Features**. QR Studio requires no background worker or external image service.

| Control | Who decides | Effect |
| --- | --- | --- |
| Account → Instance administration → Settings | Instance administrator | Allow or suspend QR Studio across the installation. `LINKIFY_QR_STUDIO=off` overrides the switch |
| Tools → Features | Individual account | Enable the personal studio. Existing accounts start with it off |
| Tools → Features in a workspace | Owner | Enable the studio for active, non-guest members. Existing organizations start with it off |
| People → Team shortcuts | Team lead or workspace administrator | Suggest Operations or QR Studio for members of that team |
| Features → My shortcuts | Individual account | Follow team defaults, always pin or keep in More. Any team can suggest a pin. Explicit personal choices win across workspaces |

Pins affect navigation. They cannot enable a disabled service, grant link access or cancel a running job. Operations previews run on demand. Scheduled workflows require [the runner](operations.md). Workspace owners continue to control the directory, analytics, integrations, multiple teams, org chart and configured enterprise providers independently.

**Turning Studio off** preserves designs and published placements. Check the counts and retire any codes that must stop before confirming. The workspace count covers placements you manage. Instance administrators see installation totals. New studio operations check availability and current membership on the server. An open batch stops at the next access check. Previously downloaded files and static payloads cannot be recalled.

## Design and export

Use a dynamic short link when a destination may change. The link still enforces its original audience, password, schedule, expiry and click limit. A regular QR encodes the short code. Renaming or deleting that code affects printed copies. For a stable placement address, register a print run before downloading.

Choose ink, an optional gradient, frame, caption, centre logo and print width. Logos accept PNG, JPEG or WebP up to 3 MB. They are resized in the browser. The editor checks a minimum 4.5:1 contrast against white, at least four clear modules and a module size of 0.4 mm or more. Width is 20–150 mm. Captions extend the height. On phones use **Preview** to jump to the output.

- **PNG** gives a raster image with at least 300 pixels per inch at the selected width.
- **SVG** keeps the code vector-based and embeds any raster logo.
- **PDF** sets the physical page width. Print at actual size, with scaling disabled.

Save up to 20 designs per scope. The design includes the logo and caption. Keep secrets out of both. Members can reuse shared designs and save their own copies. Only the creator can update or delete a saved design. An update affects future exports. Existing printed designs stay unchanged.

## Static codes and batches

Static Wi-Fi (WPA or open), vCard, calendar (UTC), payment, geographic location and website codes are generated in your browser. The server checks availability before download without receiving the payload. Anyone who obtains a static code can read it. Payment codes encode an address or URI. Confirm the recipient with the intended payment app before distribution.

Choose **Batch** and paste or upload a CSV with up to 100 data rows and a 150 KB limit.

```csv
name,url
Lobby,https://go.example.com/menu
"Table, west",https://go.example.com/specials
```

Fix each flagged row, then download a ZIP containing numbered SVG files and a JSON manifest with names and URLs. Protect the manifest like the original CSV. Pause and resume in the same open Batch tab. Leaving it, reloading or changing the design or CSV clears progress. The browser holds the files in memory. An access check runs at each ten-row boundary and before download. This does not create links or placement records.

## Manage printed copies

1. Choose a link you manage. Save or select a design. Open **Register a print run** and enter location, run, responsible person and quantity.
2. Choose **Create placement QR** and download the new code. Its `/q/<id>` URL resolves by link ID, even after a short-code rename. Reuse the design for additional locations and give each its own placement.
3. Scan a physical sample and confirm the intended destination before marking it verified. **Inventory** compares the destination, routing rules and fallback settings with the last recorded configuration. A domain change may require reprinting. Old placements that lack a dedicated URL appear as untracked.
4. Retiring a placement stops its URL, leaving the underlying link and other placements active. Deleting a link removes its placements. Keep the original domain routed to Linkify as long as printed codes use it.

Link viewing allows regular QR generation. Placement management requires link management permission. Only viewers with statistics access see visit counts. The counts cover retained successful redirects. QR visits include any use of that placement URL, including forwarded copies. Other visits use the regular link. Counts cannot verify that a camera was involved. Analytics-disabled workspaces retain access checks and click caps without recording visits.

## Upgrade and verification

Back up PostgreSQL and verify a restore. Apply all pending migrations, including [0019](../drizzle/0019_studio.sql), with `npm run db:migrate` and deploy every redirect server before issuing placement URLs. Route `/q/*` to Linkify. A schema push omits the lifecycle triggers and view. Rolling back to an old server removes placement resolution, so keep a compatible redirect service running for distributed codes.

The `resource_events` database view projects event IDs, scope, owner, resource type and ID, action and time from revisions, audits and retained visits. It excludes URLs, static payloads and visitor details. Revision and usage rows reflect current ownership. Consumers must check current resource access. Placement creation uses the same job ID across retries.

For an upgrade rehearsal use an empty local PostgreSQL database whose name ends in `_test`. Apply migrations through 0018 using that release, then return to this checkout. Set both `DATABASE_URL` and `TEST_DATABASE_URL` to the disposable database. Run these commands separately from the integration suite, which truncates data.

```sh
node tests/qr-upgrade.fixture.ts seed
npm run db:migrate
node tests/qr-upgrade.fixture.ts verify
```

The fixture checks the personal link, published bio, roles, pins, analytics, team counts and pending link events. Also test a fresh installation and measure real traffic before rollout. A local ten-request smoke check with no queued events recorded median redirect times of 10.93 ms before and 9.69 ms after migration. Dashboard medians were 30.65 ms and 34.77 ms. These samples are too small to establish a performance trend.

Before a print run, scan sample PNG, SVG and PDF outputs on physical iOS and Android devices. Include your densest payload, largest logo and smallest print size. Confirm retirement, password entry and a changed destination using actual printed copies.
