# BrewLite — Traceability Matrix (T-Trace)

> **Owner:** Thanh Tùng (M1) · **Phiên bản:** v2.0 (đồng bộ cấu trúc `apps/api`, `apps/web`, `tests/` và Playwright E2E)
> **Mục tiêu:** Liên kết yêu cầu (`FR`/`NFR`) ↔ Use-case ↔ Sơ đồ ↔ Code/API ↔ Test tự động theo `Assignment2-BrewLite.pdf` mục 8.

---

## 1. Ký hiệu

- **FR-xx / NFR-xx:** mã yêu cầu trong `docs/requirements/srs.md`.
- **UC-xx:** mã use-case trong `docs/diagrams/use-case-overview.puml`.
- **Diagram:** `A1` activity (`docs/diagrams/activity-e2e.*`), `S1` sequence (`docs/diagrams/sequence-checkout.*`), `C1` class (`docs/diagrams/class-domain.*`), `D1` deployment (`docs/diagrams/deployment.*`), `U1` use-case tổng quát (`docs/diagrams/use-case-overview.*`), `U6` zoom UC-06 (`docs/diagrams/uc-checkout.*`).
- **Test:** đường dẫn spec thực tế tại `tests/`, `apps/api/src/`, `apps/web/src/`, và `apps/web/e2e/`.

---

## 2. Ma trận FR

| FR    | Use-case / User story      | Diagram    | Code / API                                                                                                        | Test thực tế trong repo                                                                                                                        |
| ----- | -------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-01 | UC-01 Xem menu             | A1, U1, C1 | `GET /products` · `apps/api/src/products/products.controller.ts`, `products.service.ts`                           | `tests/products/products.service.spec.ts`, `tests/products/products.e2e-spec.ts`, `apps/web/src/components/product/ProductGrid.spec.tsx`       |
| FR-02 | UC-02 Lọc / Tìm            | A1, U1     | `GET /products?category=&q=` · `apps/api/src/products/search-text.ts`, `apps/web/src/lib/menu-query.ts`           | `tests/products/products-filter.spec.ts`, `tests/products/products-filter.e2e-spec.ts`, `apps/web/src/lib/menu-query.spec.ts`                  |
| FR-03 | UC-03 Chi tiết sản phẩm    | A1, U1, C1 | `GET /products/:id` · `apps/api/src/products/products.service.ts`, `ProductDetailClient.tsx`                      | `tests/products/products.service.spec.ts`, `tests/products/products.e2e-spec.ts`, `apps/web/e2e/checkout.spec.ts`                              |
| FR-04 | UC-01 / UC-02              | U1         | `GET /categories`, `GET /toppings` · `categories.controller.ts`, `toppings.controller.ts`                         | `tests/products/products-filter.e2e-spec.ts`, `tests/products/products.e2e-spec.ts`                                                            |
| FR-05 | UC-04 Giỏ hàng (persist)   | A1, U1     | `apps/web/src/store/cart.ts` (`zustand + persist`)                                                                | `apps/web/e2e/checkout.spec.ts` + verify thủ công reload tab                                                                                   |
| FR-06 | UC-04 Gộp dòng giỏ         | A1         | `apps/web/src/store/cart.ts` (`add` theo `(productId, size, toppingIds[])`)                                       | `apps/web/e2e/checkout.spec.ts`                                                                                                                |
| FR-07 | UC-04 Tính giá FE/BE       | A1         | `apps/web/src/lib/pricing.ts` + `apps/api/src/pricing/pricing.service.ts`                                         | `apps/web/src/lib/pricing.spec.ts`, `tests/pricing/pricing.service.spec.ts`                                                                    |
| FR-08 | UC-04, UC-06 Hết hàng      | A1, U6     | `ProductCard.tsx`, `ProductDetailClient.tsx`, `apps/web/src/app/checkout/page.tsx` (`mapOrderError`)              | `tests/stock/stock-concurrent.e2e-spec.ts` (`409 OUT_OF_STOCK`), `apps/web/src/components/product/ProductGrid.spec.tsx`                        |
| FR-09 | UC-07 Đăng ký              | A1, U1     | `POST /auth/register` · `apps/api/src/auth/auth.service.ts`, `apps/web/src/lib/auth-schemas.ts`                   | `tests/auth.e2e-spec.ts`, `tests/auth/auth.service.spec.ts`, `apps/api/src/auth/auth.service.spec.ts`, `apps/web/src/lib/auth-schemas.spec.ts` |
| FR-10 | UC-08 Đăng nhập            | A1, U1     | `POST /auth/login` · `apps/api/src/auth/auth.service.ts`, `apps/web/src/store/auth.ts`                            | `tests/auth.e2e-spec.ts`, `tests/auth/auth.e2e-spec.ts`, `apps/web/src/store/auth.spec.ts`, `apps/web/src/lib/auth.api.integration.spec.ts`    |
| FR-11 | UC-09 Profile              | U1         | `GET /auth/me` · `apps/api/src/auth/auth.controller.ts`                                                           | `tests/auth.e2e-spec.ts`, `tests/auth/auth.e2e-spec.ts`                                                                                        |
| FR-12 | UC-08 Rate-limit login     | U1         | `@Throttle({ default: { limit: 5, ttl: 60000 } })` trong `apps/api/src/auth/auth.controller.ts`                   | `tests/security.e2e-spec.ts`                                                                                                                   |
| FR-13 | **UC-06 Đặt đơn**          | A1, S1, U6 | `POST /orders` · `apps/api/src/orders/orders.controller.ts`, `create-order.dto.ts`                                | `tests/orders/orders.e2e-spec.ts`, `tests/orders/orders.service.spec.ts`, `tests/integration/checkout-payment.spec.ts`                         |
| FR-14 | UC-06 Server tính giá      | S1, U6     | `apps/api/src/orders/orders.service.ts` (`priceItems`) + `PricingService`                                         | `tests/orders/orders.service.spec.ts`, `tests/pricing/pricing.service.spec.ts`                                                                 |
| FR-15 | UC-06 Tồn kho OCC          | A1, S1, U6 | `apps/api/src/orders/orders.service.ts` + `apps/api/src/stock/stock.service.ts` (`reserve`)                       | `tests/stock/stock-concurrent.e2e-spec.ts` (20 req đồng thời), `tests/prisma/schema-constraints.spec.ts`                                       |
| FR-16 | UC-06 Idempotency đơn      | A1, S1, U6 | `apps/api/src/orders/orders.service.ts` + `@@unique([userId, idempotencyKey])`                                    | `tests/orders/orders-idempotency.spec.ts`, `tests/orders/orders.e2e-spec.ts`                                                                   |
| FR-17 | UC-05, UC-06 Khuyến mãi    | A1, S1, U6 | `POST /promotions/validate` · `apps/api/src/promotions/promotions.service.ts`, `checkout/page.tsx`                | `tests/promotions/promotions.service.spec.ts`, `tests/orders/orders.e2e-spec.ts`                                                               |
| FR-18 | UC-06 Idempotency payment  | S1, U6     | `POST /payments` · `apps/api/src/payments/payments.controller.ts`, `payments.service.ts`                          | `tests/payments/payments.e2e-spec.ts`, `apps/api/src/payments/payments.service.spec.ts`, `tests/integration/checkout-payment.spec.ts`          |
| FR-19 | UC-06 VNPay & Mock         | A1, S1, U6 | `VnpayService` (`/payments/vnpay/*`) + `MockPaymentGateway` (`POST /payments`)                                    | `apps/api/src/payments/vnpay.service.spec.ts`, `mock-payment.gateway.spec.ts`, `tests/payments/payments.e2e-spec.ts`                           |
| FR-20 | UC-06 Điểm thưởng          | A1, S1, U6 | `apps/api/src/loyalty/loyalty.service.ts` (`award`), `loyalty-hooks.service.ts`                                   | `tests/loyalty/loyalty.service.spec.ts`, `tests/loyalty/loyalty.db.spec.ts`, `tests/orders/loyalty-hooks.service.spec.ts`                      |
| FR-21 | UC-10 Lịch sử đơn          | U1         | `GET /orders/me` · `apps/api/src/orders/orders.controller.ts`, `apps/web/src/app/orders/page.tsx`                 | `tests/orders/orders-history.e2e-spec.ts`                                                                                                      |
| FR-22 | UC-10, UC-11 Chi tiết đơn  | U1, U6     | `GET /orders/:id` · `apps/api/src/orders/orders.controller.ts`, `orders.service.ts` (`findById`)                  | `tests/orders/orders-history.e2e-spec.ts`                                                                                                      |
| FR-23 | UC-11 Theo dõi trạng thái  | A1, U6     | `apps/web/src/app/orders/[id]/page.tsx` (polling 5 s khi `PAID`/`PREPARING`), `StatusBadge.tsx`                   | `apps/web/src/components/StatusBadge.spec.ts`, `apps/web/e2e/checkout.spec.ts`                                                                 |
| FR-24 | UC-12 Hủy đơn (Customer)   | A1, U1     | `POST /orders/:id/cancel` · `orders.controller.ts`, `orders.service.ts` (`cancel`), `orders/[id]/page.tsx`        | `tests/orders/orders.service.spec.ts`, `tests/orders/orders.e2e-spec.ts`                                                                       |
| FR-25 | UC-14, UC-15 State Machine | A1, S1, C1 | `apps/api/src/orders/order-state-machine.ts`, `order-status.service.ts`                                           | `apps/api/src/orders/order-state-machine.spec.ts` (49 cặp), `order-status.service.spec.ts`                                                     |
| FR-26 | UC-14 Cập nhật trạng thái  | A1, U1     | `PATCH /orders/:id/status` · `orders.controller.ts`, `apps/api/src/auth/guards/roles.guard.ts`                    | `tests/security.e2e-spec.ts`, `tests/orders/orders.e2e-spec.ts`                                                                                |
| FR-27 | UC-13 Hàng đợi quầy        | A1, U1     | `GET /orders/queue` · `orders.controller.ts`, `orders.service.ts`, `apps/web/src/app/barista/page.tsx`            | `tests/security.e2e-spec.ts` (`403` cho customer), `apps/web/e2e/demo-recording.spec.ts`                                                       |
| FR-28 | UC-15 Hook `CANCELLED`     | A1, S1     | `loyalty-hooks.service.ts`, `stock-hooks.service.ts`, `order-status.service.ts`, `PromotionsService.releaseUsage` | `tests/orders/loyalty-hooks.service.spec.ts`, `tests/loyalty/loyalty.db.spec.ts`                                                               |

---

## 3. Ma trận NFR

| NFR    | Use-case liên quan  | Diagram | Code / cấu hình                                                                         | Test / kiểm chứng                                                                   |
| ------ | ------------------- | ------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| NFR-01 | UC-01, UC-02        | —       | `apps/api/src/products/products.service.ts`                                             | `scripts/perf/products.js` (`docs/perf-report.md`: p95 = 7,2 ms @10 conn)           |
| NFR-02 | UC-06               | S1      | `apps/api/src/orders/orders.service.ts`                                                 | `scripts/perf/orders.js` (`docs/perf-report.md`: p95 = 16,0 ms @10 conn)            |
| NFR-03 | UC-01 (FE PWA)      | D1      | `apps/web/src/app/manifest.ts`, `apps/web/public/sw.js`                                 | Kiểm tra thủ công Lighthouse Mobile                                                 |
| NFR-04 | UC-11, UC-13        | A1      | `apps/web/src/app/orders/[id]/page.tsx`, `apps/web/src/app/barista/page.tsx`            | `apps/web/e2e/checkout.spec.ts` + demo thủ công                                     |
| NFR-05 | UC-08, UC-09        | U1      | `apps/api/src/auth/auth.service.ts`, `jwt.strategy.ts`                                  | `tests/auth.e2e-spec.ts`                                                            |
| NFR-06 | UC-07, UC-08, UC-09 | U1      | `apps/api/src/auth/auth.service.ts` (select whitelist)                                  | `tests/security.e2e-spec.ts`, `tests/auth.e2e-spec.ts`                              |
| NFR-07 | UC-08, toàn bộ API  | —       | `apps/api/src/app.module.ts` (`ThrottlerModule`), `auth.controller.ts` (`@Throttle`)    | `tests/security.e2e-spec.ts`                                                        |
| NFR-08 | Tất cả endpoint     | D1      | `apps/api/src/main.ts` (`helmet()`, `enableCors`)                                       | `tests/security.e2e-spec.ts`                                                        |
| NFR-09 | Tất cả endpoint     | —       | `apps/api/src/common/filters/http-exception.filter.ts`                                  | `tests/security.e2e-spec.ts`                                                        |
| NFR-10 | UC-08               | —       | `apps/api/src/auth/auth.service.ts` (bcrypt salt=10 + dummy compare)                    | `tests/auth/auth.service.spec.ts`, `apps/api/src/auth/auth.service.spec.ts`         |
| NFR-11 | UC-01 → UC-06 (FE)  | —       | Tailwind mobile-first                                                                   | `apps/web/e2e/checkout.spec.ts` (375×667), `docs/evidence/brewlite-demo-mobile.mp4` |
| NFR-12 | Tất cả API          | D1      | `apps/api/src/common/logging/request-logging.middleware.ts`, `http-exception.filter.ts` | `tests/logging/request-logging.e2e-spec.ts`                                         |
| NFR-13 | UC-07, UC-08        | —       | `apps/web/src/app/login/page.tsx`, `register/page.tsx`                                  | `docs/a11y-auth.md` (Lighthouse 100/100, axe-core 0 serious/critical)               |
| NFR-14 | —                   | —       | **Won't** — không làm i18n ở MVP                                                        | n/a                                                                                 |
| NFR-15 | Health check & CD   | D1      | `GET /health` · `apps/api/src/app.controller.ts`                                        | `tests/app.controller.spec.ts`, `tests/app.e2e-spec.ts`, `.github/workflows/cd.yml` |
| NFR-16 | Local / Docker      | D1      | `docker-compose.yml`, `docker-compose.dev.yml`, `apps/api/docker-entrypoint.sh`         | `docker compose up --build`                                                         |
| NFR-17 | UC-13, UC-06        | —       | `apps/web/package.json` (`dev:barista`), `apps/web/next.config.ts`                      | Manual: `:3000` (khách) + `:3002` (barista) song song                               |

---

## 4. Ma trận Use-case ngược (UC → FR/NFR)

| UC    | Tên                                         | FR liên quan                  | NFR liên quan                          |
| ----- | ------------------------------------------- | ----------------------------- | -------------------------------------- |
| UC-01 | Xem menu                                    | FR-01, FR-04                  | NFR-01, NFR-03, NFR-11                 |
| UC-02 | Lọc / Tìm                                   | FR-02                         | NFR-01                                 |
| UC-03 | Chi tiết sản phẩm                           | FR-03                         | NFR-11                                 |
| UC-04 | Quản lý giỏ hàng                            | FR-05, FR-06, FR-07, FR-08    | NFR-11                                 |
| UC-05 | Áp mã giảm giá                              | FR-17                         | —                                      |
| UC-06 | **Đặt và thanh toán đơn hàng**              | FR-13..FR-20 + FR-25 (`PAID`) | NFR-02, NFR-04, NFR-07, NFR-09, NFR-12 |
| UC-07 | Đăng ký                                     | FR-09                         | NFR-06, NFR-10, NFR-13                 |
| UC-08 | Đăng nhập                                   | FR-10, FR-12                  | NFR-05, NFR-07, NFR-10, NFR-13         |
| UC-09 | Profile `/auth/me`                          | FR-11                         | NFR-05, NFR-06                         |
| UC-10 | Lịch sử đơn                                 | FR-21, FR-22                  | NFR-11                                 |
| UC-11 | Theo dõi trạng thái                         | FR-22, FR-23, FR-25           | NFR-04, NFR-11                         |
| UC-12 | Hủy đơn (`PENDING`/`PAYMENT_FAILED`/`PAID`) | FR-24, FR-25, FR-28           | —                                      |
| UC-13 | Hàng đợi quầy (`/barista`)                  | FR-27                         | NFR-04, NFR-17                         |
| UC-14 | Chuyển trạng thái đơn                       | FR-25, FR-26                  | NFR-07                                 |
| UC-15 | Hủy đơn (nhân viên — qua API)               | FR-24, FR-25, FR-28           | —                                      |
| UC-16 | Xem / sửa dữ liệu (Adminer / Studio)        | — (ngoài UI)                  | NFR-15                                 |

---

## 5. Danh sách toàn bộ file test thực tế trong repo

### 5.1 Backend Unit, Integration & E2E (31 file trong `tests/` và `apps/api/src/`)

| File spec                                                                                                 | FR / NFR phủ                        | Loại                  |
| :-------------------------------------------------------------------------------------------------------- | :---------------------------------- | :-------------------- |
| `tests/app.controller.spec.ts`                                                                            | NFR-15                              | Unit                  |
| `tests/app.e2e-spec.ts`                                                                                   | NFR-12, NFR-15                      | E2E                   |
| `tests/auth.e2e-spec.ts`, `tests/auth/auth.e2e-spec.ts`                                                   | FR-09, FR-10, FR-11, NFR-05, NFR-06 | E2E                   |
| `tests/auth/auth.service.spec.ts`, `apps/api/src/auth/auth.service.spec.ts`                               | FR-09, FR-10, NFR-10                | Unit                  |
| `tests/integration/checkout-payment.spec.ts`                                                              | FR-13, FR-18, FR-19                 | Integration           |
| `tests/logging/request-logging.e2e-spec.ts`                                                               | NFR-12                              | E2E                   |
| `tests/loyalty/loyalty.service.spec.ts`, `tests/loyalty/loyalty.db.spec.ts`                               | FR-20, FR-28                        | Unit / DB Integration |
| `tests/orders/loyalty-hooks.service.spec.ts`                                                              | FR-20, FR-28                        | Unit                  |
| `tests/orders/orders.service.spec.ts`                                                                     | FR-13, FR-14, FR-16, FR-17, FR-24   | Unit                  |
| `tests/orders/orders-idempotency.spec.ts`                                                                 | FR-16                               | Unit                  |
| `tests/orders/orders.e2e-spec.ts`                                                                         | FR-13, FR-17, FR-24, FR-26          | E2E                   |
| `tests/orders/orders-history.e2e-spec.ts`                                                                 | FR-21, FR-22                        | E2E                   |
| `apps/api/src/orders/order-state-machine.spec.ts`, `order-status.service.spec.ts`                         | FR-25, FR-28                        | Unit                  |
| `apps/api/src/payments/vnpay.service.spec.ts`, `payments.service.spec.ts`, `mock-payment.gateway.spec.ts` | FR-18, FR-19                        | Unit                  |
| `tests/payments/payments.e2e-spec.ts`                                                                     | FR-18, FR-19                        | E2E                   |
| `tests/pricing/pricing.service.spec.ts`                                                                   | FR-07, FR-14                        | Unit                  |
| `tests/prisma/schema-constraints.spec.ts`                                                                 | FR-15, DB constraints               | DB Integration        |
| `tests/products/products.service.spec.ts`, `products-filter.spec.ts`                                      | FR-01, FR-02, FR-03                 | Unit                  |
| `tests/products/products.e2e-spec.ts`, `products-filter.e2e-spec.ts`                                      | FR-01, FR-02, FR-03, FR-04          | E2E                   |
| `tests/promotions/promotions.service.spec.ts`                                                             | FR-17                               | Unit                  |
| `tests/security.e2e-spec.ts`                                                                              | FR-12, FR-26, FR-27, NFR-06..09     | E2E                   |
| `tests/stock/stock-concurrent.e2e-spec.ts`                                                                | FR-15                               | E2E Stress (DB thật)  |
| `tests/swagger.e2e-spec.ts`                                                                               | OpenAPI `/api-docs`                 | E2E                   |

### 5.2 Frontend Unit & Playwright E2E (10 file trong `apps/web/`)

| File spec                                              | FR / NFR phủ                     | Loại                                     |
| :----------------------------------------------------- | :------------------------------- | :--------------------------------------- |
| `apps/web/src/components/StatusBadge.spec.ts`          | FR-23, FR-25                     | Unit (Vitest)                            |
| `apps/web/src/components/product/ProductGrid.spec.tsx` | FR-01, FR-08                     | Component (Vitest)                       |
| `apps/web/src/lib/api.spec.ts`                         | API client, xử lý 401            | Unit (Vitest)                            |
| `apps/web/src/lib/auth-schemas.spec.ts`                | FR-09, FR-10                     | Unit (Vitest)                            |
| `apps/web/src/lib/auth.api.integration.spec.ts`        | FR-09, FR-10                     | Integration (Vitest)                     |
| `apps/web/src/lib/menu-query.spec.ts`                  | FR-02                            | Unit (Vitest)                            |
| `apps/web/src/lib/pricing.spec.ts`                     | FR-07                            | Unit (Vitest)                            |
| `apps/web/src/store/auth.spec.ts`                      | FR-10                            | Unit (Vitest)                            |
| `apps/web/e2e/checkout.spec.ts`                        | FR-01..FR-23, NFR-11             | E2E (Playwright, 375×667, chạy trong CI) |
| `apps/web/e2e/demo-recording.spec.ts`                  | Quay video demo Desktop + Mobile | E2E Script                               |

---

## 6. Gap analysis còn lại

| Hạng mục                                                     | Hiện trạng                                                                                                     | Ghi chú                                                |
| :----------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------- |
| Unit test riêng cho `useCart` (`apps/web/src/store/cart.ts`) | Đã được phủ gián tiếp bởi `apps/web/e2e/checkout.spec.ts`, chưa có file Vitest riêng                           | Tùy chọn bổ sung `cart.spec.ts`                        |
| Nút hủy đơn trên UI `/barista` (UC-15)                       | API `POST /orders/:id/cancel` đã hỗ trợ `BARISTA`/`ADMIN`; trang `/barista` chưa gắn nút hủy                   | Có thể thao tác qua Swagger hoặc thêm nút ở `/barista` |
| Lighthouse PWA / Performance CI gate (NFR-03)                | Đã có `manifest.ts` + `sw.js`, kiểm tra thủ công khi demo                                                      | Chưa gắn bước Lighthouse trong `ci.yml`                |
| URL Production thật & screenshot CI                          | Đã sẵn `cd.yml`, `deployment.md`, `runbook-rollback.md`; đang chờ cấu hình secrets platform để bật deploy thật | Cập nhật ngay khi chốt URL production                  |
