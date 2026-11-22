import { useState } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import MoneyText from '../shared/MoneyText';

const CATEGORY_DATA = [
  { name: 'Áo thun đôi', value: 45200000, color: '#f43f5e' },
  { name: 'Áo Hoodie Couple', value: 32000000, color: '#3b82f6' },
  { name: 'Áo Sweater & Nỉ', value: 24500000, color: '#10b981' },
  { name: 'Áo Sơ Mi Cặp', value: 15800000, color: '#f59e0b' },
  { name: 'Phụ kiện cặp đôi', value: 7900000, color: '#8b5cf6' },
];

const REGION_DATA = [
  { name: 'Nội tỉnh TP.HCM', value: 72400000, color: '#3b82f6' },
  { name: 'Miền Nam (Ngoại tỉnh)', value: 28500000, color: '#10b981' },
  { name: 'Miền Trung', value: 16200000, color: '#f59e0b' },
  { name: 'Miền Bắc', value: 8300000, color: '#f43f5e' },
];

export const RevenueChart = ({ categoryData = CATEGORY_DATA, regionData = REGION_DATA }) => {
  const [segmentBy, setSegmentBy] = useState('category'); // 'category' | 'region'

  const currentData = segmentBy === 'category' ? categoryData : regionData;
  const totalRevenue = currentData.reduce((sum, item) => sum + Number(item.value || 0), 0);

  const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      const percent = totalRevenue > 0 ? ((data.value / totalRevenue) * 100).toFixed(1) : 0;
      return (
        <div className="bg-white rounded-xl shadow-lg border border-gray-100 p-3 text-xs">
          <p className="font-semibold text-gray-900 mb-1">{data.name}</p>
          <p className="text-primary-600 font-bold">
            Doanh thu: {data.value.toLocaleString('vi-VN')} ₫
          </p>
          <p className="text-gray-500 mt-0.5">Tỷ trọng: {percent}%</p>
        </div>
      );
    }
    return null;
  };

  return (
    <section className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h3 className="text-lg font-bold text-gray-900">Biểu đồ cơ cấu doanh thu</h3>
          <p className="text-xs text-gray-500 mt-0.5">Phân tích doanh thu theo danh mục sản phẩm và khu vực giao hàng</p>
        </div>
        <div className="inline-flex rounded-xl bg-gray-100 p-1">
          <button
            type="button"
            onClick={() => setSegmentBy('category')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
              segmentBy === 'category' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Theo danh mục
          </button>
          <button
            type="button"
            onClick={() => setSegmentBy('region')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
              segmentBy === 'region' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Theo khu vực
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Pie/Donut Chart */}
        <div className="lg:col-span-7 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={currentData}
                cx="50%"
                cy="50%"
                innerRadius={65}
                outerRadius={105}
                paddingAngle={4}
                dataKey="value"
                label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                labelLine={false}
              >
                {currentData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip content={<CustomTooltip />} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Legend / Table summary */}
        <div className="lg:col-span-5 space-y-3">
          <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
            {segmentBy === 'category' ? 'Danh mục sản phẩm' : 'Khu vực địa lý'}
          </div>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {currentData.map((item, idx) => {
              const percent = totalRevenue > 0 ? ((item.value / totalRevenue) * 100).toFixed(1) : 0;
              return (
                <div key={idx} className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50/80 border border-gray-100 text-xs">
                  <div className="flex items-center gap-2 min-w-0 pr-2">
                    <span className="w-3 h-3 rounded-md shrink-0" style={{ backgroundColor: item.color }} />
                    <span className="font-medium text-gray-800 truncate">{item.name}</span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-bold text-gray-900 block"><MoneyText value={item.value} /></span>
                    <span className="text-[11px] text-gray-500">{percent}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

export default RevenueChart;
