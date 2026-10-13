Mọi endpoint của backend LoveTee, đọc trực tiếp từ mã nguồn: v1 (`/api/v1`) và v2 (`/api/v2`) chạy song song, dùng chung
service, quyền và token. Tài liệu này sinh từ code mỗi lần mở, nên luôn khớp với API đang chạy.

## API v2 khác v1 ở đâu

- Trả thẳng tài nguyên, không bọc `{ success, message, data }`; tạo mới **201** kèm header `Location`, không có nội dung **204**.
- Trang: `{ items, page, size, totalItems, totalPages }`. `page`, `size`, `sort=trường,asc|desc` hoặc bộ lọc sai giá trị thì **400**.
- `PATCH` để sửa một phần (đổi trạng thái: `{ "status": ... }`); hành động nghiệp vụ là `POST …/{id}/actions/{tên}`; sai phương thức **405**.
- Lỗi theo Problem Details (`application/problem+json`): `detail` tiếng Việt, `code` cố định, `errors` theo trường.
- Hoá đơn, khách hàng, kho của khu cửa hàng: một đường dẫn `/api/v2/staff/...` cho cả nhân viên và admin; server tự áp phạm vi.

```json
{ "type": "urn:lovetee:problem:not-found", "title": "Không tìm thấy", "status": 404,
  "detail": "Không tìm thấy đơn hàng #9", "instance": "/api/v2/me/invoices/9", "code": "NOT_FOUND" }
```

## Địa chỉ và xác thực

Backend dev chạy ở `http://localhost:8080`. Gọi `POST /api/v2/auth/login` (hoặc `/api/v1/auth/login`) để lấy `accessToken`,
rồi gửi kèm mỗi request:

```
Authorization: Bearer <accessToken>
```

Token hết hạn thì gọi `POST /api/v2/auth/refresh` (v1: `/auth/refresh-token`) với `refreshToken`. Server không lưu phiên.

## Quyền theo đường dẫn

Quy tắc xét theo thứ tự, quy tắc đầu tiên khớp được áp dụng (cùng danh sách với SecurityConfig):

{{ACCESS_RULES}}

Nhân viên bị giới hạn trong cửa hàng của mình: cửa hàng lấy từ hồ sơ nhân viên, không lấy từ request.

## Dạng phản hồi của v1

```json
{ "success": true, "message": "OK", "data": { } }
```

Lỗi trả `success: false`, `message` tiếng Việt, `errors` và `fieldErrors`:

```json
{ "success": false, "message": "Dữ liệu không hợp lệ",
  "fieldErrors": [{ "field": "phone", "message": "Số điện thoại không hợp lệ" }] }
```

## Phân trang và sắp xếp của v1

`page` bắt đầu từ 0, `size` thường là 10 / 20 / 50, `sort=cột,asc|desc`. Danh sách có phân trang trả `data` dạng
`{ items, content, page, size, totalItems, totalElements, totalPages }` (`content`, `totalElements` là tên khác của
`items`, `totalItems`). Riêng `GET /api/v1/products` dùng `pageSize`, vì `size` là size quần áo.

## Mã trạng thái HTTP

| Mã | Ý nghĩa |
|---|---|
| 400 | Dữ liệu sai: thiếu trường, sai định dạng, sai tham số (xem `fieldErrors` / `errors`) |
| 401 | Chưa đăng nhập, token sai hoặc hết hạn |
| 403 | Đúng tài khoản nhưng sai vai trò, hoặc nhân viên đụng cửa hàng khác |
| 404 | Không tìm thấy (hoặc không thuộc phạm vi người xem) |
| 405 | Sai phương thức trên đường dẫn có thật (v2) |
| 409 | Xung đột nghiệp vụ: tắt danh mục còn sản phẩm, sửa voucher đã dùng, trùng dữ liệu… |
| 413 | File tải lên quá lớn |

## Quy tắc dữ liệu

- **Xoá mềm:** không có DELETE cho dữ liệu nghiệp vụ; dùng đổi trạng thái để bật / tắt, khoá, nghỉ việc, ngừng kinh doanh.
  DELETE duy nhất là dòng giỏ hàng.
- **Mã tự sinh, không sửa được:** `DM0001`, `SP000001`, SKU `SP000001-HONG-M-NU`, `CM001`, `CUS000001`, `NV001`, `VC000001`,
  `CH001`, phiếu kho `PN / PK / PH000001`.
- Ngày giờ ISO `2026-10-11T09:00:00`; bộ lọc ngày `yyyy-MM-dd`. Tiền là VND.
- Tồn kho chỉ đổi qua phiếu kho, bán hàng, huỷ đơn, ngừng kinh doanh; mỗi lần đổi ghi một dòng sổ kho.
