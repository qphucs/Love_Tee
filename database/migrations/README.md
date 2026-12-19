# Database migrations

Database: SQL Server, `CouplesClothingDB_Reviewed`.

## Which script to run

| Situation | Run |
|---|---|
| **New installation** (empty server) | `database/LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` only. It already contains every change below (structure v22). |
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
| `006_single_store.sql` | One shop, one stock. New tables `store_settings` (exactly one row: name, phone, email, address, receipt footer, filled from the first active store that is not a warehouse) and `inventories` (one stock row per variant = the sum of every `store_inventories` row of that variant; shelf of the warehouse, else of the first row). `store_id` dropped from `staff_profiles`, `pos_shifts`, `invoices`, `stock_documents`, `stock_movements` with their foreign keys, indexes and defaults (names looked up in `sys.*`); indexes `IX_invoices_created`, `IX_stock_documents_created`, `IX_stock_movements_variant`; `store_inventories` and `stores` dropped. Ends with the stock invariant per variant. |
| `007_my_account.sql` | "Tài khoản của tôi". `customer_profiles.avatar_url` and `love_id` (ID LoveTee `LT-` + 6 characters without 0 / O / 1 / I / L, random from `CRYPT_GEN_RANDOM`, `UX_customer_profiles_love_id`, `CK_customer_profiles_love_id`), table `love_id_changes`, `accounts.password_changed_at`; `customer_addresses`: `province_code`, `province_name`, `ward_name`, `label` (home / office / other) + `label_name`, `is_active`, `updated_at`, the former `province_id` / `district_id` / `ward_code` become NULL-able (old rows kept, shown "Cần cập nhật"), at most one active default per customer (`UX_customer_addresses_default`; extra defaults of old data are cleared, the newest is kept). Gives an ID LoveTee to every customer with an account. |
| `008_wallet.sql` | Ví LoveTee (demo, ready for SePay). `customer_profiles.wallet_balance` (DECIMAL(15,2), `CK_customer_profiles_wallet_balance` >= 0); `wallet_transactions` (the ledger: signed `amount`, `balance_after`, type topup / withdraw / withdraw_reversal / payment_out / payment_reversal / refund_in / admin_adjust, reference invoice / topup / withdrawal / adjust); `customer_bank_accounts` (holder IN HOA KHÔNG DẤU, status pending_verification / verified / rejected, soft delete, one bank + number once and one default per customer); `wallet_topups` (`topup_code` LTNAP + 6 digits computed PERSISTED, 30-minute orders, `late_payment`, unique provider transaction id); `wallet_withdrawals` (`withdrawal_code` LTRUT + 6 digits, bank snapshot, fee, transfer reference, who processed it); `payment_webhook_events` (every incoming transfer once: `UX_payment_webhook_events_transaction`); `CK_payment_transactions_method` + `wallet`; `CK_notifications_type` + `wallet`, `CK_notifications_ref_type` + `wallet_topup` / `wallet_withdrawal`; `store_settings.bank_code` / `bank_name` / `bank_account_number` / `bank_account_holder` (account receiving top-ups). Stops without changing anything when the database is not v7. |
| `009_custom_inquiry.sql` | Simple custom form ("Gửi ý tưởng áo custom"). `custom_samples` ("Mẫu khách đã làm", hidden not deleted); `custom_inquiries` (`inquiry_code` LTC + 6 digits computed PERSISTED, quick choices single / couple / group + `group_size` 3–500, sizes, colour, style print_text / print_image / embroidery / unsure, `needed_by`, description, note, contact phone + Zalo, sample snapshot, status pending / accepted / cancelled with `cancel_reason`, who processed it, `client_token` unique per customer so one form sent twice creates one inquiry); `custom_inquiry_images` (private files, outside `/uploads/**`); `CK_notifications_type` + `custom_inquiry_submitted` / `custom_inquiry_accepted` / `custom_inquiry_cancelled`, `CK_notifications_ref_type` + `custom_inquiry`. The former custom tables are not touched. Stops without changing anything when the database is not v8. |
| `010_size_color_catalog.sql` | Size and colour lists ("Size & màu sắc" of Quản lý sản phẩm). `product_sizes` (name up to 10 characters, unique) and `product_colors` (name, colour code `#RRGGBB` the shop shows as a swatch, unique), both with `display_order` and `is_active` (never deleted: off = hidden from the product form). Filled with S, M, L, XL, XXL, Free and Trắng, Đen, Hồng, Đỏ, Xanh, Vàng, then with every size / colour a product variant already uses (known colour names get their code, the others a grey the admin can fix). `product_variants` is not touched: it keeps the size and colour as text. Stops without changing anything when the database is not v9. |
| `011_invoice_completed_at.sql` | Revenue dated by completion. `invoices.completed_at` (online: the "completed" status change; POS: the sale) + `IX_invoices_completed`; filled for invoices already completed or refunded from their "completed" status history, else their creation time. The admin dashboard counts revenue on this date (an order placed on the 27th and delivered on the 30th is revenue of the 30th). Stops without changing anything when the database is not v10. |
| `012_pos_transfer.sql` | QR bank transfer at the counter. `pos_transfer_requests` (`transfer_code` LTQ + 6 digits computed PERSISTED, amount, status pending / paid / mismatch / used / expired, provider transaction, `invoice_id` unique: one paid transfer pays one counter invoice) + `payment_webhook_events.pos_transfer_id`. The payment webhook of the wallet routes transfers naming an LTQ code to the counter. Stops without changing anything when the database is not v11. |
| `013_cost_price.sql` | Purchase price and cost. `stock_movements.unit_cost` (giá nhập of each receipt line, required from now on) + `product_variants.cost_price` (giá vốn = weighted average of the purchases). A sale price below the cost is refused unless the admin confirms. Stops without changing anything when the database is not v12. |
| `014_couple_greetings.sql` | "Lịch kỷ niệm". `couple_greetings` (couple, moment name and love day, message, optional `customer_voucher_id`, sender, `sent_at`): the shop greets a couple once per coming moment (Love Milestone or whole year together), both members get a notification and optionally a voucher shared by the couple. Stops without changing anything when the database is not v13. |
| `015_pos_returns.sql` | Returns and exchanges at the counter. `pos_returns` (TH000001: invoice, shift, staff, `returned_value`, `refund_amount` + `refund_method` cash / bank_transfer, `exchange_invoice_id`, reason) + `pos_return_lines`; stock movement type `pos_return`, payment method `exchange`. Within 7 days of a counter sale. Stops without changing anything when the database is not v14. |
| `016_stock_export.sql` | "Phiếu xuất hàng" of Quản lý xuất nhập tồn (renumbered from 011). `stock_documents.document_type` + `export` (`CK_stock_documents_type`), `stock_movements.type` + `export` (`CK_stock_movements_type`), and `document_code` (computed, dropped and created again) gets the prefix `PX` next to PN / PK / PH; the codes of the existing documents do not change. No table is added: the report reads the stock ledger. Stops without changing anything when the database is not v10. |
| `017_payment_hold_and_stock_guard.sql` | Payment hold of online orders (renumbered from 012). `invoices.payment_expires_at` (+ `IX_invoices_payment_expiry`): until when an order waiting for a bank transfer keeps its goods; orders waiting today get 2 hours. `UX_stock_movements_once`: one `online_sale` / `pos_sale` / `cancel_restore` movement per invoice and SKU. Stops without changing anything when the database is not v11 or the ledger already holds a duplicate (query 5 of `checks/stock_invariant.sql` lists them). |
| `018_product_name_unique.sql` | Unique product names. `dbo.fn_product_name_key` (no spaces around, single spaces inside, lower case), `products.product_name_key` (computed PERSISTED) and `UX_products_name_key`; discontinued products count. `product_variants.barcode` is used by the POS scanner. Stops without adding the column when two products already share a name (the message lists them) or when the database is not v17. |
| `019_stock_declared_and_color_images.sql` | `stock_documents.declared_quantity` ("Tổng số lượng nhập" of a receipt; the backend requires its lines to add up to it) and `product_images.color_id` (NULL = main image, otherwise one colour; foreign key to `product_colors`, `IX_product_images_product_color`). Stops without changing anything when the database is not v18. |
| `020_buy_as_pair.sql` | Buy a product as a pair. `products.allow_pair`, `products.pair_price` (NULL = 2 x `price_base`, `CK_products_pair_price`), `cart_items.pair_group_id` (`IX_cart_items_pair_group`) and `invoice_details.pair_group_id`. The former set tables and `bundle_id` columns are not touched, nothing uses them any more. Stops without changing anything when the database is not v19. |
| `021_pos_without_shifts.sql` | Selling at the counter without cash-desk shifts: `pos_returns.shift_id` becomes NULL-able (`IX_pos_returns_shift` and `FK_pos_returns_shift` dropped and created again). New counter invoices and returns have no shift; `pos_shifts` and the shift of older invoices and returns are kept. `card_pos` stays in `CK_payment_transactions_method` for older invoices (the backend refuses it for new ones). Stops without changing anything when the database is not v20. |
| `024_admin_confirms_online_orders.sql` | Online orders: only the admin confirms (the stock is taken then) and cancels; no more "processing" step (orders in it become `confirmed`); `invoices.confirm_reminded_at` marks the one reminder sent to the admins after 24 hours of waiting. Nothing is deleted. |
| `023_single_items_only.sql` | Every product is bought one by one ("Mua cặp" removed). The lines of a pair still in a cart become ordinary lines (one line per customer and variant, quantities added). Data only; `allow_pair`, `pair_price` and `invoice_details.pair_group_id` keep their values but are no longer read (older orders keep their prices). |
| `022_couple_profile.sql` | Couple profile: `couples.couple_photo_url` (one shared photo). `anniversary_date` holds the relationship start date the customers choose and is only shown on the profile; love days, milestones and their vouchers still count from `paired_at` (both accepted). |
| `025_shipping_distance.sql` | Shipping fee by driving distance: `invoices.shipping_distance_m`, `shipping_duration_s`, `shipping_source` (goong / osrm / estimate). |
| `026_pair_and_sale_price.sql` | "Áo đơn" / "Áo cặp" and product sale prices. `products.sale_price` (+ `sale_starts_at` / `sale_ends_at`), `products.allow_pair` / `pair_price` used again as "mở bán áo cặp" / sale price of a pair (+ `pair_sale_starts_at` / `pair_sale_ends_at`), checks `CK_products_sale_price` (under `price_base`), `CK_products_pair_price` (under 2 x `price_base`) and the two windows; `invoice_details.original_unit_price`. Values left by the retired "Mua cặp" are reset once. Stops without changing anything when the database is not v25. |
| `027_card_flip_minigame.sql` | Lật thẻ nhận voucher. Adds `card_flip_plays` only (one free flip per customer per Vietnam calendar day, unique customer/date key; the prize is a private single-use voucher created in the same transaction). Rerunnable; creates no vouchers in advance. |
| `028_promotions.sql` | Chương trình giảm giá. `promotions` (`promotion_code` KM + 6 digits computed PERSISTED, name, `discount_percent` 1–90, window `[starts_at, ends_at)`, `is_active`) and `promotion_products`; the price before vouchers = original x (100 - percent) / 100 rounded to 1.000 ₫, a product is in at most one enabled campaign at a time (checked by the backend). Products that had a `sale_price` become campaigns "Giảm giá chuyển từ sản phẩm" and `sale_price` / `sale_starts_at` / `sale_ends_at` are cleared (kept, unused). Stops without changing anything when the database is not v27. |
| `029_voucher_groups_and_gifts.sql` | Voucher groups and gift items. `products.is_gift` (gift item at 0 ₫, hidden from shop / cart / POS sale list / campaigns, stock and receipts as usual); `vouchers.channel` (`all` / `online` / `pos`, free shipping online only), `vouchers.first_order_only`, `vouchers.gift_variant_id` + `gift_quantity` 1–5 (required for gift vouchers); `invoice_details.is_gift` (0 ₫ gift line). Free-shipping and gift vouchers get `discount_value` 0; a gift voucher without gift is switched off. Stops without changing anything when the database is not v28. |
| `030_claw_machine.sql` | Mini game "Gắp gấu" replaces the card flip, table `card_flip_plays` kept. `play_no` 1–3 (three free plays per customer per Vietnam day, unique customer + day + play_no), `prize_type` `voucher` / `gift` / `miss`; `customer_voucher_id` is NULL for a miss (unique when present). Old rows become play 1, prize `voucher`. Stops without changing anything when the database is not v29. |
| `031_pos_sale_holds.sql` | Bảng `pos_sale_holds`: đơn POS giữ 30 phút lưu trên server (theo nhân viên và mã đơn); quá hạn thì không thanh toán được cho đến khi gia hạn. Đơn đã thanh toán hoặc xóa thì đóng hold. Chỉ thêm bảng, không đổi dữ liệu cũ. |
| `032_transfer_resolution.sql` | Xử lý chuyển khoản lạc: `payment_webhook_events` thêm `invoice_id` (đơn mà nội dung CK nhắc tới) và cách admin xử lý `resolution` (wallet = cộng vào ví khách, bank = đã chuyển trả có mã GD, note = chỉ ghi nhận), khách nhận, mã GD chuyển trả (mỗi mã một lần, `UX_payment_webhook_events_resolution_reference`), ghi chú, người và lúc xử lý. Không đổi dữ liệu cũ. |
| `033_invoice_refunds.sql` | Phiếu hoàn tiền của đơn online `invoice_refunds` (`refund_code` LTHT + 6 số): hoàn vào Ví LoveTee (xong ngay) hoặc chuyển khoản về tài khoản đã xác minh của khách (bản chụp tài khoản, `pending` tới khi admin nhập mã GD; mỗi mã GD dùng một lần, `UX_invoice_refunds_reference`). Khách huỷ đơn đã chuyển khoản tự chọn nơi nhận tiền. Không đổi dữ liệu cũ. |
| `034_online_returns.sql` | Trả hàng đơn online theo từng món: `pos_returns` thêm `shipping_refund`, `shop_fault`, `refund_id`, cách hoàn `wallet` |
| `035_withdrawal_reference_unique.sql` | Mã giao dịch rút ví không được trùng |
| `036_return_requests.sql` | Khách gửi yêu cầu trả hàng đơn online (kèm ảnh khi lỗi do shop) |
| `037_counter_returns_schedule.sql` | Đổi/trả tại quầy cần admin duyệt (cả đơn online), hoàn tiền mặt; lịch làm theo ca mẫu, ca bán hàng gắn lịch, bảng công và lương giờ |
| `038_review_images.sql` | Đánh giá sản phẩm kèm tối đa 5 ảnh (bảng review_images), reviews.updated_at (lần sửa gần nhất) |
| `039_google_login_and_mail.sql` | Đăng nhập Google (accounts.google_sub, accounts.has_password) và mail thiệp cảm ơn (invoices.thank_you_mail_sent_at, chống gửi trùng) |
| `040_pos_cash_movements.sql` | Thu / chi tiền mặt trong ca bán tại quầy (bảng pos_cash_movements): tiền mặt phải có khi chốt ca cộng thu, trừ chi |
| `041_merge_minigame_vouchers.sql` | Gộp voucher gắp gấu: mỗi giải một voucher mẫu riêng tư (GAPGAU-10K/20K/50K, GAPGAU-QUA-<variant>), ví khách và hoá đơn chuyển sang voucher mẫu, xoá các mã GAP- cũ |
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

### Notes on 006

- **Close every POS shift first.** While a shift is open (`pos_shifts.closed_at IS NULL`) the script stops at step 0
  with an error that lists the shifts and changes nothing. Once the database is single-store, running it again never
  stops there.
- **Totals are compared before anything is dropped**: total units, number of variants and the quantity of every
  variant in `inventories` must equal the sums of `store_inventories`, otherwise the transaction is rolled back with an
  error and `store_inventories` is kept.
- Codes (PN / PK / PH, invoice codes) and history rows are kept. `stock_movements.qty_after` of the rows written before
  the migration keeps the quantity of their former place (history is not rewritten); the invariant
  `inventories.stock_quantity = SUM(change_qty)` holds per variant. Query [3] of `checks/stock_invariant.sql` can list
  a SKU that was stocked in several places and has not moved since; its next movement fixes it.
- Old POS receipts printed again show the shop information of `store_settings` (the store of the sale is not stored
  any more). Edit it in /admin/settings > Thông tin cửa hàng.
- The backend of this version needs structure v6: run 006 before starting it.

### Notes on 007

- Nothing is removed; old addresses keep their former codes and stay usable as text until the customer updates them
  (the order page asks for the new province / ward before using such an address; past orders keep their snapshot).
- The ID LoveTee is never derived from `customer_code` (sequential, easy to guess). Customers created later get one
  from the backend (sign-up, admin profiles, and at startup for any online customer still without one).
- The backend of this version needs structure v7: run 007 before starting it.

### Notes on 008

- Only adds: every wallet starts at 0, so `checks/wallet_invariant.sql` returns 0 rows right after the migration.
- `customer_profiles.wallet_balance` is changed only by the backend's WalletService (row lock + one ledger row per
  change, in the same transaction). Never update it by hand: correct a wallet with "Điều chỉnh" (admin, reason required),
  which writes the ledger row too.
- Top-ups stay closed until the admin enters the receiving bank account (Cài đặt > Thông tin cửa hàng). The payment
  provider is chosen by `app.payment.provider` (demo by default; sepay is a skeleton whose webhook answers 501 until it
  is integrated); its keys come only from environment variables.
- The backend of this version needs structure v8: run 008 before starting it.

### Notes on 009

- Only adds tables and widens two notification checks; the former custom flow (`custom_requests` …) keeps its data.
- Reference images are written to `lovetee.custom-inquiry.private-upload-dir` (default `private-uploads`), which is
  not served at `/uploads/**`: back this folder up together with the database.
- The backend of this version needs structure v9: run 009 before starting it.

### Notes on 010

- Adds two tables only; products and variants keep their data. A name cannot be renamed after it is created (it is in the
  SKU of the variants); the admin can change a colour's code and the position, and turn an entry off.
- The backend of this version needs structure v10: run 010 before starting it, otherwise the product form cannot load the
  lists and the shop cannot read the colour codes.

### Notes on 011

- Changes two check constraints and the computed column `document_code` of `stock_documents` (dropped and added again, with its unique index); data is not touched.
- The backend of this version needs structure v11: run 011 before starting it, otherwise a "Phiếu xuất kho" cannot be saved (the database refuses the type).

### Notes on 012

- Adds a nullable column, a filtered index and a unique filtered index; no data is changed except the 2-hour deadline given once to the online orders that wait for a transfer when the script runs.
- The backend of this version needs structure v12: run 012 before starting it (it reads and writes `payment_expires_at`).
- Hold time: `lovetee.order.payment-hold-minutes` (default 120); the job runs every `lovetee.order.expiry-check-ms` (default 60000).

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
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/006_single_store.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/007_my_account.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/008_wallet.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/009_custom_inquiry.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/010_size_color_catalog.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/011_invoice_completed_at.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/012_pos_transfer.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/013_cost_price.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/014_couple_greetings.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/015_pos_returns.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/016_stock_export.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -b -i database/migrations/017_payment_hold_and_stock_guard.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -d CouplesClothingDB_Reviewed -i database/checks/stock_invariant.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -d CouplesClothingDB_Reviewed -i database/checks/wallet_invariant.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -i database/seed_custom_demo.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -i database/seed_love_day_reset.sql
```

The scripts are UTF-8 without BOM. With sqlcmd always pass `-f 65001`, otherwise Vietnamese text is read in the
Windows code page and stored garbled, and `-I` (QUOTED_IDENTIFIER ON), required by the filtered indexes and the
indexed computed columns.
SSMS reads UTF-8 files correctly and has QUOTED_IDENTIFIER ON by default.
