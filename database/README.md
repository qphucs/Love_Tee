1. Mo SQL Server Management Studio.
2. Chay file LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql.
3. Database mac dinh: CouplesClothingDB_Reviewed.
4. Neu muon dung ten chinh thuc, doi CouplesClothingDB_Reviewed thanh CouplesClothingDB.

Migrations (chay theo thu tu tren database da tao truoc do):
- migrations/001_product_images_is_active.sql: them cot product_images.is_active (an anh thay vi xoa cung).
- migrations/002_custom_couple.sql: Custom Couple T-shirt (custom_request_items, custom_request_histories, custom_fee_rules, notifications).
- migrations/003_love_day.sql: Love Day (couples.invited_phone / invited_customer_id / invite_expires_at / paired_at / ended_at,
  6 trang thai cap doi, milestones.reward_points / created_at / updated_at + rang buoc, couple_milestone_rewards.fulfilled_at,
  vouchers.is_public, cac index).
- migrations/004_roles.sql: 3 vai tro customer / staff / admin (manager -> admin, pos_staff -> staff), bang stock_movements
  (so kho), moi nhan vien chi 1 ca POS dang mo.
- migrations/005_admin_crud.sql: ma tu sinh (category_code DM0001, product_code SP000001, ma phieu kho PN/PK/PH),
  anh danh muc, bang stock_documents (phieu nhap / kiem ke / xuat huy), loai so kho dispose + discontinue,
  chi 1 kho tong dang hoat dong, milestone_code (CM001). He thong dung xoa mem (khong xoa cung du lieu nao).
Chi tiet va lenh chay: migrations/README.md. Cai moi thi chi can chay LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql (da la v5).

Kiem tra (chi doc, khong sua gi):
- checks/stock_invariant.sql: ton kho = tong so kho cho moi (cua hang, SKU); ket qua dung la 0 dong.
So do: LoveTee_ERD_dbdiagram_Format.dbml (dan vao dbdiagram.io) va ERD_Love_Tee.html.

Du lieu demo (tuy chon, chay tay, khong chay tren du lieu that):
- seed_custom_demo.sql: san pham custom, cap "Anh & Hai", yeu cau custom moi trang thai.
- seed_love_day_reset.sql: xoa va seed lai du lieu Love Day cua khach demo (cap "Anh & Hien", "Tuan & Vy" sap dat moc 100 ngay,
  loi moi "Minh & Lan"). Backend data.sql cung tu seed cac du lieu nay neu chua co (mat khau 123456).
