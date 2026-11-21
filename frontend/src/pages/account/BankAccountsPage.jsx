import { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { FlaskConical, Landmark, Plus, ShieldCheck, Star, Trash2 } from 'lucide-react';
import { Button, Card, EmptyState, Skeleton } from '../../components/ui';
import ErrorState from '../../components/shared/ErrorState';
import BankAccountFormModal from '../../components/account/BankAccountFormModal';
import SensitiveChangeModal from '../../components/account/SensitiveChangeModal';
import { BankStatusBadge } from '../../components/wallet/walletUi';
import useAuth from '../../hooks/useAuth';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import { bankAccountApi } from '../../services/walletApi';

const MAX_ACCOUNTS = 5;

/** /me/bank-accounts — accounts that receive withdrawals and refunds by transfer. Numbers are only shown ****6789. */
const BankAccountsPage = () => {
  const { user } = useAuth();
  const reduceMotion = useReducedMotion();
  const confirm = useConfirm();
  const toast = useToast();
  const [accounts, setAccounts] = useState(null);
  const [error, setError] = useState(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null);

  const load = useCallback(() => {
    setError(null);
    bankAccountApi.list().then(setAccounts).catch(setError);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setDefault = (account) => confirm({
    title: 'Đặt làm tài khoản mặc định?',
    message: `${account.bankName} ${account.accountNumberMasked}`,
    details: ['Tài khoản này được chọn sẵn khi bạn rút tiền.'],
    confirmText: 'Đặt làm mặc định',
    onConfirm: async () => {
      await bankAccountApi.setDefault(account.bankAccountId);
      setAccounts(await bankAccountApi.list());
      toast.success('Đã đổi tài khoản mặc định');
    },
  });

  const simulate = (account) => confirm({
    title: 'Giả lập xác minh thành công?',
    message: 'Chế độ demo: thật sự, cổng thanh toán (hoặc shop) sẽ đối chiếu tên chủ tài khoản với ngân hàng.',
    confirmText: 'Xác minh (demo)',
    onConfirm: async () => {
      await bankAccountApi.simulateVerification(account.bankAccountId, 'verified');
      setAccounts(await bankAccountApi.list());
      toast.success('Tài khoản đã được xác minh, có thể nhận tiền rút');
    },
  });

  const startRemove = async (account) => {
    const ok = await confirm({
      title: 'Gỡ tài khoản ngân hàng?',
      message: `${account.bankName} ${account.accountNumberMasked} · ${account.accountHolder}`,
      details: [
        'Yêu cầu rút đã gửi vẫn chuyển về tài khoản này như cũ.',
        account.isDefault && 'Đây là tài khoản mặc định: tài khoản liên kết gần nhất sẽ thành mặc định.',
      ].filter(Boolean),
      confirmText: 'Tiếp tục',
      tone: 'danger',
    });
    if (ok) setRemoving(account);
  };

  const remove = async ({ password }) => {
    await bankAccountApi.remove(removing.bankAccountId, password);
    setRemoving(null);
    setAccounts(await bankAccountApi.list());
    toast.success('Đã gỡ tài khoản ngân hàng');
  };

  const added = async (account) => {
    setAdding(false);
    setAccounts(await bankAccountApi.list());
    toast.success(`Đã liên kết ${account.bankName} ${account.accountNumberMasked}, đang chờ xác minh`);
  };

  const count = accounts?.length ?? 0;
  return (
    <div className="space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-warm-900">Tài khoản ngân hàng</h2>
          <p className="text-sm text-warm-600 mt-1">Nơi nhận tiền rút từ Ví LoveTee. Tối đa {MAX_ACCOUNTS} tài khoản, đứng tên chính bạn.</p>
        </div>
        <Button icon={Plus} onClick={() => setAdding(true)} disabled={count >= MAX_ACCOUNTS}
          title={count >= MAX_ACCOUNTS ? 'Đã đủ 5 tài khoản, hãy gỡ bớt' : undefined}>Liên kết tài khoản</Button>
      </header>

      {error ? <ErrorState title="Không tải được tài khoản ngân hàng" message={error.message} onRetry={load} />
        : !accounts ? <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{[0, 1].map((key) => <Card key={key} padding="md"><Skeleton height="96px" /></Card>)}</div>
          : accounts.length === 0 ? (
            <EmptyState icon={Landmark} title="Chưa liên kết tài khoản ngân hàng"
              description="Liên kết tài khoản đứng tên bạn để rút tiền từ Ví LoveTee và nhận hoàn tiền bằng chuyển khoản khi cần."
              action={<Button icon={Plus} onClick={() => setAdding(true)}>Liên kết tài khoản đầu tiên</Button>} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {accounts.map((account, index) => (
                <motion.div key={account.bankAccountId} initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(index, 6) * 0.04 }}
                  className={`rounded-2xl border bg-white p-4 flex flex-col gap-3 ${account.isDefault ? 'border-primary-300 ring-1 ring-primary-200' : 'border-warm-200/80'}`}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="w-10 h-10 rounded-xl bg-warm-100 text-warm-700 flex items-center justify-center"><Landmark className="w-5 h-5" /></span>
                    <span className="font-semibold text-warm-900">{account.bankName}</span>
                    {account.isDefault && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700 bg-primary-50 rounded-full px-2.5 py-1">
                        <Star className="w-3.5 h-3.5 fill-primary-300" /> Mặc định
                      </span>
                    )}
                    <span className="ml-auto"><BankStatusBadge account={account} /></span>
                  </div>
                  <div>
                    <p className="font-mono text-xl font-bold tracking-wider text-warm-900">{account.accountNumberMasked}</p>
                    <p className="text-sm text-warm-600">{account.accountHolder}</p>
                  </div>
                  {account.status !== 'verified' && (
                    <p className="text-xs text-warm-600 bg-warm-50 rounded-lg p-2.5 flex gap-1.5">
                      <ShieldCheck className="w-4 h-4 shrink-0 text-warm-500" />
                      {account.status === 'rejected' ? 'Xác minh thất bại: hãy gỡ và liên kết lại đúng số tài khoản đứng tên bạn.'
                        : 'Đang chờ xác minh tên chủ tài khoản; xác minh xong mới nhận được tiền rút.'}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap gap-2 pt-1">
                    {account.canSimulateVerify && account.status === 'pending_verification' && (
                      <Button size="sm" variant="secondary" icon={FlaskConical} onClick={() => simulate(account)}>Giả lập xác minh thành công</Button>
                    )}
                    {!account.isDefault && <Button size="sm" variant="ghost" icon={Star} onClick={() => setDefault(account)}>Đặt làm mặc định</Button>}
                    <Button size="sm" variant="ghost" icon={Trash2} className="text-danger-600 hover:bg-danger-50 ml-auto" onClick={() => startRemove(account)}
                      aria-label={`Gỡ tài khoản ${account.bankName} ${account.accountNumberMasked}`}>Gỡ</Button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
      {accounts?.length > 0 && <p className="text-xs text-warm-500">{count}/{MAX_ACCOUNTS} tài khoản</p>}

      <BankAccountFormModal open={adding} profileName={user?.fullName} onClose={() => setAdding(false)} onSaved={added} />
      <SensitiveChangeModal open={removing !== null} title="Xác nhận gỡ tài khoản"
        description={removing ? `Nhập mật khẩu để gỡ ${removing.bankName} ${removing.accountNumberMasked}.` : ''}
        submitText="Gỡ tài khoản" onClose={() => setRemoving(null)} onSubmit={remove} />
    </div>
  );
};

export default BankAccountsPage;
