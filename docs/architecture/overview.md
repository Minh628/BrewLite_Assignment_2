# BrewLite — Kiến trúc hệ thống (Task 3.1)

- **Mã:** T3.1
- **Phiên bản:** 1.2 — đồng bộ VNPay Sandbox v2.1.0, `PaymentsModule`, `GET /health` kiểm tra DB và cấu trúc thực tế `apps/web/`, `apps/api/`
- **Người viết:** Hoàng Tịnh (DevOps / Architect) · Kiện Minh (M2) — mục 1.2, 3.6–3.9
- **Trạng thái:** Accepted — đồng bộ với mã nguồn thực tế
- **Tài liệu liên quan:** `docs/api-contract.md` (v3.1), `docs/erd/erd_v2.md`, `docs/architecture/adr/README.md` (ADR 001–005), `docs/deployment.md` (T3.2)

---

## 1. Tổng quan

BrewLite là ứng dụng đặt cà phê không tiền mặt, gồm hai ứng dụng triển khai độc lập trong một monorepo:

| Thành phần    | Công nghệ                                                               | Thư mục                                  | Vai trò                                                                    |
| ------------- | ----------------------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------- |
| **Web (PWA)** | Next.js 15 (App Router), React 19, TypeScript, TailwindCSS              | `apps/web/`                              | Giao diện khách: menu → chi tiết → giỏ → đặt đơn → thanh toán → lịch sử    |
| **API**       | NestJS 11, TypeScript, Prisma 6, passport-jwt, class-validator, Swagger | `apps/api/`                              | Toàn bộ nghiệp vụ, xác thực, tính giá, đặt đơn, thanh toán, trạng thái đơn |
| **Database**  | PostgreSQL 16                                                           | `docker-compose.yml`, `apps/api/prisma/` | Lưu trữ bền vững, ràng buộc duy nhất, transaction, khóa dòng               |
| **Hạ tầng**   | Docker Compose, GitHub Actions                                          | repo gốc, `.github/workflows/`           | Chạy local một lệnh, CI tự động                                            |

**Nguyên tắc cốt lõi:** _Server là Single Source of Truth cho mọi con số tài chính._ Client có thể tính trước để hiển thị, nhưng giá, giảm giá, tổng tiền, điểm thưởng đều do API tính lại từ DB rồi trả về.

### 1.1. Sơ đồ phân lớp (C4 — mức Container)

```
┌──────────────────────────── Trình duyệt (mobile-first / PWA) ────────────────────────────┐
│                                                                                          │
│  Next.js 15 App Router (apps/web/)                                                       │
│  ├─ Server Components: gọi API hoặc SSR lần đầu                                          │
│  ├─ Client Components: form, giỏ hàng, checkout                                          │
│  ├─ Zustand stores: auth (persist + cookie mirror), cart (persist local)                 │
│  ├─ middleware.ts: chặn /checkout khi chưa có cookie brewlite-auth                       │
│  └─ lib/api.ts: fetch + Authorization Bearer + xử lý 401 tập trung                       │
└───────────────────────────────────────┬──────────────────────────────────────────────────┘
                                        │ HTTPS · JSON · Bearer JWT
                                        ▼
┌─────────────────────────────── API NestJS (apps/api/ :3001) ─────────────────────────────┐
│  main.ts                                                                                 │
│  ├─ helmet()                       bảo mật header                                        │
│  ├─ enableCors(CORS_ORIGIN)         whitelist origin, cho localhost dev                   │
│  ├─ ValidationPipe (whitelist, forbidNonWhitelisted, transform)                           │
│  ├─ HttpExceptionFilter              body lỗi chuẩn + `code` nghiệp vụ                    │
│  ├─ RequestLoggingMiddleware         X-Request-Id, log method/url/status/ms               │
│  └─ Swagger /api-docs                                                                    │
│                                                                                          │
│  AppModule                                                                               │
│  ├─ ThrottlerModule (APP_GUARD)      giới hạn request/phút                               │
│  ├─ PrismaModule (@Global)           PrismaService                                       │
│  ├─ AuthModule                       register/login, JwtStrategy, JwtAuthGuard, RolesGuard│
│  ├─ ProductsModule                   GET /products, /products/:id, /toppings, /categories │
│  ├─ PricingModule                    tính đơn giá & tổng đơn từ DB                        │
│  ├─ OrdersModule                     POST /orders, GET /orders/me|queue|:id, PATCH status,│
│  │                                   POST cancel, OrderStatusService, Loyalty/StockHooks  │
│  ├─ PaymentsModule                   VNPay Sandbox (/payments/vnpay/*), POST /payments    │
│  │                                   (MockPaymentGateway), POST /payments/simulate        │
│  ├─ PromotionsModule                 POST /promotions/validate, evaluate/consume/release  │
│  ├─ LoyaltyModule                    award/revoke điểm thưởng                             │
│  └─ StockModule                      kiểm soát tồn kho (OCC) + hoàn kho                   │
│  AppController                       GET / (hello), GET /health (kèm kiểm tra DB)         │
└───────────────────────────────────────┬──────────────────────────────────────────────────┘
                                        │ TCP 5432 · Prisma Client
                                        ▼
┌────────────────────────────── PostgreSQL 16 (postgres:16-alpine) ───────────────────────┐
│  Category · Product · ProductSize · Topping · ProductTopping · User                     │
│  Order · OrderItem · OrderItemTopping · Promotion · Payment                             │
│  enums: Role · Size · OrderStatus · PaymentMethod · PaymentStatus · DiscountType         │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

### 1.2. Sơ đồ ngữ cảnh (C4 — mức Context)

```mermaid
C4Context
    title Sơ đồ ngữ cảnh hệ thống BrewLite (C4 Context)

    Person(customer, "Khách hàng (Customer)", "Đặt đồ uống, áp mã khuyến mãi, thanh toán thẻ/ví, theo dõi đơn.")
    Person(barista, "Nhân viên pha chế (Barista)", "Nhận đơn đã thanh toán, chuyển PREPARING → READY.")
    Person(admin, "Quản trị viên (Admin)", "Quản lý danh mục, khuyến mãi, tồn kho, đối soát thanh toán (qua API).")

    System(brewlite, "Hệ thống BrewLite", "Định giá, khuyến mãi, tồn kho đồng thời, state machine, giao dịch idempotent.")

    System_Ext(vnpay, "VNPay Sandbox v2.1.0 (+ Mock Gateway)", "Cổng thanh toán VNPay HMAC-SHA512 cho UI; MockPaymentGateway cho automated test.")
    SystemDb_Ext(postgres, "PostgreSQL", "Users, Products, Categories, Toppings, Orders, OrderItems, Payments, Promotions.")

    Rel(customer, brewlite, "Tạo đơn, áp mã, thanh toán", "HTTPS / REST")
    Rel(barista, brewlite, "Cập nhật trạng thái pha chế", "HTTPS")
    Rel(admin, brewlite, "Quản trị menu, mã ưu đãi", "HTTPS / API")
    Rel(brewlite, vnpay, "Tạo URL / xác thực IPN & Return (hoặc Mock)", "HTTPS / HMAC-SHA512")
    Rel(brewlite, postgres, "Đọc/ghi ACID (OCC & row lock)", "Prisma (TCP 5432)")
```

> Theo phạm vi Sprint 3, Admin **không có UI riêng** — dùng API quầy + Adminer/Prisma Studio (xem `docs/requirements/context-and-scope.md`).

---

## 2. Frontend — Next.js PWA

### 2.1. Cấu trúc thư mục

```
apps/web/src/
├─ app/
│  ├─ layout.tsx, page.tsx, menu/ (thực đơn), providers.tsx (React Query + Toast), manifest.ts
│  ├─ products/[id]/          chi tiết: chọn size/topping/số lượng
│  ├─ cart/                   giỏ hàng
│  ├─ checkout/               áp mã giảm giá + tạo đơn + chuyển hướng VNPay (bảo vệ bởi middleware)
│  ├─ orders/                 lịch sử (/orders), chi tiết & polling (/orders/[id]), kết quả VNPay (/orders/vnpay-return)
│  ├─ barista/                Kanban quầy pha chế 3 cột (polling 10s, BARISTA/ADMIN)
│  └─ login/, register/       xác thực
├─ components/                Button, Input, Header, SizeSelector, ToppingSelector, EmptyState, StatusBadge, product/*
├─ store/                     auth.ts (Zustand persist + cookie), cart.ts (persist)
├─ lib/                       api.ts, types.ts, pricing.ts, format.ts, auth-schemas.ts, menu-query.ts
├─ hooks/                     useToast, useProducts, useCategories, useDebouncedValue
└─ middleware.ts              route guard (/checkout/:path*)
```

### 2.2. State management

| State                             | Công nghệ                       | Lưu trữ                                 | Lý do                                      |
| --------------------------------- | ------------------------------- | --------------------------------------- | ------------------------------------------ |
| Dữ liệu từ API (products, orders) | TanStack React Query            | Cache trong bộ nhớ                      | Có retry, refetch, loading/error sẵn       |
| Phiên đăng nhập                   | Zustand + `persist`             | `localStorage` + cookie `brewlite-auth` | Cần đồng bộ đọc được ở middleware (Edge)   |
| Giỏ hàng                          | Zustand + `persist` (version 1) | `localStorage`                          | Giữ giỏ khi reload; không cần server       |
| Phiên checkout tạm                | `sessionStorage`                | `brewlite-checkout:<userId>`            | Lưu `orderKey`, `order` khi redirect VNPay |

### 2.3. Route guard

`middleware.ts` chỉ chặn **`/checkout/:path*`** (chưa có cookie `brewlite-auth` → redirect `/login?returnUrl=/checkout`). Không chặn `/login` để hỗ trợ chuyển nhanh tài khoản khách ↔ nhân viên quầy. Đây là lớp bảo vệ UX; **quyền thực sự nằm ở API** (`JwtAuthGuard` + `RolesGuard`).

### 2.4. Hợp đồng với API

- Mọi request đi qua `lib/api.ts`: tự gắn `Authorization`, tự bắt **401** (xóa auth + chuyển `/login?returnUrl=…`), bọc lỗi thành `ApiError` có `status` và `message`.
- Kiểu dữ liệu định nghĩa ở `lib/types.ts`, khớp `docs/api-contract.md`.

---

## 3. Backend — NestJS theo module

### 3.1. Bảng module

| Module       | Controller/Endpoint                                                                                                                     | Trách nhiệm chính                                                                                                       | Phụ thuộc                             |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `prisma`     | —                                                                                                                                       | `PrismaService` dùng chung (`@Global`)                                                                                  | —                                     |
| `auth`       | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`                                                                               | bcrypt, cấp JWT, `JwtStrategy`, `RolesGuard`, `@CurrentUser`                                                            | prisma                                |
| `products`   | `GET /products?category=&q=`, `GET /products/:id`, `GET /categories`, `GET /toppings`                                                   | Đọc menu, lọc danh mục, tìm không dấu, cờ `inStock`, chi tiết kèm size                                                  | prisma                                |
| `pricing`    | — (nội bộ)                                                                                                                              | Tính `unitPrice`/`lineTotal`/`subtotal` từ DB, bỏ qua giá client                                                        | prisma                                |
| `promotions` | `POST /promotions/validate`                                                                                                             | Kiểm tra & tính giảm PERCENT/FIXED; `consumeUsage`/`releaseUsage`                                                       | prisma                                |
| `orders`     | `POST /orders`, `GET /orders/me`, `GET /orders/queue`, `GET /orders/:id`, `PATCH /orders/:id/status`, `POST /orders/:id/cancel`         | Tạo đơn transaction + idempotency; `OrderStatusService` (state machine); `LoyaltyHooksService`, `StockHooksService`     | pricing, promotions, loyalty, stock   |
| `payments`   | `POST /payments/vnpay/create-url`, `GET /payments/vnpay/ipn`, `GET /payments/vnpay/return`, `POST /payments`, `POST /payments/simulate` | Thanh toán VNPay Sandbox v2.1.0 (`VnpayService`) + Mock Gateway (`PaymentsService` + `Idempotency-Key` + `requestHash`) | orders (`OrderStatusService`), prisma |
| `loyalty`    | — (hook)                                                                                                                                | `award`/`revoke` điểm, chống cộng đôi                                                                                   | prisma                                |
| `stock`      | (nội bộ)                                                                                                                                | Trừ/hoàn tồn kho bằng optimistic locking                                                                                | prisma                                |
| `common`     | —                                                                                                                                       | `HttpExceptionFilter`, `RequestLoggingMiddleware`, DTO lỗi                                                              | —                                     |

### 3.2. Luồng tạo đơn (tóm tắt)

```
Client ──POST /orders (Bearer, Idempotency-Key?, promoCode?)──▶ OrdersController
  1. JwtAuthGuard           → req.user
  2. ValidationPipe         → CreateOrderDto
  3. OrdersService.create
     a. tra đơn theo (userId, key)  ─ có ─▶ 200 replayed
     b. PricingService         tính giá từ DB
     c. PromotionsService      evaluate (PROMO_* nếu sai)
     d. $transaction
          Order + OrderItem + OrderItemTopping
          StockService.reserve(tx, items) (OCC, retry tối đa 3 lần)
          PromotionsService.consumeUsage(tx, promo) (updateMany có điều kiện)
     e. P2002 khi đua ─▶ tra lại ─▶ 200 replayed | 409
  → 201 { orderId, code, status: PENDING, subtotal, discount, promoCode, total, items, createdAt }
```

Chi tiết quyết định: **ADR-005**; tính toàn vẹn thanh toán/kho: **ADR-003**.

### 3.3. Xử lý lỗi thống nhất

`HttpExceptionFilter` trả mọi lỗi cùng một schema:

```json
{
  "statusCode": 400,
  "code": "PROMO_EXPIRED",
  "message": "Mã giảm giá 'HETHAN' đã hết hạn hoặc chưa tới thời gian sử dụng",
  "error": "Bad Request",
  "path": "/promotions/validate",
  "timestamp": "2026-11-05T10:00:00.000Z",
  "requestId": "uuid-v4"
}
```

Trường `code` chỉ xuất hiện với lỗi nghiệp vụ (`PROMO_*`, `INVALID_TRANSITION`, `ORDER_NOT_PAYABLE`, `OUT_OF_STOCK`, `IDEMPOTENCY_KEY_*`). `requestId` trùng header `X-Request-Id` để đối chiếu log.

### 3.4. Cấu hình (biến môi trường)

| Biến                               | Ví dụ                                                                           | Dùng ở                  |
| ---------------------------------- | ------------------------------------------------------------------------------- | ----------------------- |
| `DATABASE_URL`                     | `postgresql://brewlite:…@localhost:5432/brewlite?schema=public`                 | Prisma                  |
| `JWT_SECRET`                       | chuỗi ≥ 32 ký tự                                                                | AuthModule/JwtStrategy  |
| `PORT`                             | `3001`                                                                          | main.ts                 |
| `CORS_ORIGIN`                      | `http://localhost:3000` (nhiều giá trị cách dấu phẩy)                           | main.ts                 |
| `THROTTLE_TTL` / `THROTTLE_LIMIT`  | `60` / `100`                                                                    | ThrottlerModule         |
| `VNP_TMN_CODE` / `VNP_HASH_SECRET` | Mã merchant & secret VNPay Sandbox                                              | VnpayService            |
| `VNP_URL` / `VNP_RETURN_URL`       | `https://sandbox.vnpayment.vn/...`, `http://localhost:3000/orders/vnpay-return` | VnpayService            |
| `BUILD_VERSION`                    | `1.0.0` (hoặc commit SHA)                                                       | AppController (/health) |
| `NEXT_PUBLIC_API_URL`              | `http://localhost:3001`                                                         | Frontend                |

`.env.example` ở gốc, `apps/api/.env.example`, `apps/web/.env.example` — **không commit giá trị thật**.

### 3.5. Quan sát & vận hành (Observability)

| Hạng mục     | Hiện có                                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| Health check | `GET /health` → `{ status, timestamp, uptime, service, database, version }` (chạy `SELECT 1`, trả 503 khi DB lỗi) |
| Request ID   | Middleware sinh `X-Request-Id`, trả lại header, đưa vào body lỗi                                                  |
| Logging      | `RequestLoggingMiddleware` log method, url, status, thời gian, requestId                                          |
| API docs     | Swagger `/api-docs` (tag Auth, Products, Orders, Payments, Promotions, Health)                                    |
| Hiệu năng    | `scripts/perf/*` + `docs/perf-report.md` (autocannon)                                                             |

### 3.6. Phân tầng trong backend (Modular Monolith 3 lớp)

```mermaid
graph TD
    subgraph "Tier 1: Presentation"
        Client[Next.js Client / Mobile Web]
        Route[NestJS Routing]
        Pipes[Global ValidationPipe - whitelist & transform]
        Filters[Global HttpExceptionFilter]
        Guards[JwtAuthGuard / RolesGuard]
        Controllers[Controllers: Auth, Products, Orders, Payments, Promotions]
    end

    subgraph "Tier 2: Business Logic"
        AuthServ[AuthService: bcrypt salt=10, JWT]
        ProdServ[ProductsService: catalog, sizes, toppings]
        PriceServ[PricingService: Single Source of Truth]
        OrderServ[OrdersService: tạo đơn, hủy đơn, snapshot]
        StatusServ[OrderStatusService: FSM 7 trạng thái, FOR UPDATE, hooks]
        PayServ[PaymentsService + VnpayService: VNPay Sandbox & Mock Idempotency]
        PromoServ[PromotionsService: PERCENT/FIXED]
        StockServ[StockService: OCC qua version + release]
    end

    subgraph "Tier 3: Data Access"
        PrismaServ[PrismaService]
        TxInteractive[prisma.$transaction]
        DB[(PostgreSQL 16)]
    end

    Client -->|HTTP REST + JSON| Route --> Pipes --> Guards --> Controllers
    Controllers --> AuthServ & ProdServ & OrderServ & PayServ & PromoServ
    OrderServ --> PriceServ & PromoServ & StockServ & StatusServ & TxInteractive
    PayServ --> StatusServ & TxInteractive
    StatusServ -->|FOR UPDATE + cập nhật status + hooks| TxInteractive
    StockServ -->|UPDATE WHERE version = v| TxInteractive
    TxInteractive --> PrismaServ --> DB
    Filters -.->|JSON lỗi 4xx/5xx| Client
```

Nguyên tắc: **Zero Client Trust** — `PricingService` tự đọc giá gốc từ DB, bỏ qua mọi giá client gửi; `OrdersService` lưu snapshot bất biến (`OrderItem`, `OrderItemTopping`) ở trạng thái `PENDING`. Auth: JWT HS256 hạn 1 giờ, 3 vai trò `CUSTOMER` · `BARISTA` · `ADMIN`.

### 3.7. Thanh toán (`PaymentsModule`: VNPay Sandbox & Mock Idempotent)

- **Luồng UI chính (VNPay Sandbox v2.1.0):** `POST /payments/vnpay/create-url` ký HMAC-SHA512 → redirect sang VNPay → `GET /payments/vnpay/ipn` và `GET /payments/vnpay/return` xác thực checksum, khóa `Order FOR UPDATE`, chống ghi đúp bằng `idempotencyKey` tất định (`vnpay_{orderId}_{txNo}_{responseCode}`), rồi chuyển trạng thái đơn qua `OrderStatusService.transition`.
- **Luồng Mock nội bộ (`POST /payments` cho automated test/Swagger):**
  - Bắt buộc header `Idempotency-Key` (UUID v4); `requestHash = sha256(userId|orderId|method|cardLast4)`.
  - Key trùng + hash khớp → trả kết quả cũ (**200**, `Idempotent-Replayed: true`); hash lệch → **422** (`IDEMPOTENCY_KEY_REUSED`).
  - Key mới → khóa dòng `Order FOR UPDATE`, gọi `MockPaymentGateway.charge()`, ghi bản ghi `Payment`, rồi gọi `OrderStatusService.transition(tx, orderId, PAID | PAYMENT_FAILED)` trong cùng transaction → **201**.

```mermaid
sequenceDiagram
    autonumber
    actor Client as Test Client / Swagger
    participant Ctrl as PaymentsController
    participant Serv as PaymentsService
    participant DB as PostgreSQL (Prisma tx)
    participant Gateway as MockPaymentGateway
    participant StatusServ as OrderStatusService

    Client->>Ctrl: POST /payments (Idempotency-Key, { orderId, method, cardNumber? })
    Ctrl->>Serv: create(userId, dto, idempotencyKey)
    Serv->>Serv: requestHash = sha256(userId|orderId|method|cardLast4)
    Serv->>DB: BEGIN ($transaction) + SELECT Order FOR UPDATE
    Serv->>DB: payment.findUnique({ idempotencyKey })

    alt Key đã tồn tại
        alt requestHash khớp
            Serv-->>Client: 200 OK + Idempotent-Replayed: true
        else requestHash lệch
            Serv-->>Client: 422 IDEMPOTENCY_KEY_REUSED
        end
    else Key mới
        Serv->>Gateway: charge({ method, cardNumber })
        Gateway-->>Serv: succeeded / failureReason
        Serv->>DB: payment.create({ idempotencyKey, orderId, amount, status, requestHash })
        Serv->>StatusServ: transition(tx, orderId, PAID | PAYMENT_FAILED)
        Serv->>DB: COMMIT
        Serv-->>Client: 201 Created
    end
```

Sơ đồ UML chính thức (PlantUML) của luồng checkout VNPay: [`docs/diagrams/sequence-checkout.puml`](../diagrams/sequence-checkout.puml).

### 3.8. Tồn kho đồng thời — Optimistic Concurrency Control (`StockModule`)

Không dùng `FOR UPDATE` trên `Product` để không chặn luồng xem menu. Việc trừ kho (`StockService.reserve`) chạy **trong transaction tạo đơn `POST /orders`**:

1. Đọc tự do: `tx.product.findUnique({ where: { id }, select: { stock: true, version: true } })`.
2. Ghi có điều kiện:
   ```sql
   UPDATE "Product"
   SET "stock" = "stock" - :qty, "version" = "version" + 1
   WHERE "id" = :productId AND "version" = :currentVersion AND "stock" >= :qty;
   ```
3. `count === 1` → thành công; `0` → nếu `stock < qty` trả `409 OUT_OF_STOCK` ngay, nếu do xung đột `version` thì retry tối đa **3 lần** trước khi ném `409 OUT_OF_STOCK` (kèm `productId`).

### 3.9. State machine đơn hàng (`OrderStatusService`)

`OrderStatusService` là **nơi duy nhất** được cập nhật `Order.status`: khóa dòng `SELECT ... FOR UPDATE` trong transaction, kiểm tra `assertTransition(from, to)`, sai → **409 `INVALID_TRANSITION`**.

```mermaid
stateDiagram-v2
    [*] --> PENDING: POST /orders
    PENDING --> PAID: Thanh toán thành công
    PENDING --> PAYMENT_FAILED: Gateway từ chối / khách hủy trên cổng
    PENDING --> CANCELLED: Khách / nhân viên hủy
    PAYMENT_FAILED --> PENDING: Thử lại thanh toán
    PAYMENT_FAILED --> PAID: Thử lại thành công
    PAYMENT_FAILED --> PAYMENT_FAILED: Thử lại thất bại
    PAYMENT_FAILED --> CANCELLED: Khách / nhân viên hủy
    PAID --> PREPARING: Barista nhận đơn
    PAID --> CANCELLED: Khách / quán hủy trước khi pha
    PREPARING --> READY: Pha xong
    READY --> COMPLETED: Khách nhận món
    COMPLETED --> [*]
    CANCELLED --> [*]
```

| Từ (`from`)      | Đến hợp lệ (`to`)                                | Tác nhân                   | Hook                                                                                    |
| ---------------- | ------------------------------------------------ | -------------------------- | --------------------------------------------------------------------------------------- |
| `PENDING`        | `PAID`, `PAYMENT_FAILED`, `CANCELLED`            | Khách / cổng thanh toán    | Vào `PAID`: cộng điểm (`LoyaltyService.award`)                                          |
| `PAYMENT_FAILED` | `PENDING`, `PAID`, `PAYMENT_FAILED`, `CANCELLED` | Khách / cổng thanh toán    | Vào `PAID`: cộng điểm; vào `CANCELLED`: hoàn kho + hoàn lượt mã                         |
| `PAID`           | `PREPARING`, `CANCELLED`                         | Barista / Khách (hủy)      | Vào `CANCELLED`: hoàn kho (`StockService.release`), thu hồi điểm (`revoke`), `REFUNDED` |
| `PREPARING`      | `READY`                                          | Barista                    | Không cho hủy từ giai đoạn này                                                          |
| `READY`          | `COMPLETED`                                      | Nhân viên quầy (`BARISTA`) | Đóng đơn                                                                                |
| `COMPLETED`      | _(kết thúc)_                                     | —                          | Mọi chuyển tiếp → 409                                                                   |
| `CANCELLED`      | _(kết thúc)_                                     | —                          | Mọi chuyển tiếp → 409                                                                   |

Toàn bộ 49 cặp (7 × 7) được kiểm thử trong `apps/api/src/orders/order-state-machine.spec.ts`. Enum liên quan (`OrderStatus`, `PaymentStatus` = `SUCCEEDED | FAILED | REFUNDED`, `DiscountType` = `PERCENT | FIXED`) và ERD: xem `apps/api/prisma/schema.prisma` và `docs/erd/erd_v2.md`. Quyết định kiến trúc tương ứng: **ADR-003**.

**Khuyến mãi (`PromotionsModule`):** `PERCENT` (có trần `maxDiscount`) hoặc `FIXED`; điều kiện `isActive`, `startsAt ≤ now ≤ endsAt`, `minOrder`, `usedCount < usageLimit`; tăng `usedCount` nguyên tử bằng `updateMany` có điều kiện.

---

## 4. Triển khai (tóm tắt — chi tiết ở T3.2)

### 4.1. Local / CI

```
docker compose up --build
├─ postgres  :5432   volume brewlite-postgres (bền vững)
├─ adminer   :8080   xem dữ liệu
├─ backend   :3001   build ./apps/api   depends_on postgres(healthy)
└─ frontend  :3000   build ./apps/web   depends_on backend(healthy)
```

Healthcheck: Postgres `pg_isready` → backend `GET /health` → frontend `GET /`.

### 4.2. Production

Chi tiết đầy đủ (biến môi trường, thứ tự deploy, health check, rollback, checklist nộp): **[`docs/deployment.md`](../deployment.md)**. Sơ đồ: [`deployment.puml`](../diagrams/deployment.puml) / [`deployment.svg`](../diagrams/deployment.svg).

| Thành phần | Nền tảng                    | Ghi chú                                                        |
| ---------- | --------------------------- | -------------------------------------------------------------- |
| Web (PWA)  | Vercel                      | HTTPS + CDN tự động; `NEXT_PUBLIC_API_URL` nhúng lúc **build** |
| API        | Render Web Service (Docker) | Image từ GHCR; `GET /health` 200; migrate trước khi start      |
| DB         | Neon PostgreSQL 16          | SSL bắt buộc; **không** public IP; chỉ API kết nối             |
| Secret     | Env của platform            | `JWT_SECRET`, `DATABASE_URL`, `CORS_ORIGIN`                    |
| Registry   | GHCR                        | Tag = commit SHA (+ semver) → nguồn sự thật để rollback        |

Luồng CD (`.github/workflows/cd.yml`): `tag v*.*.*` → verify → build 2 image → push GHCR → trigger deploy → smoke test `/health`.

> Phương án nền tảng là **đề xuất** để không chặn Task 3; nếu nhóm chốt platform khác, chỉ sửa nhãn node trong `.puml` + bảng trên, cấu trúc luồng không đổi.

---

## 5. Ưu điểm, nhược điểm, đánh đổi

### 5.1. Ưu điểm

- **Phân tách rõ FE/BE:** API có thể kiểm thử độc lập bằng Swagger/curl; FE thay UI không ảnh hưởng nghiệp vụ.
- **Nghiệp vụ tập trung ở server:** giá, giảm giá, điểm, trạng thái đơn — một chỗ sửa, nhiều client dùng.
- **Module hóa NestJS:** mỗi miền có module riêng, dễ test và mở rộng (thêm `stock`/`payments` không phá `orders`).
- **Ràng buộc DB là tuyến phòng thủ cuối:** unique `(userId, idempotencyKey)`, `updateMany` có điều kiện — đúng kể cả khi app có bug.
- **Chạy được một lệnh:** giảm rào cản cho người mới và cho giảng viên chấm.

### 5.2. Nhược điểm

- **Hai runtime cho một sản phẩm nhỏ:** tăng số chỗ có thể hỏng khi deploy (2 image, 2 biến môi trường, CORS).
- **JWT stateless không thu hồi được:** đăng xuất không vô hiệu hóa token đã phát (ADR-004).
- **Dữ liệu dùng chung nhưng không có shared types package:** FE/BE có thể lệch kiểu nếu không cập nhật `lib/types.ts` cùng lúc.
- **Phụ thuộc Prisma cho truy vấn phức tạp:** khóa dòng và OCC phải viết SQL thô.
- **Chưa có lớp cache:** mọi lần mở menu đều vào DB (đủ cho MVP, chưa tối ưu).

### 5.3. Các đánh đổi chính

| Đánh đổi                                    | Chọn                     | Vì                                                              |
| ------------------------------------------- | ------------------------ | --------------------------------------------------------------- |
| Monorepo vs đa repo                         | **Monorepo workspaces**  | Chung CI, sửa xuyên tầng cùng PR (ADR-001)                      |
| PostgreSQL vs SQLite                        | **PostgreSQL**           | Cần enum, transaction, `FOR UPDATE`, unique composite (ADR-002) |
| JWT vs session                              | **JWT stateless**        | SPA gọi API cross-origin, scale ngang đơn giản (ADR-004)        |
| Lock bi quan vs lạc quan cho tồn kho        | **Optimistic (version)** | Đọc menu không bị chặn; retry ngắn (ADR-003)                    |
| Idempotency ở app hay DB                    | **Cả hai, DB là chốt**   | Unique + `updateMany` có điều kiện (ADR-003, ADR-005)           |
| Trả giá trị hay trả 409 khi đua idempotency | **Replay 200**           | Client tiếp tục thanh toán liền mạch (ADR-005)                  |

---

## 6. Truy vết

| Thành phần trong tài liệu           | Mã nguồn                                                                                       |
| ----------------------------------- | ---------------------------------------------------------------------------------------------- |
| Bootstrap, CORS, Helmet, Validation | `apps/api/src/main.ts`                                                                         |
| Module graph                        | `apps/api/src/app.module.ts`                                                                   |
| Auth & phân quyền                   | `apps/api/src/auth/**`                                                                         |
| Đơn hàng & state machine            | `apps/api/src/orders/**`                                                                       |
| Khuyến mãi                          | `apps/api/src/promotions/**`                                                                   |
| Điểm thưởng                         | `apps/api/src/loyalty/**`, `apps/api/src/orders/loyalty-hooks.service.ts`                      |
| Tồn kho                             | `apps/api/src/stock/**`                                                                        |
| Schema & migration                  | `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/**`                               |
| FE routing & guard                  | `apps/web/src/middleware.ts`, `apps/web/src/app/**`                                            |
| FE state                            | `apps/web/src/store/**`                                                                        |
| FE API client                       | `apps/web/src/lib/api.ts`                                                                      |
| Hạ tầng                             | `docker-compose.yml`, `apps/api/Dockerfile`, `apps/web/Dockerfile`, `.github/workflows/ci.yml` |

---

## 7. Việc tiếp theo (ngoài phạm vi T3.1)

1. **T3.2:** `docs/diagrams/deployment.puml` + `.svg`, `docs/deployment.md` — chốt nền tảng trước 07/11.
2. **T5.3:** `cd.yml` (GHCR + deploy + smoke test + rollback).
3. **T5.4-b:** URL production + `README.md` + health 200.
4. Cập nhật `docs/traceability-matrix.md` (T-Trace của Task 1) trỏ tới tài liệu này.
