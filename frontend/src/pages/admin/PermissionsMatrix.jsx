import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck, UserCheck, Users, Lock, CheckCircle2, XCircle, ArrowUpRight, Sparkles
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';

const PERMISSION_GROUPS = [
  {
    group: 'Bán hàng & Đơn hàng',
    permissions: [
      { name: 'Mua hàng trực tuyến', customer: true, staff: false, admin: true, note: 'Nhân viên mở trang mua sắm sẽ được chuyển về POS' },
      { name: 'Bán hàng tại quầy (POS)', customer: false, staff: true, admin: true, note: 'Đăng nhập là bán được, không cần mở ca; thanh toán tiền mặt hoặc chuyển khoản' },
      { name: 'Xem lịch sử đơn hàng cá nhân', customer: true, staff: false, admin: true, note: 'Tra cứu trong mục Tài khoản' },
      { name: 'Xử lý đơn online & hoá đơn POS', customer: false, staff: true, admin: true, note: 'Xác nhận, giao hàng, hoàn tất; nhân viên chỉ xem hoá đơn POS của cửa hàng mình' },
      { name: 'Huỷ đơn hàng', customer: true, staff: true, admin: true, note: 'Khách tự huỷ đơn của mình khi còn chờ xác nhận / đã xác nhận' },
      { name: 'Hoàn tiền', customer: false, staff: false, admin: true, note: 'Chỉ Quản trị viên được hoàn tiền đơn đã hoàn tất' },
    ],
  },
  {
    group: 'Sản phẩm & Danh mục & Kho',
    permissions: [
      { name: 'Xem danh mục & sản phẩm', customer: true, staff: true, admin: true, note: 'Công khai cho toàn bộ khách hàng và nhân sự' },
      { name: 'Thêm mới / Chỉnh sửa sản phẩm', customer: false, staff: false, admin: true, note: 'Quản trị viên cấu hình biến thể, màu sắc, giá bán' },
      { name: 'Quản lý danh mục & phân cấp', customer: false, staff: false, admin: true, note: 'Tạo mã danh mục, hình ảnh minh họa' },
      { name: 'Kiểm tra số tồn & Tra cứu', customer: false, staff: true, admin: true, note: 'Nhân viên tra cứu số lượng tồn khi bán' },
      { name: 'Nhập hàng', customer: false, staff: true, admin: true, note: 'Nhân viên lập phiếu tại cửa hàng của mình; admin ở tất cả cửa hàng' },
      { name: 'Xuất huỷ hàng hỏng', customer: false, staff: false, admin: true, note: 'Chỉ Quản trị viên được lập phiếu xuất huỷ' },
    ],
  },
  {
    group: 'Áo đôi Custom (Thiết kế riêng)',
    permissions: [
      { name: 'Tự thiết kế áo & gửi yêu cầu custom', customer: true, staff: false, admin: true, note: 'Studio thiết kế áo đôi 2 mặt với văn bản, sticker' },
      { name: 'Xem & duyệt báo giá yêu cầu custom', customer: false, staff: false, admin: true, note: 'Admin duyệt mẫu, tính phụ phí in thêu' },
      { name: 'Cấu hình bảng phí custom (Fee Rules)', customer: false, staff: false, admin: true, note: 'Định mức giá in mặt trước/sau, ký tự, thêu tay' },
    ],
  },
  {
    group: 'Khách hàng & Tình yêu Love Day',
    permissions: [
      { name: 'Tạo hồ sơ cặp đôi & đếm ngày yêu', customer: true, staff: false, admin: true, note: 'Cặp đôi nhận voucher tự động theo các mốc' },
      { name: 'Tìm, xem, tạo mới khách hàng', customer: false, staff: true, admin: true, note: 'Nhân viên chỉ sửa được tên và số điện thoại' },
      { name: 'Quản lý cột mốc Love Milestones', customer: false, staff: false, admin: true, note: 'Cấu hình ngày kỷ niệm & voucher thưởng' },
      { name: 'Khóa / Mở khóa tài khoản khách hàng', customer: false, staff: false, admin: true, note: 'Admin quản lý trạng thái tài khoản' },
    ],
  },
  {
    group: 'Tài chính & Ví LoveTee',
    permissions: [
      { name: 'Nạp tiền vào Ví LoveTee & Thanh toán', customer: true, staff: false, admin: true, note: 'Chuyển khoản theo lệnh nạp, ghi nhận qua webhook (SePay chưa tích hợp)' },
      { name: 'Tạo yêu cầu rút tiền về tài khoản ngân hàng', customer: true, staff: false, admin: true, note: 'Áp dụng cho số dư ví hợp lệ' },
      { name: 'Duyệt giao dịch nạp / rút & đối soát', customer: false, staff: false, admin: true, note: 'Admin duyệt lệnh rút và kiểm tra webhook' },
    ],
  },
  {
    group: 'Quản trị nhân sự & Hệ thống',
    permissions: [
      { name: 'Tạo tài khoản & hồ sơ nhân viên', customer: false, staff: false, admin: true, note: 'Mỗi nhân viên thuộc đúng một cửa hàng' },
      { name: 'Khóa / Đặt lại mật khẩu nhân viên', customer: false, staff: false, admin: true, note: 'Admin quản lý quyền truy cập của đội ngũ' },
      { name: 'Cài đặt cửa hàng, Logo, Thông tin liên hệ', customer: false, staff: false, admin: true, note: 'Định cấu hình hóa đơn và tài khoản nhận tiền' },
      { name: 'Xem tài liệu API', customer: false, staff: false, admin: true, note: 'Trang "Tài liệu API" trong khu quản trị' },
    ],
  },
];

const ROLES_INFO = [
  {
    role: 'customer',
    name: 'Khách hàng',
    badge: 'bg-pinky-100 text-pinky-800 border-pinky-200',
    icon: Users,
    desc: 'Tài khoản người dùng mua sắm thời trang cặp đôi, thiết kế áo custom, tạo hồ sơ Love Day và quản lý Ví cá nhân.',
    count: 'Người dùng cuối',
  },
  {
    role: 'staff',
    name: 'Nhân viên cửa hàng',
    badge: 'bg-blue-100 text-blue-800 border-blue-200',
    icon: UserCheck,
    desc: 'Đội ngũ trực quầy bán lẻ: bán hàng tại quầy (POS), xử lý đơn online, nhập hàng và quản lý khách hàng tại cửa hàng của mình.',
    count: 'Nhân sự bán lẻ',
  },
  {
    role: 'admin',
    name: 'Quản trị viên',
    badge: 'bg-primary-100 text-primary-800 border-primary-200',
    icon: ShieldCheck,
    desc: 'Toàn quyền điều hành: Sản phẩm, kho bãi, chương trình khuyến mãi, duyệt rút ví, quản lý nhân viên và thiết lập hệ thống.',
    count: 'Toàn quyền',
  },
];

export default function PermissionsMatrix() {
  const [selectedFilter, setSelectedFilter] = useState('all');

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Phân quyền & Vai trò"
        subtitle="Hệ thống kiểm soát truy cập dựa trên vai trò (RBAC) cho nền tảng thời trang cặp đôi Love Tee"
        action={
          <Link
            to="/admin/staff"
            className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-primary-600 to-rose-500 hover:from-primary-700 hover:to-rose-600 text-white font-medium rounded-xl text-sm shadow-sm transition-all"
          >
            <UserCheck className="w-4 h-4" /> Quản lý danh sách nhân viên
            <ArrowUpRight className="w-4 h-4" />
          </Link>
        }
      />

      {/* Role Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {ROLES_INFO.map((r) => {
          const Icon = r.icon;
          return (
            <div
              key={r.role}
              className="bg-white rounded-2xl p-5 border border-rose-100/70 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group"
            >
              <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-rose-100/40 to-transparent rounded-bl-full pointer-events-none group-hover:scale-110 transition-transform" />
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-primary-600 flex items-center justify-center border border-rose-100">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-base">{r.name}</h3>
                  <span className={`text-[11px] font-mono px-2 py-0.5 rounded-full border ${r.badge}`}>
                    ROLE_{r.role.toUpperCase()}
                  </span>
                </div>
              </div>
              <p className="text-sm text-gray-600 leading-relaxed mb-3">{r.desc}</p>
              <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                <span>Phạm vi tác vụ:</span>
                <span className="font-medium text-gray-800">{r.count}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Security Architecture Highlights */}
      <div className="bg-gradient-to-r from-rose-50 via-pinky-50/50 to-warm-50 rounded-2xl p-5 border border-rose-100/80 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-white text-primary-600 flex items-center justify-center shrink-0 shadow-xs border border-rose-100">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-gray-900 text-sm">Cơ chế bảo mật nhiều tầng (Multi-tier Security)</h4>
            <p className="text-xs text-gray-600 mt-0.5">
              Frontend bảo vệ bằng component <code className="bg-white/80 px-1.5 py-0.5 rounded border border-rose-200 text-primary-700 font-mono text-[11px]">RequireRole</code> & <code className="bg-white/80 px-1.5 py-0.5 rounded border border-rose-200 text-primary-700 font-mono text-[11px]">ProtectedRoute</code>. Backend xác thực kép qua Spring Security JWT Bearer Filter và phương thức <code className="bg-white/80 px-1.5 py-0.5 rounded border border-rose-200 text-primary-700 font-mono text-[11px]">StaffAccessService</code>.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-emerald-700 text-xs font-medium rounded-xl border border-emerald-200 shadow-xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Token JWT hợp lệ
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-primary-700 text-xs font-medium rounded-xl border border-rose-200 shadow-xs">
            <Sparkles className="w-4 h-4 text-primary-600" /> BCrypt mã hóa
          </span>
        </div>
      </div>

      {/* Permission Matrix Table */}
      <div className="bg-white rounded-2xl border border-rose-100/80 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-gray-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-gray-900 text-lg flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-primary-600" /> Bảng ma trận phân quyền chi tiết
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Chi tiết các quyền hạn được cấp theo vai trò trong toàn bộ các phân hệ của Love Tee
            </p>
          </div>
          <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl text-xs font-medium">
            <button
              type="button"
              onClick={() => setSelectedFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                selectedFilter === 'all' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Tất cả
            </button>
            <button
              type="button"
              onClick={() => setSelectedFilter('staff')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                selectedFilter === 'staff' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Quyền Nhân viên
            </button>
            <button
              type="button"
              onClick={() => setSelectedFilter('admin')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                selectedFilter === 'admin' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Đặc quyền Admin
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-rose-50/50 border-b border-rose-100 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                <th className="py-3 px-5 w-1/3">Tác vụ / Chức năng</th>
                <th className="py-3 px-4 text-center w-28">Khách hàng</th>
                <th className="py-3 px-4 text-center w-28">Nhân viên</th>
                <th className="py-3 px-4 text-center w-28">Quản trị viên</th>
                <th className="py-3 px-5">Ghi chú nghiệp vụ & Điều kiện</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {PERMISSION_GROUPS.map((grp) => {
                const filteredPermissions = grp.permissions.filter((p) => {
                  if (selectedFilter === 'staff') return p.staff;
                  if (selectedFilter === 'admin') return !p.staff && p.admin;
                  return true;
                });

                if (filteredPermissions.length === 0) return null;

                return (
                  <tr key={grp.group} className="contents">
                    <tr className="bg-warm-50/70 border-t border-b border-rose-100/60">
                      <td colSpan={5} className="py-2.5 px-5 font-bold text-xs uppercase tracking-wide text-primary-800">
                        {grp.group}
                      </td>
                    </tr>
                    {filteredPermissions.map((perm) => (
                      <tr key={perm.name} className="hover:bg-rose-50/20 transition-colors">
                        <td className="py-3 px-5 font-medium text-gray-800">{perm.name}</td>
                        <td className="py-3 px-4 text-center">
                          {perm.customer ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-500 mx-auto" />
                          ) : (
                            <XCircle className="w-5 h-5 text-gray-300 mx-auto" />
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {perm.staff ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-500 mx-auto" />
                          ) : (
                            <XCircle className="w-5 h-5 text-gray-300 mx-auto" />
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {perm.admin ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-500 mx-auto" />
                          ) : (
                            <XCircle className="w-5 h-5 text-gray-300 mx-auto" />
                          )}
                        </td>
                        <td className="py-3 px-5 text-xs text-gray-500 leading-relaxed">{perm.note}</td>
                      </tr>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
