import { Navigate, useLocation, useParams } from 'react-router-dom';

/**
 * Old addresses moved into "Tài khoản của tôi" (bookmarks, links in old notifications and e-mails keep working):
 * /orders → /me/orders, /orders/:invoiceId → /me/orders/:invoiceId. The query string is kept.
 */
const LegacyRedirect = ({ to }) => {
  const params = useParams();
  const { search } = useLocation();
  const path = Object.entries(params).reduce((result, [name, value]) => result.replace(`:${name}`, value ?? ''), to);
  return <Navigate to={`${path}${search}`} replace />;
};

export default LegacyRedirect;
