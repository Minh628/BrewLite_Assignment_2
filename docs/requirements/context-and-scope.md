# BrewLite — Context & Scope (T1.1)

> **Nguồn:** `Assignment2-BrewLite.pdf` mục 3.1 + codebase hiện tại (`apps/web/`, `apps/api/`, `tests/`).
> **Phiên bản:** 1.1 (đồng bộ VNPay Sandbox & cấu trúc monorepo `apps/*`) · **Owner:** Thanh Tùng (M1)
> **Deliverable bắt buộc:** đi kèm Task 1.1.

---

## 1. Vấn đề nghiệp vụ

Quán cà phê cỡ nhỏ (1 cửa hàng, 1–3 nhân viên quầy) gặp **3 vấn đề cụ thể**:

1. **Khách phải xếp hàng** ở quầy để đọc menu + gọi món + trả tiền — giờ cao điểm gây tắc nghẽn 2–5 phút/khách.
2. **Giao dịch tiền mặt** dễ nhầm tiền thối, không có log, khó đối soát cuối ngày.
3. **Khách không biết trạng thái đồ uống** đang pha đến đâu — hay quay lại hỏi quầy.

BrewLite giải quyết bằng một **PWA mobile-first** cho khách tự đặt + thanh toán không tiền mặt qua **VNPay Sandbox v2.1.0** (kèm `MockPaymentGateway` phục vụ automated test), đi cùng **giao diện quầy pha chế (`/barista`)** để nhân viên cập nhật trạng thái; khách tự theo dõi trạng thái gần thời gian thực (polling 5 giây).

Phạm vi Assignment 2: **1 cửa hàng duy nhất**, **không có đa chi nhánh**, **không giao dịch tiền thật** (chỉ dùng môi trường VNPay Sandbox và mock test).

---

## 2. Stakeholder

| Mã  | Stakeholder                         | Vai trò chính trong hệ thống                                                                                                                                    |
| --- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | **Khách hàng (Customer)**           | Người dùng cuối: xem menu, chọn size/topping, áp mã giảm giá, đặt đơn, thanh toán VNPay, theo dõi trạng thái, hủy đơn, xem lịch sử.                             |
| S2  | **Nhân viên quầy (Barista)**        | Nhận đơn `PAID`, pha chế, chuyển trạng thái `PREPARING → READY → COMPLETED` qua `/barista` UI hoặc Swagger.                                                     |
| S3  | **Quản lý cửa hàng (Admin)**        | Role `ADMIN`: kế thừa quyền Barista + quản lý menu/promotion/tồn kho qua Adminer `:8080` hoặc `prisma studio` (không có UI riêng).                              |
| S4  | **Giảng viên / Khách nghiệm thu**   | Người chấm Assignment 2: clone repo, chạy theo README, truy cập URL production, chạy test, xem tài liệu.                                                        |
| S5  | **Nhóm phát triển (5 thành viên)**  | Thanh Tùng (PO/SM/BA), Kiện Minh (Modeler/BE), Hải Lý (FE), Hoàng Tịnh (DevOps/Architect), Trung Hiếu (BE/QA).                                                  |
| S6  | **Cổng thanh toán (Sandbox/Mock)**  | **VNPay Sandbox v2.1.0** (`apps/api/src/payments/vnpay.service.ts`) cho luồng UI thực tế + `MockPaymentGateway` (`mock-payment.gateway.ts`) cho automated test. |
| S7  | **Người vận hành hạ tầng (DevOps)** | Hoàng Tịnh: quản lý CI/CD (`.github/workflows/ci.yml`, `cd.yml`), Docker Compose (`docker-compose.yml`, `docker-compose.dev.yml`), deploy.                      |

---

## 3. Mục tiêu và kỳ vọng từng stakeholder

| Stakeholder        | Mục tiêu                                                                               | Kỳ vọng đo được                                                                                       |
| ------------------ | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| S1 Khách hàng      | Đặt + thanh toán 1 ly cà phê trong ≤ 2 phút trên điện thoại, biết đồ uống đã sẵn sàng. | Lighthouse Performance ≥ 70 trên mobile; `p95(POST /orders) < 500 ms` ở 10 conn.                      |
| S2 Nhân viên quầy  | Thấy danh sách đơn cần pha theo thứ tự FIFO, bấm 1 nút để chuyển trạng thái.           | Độ trễ chuyển trạng thái → khách nhìn thấy ≤ 10 s (polling 10 s + render ≤ 100 ms).                   |
| S3 Quản lý         | Xem đơn, hoàn kho, thay đổi menu/promotion khi cần.                                    | Có Adminer `:8080` (dev) + `prisma studio` + API quản lý đơn/hủy đơn.                                 |
| S4 Giảng viên      | Clone repo + đọc README là chạy được; có đủ tài liệu (SRS/UC/Diagram/ADR/Deployment).  | README 1 lệnh chạy; `docs/traceability-matrix.md` phủ hết FR ↔ test; toàn bộ test unit/e2e xanh.      |
| S5 Nhóm            | Phân công rõ, CI chặn merge khi đỏ, tránh conflict.                                    | Có Product Backlog + Sprint plan + `Assignment2-TaskAssignment.md`; branch protection.                |
| S6 Payment Gateway | Tích hợp VNPay Sandbox & trả về kết quả xác định để test deterministic.                | VNPay callback (`vnp_ResponseCode=00` pass, khác `00` fail); `MockPaymentGateway` cho automated test. |
| S7 DevOps          | Deploy tự động qua pipeline, rollback ≤ 5 phút, không lộ secret.                       | CI pipeline Install→Lint→Test→Build xanh trên PR; `.env` gitignored + `gitleaks`.                     |

---

## 4. Phạm vi MVP (In-scope)

### 4.1 Luồng nghiệp vụ end-to-end

```
Xem menu (/menu) → Lọc/Tìm → Chi tiết sản phẩm (/products/[id]: chọn size + topping + số lượng)
  → Giỏ hàng (/cart) → Đăng nhập (/login, nếu chưa)
  → Checkout (/checkout): áp mã giảm giá (tùy chọn) → chọn phương thức (CARD/WALLET)
  → POST /orders (giữ tồn kho OCC + idempotency + consume promo)
  → POST /payments/vnpay/create-url → Chuyển hướng VNPay Sandbox (ký HMAC-SHA512)
  → VNPay IPN / Return (/orders/vnpay-return → GET /payments/vnpay/return)
  → PAID (+ tích điểm loyalty) hoặc PAYMENT_FAILED (thử lại / hủy đơn)
  → /orders/[id] xác nhận & theo dõi trạng thái (polling 5s khi PAID/PREPARING)
  → Barista (/barista): PREPARING → READY ("Đồ uống đã sẵn sàng!") → COMPLETED
```

### 4.2 Bảng chức năng MVP

| Nhóm                       | Có trong MVP? | Bằng chứng code                                                                                                  |
| -------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------- |
| Menu                       | ✅            | `GET /products`, `GET /categories`, `GET /toppings` (`apps/api/src/products/`)                                   |
| Chi tiết sản phẩm          | ✅            | `GET /products/:id` + `apps/web/src/app/products/[id]/ProductDetailClient.tsx`                                   |
| Giỏ hàng                   | ✅            | `apps/web/src/store/cart.ts` (Zustand persist)                                                                   |
| Xác thực JWT               | ✅            | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` + `JwtAuthGuard` + `RolesGuard`                        |
| Đặt đơn                    | ✅            | `POST /orders` với `Idempotency-Key` + stock reserve optimistic locking (`apps/api/src/orders/`)                 |
| Thanh toán VNPay & mock    | ✅            | `/payments/vnpay/create-url`, `return`, `ipn` (`VnpayService`) + `POST /payments` (`MockPaymentGateway`)         |
| Mã giảm giá (BE + UI)      | ✅            | `POST /promotions/validate` + `PromotionsService` + ô nhập mã ở `apps/web/src/app/checkout/page.tsx`             |
| Điểm thưởng (loyalty)      | ✅            | `LoyaltyService.award()` công thức `floor(total / 10 000)` khi vào `PAID`; revoke khi `CANCELLED`                |
| Lịch sử đơn                | ✅            | `GET /orders/me` phân trang + `apps/web/src/app/orders/page.tsx`                                                 |
| Xác nhận & theo dõi đơn    | ✅            | `GET /orders/:id` + `apps/web/src/app/orders/[id]/page.tsx` polling 5 s khi `PAID`/`PREPARING`                   |
| Quản lý trạng thái đơn     | ✅            | 7-state machine `apps/api/src/orders/order-state-machine.ts` + `OrderStatusService.transition()`                 |
| Giao diện quầy pha chế     | ✅            | `/barista` Kanban 3 cột — `GET /orders/queue`, `PATCH /orders/:id/status` (`BARISTA`/`ADMIN`)                    |
| Hủy đơn (API + UI khách)   | ✅            | `POST /orders/:id/cancel` + nút hủy ở `/orders/[id]` — hoàn kho, thu hồi điểm, hoàn lượt mã, đánh dấu `REFUNDED` |
| Health check               | ✅            | `GET /health` trả uptime, version và trạng thái kết nối DB (`SELECT 1`)                                          |
| Rate-limit auth            | ✅            | `POST /auth/login` 5 req / 60 s (AT-22); global 100 req / 60 s (`THROTTLE_TTL`, `THROTTLE_LIMIT`)                |
| Log request + X-Request-Id | ✅            | `RequestLoggingMiddleware` + `HttpExceptionFilter` chèn `requestId` vào body + header                            |
| Swagger                    | ✅            | `/api-docs` (NestJS Swagger)                                                                                     |
| PWA (mobile-first)         | ✅            | `apps/web/src/app/manifest.ts` + `apps/web/public/sw.js`                                                         |
| Docker Compose             | ✅            | `docker-compose.yml` (4 service + healthcheck) + `docker-compose.dev.yml` (Postgres :5433 + Adminer :8080)       |

### 4.3 Ngoài phạm vi (Out-of-scope) — Backlog tương lai

| Hạng mục                               | Lý do loại ra                                                                                                    |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Trang quản trị Admin (UI riêng)        | `BrewLite-Sprint3.md` mục 3.2 chốt "KHÔNG làm" — role `ADMIN` dùng API quầy; dữ liệu qua Adminer/Prisma Studio.  |
| Thanh toán tiền thật (Live merchant)   | Chỉ tích hợp môi trường **VNPay Sandbox** (không phát sinh tiền thật) + `MockPaymentGateway` cho automated test. |
| Thông báo realtime (WebSocket / push)  | Polling 5–10 s đã đủ cho MVP; WebSocket thêm độ phức tạp và không nằm trong tiêu chí gốc.                        |
| Đa ngôn ngữ, chủ đề (i18n / theme)     | Chỉ tiếng Việt, 1 theme cho MVP.                                                                                 |
| Đặt lại đơn, yêu thích                 | Backlog PB-36 (Sau MVP).                                                                                         |
| Đa chi nhánh                           | 1 cửa hàng cho MVP.                                                                                              |
| Tải ảnh / quản lý file                 | Ảnh sản phẩm là static `apps/web/public/*.svg`, không cần upload.                                                |
| Refresh token / OAuth social login     | Chỉ JWT access token `expiresIn: 3600` s; đăng nhập lại khi hết hạn.                                             |
| Thanh toán phân tách / split bill      | 1 đơn = 1 giao dịch thành công.                                                                                  |
| Báo cáo doanh thu / dashboard thống kê | Không có yêu cầu gốc; nếu cần, dùng Adminer SQL query.                                                           |

---

## 5. Giả định (Assumptions)

| Mã  | Giả định                                                                                                                                                                |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | Khách có smartphone ≥ iOS 14 / Android 10, Chrome / Safari phiên bản gần đây, mạng 4G/Wi-Fi ổn định tại cửa hàng.                                                       |
| A2  | Nhân viên quầy có laptop/tablet mở sẵn `/barista` trong ca làm việc (polling 10 s cần tab active).                                                                      |
| A3  | Giảng viên có Node.js 20+, npm 10+, Docker Desktop khi chấm bài; hoặc truy cập URL production qua browser.                                                              |
| A4  | Dữ liệu seed (`npm run db:seed`) là đủ để demo: 4 user (`an`, `customer`, `barista`, `admin`), 2 danh mục, 5 sản phẩm (gồm Bạc xỉu stock=0), 5 topping, 3 mã giảm giá.  |
| A5  | Thanh toán thực tế trên UI dùng **VNPay Sandbox** (`vnp_ResponseCode=00` thành công, `24`/khác `00` thất bại); `MockPaymentGateway` dùng cho automated test và Swagger. |
| A6  | VND là đơn vị tiền duy nhất; giá và loyalty points là số nguyên (không có lẻ đồng).                                                                                     |
| A7  | Nhóm dùng PostgreSQL 16 (`postgres:16-alpine`) cho cả dev, CI và production.                                                                                            |
| A8  | Không có SLA chính thức — mục tiêu nội bộ: uptime demo ổn định trong tuần nghiệm thu.                                                                                   |

---

## 6. Ràng buộc (Constraints)

| Mã  | Loại         | Ràng buộc                                                                                                                             |
| --- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Công nghệ    | **Bắt buộc theo đề**: Next.js (FE PWA mobile-first), NestJS (BE), PostgreSQL. Không thay thế 3 thành phần này.                        |
| C2  | Deadline     | Toàn bộ Assignment 2 nộp theo mốc kế hoạch trong `docs/Assignment2-TaskAssignment.md`.                                                |
| C3  | Nhân lực     | 5 thành viên, làm việc song song theo phân công trong `docs/Assignment2-TaskAssignment.md`.                                           |
| C4  | Hạ tầng      | 1 instance backend; Postgres chạy container Docker port 5433 (dev) / 5432 (prod/compose). Không có Redis/Kafka ở MVP.                 |
| C5  | Quy trình    | Mọi tạo phẩm đi qua **Pull Request + CI xanh** mới được merge `main`; branch bảo vệ; `main` phản ánh bản chạy được mới nhất.          |
| C6  | Bảo mật      | Không lộ `User.passwordHash` ở bất kỳ response nào; secret không nằm trong repo (`.env` và `apps/*/.env` đều nằm trong `.gitignore`). |
| C7  | Thương mại   | Không giao dịch tiền thật; không thu thập PII ngoài email + mật khẩu băm bcrypt.                                                      |
| C8  | Localization | Toàn bộ UI + log nghiệp vụ bằng tiếng Việt; lỗi kỹ thuật (stack trace) theo thư viện chuẩn.                                           |

---

## 7. Rủi ro ban đầu (Initial risks)

| Mã  | Rủi ro                                                           | Mức     | Người chịu              | Giảm thiểu & Trạng thái                                                                                                             |
| --- | ---------------------------------------------------------------- | ------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Thanh toán/tạo đơn không idempotent → double charge khi retry    | Cao     | Kiện Minh + Trung Hiếu  | Thiết kế `Idempotency-Key` cho `POST /orders`, `POST /payments` và mã tất định cho VNPay IPN/Return (`orders-idempotency.spec.ts`). |
| R2  | Xung đột tồn kho khi 20 user cùng mua 1 món stock=5              | Cao     | Thanh Tùng              | Optimistic locking `Product.version` + retry 3 lần (`StockService.reserve`); spec `stock-concurrent.e2e-spec.ts`.                   |
| R3  | Deploy production fail sát hạn nộp                               | Rất cao | Hoàng Tịnh              | Chuẩn bị sẵn `cd.yml` (GHCR + deploy hook + smoke test `/health`) và `docs/runbook-rollback.md`.                                    |
| R4  | Trễ tạo phẩm Task 1–3 kéo theo Task 4–5                          | Rất cao | Thanh Tùng + Hoàng Tịnh | Đóng sớm Task 1–3 theo timeline, khóa scope MVP.                                                                                    |
| R5  | Secret bị commit vào repo công khai                              | Rất cao | Hoàng Tịnh              | Pre-commit hook `gitleaks` (`.gitleaks.toml`) + `.env.example` chỉ giữ placeholder + `.gitignore`.                                  |
| R6  | CI chậm → blocker PR merge                                       | Vừa     | Hoàng Tịnh              | Cache `npm` theo `package-lock.json` gốc; chạy job `backend` và `frontend` song song.                                               |
| R7  | E2E test flaky do thời gian polling / Playwright headless        | Vừa     | Hải Lý                  | Dùng `apps/web/e2e/checkout.spec.ts` giả lập phản hồi thanh toán nội bộ, upload artifact report/video.                              |
| R8  | DB migration drift khi dev chạy `prisma migrate dev --name init` | Vừa     | Trung Hiếu              | Đã dọn sạch drift; hiện có 6 migration chuẩn trong `apps/api/prisma/migrations/` + test `schema-constraints.spec.ts`.               |

---

## 8. Phụ lục — Liên kết chéo

- **Đề bài gốc:** `Assignment2-BrewLite.pdf` (mục 1.1, 3.1, 3.2).
- **Phân công & timeline:** `docs/Assignment2-TaskAssignment.md`.
- **Product Backlog & MoSCoW gốc:** `docs/BrewLite-ProductBacklog.md`.
- **Kế hoạch Sprint 3:** `docs/BrewLite-Sprint3.md`.
- **SRS chi tiết (FR/NFR):** `docs/requirements/srs.md` (T1.2).
- **Use-case trọng tâm Checkout:** `docs/requirements/uc-checkout.md` (T1.3).
- **Traceability matrix:** `docs/traceability-matrix.md` (T-Trace).
