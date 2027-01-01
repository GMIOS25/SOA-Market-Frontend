# Feature: `promotions` (SVC-PRM)

- **Ownership:** `TV4` (voucher & checkout integration) + `TV1` (admin/platform promotions) + `TV2` (UI)
- **Phase:** Phase 2 (Seller vouchers & Buyer wallet) & Phase 5 (Platform vouchers & Flash Sale) (`REQ-ADD-001`, `REQ-ADD-002`, `ADR-08`)
- **Feature flag:** `VITE_FEATURE_V2_PROMOTIONS` (`env.features.v2Promotions`)
- **Contracts:** `SvcPrm` from `@/api/generated`
- **Scope:** Seller voucher CRUD, buyer voucher wallet (`/account/vouchers`), shop vouchers display, checkout preview/apply, admin platform vouchers & Flash Sale campaigns (`/admin/promotions`).
