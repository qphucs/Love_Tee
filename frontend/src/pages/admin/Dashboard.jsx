import { DollarSign, ShoppingBag, Paintbrush, Users, TrendingUp, AlertCircle } from 'lucide-react';
import { adminStats, orders } from '../../utils/mockData';

const Dashboard = () => {
  const statCards = [
    { title: 'Tổng Doanh Thu', value: adminStats.revenue, icon: <DollarSign className="w-6 h-6 text-green-500" />, trend: '+12.5%', color: 'bg-green-50' },
    { title: 'Tổng Đơn Hàng', value: adminStats.orders, icon: <ShoppingBag className="w-6 h-6 text-blue-500" />, trend: '+8.2%', color: 'bg-blue-50' },
    { title: 'Yêu Cầu Custom', value: adminStats.customRequests, icon: <Paintbrush className="w-6 h-6 text-purple-500" />, trend: '+15.3%', color: 'bg-purple-50' },
    { title: 'Cặp Đôi Đăng Ký', value: adminStats.newCouples, icon: <Users className="w-6 h-6 text-pink-500" />, trend: '+22.4%', color: 'bg-pink-50' },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((stat, i) => (
          <div key={i} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex items-start justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500 mb-1">{stat.title}</p>
              <h3 className="text-2xl font-bold text-gray-900 mb-2">{stat.value}</h3>
              <div className="flex items-center text-sm font-medium text-green-600 gap-1">
                <TrendingUp className="w-4 h-4" /> {stat.trend} so với tháng trước
              </div>
            </div>
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${stat.color}`}>
              {stat.icon}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart Area (Mock) */}
        <div className="lg:col-span-2 bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <div className="flex items-center justify-between mb-6">
            <h3 className="font-bold text-gray-900">Biểu đồ doanh thu</h3>
            <select className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-1 text-sm focus:outline-none">
              <option>7 ngày qua</option>
              <option>30 ngày qua</option>
              <option>Năm nay</option>
            </select>
          </div>
          <div className="h-64 flex items-end justify-between gap-2 pb-6 border-b border-gray-100">
            {[40, 70, 45, 90, 65, 85, 110].map((h, i) => (
              <div key={i} className="w-full bg-primary-100 rounded-t-lg relative group">
                <div 
                  className="absolute bottom-0 w-full bg-primary-500 rounded-t-lg transition-all duration-500 group-hover:bg-primary-600" 
                  style={{ height: `${h}%` }}
                ></div>
              </div>
            ))}
          </div>
          <div className="flex justify-between mt-4 text-xs text-gray-400 px-2">
            <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span>
          </div>
        </div>

        {/* Alerts & Activities */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
            <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-orange-500" /> Cảnh báo tồn kho
            </h3>
            <div className="space-y-4">
              <div className="flex justify-between items-center pb-3 border-b border-gray-50">
                <span className="text-sm font-medium text-gray-700">Áo Hoodie Couple "Endless Love"</span>
                <span className="text-xs bg-red-100 text-red-600 px-2 py-1 rounded font-bold">Còn 5</span>
              </div>
              <div className="flex justify-between items-center pb-3 border-b border-gray-50">
                <span className="text-sm font-medium text-gray-700">Áo Phông Đôi "Better Together"</span>
                <span className="text-xs bg-orange-100 text-orange-600 px-2 py-1 rounded font-bold">Còn 12</span>
              </div>
            </div>
            <button className="w-full mt-4 text-sm font-medium text-primary-600 hover:text-primary-700">Xem tất cả</button>
          </div>
          
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
            <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-green-500" /> Voucher hiệu quả
            </h3>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <div>
                  <p className="text-sm font-bold text-gray-900">LOVEDAY2023</p>
                  <p className="text-xs text-gray-500">Giảm 50K - 145 lượt dùng</p>
                </div>
                <span className="text-sm font-medium text-green-600">+7.25M</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Orders */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex justify-between items-center">
          <h3 className="font-bold text-gray-900">Đơn hàng mới nhất</h3>
          <button className="text-sm font-medium text-primary-600">Xem tất cả</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-gray-500">
              <tr>
                <th className="px-6 py-4 font-medium">Mã ĐH</th>
                <th className="px-6 py-4 font-medium">Khách hàng</th>
                <th className="px-6 py-4 font-medium">Ngày đặt</th>
                <th className="px-6 py-4 font-medium">Tổng tiền</th>
                <th className="px-6 py-4 font-medium">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {orders.map((order, i) => (
                <tr key={i} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 font-medium text-gray-900">{order.id}</td>
                  <td className="px-6 py-4 text-gray-600">{order.customer}</td>
                  <td className="px-6 py-4 text-gray-600">{order.date}</td>
                  <td className="px-6 py-4 font-medium text-gray-900">{order.total.toLocaleString('vi-VN')}đ</td>
                  <td className="px-6 py-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                      order.status === 'Đang giao' ? 'bg-blue-100 text-blue-700' :
                      order.status === 'Hoàn thành' ? 'bg-green-100 text-green-700' :
                      order.status === 'Chờ xử lý' ? 'bg-orange-100 text-orange-700' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {order.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
