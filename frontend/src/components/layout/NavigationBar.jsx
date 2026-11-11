import { Link, useLocation } from 'react-router-dom';
import { Home, ShoppingBag, Heart, Sparkles } from 'lucide-react';

export const DEFAULT_NAV_ITEMS = [
  {
    to: '/',
    label: 'Trang chủ',
    icon: Home,
    testId: 'nav-home',
    isActive: (pathname) => pathname === '/',
  },
  {
    to: '/products',
    label: 'Sản phẩm',
    icon: ShoppingBag,
    testId: 'nav-products',
    isActive: (pathname) => pathname.startsWith('/products'),
  },
  {
    to: '/loveday',
    label: 'Love Day',
    icon: Heart,
    testId: 'nav-loveday',
    isActive: (pathname) => pathname.startsWith('/loveday'),
    highlight: true,
  },
  {
    to: '/custom',
    label: 'Áo đôi Custom',
    icon: Sparkles,
    testId: 'nav-custom',
    isActive: (pathname) => pathname.startsWith('/custom'),
  },
];

/**
 * Persistent NavigationBar Component
 * Renders primary navigation links to Home, Products, and Love Day counter,
 * with active route indicator and accessible semantics.
 */
export function NavigationBar({
  items = DEFAULT_NAV_ITEMS,
  className = '',
  orientation = 'horizontal', // 'horizontal' | 'vertical' | 'mobile'
}) {
  const location = useLocation();

  if (orientation === 'vertical') {
    return (
      <nav
        aria-label="Main Navigation"
        data-testid="navigation-bar"
        className={`flex flex-col space-y-1 ${className}`}
      >
        {items.map((item) => {
          const active = item.isActive(location.pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              data-testid={item.testId}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                active
                  ? 'bg-primary-50 text-primary-600 font-bold shadow-2xs'
                  : 'text-warm-700 hover:text-primary-600 hover:bg-warm-50'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active
                    ? 'text-primary-600'
                    : item.highlight
                    ? 'text-pink-500'
                    : 'text-warm-500'
                }`}
              />
              <span className="truncate">{item.label}</span>
              {item.highlight && (
                <span className="ml-auto w-1.5 h-1.5 rounded-full bg-primary-500 animate-ping" />
              )}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav
      aria-label="Main Navigation"
      data-testid="navigation-bar"
      className={`flex items-center gap-2 sm:gap-4 md:gap-7 lg:gap-8 font-semibold text-sm ${className}`}
    >
      {items.map((item) => {
        const active = item.isActive(location.pathname);
        const Icon = item.icon;
        return (
          <Link
            key={item.to}
            to={item.to}
            data-testid={item.testId}
            aria-current={active ? 'page' : undefined}
            className={`group relative inline-flex items-center gap-1.5 py-1.5 px-2.5 sm:px-3 rounded-full text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
              active
                ? 'text-primary-700 bg-primary-50/90 shadow-2xs font-bold'
                : 'text-warm-700 hover:text-primary-600 hover:bg-warm-100/70'
            }`}
          >
            <Icon
              className={`w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform group-hover:scale-110 ${
                active
                  ? 'text-primary-600'
                  : item.highlight
                  ? 'text-primary-500 fill-pink-100'
                  : 'text-warm-500'
              }`}
            />
            <span>{item.label}</span>
            {item.highlight && !active && (
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
            )}
            {active && (
              <span className="absolute bottom-0 left-3 right-3 h-0.5 bg-primary-600 rounded-full" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}

export default NavigationBar;
