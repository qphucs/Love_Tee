import { RouterProvider } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import AuthProvider from './providers/AuthProvider';
import CartProvider from './providers/CartProvider';
import ToastProvider from '../components/feedback/ToastProvider';
import ConfirmProvider from '../components/feedback/ConfirmProvider';
import { appRouter } from '../routes/AppRoutes';

// Toasts and the confirmation box sit outside the router: a toast stays on screen when the page changes.
function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <ConfirmProvider>
          <AuthProvider>
            <CartProvider>
              <RouterProvider router={appRouter} />
            </CartProvider>
          </AuthProvider>
        </ConfirmProvider>
      </ToastProvider>
    </MotionConfig>
  );
}

export default App;
