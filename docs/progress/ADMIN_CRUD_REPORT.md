# Báo cáo: Admin CRUD — xoá mềm, mã tự sinh, phân trang server

Đặc tả 3 giai đoạn. Nhánh `main`: giai đoạn 1 đã commit (`f3ab8e5`), giai đoạn 2 **chưa commit**. Không chạy script nào lên `CouplesClothingDB_Reviewed` (chỉ đọc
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

## Giai đoạn 1 — Danh mục, Sản phẩm, Kho hàng (xong, đã xác nhận)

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

---

## Giai đoạn 2 — Khách hàng, Nhân viên, Voucher, Love Milestone (xong, chờ xác nhận)

Đã áp dụng 3 quyết định sau giai đoạn 1: SKU Nam / Nữ có hậu tố `-NAM` / `-NU` (unisex không có), không trùng màu + size +
giới tính; size / màu / giới tính khoá sau khi tạo (giá riêng, mã vạch, cân nặng, trạng thái vẫn sửa được); xuất huỷ chỉ admin,
tab **Lịch sử kho** có thêm loại **"Điều chỉnh giảm"** (dòng kiểm kê làm giảm tồn) và lọc theo **người thực hiện** — admin
chọn "Điều chỉnh giảm" + tên nhân viên là thấy mọi lần nhân viên đó kiểm kê làm giảm tồn.

### Đã làm

**Khách hàng** (`/admin/customers`, cùng component với `/staff/customers`)
- Danh sách phân trang ở server: Mã, Họ tên, SĐT, Email, Online / Tại quầy, Số đơn, Tổng chi, Điểm, Trạng thái, Ngày tạo. Lọc
  trạng thái + loại khách, tìm theo mã / tên / SĐT / email, sắp xếp mã, tên, ngày tạo, số đơn, tổng chi, điểm. Số đơn = hoá đơn
  không huỷ / hoàn; tổng chi = hoá đơn completed + đã thanh toán.
- Admin thêm khách tại quầy (không tạo tài khoản), mã `CUS` + 6 số tự sinh; sửa họ tên, SĐT, email, giới tính, ngày sinh. SĐT,
  email không trùng (cả với email đăng nhập của tài khoản khác). Email của khách online là email đăng nhập → không sửa ở đây.
  Điểm không sửa tay. Khoá / mở có hộp thoại xác nhận; khách bị khoá không đăng nhập được.
- Drawer chi tiết: thông tin + ngày tạo / cập nhật, địa chỉ, voucher còn dùng được, cặp đôi (người ấy, ngày yêu, số ngày),
  hoá đơn có phân trang.
- Quyền staff giữ nguyên: chỉ sửa họ tên + SĐT, không khoá; số đơn / tổng chi / hoá đơn chỉ tính đơn online + hoá đơn cửa hàng
  của mình. Tạo nhanh khách ở POS dùng lại cùng form.

**Nhân viên** (`/admin/staff`)
- Phân trang ở server, lọc trạng thái / chức vụ / cửa hàng, sắp xếp mã, tên, ngày tạo; thẻ số liệu tổng.
- Tạo: mã `NV` + số tự sinh, luôn tạo tài khoản vai trò **staff**, cửa hàng bắt buộc và phải đang hoạt động. Sửa: họ tên, SĐT,
  chức vụ, cửa hàng; email đăng nhập hiển thị chỉ đọc (gửi email khác → 400).
- "Nghỉ việc" (có xác nhận): khoá tài khoản → không đăng nhập, không mở ca. Bị chặn khi nhân viên đang có ca mở (409) hoặc admin
  tự khoá chính mình. "Làm lại" cần cửa hàng đang hoạt động.
- Đặt lại mật khẩu (nhập 2 lần). Drawer chi tiết: thông tin, cửa hàng, ca đang mở, doanh số tại quầy (tổng + tháng này), các ca
  gần đây có phân trang (giờ mở / đóng, tiền dự kiến / thực tế / chênh lệch, số hoá đơn, doanh thu).
- Excel: tải file mẫu, nhập (bỏ qua cột mã, cửa hàng phải đang hoạt động, kiểm tra SĐT), xuất theo bộ lọc.

**Voucher** (`/admin/vouchers`)
- Mã: admin tự đặt (khách gõ mã, tự viết hoa) hoặc để trống → `VC000001`; không sửa được sau khi tạo (form hiện chỉ đọc).
- Kiểm tra (FE + BE): ngày kết thúc sau ngày bắt đầu; giảm % từ 1–100 và **bắt buộc** mức giảm tối đa.
- Voucher đã có lượt dùng hoặc đã cấp cho khách: chỉ gia hạn ngày kết thúc (không sớm hơn), tăng giới hạn lượt dùng, bật / tắt.
  Đổi trường khác → 409 kèm danh sách trường bị khoá; form khoá sẵn các ô đó và ghi rõ lý do.
- Danh sách phân trang ở server: lọc loại giảm, công khai, trạng thái, tình trạng (đang chạy / sắp diễn ra / hết hạn), chỉ cặp
  đôi; sắp xếp mã, ngày bắt đầu / kết thúc, lượt dùng. Voucher đang là quà của cột mốc đang bật: không tắt được (hộp thoại báo
  ngay).
- Drawer chi tiết: thông số, đã cấp, số hoá đơn đã dùng, tổng tiền đã giảm (không tính hoá đơn huỷ / hoàn) + danh sách hoá
  đơn đã dùng có phân trang.

**Love Milestone** (`/admin/milestones`)
- Mã `milestone_code` CM001 (cột tính toán PERSISTED + UNIQUE), hiện ở danh sách, form, chi tiết; tìm được theo mã.
- Danh sách cột mốc phân trang ở server, lọc loại quà / trạng thái, sắp xếp số ngày / mã / tên. Tab Cặp đôi phân trang.
- Drawer chi tiết cột mốc + các cặp đã đạt (phân trang, trạng thái nhận quà). Giữ nguyên luật Love Day: cột mốc đã có cặp đạt
  không đổi số ngày / phần thưởng, chỉ đổi tên, mô tả, bật / tắt.

**Khách hàng (shop)**: Ví voucher (`/me/vouchers`) và Thông báo phân trang ở server, dùng `<Pagination>` chung, page / size trên URL.

### File thêm / sửa
- Backend mới: `customer/entity/CustomerAddress`, `customer/repository/{CustomerAddressRepository, CustomerQuery}`,
  `staff/StaffQuery`, `staff/dto/StaffDtos`, `voucher/dto/response/AdminVoucherDtos`, `voucher/repository/VoucherUsageQuery`;
  test `staff/StaffServiceTest` (8), `voucher/service/AdminVoucherServiceTest` (9).
- Backend sửa: `customer/{controller/CustomerController, dto/CustomerDtos, repository/CustomerProfileRepository,
  service/CustomerManagementService}`, `staff/{StaffController, StaffService, dto/CreateStaffRequest, dto/UpdateStaffRequest}`,
  `voucher/{controller/AdminVoucherController, controller/CustomerVoucherController, dto/request/VoucherUpsertRequest,
  repository/CustomerVoucherRepository, service/AdminVoucherService}`, `couple/{entity/Milestone,
  dto/response/AdminMilestoneResponse, repository/MilestoneRepository, service/AdminMilestoneService,
  controller/AdminMilestoneController}`, `inventory/{repository/StockHistoryQuery, service/StockQueryService,
  controller/StaffInventoryController}`, `common/response/PageResponse` (thêm `slice`).
- Frontend mới: `hooks/usePaged.js`. Sửa: `components/customers/CustomerBoard.jsx`, `components/inventory/MovementTable.jsx`,
  `pages/admin/{Customers, StaffManagement, Vouchers, CreateVoucherModal, LoveMilestone}.jsx`,
  `pages/admin/milestone/{MilestoneCouplesModal, MilestoneFormModal}.jsx`, `pages/admin/product/ProductHistorySections.jsx`,
  `pages/{MyVouchers, Notifications}.jsx`, `services/{adminApi, staffApi, storeApi, voucherApi}.js`.
- CSDL / tài liệu: `database/migrations/005_admin_crud.sql` (mục 6: `milestones.milestone_code` + `UX_milestones_milestone_code`),
  script cài mới v5, `.dbml`, `ERD_Love_Tee.html`, `migrations/README.md`, `database/README.md`, `README.md`,
  `docs/api/LoveTee_API_Contract_v1.md` (mục 10.1, 15.7, 15.8, 17–20).

### Kiểm thử

| Hạng mục | Kết quả |
|---|---|
| `mvn test` | **191** test pass (174 + 17 mới) |
| `npm run build` / oxlint | OK / 0 lỗi |
| Migration 005 (có mục 6) | Chạy lại 2 lần trên `LoveTee_LD_Real` (DB mô phỏng DB thật): lần 2 không đổi gì; cấu trúc sau migration **giống hệt** DB cài mới bằng script v5 (`LoveTee_AC_Install`) |
| E2E API giai đoạn 2 | **56/56** (chạy 2 lần): khách tại quầy mã CUS, trùng SĐT / email 400, staff chỉ sửa tên + SĐT và không khoá được, email đăng nhập không đổi, drawer + hoá đơn phân trang, lọc / sắp xếp tổng chi, khách bị khoá không đăng nhập; nhân viên mã NV + role staff, cần cửa hàng đang hoạt động, email khoá, đang mở ca không nghỉ việc được, nghỉ việc → không đăng nhập, làm lại, đặt lại mật khẩu, không tự khoá, ca + doanh số, file mẫu xlsx; voucher mã VC tự sinh / mã tự đặt viết hoa, % cần mức tối đa, ngày sai 400, mã không đổi, đặt đơn bằng voucher rồi: tên / giá trị khoá, không rút ngắn ngày / giảm giới hạn, gia hạn + tăng giới hạn OK, thống kê 1 hoá đơn / 20.000đ, bật tắt; cột mốc mã CM, đã đạt thì khoá số ngày, cặp đôi phân trang; ví voucher phân trang; lọc "Điều chỉnh giảm" theo pos1 |
| E2E giai đoạn 1 chạy lại | **94/94** (không hồi quy) |
| Bất biến kho | `stock_invariant.sql` 0 dòng |
| Trình duyệt | admin: khách hàng (thêm khách tại quầy, sửa, khoá có xác nhận, drawer 4 phần), nhân viên (thêm, sửa, nghỉ việc, đặt lại mật khẩu, drawer ca), voucher (tạo mã tự sinh, form khoá trường khi đã dùng, drawer thống kê + hoá đơn), cột mốc (mã CM, drawer cặp đôi); staff pos1: khách hàng chỉ "Sửa tên / SĐT", tạo nhanh khách ở POS; khách: ví voucher, thông báo; F5 giữ trang / lọc; 375px không cuộn ngang (5 trang); console sạch |

### Script SQL cần chạy (theo thứ tự)
DB thật **đã chạy migration 005 của giai đoạn 1** thì chỉ cần chạy lại file này (idempotent, chỉ thêm mục 6
`milestone_code`). Trên DB test trước, sau đó DB thật (đã **backup**):
```bash
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -i database/migrations/005_admin_crud.sql
sqlcmd -S localhost -U sa -P <password> -C -f 65001 -I -d CouplesClothingDB_Reviewed -i database/checks/stock_invariant.sql
```
Rồi build và khởi động lại backend. Cài mới: chỉ chạy `LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql` (v5). Seeder ở giai đoạn 3.

### Tài khoản test (mật khẩu `123456`)
Như giai đoạn 1: `admin@lovetee.com`, `manager@lovetee.com` (admin), `pos1@lovetee.com`, `pos2@lovetee.com` (staff),
`cus1@gmail.com`, `cus2@gmail.com`. Dữ liệu `p2*@test.local`, `quay*@test.local` chỉ có trong DB test (do script E2E tạo).

### Chưa làm / cần lưu ý ở giai đoạn 2
1. Email của khách online không sửa ở admin (là email đăng nhập của khách). Email khách tại quầy sửa được.
2. Tạo nhân viên luôn là vai trò staff (tài khoản admin không tạo ở trang này); đổi vai trò không có trên form.
3. "Đã cấp" của voucher không tính bản ghi đã huỷ và bản ghi sinh ra do khách tự gõ mã công khai; còn khoá sửa thì xét mọi bản
   ghi `customer_vouchers` (thận trọng: đã từng cấp là khoá).
4. Voucher đã dùng / đã cấp khoá cả tên voucher (đặc tả chỉ cho gia hạn, tăng giới hạn, bật / tắt).
5. Còn ở giai đoạn 3: ô tìm kiếm chung của đơn hàng (`/admin/invoices`, `/staff/invoices`, còn dùng `AdminPagination` cũ),
   phân trang "Đơn của tôi", Tổng quan thật (bỏ mockData), seeder dữ liệu mẫu + `data_consistency.sql`. Trang Yêu cầu Custom
   giữ nguyên.
6. DB test chờ xác nhận mới xoá: `LoveTee_E2E_Fresh`, `LoveTee_E2E_Migrate`, `LoveTee_E2E_MigrateStop`, `LoveTee_E2E_Reward`,
   `LoveTee_LD_E2E`, `LoveTee_LD_Real`, `LoveTee_RL_E2E`, `LoveTee_AC_Fresh`, `LoveTee_AC_Install` (mới). Backend test đang chạy
   ở 8081 (`LoveTee_AC_Fresh`), frontend 3000.
