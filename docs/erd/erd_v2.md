# Thiết kế CSDL & Sơ đồ ERD v3 (Đồng bộ Prisma Schema) – Dự án BrewLite

> **Tài liệu thiết kế CSDL & State Machine**  
> **Người thực hiện:** M2 (Software Architect / Tech Lead) · **Cập nhật đồng bộ:** v3.0 (khớp 100% `apps/api/prisma/schema.prisma`)  
> **Hệ quản trị CSDL mục tiêu:** PostgreSQL 16+ / Prisma ORM 6  
> **Định dạng tham chiếu:** [`docs/erd/erd.dbml`](./erd.dbml) · [`apps/api/prisma/schema.prisma`](../../apps/api/prisma/schema.prisma)

---

## 1. Giới thiệu & Mục tiêu thiết kế CSDL

Cơ sở dữ liệu BrewLite gồm **11 bảng** và **6 enum** được triển khai trên PostgreSQL 16 (quản lý qua Prisma Migrations trong `apps/api/prisma/migrations/`), giải quyết các yêu cầu cốt lõi:

1. **Menu & Tùy biến (`Category`, `Product`, `ProductSize`, `Topping`, `ProductTopping`):** Hỗ trợ quản lý tồn kho kèm cột `Product.version` cho Optimistic Concurrency Control (OCC).
2. **Người dùng & Phân quyền (`User`, enum `Role`):** Xác thực JWT, mật khẩu băm `bcrypt` (cost 10), phân quyền `CUSTOMER` / `BARISTA` / `ADMIN`, lưu điểm tích lũy thành viên (`loyaltyPoints`).
3. **Đơn hàng & Snapshot giá (`Order`, `OrderItem`, `OrderItemTopping`):**
   - Server là Single Source of Truth cho giá (`PricingService`).
   - Lưu snapshot giá (`unitPrice`, `lineTotal`, `OrderItemTopping.price`) bất biến tại thời điểm đặt hàng.
   - Chống tạo đơn trùng ở tầng DB bằng ràng buộc duy nhất phức hợp `@@unique([userId, idempotencyKey])`.
   - Chống cộng điểm trùng bằng cột `Order.pointsEarned` (điều kiện `WHERE pointsEarned = 0` trong `LoyaltyService.award`, không cần bảng phụ).
4. **Thanh toán & Khuyến mãi (`Payment`, `Promotion`):**
   - `Payment.idempotencyKey` là khóa chính (`@id`) kèm `requestHash` SHA-256 chống trừ tiền 2 lần và chống tráo payload.
   - `Promotion` hỗ trợ `PERCENT` (trần `maxDiscount`) và `FIXED`, giới hạn lượt dùng nguyên tử qua `usageLimit` / `usedCount`.

---

## 2. Sơ đồ thực thể quan hệ ERD (Mermaid)

```mermaid
erDiagram
    Category ||--o{ Product : "phân loại (1-N)"
    Product ||--|{ ProductSize : "có size (Cascade)"
    Product ||--o{ ProductTopping : "cho phép topping (Cascade)"
    Topping ||--o{ ProductTopping : "liên kết món (Cascade)"
    User ||--o{ Order : "đặt hàng (1-N)"
    Order ||--|{ OrderItem : "chứa món (Cascade)"
    Product ||--o{ OrderItem : "tham chiếu gốc (Restrict)"
    OrderItem ||--o{ OrderItemTopping : "kèm topping (Cascade)"
    Topping ||--o{ OrderItemTopping : "tham chiếu gốc (Restrict)"
    Order ||--o{ Payment : "thanh toán (Restrict)"
    Promotion |o--o{ Order : "áp dụng giảm giá (Restrict)"

    User {
        int id PK "autoincrement"
        string email UK "Email đăng nhập duy nhất"
        string passwordHash "Băm bcrypt (salt=10)"
        int loyaltyPoints "Điểm thưởng tích lũy (>= 0)"
        Role role "CUSTOMER | BARISTA | ADMIN"
        datetime createdAt "Thời điểm tạo tài khoản"
    }

    Product {
        int id PK "autoincrement"
        int categoryId FK "Danh mục"
        string name UK "Tên món"
        string description "Mô tả (nullable)"
        int price "Giá gốc size S (VND)"
        string imageUrl "Ảnh SVG/URL (nullable)"
        int stock "Tồn kho (>= 0)"
        int version "Phiên bản OCC"
        boolean isActive "Đang bán"
        datetime createdAt
        datetime updatedAt
    }

    Order {
        int id PK "autoincrement"
        int userId FK "Khách hàng sở hữu"
        OrderStatus status "7 trạng thái"
        int subtotal "Tổng trước giảm (VND)"
        int discount "Số tiền giảm (VND)"
        int promotionId FK "FK tới Promotion (nullable, Restrict)"
        string promoCode "Snapshot mã giảm giá IN HOA (nullable)"
        int total "Tổng thanh toán = subtotal - discount"
        int pointsEarned "Điểm cộng khi PAID (guard chống cộng đôi)"
        string idempotencyKey "Unique theo (userId, idempotencyKey)"
        datetime createdAt
        datetime updatedAt
    }

    OrderItem {
        int id PK "autoincrement"
        int orderId FK "Cascade"
        int productId FK "Restrict"
        Size size "S | M | L"
        int qty "Số lượng (1..20)"
        int unitPrice "Snapshot đơn giá 1 ly (VND)"
        int lineTotal "Snapshot thành tiền (VND)"
    }

    OrderItemTopping {
        int orderItemId PK,FK "Cascade"
        int toppingId PK,FK "Restrict"
        int price "Snapshot giá topping (VND)"
    }

    Payment {
        string idempotencyKey PK "Khóa chính chống thanh toán lặp"
        int orderId FK "Restrict"
        int amount "Số tiền thanh toán (VND)"
        PaymentMethod method "CARD | WALLET"
        PaymentStatus status "SUCCEEDED | FAILED | REFUNDED"
        string requestHash "SHA-256 kiểm tra toàn vẹn"
        string cardLast4 "4 số cuối thẻ (nullable)"
        string failureReason "Lý do thất bại (nullable)"
        datetime createdAt
    }

    Promotion {
        int id PK "autoincrement"
        string code UK "Mã IN HOA"
        DiscountType type "PERCENT | FIXED"
        int value "1..100 nếu PERCENT, VND nếu FIXED"
        int minOrder "Đơn tối thiểu (VND)"
        int maxDiscount "Giảm tối đa (nullable)"
        datetime startsAt
        datetime endsAt
        int usageLimit "Giới hạn lượt (nullable)"
        int usedCount "Số lượt đã dùng"
        boolean isActive
    }
```

---

## 3. Đặc tả 7 trạng thái đơn hàng (`OrderStatus`)

Đơn hàng tuân thủ máy trạng thái (State Machine) tại `apps/api/src/orders/order-state-machine.ts` và chốt chặn duy nhất `OrderStatusService.transition()`:

```mermaid
stateDiagram-v2
    [*] --> PENDING: Khách tạo đơn (POST /orders)

    PENDING --> PAID: Thanh toán thành công (VNPay / Mock)
    PENDING --> PAYMENT_FAILED: Thanh toán thất bại / hủy trên cổng
    PENDING --> CANCELLED: Khách / Quán hủy đơn

    PAYMENT_FAILED --> PENDING: Thử lại thanh toán (quay về PENDING)
    PAYMENT_FAILED --> PAID: Thử lại thanh toán thành công
    PAYMENT_FAILED --> PAYMENT_FAILED: Thử lại thanh toán vẫn lỗi
    PAYMENT_FAILED --> CANCELLED: Khách / Quán hủy đơn

    PAID --> PREPARING: Barista tiếp nhận & bắt đầu pha chế
    PAID --> CANCELLED: Khách / Quán hủy trước khi pha (hoàn kho, thu hồi điểm, REFUNDED)

    PREPARING --> READY: Pha chế xong, chờ nhận món
    READY --> COMPLETED: Khách nhận đồ uống thành công

    COMPLETED --> [*]
    CANCELLED --> [*]
```

> **Lưu ý quan trọng:** Từ `PREPARING` trở đi **không được phép hủy** (`PREPARING -> CANCELLED` ném `409 INVALID_TRANSITION`). Toàn bộ 49 cặp chuyển tiếp (7 × 7) được kiểm thử tự động trong `apps/api/src/orders/order-state-machine.spec.ts`.

### Bảng định nghĩa chi tiết 7 trạng thái:

| STT | Trạng thái           | Ý nghĩa nghiệp vụ             | Mô tả & Tác vụ đi kèm (Hooks trong transaction)                                                                                                                                                            |
| :-: | :------------------- | :---------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|  1  | **`PENDING`**        | Khởi tạo đơn / Chờ thanh toán | Đơn vừa tạo từ giỏ hàng, tồn kho đã được giữ (OCC), mã giảm giá đã trừ lượt.                                                                                                                               |
|  2  | **`PAYMENT_FAILED`** | Thanh toán thất bại           | Giao dịch VNPay/Mock không thành công. Cho phép thử thanh toán lại hoặc hủy đơn.                                                                                                                           |
|  3  | **`PAID`**           | Đã thanh toán thành công      | Hook `onPaid` → `LoyaltyService.award()` cộng `floor(total / 10000)` điểm; đơn vào hàng đợi `/barista`.                                                                                                    |
|  4  | **`PREPARING`**      | Đang pha chế                  | Nhân viên quầy (`BARISTA`/`ADMIN`) bấm nhận pha. Không thể hủy từ trạng thái này.                                                                                                                          |
|  5  | **`READY`**          | Sẵn sàng giao / lấy món       | Đồ uống đã xong, màn hình khách (`/orders/[id]`) hiện banner mời nhận món tại quầy.                                                                                                                        |
|  6  | **`COMPLETED`**      | Hoàn thành                    | Trạng thái kết thúc (Terminal State). Mọi chuyển tiếp sau đó → `409 INVALID_TRANSITION`.                                                                                                                   |
|  7  | **`CANCELLED`**      | Đã hủy                        | Trạng thái kết thúc. Hook `onCancelled` → `StockService.release()`, `LoyaltyService.revoke()`, đánh dấu `Payment.status = REFUNDED` (nếu từng `PAID`), và `PromotionsService.releaseUsage()` hoàn lượt mã. |

---

## 4. Từ điển dữ liệu chi tiết (Data Dictionary)

### 4.1. Bảng `User`

| Tên cột         | Kiểu dữ liệu (PostgreSQL) | Ràng buộc                            | Mô tả                                    |
| :-------------- | :------------------------ | :----------------------------------- | :--------------------------------------- |
| `id`            | `INTEGER`                 | `PK`, `AUTO_INCREMENT`               | Khóa chính định danh tài khoản           |
| `email`         | `TEXT`                    | `NOT NULL`, `UNIQUE`                 | Email đăng nhập (trim + lowercase)       |
| `passwordHash`  | `TEXT`                    | `NOT NULL`                           | Mật khẩu băm bcrypt (salt = 10)          |
| `loyaltyPoints` | `INTEGER`                 | `NOT NULL`, `DEFAULT 0`, `CHECK >=0` | Điểm tích lũy thành viên                 |
| `role`          | `ENUM Role`               | `NOT NULL`, `DEFAULT 'CUSTOMER'`     | Vai trò (`CUSTOMER`, `BARISTA`, `ADMIN`) |
| `createdAt`     | `TIMESTAMP(3)`            | `NOT NULL`, `DEFAULT NOW()`          | Thời điểm tạo tài khoản                  |

### 4.2. Bảng `Order`

- **Chỉ mục:** `@@unique([userId, idempotencyKey])`, `@@index([userId, createdAt])`, `@@index([status, createdAt])`.

| Tên cột          | Kiểu dữ liệu (PostgreSQL) | Ràng buộc                       | Mô tả                                            |
| :--------------- | :------------------------ | :------------------------------ | :----------------------------------------------- |
| `id`             | `INTEGER`                 | `PK`, `AUTO_INCREMENT`          | Khóa chính đơn hàng (hiển thị `#id`)             |
| `userId`         | `INTEGER`                 | `NOT NULL`, `FK -> User(id)`    | Khách hàng sở hữu đơn                            |
| `status`         | `ENUM OrderStatus`        | `NOT NULL`, `DEFAULT 'PENDING'` | Trạng thái hiện tại của đơn                      |
| `total`          | `INTEGER`                 | `NOT NULL`, `DEFAULT 0`         | Số tiền phải trả = `max(0, subtotal - discount)` |
| `subtotal`       | `INTEGER`                 | `NOT NULL`, `DEFAULT 0`         | Tổng `Σ OrderItem.lineTotal` ban đầu             |
| `discount`       | `INTEGER`                 | `NOT NULL`, `DEFAULT 0`         | Số tiền giảm giá (VND)                           |
| `promoCode`      | `TEXT`                    | `NULL`                          | Mã giảm giá đã áp (IN HOA)                       |
| `pointsEarned`   | `INTEGER`                 | `NOT NULL`, `DEFAULT 0`         | Điểm tích lũy khi `PAID` (guard chống cộng đôi)  |
| `idempotencyKey` | `TEXT`                    | `NULL`, `UNIQUE(userId, key)`   | Khóa chống tạo trùng đơn                         |
| `createdAt`      | `TIMESTAMP(3)`            | `NOT NULL`, `DEFAULT NOW()`     | Thời điểm tạo đơn                                |
| `updatedAt`      | `TIMESTAMP(3)`            | `NOT NULL`, `@updatedAt`        | Thời điểm cập nhật gần nhất                      |

### 4.3. Bảng `OrderItem` & `OrderItemTopping`

| Bảng               | Tên cột       | Kiểu dữ liệu | Ràng buộc                                       | Mô tả                              |
| :----------------- | :------------ | :----------- | :---------------------------------------------- | :--------------------------------- |
| `OrderItem`        | `id`          | `INTEGER`    | `PK`, `AUTO_INCREMENT`                          | Khóa chính dòng món                |
| `OrderItem`        | `orderId`     | `INTEGER`    | `FK -> Order(id) ON DELETE CASCADE`, `INDEX`    | Thuộc đơn hàng                     |
| `OrderItem`        | `productId`   | `INTEGER`    | `FK -> Product(id) ON DELETE RESTRICT`, `INDEX` | Món gốc (giữ lịch sử)              |
| `OrderItem`        | `size`        | `ENUM Size`  | `NOT NULL`                                      | `S`, `M` hoặc `L`                  |
| `OrderItem`        | `qty`         | `INTEGER`    | `NOT NULL`, `CHECK (qty > 0)`                   | Số lượng (1..20)                   |
| `OrderItem`        | `unitPrice`   | `INTEGER`    | `NOT NULL`                                      | Snapshot đơn giá 1 ly (VND)        |
| `OrderItem`        | `lineTotal`   | `INTEGER`    | `NOT NULL`                                      | Snapshot `unitPrice × qty` (VND)   |
| `OrderItemTopping` | `orderItemId` | `INTEGER`    | `PK`, `FK -> OrderItem(id) ON DELETE CASCADE`   | Dòng món chứa topping              |
| `OrderItemTopping` | `toppingId`   | `INTEGER`    | `PK`, `FK -> Topping(id) ON DELETE RESTRICT`    | Topping gốc                        |
| `OrderItemTopping` | `price`       | `INTEGER`    | `NOT NULL`                                      | Snapshot giá topping lúc đặt (VND) |

### 4.4. Bảng `Payment` & `Promotion`

| Bảng        | Tên cột                    | Kiểu dữ liệu         | Ràng buộc                                       | Mô tả                                     |
| :---------- | :------------------------- | :------------------- | :---------------------------------------------- | :---------------------------------------- |
| `Payment`   | `idempotencyKey`           | `TEXT`               | `PK`                                            | Khóa chống thanh toán lặp                 |
| `Payment`   | `orderId`                  | `INTEGER`            | `FK -> Order(id) ON DELETE RESTRICT`, `INDEX`   | Đơn hàng được thanh toán                  |
| `Payment`   | `amount`                   | `INTEGER`            | `NOT NULL`                                      | Số tiền thanh toán (VND)                  |
| `Payment`   | `method`                   | `ENUM PaymentMethod` | `NOT NULL`                                      | `CARD` hoặc `WALLET`                      |
| `Payment`   | `status`                   | `ENUM PaymentStatus` | `NOT NULL`                                      | `SUCCEEDED`, `FAILED`, `REFUNDED`         |
| `Payment`   | `requestHash`              | `TEXT`               | `NOT NULL`                                      | SHA-256 kiểm tra payload                  |
| `Payment`   | `cardLast4`                | `TEXT`               | `NULL`                                          | 4 số cuối thẻ (nếu có)                    |
| `Payment`   | `failureReason`            | `TEXT`               | `NULL`                                          | Lý do thất bại                            |
| `Payment`   | `createdAt`                | `TIMESTAMP(3)`       | `NOT NULL`, `DEFAULT NOW()`                     | Thời điểm ghi nhận                        |
| `Promotion` | `id`                       | `INTEGER`            | `PK`, `AUTO_INCREMENT`                          | Khóa chính mã khuyến mãi                  |
| `Promotion` | `code`                     | `TEXT`               | `NOT NULL`, `UNIQUE`                            | Mã IN HOA (`BREW10`, `GIAM15K`, `HETHAN`) |
| `Promotion` | `type`                     | `ENUM DiscountType`  | `NOT NULL`                                      | `PERCENT` hoặc `FIXED`                    |
| `Promotion` | `value`                    | `INTEGER`            | `NOT NULL`                                      | % (1..100) hoặc VND                       |
| `Promotion` | `minOrder`                 | `INTEGER`            | `NOT NULL`, `DEFAULT 0`                         | Giá trị đơn tối thiểu                     |
| `Promotion` | `maxDiscount`              | `INTEGER`            | `NULL`                                          | Trần giảm tối đa (PERCENT)                |
| `Promotion` | `startsAt` / `endsAt`      | `TIMESTAMP(3)`       | `NOT NULL`, `INDEX(isActive, startsAt, endsAt)` | Khoảng thời gian hiệu lực                 |
| `Promotion` | `usageLimit` / `usedCount` | `INTEGER`            | `usageLimit NULL`, `usedCount DEFAULT 0`        | Giới hạn và số lượt đã dùng               |
| `Promotion` | `isActive`                 | `BOOLEAN`            | `NOT NULL`, `DEFAULT true`                      | Bật/tắt mã                                |

---

## 5. Ràng buộc toàn vẹn ở tầng Database (Migration `20261109120000_add_schema_constraints`)

Ngoài khóa chính/khóa ngoại của Prisma, migration `20261109120000_add_schema_constraints` bổ sung các ràng buộc `CHECK` trực tiếp trong PostgreSQL (được kiểm thử tại `tests/prisma/schema-constraints.spec.ts`):

- Giá, tồn kho, phụ thu, điểm thưởng, số lượt dùng không âm (`>= 0`).
- Số lượng dòng món dương (`qty > 0`).
- Ràng buộc `Restrict` trên `OrderItem.productId`, `OrderItemTopping.toppingId`, `Payment.orderId` để không mất lịch sử đơn hàng và chứng từ thanh toán.
