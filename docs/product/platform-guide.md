# Saibi owner and member guide

This guide covers the September 19 implementation. Deployment evidence and remaining work are tracked in [implementation-status.md](implementation-status.md).

## Bringing people in

The public landing page remains a waitlist. In your server, open **Server settings → Invites** to create a real invite. The server menu's **Copy invite link** also creates or reuses an active link. Send the resulting `/invite/CODE` link.

An invited visitor sees the server's name before joining. If they are signed out, **Continue with GitHub** signs them in or creates their account, then returns them to the invitation. They do not enter the public waitlist. Expired, revoked, exhausted and banned invitations are rejected by the server.

Joining grants ordinary Community access. To bring a colleague into your private workplace, assign an owner-approved staff role separately; an invite itself never grants Team access.

## Team and Community

Owners see both tabs. In **Server settings → Roles**, the owner can enable **Give this role Team access**, then assign that role to colleagues. Earned reputation roles and affiliation badges never unlock Team.

**Team** starts at Overview: team conversations, notes, repositories, releases and questions needing attention. **Community** starts at Home: updates, gatherings and places to take part. A private beta group can remain in Community and use space permissions to limit its members.

When creating or editing a space, choose its audience. Moving existing history requires a deliberate acknowledgement. Messages, knowledge, events, search, Sib and files follow their actual access rules.

## Messages, code and files

Conversations open at the latest messages. **Load earlier messages** fetches older history without moving the text you were reading. If you scroll up, **Jump to latest messages** returns you to the present. Messages become read when the latest content is visible; selecting a space alone no longer clears its badge.

In a code snippet, click a line number, then another line number to select a range. Choose **Comment** or **Propose change**. Anyone with access can participate. Open the compact review summary to filter open discussions, resolved discussions and suggestions. The reviewer, snippet author or a moderator can resolve a discussion. **Download patch** exports a suggestion for review outside Saibi; this does not merge anything into GitHub.

Files attached to messages use private storage. Downloads recheck current space/conversation access. An incoming message, sticker or failed send will not erase the text you are typing.

Open your profile → **Your files and storage** (also available from your account menu) to see and remove your uploads. The current limit is 10 MB per file, 100 MB and 100 files per account. Removing a file leaves an unavailable-file reference in its message. Unsent or detached uploads become eligible for nightly cleanup after 24 hours; linked files are retained. API requests validate the actual uploaded byte count.

## Finding things and catching up

Use **Search** or **⌘K / Ctrl+K** to search persisted messages and code, plus accessible questions, articles, people, repositories and events. Results open the exact item. The bell opens your durable inbox for mentions, replies, code reviews and followed activity.

In the inbox, change the current server's notification preference: direct attention only, also new updates, or muted. **Mark all read** clears inbox attention; message read receipts are separate. Team, Community, space and server attention badges use this same inbox and honour mutes. For message history, the server menu has **Mark all conversations read**. The **New messages** divider keeps its starting position during your visit.

## Preparing an update

Open **Team → Releases** and choose **New update**. Write the benefit to members, attach selected GitHub changes, choose Community or Team, and optionally attach an approved gathering and a discussion space.

Team members can save drafts. A server manager opens the draft, reviews its rendered text, audience and links, and publishes. Private repository titles and links require explicit acknowledgement. This publishes only the reviewed material, not repository access or source code.

When a discussion is selected, publishing creates its first message. Members can open **Join the conversation** from the update. Re-publishing does not create a duplicate discussion.

## Demo

Open `/demo` for the fictional Orbit community. Its banner identifies it as sample content. Real accounts use `/app`; demo communities no longer appear in their server rail.


## Custom Space Library

**Add an app:** open **New space → Browse the Custom Space Library**. Choose an approved app, inspect its capabilities and try the isolated preview. Choose a name and Community or Team audience, then **Add to [your server]**. Saibi opens a new unpublished space. Open its gear button, complete **Settings for this installation**, preview, then publish. Only people with Manage spaces permission can install or configure apps.

**Share an app you built:** in your Custom Space, open the gear button for **Developer tools**. Start with a template or build through your MCP development agent. Declare reusable text/URL fields under **Settings for this installation → Developer: declare setup fields**, and read their values from `space.sync.payload.configuration`. Test with empty records and missing settings. Publish in your own server, then use **Submit this app to the library**. Add a clear title and description and confirm you can share the code. **My submissions** shows the status and staff feedback. To resubmit after a change request, choose **New version of [app]**.

**Review as Saibi staff:** use **Control center → Review Custom Space submissions**, or the **Saibi review queue** tab in the library. Only the owner and explicitly assigned Team members of the official Saibi server can review. Inspect the exact package, capabilities and setup fields, exercise every control in the preview, and check source for credentials, personal information, hardcoded server data, obfuscation or misleading behaviour. The automated scanner is an extra check, not a replacement for this review. Approval requires written notes and an explicit acknowledgement. Request changes when an app is not ready.

**Each installation is independent.** The package includes code and field definitions only. It does not copy member records, entered settings, developer briefs, integration access or credentials. API keys, tokens, passwords and external network access are currently unsupported. Text/URL settings are visible to people using that space and must never contain secrets. Future external integrations need separate server-side authorization for each server.

Approval applies to an exact version. New versions need another review; existing servers do not receive silent updates. Saibi staff can withdraw an approved version. It leaves the public library, existing installations of that version go offline, and their records are preserved. Install a reviewed replacement before using the app again; withdrawing does not erase data or bypass access permissions.

## Feedback, gatherings and personal collections

Question participants can follow a question for status changes and link a shipped update back to feedback. Gathering hosts can schedule separate weekly/monthly occurrences, edit an occurrence, export calendar details and publish a recap. Recurring dates preserve the selected local time across daylight-saving changes. The deployed reminder job runs every five minutes and adds one in-app reminder for going attendees within 24 hours of an approved gathering, honouring server mutes. It does not send email or push notifications.

**Collections** saves messages, questions, articles and updates into your own named groups with private notes. Saved references and exports always recheck access to the original content. Leaving a server or losing permission removes that content from your collection view. **Weekly catch-up** lets you select communities and topics for an in-app digest; it does not subscribe anyone to email.


## Development agent permissions

When connecting Codex or another MCP client, Saibi now asks which Custom Space it may access. Identity consent alone gives it no server access. Every tool call checks the selected space, the user’s current Manage spaces permission and whether the OAuth session remains valid.

For an existing connection, open **Custom Space → Developer tools → Connected development agents**, select the client and grant access to that space. **Revoke this space** stops subsequent calls immediately and leaves other explicitly granted spaces unchanged. Agents can work on app code, briefs and records inside their authorized Custom Spaces; they cannot use that token to browse other Saibi tables, messages, storage or server data. The agent can declare reusable setup fields with `saibi_set_setup_fields` but cannot supply copied defaults.

## Running Saibi

The official Saibi server’s **Platform control center** is currently restricted to its owner. It shows platform totals, launch-interest sync counts, GitHub installation/sync status, Sib token usage and errors, attachment storage, library review counts, returning participants and repeat gathering attendance. Tokens are usage, not a billing estimate; GitHub status does not prove webhook delivery.

**Background jobs** shows the reminder, attachment-cleanup and operational-retention schedules. Check both dispatch failures and the last completed file cleanup; a scheduled HTTP request can still fail to reach its endpoint. File cleanup runs daily at 03:15 UTC. Privileged-action records retain 90 days, and Saibi job history retains 30 days. The action log deliberately excludes message text, invitation codes and credentials.

Saibi staff with an explicitly assigned Team role can review library submissions through the library’s review queue. This does not grant them the owner-only platform dashboard or private message access across servers.

## Current limits

- Audio/video rooms are labelled **Room preview**. Participant and moderation state persist, but microphones, cameras and screen sharing do not transmit media. Use a gathering’s HTTPS meeting link for calls.
- Paid checkout, billing lifecycle and premium passport layouts remain unfinished. Existing protected entitlement fields do not mean billing is live.
- The library has no external connectors, secret fields or automatic version upgrades. Each new code version needs review.
- `/demo` is fictional sample content, separate from actual platform statistics.
