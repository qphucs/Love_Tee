export const Loading = ({ text = 'Đang tải...' }) => {
  return (
    <div className="flex flex-col items-center justify-center py-16">
      <div className="w-10 h-10 border-4 border-pink-200 border-t-pink-600 rounded-full animate-spin"></div>
      <p className="mt-4 text-sm font-medium text-gray-500">{text}</p>
    </div>
  );
};

export default Loading;
