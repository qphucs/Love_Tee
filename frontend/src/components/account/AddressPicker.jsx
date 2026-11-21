import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, MapPin, Pencil, Plus } from 'lucide-react';
import { Button, Skeleton } from '../ui';
import ErrorState from '../shared/ErrorState';
import AddressFormModal from './AddressFormModal';
import useAuth from '../../hooks/useAuth';
import { myAddressApi } from '../../services/myAccountApi';

/**
 * Delivery address of an order, chosen from the address book: the default one is selected at first, a new address can be
 * added (or an old one updated) without leaving the page. value = addressId; onChange(address or null).
 */
const AddressPicker = ({ value, onChange }) => {
  const { user } = useAuth();
  const [addresses, setAddresses] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null); // { address } or {} to add
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const load = useCallback(async (selectId) => {
    setError(null);
    try {
      const list = await myAddressApi.list() || [];
      setAddresses(list);
      const usable = (list || []).filter((address) => !address.needsUpdate);
      const chosen = (usable || []).find((address) => address.addressId === selectId)
        || (usable || []).find((address) => address.isDefault) || usable[0] || null;
      onChangeRef.current(chosen);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    load(null);
  }, [load]);

  const saved = (address) => {
    setEditing(null);
    load(address.addressId);
  };

  if (error) return <ErrorState title="Không tải được sổ địa chỉ" message={error.message} onRetry={() => load(value)} />;
  if (!addresses) return <div className="space-y-3"><Skeleton height="72px" /><Skeleton height="72px" /></div>;

  return (
    <div className="space-y-3">
      {addresses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-warm-300 bg-warm-50/60 p-5 text-center">
          <MapPin className="w-6 h-6 text-primary-500 mx-auto" />
          <p className="mt-2 font-semibold text-warm-900">Bạn chưa có địa chỉ giao hàng</p>
          <p className="text-sm text-warm-600">Thêm một lần, lần sau chỉ cần chọn.</p>
          <Button className="mt-3" icon={Plus} onClick={() => setEditing({})}>Thêm địa chỉ giao hàng</Button>
        </div>
      ) : (
        <div role="radiogroup" aria-label="Địa chỉ giao hàng" className="space-y-2">
          {addresses.map((address) => {
            const selected = address.addressId === value;
            return (
              <label key={address.addressId}
                className={`flex gap-3 rounded-2xl border p-3.5 transition ${address.needsUpdate ? 'opacity-80' : 'cursor-pointer'} ${
                  selected ? 'border-primary-400 bg-primary-50/60 ring-1 ring-primary-200' : 'border-warm-200 hover:border-warm-300'}`}>
                <input type="radio" name="delivery-address" className="mt-1 w-4 h-4 accent-primary-600" checked={selected}
                  disabled={address.needsUpdate} onChange={() => onChange(address)} />
                <span className="flex-1 min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-warm-900">{address.recipientName}</span>
                    <span className="text-sm text-warm-600">{address.phoneMasked}</span>
                    <span className="text-[11px] font-semibold text-warm-600 bg-warm-100 rounded-full px-2 py-0.5">{address.labelText}</span>
                    {address.isDefault && <span className="text-[11px] font-semibold text-primary-700 bg-primary-100 rounded-full px-2 py-0.5">Mặc định</span>}
                  </span>
                  <span className="block mt-0.5 text-sm text-warm-700">{address.fullAddress}</span>
                  {address.needsUpdate && (
                    <span className="mt-1 inline-flex items-center gap-1 text-xs text-amber-800">
                      <AlertTriangle className="w-3.5 h-3.5" /> Cần cập nhật Tỉnh / Phường mới trước khi dùng
                    </span>
                  )}
                </span>
                <button type="button" onClick={(event) => { event.preventDefault(); setEditing({ address }); }}
                  className="self-start p-2 rounded-lg text-warm-500 hover:text-primary-600 hover:bg-white" aria-label="Sửa địa chỉ">
                  <Pencil className="w-4 h-4" />
                </button>
              </label>
            );
          })}
          {addresses.length < 20 && (
            <Button variant="outline" icon={Plus} onClick={() => setEditing({})}>Thêm địa chỉ mới</Button>
          )}
        </div>
      )}
      <AddressFormModal open={editing !== null} address={editing?.address || null}
        defaults={{ recipientName: user?.fullName, phone: user?.phone }} forceDefault={addresses.length === 0}
        onClose={() => setEditing(null)} onSaved={saved} />
    </div>
  );
};

export default AddressPicker;
