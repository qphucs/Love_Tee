import { useState } from 'react';
import { Check, X, Send, Image as ImageIcon, MessageSquare, Clock } from 'lucide-react';
import { customRequests } from '../../utils/mockData';

const CustomRequests = () => {
  const [selectedReq, setSelectedReq] = useState(customRequests[0]);

  const kpis = [
    { title: 'Yêu cầu mới', value: 8, color: 'text-primary-600', bg: 'bg-primary-50' },
    { title: 'Chờ duyệt', value: 3, color: 'text-orange-600', bg: 'bg-orange-50' },
    { title: 'Đang thiết kế', value: 5, color: 'text-blue-600', bg: 'bg-blue-50' },
    { title: 'Đã hoàn thành', value: 124, color: 'text-green-600', bg: 'bg-green-50' },
  ];

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-gray-900">Yêu cầu Custom Áo Đôi</h2>
        <p className="text-sm text-gray-500 mt-1">Quản lý và xử lý các mẫu thiết kế áo theo yêu cầu từ khách hàng.</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 flex-shrink-0">
        {kpis.map((kpi, index) => (
          <div key={index} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center justify-between">
            <span className="text-sm text-gray-600 font-medium">{kpi.title}</span>
            <span className={`text-xl font-bold px-3 py-1 rounded-lg ${kpi.bg} ${kpi.color}`}>{kpi.value}</span>
          </div>
        ))}
      </div>

      <div className="flex-1 flex gap-6 overflow-hidden pb-4">
        {/* List */}
        <div className="w-full lg:w-7/12 flex flex-col bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-4 border-b border-gray-100 bg-gray-50/50">
            <div className="flex gap-2">
              {['Tất cả', 'Yêu cầu mới', 'Chờ duyệt', 'Đang thiết kế'].map(tab => (
                <button key={tab} className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${tab === 'Tất cả' ? 'bg-primary-600 text-white shadow-sm' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'}`}>
                  {tab}
                </button>
              ))}
            </div>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {customRequests.map(req => (
              <div 
                key={req.id} 
                onClick={() => setSelectedReq(req)}
                className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex gap-4 ${selectedReq.id === req.id ? 'border-primary-500 bg-primary-50/30' : 'border-gray-100 bg-white hover:border-primary-200'}`}
              >
                <div className="w-20 h-20 rounded-lg overflow-hidden bg-gray-100 flex-shrink-0">
                  <img src={req.image} alt="Mockup" className="w-full h-full object-cover" />
                </div>
                <div className="flex-1">
                  <div className="flex justify-between items-start mb-1">
                    <h4 className="font-bold text-gray-900">{req.customer}</h4>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                      req.status === 'Yêu cầu mới' ? 'bg-primary-100 text-primary-700' :
                      req.status === 'Chờ duyệt' ? 'bg-orange-100 text-orange-700' :
                      req.status === 'Đang thiết kế' ? 'bg-blue-100 text-blue-700' :
                      'bg-green-100 text-green-700'
                    }`}>
                      {req.status}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-gray-700">{req.type} - {req.color}</p>
                  <p className="text-sm text-gray-500 mt-1 line-clamp-1">{req.content}</p>
                  <p className="text-xs text-gray-400 mt-2 flex items-center gap-1"><Clock className="w-3 h-3" /> {req.date}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Detail Panel */}
        {selectedReq && (
          <div className="hidden lg:flex w-5/12 bg-white rounded-2xl shadow-sm border border-gray-100 flex-col overflow-hidden">
            <div className="p-6 border-b border-gray-100 bg-primary-50/50 flex justify-between items-center">
              <div>
                <h3 className="font-bold text-gray-900 text-lg">Chi tiết yêu cầu</h3>
                <p className="text-sm text-primary-600 font-medium">{selectedReq.id}</p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-white text-primary-600 border border-primary-200 shadow-sm">
                {selectedReq.status}
              </span>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6">
              <div className="aspect-square bg-gray-100 rounded-xl overflow-hidden mb-6 relative group cursor-pointer border border-gray-200">
                <img src={selectedReq.image} alt="Mockup lớn" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <ImageIcon className="text-white w-8 h-8" />
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-xs text-gray-500 uppercase font-bold tracking-wider mb-1 block">Khách hàng</label>
                  <p className="font-medium text-gray-900">{selectedReq.customer}</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-gray-500 uppercase font-bold tracking-wider mb-1 block">Loại áo</label>
                    <p className="font-medium text-gray-900">{selectedReq.type}</p>
                  </div>
                  <div>
                    <label className="text-xs text-gray-500 uppercase font-bold tracking-wider mb-1 block">Màu sắc</label>
                    <div className="flex items-center gap-2">
                      <div className={`w-4 h-4 rounded-full border border-gray-300 ${selectedReq.color === 'Trắng' ? 'bg-white' : selectedReq.color === 'Đen' ? 'bg-black' : 'bg-pink-300'}`}></div>
                      <span className="font-medium text-gray-900">{selectedReq.color}</span>
                    </div>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-gray-500 uppercase font-bold tracking-wider mb-1 block">Nội dung yêu cầu</label>
                  <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 text-sm text-gray-700">
                    {selectedReq.content}
                  </div>
                </div>
                <div>
                  <label className="text-xs text-gray-500 uppercase font-bold tracking-wider mb-1 block flex items-center gap-1">
                    <MessageSquare className="w-3 h-3" /> Ghi chú nội bộ
                  </label>
                  <textarea 
                    className="w-full bg-white border border-gray-200 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 resize-none h-20"
                    placeholder="Thêm ghi chú cho designer..."
                  ></textarea>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-gray-100 bg-gray-50 grid grid-cols-2 gap-3">
              {(selectedReq.status === 'Yêu cầu mới' || selectedReq.status === 'Đang thiết kế') && (
                <>
                  <button className="col-span-1 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl font-medium text-sm flex items-center justify-center gap-2 hover:bg-gray-50 transition-colors">
                    <X className="w-4 h-4 text-red-500" /> Từ chối
                  </button>
                  <button className="col-span-1 py-2.5 bg-primary-600 text-white rounded-xl font-medium text-sm flex items-center justify-center gap-2 hover:bg-primary-700 transition-colors shadow-sm">
                    <Check className="w-4 h-4" /> Duyệt mẫu
                  </button>
                </>
              )}
              {selectedReq.status === 'Chờ duyệt' && (
                <button className="col-span-2 py-2.5 bg-blue-600 text-white rounded-xl font-medium text-sm flex items-center justify-center gap-2 hover:bg-blue-700 transition-colors shadow-sm">
                  <Send className="w-4 h-4" /> Gửi bản demo cho khách
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CustomRequests;
