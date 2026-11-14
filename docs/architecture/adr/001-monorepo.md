# ADR 001: Monorepo npm workspaces với hai workspace `apps/web` và `apps/api`

- **Mã định danh:** ADR-001
- **Trạng thái:** Accepted (Amended — đã chuẩn hóa thư mục sang `apps/web` và `apps/api` khớp Assignment 2 §4.1)
- **Ngày quyết định:** 2026-11-05 (Cập nhật chuẩn hóa cấu trúc `apps/*`)
- **Người đề xuất:** Hoàng Tịnh (DevOps / Architect)
- **Phạm vi ảnh hưởng:** Toàn repo (`package.json`, `apps/web/`, `apps/api/`, `tests/`, `docs/`, `.github/workflows/`)

---

## 1. Bối cảnh (Context)

BrewLite gồm một PWA Next.js (`@brewlite/frontend`) và một API NestJS (`@brewlite/backend`), cùng chia sẻ phiên bản Node, quy ước commit, Prettier, Husky/lint-staged và pipeline CI/CD. Nhóm phải chạy được toàn hệ thống bằng **một lệnh** (`docker compose up --build`) và tuân thủ cấu trúc gợi ý `apps/web`, `apps/api` của Assignment 2 §4.1.

Các phương án cân nhắc:

1. **Hai repo riêng** (`brewlite-web`, `brewlite-api`).
2. **Monorepo npm workspaces** với `apps/web/`, `apps/api/` và thư mục `tests/` dùng chung — không dùng thêm Turborepo/Nx để giữ cấu hình gọn nhẹ.

---

## 2. Quyết định (Decision)

**Sử dụng monorepo npm workspaces với hai workspace `apps/web` (`@brewlite/frontend`) và `apps/api` (`@brewlite/backend`), kèm thư mục `tests/` ở gốc cho Jest unit/integration/e2e.**

| Hạng mục         | Quyết định                                                                                            |
| ---------------- | ----------------------------------------------------------------------------------------------------- |
| Package manager  | npm (Node 20+/22+), dùng `workspaces: ["apps/web", "apps/api"]` ở `package.json` gốc                  |
| Cấu trúc         | `apps/web/` (Next.js 15), `apps/api/` (NestJS 11 + Prisma), `tests/`, `docs/`, `scripts/`, `.github/` |
| Lockfile         | Một `package-lock.json` duy nhất ở gốc                                                                |
| Script điều phối | `npm run dev`, `build`, `test`, `lint`, `db:*` ở gốc gọi `--workspace`                                |
| CI/CD            | `.github/workflows/ci.yml` và `cd.yml` đặt `working-directory: apps/api` và `apps/web`                |
| Không dùng       | Turborepo, Nx, pnpm, Yarn PnP                                                                         |

> **Lịch sử cập nhật:** Giai đoạn Sprint 1–3 ban đầu repo dùng tên phẳng `frontend/` và `backend/`; sau đó nhóm đã thực hiện migrate đồng bộ sang `apps/web/` và `apps/api/` cùng toàn bộ `docker-compose.yml`, `ci.yml`, `cd.yml` và `package.json` để khớp 100% chuẩn Assignment 2 §4.1.

---

## 3. Hệ quả (Consequences)

### 3.1. Điểm tích cực (Pros)

- **Một lệnh cho toàn hệ thống:** `npm run build`, `npm run test`, `npm run lint` kiểm tra cả hai phía.
- **Khớp chuẩn Assignment 2:** Người chấm dễ định vị mã nguồn (`apps/web`, `apps/api`, `tests`, `docs`).
- **Chia sẻ phiên bản & đồng bộ xuyên tầng:** Một `package-lock.json` gốc, sửa API contract và FE client trong cùng một PR.
- **CI/Docker gọn:** Một workflow CI chạy song song job `backend` (`apps/api`) và `frontend` (`apps/web`); `docker-compose.yml` build trực tiếp từ `./apps/api` và `./apps/web`.

### 3.2. Đánh đổi (Cons & Mitigations)

| Đánh đổi                                                         | Giảm thiểu                                                                                       |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `npm ci` ở gốc cài cả hai bộ dependency                          | Bật cache `actions/setup-node` với `cache-dependency-path: package-lock.json`                    |
| Không có shared types package giữa FE và BE                      | Giữ ranh giới rõ bằng hợp đồng HTTP (`docs/api-contract.md` + `apps/web/src/lib/types.ts`)       |
| Đổi đường dẫn thư mục yêu cầu cập nhật đồng bộ tài liệu & script | Đã rà soát và cập nhật đồng bộ `docker-compose.yml`, `ci.yml`, `cd.yml`, `package.json`, `docs/` |

---

## 4. Tham chiếu

- `package.json` (gốc) — `workspaces: ["apps/web", "apps/api"]` và các script điều phối.
- `.github/workflows/ci.yml`, `.github/workflows/cd.yml` — `working-directory: apps/api` / `apps/web`.
- `docker-compose.yml` — `build: ./apps/api`, `build: ./apps/web`.
- ADR-002 (PostgreSQL + Prisma), ADR-003 (State machine & idempotency), ADR-004 (JWT), ADR-005 (Orders idempotency).
