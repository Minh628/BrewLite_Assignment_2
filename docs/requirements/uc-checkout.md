# UC-06 — Đặt và thanh toán đơn hàng (T1.3)

> **Owner:** Thanh Tùng (M1) · **Phiên bản:** 1.1 (đồng bộ VNPay Sandbox v2.1.0 + Mock Payment fallback)
> **Use-case trọng tâm** theo yêu cầu `Assignment2-BrewLite.pdf` mục 3.3.
> **Diagram:** `docs/diagrams/uc-checkout.puml` / `.svg` · `docs/diagrams/sequence-checkout.puml` / `.svg`.
> **Mapping yêu cầu:** FR-13..FR-20 + NFR-02, NFR-07, NFR-09, NFR-12.

---

## 1. Thông tin use case

| Thuộc tính             | Giá trị                                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Mã UC**              | UC-06                                                                                                                                                        |
| **Tên**                | Đặt và thanh toán đơn hàng                                                                                                                                   |
| **Phạm vi**            | BrewLite — luồng giao dịch chính từ `/checkout` đến `PAID` / `PAYMENT_FAILED`                                                                                |
| **Mức độ**             | User goal (mục tiêu người dùng)                                                                                                                              |
| **Ưu tiên**            | Must (MVP)                                                                                                                                                   |
| **Người liên quan FR** | FR-13 Đặt đơn · FR-14 Server tính giá · FR-15 Transaction stock · FR-16 Idempotency · FR-17 Promo · FR-18 `/payments` key · FR-19 VNPay/Mock · FR-20 Loyalty |

---

## 2. Actor

| Loại        | Actor                               | Vai trò                                                                                                                                                   |
| ----------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Primary** | **Khách hàng (Customer)**           | Người bấm **"Tiến hành thanh toán qua VNPay"** ở `/checkout`, có phiên JWT hợp lệ.                                                                        |
| Secondary   | NestJS Backend (`apps/api/`)        | Tính giá từ DB, giữ kho OCC, idempotency, state machine, ký/xác thực VNPay HMAC-SHA512.                                                                   |
| Secondary   | PostgreSQL 16                       | Lưu `Order`, `OrderItem`, `OrderItemTopping`, `Payment`, `Promotion`, `User.loyaltyPoints` nguyên tử trong transaction.                                   |
| Secondary   | **VNPay Sandbox v2.1.0** (external) | Cổng thanh toán chính trên UI (`VnpayService`: tạo URL + IPN/Return callback). _(Automated test/Swagger dùng `MockPaymentGateway` qua `POST /payments`.)_ |

---

## 3. Trigger

Khách bấm nút **"Tiến hành thanh toán qua VNPay"** trên trang `/checkout` (`apps/web/src/app/checkout/page.tsx`) sau khi:

- Đã thêm ≥ 1 món vào giỏ hàng (`useCart`).
- (Tùy chọn) Nhập mã giảm giá và bấm **"Áp dụng"** (gọi `POST /promotions/validate`).
- Chọn phương thức thanh toán: `CARD` (Thẻ ngân hàng) hoặc `WALLET` (Ví điện tử / VNPAY-QR).

Trigger này trên UI thực hiện chuỗi 2 API tạo đơn + khởi tạo cổng thanh toán:

1. `POST /orders` (Header `Authorization: Bearer <JWT>`, `Idempotency-Key: <orderKey>`, Body `{ items, promoCode? }`)
2. `POST /payments/vnpay/create-url` (Header `Authorization: Bearer <JWT>`, Body `{ orderId, method }`) → chuyển hướng trình duyệt sang VNPay Sandbox.

_(Với luồng test tự động / Swagger nội bộ, bước 2 gọi `POST /payments` kèm header `Idempotency-Key` bắt buộc qua `MockPaymentGateway`.)_

---

## 4. Tiền điều kiện (Preconditions)

| ID    | Tiền điều kiện                                                                                                                    |
| ----- | --------------------------------------------------------------------------------------------------------------------------------- |
| PRE-1 | Khách đã đăng nhập thành công, `accessToken` hợp lệ (còn hạn 3600 s); cookie `brewlite-auth` tồn tại để qua `middleware.ts`.      |
| PRE-2 | `cart.lines.length ≥ 1` trong `useCart` (Zustand persist) hoặc có `session.order` đang chờ thanh toán lại.                        |
| PRE-3 | Mọi `productId` trong giỏ tồn tại, `isActive = true` và đủ `stock >= qty` ở DB.                                                   |
| PRE-4 | (Nếu có `promoCode`) mã hợp lệ theo quy tắc `PromotionsService` (server kiểm tra lại một lần nữa khi tạo đơn).                    |
| PRE-5 | Backend healthy (`GET /health` trả `200`, `database: "connected"`); biến `VNP_TMN_CODE`, `VNP_HASH_SECRET` đã cấu hình cho VNPay. |

---

## 5. Hậu điều kiện (Postconditions)

### 5.1 Khi UC thành công (nhánh chính kết thúc)

| ID     | Hậu điều kiện (success)                                                                                                                                     |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST-1 | 1 bản ghi `Order` trong DB ở trạng thái `PAID`, đúng `subtotal`, `discount`, `promoCode`, `total`, `pointsEarned = floor(total / 10 000)`.                  |
| POST-2 | Các bản ghi `OrderItem` + `OrderItemTopping` tương ứng lưu đúng snapshot `unitPrice`, `lineTotal`, `price` từ `PricingService`.                             |
| POST-3 | `Product.stock` giảm đúng `qty`, `Product.version` tăng theo Optimistic Concurrency Control (OCC).                                                          |
| POST-4 | Nếu có promo: `Promotion.usedCount` tăng 1 trong **cùng transaction tạo đơn**.                                                                              |
| POST-5 | `User.loyaltyPoints` tăng đúng `pointsEarned` (chạy trong cùng transaction của `OrderStatusService.transition(PAID)`).                                      |
| POST-6 | 1 bản ghi `Payment` với `status = SUCCEEDED`, `method` khớp (`CARD`/`WALLET`), `idempotencyKey` tất định (`vnpay_{orderId}_{txNo}_{code}`) làm khóa chính.  |
| POST-7 | Trang `/orders/vnpay-return` xóa giỏ (`useCart.clear()`), dọn `sessionStorage` (`brewlite-checkout:${user.id}`), hiện kết quả và nút đi tới `/orders/{id}`. |
| POST-8 | Trang `/orders/{orderId}` fetch `GET /orders/:id` và bật polling 5 s khi trạng thái là `PAID` hoặc `PREPARING`.                                             |

### 5.2 Khi UC thất bại (nhánh thay thế)

| ID      | Hậu điều kiện (fail)                                                                                                                                                      |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POSTF-1 | Nếu lỗi ở `POST /orders` (stock/promo/validate): transaction rollback hoàn toàn, không tạo `Order`, không trừ kho, không trừ lượt promo.                                  |
| POSTF-2 | Nếu giao dịch VNPay bị hủy/thất bại (`vnp_ResponseCode != '00'`): `Order.status = PAYMENT_FAILED`, `Payment.status = FAILED`, giỏ hàng **không bị xóa** để khách thử lại. |
| POSTF-3 | Mọi lỗi API trả JSON chuẩn từ `HttpExceptionFilter` kèm `requestId` và header `X-Request-Id`.                                                                             |

---

## 6. Luồng chính (Main Success Scenario — VNPay Sandbox)

| #   | Actor           | Hành động                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Customer        | Ở `/checkout`, xem tóm tắt giỏ hàng, (tùy chọn) nhập mã khuyến mãi bấm **"Áp dụng"** (`POST /promotions/validate`), chọn `CARD` hoặc `WALLET`, bấm **"Tiến hành thanh toán qua VNPay"**.                                                                                                                                                                                                                                                                                     |
| 2   | FE              | Khởi tạo hoặc đọc `CheckoutSession` trong `sessionStorage` (`brewlite-checkout:${user.id}`) chứa `orderKey` (UUID v4) chống tạo trùng đơn. Khóa nút submit (`isSubmitting = true`).                                                                                                                                                                                                                                                                                          |
| 3   | FE              | Nếu phiên chưa có `order`, gọi `POST /orders` với header `Authorization: Bearer {token}`, `Idempotency-Key: {orderKey}`, body `{ items, promoCode? }`.                                                                                                                                                                                                                                                                                                                       |
| 4   | Backend         | **Fast-path idempotency**: nếu tồn tại đơn với cặp `(userId, orderKey)` → trả lại đơn cũ, HTTP `200` + header `Idempotent-Replayed: true`. Chuyển sang bước 9.                                                                                                                                                                                                                                                                                                               |
| 5   | Backend         | **Pricing**: `PricingService.calculateOrderPricing()` tính lại `unitPrice`, `lineTotal`, `subtotal` từ DB (bỏ qua mọi giá client gửi — FR-14).                                                                                                                                                                                                                                                                                                                               |
| 6   | Backend         | **Validate promo** (nếu có `promoCode`): `PromotionsService.findPromotion()` + `evaluate()` tính `discount`; `total = max(0, subtotal - discount)`.                                                                                                                                                                                                                                                                                                                          |
| 7   | Backend         | Mở **`$transaction`**: (a) `tx.order.create(PENDING)`; (b) tạo `OrderItem` + `OrderItemTopping`; (c) `StockService.reserve(tx, items)` dùng OCC `WHERE version = v AND stock >= qty` (retry tối đa 3 lần); (d) `PromotionsService.consumeUsage(tx, promotion)` (nếu có mã).                                                                                                                                                                                                  |
| 8   | Backend         | Commit transaction. Phát event `order.payment.pending`. Trả `201 Created` `{ orderId, code, status: "PENDING", subtotal, discount, promoCode, total, items, createdAt }`.                                                                                                                                                                                                                                                                                                    |
| 9   | FE              | Lưu `order` vào `sessionStorage`, sau đó gọi `POST /payments/vnpay/create-url` với `{ orderId, method }`.                                                                                                                                                                                                                                                                                                                                                                    |
| 10  | Backend         | `PaymentsController.createVnpayUrl` kiểm tra chủ đơn và trạng thái (`PENDING`/`PAYMENT_FAILED`); `VnpayService.createPaymentUrl` tạo URL VNPay v2.1.0 (hạn 15 phút GMT+7, `vnp_TxnRef`, ký HMAC-SHA512), trả `200 { paymentUrl }`.                                                                                                                                                                                                                                           |
| 11  | FE / Customer   | FE chuyển hướng `window.location.href = paymentUrl` sang VNPay Sandbox. Khách quét VNPAY-QR hoặc nhập thẻ test NCB + OTP `123456` xác nhận thanh toán.                                                                                                                                                                                                                                                                                                                       |
| 12  | VNPay / Backend | VNPay gọi ngầm `GET /payments/vnpay/ipn` và redirect trình duyệt về `/orders/vnpay-return?...` (FE gọi `GET /payments/vnpay/return`, bên trong cũng kích hoạt `handleVnpayIpn` để đồng bộ ở localhost). Backend xác thực chữ ký HMAC-SHA512, kiểm tra `order.total`, khóa dòng `FOR UPDATE`, kiểm tra `idempotencyKey` tất định, gọi `OrderStatusService.transition(tx, orderId, PAID)` (kích hoạt `LoyaltyService.award()`), tạo `Payment (SUCCEEDED)`, commit transaction. |
| 13  | FE              | Tại `/orders/vnpay-return`: nhận `{ isValid: true, isSuccess: true, orderId }`, gọi `useCart.clear()`, dọn `sessionStorage`, hiện kết quả thành công. Khách bấm **"Xem chi tiết & Theo dõi đơn"** → vào `/orders/{orderId}` polling 5 s.                                                                                                                                                                                                                                     |

---

## 7. Luồng thay thế (Alternative flows)

### 7.1 A1 — Thanh toán VNPay thất bại / khách hủy, sau đó thử lại

| #     | Actor    | Hành động                                                                                                                                                                                        |
| ----- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 12a.1 | Backend  | Callback VNPay có `vnp_ResponseCode != '00'` (ví dụ `24`: khách hủy). `OrderStatusService.transition(tx, orderId, PAYMENT_FAILED)`, lưu `Payment (FAILED)` kèm `failureReason`.                  |
| 12a.2 | FE       | `/orders/vnpay-return` hiển thị lý do lỗi, **giữ nguyên giỏ hàng** và `sessionStorage`, hiện 2 nút: **"Thử thanh toán lại"** (`/checkout`) và **"Xem đơn hàng #..."** (`/orders/{orderId}`).     |
| 12a.3 | Customer | Quay lại `/checkout` (hoặc bấm **"Thử thanh toán lại qua VNPay"** ở `/orders/{orderId}`) để tạo URL VNPay mới cho đơn `PAYMENT_FAILED`, hoặc bấm **"Hủy đơn hàng"** (`POST /orders/:id/cancel`). |

### 7.2 A2 — Retry `POST /orders` (idempotency replay)

| #    | Actor   | Hành động                                                                                                                                                |
| ---- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3a.1 | FE      | Request `POST /orders` bị timeout/mất mạng. Khách bấm lại → FE gửi lại với **cùng `orderKey`** lấy từ `sessionStorage`.                                  |
| 3a.2 | Backend | Fast-path (bước 4) phát hiện đơn tồn tại → trả `200 OK` + header `Idempotent-Replayed: true`. Không tạo đơn trùng, không trừ kho/promo 2 lần.            |
| 3a.3 | Backend | Nếu 2 request song song (race condition) → ràng buộc `@@unique([userId, idempotencyKey])` ném `P2002`, service bắt lỗi và tra trả lại đơn thứ 1 (`200`). |

### 7.3 A3 — Đặt đơn không kèm mã giảm giá

Bỏ qua bước 6 và 7d (`discount = 0`, `promoCode = null`). Các bước còn lại giữ nguyên.

### 7.4 A4 — Luồng thanh toán Mock nội bộ (`POST /payments`) cho Automated Test / Swagger

- Client gửi `POST /payments` kèm header bắt buộc `Idempotency-Key: <uuid>` và body `{ orderId, method, cardNumber? }`.
- `PaymentsService.create` băm `requestHash = sha256(userId|orderId|method|cardLast4)`, khóa `Order FOR UPDATE`, kiểm tra replay (`200` nếu hash khớp, `422` nếu hash lệch), gọi `MockPaymentGateway.charge()`, ghi `Payment` và gọi `OrderStatusService.transition(PAID | PAYMENT_FAILED)`.

---

## 8. Luồng ngoại lệ (Exception flows)

| Mã  | Điều kiện xảy ra                                                                | Hệ thống xử lý                                                                                                                                  |
| --- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | Thiếu/sai/hết hạn JWT token.                                                    | `JwtAuthGuard` → `401 Unauthorized`. `lib/api.ts` xóa phiên auth và chuyển hướng `/login?returnUrl=/checkout`.                                  |
| E2  | `qty < 1` hoặc `qty > 20` hoặc DTO sai định dạng ở `POST /orders`.              | `ValidationPipe` → `400 Bad Request` kèm danh sách lỗi chi tiết (`qty tối thiểu là 1`, `qty tối đa là 20`).                                     |
| E3  | `productId` không tồn tại hoặc `isActive = false`.                              | `OrdersService.priceItems` bắt `NotFoundException` từ `PricingService` và trả `400 Bad Request`.                                                |
| E4  | Sản phẩm hết hàng (`stock < qty`) hoặc xung đột OCC vượt 3 lần retry.           | `StockService.reserve` ném `409 Conflict` `{ code: "OUT_OF_STOCK", productId }`, rollback transaction. FE báo _"Món X vừa hết hàng..."_.        |
| E5  | Mã khuyến mãi không hợp lệ / tạm ngưng / hết hạn / chưa đủ minOrder / hết lượt. | `PromotionsService` ném `400 Bad Request` với `code ∈ {PROMO_NOT_FOUND, PROMO_INACTIVE, PROMO_EXPIRED, PROMO_MIN_ORDER, PROMO_EXHAUSTED}`.      |
| E6  | `POST /payments` (mock) thiếu header `Idempotency-Key`.                         | `400 Bad Request` `{ code: "IDEMPOTENCY_KEY_REQUIRED" }`.                                                                                       |
| E7  | `POST /payments` (mock) gửi lại cùng `Idempotency-Key` với payload khác.        | `422 Unprocessable Entity` `{ code: "IDEMPOTENCY_KEY_REUSED" }`.                                                                                |
| E8  | Đơn đã `PAID`/`CANCELLED`, cố tạo URL VNPay hoặc gọi `POST /payments` lại.      | `409 Conflict` (`ORDER_NOT_PAYABLE` / không thể thanh toán tiếp). Trên `/checkout`, FE tự dọn session cũ và tạo đơn mới nếu còn hàng trong giỏ. |
| E9  | Chưa cấu hình `VNP_TMN_CODE` / `VNP_HASH_SECRET` trên server.                   | `VnpayService.createPaymentUrl` ném `503 Service Unavailable`.                                                                                  |
| E10 | Postgres gián đoạn giữa transaction.                                            | Transaction tự rollback (ACID); `HttpExceptionFilter` trả `500` ẩn stack trace ở production, kèm `requestId`.                                   |
| E11 | Sai chữ ký checksum VNPay callback (`vnp_SecureHash` không khớp).               | IPN trả `{ RspCode: "97", Message: "Fail checksum" }`; `/orders/vnpay-return` báo _"Chữ ký bảo mật không hợp lệ!"_, không đổi trạng thái đơn.   |

---

## 9. Dữ liệu vào / ra tiêu biểu

**Response thành công `POST /orders` (`201 Created`):**

```json
{
  "orderId": 1003,
  "code": "#1003",
  "status": "PENDING",
  "subtotal": 184000,
  "discount": 18400,
  "promoCode": "BREW10",
  "total": 165600,
  "items": [
    { "productId": 3, "size": "L", "qty": 2, "unitPrice": 70000, "lineTotal": 140000 },
    { "productId": 4, "size": "M", "qty": 1, "unitPrice": 44000, "lineTotal": 44000 }
  ],
  "createdAt": "2026-11-07T10:30:00.000Z"
}
```

**Response thành công `POST /payments/vnpay/create-url` (`200 OK`):**

```json
{
  "paymentUrl": "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_Amount=16560000&vnp_Command=pay&..."
}
```

**Response thành công `GET /payments/vnpay/return` (`200 OK`):**

```json
{
  "isValid": true,
  "isSuccess": true,
  "orderId": 1003,
  "method": "CARD",
  "responseCode": "00",
  "rspCode": "00"
}
```

---

## 10. Liên kết FR / NFR & Kiểm chứng

| Yêu cầu                | Thỏa mãn ở bước     | Test spec tiêu biểu                                                                                                                                                                            |
| ---------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-13, FR-14           | Bước 3, 5, 8        | `tests/orders/orders.e2e-spec.ts`, `tests/orders/orders.service.spec.ts`                                                                                                                       |
| FR-15                  | Bước 7c (OCC)       | `tests/stock/stock-concurrent.e2e-spec.ts`                                                                                                                                                     |
| FR-16                  | Bước 4 & A2         | `tests/orders/orders-idempotency.spec.ts`                                                                                                                                                      |
| FR-17                  | Bước 1, 6, 7d       | `tests/promotions/promotions.service.spec.ts`                                                                                                                                                  |
| FR-18, FR-19           | Bước 9–12 & A4      | `apps/api/src/payments/vnpay.service.spec.ts`, `payments.service.spec.ts`, `mock-payment.gateway.spec.ts`, `tests/payments/payments.e2e-spec.ts`, `tests/integration/checkout-payment.spec.ts` |
| FR-20                  | Bước 12 (hook PAID) | `tests/loyalty/loyalty.service.spec.ts`, `tests/loyalty/loyalty.db.spec.ts`                                                                                                                    |
| FR-23, NFR-11          | Bước 13             | `apps/web/e2e/checkout.spec.ts`                                                                                                                                                                |
| NFR-02, NFR-09, NFR-12 | Toàn luồng          | `scripts/perf/orders.js`, `tests/security.e2e-spec.ts`, `tests/logging/request-logging.e2e-spec.ts`                                                                                            |
