package com.lovetee.common.apidoc;

import java.util.List;

/**
 * Groups (OpenAPI tags) of the API documentation, in display order, each in one area: shop = customers and guests,
 * store = the counter and back office of the one shop (staff and admin), admin = administration. Controllers name their group with these constants.
 */
public final class ApiDocGroups {

    public record Area(String id, String name) {
    }

    public record Group(String name, String description, String area) {
    }

    public static final List<Area> AREAS = List.of(
            new Area("shop", "Khách hàng & công khai"),
            new Area("store", "Cửa hàng (nhân viên + admin)"),
            new Area("admin", "Quản trị (chỉ admin)"));

    public static final String AUTH = "Đăng nhập & tài khoản";
    public static final String AUTH_DESC = "Đăng ký, đăng nhập, làm mới token, hồ sơ và mật khẩu của chính mình.";
    public static final String MY_ACCOUNT = "Tài khoản của tôi";
    public static final String MY_ACCOUNT_DESC = "Khu tài khoản của khách: hồ sơ (email, SĐT chỉ hiện che bớt; đổi phải nhập lại mật khẩu), ảnh đại diện, ID LoveTee, sổ địa chỉ theo đơn vị hành chính 2 cấp.";
    public static final String CATALOG = "Sản phẩm & danh mục";
    public static final String CATALOG_DESC = "Dữ liệu công khai của shop: thông tin cửa hàng, sản phẩm, biến thể và danh mục đang bán. Tồn hiển thị cho khách là số có thể bán (tồn − hàng đang giữ cho đơn online chờ xác nhận).";
    public static final String CART = "Giỏ hàng & đặt hàng";
    public static final String CART_DESC = "Giỏ hàng, xem trước đơn, đặt đơn online, đơn của tôi.";
    public static final String WALLET = "Voucher của khách";
    public static final String WALLET_DESC = "Ví voucher (của mình và của cặp đôi) và kiểm tra mã.";
    public static final String LOVETEE_WALLET = "Ví LoveTee";
    public static final String LOVETEE_WALLET_DESC = "Ví tiền của khách: nạp bằng chuyển khoản (mã LTNAP, cổng thanh toán báo qua webhook; chế độ demo sẵn sàng thay bằng SePay), "
            + "rút về tài khoản ngân hàng đã xác minh của chính mình (LTRUT), thanh toán một phần / toàn bộ đơn online, lịch sử, thống kê chi tiêu. "
            + "Số tài khoản ngân hàng chỉ hiện ****6789.";
    public static final String COUPLE = "Cặp đôi & Love Day";
    public static final String COUPLE_DESC = "Mời ghép đôi, đếm ngày yêu, cột mốc và nhận quà.";
    public static final String CUSTOM = "Áo custom";
    public static final String CUSTOM_DESC = "Khách gửi ý tưởng áo custom (ảnh tham khảo riêng tư, chọn nhanh số lượng / size / màu / kiểu / ngày cần, mô tả, liên hệ SĐT + Zalo); shop gọi tư vấn và báo giá bên ngoài website.";
    public static final String NOTIFY = "Thông báo";
    public static final String NOTIFY_DESC = "Thông báo của tài khoản đang đăng nhập.";
    public static final String POS = "Bán tại quầy (POS)";
    public static final String POS_DESC = "Ca làm, tìm sản phẩm / quét mã, tính tiền và lập hoá đơn tại quầy.";
    public static final String INVOICE = "Hoá đơn";
    public static final String INVOICE_DESC = "Cùng API cho /admin và /staff: một cửa hàng, nhân viên thấy mọi đơn online và mọi hoá đơn tại quầy; chỉ admin hoàn tiền.";
    public static final String CUSTOMER = "Khách hàng";
    public static final String CUSTOMER_DESC = "Cùng API cho /admin và /staff: nhân viên chỉ sửa tên + SĐT; hồ sơ khách của tài khoản quản trị không khoá được ở đây.";
    public static final String STOCK = "Kho hàng";
    public static final String STOCK_DESC = "Một nguồn hàng chung cho đơn online và bán tại quầy: tồn, hàng giữ cho đơn online, phiếu nhập / xuất hàng / xuất huỷ và lịch sử xuất nhập. Xuất hàng và xuất huỷ chỉ admin.";
    public static final String ADMIN_CATEGORY = "Danh mục";
    public static final String ADMIN_CATEGORY_DESC = "Mã DM0001 tự sinh. Không tắt được khi còn sản phẩm đang bán hoặc danh mục con đang hoạt động.";
    public static final String ADMIN_PRODUCT = "Sản phẩm & biến thể";
    public static final String ADMIN_PRODUCT_DESC = "Mã SP000001 và SKU tự sinh. \"Xoá\" là ngừng kinh doanh: ẩn khỏi cửa hàng, số tồn giữ nguyên.";
    public static final String ADMIN_STORE = "Thông tin cửa hàng";
    public static final String ADMIN_STORE_DESC = "Tên, SĐT, email, địa chỉ và lời cảm ơn in trên hoá đơn của cửa hàng duy nhất.";
    public static final String ADMIN_STAFF = "Nhân viên";
    public static final String ADMIN_STAFF_DESC = "Mã NV tự sinh, tạo kèm tài khoản vai trò staff. Nghỉ việc khoá tài khoản.";
    public static final String ADMIN_VOUCHER = "Voucher";
    public static final String ADMIN_VOUCHER_DESC = "Mã do admin đặt hoặc tự sinh VC000001. Voucher đã dùng / đã cấp chỉ được gia hạn, tăng giới hạn, bật / tắt.";
    public static final String ADMIN_GIFT = "Quà tặng";
    public static final String ADMIN_GIFT_DESC = "Quà của voucher quà tặng: 1 SKU giá 0 ₫, nhập kho bằng phiếu nhập, giữ / trừ / hoàn kho theo hoá đơn. Không bán riêng (shop, giỏ, quầy, chương trình giảm giá đều bỏ qua).";
    public static final String ADMIN_PROMOTION = "Chương trình giảm giá";
    public static final String ADMIN_PROMOTION_DESC = "Mã KM000001 tự sinh. Giảm 1–90% giá gốc của các sản phẩm được chọn trong thời gian áp dụng, tính trước voucher. Mỗi sản phẩm chỉ ở một chương trình đang bật tại một thời điểm.";
    public static final String ADMIN_LOVE = "Love Milestone & cặp đôi";
    public static final String ADMIN_LOVE_DESC = "Cột mốc ngày yêu (mã CM001), cặp đôi và quà cần trao.";
    public static final String ADMIN_CUSTOM = "Yêu cầu custom & bảng phí";
    public static final String ADMIN_CUSTOM_DESC = "Yêu cầu custom: xác nhận tiếp nhận hoặc hủy kèm lý do (khách nhận thông báo) và mẫu khách đã làm.";
    public static final String ADMIN_WALLET = "Ví & giao dịch";
    public static final String ADMIN_WALLET_DESC = "Duyệt / chuyển / từ chối yêu cầu rút tiền, theo dõi lệnh nạp (sai số tiền, chuyển sau hạn), ví và tài khoản ngân hàng của khách, điều chỉnh số dư có lý do.";
    public static final String ADMIN_SCHEDULE = "Lịch làm & bảng công";
    public static final String ADMIN_SCHEDULE_DESC = "Ca mẫu, xếp lịch tuần (sao chép tuần), duyệt ca nhân viên đăng ký, bảng công từ giờ mở / đóng ca và lương theo giờ.";
    public static final String ADMIN_MISC = "Tổng quan & tải ảnh";
    public static final String ADMIN_MISC_DESC = "Số liệu tổng quan và tải ảnh lên (danh mục, sản phẩm).";

    public static final List<Group> GROUPS = List.of(
            new Group(AUTH, AUTH_DESC, "shop"),
            new Group(MY_ACCOUNT, MY_ACCOUNT_DESC, "shop"),
            new Group(CATALOG, CATALOG_DESC, "shop"),
            new Group(CART, CART_DESC, "shop"),
            new Group(WALLET, WALLET_DESC, "shop"),
            new Group(LOVETEE_WALLET, LOVETEE_WALLET_DESC, "shop"),
            new Group(COUPLE, COUPLE_DESC, "shop"),
            new Group(CUSTOM, CUSTOM_DESC, "shop"),
            new Group(NOTIFY, NOTIFY_DESC, "shop"),
            new Group(POS, POS_DESC, "store"),
            new Group(INVOICE, INVOICE_DESC, "store"),
            new Group(CUSTOMER, CUSTOMER_DESC, "store"),
            new Group(STOCK, STOCK_DESC, "store"),
            new Group(ADMIN_CATEGORY, ADMIN_CATEGORY_DESC, "admin"),
            new Group(ADMIN_PRODUCT, ADMIN_PRODUCT_DESC, "admin"),
            new Group(ADMIN_STORE, ADMIN_STORE_DESC, "admin"),
            new Group(ADMIN_STAFF, ADMIN_STAFF_DESC, "admin"),
            new Group(ADMIN_VOUCHER, ADMIN_VOUCHER_DESC, "admin"),
            new Group(ADMIN_PROMOTION, ADMIN_PROMOTION_DESC, "admin"),
            new Group(ADMIN_GIFT, ADMIN_GIFT_DESC, "admin"),
            new Group(ADMIN_LOVE, ADMIN_LOVE_DESC, "admin"),
            new Group(ADMIN_CUSTOM, ADMIN_CUSTOM_DESC, "admin"),
            new Group(ADMIN_WALLET, ADMIN_WALLET_DESC, "admin"),
            new Group(ADMIN_SCHEDULE, ADMIN_SCHEDULE_DESC, "admin"),
            new Group(ADMIN_MISC, ADMIN_MISC_DESC, "admin"));

    private ApiDocGroups() {
    }
}
