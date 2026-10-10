# Báo cáo: Admin CRUD — xoá mềm, mã tự sinh, phân trang server

Đặc tả 3 giai đoạn. Nhánh `main`, **chưa commit**. Không chạy script nào lên `CouplesClothingDB_Reviewed` (chỉ đọc
INFORMATION_SCHEMA); mọi thử nghiệm chạy trên DB test. Không đụng module Yêu cầu Custom và Bảng phí custom.

## Hiện trạng trước khi làm (đối chiếu DB thật qua INFORMATION_SCHEMA, DB thật đã có migration 004)

| Mục | Dữ liệu | Phân trang server | Cột "Mã" | Còn thiếu so với đặc tả |
|---|---|---|---|---|
| Danh mục | API thật | không (lọc trong bộ nhớ) | không có `category_code` | ảnh, mã, ngày tạo/cập nhật, upload, chi tiết, luật tắt |
| Sản phẩm | API thật | có (`pageSize`) | không có `product_code` | ngừng kinh doanh (tồn về 0 + sổ kho), lọc/sắp xếp theo tồn, SKU tự sinh, lịch sử bán / kho; form còn "tồn ban đầu" và `PUT /admin/inventories` |
| Kho hàng | API thật (nhập / điều chỉnh từng SKU) | có | chỉ SKU | phiếu nhiều dòng (nhập / kiểm kê / xuất huỷ), loại `dispose` / `discontinue`, tab lịch sử chung, tab cửa hàng, SQL kiểm tra bất biến |
| Cửa hàng & kho | chỉ `GET /admin/stores` | – | có `store_code` | thêm / sửa / bật tắt, luật một kho tổng |
| Khách hàng | API thật | có | `customer_code` | sửa email / giới tính / ngày sinh, lọc online / tại quầy, tổng chi, địa chỉ, voucher, cặp đôi |
| Nhân viên | API thật (Spring `Page`) | có | `staff_code` | chi tiết (ca, doanh số), đặt lại mật khẩu, khoá email |
| Voucher | API thật | có | `code` (sửa được) | khoá sửa khi đã dùng, giảm tối đa bắt buộc cho %, thống kê + hoá đơn đã dùng, mã VC000001 |
| Love Milestone | API thật | danh sách không phân trang | không có `milestone_code` | mã, chi tiết |
| Đơn hàng | API thật | có | `invoice_code` | gộp 1 ô tìm kiếm (mã / SĐT / tên) |
| Tổng quan | **mockData** | – | – | API số liệu thật (chỉ có stub `/dashboard/summary`) |
| Cài đặt | giao diện tĩnh, không API | – | – | ngoài đặc tả này (giữ nguyên) |
| Khách: đơn của tôi, ví voucher | API thật | **không** | – | phân trang server |
| Khách: thông báo, sản phẩm | API thật | có | – | dùng `<Pagination>` chung |
| Endpoint DELETE | chỉ `DELETE /cart`, `/cart/items/{id}` (dòng giỏ hàng, không phải dữ liệu nghiệp vụ) | | | |

---

## Giai đoạn 1 — Danh mục, Sản phẩm, Kho hàng (xong, chờ xác nhận)

### Đã làm

**Quy tắc chung**
- Xoá mềm: không thêm endpoint DELETE nào; `PUT /admin/inventories` đã gỡ (tồn kho chỉ đổi qua phiếu kho, bán hàng, huỷ đơn,
  ngừng kinh doanh).
- Mã tự sinh bằng cột tính toán PERSISTED + UNIQUE: `categories.category_code` (DM0001), `products.product_code` (SP000001),
  `stock_documents.document_code` (PN / PK / PH + 6 số). Entity map `insertable=false, updatable=false` + `@Generated`
  (đọc lại sau insert). Gửi mã trong body bị bỏ qua (đã thử: gửi `DM9999` / `SP999999` / `XX` → mã giữ nguyên).
- Cửa hàng: giữ mã cũ (ST-HN-01...), cửa hàng mới được backend gán `CH` + id (CH004), không sửa được.
- SKU: `{mã SP}-{MÀU}-{SIZE}` không dấu, viết hoa (VD `SP000012-HONG-PASTEL-M`). Sản phẩm đôi có cùng màu + size cho Nam và
  Nữ nên biến thể Nam / Nữ thêm `-NAM` / `-NU` để SKU không trùng; unisex đúng mẫu của đặc tả. Mã vạch tuỳ chọn, không trùng.
- `PageResponse` gửi thêm `content` và `totalElements` (giữ `items` / `totalItems` cho code cũ). Component `<Pagination>`
  chung (10/20/50, Trước/Sau, "…", "Hiển thị 11–20 / 235"), hook `useListParams` giữ page, size, bộ lọc, sắp xếp trên URL
  (F5 không mất; đổi bộ lọc về trang 1), `SortHeader` sắp xếp theo cột ở server.

**Danh mục** (`/admin/categories`): ảnh bắt buộc khi tạo (tải lên hoặc dán link), cột Ảnh / Mã / Tên / Danh mục cha /
SP đang bán / DM con / Trạng thái / Ngày tạo; lọc trạng thái + danh mục cha; tìm theo mã, tên, slug; drawer chi tiết (thông
tin, ngày tạo/cập nhật, danh mục con, sản phẩm thuộc danh mục có phân trang). Không chọn chính nó / danh mục con làm cha.
Không tắt được khi còn sản phẩm đang bán hoặc danh mục con đang hoạt động (hộp thoại báo số lượng ngay, không gửi request
sẽ lỗi); bật danh mục con khi cha đang tắt bị chặn. Trang chủ hiện ảnh danh mục (ảnh cũ bị vỡ trên trang chủ đã thay bằng
nền gradient cho danh mục chưa có ảnh). Lọc danh mục ở shop gồm cả danh mục con.

**Sản phẩm** (`/admin/products`): cột Ảnh / Mã / Tên / Danh mục / Giá / Biến thể / Tổng tồn / Trạng thái / Ngày tạo; lọc danh
mục, trạng thái, tồn (còn hàng > 5 / sắp hết 1–5 / hết hàng), cho phép custom; sắp xếp giá, tồn, ngày tạo, tên, mã; tìm theo
mã SP, tên, SKU, mã vạch. Nút "Xoá" = **Ngừng kinh doanh**: hộp thoại hỏi backend trước — còn đơn online pending → báo danh sách
mã đơn và không cho làm; nếu không: "Tồn kho của X SKU (tổng N sản phẩm) sẽ về 0", xác nhận thì trong một transaction tắt sản
phẩm + mọi biến thể, đưa mọi dòng tồn về 0 với một biến động `discontinue` (−tồn, lý do "Ngừng kinh doanh sản phẩm SPxxxxxx",
người thực hiện). Sản phẩm biến mất khỏi shop và POS; giỏ hàng báo "Sản phẩm đã ngừng bán" và khoá nút đặt hàng (backend cũng
từ chối preview và tạo đơn). "Kinh doanh lại": bật lại, tồn vẫn 0. Biến thể ngừng tương tự cho riêng SKU đó. Hàng hoàn về từ
đơn bị huỷ của SKU đã ngừng được ghi `discontinue` ngay để tồn của SKU ngừng luôn là 0.
Trang sản phẩm (`/admin/products/:id/edit`): mã, ngày tạo/cập nhật, tab Biến thể & tồn kho (SKU, tồn theo từng cửa hàng/kho,
nút "Nhập kho" mở phiếu nhập với SKU chọn sẵn, nút lịch sử), Hình ảnh (tải lên / link), Lịch sử bán (phân trang), Lịch sử kho
(lọc SKU, cửa hàng; phân trang). Form tạo không còn ô tồn kho ban đầu: sản phẩm mới tồn = 0. Giới tính / size / màu của biến
thể cố định sau khi tạo (chúng là SKU); sửa được mã vạch, giá riêng, khối lượng. Không trùng màu + size + giới tính. Đổi giá
không ảnh hưởng hoá đơn cũ (snapshot).

**Kho hàng** (`/admin/inventory`, dùng chung cho `/staff/inventory`):
- Tab **Tồn kho**: chọn cửa hàng/kho; cột Mã SP, SKU, Tên, Size, Màu, Tồn, Vị trí kệ; lọc Sắp hết (1–5) / Hết hàng / danh mục;
  sắp xếp theo mã, SKU, tên, tồn; mỗi dòng: Nhập kho, Kiểm kê, Xuất huỷ (admin), Lịch sử.
- Tab **Phiếu kho**: danh sách phiếu (lọc loại, ngày, tìm mã / NCC / ghi chú) + chi tiết dòng (trước / thay đổi / sau); lập
  Phiếu nhập kho (nhiều dòng, > 0, nhà cung cấp, ghi chú), Phiếu kiểm kê (số thực tế, lý do bắt buộc, chỉ ghi dòng chênh lệch),
  Phiếu xuất huỷ (> 0, lý do bắt buộc, không vượt tồn). Một phiếu ghi trong một transaction: một dòng lỗi thì không ghi gì.
  Không nhập / kiểm kê sản phẩm đang ngừng kinh doanh.
- Tab **Lịch sử**: lọc cửa hàng (admin: một hoặc tất cả), SKU / mã SP / mã phiếu / mã hoá đơn, loại (có "Ngừng kinh doanh"),
  khoảng ngày, người thực hiện.
- Tab **Cửa hàng & kho** (admin): thêm, sửa, bật/tắt; mã CH tự sinh; đúng một kho tổng đang hoạt động (kho thứ hai bị chặn,
  không tắt / không đổi kho tổng duy nhất thành cửa hàng); không tắt cửa hàng còn nhân viên hoặc ca đang mở.
- Quyền staff giữ như trước: chỉ cửa hàng của mình (storeId khác → 403, phiếu cửa hàng khác → 404), lập phiếu nhập và kiểm
  kê, xem lịch sử; **không** xuất huỷ, không có tab Cửa hàng & kho.
- `database/checks/stock_invariant.sql`: tồn = tổng sổ kho, không âm, `qty_after` cuối khớp tồn, SKU đã ngừng không còn tồn.

### Thay đổi CSDL (giải trình)
`database/migrations/005_admin_crud.sql` (idempotent, có GO, đủ SET options cho index trên cột tính toán):
1. `categories`: `image_url`, `created_at`, `updated_at`, `category_code` + `UX_categories_category_code` — theo đặc tả.
2. `products`: `product_code` + `UX_products_product_code` — theo đặc tả.
3. `stores`: `created_at`, `updated_at` (trang chi tiết cần ngày tạo/cập nhật) và `UX_stores_active_warehouse` (filtered unique:
   chặn ở mức DB kho tổng thứ hai đang hoạt động; nếu DB đang có nhiều kho tổng thì bỏ qua và in WARNING).
4. **Bảng mới `stock_documents`** — cần để có "phiếu" nhiều dòng với mã phiếu tự sinh, người lập, nhà cung cấp; các dòng là
   `stock_movements` mang `document_id`.
5. `stock_movements`: `document_id` + index; `CK_stock_movements_type` thêm `dispose`, `discontinue` (chỉ nới rộng).

Đã cập nhật script cài mới (v5), `.dbml` (sinh lại từ DB v5), `ERD_Love_Tee.html` (thêm `stock_movements` còn thiếu từ trước
và `stock_documents`, cột mới), `migrations/README.md`, `database/README.md`.

### Kiểm thử

| Hạng mục | Kết quả |
|---|---|
| `mvn test` | 174 test pass (141 cũ + 33 mới: `DiscontinueStockTest`, `StockDocumentServiceTest`, `ProductDiscontinueTest`, `SkuGeneratorTest`, `StoreServiceTest`, `AdminCategoryServiceTest`) |
| `npm run build` / oxlint | OK / 0 lỗi (chỉ cảnh báo `set-state-in-effect` cùng kiểu có sẵn cả dự án) |
| Migration 005 | Chạy 2 lần trên DB mô phỏng DB thật (`LoveTee_LD_Real`, v4 có dữ liệu): lần 2 "already up to date"; cấu trúc sau migration **giống hệt** DB cài mới v5 (`LoveTee_AC_Fresh`, so cột, cột tính toán, check, index, FK) |
| Khởi động lại 2 lần | `LoveTee_AC_Fresh` và `LoveTee_LD_Real`: số dòng 14 bảng không đổi, log không lỗi |
| Bất biến kho | `stock_invariant.sql` 0 dòng trên cả hai DB, kể cả sau mọi thao tác E2E |
| E2E API giai đoạn 1 | **94/94** (chạy 2 lần liên tiếp, tự tạo dữ liệu): không DELETE; mã DM tăng dần, gửi mã sửa không đổi; danh mục cần ảnh, trùng tên 409, không vòng lặp; SP mới tồn 0, SKU đúng mẫu; nhập kho 10 → 10, bán quầy 1 → 9, đơn online trừ kho tổng khi xác nhận và cộng lại khi huỷ, xuất huỷ 2 → 7, xuất huỷ vượt tồn 409 không ghi gì; staff không xuất huỷ / không đụng cửa hàng khác; ngừng kinh doanh bị chặn bởi đơn pending (có mã đơn), sau đó tồn 0 mọi nơi, lịch sử "Ngừng kinh doanh −7", biến mất khỏi shop + POS + máy quét, giỏ hàng báo ngừng bán, đặt hàng 409, không nhập kho được; kinh doanh lại tồn 0, nhập 3 thì bán được; danh mục / cửa hàng / kho tổng không tắt được khi còn ràng buộc; phân trang = số dòng DB; mọi kiểu sắp xếp |
| Upload ảnh | PNG 300×300 tải lên → `/uploads/categories/...`, phục vụ 200 image/png, hiện trên trang chủ; file giả, thư mục lạ bị từ chối; staff 403 |
| Trình duyệt | admin: danh mục (tạo DM0008 qua form, validate, drawer, chặn tắt), sản phẩm (lọc, ngừng kinh doanh SP000005 qua hộp thoại, trang chi tiết với 4 tab), kho (nút "Nhập kho" mở phiếu SKU + kho tổng chọn sẵn, phiếu 2 dòng PN000015, lịch sử tất cả cửa hàng lọc "Ngừng kinh doanh", cửa hàng & kho); staff pos1: 3 tab, không chọn cửa hàng, không nút xuất huỷ, chỉ phiếu cửa hàng mình; khách: giỏ hàng có SP đã ngừng → nhãn đỏ + khoá đặt hàng; F5 giữ trang/size/lọc; 375px không cuộn ngang; console sạch trên mọi trang (tab mới) |

### Script SQL cần chạy (theo thứ tự)
Trên DB test trước, sau đó DB thật (đã **backup**):
```bash
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -i database/migrations/005_admin_crud.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -d CouplesClothingDB_Reviewed -i database/checks/stock_invariant.sql
```
Rồi khởi động lại backend. Cài mới: chỉ chạy `LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` (v5). Lệnh bật seeder sẽ có ở
giai đoạn 3.

### Tài khoản test (mật khẩu `123456`)
`admin@lovetee.com`, `manager@lovetee.com` (admin), `pos1@lovetee.com` (staff cửa hàng 1), `pos2@lovetee.com` (staff cửa hàng
2), `cus1@gmail.com`, `cus2@gmail.com`. Khách `p1*@test.local` chỉ có trong DB test (do script E2E tạo).

### Chưa làm / cần lưu ý ở giai đoạn 1
1. `<Pagination>` / URL state mới áp dụng cho danh mục, sản phẩm, kho; các danh sách khác (khách hàng, nhân viên, voucher, cột mốc,
   đơn hàng, đơn của tôi, ví voucher, thông báo) chuyển sang ở giai đoạn 2–3 cùng phần của chúng. Trang Yêu cầu Custom giữ
   `AdminPagination` cũ (không đụng module custom).
2. SKU biến thể Nam / Nữ có hậu tố `-NAM` / `-NU` (lệch nhẹ so với mẫu `{mã}-{màu}-{size}` để không trùng SKU).
3. Xuất huỷ chỉ admin (giữ ma trận quyền staff trước đây: xem / nhập / điều chỉnh). Nếu muốn staff xuất huỷ, chỉ cần mở quyền.
4. Danh mục có sẵn chưa có ảnh (`image_url` NULL): thêm ảnh trong `/admin/categories`; seeder giai đoạn 3 sẽ có ảnh cho danh mục mẫu.
5. Ảnh tải lên lưu ở thư mục upload cục bộ của backend (`lovetee.custom.upload-dir`, cùng chỗ với ảnh custom).
6. Giỏ hàng có sản phẩm đã ngừng: tổng tiền chỉ tính dòng còn bán (vẫn hiện phí ship), nút đặt hàng khoá đến khi xoá dòng đó.
7. Còn mockData ở Tổng quan (giai đoạn 3). Trang Cài đặt là giao diện tĩnh, ngoài đặc tả.
8. DB test mới: `LoveTee_AC_Fresh` (cài mới v5); `LoveTee_LD_Real` đã lên v5. Chờ xác nhận mới xoá (cùng danh sách DB test cũ).
   Backend test đang chạy ở 8081 (`LoveTee_AC_Fresh`), frontend 3000.
