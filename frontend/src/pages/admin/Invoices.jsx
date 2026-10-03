import { useState } from 'react';
import { Download, Plus, Search, Filter, Eye, MoreHorizontal } from 'lucide-react';
import { detailedOrders } from '../../utils/mockData';
import ManualOrderDrawer from './ManualOrderDrawer';

const Orders = () => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const kpis = [
    { title: 'Tổng đơn', value: 342, color: 'text-primary-600', bg: 'bg-primary-50' },
    { title: 'Đang xử lý', value: 45, color: 'text-orange-600', bg: 'bg-orange-50' },
    { title: 'Đang giao', value: 28, color: 'text-blue-600', bg: 'bg-blue-50' },
    { title: 'Hoàn thành', value: 256, color: 'text-green-600', bg: 'bg-green-50' },
    { title: 'Đã hủy', value: 13, color: 'text-red-600', bg: 'bg-red-50' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h2 className="text-xl font-bold text-gray-900">Quản lý Đơn hàng</h2>
        <div className="flex gap-3">
          <button className="px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-gray-50 transition-colors">
            <Download className="w-4 h-4" /> Xuất Excel
          </button>
          <button 
            onClick={() => setIsDrawerOpen(true)}
            className="px-4 py-2 bg-primary-600 text-white rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-primary-700 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" /> Tạo đơn thủ công
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {kpis.map((kpi, index) => (
          <div key={index} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex flex-col items-center justify-center text-center">
            <p className="text-sm text-gray-500 mb-1">{kpi.title}</p>
            <p className={`text-2xl font-bold ${kpi.color}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <div className="flex flex-col lg:flex-row justify-between gap-4">
          <div className="relative w-full lg:w-96">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input 
              type="text" 
              placeholder="Mã đơn, tên khách, SĐT..." 
              className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <select className="bg-white border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 min-w-[140px]">
              <option>Tất cả trạng thái</option>
              <option>Chờ xác nhận</option>
              <option>Đang xử lý</option>
              <option>Đang giao</option>
              <option>Hoàn thành</option>
              <option>Đã hủy</option>
            </select>
            <select className="bg-white border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 min-w-[160px]">
              <option>Thanh toán: Tất cả</option>
              <option>COD</option>
              <option>Chuyển khoản</option>
              <option>Ví điện tử</option>
            </select>
            <button className="px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-gray-50">
              <Filter className="w-4 h-4" /> Khoảng ngày
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-primary-50 text-gray-600 font-medium">
              <tr>
                <th className="px-6 py-4 rounded-tl-2xl w-12"><input type="checkbox" className="rounded text-primary-500 focus:ring-primary-500" /></th>
                <th className="px-6 py-4">Mã ĐH</th>
                <th className="px-6 py-4">Khách hàng</th>
                <th className="px-6 py-4">Sản phẩm</th>
                <th className="px-6 py-4">Ngày đặt</th>
                <th className="px-6 py-4">Tổng tiền</th>
                <th className="px-6 py-4">Thanh toán</th>
                <th className="px-6 py-4">Trạng thái</th>
                <th className="px-6 py-4 rounded-tr-2xl text-center">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {detailedOrders.map((order, i) => (
                <tr key={i} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4"><input type="checkbox" className="rounded text-primary-500 focus:ring-primary-500" /></td>
                  <td className="px-6 py-4 font-medium text-primary-600 cursor-pointer">{order.id}</td>
                  <td className="px-6 py-4">
                    <p className="font-medium text-gray-900">{order.customer}</p>
                    <p className="text-xs text-gray-500">{order.phone}</p>
                  </td>
                  <td className="px-6 py-4 text-gray-600 max-w-[200px] truncate" title={order.products}>{order.products}</td>
                  <td className="px-6 py-4 text-gray-500">{order.date}</td>
                  <td className="px-6 py-4 font-bold text-gray-900">{order.total.toLocaleString('vi-VN')}đ</td>
                  <td className="px-6 py-4 text-gray-600">{order.payment}</td>
                  <td className="px-6 py-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                      order.status === 'Đang giao' ? 'bg-blue-100 text-blue-700' :
                      order.status === 'Hoàn thành' ? 'bg-green-100 text-green-700' :
                      order.status === 'Chờ xác nhận' ? 'bg-purple-100 text-purple-700' :
                      order.status === 'Đang xử lý' ? 'bg-orange-100 text-orange-700' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {order.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <div className="flex justify-center gap-2 text-gray-400">
                      <button className="hover:text-primary-600 p-1" title="Xem chi tiết"><Eye className="w-4 h-4" /></button>
                      <button className="hover:text-gray-600 p-1"><MoreHorizontal className="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t border-gray-100 flex items-center justify-between text-sm text-gray-500">
          <p>Hiển thị 1-5 của 342 đơn hàng</p>
          <div className="flex gap-1">
            <button className="px-3 py-1 border border-gray-200 rounded hover:bg-gray-50">Trước</button>
            <button className="px-3 py-1 bg-primary-50 text-primary-600 font-medium rounded">1</button>
            <button className="px-3 py-1 hover:bg-gray-50 rounded">2</button>
            <button className="px-3 py-1 border border-gray-200 rounded hover:bg-gray-50">Sau</button>
          </div>
        </div>
      </div>

      <ManualOrderDrawer isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} />
    </div>
  );
};

export default Orders;
