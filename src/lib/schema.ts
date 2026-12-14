import { sql } from 'drizzle-orm'
import type { ClickOutcome } from './click-stats'
import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  bigint,
  jsonb,
  index,
  uniqueIndex,
  date,
  primaryKey,
  check,
  foreignKey,
} from 'drizzle-orm/pg-core'

// ---------- better-auth core tables ----------

export const user = pgTable(
  'user',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    // better-auth username plugin: optional sign-in alternative to email,
    // stored lowercased; displayUsername keeps the casing as typed.
    username: text('username').unique(),
    displayUsername: text('display_username'),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    role: text('role').notNull().default('user'),
    twoFactorEnabled: boolean('two_factor_enabled').default(false),
    mustEnrollTwoFactor: boolean('must_enroll_two_factor').notNull().default(false),
    mustChangePassword: boolean('must_change_password').notNull().default(false),
    // Only the account created through first-run setup receives this marker.
    // The partial unique index makes concurrent bootstrap requests atomic.
    bootstrapOwner: boolean('bootstrap_owner').notNull().default(false),
    // Set when an admin leaves. The account can't sign in, but keeps its links
    // (which still redirect) until another admin takes them over.
    deactivatedAt: timestamp('deactivated_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('user_single_bootstrap_owner_idx')
      .on(t.bootstrapOwner)
      .where(sql`${t.bootstrapOwner} = true`),
  ],
)

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const twoFactor = pgTable('two_factor', {
  id: text('id').primaryKey(),
  secret: text('secret').notNull(),
  backupCodes: text('backup_codes').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  verified: boolean('verified').default(true),
  failedVerificationCount: integer('failed_verification_count').default(0),
  lockedUntil: timestamp('locked_until'),
})

export const passkey = pgTable('passkey', {
  id: text('id').primaryKey(),
  name: text('name'),
  publicKey: text('public_key').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  credentialID: text('credential_id').notNull(),
  counter: integer('counter').notNull(),
  deviceType: text('device_type').notNull(),
  backedUp: boolean('backed_up').notNull(),
  transports: text('transports'),
  createdAt: timestamp('created_at').defaultNow(),
  aaguid: text('aaguid'),
})

// ---------- app tables ----------

/**
 * Accounts whose links a guest (role 'guest') may view, read-only. A guest
 * sees nothing that isn't listed here, including their own (they own none).
 */
export const guestAccess = pgTable(
  'guest_access',
  {
    guestId: text('guest_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.guestId, t.ownerId] })],
)

// Better Auth owns identity. Membership and team permissions live in Linkify.
export const instanceOptions = pgTable('instance_options', {
  studio: boolean('studio').notNull().default(true),
  id: integer('id').primaryKey(),
  creation: boolean('creation').notNull().default(true),
})
export const workspacePreferences = pgTable('workspace_preferences', {
  studio: boolean('studio').notNull().default(false),
  studioPin: text('studio_pin').notNull().default('team'),
  hideTools: boolean('hide_tools').notNull().default(false),
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  tools: boolean('tools').notNull().default(false),
  collections: boolean('collections').notNull().default(false),
})
export const organizations = pgTable('organizations', {
  studio: boolean('studio').notNull().default(false),
  id: text('id').primaryKey(),
  multiple: boolean('multiple').notNull().default(true),
  hierarchy: boolean('hierarchy').notNull().default(false),
  identity: boolean('identity').notNull().default(true),
  directory: boolean('directory').notNull().default(false),
  analytics: boolean('analytics').notNull().default(true),
  integrations: boolean('integrations').notNull().default(true),
  name: text('name').notNull(),
})

export const memberships = pgTable(
  'memberships',
  {
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    managerId: text('manager_id'),
    suspendedAt: timestamp('suspended_at'),
    expiresAt: timestamp('expires_at'),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.userId] }),
    index('memberships_user_idx').on(t.userId, t.organizationId),
    check('membership_role', sql`${t.role} in ('owner', 'admin', 'member', 'guest')`),
  ],
)

export const teams = pgTable(
  'teams',
  {
    studioPin: boolean('studio_pin').notNull().default(false),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id),
    id: text('id').notNull(),
    name: text('name').notNull(),
    parentId: text('parent_id'),
    tools: boolean('tools').notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.organizationId, t.id] })],
)

export const teamMembers = pgTable(
  'team_members',
  {
    organizationId: text('organization_id').notNull(),
    teamId: text('team_id').notNull(),
    userId: text('user_id').notNull(),
    role: text('role').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.teamId, t.userId] }),
    foreignKey({
      name: 'team_members_team_fk',
      columns: [t.organizationId, t.teamId],
      foreignColumns: [teams.organizationId, teams.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'team_members_membership_fk',
      columns: [t.organizationId, t.userId],
      foreignColumns: [memberships.organizationId, memberships.userId],
    }).onDelete('cascade'),
    check('team_member_role', sql`${t.role} in ('lead', 'editor', 'viewer')`),
  ],
)

export const links = pgTable(
  'links',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique(),
    url: text('url').notNull(),
    title: text('title'),
    tags: text('tags')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    passwordHash: text('password_hash'),
    status: text('status').notNull().default('active'),
    startsAt: timestamp('starts_at'),
    expiresAt: timestamp('expires_at'),
    expiredRedirectUrl: text('expired_redirect_url'),
    maxClicks: integer('max_clicks'),
    privacyEnabled: boolean('privacy_enabled').notNull().default(false),
    clickCount: integer('click_count').notNull().default(0),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id').references(() => organizations.id),
    stewardId: text('steward_id').references(() => user.id, { onDelete: 'set null' }),
    creatorId: text('creator_id').references(() => user.id, { onDelete: 'set null' }),
    audience: text('audience').notNull().default('private'),
    listed: boolean('listed').notNull().default(false),
    rules: jsonb('rules').notNull().default([]),
    managedKey: text('managed_key'),
    revision: integer('revision').notNull().default(1),
    changedBy: text('changed_by'),
    changeReason: text('change_reason'),
    backupUrl: text('backup_url'),
    usingBackup: boolean('using_backup').notNull().default(false),
    teamId: text('team_id'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('link_workspace').on(t.organizationId, t.id),
    check('link_audience', sql`${t.audience} in ('private','members','public')`),
    uniqueIndex('managed_personal').on(t.userId, t.managedKey),
    uniqueIndex('managed_org').on(t.organizationId, t.managedKey),
    index('links_directory').on(t.organizationId, t.code),
    index('links_code_idx').on(t.code),
    index('links_user_idx').on(t.userId),
    index('links_organization_idx').on(t.organizationId, t.teamId),
    check('link_owner', sql`(${t.userId} is null) <> (${t.organizationId} is null)`),
    check('link_team_owner', sql`${t.teamId} is null or ${t.organizationId} is not null`),
    foreignKey({ columns: [t.organizationId, t.teamId], foreignColumns: [teams.organizationId, teams.id] }),
  ],
)

export const invitations = pgTable('invitations', {
  hash: text('hash').primaryKey(),
  organizationId: text('organization_id')
    .notNull()
    .references(() => organizations.id),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  invitedBy: text('invited_by')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  role: text('role').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
})

export const linkGrants = pgTable(
  'link_grants',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    linkId: text('link_id').notNull(),
    userId: text('user_id'),
    teamId: text('team_id'),
    permission: text('permission').notNull(),
    expiresAt: timestamp('expires_at'),
    reviewedAt: timestamp('reviewed_at'),
    grantedBy: text('granted_by').notNull(),
  },
  (t) => [
    check('grant_recipient', sql`(${t.userId} is null) <> (${t.teamId} is null)`),
    foreignKey({
      name: 'grant_link',
      columns: [t.organizationId, t.linkId],
      foreignColumns: [links.organizationId, links.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'grant_member',
      columns: [t.organizationId, t.userId],
      foreignColumns: [memberships.organizationId, memberships.userId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'grant_team',
      columns: [t.organizationId, t.teamId],
      foreignColumns: [teams.organizationId, teams.id],
    }).onDelete('cascade'),
    index('grants_link').on(t.linkId, t.userId, t.teamId),
  ],
)

export const revisions = pgTable(
  'link_revisions',
  {
    linkId: text('link_id')
      .notNull()
      .references(() => links.id, { onDelete: 'cascade' }),
    revision: integer('revision').notNull(),
    actor: text('actor'),
    reason: text('reason'),
    config: jsonb('config').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.linkId, t.revision] })],
)

export const placements = pgTable('placements', {
  printRun: text('print_run'),
  verifiedAt: timestamp('verified_at'),
  destinationHash: text('destination_hash'),
  designId: text('design_id'),
  printBase: text('print_base'),
  id: text('id').primaryKey(),
  linkId: text('link_id')
    .notNull()
    .references(() => links.id, { onDelete: 'cascade' }),
  label: text('label').notNull(),
  owner: text('owner').notNull(),
  quantity: integer('quantity'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  retiredAt: timestamp('retired_at'),
})

export const monitors = pgTable(
  'monitors',
  {
    linkId: text('link_id')
      .primaryKey()
      .references(() => links.id, { onDelete: 'cascade' }),
    backups: text('backups')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    archive: boolean('archive').notNull().default(false),
    baseline: text('baseline'),
    destinationHost: text('destination_host'),
    expected: text('expected'),
    autoReturn: boolean('auto_return').notNull().default(true),
    failures: integer('failures').notNull().default(0),
    successes: integer('successes').notNull().default(0),
    lastCheck: timestamp('last_check'),
    nextCheck: timestamp('next_check').notNull().defaultNow(),
    lastResult: text('last_result'),
    webhook: text('webhook'),
    secret: text('secret'),
  },
  (t) => [index('monitor_due').on(t.nextCheck)],
)

export const events = pgTable(
  'link_events',
  {
    id: text('id').primaryKey(),
    linkId: text('link_id')
      .notNull()
      .references(() => links.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    attempts: integer('attempts').notNull().default(0),
    nextAttempt: timestamp('next_attempt'),
    deliveredAt: timestamp('delivered_at'),
  },
  (t) => [index('event_due').on(t.nextAttempt), index('event_link').on(t.linkId, t.createdAt)],
)

export const clicks = pgTable(
  'clicks',
  {
    placementId: text('placement_id'),
    id: text('id').primaryKey(),
    linkId: text('link_id')
      .notNull()
      .references(() => links.id, { onDelete: 'cascade' }),
    viaBackup: boolean('via_backup').notNull().default(false),
    timestamp: timestamp('timestamp').notNull().defaultNow(),
    ip: text('ip'),
    country: text('country'),
    city: text('city'),
    userAgent: text('user_agent'),
    browser: text('browser'),
    os: text('os'),
    deviceType: text('device_type'),
    isBot: boolean('is_bot').notNull().default(false),
    referrer: text('referrer'),
    visitorHash: text('visitor_hash'),
    /** A ClickOutcome; only `redirected` clicks count toward `links.clickCount` and breakdowns. */
    outcome: text('outcome').$type<ClickOutcome>().notNull().default('redirected'),
  },
  (t) => [
    index('clicks_link_ts_idx').on(t.linkId, t.timestamp),
    index('clicks_placement_idx')
      .on(t.placementId)
      .where(sql`${t.placementId} is not null`),
    index('clicks_link_visitor_idx').on(t.linkId, t.visitorHash),
  ],
)

/**
 * Per-day click counts, rolled up from `clicks` by the cleanup cron so long
 * ranges don't scan raw clicks. `dimension` is a breakdown from click-stats.ts
 * (redirected clicks only), `outcome` (all clicks), or `unique` (distinct
 * human visitors that day); `value` is '' for null.
 * Days from max(day) + 1 onward haven't been rolled up and are read from
 * `clicks` instead.
 */
export const clickDaily = pgTable(
  'click_daily',
  {
    linkId: text('link_id')
      .notNull()
      .references(() => links.id, { onDelete: 'cascade' }),
    day: date('day').notNull(),
    dimension: text('dimension').notNull(),
    value: text('value').notNull(),
    count: integer('count').notNull(),
  },
  (t) => [primaryKey({ columns: [t.linkId, t.day, t.dimension, t.value] }), index('click_daily_day_idx').on(t.day)],
)

export const apiKeys = pgTable('api_keys', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  keyHash: text('key_hash').notNull().unique(),
  keyPrefix: text('key_prefix').notNull(),
  scopes: text('scopes')
    .array()
    .notNull()
    .default(sql`array['links:read', 'links:write', 'stats:read']::text[]`),
  expiresAt: timestamp('expires_at').notNull(),
  organizationId: text('organization_id').references(() => organizations.id),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  lastUsedAt: timestamp('last_used_at'),
})

/**
 * OAuth clients that registered themselves (RFC 7591) to connect to the MCP
 * server: Claude, ChatGPT, and other MCP hosts. Registration is open, so a
 * client is only a name and its redirect URIs until a user approves it.
 */
export const oauthClients = pgTable('oauth_clients', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  redirectUris: text('redirect_uris').array().notNull(),
  /** 'none' for public clients (PKCE only), or 'client_secret_basic' / 'client_secret_post'. */
  authMethod: text('auth_method').notNull().default('none'),
  secretHash: text('secret_hash'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

/** Single-use authorization codes, valid for a few minutes after the user approves. */
export const oauthCodes = pgTable('oauth_codes', {
  codeHash: text('code_hash').primaryKey(),
  clientId: text('client_id')
    .notNull()
    .references(() => oauthClients.id, { onDelete: 'cascade' }),
  organizationId: text('organization_id').references(() => organizations.id),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  redirectUri: text('redirect_uri').notNull(),
  codeChallenge: text('code_challenge').notNull(),
  scopes: text('scopes').array().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
})

/**
 * A user's approval of one client: the current access and refresh token
 * (hashed). Refreshing rotates both in place; deleting the row disconnects
 * the app.
 */
export const oauthGrants = pgTable(
  'oauth_grants',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id').references(() => organizations.id),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    scopes: text('scopes').array().notNull(),
    accessTokenHash: text('access_token_hash').notNull().unique(),
    accessExpiresAt: timestamp('access_expires_at').notNull(),
    refreshTokenHash: text('refresh_token_hash').notNull().unique(),
    refreshExpiresAt: timestamp('refresh_expires_at').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at'),
  },
  (t) => [index('oauth_grants_user_idx').on(t.userId)],
)

// Better Auth's distributed rate-limit store. This is separate from the
// application's fixed-window counters because Better Auth uses epoch millis.
export const authRateLimit = pgTable('auth_rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
})

// Fixed-window rate limit counters, e.g. 'pw:<linkId>:<ipHash>' or 'create:<userId>'.
export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  resetAt: timestamp('reset_at').notNull(),
})

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    action: text('action').notNull(),
    organizationId: text('organization_id').references(() => organizations.id),
    actorUserId: text('actor_user_id').references(() => user.id, { onDelete: 'set null' }),
    targetType: text('target_type'),
    targetId: text('target_id'),
    ip: text('ip'),
    userAgent: text('user_agent'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('audit_logs_created_at_idx').on(t.createdAt), index('audit_logs_actor_idx').on(t.actorUserId)],
)

export type Link = typeof links.$inferSelect
export type Click = typeof clicks.$inferSelect
export type ApiKey = typeof apiKeys.$inferSelect
export type OAuthClient = typeof oauthClients.$inferSelect
export type AuditLog = typeof auditLogs.$inferSelect

export const changeSets = pgTable('change_sets', {
  id: text('id').primaryKey(),
  actor: text('actor')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  organizationId: text('organization_id').references(() => organizations.id),
  environment: text('environment').notNull(),
  credential: text('credential'),
  reviewer: text('reviewer'),
  approvedAt: timestamp('approved_at'),
  scheduledAt: timestamp('scheduled_at'),
  cancelledAt: timestamp('cancelled_at'),
  failure: text('failure'),
  reason: text('reason'),
  items: jsonb('items').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  appliedAt: timestamp('applied_at'),
  revertedAt: timestamp('reverted_at'),
})
export const sources = pgTable(
  'sources',
  {
    id: text('id').primaryKey(),
    actor: text('actor')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id').references(() => organizations.id),
    root: text('root').notNull(),
    checked: timestamp('checked'),
    coverage: text('coverage'),
  },
  (t) => [index('source_actor').on(t.actor, t.organizationId)],
)
export const evidence = pgTable(
  'evidence',
  {
    sourceId: text('source_id')
      .notNull()
      .references(() => sources.id, { onDelete: 'cascade' }),
    linkId: text('link_id')
      .notNull()
      .references(() => links.id, { onDelete: 'cascade' }),
    path: text('path').notNull(),
    anchor: text('anchor').notNull().default(''),
    seen: timestamp('seen').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.sourceId, t.linkId, t.path, t.anchor] }), index('ref_link').on(t.linkId)],
)
export const operations = pgTable(
  'operations',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id),
    actor: text('actor')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    rows: jsonb('rows').notNull(),
    cursor: integer('cursor').notNull().default(0),
    state: text('state').notNull().default('draft'),
    results: jsonb('results').notNull().default([]),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('jobs_due').on(t.state, t.createdAt)],
)
export const customRoles = pgTable(
  'custom_roles',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id),
    name: text('name').notNull(),
    permissions: text('permissions').array().notNull(),
  },
  (t) => [uniqueIndex('custom_role_name').on(t.organizationId, t.name)],
)
export const accessRequests = pgTable(
  'access_requests',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    userId: text('user_id').notNull(),
    linkId: text('link_id').notNull(),
    reason: text('reason').notNull(),
    state: text('state').notNull().default('pending'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'request_member',
      columns: [t.organizationId, t.userId],
      foreignColumns: [memberships.organizationId, memberships.userId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'request_link',
      columns: [t.organizationId, t.linkId],
      foreignColumns: [links.organizationId, links.id],
    }).onDelete('cascade'),
  ],
)
export const scimIdentities = pgTable(
  'scim_identities',
  {
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id),
    externalId: text('external_id').notNull(),
    resourceId: text('resource_id').notNull(),
    kind: text('kind').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.kind, t.externalId] }),
    uniqueIndex('scim_resource').on(t.organizationId, t.kind, t.resourceId),
  ],
)
export const automations = pgTable('automations', {
  createdAt: timestamp('created_at').defaultNow().notNull(),
  id: text('id').primaryKey(),
  linkId: text('link_id')
    .notNull()
    .references(() => links.id, { onDelete: 'cascade' }),
  actor: text('actor')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  paused: boolean('paused').default(false).notNull(),
  effect: text('effect').notNull().default('notify'),
  destination: text('destination'),
  condition: text('condition').notNull().default('any'),
  trigger: text('trigger').notNull(),
  threshold: integer('threshold').notNull(),
  fired: timestamp('fired'),
})

export const controls = pgTable('controls', {
  organizationId: text('organization_id')
    .primaryKey()
    .references(() => organizations.id, { onDelete: 'cascade' }),
  policy: text('policy').notNull().default('standard'),
  retention: integer('retention'),
  windows: jsonb('windows').$type<Record<string, number>>().notNull().default({}),
  domain: text('domain'),
  challenge: text('challenge'),
  verifiedAt: timestamp('verified_at'),
})
export const protections = pgTable('protections', {
  linkId: text('link_id')
    .primaryKey()
    .references(() => links.id, { onDelete: 'cascade' }),
})
export const samlRequests = pgTable('saml_requests', {
  id: text('id').primaryKey(),
  value: text('value').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const bioPages = pgTable('bio_pages', {
  id: text('id')
    .primaryKey()
    .default(sql`gen_random_uuid()::text`),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  org: text('org').references(() => organizations.id, { onDelete: 'cascade' }),
  domain: text('domain').unique(),
  code: text('code'),
  verified: boolean('verified').default(false).notNull(),
  revision: integer('revision').notNull().default(0),
  handle: text('handle').unique().notNull(),
  draft: jsonb('draft').$type<import('./bio').Bio>().notNull(),
  live: jsonb('live').$type<import('./bio').Bio>(),
})

export const qrDesigns = pgTable(
  'qr_designs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    organizationId: text('organization_id').references(() => organizations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    style: jsonb('style').$type<import('./qr-studio').Design>().notNull(),
    revision: integer('revision').notNull().default(1),
  },
  (t) => [index('qr_design_scope').on(t.organizationId, t.userId)],
)

export const pageVersions = pgTable('page_versions', {
  id: text('id')
    .primaryKey()
    .default(sql`gen_random_uuid()::text`),
  page: text('page')
    .notNull()
    .references(() => bioPages.id, { onDelete: 'cascade' }),
  profile: jsonb('profile').$type<import('./bio').Bio>().notNull(),
  created: timestamp('created').notNull().defaultNow(),
})
export const platformAssets = pgTable(
  'platform_assets',
  {
    id: text('id').primaryKey(),
    kind: text('kind').notNull(),
    owner: text('owner')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    org: text('org').references(() => organizations.id, { onDelete: 'cascade' }),
    link: text('link').references(() => links.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    config: jsonb('config').notNull().default({}),
    enabled: boolean('enabled').notNull().default(true),
    created: timestamp('created').notNull().defaultNow(),
    due: timestamp('due'),
    expires: timestamp('expires'),
  },
  (t) => [
    index('asset_scope').on(t.org, t.owner, t.kind),
    index('asset_link').on(t.link),
    index('asset_due').on(t.kind, t.due),
  ],
)
export const platformEvents = pgTable(
  'platform_events',
  {
    id: text('id').primaryKey(),
    asset: text('asset').notNull(),
    kind: text('kind').notNull(),
    detail: jsonb('detail').notNull().default({}),
    created: timestamp('created').notNull().defaultNow(),
  },
  (t) => [index('event_asset_time').on(t.asset, t.created)],
)
export const secureShares = pgTable(
  'secure_shares',
  {
    id: text('id').primaryKey(),
    owner: text('owner')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    recipient: text('recipient'),
    password: text('password'),
    remaining: integer('remaining').notNull(),
    backend: text('backend').notNull(),
    bytes: integer('bytes').notNull(),
    content: text('content'),
    encrypted: boolean('encrypted').notNull(),
    expires: timestamp('expires').notNull(),
    created: timestamp('created').notNull().defaultNow(),
  },
  (t) => [index('share_owner').on(t.owner)],
)
