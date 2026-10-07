# Database migrations

Database: SQL Server, `CouplesClothingDB_Reviewed`.

## Which script to run

| Situation | Run |
|---|---|
| **New installation** (empty server) | `database/LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` only. It already contains every change below. |
| **Existing database** created with an older version of the schema | The migrations below, in order, that have not been applied yet. |

Every migration is **idempotent**: running it again on a database that already has the change does nothing harmful.
Always **back up the database** before running a migration on real data.

## Migrations

| File | What it does |
|---|---|
| `001_product_images_is_active.sql` | Adds `product_images.is_active` so admins hide wrong images instead of deleting them. |
| `003_love_reward.sql` | Love Reward: `couples.invited_partner_customer_id` + `invited_at` (partner invitation of a pending couple), `milestones.voucher_valid_days` / `reward_points` / `updated_at` with checks and one active milestone per number of days (`UX_milestones_required_days_active`), `vouchers.is_public` (`LOVE10`, `FREESHIP` become public), indexes on `customer_vouchers` and `couples`. |
| `002_custom_couple.sql` | Custom Couple T-shirt v2: splits `custom_requests` into `custom_requests` + `custom_request_items` (max 2 shirts), adds `custom_request_histories`, `custom_fee_rules` (with the 5 default fees), `notifications`, `invoice_details.custom_request_item_id`, statuses `cancelled`/`expired`, and moves old one-shirt rows into `custom_request_items`. Also contains step 001. |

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

### Notes on 003

- Nothing is dropped or renamed. Rows that break a new rule are reported with a WARNING and the related constraint is
  skipped (the rest of the script still runs): voucher milestones without `voucher_id`, points milestones without
  `reward_points`, several active milestones with the same `required_days`. Fix them and run the script again.
- `LOVE10` / `FREESHIP` are made public only in the run that creates `vouchers.is_public`, so a later admin change is
  not overwritten by a re-run. Existing voucher milestones get `voucher_valid_days = 30` (the old fixed validity).

## Demo data (optional)

`database/seed_custom_demo.sql` adds demo products, a couple and custom requests in every status.
It only inserts missing rows and can be run more than once. Do not run it on production data.

`database/seed_love_reward_demo.sql` (after 003) adds the milestone vouchers `LOVE100`, `LOVE365`, `LOVE500`, `LOVE1000`,
six milestones (100 / 200 points / 365 / 500 / 730 gift / 1000 days), makes `LOVE10` / `FREESHIP` public and valid
until end of 2027, and three customers without a couple to try invitations. Also safe to run more than once.

`backend/src/main/resources/data.sql` runs at every backend start with the dev profile
(`spring.sql.init.mode: always`); it was not changed for Love Reward.

## How to run (SSMS or sqlcmd)

```bash
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -i database/migrations/002_custom_couple.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -i database/seed_custom_demo.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -i database/migrations/003_love_reward.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -i database/seed_love_reward_demo.sql
```

The scripts are UTF-8 without BOM. With sqlcmd always pass `-f 65001`, otherwise Vietnamese text (fee rule names,
demo products) is read in the Windows code page and stored garbled. SSMS reads UTF-8 files correctly.
