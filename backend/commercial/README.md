# Commercial test deployment

Dedicated Supabase project: `sdrjvmnuoyztwmoxeesq`; no other projects were modified.

The PostgreSQL schema and `commercial-api` Edge Function are deployed. Function JWT verification remains **enabled**. The function additionally validates the current Auth user on each request and requires an enabled server-owned role binding. Browser code only contains the publishable key. Tables have RLS enabled and no anon/authenticated table or privileged RPC grants; only the authenticated Edge service operates them.

## Included

- Six roles: platform admin, merchant, agent, support, finance, operations. A second merchant verifies isolation.
- Password login, token refresh, logout, user creation via official Auth admin API, role binding, account enable/disable, own password change.
- Persistent merchant and agent/subagent records, plan and character-pack catalog, USD test orders, idempotent test credit, transactionally updated wallet/character grants, paired debit/credit journal and test commissions.
- Cross-account merchant/support threads, replies, acceptance and close. Finance cannot read support messages. These are support tickets, not social-platform messages.
- Collection configuration drafts, maintenance records, audit trail.
- Admin translation rule storage and a 41-target-language UI catalog plus auto detection. Settings do not yet propagate into desktop clients; the catalog does not certify provider language support.

## Verification

`verify.sql` runs in a transaction and rolls back its fixture users and transactions. Covers 17 invariants including scope isolation, duplicate credit, character grants, support conversations, disabled actors and RPC grants. Separate HTTP checks verify seven actual Auth logins and role snapshots. `HTTP-TEST-RESULTS.txt` records the live integration exercise. UI tests: `node console.test.cjs` covers 37 role/page renders and HTML escaping. Login page visually checked in cloud browser.

## Remaining limits

- **Real payment acceptance is disabled.** Orders, receipts and balances in this console are explicitly test mode. No real collection QR is generated. The existing `backend/payments/` chain adapters have not been integrated into this PostgreSQL console; RPC credentials, collection addresses, live FX, Alipay credentials and actual settlement verification are still required.
- Desktop WhatsApp/Telegram/Signal/Viber integration was not changed or rebuilt in this deployment. The existing 0.1.7 platform-translation entry was not disabled. Real model execution, retry/fallback config delivery and client quota consumption are not connected to this console yet.
- Existing translation limitations remain: successful translations need immediate transactional local-cache commit; blank new-session first-send can lack chatId. Backfill from message data-id/conversation header, or stage by account+port+sentKey and attach chatId once observed. This deployment does not claim these are fixed.
- Test character totals do not implement a production expiring-grant consumption allocator, refunds, withdrawal/commission payout, multi-level commission splitting or production backup/restore verification.
- Six role-specific interfaces share one deployment and login URL, with authorization enforced by the backend. Manual support polls at 8 seconds; WebSocket realtime and push notifications are not implemented.
- Service status cards distinguish deployed components from missing integrations. Maintenance tasks are persistent records, not server control commands.
- Existing website under `/` remains the in-memory product-review prototype; `/console.html` is the database-backed console. Role UI checks use fixtures; only HTTP/database checks validate real persistence and permissions. A complete browser workflow across all roles is not yet verified.

## Portability

Schema and business SQL are standard PostgreSQL except `auth.users` identity linkage. Export business tables and migrations to move to a server. Auth identifiers must be preserved or mapped; Supabase Auth may remain hosted, be self-hosted, or require a separately planned identity migration. The Edge HTTP wrapper can be adapted to a Node server. SQLite payment data has not been automatically imported into this new test schema.

Temporary-account credentials are delivered privately and excluded from source. Initial test users were seeded through the authorized database management connection using inspected Auth tables and bcrypt hashes; all seven were then verified through the actual password-login API. Ordinary future account creation uses the official Auth admin API in the JWT-protected backend.
