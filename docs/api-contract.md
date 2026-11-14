# BrewLite API Contract v3.1 (Đồng bộ mã nguồn thực tế)

Tài liệu hợp đồng giao tiếp API giữa Backend (NestJS — `apps/api/`) và Frontend (Next.js — `apps/web/`), đồng bộ với toàn bộ Controller, DTO và Swagger (`/api-docs`).

---

## I. Quy ước chung

### 1. Thông số kết nối & phân quyền

- **Base URL**: `http://localhost:3001` hoặc biến môi trường `NEXT_PUBLIC_API_URL`
- **Swagger UI**: `http://localhost:3001/api-docs` (OpenAPI JSON: `/api-docs-json`)
- **Định dạng dữ liệu**: `application/json`
- **Xác thực**: Header `Authorization: Bearer <accessToken>` (JWT HS256, hạn 3600 giây)
- **Phân quyền (RBAC)**: Theo trường `role` trong JWT (`CUSTOMER`, `BARISTA`, `ADMIN`)

### 2. Header Idempotency

- **Header gửi lên**: `Idempotency-Key: <uuid>`
  - **Bắt buộc** đối với `POST /payments` (mock fallback).
  - **Tùy chọn** đối với `POST /orders` (FE luôn tự sinh UUID v4).
- **Header phản hồi khi phát lại**: `Idempotent-Replayed: true` kèm HTTP `200 OK`.

### 3. Cấu trúc phản hồi lỗi chuẩn (`HttpExceptionFilter`)

Mọi phản hồi lỗi (4xx, 5xx ở môi trường dev) tuân theo định dạng JSON thống nhất và luôn đính kèm header `X-Request-Id`:

```json
{
  "statusCode": 400,
  "code": "IDEMPOTENCY_KEY_REQUIRED",
  "message": "Idempotency-Key là bắt buộc",
  "error": "Bad Request",
  "path": "/payments",
  "timestamp": "2026-11-02T10:00:00.000Z",
  "requestId": "uuid-v4-string"
}
```

Ở môi trường `NODE_ENV=production`, lỗi `>= 500` được làm sạch (không lộ stack trace):

```json
{
  "statusCode": 500,
  "message": "Internal server error",
  "requestId": "uuid-v4-string",
  "timestamp": "2026-11-02T10:00:00.000Z"
}
```

### 4. Bảng mã lỗi nghiệp vụ

| HTTP Code | `code` nghiệp vụ           | Khi nào xảy ra                                                    | Chi tiết bổ sung trong body                  |
| :-------- | :------------------------- | :---------------------------------------------------------------- | :------------------------------------------- |
| **400**   | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu header `Idempotency-Key` ở `POST /payments`                 | —                                            |
| **400**   | `PROMO_NOT_FOUND`          | Mã khuyến mãi không tồn tại                                       | —                                            |
| **400**   | `PROMO_INACTIVE`           | Mã khuyến mãi đang tạm ngưng (`isActive = false`)                 | —                                            |
| **400**   | `PROMO_EXPIRED`            | Mã khuyến mãi hết hạn hoặc chưa tới thời gian hiệu lực            | —                                            |
| **400**   | `PROMO_MIN_ORDER`          | Đơn hàng chưa đạt giá trị tối thiểu (`subtotal < minOrder`)       | —                                            |
| **400**   | `PROMO_EXHAUSTED`          | Mã khuyến mãi đã hết lượt sử dụng                                 | —                                            |
| **403**   | `FORBIDDEN_ROLE`           | Vai trò không đủ quyền (ví dụ `CUSTOMER` gọi API quầy pha chế)    | —                                            |
| **404**   | —                          | Đơn hàng không tồn tại **hoặc không thuộc quyền sở hữu của user** | —                                            |
| **409**   | `INVALID_TRANSITION`       | Vi phạm ma trận State Machine đơn hàng                            | —                                            |
| **409**   | `ORDER_NOT_PAYABLE`        | Thanh toán đơn không ở trạng thái `PENDING` hoặc `PAYMENT_FAILED` | —                                            |
| **409**   | `OUT_OF_STOCK`             | Món hết hàng hoặc xung đột OCC vượt quá 3 lần thử                 | `{ "code": "OUT_OF_STOCK", "productId": 5 }` |
| **422**   | `IDEMPOTENCY_KEY_REUSED`   | Dùng lại `Idempotency-Key` ở `POST /payments` với payload khác    | —                                            |
| **503**   | —                          | DB mất kết nối (`GET /health`) hoặc chưa cấu hình VNPay           | —                                            |

---

## II. Danh sách Endpoints chi tiết

### 0. Hệ thống & Sức khỏe (Health)

#### GET /health

- **Quyền**: Public
- **Mục đích**: Kiểm tra sức khỏe API, kết nối PostgreSQL (`SELECT 1`) và phiên bản build.
- **Thành công (200 OK)**:
  ```json
  {
    "status": "ok",
    "timestamp": "2026-11-10T10:00:00.000Z",
    "uptime": 123.45,
    "service": "brewlite-backend",
    "database": "connected",
    "version": "1.0.0"
  }
  ```
- **Lỗi DB (503 Service Unavailable)**: `status: "error"`, `database: "disconnected"`.

---

### 1. Phân hệ Xác thực (Authentication)

#### POST /auth/register

- **Quyền**: Public
- **Body**: `{ "email": "customer@brewlite.vn", "password": "Password123" }` (password ≥ 8 ký tự)
- **Thành công (201 Created)**:
  ```json
  {
    "user": { "id": 3, "email": "customer@brewlite.vn", "role": "CUSTOMER" },
    "accessToken": "eyJhbGciOiJIUzI1NiIsIn..."
  }
  ```
- **Lỗi**: `400 Bad Request`, `409 Conflict` (`"Email already registered"`). Không bao giờ trả `passwordHash`.

#### POST /auth/login

- **Quyền**: Public · **Rate limit**: tối đa 5 req / 60 giây / IP (`429 Too Many Requests` + header `Retry-After`)
- **Body**: `{ "email": "customer@brewlite.vn", "password": "Password123" }`
- **Thành công (200 OK)**:
  ```json
  {
    "accessToken": "eyJhbGciOiJIUzI1NiIsIn...",
    "expiresIn": 3600,
    "user": { "id": 3, "email": "customer@brewlite.vn", "role": "CUSTOMER" }
  }
  ```
- **Lỗi**: `401 Unauthorized`, `429 Too Many Requests`.

#### GET /auth/me

- **Quyền**: Bearer JWT
- **Thành công (200 OK)**:
  ```json
  {
    "id": 3,
    "email": "customer@brewlite.vn",
    "role": "CUSTOMER",
    "loyaltyPoints": 16,
    "createdAt": "2026-11-02T08:00:00.000Z"
  }
  ```

---

### 2. Phân hệ Sản phẩm, Danh mục & Topping (Products)

#### GET /categories

- **Quyền**: Public
- **Thành công (200 OK)**: Mảng danh mục `isActive = true` (seed mặc định: `Cà phê`, `Trà`):
  ```json
  [
    { "id": 1, "name": "Cà phê" },
    { "id": 2, "name": "Trà" }
  ]
  ```

#### GET /products?category={id}&q={keyword}

- **Quyền**: Public
- **Query**: `category` (Number, tùy chọn), `q` (String, tùy chọn — tìm không dấu, không phân biệt hoa thường qua `matchesSearch`)
- **Thành công (200 OK)**:
  ```json
  [
    {
      "id": 3,
      "name": "Cappuccino",
      "price": 45000,
      "imageUrl": "/cappuccino.svg",
      "category": { "id": 1, "name": "Cà phê" },
      "isAvailable": true,
      "inStock": true
    }
  ]
  ```

#### GET /products/:id

- **Quyền**: Public
- **Thành công (200 OK)**: Chi tiết sản phẩm kèm danh sách size theo thứ tự `S → M → L` (không trả kèm toppings — FE tải riêng từ `GET /toppings`):
  ```json
  {
    "id": 3,
    "name": "Cappuccino",
    "description": null,
    "price": 45000,
    "imageUrl": "/cappuccino.svg",
    "category": { "id": 1, "name": "Cà phê" },
    "isAvailable": true,
    "inStock": true,
    "sizes": [
      { "code": "S", "extra": 0 },
      { "code": "M", "extra": 5000 },
      { "code": "L", "extra": 10000 }
    ]
  }
  ```
- **Lỗi**: `404 Not Found` nếu không tồn tại hoặc không active.

#### GET /toppings

- **Quyền**: Public
- **Thành công (200 OK)**: Mảng topping `isActive = true`: `[{ "id": 1, "name": "Trân châu đen", "price": 5000 }, ...]`.

---

### 3. Phân hệ Khuyến mãi & Điểm thưởng (Promotions & Loyalty)

#### POST /promotions/validate

- **Quyền**: Bearer JWT
- **Body**: `{ "code": "brew10", "subtotal": 184000 }`
- **Thành công (200 OK)**: `{ "code": "BREW10", "discount": 18400 }`
- **Lỗi**: `400 Bad Request` kèm `code` ∈ `{ PROMO_NOT_FOUND, PROMO_INACTIVE, PROMO_EXPIRED, PROMO_MIN_ORDER, PROMO_EXHAUSTED }`, `401 Unauthorized`.
- **Quy tắc tính giảm giá**: `PERCENT = floor(subtotal × value / 100)` (trần `maxDiscount`); `FIXED = min(value, subtotal)`.

#### Quy tắc điểm thưởng (Loyalty)

- `pointsEarned = floor(total / 10.000)` tính trên `total` sau giảm giá.
- Cộng điểm **một lần** khi đơn vào `PAID` (hook `LoyaltyHooksService.onPaid` → `LoyaltyService.award`, điều kiện `WHERE pointsEarned = 0`).
- Hủy đơn `PAID → CANCELLED` thu hồi điểm (hook `onCancelled` → `LoyaltyService.revoke`, điều kiện `WHERE pointsEarned > 0`).

---

### 4. Phân hệ Đơn hàng (Orders)

#### POST /orders

- **Quyền**: Bearer JWT
- **Headers**: `Authorization: Bearer <token>`, `Idempotency-Key: <uuid>` (tùy chọn)
- **Body**:
  ```json
  {
    "items": [{ "productId": 3, "size": "L", "qty": 2, "toppingIds": [1, 5] }],
    "promoCode": "BREW10"
  }
  ```
  _(Server bỏ qua mọi giá client gửi kèm; `qty` từ `1` đến `20`)_
- **Thành công (201 Created)**:
  ```json
  {
    "orderId": 1001,
    "code": "#1001",
    "status": "PENDING",
    "subtotal": 184000,
    "discount": 18400,
    "promoCode": "BREW10",
    "total": 165600,
    "items": [{ "productId": 3, "size": "L", "qty": 2, "unitPrice": 70000, "lineTotal": 140000 }],
    "createdAt": "2026-11-02T10:30:00.000Z"
  }
  ```
- **Phát lại Idempotent (200 OK + Header `Idempotent-Replayed: true`)**: Trả lại đúng đơn đã tạo với cặp `(userId, idempotencyKey)` (không kiểm tra `requestHash` — xem ADR-005).
- **Lỗi**: `400 Bad Request` (DTO sai, sản phẩm không tồn tại/ngừng bán, hoặc lỗi `PROMO_*`), `401 Unauthorized`, `409 Conflict` (`OUT_OF_STOCK` kèm `productId`).

#### GET /orders/me?page=1&limit=10

- **Quyền**: Bearer JWT · **Query**: `page` (≥ 1, mặc định 1), `limit` (1..50, mặc định 10)
- **Thành công (200 OK)**:
  ```json
  {
    "items": [
      {
        "orderId": 1001,
        "code": "#1001",
        "status": "PAID",
        "total": 165600,
        "itemCount": 2,
        "createdAt": "2026-11-02T10:30:00.000Z"
      }
    ],
    "page": 1,
    "limit": 10,
    "totalItems": 1,
    "totalPages": 1
  }
  ```

#### GET /orders/queue

- **Quyền**: Bearer JWT với vai trò `BARISTA` hoặc `ADMIN`
- **Mục đích**: Trả danh sách đơn hàng ở trạng thái `PAID`, `PREPARING`, `READY` theo thứ tự FIFO (`createdAt ASC`) cho Kanban quầy pha chế `/barista`.
- **Thành công (200 OK)**: Mảng `OrderDetailDto[]`.
- **Lỗi**: `401 Unauthorized`, `403 Forbidden` (`FORBIDDEN_ROLE`).

#### GET /orders/:id

- **Quyền**: Bearer JWT (chỉ xem đơn của chính mình; đơn của user khác trả `404` để không lộ tồn tại)
- **Thành công (200 OK)**:
  ```json
  {
    "orderId": 1001,
    "code": "#1001",
    "status": "PAID",
    "subtotal": 184000,
    "discount": 18400,
    "promoCode": "BREW10",
    "total": 165600,
    "pointsEarned": 16,
    "createdAt": "2026-11-02T10:30:00.000Z",
    "items": [
      {
        "productId": 3,
        "productName": "Cappuccino",
        "size": "L",
        "qty": 2,
        "unitPrice": 70000,
        "lineTotal": 140000,
        "toppings": [
          { "id": 1, "name": "Trân châu đen", "price": 5000 },
          { "id": 5, "name": "Kem Cheese", "price": 10000 }
        ]
      }
    ],
    "payment": {
      "method": "CARD",
      "cardLast4": "4242",
      "paidAt": "2026-11-02T10:31:00.000Z"
    }
  }
  ```

#### PATCH /orders/:id/status

- **Quyền**: Bearer JWT với vai trò `BARISTA` hoặc `ADMIN`
- **Body**: `{ "status": "PREPARING" }` _(chấp nhận: `PREPARING`, `READY`, `COMPLETED`)_
- **Thành công (200 OK)**:
  ```json
  {
    "orderId": 1001,
    "code": "#1001",
    "status": "PREPARING"
  }
  ```
- **Lỗi**: `400`, `401`, `403` (`FORBIDDEN_ROLE`), `404`, `409` (`INVALID_TRANSITION`).

#### POST /orders/:id/cancel

- **Quyền**: Bearer JWT (chủ đơn hàng, hoặc `BARISTA` / `ADMIN`)
- **Mục đích**: Hủy đơn khi đơn đang ở `PENDING`, `PAYMENT_FAILED`, hoặc `PAID`. Tự động hoàn kho (`StockService.release`), thu hồi điểm (`LoyaltyService.revoke`), hoàn lượt mã (`PromotionsService.releaseUsage`), và chuyển `Payment` `SUCCEEDED → REFUNDED`.
- **Body**: `{ "reason": "Đổi ý" }` _(tùy chọn)_
- **Thành công (200/201)**: `{ "orderId": 1001, "code": "#1001", "status": "CANCELLED" }`
- **Lỗi**: `401`, `403` (không phải chủ đơn / không phải nhân viên), `404`, `409` (`INVALID_TRANSITION` khi đơn đã sang `PREPARING`/`READY`/`COMPLETED`/`CANCELLED`).

---

### 5. Phân hệ Thanh toán (Payments)

#### 5.1 Luồng chính trên giao diện — VNPay Sandbox v2.1.0

##### POST /payments/vnpay/create-url

- **Quyền**: Bearer JWT (chỉ chủ đơn)
- **Body**: `{ "orderId": 1001, "method": "CARD" }` _(`method`: `"CARD"` | `"WALLET"`)_
- **Thành công (200 OK)**: `{ "paymentUrl": "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?..." }`
  - Ký số HMAC-SHA512 bằng `VNP_HASH_SECRET`, hạn 15 phút (GMT+7), `vnp_TxnRef = {orderId}X{method}X{timestamp}`.
- **Lỗi**: `401`, `403`, `404`, `409` (đơn không ở `PENDING`/`PAYMENT_FAILED`), `503` (chưa cấu hình `VNP_TMN_CODE`/`VNP_HASH_SECRET`).

##### GET /payments/vnpay/ipn

- **Quyền**: Public (Server-to-Server webhook từ VNPay)
- **Query**: Bộ tham số `vnp_*` từ VNPay kèm `vnp_SecureHash`.
- **Xử lý**: Kiểm tra chữ ký HMAC-SHA512, kiểm tra tồn tại đơn, kiểm tra khớp `order.total`, khóa dòng `FOR UPDATE`, chống ghi đúp bằng khóa tất định `vnpay_{orderId}_{txNo}_{responseCode}`, gọi `OrderStatusService.transition()` sang `PAID` (nếu `vnp_ResponseCode = '00'` và `vnp_TransactionStatus = '00'`) hoặc `PAYMENT_FAILED`, tạo bản ghi `Payment`.
- **Phản hồi chuẩn VNPay (200 OK)**:
  - `{ "RspCode": "00", "Message": "success" }` (Ghi nhận thành công)
  - `97` (Fail checksum) · `01` (Order not found) · `04` (Invalid amount) · `02` (Order already confirmed) · `99` (Unknown error)

##### GET /payments/vnpay/return

- **Quyền**: Public (Frontend trang `/orders/vnpay-return` gọi ngay khi khách được redirect từ VNPay về)
- **Xử lý**: Gọi nội bộ `handleVnpayIpn(query)` để đồng bộ trạng thái ngay cả trên localhost, sau đó trả kết quả xác thực cho FE.
- **Thành công (200 OK)**:
  ```json
  {
    "isValid": true,
    "isSuccess": true,
    "orderId": 1001,
    "method": "CARD",
    "responseCode": "00",
    "rspCode": "00"
  }
  ```

#### 5.2 Luồng nội bộ / Automated Test — Mock Payment & Simulate

##### POST /payments

- **Quyền**: Bearer JWT · **Headers bắt buộc**: `Idempotency-Key: <uuid>`
- **Mục đích**: Thanh toán mock xác định (`MockPaymentGateway`) phục vụ automated test (Jest/Playwright) và kiểm thử Swagger.
- **Body**: `{ "orderId": 1001, "method": "CARD", "cardNumber": "4242424242424242" }`
  - `CARD`: `4000000000000002` → `FAILED`; các thẻ 16 số hợp lệ khác → `SUCCEEDED`.
  - `WALLET`: không gửi `cardNumber`; fail khi `MOCK_WALLET_FAIL=true`.
- **Thành công (201 Created)**:
  ```json
  {
    "orderId": 1001,
    "status": "PAID",
    "amount": 165600,
    "method": "CARD",
    "cardLast4": "4242",
    "failureReason": null
  }
  ```
- **Phát lại Idempotent (200 OK + Header `Idempotent-Replayed: true`)**: Trả lại kết quả cũ khi cùng `Idempotency-Key` + cùng `requestHash`.
- **Lỗi**: `400` (`IDEMPOTENCY_KEY_REQUIRED` hoặc thiếu/sai số thẻ), `401`, `404`, `409` (`ORDER_NOT_PAYABLE`), `422` (`IDEMPOTENCY_KEY_REUSED`).

##### POST /payments/simulate

- **Quyền**: Public ở môi trường dev/test (**chặn tuyệt đối bằng `403 Forbidden` khi `NODE_ENV=production`**)
- **Body**: `{ "orderId": 1001, "status": "PAID" }` _(hoặc `"PAYMENT_FAILED"`)_
- **Thành công (200 OK)**: `{ "orderId": 1001, "status": "PAID", "message": "..." }`
