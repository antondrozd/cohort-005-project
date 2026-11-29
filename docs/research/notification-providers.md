# Hosted notification providers for Cadence's in-app feed

Research for [#2](https://github.com/antondrozd/cohort-005-project/issues/2) (map: [#1](https://github.com/antondrozd/cohort-005-project/issues/1)). Gathered 2026-11-29 from official docs and pricing pages only. Vendors change pricing often, so re-check the pricing page before signing up.

**Constraints:** hosted SaaS only, a free tier big enough for a learning project, real-time browser delivery with no reload. A prebuilt React feed is nice-to-have. Cadence runs React Router 8 + Node + SQLite.

## Recommendation

1. **Knock** is the first choice. Its free tier has 10,000 messages/month with unlimited feed retention, unlimited environments, and a built-in WebSocket. It ships a prebuilt React feed (`@knocklabs/react`), and the Node SDK has a one-line token signer (`signUserToken`). It has the fullest read-state model of the six: seen, read, interacted and archived.
2. **Novu Cloud** is a close second. It gives 10,000 workflow runs/month, a prebuilt `<Inbox />` with headless hooks, real-time over WebSocket, archive and snooze, Dev/Prod environments, and simple HMAC auth. Downsides: the Novu branding can't be removed on the free plan, and activity-log retention is 24 hours.
3. **SuprSend** is a viable third. It has 10,000 notifications/month, and the free plan explicitly includes the in-app feed, a headless inbox and toasts (with SuprSend branding). Signing the ES256 user JWT takes more setup.

**Viable but weaker:** Courier. The free tier gives 10,000 sends and the Inbox is solid, but the pricing page doesn't list the Inbox under the free plan. Only a Courier blog post says it has no separate fee.
**Excluded:** MagicBell's free tier is 1,000 deliveries/month, and its pricing page doesn't list in-app/Inbox for the free plan. Engagespot's official pricing page wasn't reachable (404), so its free tier couldn't be checked against a primary source.

## Comparison

| | Knock | Novu Cloud | SuprSend | Courier | MagicBell | Engagespot |
|---|---|---|---|---|---|---|
| Free tier | 10k messages/mo; unlimited profiles, environments, feed retention [K1] | 10k workflow runs/mo; unlimited subscribers; activity-log retention 24h [N1] | 10k notifications/mo; in-app feed included "with SuprSend branding" [S1] | 10k sends/mo [C1]; Inbox not listed on the plan [C1] | 1,000 deliveries/mo; in-app not listed [M1] | Not verifiable (official page 404) |
| Real-time | WebSocket, `new-message` events [K2][K3] | WebSocket, `realtime` prop on hooks [N2] | Real-time; React Inbox manages the WebSocket [S2] | Real-time sync across devices [C2] | Persistent connection [M2] | "Realtime message delivery" [E1] |
| React UI | `@knocklabs/react`: `NotificationFeedPopover`, `NotificationIconButton`, `NotificationFeed`; headless primitives [K4][K3] | `@novu/react` `<Inbox />` (Bell, Notifications, Preferences); headless hooks; React 18+ [N3] | `@suprsend/react`, drop-in or headless; toasts [S3][S1] | `@trycourier/courier-react` `<CourierInbox />`, toasts, `useCourier` [C2] | `ContextProvider`, `Inbox`, `FloatingInbox` [M2][M3] | `@engagespot/react-component`; React hooks [E1] |
| Node trigger | `@knocklabs/node` `workflows.trigger(key, { recipients, data })`; recipients inline-identified; ≤1,000 per call [K5] | `@novu/api` `trigger({ workflowId, to: { subscriberId }, payload })` [N4] | Node SDK workflow trigger with `distinct_id` recipients, ≤100 per call [S4] | Node SDK send to a `user_id` | Broadcasts API | Node SDK [E2] |
| Browser auth | Public key + user id; Enhanced security mode needs an RS256 JWT (`sub`, `exp`) from `signUserToken` in `@knocklabs/node`, default 1h [K6] | `applicationIdentifier` + `subscriberId`; with HMAC on, `subscriberHash = HMAC-SHA256(secretKey, subscriberId)` [N5] | Public key + `identify(userId, token)`; ES256 JWT `{entity_type:"subscriber", entity_id, iat, exp}` with a dashboard signing key; `refreshUserToken` [S5] | Backend mints a scoped JWT (`user_id:X inbox:read:messages inbox:write:events`); `signIn({ userId, jwt })` [C3] | User JWT signed server-side with the project secret [M3] | JWT `userToken` from the backend in secure mode [E3] |
| Read model | unseen/seen, unread/read, interacted, archived (hidden by default, filterable) [K7] | read/unread, seen, archived, snoozed [N2] | read, seen, archive tracking [S1] | read/unread, opened, archived [C3] | read/unread, archive, delete [M2] | read/unread [E1] |
| Local/test | Isolated Development + Production environments with separate keys [K8] | Development + Production environments with separate keys and subscribers [N6] | Separate testing and production workspaces; Enhanced Security is off in Sandbox [S6][S5] | Test + Production environments, keys scoped per environment [C4] | 1 project on free [M1] | — |

## Notes per provider

### Knock
- By default anyone with the feed ID can read a feed. For production, enable enhanced security mode and pass `userToken` to `KnockFeedProvider` [K4].
- The token must be RS256-signed with a signing key from the dashboard (`KNOCK_SIGNING_KEY`), with claim `sub` = user id. `iat` and `exp` are recommended. `signUserToken(userId, { expiresInSeconds })` defaults to 3600s. The client can refresh through `onUserTokenExpiring` [K6].
- The badge counts unseen items by default, and opening the popover marks items seen. `badgeCountType="unread"` switches it to unread [K4].
- A message over the free limit doesn't hard-fail: Knock contacts you about billing [K1].
- The CSP must allow Knock's WebSocket hosts [K4][K3].

### Novu Cloud
- HMAC is optional until you toggle it on in the In-App provider settings. Once it's on, the Inbox won't load without `subscriberHash`. Without HMAC, anyone who guesses a subscriber ID can read that user's feed [N5].
- Removing Novu branding is a paid feature [N5].
- Snooze is cloud-only and needs SDK ≥ 3.3.0 [N2].

### SuprSend
- `@suprsend/react-inbox` has reached end of support. Use `@suprsend/react` [S3].
- Common auth failures: signing with the workspace secret instead of the signing key, using an algorithm other than ES256, or passing a Base64 key without converting it to PEM [S5].

### Courier
- The Inbox shows an empty feed, not an error, when the token scopes are missing or the token has expired [C3].
- Providers added to the Test environment still deliver real messages [C4].

## Sources

- [K1] Knock pricing: https://knock.app/pricing
- [K2] Knock in-app APIs and real-time service: https://docs.knock.app/in-app-ui/api-overview
- [K3] Knock in-app UI overview: https://docs.knock.app/in-app-ui/overview
- [K4] Knock React feed: https://docs.knock.app/in-app-ui/react/feed
- [K5] Knock triggering workflows via the API: https://docs.knock.app/send-notifications/triggering-workflows/api
- [K6] Knock security and authentication: https://docs.knock.app/in-app-ui/security-and-authentication
- [K7] Knock in-app integration (engagement statuses): https://docs.knock.app/integrations/in-app/knock and feeds overview https://docs.knock.app/in-app-ui/feeds/overview
- [K8] Knock environments: https://docs.knock.app/concepts/environments
- [N1] Novu pricing: https://novu.co/pricing
- [N2] Novu `useNotifications` / snooze: https://docs.novu.co/platform/sdks/react/hooks/use-notifications, https://docs.novu.co/platform/inbox/features/snooze
- [N3] Novu Inbox overview: https://docs.novu.co/platform/inbox/overview
- [N4] Novu trigger workflow: https://docs.novu.co/platform/workflow/trigger-workflow
- [N5] Novu Inbox prepare for production: https://docs.novu.co/platform/inbox/prepare-for-production
- [N6] Novu environments: https://docs.novu.co/platform/concepts/environments
- [S1] SuprSend pricing: https://www.suprsend.com/pricing and inbox overview https://docs.suprsend.com/docs/inbox-overview
- [S2] SuprSend React task-management guide: https://docs.suprsend.com/docs/task-management-app-guide
- [S3] SuprSend React integration: https://docs.suprsend.com/docs/react-inbox-integration
- [S4] SuprSend Node trigger workflow: https://docs.suprsend.com/docs/node-trigger-workflow-from-api
- [S5] SuprSend client authentication: https://docs.suprsend.com/docs/client-authentication
- [S6] SuprSend API keys: https://docs.suprsend.com/docs/developer/api-keys
- [C1] Courier pricing: https://www.courier.com/pricing
- [C2] Courier Inbox overview: https://www.courier.com/docs/platform/inbox/inbox-overview
- [C3] Courier Inbox JWT authentication: https://courier.com/docs/platform/inbox/authentication
- [C4] Courier workspaces/environments: https://courier.com/docs/platform/workspaces/workspaces-overview
- [M1] MagicBell pricing: https://www.magicbell.com/pricing
- [M2] MagicBell in-app channel: https://www.magicbell.com/docs/channels/in_app
- [M3] MagicBell React components and API authentication: https://www.magicbell.com/docs/libraries/magicbell-react, https://www.magicbell.com/docs/api/authentication
- [E1] Engagespot in-app inbox: https://docs.engagespot.co/docs/features/in-app-inbox/introduction/
- [E2] Engagespot Node SDK: https://docs.engagespot.co/docs/sdks-n-libraries/backend-sdks/node/
- [E3] Engagespot React quick start: https://docs.engagespot.co/docs/sdks-n-libraries/frontend/react/quick-start/
