import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { AlertTriangle, Home, RotateCw } from 'lucide-react';
import { authStorage } from '../../utils/authStorage';
import { getHomePathByRole } from '../../utils/constants';

/**
 * errorElement of the routes: shown instead of React Router's developer screen when a page crashes while rendering.
 * inLayout: inside the shop / staff / admin layout (header and menu stay); otherwise a full page.
 * "Về trang chủ" goes to the home of the signed-in role with a full reload, so a broken state cannot follow.
 */
const RouteErrorPage = ({ inLayout = false }) => {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const detail = isRouteErrorResponse(error) ? `${error.status} ${error.statusText}` : error?.message;
  const home = getHomePathByRole(authStorage.getUser()?.role);

  const card = (
    <div role="alert" className="w-full max-w-lg bg-white rounded-3xl border border-red-100 shadow-sm p-8 text-center">
      <div className="w-14 h-14 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
        <AlertTriangle className="w-7 h-7" />
      </div>
      <h1 className="text-xl font-bold text-gray-900 mb-2">{notFound ? 'Không tìm thấy trang' : 'Trang này gặp sự cố'}</h1>
      <p className="text-sm text-gray-500 mb-6">
        {notFound ? 'Đường dẫn không tồn tại hoặc đã được thay đổi.' : 'Đã có lỗi khi hiển thị trang. Bạn hãy tải lại; nếu vẫn lỗi, quay về trang chủ.'}
      </p>
      {detail && !notFound && (
        <p className="mb-6 text-xs font-mono text-gray-400 break-words">{detail}</p>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => window.location.reload()}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-gray-900 hover:bg-gray-800 text-white text-sm font-semibold rounded-xl">
          <RotateCw className="w-4 h-4" /> Tải lại
        </button>
        <a href={home}
          className="inline-flex items-center gap-2 px-5 py-2.5 border border-gray-200 hover:bg-gray-50 text-gray-700 text-sm font-semibold rounded-xl">
          <Home className="w-4 h-4" /> Về trang chủ
        </a>
      </div>
    </div>
  );

  if (inLayout) return <div className="py-12 px-4 flex justify-center">{card}</div>;
  return <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4 font-sans">{card}</div>;
};

export default RouteErrorPage;
