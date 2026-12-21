# Sinh lại ERD từ CSDL thật

Cấu trúc (cột, kiểu, khóa, index, CHECK) luôn đọc từ SQL Server; chỉ phân hệ và mô tả nghiệp vụ viết tay trong `erd_docs.js`.

```powershell
# 1. Đọc cấu trúc CSDL (chỉ đọc)
sqlcmd -S localhost -E -C -d CouplesClothingDB_Reviewed -i meta.sql -y 0 -f 65001 -o meta.json
sqlcmd -S localhost -E -C -d CouplesClothingDB_Reviewed -i idx.sql  -y 0 -f 65001 -o idx.json
```

```powershell
# 2. ERD tương tác (HTML) — đầu vào: bản ERD HTML cũ (lấy giao diện + mô tả cũ) và old_schema.json (DB_SCHEMA của bản cũ)
node gen_erd.js ..\..\ERD_Love_Tee.html meta.json old_schema.json ..\..\ERD_Love_Tee.html
# 3. dbdiagram
node gen_dbml.js meta.json idx.json ..\..\LoveTee_ERD_dbdiagram_Format.dbml ..\..\LoveTee_ERD_dbdiagram_Format.dbml
# 4. Bản in A3 (schema.json = DB_SCHEMA trích từ ERD_Love_Tee.html, old_tables.txt = 30 bảng của ERD ban đầu)
node gen_a3.js schema.json old_tables.txt ..\..\..\docs\erd-a3\ERD_A3_LoveTee.html
```

In PDF: mở `docs/erd-a3/ERD_A3_LoveTee.html` bằng Edge/Chrome → In → khổ A3, ngang, lề Không, bật "Đồ họa nền"; hoặc dùng `msedge --headless --print-to-pdf`.
Mỗi script dừng với thông báo LỖI nếu số bảng / khóa ngoại không khớp CSDL hoặc một khóa ngoại bị vẽ thiếu / trùng.
