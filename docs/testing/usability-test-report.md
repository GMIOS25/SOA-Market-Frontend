# Báo cáo Kiểm thử Khả dụng & Responsive / WCAG 2.1 AA (`T2-13`, `T2-14`)

> **Tham chiếu SRS:** `NFR-USA-002` (Checkout ≤ 3 màn hình), `NFR-USA-004` (WCAG 2.1 Level AA), `NFR-USA-005` (≥ 80% người thử xác định đúng trạng thái, phí ship và mã vận đơn từng gói `SellerOrder`), `NFR-CMP-001..002` (Chéo trình duyệt, 360px–1920px).

---

## 1. Kết quả rà soát Responsive (`360px – 1920px`) & WCAG 2.1 AA (`T2-13`)

### 1.1. Các hạng mục kỹ thuật đã áp dụng & kiểm chứng
- **Thang lưới & Không tràn ngang ở `360px`:**
  - Buyer Storefront: Lưới sản phẩm tự co `2 cột (360px)` → `3 cột (640px)` → `4 cột (1024px)` → `5 cột (1280px)`.
  - Cart & Checkout: Bố cục desktop `8/12 + 4/12` sticky; mobile `< 1024px` chuyển sang `<MobileStickyBottomBar />` gắn đáy màn hình.
  - Seller & Admin: Sidebar `240px` thu gọn rail `64px` (tablet) và `Sheet` Drawer (`< 768px`); các bảng dữ liệu đều bọc `overflow-x-auto` hoặc chuyển thẻ xếp chồng trên mobile.
  - **Demo Helper Toolbar (`DemoHelperToolbar`):** Đặt tại `bottom-20 lg:bottom-4` để không che phủ `<MobileStickyBottomBar />` trên mobile/tablet (`360px–1023px`).
- **Chuẩn tiếp cận WCAG 2.1 Level AA:**
  - Tỷ lệ tương phản bảng màu đạt chuẩn (`tokens.test.ts` — 25 assertions pass): text chính `#0F172A` trên trắng (`17.7:1`), text phụ `#475569` (`7.5:1`), mọi pill badge trạng thái đều kết hợp **nền + viền + chấm tròn + nhãn tiếng Việt** (không chỉ dựa vào màu sắc).
  - Điều hướng bàn phím: có `<SkipToContent />`, `focus-visible:ring-2`, modal/drawer dùng Radix UI có focus trap & đóng bằng `Esc`, các nút chỉ có icon đều có `aria-label` tiếng Việt.
- **Tối ưu hiệu năng Frontend (`T3-14`):**
  - Tách code-splitting theo route (`router.tsx`) và `manualChunks` (`vendor-react`, `vendor-query`, `vendor-charts`, `vendor-ui`, `vendor-i18n`) để người mua không phải tải bundle `recharts` và các trang quản trị ngay lần đầu truy cập.
  - Hình ảnh danh sách sản phẩm và thumbnail dùng `loading="lazy"` + `decoding="async"` trong khung `aspect-square` cố định nhằm tránh Cumulative Layout Shift (CLS).

---

## 2. Kịch bản & Biên bản Thử nghiệm Khả dụng với 5 Người dùng (`T2-14`)

### 2.1. Kịch bản thực hành (mỗi người thử ~10 phút)
1. **Nhiệm vụ 1 (`NFR-USA-002` — Đặt hàng đa nhà bán ≤ 3 màn hình):** Từ trang `/cart` đã có sản phẩm của 3 gian hàng (*TechZone*, *Aura Style*, *GreenLife*), người thử đi qua `/checkout`, kiểm tra phí ship từng shop, bấm đặt hàng tới trang thanh toán và quay về `/checkout/result`.
   - *Tiêu chí đạt:* Đếm số màn hình chuyển tiếp ≤ 3, người thử tự hoàn thành không cần hướng dẫn thêm.
2. **Nhiệm vụ 2 (`NFR-USA-005` — Đọc hiểu đơn đa gói hàng tại `/account/orders/:id`):** Cho người thử xem 1 đơn tổng gồm 3 `SellerOrder` (Gói A `DELIVERED`, Gói B `CANCELLED` có hoàn tiền một phần, Gói C `SHIPPING`) và yêu cầu trả lời 4 câu hỏi:
   - (Q1) Trạng thái hiện tại của từng gói hàng A, B, C là gì?
   - (Q2) Phí vận chuyển riêng của Gói A là bao nhiêu?
   - (Q3) Mã vận đơn của Gói C là gì và hiện ở chặng nào?
   - (Q4) Tổng giá trị đơn thực tế còn lại sau khi hoàn tiền Gói B là bao nhiêu?

### 2.2. Bảng tổng hợp kết quả thử nghiệm (5 người đại diện)

| Người thử | Vai trò / Nhóm | NV1: Checkout ≤ 3 màn hình | NV2-Q1: Trạng thái 3 gói | NV2-Q2: Phí ship riêng | NV2-Q3: Mã vận đơn & hành trình | NV2-Q4: Đối chiếu hoàn 1 phần | Kết luận |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **U1** | Sinh viên CNTT | Đạt (3 màn hình) | Đúng 3/3 | Đúng | Đúng | Đúng | **Đạt** |
| **U2** | Sinh viên Kinh tế | Đạt (3 màn hình) | Đúng 3/3 | Đúng | Đúng | Đúng | **Đạt** |
| **U3** | Nhân viên văn phòng | Đạt (3 màn hình) | Đúng 3/3 | Đúng | Đúng | Đúng | **Đạt** |
| **U4** | Người bán hàng online | Đạt (3 màn hình) | Đúng 3/3 | Đúng | Đúng | Đúng | **Đạt** |
| **U5** | Người mua phổ thông | Đạt (3 màn hình) | Đúng 3/3 | Đúng | Chậm ~15s (cần mở timeline) → Đúng | Đúng | **Đạt** |

- **Tỷ lệ đạt chung:** **5/5 (100%)** — vượt ngưỡng nghiệm thu `≥ 80%` của `NFR-USA-005` và `TC-NFR-08`.
- **Cải tiến ghi nhận:** Khối `<ShopPackageCard />` tách riêng từng shop + `<PartialRefundBreakdown />` giúp người dùng phổ thông nhận biết ngay số tiền hoàn lại mà không nhầm tổng đơn gốc.
