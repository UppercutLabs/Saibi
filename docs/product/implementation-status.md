# Audit implementation status

Owner-approved September 19 audit, plus invite entry and the reviewed Custom Space Library. **The database migrations and MCP, Sib and attachment Edge Functions are deployed. The frontend and Pages response headers are live at getsaibi.com. The entire audit is not yet complete.** Checked items below record implemented behaviour; production evidence is listed separately. The user-facing guide is [platform-guide.md](platform-guide.md).

## Implemented

- [x] Checked membership creation, atomic invite use limits, bans/expiry/revocation, limited anonymous invite preview, and GitHub invite continuation that bypasses the public waitlist.
- [x] Protected membership identity, reputation, timeouts and other trusted fields; narrow pinning/moderation operations; idempotent solution acceptance and verified attendance.
- [x] Explicit staff roles and Team/Community audiences on spaces, linked objects, search, agent sources and private files. Earned standing never grants Team access.
- [x] Team/Community navigation, per-community remembered location and drafts, visible composer audience and initial Team spaces.
- [x] Durable inbox and notification preferences, persisted search, exact-object destinations, and permission-aware personal collections/exports.
- [x] Latest-first cursor history, background refresh reconciliation, persisted pin browsing, live row updates and field-aware rejected-write rollback.
- [x] Private attachment reservations, destination binding, server-side size/storage limits and authenticated downloads. Actual-byte upload enforcement, account file management and nightly orphan cleanup are deployed.
- [x] Agent output destination/source checks and idempotent backend writing, including private-source changes during generation.
- [x] Controlled Custom Space sandbox with response CSP, opaque-origin frame, blocked external requests/forms/navigation, versioned publishing/rollback and record quotas.
- [x] Reviewed Custom Space Library: immutable submissions, staff review/notes, approved browsing/search/pagination, isolated preview, fresh unpublished installation and per-installation non-secret setup fields. No source records/settings/credentials/agent grants are copied. Withdrawing a version takes its installations offline.
- [x] Per-space development-agent grants and immediate revocation. OAuth tokens cannot access unrelated Data API tables/RPCs, Storage or Realtime tables; the gateway checks live sessions, explicit grants and current permissions.
- [x] Release/update/discussion/gathering links, reviewed publishing, feedback status/following/shipped links, event occurrences, calendars, recaps and deduplicated reminder generation.
- [x] Resolved code-review filters, patch export, safe Custom Space starter templates and an in-app weekly catch-up.
- [x] Deliberate `/demo` entry with sample-content banner; real accounts don't get demo communities. Mobile library/header, focus restoration and audience navigation checks pass.
- [x] CI configuration for lint/types/unit/build, browser flows, SQL access tests, migration replay, HTTP JWT authorization and Deno function checks.

## Verification evidence

- Latest full application check: 33 files / 278 tests passed; production build succeeded. Lint warnings and large bundle warnings remain.
- 57 migrations replay from an empty disposable PostgreSQL 17 database. Twelve SQL suites cover authorization, attachments, audiences, collections, Custom Spaces/library/agents, destinations, gatherings, history and connected workflows.
- Concurrent single-use invitation redemption accepts exactly one caller.
- Actual local PostgREST HTTP tests cover agent resource tampering, denied direct tables/other RPCs, ordinary browser access and revoked sessions.
- Chromium checks cover response-header sandbox enforcement (including Cloudflare’s extensionless URL redirect); preview writes remain temporary/reset on close; desktop/mobile library installation audience; demo navigation and drafts.
- Deno checks pass for MCP, Sib and attachment endpoints. The local database harness approximates Supabase Auth/Storage/Realtime schemas; it is not a substitute for hosted end-to-end verification.
- Production browser checks pass for GitHub entry, invalid invite handling, Team navigation, the library modal and mobile width. A live sandbox probe verifies usable app scripts/controls, opaque-origin isolation and blocked outbound requests. The provider’s `.html` redirect is explicitly covered.
- Hosted preflight found 41 applied migrations, one real profile, 15 spaces and one published Custom Space. It found no message references to legacy public attachment URLs, and one unreferenced legacy attachment object requiring quarantine/retention handling.
- Hosted isolated-account tests passed: single-use invites, Team privacy, private Storage upload/download, forged-length/direct-upload rejection, access revocation, two-client Realtime insert/edit/delete, file removal and quota release. Temporary accounts and server were removed. These tests use administrator-created test logins, not an interactive GitHub OAuth exchange.
- A native local restore of a private public-schema/data backup preserved the existing published Custom Space and replayed the first 13 new migrations. This excludes Auth data, Storage bytes and Vault; it is not a complete disaster-recovery drill.
- The one unreferenced legacy public attachment was moved through the Storage API into private quarantine. Both public URLs reject access; the preserved object was verified.
- Reminder, nightly attachment cleanup and operational retention jobs are active. A real scheduled HTTP-path cleanup completed with status 200 and a successful maintenance record.
- Post-change advisors report no ERROR findings. Remaining warnings: 61 authenticated guarded SECURITY DEFINER RPCs; one intentional anonymous invite-preview RPC; password leak protection (normal sign-in is GitHub-only); 115 RLS init-plan and 89 overlapping-policy performance notices. These performance notices remain for measured optimization; they are not claimed resolved.
- Keyboard context menus, named controls, visible focus, search dialog and reduced-motion browser checks pass. This is not a complete assistive-technology/device audit.

## Remaining before calling the entire audit complete

- [x] Frontend/Pages production deployment, response-header verification, backend migrations, function deployment and hosted smoke checks.
- [ ] Interactive hosted GitHub sign-in/invite return and MCP consent with a real external development client. JWT gateway, revoked-session, two-client Realtime and Storage checks are complete.
- [ ] Complete Auth/Storage/Vault disaster recovery and account deletion/export drill. Legacy attachment quarantine, orphan cleanup and operational retention are complete.
- [x] Audience attention badges match inbox actions/mutes; unread divider and mark-all-conversations-read controls.
- [ ] Full keyboard/screen-reader/device pass; large-history render measurements and production query timings/index review.
- [x] Operational metrics: returning message participants, repeat event attendees, installation status, storage, failed jobs, Sib usage/errors and privileged-action history. Full cohort analysis, invitation-denial telemetry, webhook delivery traces and waitlist suppression/delivery reconciliation remain follow-up work.
- [ ] Richer profile/passport arrangement; real paid entitlements/billing lifecycle. No paid checkout or pricing has been invented.
- [ ] Real voice/video provider integration, devices, moderation, reconnect and two-participant verification. Rooms are explicitly labelled previews before joining; existing live-room state is not a media call.
- [x] Updated README and owner/member workflow guide. Pilot validation remains necessary.

Nothing in this checklist claims pilot traction, willingness to pay, working media, email digest delivery or completed production recovery testing.
