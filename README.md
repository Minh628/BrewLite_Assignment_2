# BrewLite

Ứng dụng đặt cà phê không tiền mặt theo đề bài môn Công nghệ Phần mềm.

## Stack

- Frontend: Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, TanStack Query, Zustand
- Backend: NestJS 11 REST, Prisma 6 ORM, PostgreSQL 16, class-validator, Passport JWT, bcrypt
- Thanh toán: VNPay Sandbox v2.1.0 (HMAC-SHA512) + Mock Payment Gateway (cho automated test)
- DevOps: Docker Compose, npm workspaces, GitHub Actions (CI/CD)

## Cấu trúc

```text
BrewLite_Assignment_2/           # npm workspaces monorepo
├─ apps/
│  ├─ web/                        # @brewlite/frontend — Next.js 15 (App Router)
│  │  ├─ e2e/                     # Playwright tests (checkout, demo-recording)
│  │  ├─ public/                  # static assets + manifest PWA
│  │  └─ src/
│  │     ├─ app/                  # routes: /menu, /cart, /checkout, /orders, /barista, /login, /register
│  │     ├─ components/           # Button, Input, Header, SizeSelector, ToppingSelector, StatusBadge, ...
│  │     ├─ store/                # Zustand: auth (persist + cookie mirror), cart
│  │     ├─ lib/                  # api.ts, types.ts, pricing.ts, format.ts, auth-schemas.ts
│  │     └─ middleware.ts         # route guard /checkout
│  └─ api/                        # @brewlite/backend — NestJS 11
│     ├─ prisma/                  # schema.prisma, migrations, seed.ts
│     ├─ docker-entrypoint.sh
│     └─ src/
│        ├─ auth/                 # register/login/JWT, JwtAuthGuard, RolesGuard
│        ├─ common/filters/       # HttpExceptionFilter
│        ├─ orders/               # OrdersService + OrderStatusService (state machine 7 trạng thái)
│        ├─ pricing/              # PricingService (server = Single Source of Truth)
│        ├─ products/, categories/, toppings/
│        ├─ promotions/           # BREW10 / GIAM15K / HETHAN
│        ├─ payments/             # MockPaymentGateway + VNPay Sandbox v2.1.0
│        ├─ loyalty/, stock/      # award/revoke điểm + OCC
│        ├─ prisma/               # PrismaService global module
│        └─ app.module.ts, main.ts
├─ tests/                         # Jest unit & e2e specs (orders, auth, promotions, security, ...)
├─ docs/                          # SRS, ADR, traceability-matrix, api-contract, deployment, demo ...
│  ├─ architecture/               # overview.md + adr/001-005
│  ├─ erd/                        # erd_v2.md + erd.dbml
│  ├─ requirements/               # srs.md, context-and-scope.md, uc-checkout.md
│  ├─ diagrams/                   # UML: use-case, activity, sequence, class, deployment
│  └─ evidence/                   # video demo T5.4 (MP4)
├─ scripts/                       # perf (autocannon), convert_demo_mp4.mjs
├─ .github/workflows/ci.yml       # Backend + Frontend CI job
├─ docker-compose.yml             # prod: PostgreSQL + api + web
├─ docker-compose.dev.yml         # dev: PostgreSQL 16 + Adminer
├─ package.json                   # npm workspaces (apps/web, apps/api)
└─ .env.example
```

## Tài liệu dự án

- **Đóng góp & quy ước làm việc:** [`docs/CONTRIBUTING.md`](./docs/CONTRIBUTING.md) (branch strategy, Conventional Commits, Definition of Done, PR checklist)
- **Kiến trúc tổng quan + chỉ mục ADR:** [`docs/architecture/overview.md`](./docs/architecture/overview.md) · [`docs/architecture/adr/README.md`](./docs/architecture/adr/README.md)
- **SRS & phạm vi:** [`docs/requirements/srs.md`](./docs/requirements/srs.md) · [`docs/requirements/context-and-scope.md`](./docs/requirements/context-and-scope.md) · [`docs/requirements/uc-checkout.md`](./docs/requirements/uc-checkout.md)
- **Ma trận truy vết:** [`docs/traceability-matrix.md`](./docs/traceability-matrix.md)
- **Thiết kế CSDL (ERD):** [`docs/erd/erd_v2.md`](./docs/erd/erd_v2.md) · [`docs/erd/erd.dbml`](./docs/erd/erd.dbml)
- **Hợp đồng API:** [`docs/api-contract.md`](./docs/api-contract.md)
- **Sơ đồ UML:** [`docs/diagrams/`](./docs/diagrams/) (use-case, activity, sequence, class, deployment)
- **Triển khai (Deployment) & rollback:** [`docs/deployment.md`](./docs/deployment.md) · [`docs/runbook-rollback.md`](./docs/runbook-rollback.md)
- **Kịch bản demo & phát hành:** [`docs/demo.md`](./docs/demo.md) · [`docs/demo-script.md`](./docs/demo-script.md) · [`docs/release-notes.md`](./docs/release-notes.md)
- **Video demo T5.4:** [`docs/evidence/`](./docs/evidence/) (desktop + mobile MP4)

## Giao diện quầy pha chế & tài khoản test

### Tách port giữa khách và quầy

Khách và nhân viên dùng **cùng codebase Next.js** nhưng chạy 2 instance khác port để `localStorage`/`cookie` tách riêng — login song song 2 tài khoản trong cùng browser không đụng nhau.

| URL                            | Vai trò          | Chạy bằng              |
| ------------------------------ | ---------------- | ---------------------- |
| http://localhost:3000          | Khách hàng       | `npm run dev`          |
| http://localhost:3001          | Backend API      | `npm run dev` (chung)  |
| http://localhost:3002/barista  | Nhân viên quầy   | `npm run dev:barista`  |
| http://localhost:8080          | Adminer (xem DB) | `npm run dev:db` (kèm) |
| http://localhost:3001/api-docs | Swagger          | `npm run dev` (chung)  |

Backend chỉ cần 1 instance — cả 2 FE gọi chung backend ở `:3001`. Đơn hàng tự sync vì cùng DB (`barista` polling 10 s, trang xác nhận khách polling 5 s).

### Tài khoản seed (chạy `npm run db:seed`)

| Vai trò  | Email                  | Mật khẩu      |
| -------- | ---------------------- | ------------- |
| CUSTOMER | `an@brewlite.vn`       | `matkhau123`  |
| CUSTOMER | `customer@brewlite.vn` | `Password123` |
| BARISTA  | `barista@brewlite.vn`  | `matkhau123`  |
| ADMIN    | `admin@brewlite.vn`    | `matkhau123`  |

### Luồng demo end-to-end

1. Khách `:3000/menu` → chọn món → cart → checkout → thanh toán qua **VNPay** (`vnp_ResponseCode=00` thành công).
2. Khách tự chuyển `/orders/{id}` — badge "Đã thanh toán - Mời tới quầy lấy nước".
3. Quầy `:3002/barista` (login `barista@brewlite.vn`) — đơn xuất hiện cột **Chờ pha** trong ≤10 s → bấm **Nhận pha** → **Hoàn tất pha** → **Đã giao khách**.
4. Khách thấy badge chuyển **Đang pha chế** → **Sẵn sàng** + banner "Đồ uống đã sẵn sàng!" trong ≤5 s.

Có thể bỏ qua UI quầy bằng cách gọi trực tiếp `PATCH /orders/:id/status` qua Swagger (Authorize bằng JWT barista).

## Thay đổi gần đây

- **PB-23 (Sub-task 23.1 & 23.2): Log request & mã tương quan `X-Request-Id`**
  - `RequestLoggingMiddleware` ghi một dòng log cho mọi request: requestId, method, url, status, thời gian (kể cả request bị guard chặn 401/429 và route không tồn tại 404).
  - Body lỗi có thêm `requestId` trùng header `X-Request-Id` (xem mục [Đọc log request](#đọc-log-request-pb-23)).
- **PB-16 (Sub-task 16.1): Swagger tại [`/api-docs`](http://localhost:3001/api-docs)** cho products, categories, toppings, auth, orders; nút Authorize (Bearer JWT) gọi thử được `POST /orders`, `GET /auth/me`.
- **PB-29 (Sub-task 29.1 & 29.2): Đo hiệu năng bằng autocannon** — kịch bản ở `scripts/perf/`, kết quả ở [`docs/perf-report.md`](./docs/perf-report.md).
- **PB-07 (Sub-task 7.2): AuthModule - API Đăng ký (`POST /auth/register`)**
  - Xây dựng API đăng ký người dùng với mật khẩu băm bcrypt (salt rounds = 10) và tự động ký phát hành JWT accessToken.
  - Triển khai cơ chế chống race condition (bắt lỗi Prisma P2002 và ném HTTP 409 Conflict), Fast Pre-check tối ưu hóa CPU và Data Whitelisting (loại trừ tuyệt đối `passwordHash`).
- **PB-14 (Sub-task 14.1 & 14.2): Nền tảng API & Chuẩn hóa lỗi**
  - Kích hoạt `ValidationPipe` toàn cục với `whitelist: true`, `transform: true`, `forbidNonWhitelisted: true`, `enableImplicitConversion: true` để validate dữ liệu chặt chẽ và từ chối field lạ (400 Bad Request).
  - Tích hợp `HttpExceptionFilter` toàn cục chuẩn hóa cấu trúc phản hồi lỗi thống nhất cho mọi API.
- **PB-14 (Sub-task 14.3): CORS, Health Check & Quy ước API**
  - Cấu hình CORS linh hoạt theo biến môi trường `CORS_ORIGIN`, bật credentials và mở các header quan trọng như `Idempotency-Key`.
  - Triển khai endpoint `GET /health` trả về mã HTTP 200 kèm uptime và trạng thái service.
  - Ban hành tài liệu hợp đồng & quy ước API chi tiết tại [`docs/api-contract.md`](./docs/api-contract.md).
- **PB-22 (Sub-task 22.1 & 22.2): Bảo mật API, Helmet, Rate-limiting & Che giấu Stack Trace**
  - Tích hợp `helmet` tại `main.ts` cấu hình các HTTP security headers tiêu chuẩn (`X-Content-Type-Options`, `X-Frame-Options`,...).
  - Cấu hình `@nestjs/throttler` chống brute-force cho route `POST /auth/login`: tối đa 5 requests/phút (request thứ 6 trả về HTTP 429 Too Many Requests theo tiêu chí AT-22).
  - Hoàn thiện CORS Whitelist dựa trên biến môi trường `CORS_ORIGIN` với `credentials: true`.
  - Ẩn toàn bộ stack trace và chi tiết schema/database ở môi trường Production (`NODE_ENV=production`) tại `HttpExceptionFilter`, tự động gán và trả về `X-Request-Id` hỗ trợ đối chiếu log.

## API / Function

### `POST /auth/register`

- **Mô tả:** Đăng ký tài khoản người dùng mới và cấp phát token JWT.
- **Request Body:**
  ```json
  {
    "email": "user@brewlite.vn",
    "password": "securepassword123"
  }
  ```
  _(Email tự động được chuẩn hóa trim/lowercase; Mật khẩu tối thiểu 8 ký tự)._
- **Response Success (HTTP 201 Created):**
  ```json
  {
    "user": {
      "id": 1,
      "email": "user@brewlite.vn",
      "role": "CUSTOMER"
    },
    "accessToken": "jwt_token_string"
  }
  ```
- **Response Errors:**
  - `400 Bad Request`: Thiếu trường, email không đúng định dạng, mật khẩu < 8 ký tự, hoặc chứa trường không cho phép.
  - `409 Conflict`: Email đã tồn tại trong hệ thống (`"message": "Email already registered"`).

## Chuẩn hóa lỗi API

Mọi lỗi từ hệ thống (client error 4xx hoặc server error 5xx) đều tuân theo cấu trúc JSON:

```json
{
  "statusCode": 400,
  "message": ["tên trường không hợp lệ"],
  "error": "Bad Request",
  "path": "/api/v1/endpoint",
  "timestamp": "2026-09-30T13:30:00.000Z",
  "requestId": "0b6f8a52-3f7c-4a5e-9d0e-6f1c2b7a9e11"
}
```

Ở môi trường Production (`NODE_ENV=production`), khi gặp lỗi nội bộ máy chủ (HTTP 500), response được làm sạch tối đa nhằm ngăn chặn rò rỉ stack trace hoặc chi tiết CSDL:

```json
{
  "statusCode": 500,
  "message": "Internal server error",
  "requestId": "uuid_string",
  "timestamp": "2026-10-19T20:00:00.000Z"
}
```

## Bảo mật (Security Configuration)

### 1. Biến môi trường bảo mật

| Tên biến         | Kiểu dữ liệu                   | Mặc định                | Mô tả                                                                          |
| :--------------- | :----------------------------- | :---------------------- | :----------------------------------------------------------------------------- |
| `CORS_ORIGIN`    | Chuỗi (phân tách bởi dấu phẩy) | `http://localhost:3000` | Whitelist domain frontend được phép truy cập API kèm `credentials: true`.      |
| `THROTTLE_TTL`   | Số nguyên (giây)               | `60`                    | Chu kỳ thời gian theo dõi tần suất gửi request (Rate-limiting).                |
| `THROTTLE_LIMIT` | Số nguyên                      | `100`                   | Số lượng request tối đa được phép trong mỗi chu kỳ cho các route thông thường. |

### 2. Giới hạn tần suất (Rate Limiting) chống Brute-force

- **Quy tắc endpoint nhạy cảm:** Endpoint `POST /auth/login` được cấu hình chặt chẽ tối đa **5 lần / 60 giây (1 phút)** trên mỗi địa chỉ IP (theo tiêu chí nghiệm thu AT-22).
- **Phản hồi khi vượt ngưỡng (HTTP 429 Too Many Requests):**
  - Khi gửi request thứ 6 trong vòng 1 phút, server lập tức từ chối và phản hồi:
  ```json
  {
    "statusCode": 429,
    "message": "Too Many Requests",
    "error": "Too Many Requests",
    "path": "/auth/login",
    "timestamp": "2026-10-19T20:00:00.000Z"
  }
  ```
  - Đi kèm header `Retry-After` thông báo số giây cần chờ trước khi được phép thử lại.

### 3. Tra cứu log qua `X-Request-Id` khi gặp lỗi 500

- Mọi phản hồi API đều mang header `X-Request-Id`. Nếu client hoặc API Gateway gửi lên header `X-Request-Id`, hệ thống sẽ kế thừa; nếu không, hệ thống sẽ tự sinh UUIDv4.
- Khi gặp mã lỗi `500 Internal Server Error`, client nhận được `requestId` trong thân JSON để báo cáo sự cố.
- **Cách tra cứu:**
  1. Trích xuất mã `requestId` từ response lỗi của người dùng hoặc tab Network.
  2. Tìm kiếm log chi tiết trên server theo mã requestId:
     ```bash
     docker compose logs backend | grep "requestId_can_tim"
     ```
  3. Server log sẽ hiển thị đầy đủ thông tin stack trace và ngữ cảnh lỗi mà không bị rò rỉ ra bên ngoài.

## Đọc log request (PB-23)

Mỗi request sinh đúng một dòng log ngữ cảnh `HTTP` khi response kết thúc:

```text
[Nest] 4821  - 10/24/2026, 10:31:34 AM     LOG [HTTP] [0b6f8a52-3f7c-4a5e-9d0e-6f1c2b7a9e11] GET /products?q=ca%20phe 200 16.8ms
[Nest] 4821  - 10/24/2026, 10:31:35 AM    WARN [HTTP] [5d1c...] POST /orders 401 2.1ms
[Nest] 4821  - 10/24/2026, 10:31:35 AM    WARN [HttpExceptionFilter] [5d1c...] 401 Unauthorized: Unauthorized
```

- **Định dạng:** `[requestId] METHOD url status thời_gian`. Mức `LOG` cho 2xx/3xx, `WARN` cho 4xx, `ERROR` cho 5xx.
- **requestId:** lấy từ header `X-Request-Id` client gửi lên (chỉ nhận chữ, số, `.`, `_`, `-`, tối đa 128 ký tự để không giả mạo được dòng log), nếu không có thì server sinh UUID. Mã này luôn được trả lại trong header `X-Request-Id` và trong body lỗi (`requestId`).
- **Lỗi 4xx:** thêm một dòng `HttpExceptionFilter` ghi lý do (ví dụ thông báo validate). **Lỗi 500:** thêm dòng `Unhandled Exception` kèm stack trace; stack trace chỉ nằm trong log, không trả ra client ở production.
- **Tra một request:** lấy `requestId` từ tab Network (header `X-Request-Id`) hoặc body lỗi, rồi lọc log:
  ```bash
  npm run dev 2>&1 | grep "<requestId>"          # chạy local
  docker compose logs backend | grep "<requestId>" # chạy Docker
  ```

## Tài liệu API (Swagger)

- Mở http://localhost:3001/api-docs (JSON OpenAPI: `/api-docs-json`).
- Gọi thử route cần đăng nhập: chạy `POST /auth/login` với tài khoản seed `customer@brewlite.vn` / `Password123`, copy `accessToken`, bấm **Authorize**, dán token rồi gọi `POST /orders`.

## Đo hiệu năng (PB-29)

Chạy trên database riêng vì `POST /orders` tạo đơn thật. Khởi động backend với `THROTTLE_LIMIT` lớn, nếu không rate-limit 100 request/phút sẽ trả 429:

```bash
THROTTLE_LIMIT=1000000 NODE_ENV=production npm run start --workspace @brewlite/backend
npm run perf:products   # GET /products (menu đầy đủ + lọc/tìm)
npm run perf:orders     # POST /orders có Bearer token
```

Biến tùy chọn: `PERF_BASE_URL`, `PERF_DURATION` (giây, mặc định 20), `PERF_CONNECTIONS` (mặc định 10), `PERF_OUT` (ghi JSON kết quả). Script thoát mã 1 nếu p95 ≥ 500 ms hoặc có response không phải 2xx. Kết quả đo: [`docs/perf-report.md`](./docs/perf-report.md).

## Chạy local

Yêu cầu: Node.js 20+, npm 10+, PostgreSQL 16+ (cài local hoặc chạy bằng Docker Desktop).

```bash
cp .env.example .env
npm ci
# Nếu dùng Docker Desktop thay cho PostgreSQL cài local:
npm run dev:db        # Postgres :5433 + Adminer :8080
npm run db:generate
npm run db:migrate
npm run db:seed       # tạo 3 tài khoản test (customer/barista/admin)
npm run dev           # Terminal A: backend :3001 + FE khách :3000
# Mở Terminal B để chạy FE quầy pha chế:
npm run dev:barista   # FE quầy :3002 (chung backend/DB với :3000)
```

- FE khách: http://localhost:3000/menu
- FE quầy: http://localhost:3002/barista (login `barista@brewlite.vn` / `matkhau123`)
- Backend API: http://localhost:3001 — `GET /health`, `GET /products`
- Swagger: http://localhost:3001/api-docs
- Adminer (xem DB): http://localhost:8080 (server `postgres`, user/db `brewlite`)

Thanh toán trên giao diện sử dụng luồng **VNPay Sandbox** (`POST /payments/vnpay/create-url` → `vnpay-return` / `ipn`).
Các bài test tự động nội bộ (`MockPaymentGateway`) hỗ trợ mô phỏng kết quả thanh toán xác định mà không phụ thuộc mạng ngoài.

Chạy kiểm thử giao diện đầu-cuối (cần database đã migrate/seed và Chromium của Playwright):

```powershell
npx playwright install chromium
npm run test:e2e --workspace @brewlite/frontend
```

Playwright chạy checkout ở viewport mobile 375 × 667, giả lập phản hồi thanh toán thành công qua API nội bộ để không phụ thuộc VNPay Sandbox. Báo cáo HTML, ảnh chụp và video được lưu trong `apps/web/playwright-report/` và `apps/web/test-results/`. CI cũng chạy E2E và lưu các tệp này thành artifact.

## Chạy bằng Docker (dev)

Yêu cầu: Docker Desktop, file `.env.dev` (tạo từ `.env.example`).

```bash
# Lần đầu: tạo file env
cp .env.example .env.dev
# Điền credentials vào .env.dev

docker compose --env-file .env.dev -f docker-compose.dev.yml up --build
```

PostgreSQL dev chạy trên `localhost:5433` (tránh xung đột với port 5432 local).

## Chạy bằng Docker (production)

```powershell
Copy-Item .env.example .env
docker compose up --build
```

## Lộ trình API MVP

**Public:**

- `GET /health` (kèm kiểm tra DB `SELECT 1` và `version`)
- `GET /products`, `GET /products/:id`, `GET /categories`, `GET /toppings`
- `POST /auth/register`, `POST /auth/login`
- `GET /payments/vnpay/ipn`, `GET /payments/vnpay/return` (VNPay callback)

**Cần JWT (CUSTOMER):**

- `GET /auth/me`
- `POST /promotions/validate`
- `POST /orders` (header `Idempotency-Key`), `GET /orders/me`, `GET /orders/:id`, `POST /orders/:id/cancel`
- `POST /payments/vnpay/create-url` (VNPay Sandbox) · `POST /payments` (header `Idempotency-Key`, Mock Gateway cho test)

**Cần JWT role BARISTA/ADMIN:**

- `GET /orders/queue` — hàng đợi quầy (đơn `PAID`/`PREPARING`/`READY`, FIFO)
- `PATCH /orders/:id/status` — chuyển trạng thái (`PREPARING` / `READY` / `COMPLETED`)
- `POST /orders/:id/cancel` — hủy đơn tại quầy (khi đơn còn ở `PENDING`/`PAYMENT_FAILED`/`PAID`)

## Lệnh hữu ích

```powershell
npm run build
npm run lint
npm run db:migrate
npm run db:seed
npm run docker:down
```
