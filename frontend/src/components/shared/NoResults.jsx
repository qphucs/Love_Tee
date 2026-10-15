import { SearchX } from 'lucide-react';

/** Empty list: 'Không tìm thấy kết quả cho "01"' when a keyword is set, else `emptyText`. */
const NoResults = ({ keyword, emptyText = 'Chưa có dữ liệu', icon: Icon = SearchX, onClear, children }) => (
  <div className="p-12 text-center text-gray-500">
    <Icon className="w-10 h-10 mx-auto mb-3 text-gray-300" aria-hidden="true" />
    <p className="font-medium text-gray-700">{keyword ? `Không tìm thấy kết quả cho "${keyword}"` : emptyText}</p>
    {keyword && onClear && (
      <button type="button" onClick={onClear} className="mt-2 text-sm text-primary-600 hover:underline">Xoá từ khoá</button>
    )}
    {children}
  </div>
);

export default NoResults;
