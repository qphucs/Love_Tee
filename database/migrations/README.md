# Database migrations

Database: SQL Server, `CouplesClothingDB_Reviewed`.

## Which script to run

| Situation | Run |
|---|---|
| **New installation** (empty server) | `database/LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` only. It already contains every change below (structure v5). |
| **Existing database** created with an older version of the schema | The migrations below, in order, that have not been applied yet. |

Every migration is **idempotent**: running it again on a database that already has the change does nothing harmful.
Always **back up the database** before running a migration on real data.

## Migrations (in this order)

| File | What it does |
|---|---|
| `001_product_images_is_active.sql` | Adds `product_images.is_active` so admins hide wrong images instead of deleting them. |
| `002_custom_couple.sql` | Custom Couple T-shirt v2: splits `custom_requests` into `custom_requests` + `custom_request_items` (max 2 shirts), adds `custom_request_histories`, `custom_fee_rules` (with the 5 default fees), `notifications`, `invoice_details.custom_request_item_id`, statuses `cancelled`/`expired`, and moves old one-shirt rows into `custom_request_items`. Also contains step 001. |
| `003_love_day.sql` | Love Day: `couples.invited_phone` / `invited_customer_id` / `invite_expires_at` / `paired_at` / `ended_at`, statuses `pending`, `active`, `declined`, `cancelled`, `expired`, `archived`, `CK_couples_active_paired`, indexes `(owner_customer_id, status)`, `(partner_customer_id, status)`, `(invited_customer_id, status)`; `milestones.reward_points` / `created_at` / `updated_at` with `CK_milestones_reward_points`, `CK_milestones_reward_config` (voucher needs `voucher_id`, points need `reward_points`) and one active milestone per number of days (`UX_milestones_required_days_active`); `couple_milestone_rewards.fulfilled_at` (gift handed over); `vouchers.is_public` (`LOVE10`, `FREESHIP` become public); indexes on `customer_vouchers`. |
| `004_roles.sql` | Three roles: `accounts.role` data manager → admin, pos_staff → staff, then `CK_accounts_role` = (customer, admin, staff); `stock_movements` (stock ledger: import, adjust, pos_sale, online_sale, cancel_restore, one row per change of `store_inventories.stock_quantity`) with an opening balance for existing stock; `UX_pos_shifts_staff_open` (one open POS shift per staff member). Staff accounts without a staff profile or a store are reported (WARNING). |
| `005_admin_crud.sql` | Admin CRUD, soft delete only. Generated codes as PERSISTED computed columns: `categories.category_code` (DM0001), `products.product_code` (SP000001), `stock_documents.document_code` (PN / PK / PH + 6 digits); `categories.image_url` / `created_at` / `updated_at`; `stores.created_at` / `updated_at` and `UX_stores_active_warehouse` (at most one active warehouse); table `stock_documents` (stock receipts, stocktakes, disposals) and `stock_movements.document_id`; stock movement types `dispose` and `discontinue`; `milestones.milestone_code` (CM001). |

### Notes on 002

- Old rows that cannot be moved (no variant, or no text and no image) stop the script **before** any old column is dropped.
  Find them with:
  ```sql
  SELECT * FROM dbo.custom_requests cr
  WHERE NOT EXISTS (SELECT 1 FROM dbo.custom_request_items i
                    WHERE i.custom_request_id = cr.custom_request_id);
  ```
  Fix or remove those rows, then run the script again.
- DDL is split into `GO` batches, so the script relies on `SET XACT_ABORT ON`, a check before every change
  and the safety stop above instead of one big transaction.

### Notes on 005

- The system uses **soft delete**: nothing is ever deleted. "Xoá" a product is "Ngừng kinh doanh": the product and its
  variants are turned off and their whole stock goes to 0 with one `discontinue` movement per stock row.
- Codes are computed by SQL Server from the primary key: they cannot be typed, changed or reused. Store codes are a
  normal column (older stores keep ST-HN-01...); the backend gives new stores CH + id (CH004).
- `UX_stores_active_warehouse` is skipped with a WARNING when several warehouses are active: turn the extra ones off and
  run the script again. The backend also refuses to turn off or demote the last active warehouse.
- Existing categories have no image (`image_url` NULL); every new category needs one. Add images in /admin/categories.
- After the migration check the stock ledger with `database/checks/stock_invariant.sql` (expected: 0 rows everywhere).

### Notes on 004

- Data first, constraint after: the role values are converted before `CK_accounts_role` is recreated, so the script never
  fails on existing rows. Tokens issued with the old roles are refused by the backend (401): users sign in again.
- `stock_movements` is the only table added. `UX_pos_shifts_staff_open` is an index on an existing table: it is the
  database guard of "one open shift per staff member" (a double click on "Mở ca" cannot open two shifts).
- Opening balance: every stock row (> 0) without a movement gets one `import` row "Số dư đầu kỳ" by the first admin,
  so the history of every SKU starts from its current quantity.

### Notes on 003

- Nothing is dropped or renamed. Existing active couples get `paired_at = anniversary_date 00:00:00` (the old data only
  knew the date). Rows that break a new rule are reported with a WARNING and the related constraint is skipped (the rest
  of the script still runs): active couples without `paired_at`, voucher milestones without `voucher_id`, points
  milestones without `reward_points`, several active milestones with the same `required_days`. Fix them and run the
  script again.
- `LOVE10` / `FREESHIP` are made public only in the run that creates `vouchers.is_public`, so a later admin change is
  not overwritten by a re-run.
- All Love Day times are Vietnam time (`Asia/Ho_Chi_Minh`): the backend JVM runs in that zone and the API sends them
  with the offset, e.g. `2026-10-08T09:13:05+07:00`.

## Demo data (optional)

`backend/src/main/resources/data.sql` runs at every backend start with the dev profile (`spring.sql.init.mode: always`).
Every row is inserted only when missing, so restarts never duplicate data. The Love Day part (vouchers `LOVE100`,
`LOVE365`, `LOVE500`, `LOVE1000`, the 6 milestones, the couples "Anh & Hiền", "Tuấn & Vy" and the invitation
"Minh & Lan", 5 demo customers) runs only on a v3 database (it checks the new columns first). The "Anh & Hiền" row of the
old seed (active, no milestone reward and no point log yet) is corrected once in place (paired 01/01/2023 20:15:30,
6 milestones, points = point logs); a couple that already has Love Day data is never touched.

`database/seed_love_day_reset.sql` (after 003, **demo / test databases only**) deletes the Love Day data of the demo
customers and seeds it again: "Tuấn & Vy" is again 3 minutes before their 100th day and "Minh & Lan" is a fresh 7-day
invitation. Invoices and custom requests are kept.

`database/seed_custom_demo.sql` adds demo products, the couple "Anh & Hải" (other customers than "Anh & Hiền") and
custom requests in every status. It only inserts missing rows and can be run more than once.

## How to run (SSMS or sqlcmd)

```bash
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -i database/migrations/002_custom_couple.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -i database/migrations/003_love_day.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -i database/migrations/004_roles.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -i database/migrations/005_admin_crud.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -d CouplesClothingDB_Reviewed -i database/checks/stock_invariant.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -i database/seed_custom_demo.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -i database/seed_love_day_reset.sql
```

The scripts are UTF-8 without BOM. With sqlcmd always pass `-f 65001`, otherwise Vietnamese text is read in the
Windows code page and stored garbled, and `-I` (QUOTED_IDENTIFIER ON), required by the filtered indexes and the
indexed computed columns.
SSMS reads UTF-8 files correctly and has QUOTED_IDENTIFIER ON by default.
