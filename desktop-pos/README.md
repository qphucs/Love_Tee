# LoveTee POS cho Windows (bộ cài .msi)

App bán hàng tại quầy cho máy tính cửa hàng: một cửa sổ Windows mở màn **Bán hàng tại quầy** (`/staff/pos`) của LoveTee,
in hoá đơn thẳng ra **máy in nhiệt** (khổ 80 / 58 mm, không hiện hộp thoại in), chạy **toàn màn hình** và có thể **tự chạy**
khi bật máy. Nghiệp vụ, quyền và giao diện giữ nguyên như bản web: app dùng lại frontend (đóng gói trong `wwwroot`) và gọi
backend chung của hệ thống.

- Chạy trên Windows 10 (1903 trở lên) và Windows 11, 64-bit. Cần .NET Framework 4.8 và Microsoft Edge WebView2 Runtime (cả
  hai có sẵn trên Windows 11 và Windows 10 đã cập nhật). Không cần quyền quản trị khi dùng, chỉ khi cài.
- Bộ cài khoảng 1 MB, cài vào `C:\Program Files\LoveTee POS`, tạo lối tắt ở Start Menu và Desktop.

## Cài đặt

Bấm đúp `LoveTeePOS-<phiên bản>.msi`. Cài cho nhiều máy với địa chỉ máy chủ có sẵn (bỏ qua bước nhập ở lần mở đầu):

```bash
msiexec /i LoveTeePOS-1.0.0.msi SERVER_URL=http://192.168.1.10:8080 /qb
```

Gỡ: *Settings > Apps > LoveTee POS > Uninstall* (cài đặt của từng người dùng được giữ lại). Bản mới cài đè lên bản cũ.

## Lần đầu mở app

1. Nếu bộ cài không có `SERVER_URL`: hộp **Thiết lập lần đầu** hỏi địa chỉ máy chủ (backend, ví dụ
   `http://192.168.1.10:8080`, không kèm `/api`). Bấm **Kiểm tra kết nối**.
2. Đăng nhập bằng **tài khoản nhân viên** (hoặc admin). Tài khoản khách hàng bị từ chối. App nhớ phiên đăng nhập.
3. Mở **Cài đặt** (nút bánh răng trên thanh trên cùng, hoặc `Ctrl+Shift+S`), chọn **máy in hoá đơn**, khổ giấy, bấm **In thử**.

| Cài đặt | Ý nghĩa |
|---|---|
| Địa chỉ máy chủ | Backend LoveTee. Đổi xong app tải lại và yêu cầu đăng nhập lại |
| Máy in hoá đơn | Máy in Windows (cài driver của máy in nhiệt trước). Bỏ trống = không in |
| Khổ giấy / Số bản in | 80 mm (vùng in 72 mm) hoặc 58 mm (48 mm); 1–5 bản |
| Tự in sau khi thanh toán | Bật: thanh toán xong là in. Lúc nào cũng in lại được bằng nút **In lại** |
| Lời chào cuối hoá đơn | Dòng cuối bill |
| Toàn màn hình | Mở app toàn màn hình (che thanh taskbar); `F11` bật / tắt |
| Khoá thoát | Nút đóng và `Alt+F4` không thoát; chỉ thoát bằng `Ctrl+Shift+Q`. `F11` bị khoá |
| Tự chạy khi đăng nhập Windows | App tự mở khi người dùng Windows đăng nhập |

Phím tắt: `Ctrl+Shift+S` cài đặt · `F11` toàn màn hình · `F5` tải lại · `Ctrl+Shift+Q` thoát.

## In hoá đơn

- Thanh toán tại quầy xong, app tự in (nếu bật). Hộp "Thanh toán thành công" báo *Đã in hoá đơn … ra …* hoặc lỗi máy in, kèm
  nút **In lại**. Ở trang **Hoá đơn**, mở một hoá đơn tại quầy > **In hóa đơn** > **In ra máy in** để in lại.
- Hoá đơn được vẽ thành hình (font Windows), nên in đúng tiếng Việt trên mọi máy in nhiệt có driver Windows, không phụ thuộc
  bảng mã của máy in; giấy dài đúng bằng nội dung. Nội dung: cửa hàng (tên, địa chỉ, SĐT), số hoá đơn, giờ, thu ngân, khách,
  từng dòng hàng, tạm tính, giảm giá (mã voucher), tổng cộng, thanh toán (khách đưa, tiền thừa), lời chào.
- Trên trình duyệt (không có app), nút In hóa đơn vẫn dùng hộp thoại in của trình duyệt như trước.

## Cách app hoạt động

- `LoveTee.Pos` (.NET Framework 4.8, WinForms + WebView2) mở `https://pos.lovetee.example/staff/pos`. Địa chỉ này không ra
  mạng: app trả file của frontend trong `wwwroot`, và **chuyển tiếp `/api/...` và `/uploads/...` tới máy chủ trong Cài đặt**.
  Trang và API cùng một nguồn, nên mạng cửa hàng không cần cấu hình CORS hay HTTPS.
- App gắn `window.__LOVETEE_CONFIG__` (địa chỉ API, thông tin máy in) trước khi trang chạy; frontend nhận ra đang chạy trong
  app qua `services/desktop.js` (ẩn menu shop ở trang đăng nhập, đưa nhân viên thẳng vào POS, nút Cài đặt, in qua app).
- Dữ liệu của từng người dùng Windows ở `%AppData%\LoveTee\POS`: `settings.json`, `logs\pos-yyyyMMdd.log` (giữ 14 ngày),
  `WebView2\` (phiên đăng nhập). Địa chỉ máy chủ của bộ cài ở registry `HKLM\SOFTWARE\LoveTee\POS\ServerUrl`.

## Build bộ cài

Cần Node.js (đã `npm install` trong `frontend`) và .NET SDK (6 trở lên; WiX Toolset 5 và gói WebView2 tự tải từ NuGet ở lần
build đầu):

```bash
powershell -ExecutionPolicy Bypass -File desktop-pos/build-msi.ps1
```

Kết quả: `desktop-pos/out/LoveTeePOS-<phiên bản>.msi` (phiên bản lấy từ `<Version>` trong `LoveTee.Pos.csproj`; tăng số này
mỗi lần phát hành để bộ cài mới thay bản cũ). `-SkipFrontend` dùng lại `frontend/dist` đã build.

## Hỗ trợ và phát triển

| Tham số của `LoveTee.Pos.exe` | Dùng để |
|---|---|
| `--profile <thư mục>` | Dùng thư mục cài đặt / dữ liệu khác (nhiều cấu hình trên một máy) |
| `--web-root <thư mục>` | Dùng frontend khác (ví dụ `frontend/dist` vừa build) |
| `--dev-url http://localhost:3000` | Mở frontend đang chạy `npm run dev` (gọi API theo `VITE_API_BASE_URL`) |
| `--dev` | Bật DevTools (F12), menu chuột phải |
| `--print-to-file <thư mục>` | In ra file PDF (chọn máy in "Microsoft Print to PDF") thay vì giấy |
| `--render-receipt <invoice.json \| sample> <out.png> [--paper 58]` | Vẽ hoá đơn ra ảnh PNG 203 dpi để xem bố cục |

Sự cố thường gặp:
- *Không kết nối được máy chủ…*: kiểm tra mạng, địa chỉ trong Cài đặt (bấm Kiểm tra kết nối), backend đang chạy, tường lửa
  mở cổng 8080 trên máy chủ.
- *Không tìm thấy máy in…*: máy in đổi tên hoặc chưa bật; chọn lại trong Cài đặt rồi In thử.
- *Chưa có WebView2 Runtime*: cài "Evergreen Bootstrapper" tại https://developer.microsoft.com/microsoft-edge/webview2/.
- Chi tiết lỗi nằm trong `%AppData%\LoveTee\POS\logs`.
