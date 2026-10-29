import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, Check, LayoutDashboard, ShoppingBag, Store } from 'lucide-react';

const AREAS = [
  { key: 'admin', name: 'Quản trị', hint: 'Sản phẩm, đơn hàng, kho, nhân viên…', path: '/admin', icon: LayoutDashboard },
  { key: 'staff', name: 'Bán tại quầy', hint: 'POS, hoá đơn, quản lý khách hàng', path: '/staff/pos', icon: Store },
  { key: 'shop', name: 'Cửa hàng online', hint: 'Mua hàng như khách: giỏ hàng, đơn, Love Day', path: '/', icon: ShoppingBag },
];

/** "Chuyển khu vực" of the admin and counter headers: the admin uses every area (administration, counter, shop). */
const AreaSwitcher = ({ current = 'admin' }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((value) => !value)} aria-haspopup="menu" aria-expanded={open}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:text-primary-600 hover:border-primary-200">
        <ArrowLeftRight className="w-4 h-4" /> <span className="hidden sm:inline">Chuyển khu vực</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-72 bg-white border border-gray-100 rounded-2xl shadow-lg py-2 z-50">
          {AREAS.map(({ key, name, hint, path, icon: Icon }) => (
            <Link key={key} to={path} role="menuitem" onClick={() => setOpen(false)}
              className={`flex items-start gap-3 px-4 py-2.5 hover:bg-gray-50 ${key === current ? 'text-primary-600' : 'text-gray-700'}`}>
              <Icon className="w-4 h-4 mt-0.5 shrink-0" />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium">{name}</span>
                <span className="block text-xs text-gray-500">{hint}</span>
              </span>
              {key === current && <Check className="w-4 h-4 mt-0.5" aria-label="Đang ở đây" />}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export default AreaSwitcher;
