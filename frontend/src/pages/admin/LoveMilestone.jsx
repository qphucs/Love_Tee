import { CalendarHeart, Gift, Heart, Settings2, BellRing, Check, Send } from 'lucide-react';
import { milestones } from '../../utils/mockData';

const LoveMilestone = () => {
  const milestoneConfig = [
    { name: 'Khởi đầu', days: 100, reward: 'Voucher 10%', condition: 'Đã tạo hồ sơ & có avatar', active: true },
    { name: '1 Năm Yêu Nhau', days: 365, reward: 'Voucher 25% + Hộp quà', condition: 'Phát sinh 1 đơn hàng bất kỳ', active: true },
    { name: 'Mốc 500 Ngày', days: 500, reward: 'Mua 1 Tặng 1', condition: 'Phát sinh tổng chi tiêu > 1 triệu', active: true },
    { name: 'Tình yêu Vĩnh cửu', days: 1000, reward: 'Áo Custom Miễn Phí', condition: 'Thành viên Loyal trở lên', active: false },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <CalendarHeart className="w-6 h-6 text-primary-500" /> Love Milestone
          </h2>
          <p className="text-sm text-gray-500 mt-1">Quản lý và thiết lập phần thưởng tự động theo số ngày yêu của cặp đôi.</p>
        </div>
        <button className="px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-gray-50 transition-colors shadow-sm">
          <Settings2 className="w-4 h-4" /> Cấu hình Automation
        </button>
      </div>

      {/* Milestone Config Grid */}
      <h3 className="font-bold text-gray-900 text-lg">Cấu hình Cột mốc</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 relative">
        {/* Connection line hidden on small screens */}
        <div className="hidden lg:block absolute top-1/2 left-10 right-10 h-0.5 bg-gray-200 -z-10 -translate-y-1/2"></div>
        
        {milestoneConfig.map((m, i) => (
          <div key={i} className={`bg-white rounded-3xl p-6 border-2 transition-all relative ${m.active ? 'border-primary-200 shadow-soft' : 'border-gray-100 opacity-70'}`}>
            <div className="flex justify-between items-start mb-4">
              <div className={`w-14 h-14 rounded-full flex items-center justify-center shrink-0 border-4 border-white shadow-sm ${m.active ? 'bg-primary-500 text-white' : 'bg-gray-200 text-gray-500'}`}>
                <Heart className="w-6 h-6" />
              </div>
              {/* Toggle Switch */}
              <div className={`w-10 h-5 rounded-full p-0.5 cursor-pointer flex items-center ${m.active ? 'bg-green-500 justify-end' : 'bg-gray-300 justify-start'}`}>
                <div className="w-4 h-4 bg-white rounded-full shadow-sm"></div>
              </div>
            </div>
            
            <h4 className="font-bold text-gray-900 text-lg mb-1">{m.name}</h4>
            <p className="text-primary-600 font-black text-xl mb-4">{m.days} <span className="text-sm font-medium text-gray-500">Ngày</span></p>
            
            <div className="space-y-3 pt-4 border-t border-gray-50 text-sm">
              <div className="flex items-start gap-2">
                <Gift className="w-4 h-4 text-primary-500 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-gray-700">Phần thưởng:</p>
                  <p className="text-gray-900 font-bold">{m.reward}</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Check className="w-4 h-4 text-green-500 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-gray-700">Điều kiện:</p>
                  <p className="text-gray-500">{m.condition}</p>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Upcoming Milestones Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mt-8">
        <div className="p-6 border-b border-gray-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-gray-50/50">
          <div>
            <h3 className="font-bold text-gray-900 flex items-center gap-2">
              <BellRing className="w-5 h-5 text-orange-500" /> Cặp đôi sắp tới mốc kỷ niệm
            </h3>
            <p className="text-sm text-gray-500 mt-1">Danh sách cần gửi voucher phần thưởng trong vòng 7 ngày tới.</p>
          </div>
          <button className="px-4 py-2 bg-primary-600 text-white rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-primary-700 transition-colors shadow-sm">
            <Send className="w-4 h-4" /> Gửi hàng loạt (2)
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-white text-gray-600 font-medium border-b border-gray-100">
              <tr>
                <th className="px-6 py-4 w-12"><input type="checkbox" className="rounded text-primary-500 focus:ring-primary-500" /></th>
                <th className="px-6 py-4">Cặp đôi</th>
                <th className="px-6 py-4 text-center">Số ngày hiện tại</th>
                <th className="px-6 py-4 text-center">Mốc sắp đạt</th>
                <th className="px-6 py-4">Ngày đạt</th>
                <th className="px-6 py-4">Phần thưởng dự kiến</th>
                <th className="px-6 py-4">Trạng thái gửi</th>
                <th className="px-6 py-4 text-center">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {milestones.map((m, i) => (
                <tr key={i} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4"><input type="checkbox" className="rounded text-primary-500 focus:ring-primary-500" /></td>
                  <td className="px-6 py-4 font-bold text-gray-900">{m.couple}</td>
                  <td className="px-6 py-4 text-center">
                    <span className="bg-primary-50 text-primary-700 px-2.5 py-1 rounded-lg font-bold">{m.days}</span>
                  </td>
                  <td className="px-6 py-4 text-center font-bold text-primary-600">{m.nextMilestone}</td>
                  <td className="px-6 py-4 text-gray-600 font-medium">{m.reachDate}</td>
                  <td className="px-6 py-4 text-gray-900 font-medium">{m.reward}</td>
                  <td className="px-6 py-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                      m.status === 'Đã tự động gửi' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'
                    }`}>
                      {m.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-center">
                    {m.status === 'Chưa gửi' ? (
                      <button className="px-3 py-1.5 bg-white border border-primary-200 text-primary-600 rounded-lg text-xs font-bold hover:bg-primary-50 transition-colors">
                        Gửi Voucher
                      </button>
                    ) : (
                      <span className="text-xs text-gray-400 font-medium italic">Đã xử lý</span>
                    )}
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

export default LoveMilestone;
