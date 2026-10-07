import { RouterProvider } from 'react-router-dom';
import AuthProvider from './providers/AuthProvider';
import CartProvider from './providers/CartProvider';
import { appRouter } from '../routes/AppRoutes';

function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <RouterProvider router={appRouter} />
      </CartProvider>
    </AuthProvider>
  );
}

export default App;
