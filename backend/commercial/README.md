# Commercial test deployment

Dedicated Supabase project: `sdrjvmnuoyztwmoxeesq`; no other projects were modified.

The PostgreSQL schema and `commercial-api` Edge Function are deployed. Function JWT verification remains **enabled**. The function additionally validates the current Auth user on each request and requires an enabled server-owned role binding. Browser code only contains the publishable key. Tables have RLS enabled and no anon/authenticated table or privileged RPC grants; only the authenticated Edge service operates them.

## Included

- Seven roles include platform admin, merchant, agent, support, finance, operations and merchant staff. A second merchant verifies isolation.
- Password login, token refresh, logout, user creation via official Auth admin API, role binding, account enable/disable, own password change.
- Persistent merchant and agent/subagent records, plan and character-pack catalog, USD test orders, idempotent test credit, transactionally updated wallet/character grants, paired debit/credit journal and test commissions.
- Cross-account merchant/support threads, replies, acceptance and close. Finance cannot read support messages. These are support tickets, not social-platform messages.
- Collection configuration drafts, maintenance records, audit trail.
- Admin translation rule storage and a 41-target-language UI catalog plus auto detection. Settings do not yet propagate into desktop clients; the catalog does not certify provider language support.

## Commercial web console
Serve `web-console/` as the static root. Keep the origin allowlist in edge.ts aligned with the hosted console. The preview has no Supabase session and uses fixture data only. Themes a/b/c/d use the same client-side 24-line simulation, adapted from the supplied Haituo dashboard. The authenticated console lists model configuration, enablement, key availability and average latency when sampled. The five simulated monitors have no live telemetry feed.

For a new database apply schema, controls, translation, staff-profile, staff-models, quota-lock, invitations, characters-only, model-pools, usage, pool-families, inbox, admin-center and workspace-roles SQL files in order. Avoid replaying already applied migrations. Package edge.ts as index.ts alongside translation-core.mjs and notifications.mjs. Retain JWT verification. Provider credentials are server environment values named by credentialName. Each provider/model/slot combination is unique. Positive slot numbers can be added as needed. Character-based costs are estimates.

Admin-only notification_drafts and notification_save persist optional destinations and event selections in ht_settings under notify_telegram and notify_whatsapp. Delivery is always disabled. No notification worker, sending or webhook registration is performed. Reserve HAITUO_TELEGRAM_BOT_TOKEN and HAITUO_WHATSAPP_ACCESS_TOKEN in server secrets for future delivery. Never put a token into draft fields or the browser. Before enabling WhatsApp verify recipient opt-in and the approved template. UI presets group operations and finance events.

## Verification

`verify.sql` runs in a transaction and rolls back its fixture users and transactions. Covers 17 invariants including scope isolation, duplicate credit, character grants, support conversations, disabled actors and RPC grants. Separate HTTP checks verify eight actual Auth logins and role snapshots. `HTTP-TEST-RESULTS.txt` records the live integration exercise. UI tests: `node console.test.cjs` covers 50 role/page renders and HTML escaping. Login page visually checked in cloud browser.

## Remaining limits

- **Real payment acceptance is disabled.** Orders, receipts and balances in this console are explicitly test mode. No real collection QR is generated. The existing `backend/payments/` chain adapters have not been integrated into this PostgreSQL console; RPC credentials, collection addresses, live FX, Alipay credentials and actual settlement verification are still required.
- Desktop WhatsApp/Telegram/Signal/Viber integration was not changed or rebuilt in this deployment. The existing 0.1.7 platform-translation entry was not disabled. Provider keys and live social-account acceptance are pending.
- Existing translation limitations remain: successful translations need immediate transactional local-cache commit; blank new-session first-send can lack chatId. Backfill from message data-id/conversation header, or stage by account+port+sentKey and attach chatId once observed. This deployment does not claim these are fixed.
- Test character totals do not implement a production expiring-grant consumption allocator, refunds, withdrawal/commission payout, multi-level commission splitting or production backup/restore verification.
- Seven role-specific interfaces share one deployment and login URL, with authorization enforced by the backend. Manual support polls at 8 seconds; WebSocket realtime and push notifications are not implemented.
- Service status cards distinguish deployed components from missing integrations. Maintenance tasks are persistent records, not server control commands.
- The website under `/` links to the product review prototype under `/#admin/overview` and isolated templates at `/preview.html?theme=a#monitor`; `/console.html` is the database-backed console. Role UI checks use fixtures; only HTTP/database checks validate real persistence and permissions. A complete browser workflow across all roles is not yet verified.

## Portability

Schema and business SQL are standard PostgreSQL except `auth.users` identity linkage. Export business tables and migrations to move to a server. Auth identifiers must be preserved or mapped; Supabase Auth may remain hosted, be self-hosted, or require a separately planned identity migration. The Edge HTTP wrapper can be adapted to a Node server. SQLite payment data has not been automatically imported into this new test schema.

Temporary-account credentials are delivered privately and excluded from source. Initial test users were seeded through the authorized database management connection using inspected Auth tables and bcrypt hashes; all seven were then verified through the actual password-login API. Ordinary future account creation uses the official Auth admin API in the JWT-protected backend.

### Admin center
Only active platform administrators can call the admin center actions. Use admin-verify.sql as a transaction rollback check after migration. Daily traffic counts use UTC. A lease is one attempt, while successful characters and estimated costs are counted once per completed job. Older leases with unknown outcomes are omitted from success rates. The UI refreshes metrics about every eight seconds. Provider balances are not collected. No live funds or external notifications are enabled.

The console loads business data. The separate admin.html sandbox initializes sample data in memory and resets on reload. Run node console.test.cjs and node center.test.cjs in web-console with linkedom available as a dev dependency. The optional --live test reads a combined admin snapshot via stdin without saving any credentials or making business writes.

### Role workspaces
The existing commercial-api action dispatcher routes operations to the service-only ht_dispatch RPC. Apply workspace-roles.sql after admin-center.sql, then run workspace-verify.sql inside its rollback transaction. It tests verified invite attribution and rebinding denial, order and commission processing, cancellation, direct agent edits, service assignment and maintenance transitions. The five role menu sets in workspaces.js are shared by console.html and work.html. Console privileges always follow the authenticated identity. work.html?role=merchant, agent, finance, support or ops selects in-memory fixtures only. Switch in the same tab for cross-role exercises. Reloading clears all changes. Example links do not register real accounts.

Run node workspaces.test.cjs with linkedom available. The --live flag consumes a combined authenticated snapshot on stdin and renders its permitted routes without writing data. Auth keys or bearer tokens should never be included in the input. Support uses eight-second polling and requires claiming the conversation before replying. Recent lists are bounded to 200 orders, 200 threads, 1,000 messages and 100 operations. Weekly totals are separately aggregated in UTC. Agent commission applies only to direct sales of plans and character packs. Configuration drafts do not start a payment listener.
