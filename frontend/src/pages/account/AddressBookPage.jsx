import { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, Briefcase, Home, MapPin, Pencil, Plus, Star, Tag, Trash2 } from 'lucide-react';
import { Button, Card, EmptyState, Skeleton } from '../../components/ui';
import ErrorState from '../../components/shared/ErrorState';
import AddressFormModal from '../../components/account/AddressFormModal';
import useAuth from '../../hooks/useAuth';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import { myAddressApi } from '../../services/myAccountApi';

const MAX_ADDRESSES = 20;
const LABEL_ICONS = { home: Home, office: Briefcase, other: Tag };

/** One address card: label, "Mặc định", recipient, masked phone, full address, actions. */
const AddressCard = ({ address, onEdit, onDefault, onDelete, index }) => {
  const reduceMotion = useReducedMotion();
  const Icon = LABEL_ICONS[address.label] || Tag;
  return (
    <motion.div initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 6) * 0.04 }}
      className={`relative rounded-2xl border bg-white p-4 flex flex-col gap-3 ${address.isDefault ? 'border-primary-300 ring-1 ring-primary-200' : 'border-warm-200/80'}`}>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-warm-700 bg-warm-100 rounded-full px-2.5 py-1">
          <Icon className="w-3.5 h-3.5" /> {address.labelText}
        </span>
        {address.isDefault && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700 bg-primary-50 rounded-full px-2.5 py-1">
            <Star className="w-3.5 h-3.5 fill-primary-300" /> Mặc định
          </span>
        )}
        {address.needsUpdate && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 rounded-full px-2.5 py-1">
            <AlertTriangle className="w-3.5 h-3.5" /> Cần cập nhật
          </span>
        )}
      </div>
      <div>
        <p className="font-semibold text-warm-900">{address.recipientName} <span className="font-normal text-warm-500">· {address.phoneMasked}</span></p>
        <p className="mt-1 text-sm text-warm-700 leading-relaxed">{address.fullAddress}</p>
      </div>
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <Button size="sm" variant={address.needsUpdate ? 'primary' : 'outline'} icon={Pencil} onClick={() => onEdit(address)}>
          {address.needsUpdate ? 'Cập nhật' : 'Sửa'}
        </Button>
        {!address.isDefault && !address.needsUpdate && (
          <Button size="sm" variant="ghost" icon={Star} onClick={() => onDefault(address)}>Đặt làm mặc định</Button>
        )}
        <Button size="sm" variant="ghost" icon={Trash2} className="text-danger-600 hover:bg-danger-50 ml-auto" onClick={() => onDelete(address)}
          aria-label={`Xoá địa chỉ ${address.labelText}`}>Xoá</Button>
      </div>
    </motion.div>
  );
};

/** /me/addresses — address book (grid of cards), add / edit in a modal, set default, delete with confirmation. */
const AddressBookPage = () => {
  const { user } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const [addresses, setAddresses] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null); // { address } or {} to add

  const load = useCallback(() => {
    setError(null);
    myAddressApi.list().then(setAddresses).catch(setError);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setDefault = (address) => confirm({
    title: 'Đặt làm địa chỉ mặc định?',
    message: `${address.labelText}: ${address.fullAddress}`,
    details: ['Địa chỉ này sẽ được chọn sẵn khi bạn đặt hàng.'],
    confirmText: 'Đặt làm mặc định',
    onConfirm: async () => {
      await myAddressApi.setDefault(address.addressId);
      setAddresses(await myAddressApi.list());
      toast.success('Đã đổi địa chỉ mặc định');
    },
  });

  const remove = (address) => confirm({
    title: 'Xoá địa chỉ này?',
    message: address.fullAddress,
    details: [
      'Các đơn đã đặt vẫn giữ nguyên địa chỉ giao lúc đặt.',
      address.isDefault && 'Đây là địa chỉ mặc định: địa chỉ cập nhật gần nhất sẽ thành mặc định.',
    ].filter(Boolean),
    confirmText: 'Xoá địa chỉ',
    tone: 'danger',
    onConfirm: async () => {
      setAddresses(await myAddressApi.remove(address.addressId));
      toast.success('Đã xoá địa chỉ');
    },
  });

  const saved = async () => {
    setEditing(null);
    setAddresses(await myAddressApi.list());
  };

  const count = addresses?.length ?? 0;
  return (
    <div className="space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-warm-900">Sổ địa chỉ</h2>
          <p className="text-sm text-warm-600 mt-1">Lưu tối đa {MAX_ADDRESSES} địa chỉ giao hàng; địa chỉ mặc định được chọn sẵn khi đặt hàng.</p>
        </div>
        <Button icon={Plus} onClick={() => setEditing({})} disabled={count >= MAX_ADDRESSES}
          title={count >= MAX_ADDRESSES ? 'Đã đủ 20 địa chỉ, hãy xoá bớt' : undefined}>Thêm địa chỉ</Button>
      </header>

      {error ? <ErrorState title="Không tải được sổ địa chỉ" message={error.message} onRetry={load} />
        : !addresses ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[0, 1].map((key) => <Card key={key} padding="md" className="space-y-3"><Skeleton height="20px" width="40%" /><Skeleton lines={2} variant="text" /></Card>)}
          </div>
        ) : addresses.length === 0 ? (
          <EmptyState icon={MapPin} title="Chưa có địa chỉ giao hàng"
            description="Thêm địa chỉ nhà riêng hoặc công ty để đặt áo đôi nhanh hơn: lần sau chỉ cần chọn, không phải nhập lại."
            action={<Button icon={Plus} onClick={() => setEditing({})}>Thêm địa chỉ đầu tiên</Button>} />
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {addresses.map((address, index) => (
                <AddressCard key={address.addressId} index={index} address={address}
                  onEdit={(item) => setEditing({ address: item })} onDefault={setDefault} onDelete={remove} />
              ))}
            </div>
            <p className="text-xs text-warm-500">{count}/{MAX_ADDRESSES} địa chỉ</p>
          </>
        )}

      <AddressFormModal open={editing !== null} address={editing?.address || null}
        defaults={{ recipientName: user?.fullName, phone: user?.phone }} forceDefault={count === 0}
        onClose={() => setEditing(null)} onSaved={saved} />
    </div>
  );
};

export default AddressBookPage;
