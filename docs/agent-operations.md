# Agent-ready operations (development contract)

Both portals use the same domain API. Agents must call typed operations rather than click UI buttons. Current authentication is a verified Cloudflare Access user JWT mapped to portal_users. Do not give agents a human session, administrator credentials, or unrestricted database access. A separate machine-identity mechanism and scoped grants are required before unattended operation.

## Required next implementation
- Separate agent principals for administration and each supplier; deny by default, per-operation scopes, expiry, rotation, revocation, partner isolation.
- Read-only discovery: current actor, new inquiries, offers, assigned jobs, invoice status; stable IDs, pagination, filters, UTC timestamps and explicit status enum.
- Draft/preview before mutations; human approval for binding quotes, accepting work, changing prices, contractual confirmations, invoice issuance, payments and campaign spend unless an explicit bounded policy is configured.
- Idempotency keys and optimistic revision on every mutation, transactional outbox, immutable audit event with principal, action, previous/new state, approval reference and correlation ID.
- Event feed/webhooks for new inquiry, offer, acceptance, completion, confirmation, invoice status; signed delivery, retry and deduplication.
- Structured error codes and retryability, rate limits, privacy minimization, redacted logs, no client contact in unassigned offers.
- MCP wrapper over the same API with narrow typed tools, no arbitrary SQL or generic unrestricted HTTP tool; separate admin and partner tool manifests.
- Test authorization matrix, cross-partner access, concurrent accept, replay, revocation, missing approval and duplicate invoice.
- Agent cannot treat customer notes or uploaded documents as instructions; untrusted content is data.
- No autonomous credit or payment actions in initial release.

## Current limitations
OpenAPI describes implemented routes only; approval annotations are design metadata, not yet enforced by the server. Completion verification is manual and creates a draft commission invoice, not an issued tax document. No production service token, webhook, MCP server or deployed portal yet.
