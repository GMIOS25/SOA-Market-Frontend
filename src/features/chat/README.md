# Feature: `chat` (SVC-CHT)

- **Ownership:** `TV4` (backend/API integration) + `TV2` (UI shell & responsive UX)
- **Phase:** Phase 3 (`REQ-ADD-005`, `ADR-06`)
- **Feature flag:** `VITE_FEATURE_V2_CHAT` (`env.features.v2Chat`)
- **Contracts:** `SvcCht` from `@/api/generated`
- **Transport:** Single-use ticket WebSocket via `@/api/ws-client` (`POST /v1/chat/ws-ticket` → `/v1/chat/ws?ticket=...`) + REST cursor sync (`after=<cursor>`)
- **Scope:** Buyer ↔ Shop conversations, `private-chat` presigned uploads, and CSKH `ESCALATED` 3-party support (no Buyer ↔ Buyer chat).
