import { RouterProvider } from 'react-router-dom';
import AuthProvider from './providers/AuthProvider';
import CartProvider from './providers/CartProvider';
import ToastProvider from '../components/feedback/ToastProvider';
import ConfirmProvider from '../components/feedback/ConfirmProvider';
import { appRouter } from '../routes/AppRoutes';

// Toasts and the confirmation box sit outside the router: a toast stays on screen when the page changes.
function App() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AuthProvider>
          <CartProvider>
            <RouterProvider router={appRouter} />
          </CartProvider>
        </AuthProvider>
      </ConfirmProvider>
    </ToastProvider>
  );
}

export default App;
