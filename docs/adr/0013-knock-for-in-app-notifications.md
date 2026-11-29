# Use Knock for in-app Notifications

Cadence delivers in-app Notifications through Knock, a hosted provider, rather than building its own feed. Knock had the most generous free tier of the providers compared (10,000 messages a month, unlimited feed retention and environments). It delivers in real time over a WebSocket, ships a prebuilt React feed with headless primitives, signs user tokens in one call from its Node SDK, and has the fullest read model (seen, read, interacted, archived). No fallback provider is named; if Knock stops fitting, the choice is reopened.

## Considered Options

- **Novu Cloud.** A close second: a similar free tier, a prebuilt `<Inbox />` and simple HMAC auth. Rejected because the Novu branding can't be removed on the free plan and activity logs are kept for only 24 hours.
- **SuprSend.** Its free plan includes the in-app feed, but with SuprSend branding, and the ES256 user token takes more setup.
- **Courier, MagicBell, Engagespot.** Courier's pricing page doesn't list its Inbox under the free plan. MagicBell's free tier is 1,000 deliveries a month with no in-app channel listed. Engagespot's pricing couldn't be checked against a primary source.

The comparison, with sources, is in the research for [Which hosted notification providers fit Cadence's in-app feed?](https://github.com/antondrozd/cohort-005-project/issues/2).
