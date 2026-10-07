1. Mo SQL Server Management Studio.
2. Chay file LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql.
3. Database mac dinh: CouplesClothingDB_Reviewed.
4. Neu muon dung ten chinh thuc, doi CouplesClothingDB_Reviewed thanh CouplesClothingDB.

Migrations (chay theo thu tu tren database da tao truoc do):
- migrations/001_product_images_is_active.sql: them cot product_images.is_active (an anh thay vi xoa cung).
- migrations/002_custom_couple.sql: Custom Couple T-shirt (custom_request_items, custom_request_histories, custom_fee_rules, notifications).
- migrations/003_love_reward.sql: Love Reward (couples.invited_partner_customer_id / invited_at, milestones.voucher_valid_days /
  reward_points / updated_at + rang buoc, vouchers.is_public, index customer_vouchers).
Chi tiet va lenh chay: migrations/README.md. Cai moi thi chi can chay LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql (da la v3).

Du lieu demo (tuy chon, chay tay, khong chay tren du lieu that):
- seed_custom_demo.sql: san pham custom, yeu cau custom moi trang thai.
- seed_love_reward_demo.sql: voucher LOVE100/365/500/1000, 6 cot moc (100/200/365/500/730/1000 ngay),
  3 khach chua co cap doi de thu loi moi (love.minh / love.lan / love.khoa @lovetee.demo, mat khau 123456).
