import { Users, Heart, Award, UserPlus, Search, Download, Eye, History } from 'lucide-react';
import { customersList } from '../../utils/mockData';

const Customers = () => {
  const kpis = [
    { title: 'Tổng khách hàng', value: 1245, icon: <Users className="w-6 h-6 text-blue-500" />, bg: 'bg-blue-50' },
    { title: 'Cặp đôi đăng ký', value: 856, icon: <Heart className="w-6 h-6 text-primary-500" />, bg: 'bg-primary-50' },
    { title: 'Khách hàng thân thiết', value: 320, icon: <Award className="w-6 h-6 text-yellow-500" />, bg: 'bg-yellow-50' },
    { title: 'Khách mới tháng này', value: 45, icon: <UserPlus className="w-6 h-6 text-green-500" />, bg: 'bg-green-50' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Quản lý Khách hàng</h2>
          <p className="text-sm text-gray-500 mt-1">Quản lý thông tin, hạng thành viên và lịch sử mua hàng.</p>
        </div>
        <button className="px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-gray-50 transition-colors">
          <Download className="w-4 h-4" /> Xuất dữ liệu
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, index) => (
          <div key={index} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500 mb-1">{kpi.title}</p>
              <h3 className="text-2xl font-bold text-gray-900">{kpi.value}</h3>
            </div>
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${kpi.bg}`}>
              {kpi.icon}
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col md:flex-row justify-between gap-4">
        <div className="relative w-full md:w-96">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input 
            type="text" 
            placeholder="Tìm theo tên, email, SĐT..." 
            className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200"
          />
        </div>
        <div className="flex gap-3">
          <select className="bg-white border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200">
            <option>Hạng thành viên (Tất cả)</option>
            <option>New</option>
            <option>Couple</option>
            <option>Loyal</option>
            <option>VIP</option>
          </select>
          <select className="bg-white border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200">
            <option>Trạng thái (Tất cả)</option>
            <option>Hoạt động</option>
            <option>Tạm khóa</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-primary-50 text-gray-600 font-medium">
              <tr>
                <th className="px-6 py-4 rounded-tl-2xl w-12"><input type="checkbox" className="rounded text-primary-500 focus:ring-primary-500" /></th>
                <th className="px-6 py-4">Khách hàng</th>
                <th className="px-6 py-4">Email / SĐT</th>
                <th className="px-6 py-4 text-center">Số đơn</th>
                <th className="px-6 py-4">Tổng chi tiêu</th>
                <th className="px-6 py-4">Ngày yêu</th>
                <th className="px-6 py-4">Hạng</th>
                <th className="px-6 py-4 rounded-tr-2xl text-center">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {customersList.map((customer, i) => (
                <tr key={i} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4"><input type="checkbox" className="rounded text-primary-500 focus:ring-primary-500" /></td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 font-bold text-xs shrink-0">
                        {customer.name.charAt(0)}
                      </div>
                      <span className="font-medium text-gray-900">{customer.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-gray-900">{customer.email}</p>
                    <p className="text-xs text-gray-500">{customer.phone}</p>
                  </td>
                  <td className="px-6 py-4 text-center font-medium text-gray-700">{customer.orders}</td>
                  <td className="px-6 py-4 font-bold text-gray-900">{customer.spent.toLocaleString('vi-VN')}đ</td>
                  <td className="px-6 py-4 text-gray-600">{customer.loveDate}</td>
                  <td className="px-6 py-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                      customer.rank === 'VIP' ? 'bg-gradient-to-r from-yellow-200 to-yellow-400 text-yellow-900 shadow-sm' :
                      customer.rank === 'Loyal' ? 'bg-blue-100 text-blue-700' :
                      customer.rank === 'Couple' ? 'bg-primary-100 text-primary-700' :
                      'bg-gray-100 text-gray-700'
                    }`}>
                      {customer.rank}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <div className="flex justify-center gap-2 text-gray-400">
                      <button className="hover:text-primary-600 p-1 bg-white border border-gray-200 rounded-lg shadow-sm" title="Xem hồ sơ"><Eye className="w-4 h-4" /></button>
                      <button className="hover:text-primary-600 p-1 bg-white border border-gray-200 rounded-lg shadow-sm" title="Lịch sử mua hàng"><History className="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t border-gray-100 flex items-center justify-between text-sm text-gray-500 bg-gray-50/50">
          <p>Hiển thị 1-4 của 1245 khách hàng</p>
          <div className="flex gap-1">
            <button className="px-3 py-1 border border-gray-200 rounded hover:bg-gray-50 bg-white">Trước</button>
            <button className="px-3 py-1 bg-primary-600 text-white font-medium rounded shadow-sm">1</button>
            <button className="px-3 py-1 hover:bg-gray-50 rounded bg-white border border-transparent">2</button>
            <button className="px-3 py-1 border border-gray-200 rounded hover:bg-gray-50 bg-white">Sau</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Customers;
