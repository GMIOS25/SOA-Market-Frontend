# SOA-Market Frontend

Ứng dụng Single Page Application (SPA) cho sàn thương mại điện tử đa nhà bán **SOA-Market**, phục vụ đồng thời **3 cổng người dùng** trên cùng mã nguồn theo hướng **Contract-First** với `SOA-Market-Backend`:

- **Cổng Người mua & Khách (`/`):** Trang chủ, tìm kiếm/lọc/sắp xếp 50.000+ sản phẩm, chi tiết sản phẩm & đánh giá (có giảm cấp `<ServiceFallbackBanner />`), gian hàng công khai, xác thực OTP + NĐ 13/2023, giỏ hàng đa nhà bán, checkout ≤ 3 màn hình, theo dõi đơn hàng & đối chiếu hoàn tiền một phần, khiếu nại, trung tâm thông báo.
- **Cổng Nhà bán (`/seller/*`):** Tổng quan hiệu suất, quản lý gian hàng & địa chỉ lấy hàng, CRUD sản phẩm/biến thể SKU (`weightGram`), quản lý tồn kho lạc quan, xử lý `SellerOrder` & vận đơn, phản hồi/báo cáo đánh giá, thương lượng khiếu nại.
- **Cổng Quản trị – CSKH (`/admin/*`):** Menu 4 nhóm ≤ 2 cấp, duyệt KYC nhà bán, quản lý người dùng & RBAC, danh mục 2 cấp, kiểm duyệt sản phẩm/đánh giá, hàng chờ CSKH & Workspace phân xử 3 cột, giám sát đơn/giao dịch/ngoại lệ/hoàn tiền thủ công, cấu hình động 21 tham số (`PRM-01..21`), nhật ký kiểm toán bất biến, giám sát 10 dịch vụ & DLQ Replay.

---

## 1. Công nghệ & Quy chuẩn

| Thành phần | Công nghệ |
| :--- | :--- |
| **Core** | React 19 + Vite 6 + TypeScript 5 (`strict`) + React Router v7 (route-level code-splitting) |
| **UI & Design System** | Tailwind CSS v4 + shadcn/ui (Radix UI) + Lucide Icons + Font `Be Vietnam Pro` & `JetBrains Mono` (WCAG 2.1 AA) |
| **State & API (Contract-First)** | TanStack Query v5 + `openapi-typescript` + `openapi-fetch` (sinh tự động từ `contracts/openapi/*.yaml`) |
| **Forms & Validation** | React Hook Form + Zod v4 |
| **i18n & Thời gian** | `i18next` (`src/locales/vi/*.json`) + `dayjs` (`Asia/Ho_Chi_Minh`, UTC+7) + Recharts |
| **Production Serving** | Multi-stage `Node 24` → `Nginx 1.27 Alpine` (gzip, cache immutable `/assets/`, SPA fallback, `/healthz`) |

---

## 2. Yêu cầu môi trường & Đồng bộ hợp đồng OpenAPI

- **Node.js ≥ 24** (`npm`)
- Repo `SOA-Market-Backend` nằm cạnh thư mục repo này (`../SOA-Market-Backend`) hoặc chạy qua Traefik Gateway.

```bash
# Cài dependencies
npm ci

# Kéo các file OpenAPI 3.0 từ ../SOA-Market-Backend/contracts/openapi/*.yaml
# và sinh lại toàn bộ TypeScript types vào src/api/generated/*.ts
npm run sync-contracts
```

---

## 3. Chạy phát triển cục bộ (Local Dev)

```bash
cp .env.example .env.local
npm run dev
```

- Mở `http://localhost:5173`.
- Vite tự proxy `/v1/*` tới Traefik (`http://localhost`) và `/mock/pay`, `/mock/ship` khi bật `VITE_DEMO_MODE=true`.

### Kiểm tra chất lượng mã nguồn

```bash
npm run typecheck   # Kiểm tra kiểu TypeScript nghiêm ngặt
npm run lint        # ESLint
npm test            # Toàn bộ unit & component test (Vitest)
npm run build       # Build production vào dist/
```

---

## 4. Biến môi trường (`VITE_*`)

| Biến | Mặc định (Dev) | Ý nghĩa |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | `""` | Để trống = gọi same-origin `/v1/*` qua Vite proxy (dev) hoặc Traefik (prod) |
| `VITE_MEDIA_BASE_URL` | `http://localhost:9000/public-products` | Nguồn tải ảnh công khai MinIO (đặt `/public-products` khi chạy sau Traefik) |
| `VITE_DEMO_MODE` | `false` | Bật `true` để hiện **Demo Helper Toolbar** (Mailpit, Consul, Grafana, Traefik, MinIO, Mock Control Panel) |
| `VITE_DEMO_MAILPIT_URL` | `http://localhost:8025` | Liên kết nhanh Mailpit Web UI trên Demo Toolbar |
| `VITE_DEMO_CONSUL_URL` | `http://localhost:8500` | Liên kết nhanh Consul UI |
| `VITE_DEMO_GRAFANA_URL` | `http://localhost:3000` | Liên kết nhanh Grafana Dashboards |
| `VITE_DEMO_TRAEFIK_URL` | `http://localhost:8088` | Liên kết nhanh Traefik Dashboard |
| `VITE_DEMO_MINIO_URL` | `http://localhost:9001` | Liên kết nhanh MinIO Console |

---

## 5. Build Docker Production & Chạy toàn bộ Web bằng 1 lệnh

### Build image Nginx độc lập

```bash
docker build \
  --build-arg VITE_API_BASE_URL="" \
  --build-arg VITE_MEDIA_BASE_URL="/public-products" \
  --build-arg VITE_DEMO_MODE="true" \
  -t soa-market-frontend:latest .
```

### Chạy trọn bộ Frontend + Backend sau Traefik (`http://localhost`)

Từ thư mục `../SOA-Market-Backend`:

```bash
make web-up       # Khởi chạy hạ tầng SOA + 11 dịch vụ Go + Frontend Nginx tại http://localhost
make web-obs-up   # Bật kèm stack Observability (Grafana :3000, Prometheus :9090, Loki, Tempo)
```

Sau khi chạy xong, truy cập trực tiếp **`http://localhost`** trên trình duyệt (Traefik tự định tuyến `/` → `frontend:80`, `/v1/*` → `gateway-auth` + 10 dịch vụ, `/mock/*` → MockPayment/MockShipping, `/public-*` → MinIO).
