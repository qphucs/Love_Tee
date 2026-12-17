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
- migrations/006_single_store.sql: 1 cua hang, 1 kho. Bang store_settings (thong tin cua hang, 1 dong) va inventories
  (1 dong ton moi bien the = tong ton cua moi noi cu); bo store_id o staff_profiles, pos_shifts, invoices, stock_documents,
  stock_movements; xoa bang store_inventories va stores. Dung lai (khong doi gi) neu con ca POS dang mo.
- migrations/007_my_account.sql: "Tai khoan cua toi". customer_profiles.avatar_url va love_id (ID LoveTee "LT-XXXXXX"
  ngau nhien, dung de moi ghep doi), bang love_id_changes, accounts.password_changed_at (doi mat khau thi token cu het
  hieu luc), so dia chi theo don vi hanh chinh 2 cap tu 01/07/2025 (province_code / province_name / ward_code / ward_name,
  nhan, xoa mem, toi da 1 dia chi mac dinh). Sinh ID LoveTee cho moi khach co tai khoan.
- migrations/008_wallet.sql: "Vi LoveTee". customer_profiles.wallet_balance (>= 0), so cai wallet_transactions, tai khoan
  ngan hang cua khach (customer_bank_accounts), lenh nap LTNAP (wallet_topups), yeu cau rut LTRUT (wallet_withdrawals),
  giao dich cong thanh toan bao ve (payment_webhook_events, moi ma giao dich 1 lan), phuong thuc thanh toan "wallet",
  thong bao loai "wallet", store_settings.bank_* (tai khoan nhan tien nap, lien ket SePay).
- migrations/009_custom_inquiry.sql: form custom don gian "Gui y tuong ao custom". Bang custom_inquiries (ma LTC, chon nhanh
  so luong / size / mau / kieu / ngay can, mo ta, ghi chu, SDT + Zalo, trang thai cho xac nhan / da tiep nhan / da huy
  kem ly do), custom_inquiry_images (anh tham khao rieng tu, khong nam trong /uploads), custom_samples (mau khach da lam),
  loai thong bao custom_inquiry_*. Bang custom cu giu nguyen cho du lieu cu.
- migrations/010_size_color_catalog.sql: danh sach size va mau sac ("Size & mau sac" trong Quan ly san pham). Bang
  product_sizes, product_colors (kem ma mau #RRGGBB), nap san size / mau pho bien va moi size / mau da co o bien the.
  Bien the van luu size / mau dang chu (SKU lay tu do); danh sach quyet dinh admin duoc chon gi.
- migrations/016_stock_export.sql (truoc la 011): "Xuat nhap ton". Loai phieu xuat hang (PX + 6 so: hang roi kho vi ly do khac ban hang / hu hong,
  vd tra nha cung cap, dung noi bo, tang) va loai bien dong kho export. Bao cao xuat nhap ton doc truc tiep so kho
  (stock_movements), khong them bang.
- migrations/017_payment_hold_and_stock_guard.sql (truoc la 012): giu hang cua don online cho chuyen khoan (invoices.payment_expires_at, qua han he thong
  tu huy don) va rang buoc UX_stock_movements_once (mot hoa don chi tru / hoan kho mot lan cho moi SKU).
Chi tiet va lenh chay: migrations/README.md. Cai moi thi chi can chay LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql (da la v12).

Danh muc dia chi (34 tinh / thanh, 3.321 phuong / xa / dac khu tu 01/07/2025):
- File backend/src/main/resources/address/vn-administrative-units-2025.json, backend doc 1 lan khi khoi dong, khong goi API ngoai.
- Nguon: bo du lieu mo https://github.com/thanglequoc/vietnamese-provinces-database (json/full_json_generated_data_vn_units.json),
  ma theo danh muc cua Cuc Thong ke (danhmuchanhchinh.nso.gov.vn). Phien ban v5.2.0, nghi quyet moi nhat 388/NQ-UBTVQH16,
  tao ngay 20/09/2026, tai ve ngay 21/10/2026 (ghi trong chinh file JSON). Day la du lieu cong dong, khong phai van ban chinh thuc:
  doi chieu voi danhmuchanhchinh.nso.gov.vn khi can. Cap nhat: tai lai file JSON cua phien ban moi, chuyen sang dang gon
  (code, name, fullName, type cua tinh va phuong / xa) roi thay file; dia chi da luu giu nguyen ten da chup lai.

Kiem tra (chi doc, khong sua gi):
- checks/stock_invariant.sql: ton kho = tong so kho cho moi SKU; ket qua dung la 0 dong (xem ghi chu muc [3] trong file).
- checks/wallet_invariant.sql: so du vi = tong so cai, so du sau dong cuoi = so du, lenh nap hoan tat duoc cong dung 1 lan,
  yeu cau rut tru 1 lan va hoan 1 lan khi bi tu choi / huy; ket qua dung la 0 dong o ca 4 muc.
So do: LoveTee_ERD_dbdiagram_Format.dbml (dan vao dbdiagram.io) va ERD_Love_Tee.html.

Du lieu demo (tuy chon, chay tay, khong chay tren du lieu that):
- seed_realistic.sql: XOA SACH moi bang roi nap du lieu demo day du, nhu cua hang da chay that tu 01/10/2026 (~1.600 hoa don
  online + tai quay, ~110 khach co tai khoan, khach mua tai quay luon co ten + SDT, lich lam / ca / bang cong cua 4 nhan vien,
  doi tra can admin duyet, phieu hoan tien LTHT, vi, cap doi, gap gau, custom). San pham lay tu anh that trong image/san-pham:
  Ao thun / Ao hoodie / Ao sweater LoveTee Heart, Ao thun tron in ten theo yeu cau, Gau bong LoveTee (qua tang).
  Sinh lai: python database/tools/gen_seed_realistic.py (tu chep anh vao backend/uploads/products/san-pham, giu nguyen mat khau
  cua tai khoan chu shop va tai khoan nhan tien trong store_settings). Nap:
  sqlcmd -S localhost -U sa -P <mat khau> -C -I -d CouplesClothingDB_Reviewed -f 65001 -i database/seed_realistic.sql
  Nen sao luu DB truoc khi nap. Nap xong khoi dong lai backend. Moi tai khoan demo mat khau 123456:
  admin@ / manager@ / pos1@ (ca sang ngay thuong) / pos2@ (ca chieu ngay thuong) / pos3@, pos4@ (cuoi tuan) @lovetee.com.
- seed_custom_demo.sql (cu): san pham custom, cap "Anh & Hai", yeu cau custom moi trang thai. Khong can khi da nap seed_realistic.sql.
- seed_love_day_reset.sql: xoa va seed lai du lieu Love Day cua khach demo (cap "Anh & Hien", "Tuan & Vy" sap dat moc 100 ngay,
  loi moi "Minh & Lan" bang ID LoveTee). Backend data.sql cung tu seed cac du lieu nay neu chua co (mat khau 123456).
  ID LoveTee co dinh cua 5 khach demo (de moi nhau bang ID khi thu): love.minh LT-MNH226, love.lan LT-NGA226,
  love.khoa LT-KHA226, love.tuan LT-TUA226, love.vy LT-VYY226 (data.sql chi gan khi khach chua co ID; script reset gan lai).
  Loi moi ghep doi moi luon bang ID LoveTee; couples.invited_phone chi con o du lieu cu.
