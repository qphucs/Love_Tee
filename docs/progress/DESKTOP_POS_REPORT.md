# Báo cáo: LoveTee POS cho Windows (bộ cài .msi)

Quyết định đã chốt: app Windows nhỏ (.NET + WebView2) **bọc màn POS sẵn có**, đóng gói **.msi** bằng WiX; **địa chỉ máy chủ
nhập được** (lúc cài hoặc trong Cài đặt); **in hoá đơn máy in nhiệt** (tự in, chọn máy in) và **toàn màn hình / tự chạy**.
Hướng dẫn dùng và build: `desktop-pos/README.md`. Chưa commit.

## Đã làm
- `desktop-pos/LoveTee.Pos` (.NET Framework 4.8, có sẵn trên Windows 10/11, không phải cài runtime):
  - cửa sổ WebView2 mở `/staff/pos`; frontend đóng gói trong `wwwroot`; `/api` và `/uploads` được app chuyển tiếp tới máy
    chủ trong Cài đặt (cùng nguồn với trang: không cần CORS / HTTPS ở mạng cửa hàng); máy chủ không trả lời → thông báo
    rõ ràng (502 đọc được bởi cả API v1 và v2);
  - in hoá đơn: vẽ bằng font Windows (đúng tiếng Việt trên mọi máy in nhiệt có driver), khổ 80 / 58 mm, giấy dài vừa nội
    dung, không hộp thoại, 1–5 bản; tự in sau khi thanh toán (bật / tắt), In lại; lỗi máy in báo ngay trên màn POS;
  - Cài đặt (`Ctrl+Shift+S`, nút bánh răng): địa chỉ máy chủ + Kiểm tra kết nối, máy in + In thử, khổ giấy, số bản, tự in,
    lời chào cuối bill, toàn màn hình, khoá thoát, tự chạy khi đăng nhập Windows;
  - toàn màn hình (`F11`), khoá thoát (chỉ `Ctrl+Shift+Q`), hỏi lại trước khi thoát, một cửa sổ mỗi máy, chặn mở trang lạ
    trong app (mở bằng trình duyệt), tắt DevTools / menu chuột phải ở bản phát hành, log 14 ngày.
- `desktop-pos/LoveTee.Pos.Installer` (WiX 5): `LoveTeePOS-1.0.0.msi` khoảng 0,8 MB, cài cho mọi người dùng vào
  `C:\Program Files\LoveTee POS`, lối tắt Start Menu + Desktop, kiểm tra .NET 4.8, nâng cấp đè bản cũ, tham số
  `SERVER_URL=`. `desktop-pos/build-msi.ps1` build trọn (frontend → app → wwwroot → msi).
- Frontend: `services/desktop.js` (cầu nối với app), `components/invoices/useReceiptPrinter.jsx`; màn POS tự in khi thanh
  toán và nút In lại, drawer hoá đơn có "In ra máy in"; trong app: trang đăng nhập gọn "LoveTee POS" (không menu shop, không
  Đăng ký, từ chối tài khoản khách), nhân viên và admin vào thẳng `/staff/pos`, nút Cài đặt ở thanh trên; `apiClient` đọc địa
  chỉ API lúc chạy. Trên trình duyệt mọi thứ như cũ (In hóa đơn vẫn dùng hộp thoại in).
- Backend: chi tiết hoá đơn tại quầy có thêm `store.address`, `store.phone` (in trên bill). Chỉ thêm trường, không đổi gì khác.

## Kiểm thử
| Hạng mục | Kết quả |
|---|---|
| `mvn test` | 204 pass |
| `npm run build` / oxlint | OK / 0 lỗi |
| Build app / msi | 0 cảnh báo; ICE validation của WiX qua |
| Bố cục bill | ảnh 203 dpi khổ 80 và 58 mm (mẫu và hoá đơn thật INV202610110017): dấu tiếng Việt đúng, có địa chỉ, SĐT, thu ngân, khách đưa, tiền thừa |
| App chạy với backend test (điều khiển qua DevTools protocol) | đăng nhập trong app (khách bị từ chối, nhân viên vào POS); quét SKU → thanh toán tiền mặt → tự in (máy in "Microsoft Print to PDF" ra file) → In lại; in lại từ drawer Hoá đơn; máy chủ sai → "Không kết nối được máy chủ…"; máy in không tồn tại → báo lỗi, không treo; F11 toàn màn hình 1920×1080 không viền rồi trở lại; hộp Cài đặt hiển thị đúng; chặn điều hướng ra trang ngoài |
| Bộ cài | đọc bảng MSI (tên, phiên bản, UpgradeCode, điều kiện .NET 4.8, lối tắt); bung file bằng `msiexec /a` (không cài) và chạy chính exe đó: bán hàng INV202610110018 tự in thành công |

Chưa thử: cài thật bằng msi lên máy (cần quyền quản trị, ghi vào Program Files / registry) và máy in nhiệt thật.

## Cần lưu ý
1. Mỗi lần sửa frontend muốn đưa vào app thì build lại msi (tăng `<Version>` trong `LoveTee.Pos.csproj`) và cài đè.
2. App gọi API v1 như màn POS web hiện tại; khi màn POS chuyển sang API v2 (giai đoạn 2 của v2) app không cần sửa.
3. Chưa có ngăn kéo tiền và bán khi mất mạng (không chọn ở bước chốt yêu cầu).
