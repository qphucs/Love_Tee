import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Landmark, Plus, ShieldCheck } from 'lucide-react';
import { Button, Card, EmptyState, Skeleton } from '../../components/ui';
import { MoneyInput } from '../../components/ui/NumberInput';
import ErrorState from '../../components/shared/ErrorState';
import PasswordField from '../../components/account/PasswordField';
import { BankStatusBadge } from '../../components/wallet/walletUi';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import formatCurrency from '../../utils/formatCurrency';
import { bankAccountApi, walletApi } from '../../services/walletApi';

/** /me/wallet/withdraw — amount, one of the own verified bank accounts, password typed again. */
const WithdrawPage = () => {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const [wallet, setWallet] = useState(null);
  const [accounts, setAccounts] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [amount, setAmount] = useState(null);
  const [bankAccountId, setBankAccountId] = useState(null);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});

  useEffect(() => {
    Promise.all([walletApi.overview(), bankAccountApi.list()])
      .then(([overview, list]) => {
        setWallet(overview);
        setAccounts(list);
        const usable = list.filter((account) => account.status === 'verified');
        setBankAccountId((usable.find((account) => account.isDefault) || usable[0])?.bankAccountId ?? null);
      })
      .catch(setLoadError);
  }, []);

  if (loadError) return <ErrorState title="Không tải được Ví LoveTee" message={loadError.message} />;
  if (!wallet || !accounts) return <Card padding="md"><Skeleton height="260px" /></Card>;

  const limits = wallet.limits;
  const balance = Number(wallet.balance);
  const verified = accounts.filter((account) => account.status === 'verified');
  const chosen = verified.find((account) => account.bankAccountId === bankAccountId);

  const check = () => {
    const found = {};
    if (!amount) found.amount = 'Vui lòng nhập số tiền rút';
    else if (amount < limits.withdrawMin) found.amount = `Số tiền rút tối thiểu ${formatCurrency(limits.withdrawMin)}`;
    else if (amount % limits.step !== 0) found.amount = 'Số tiền rút là bội số của 1.000 ₫';
    else if (amount > balance) found.amount = `Số tiền rút lớn hơn số dư ví (${formatCurrency(balance)})`;
    if (!chosen) found.bankAccountId = 'Vui lòng chọn tài khoản nhận tiền';
    if (!password) found.currentPassword = 'Vui lòng nhập mật khẩu hiện tại';
    return found;
  };

  const submit = (event) => {
    event.preventDefault();
    const found = check();
    setErrors(found);
    if (Object.keys(found).length) return;
    confirm({
      title: `Rút ${formatCurrency(amount)} về ${chosen.bankName}?`,
      message: `${chosen.bankName} ${chosen.accountNumberMasked} · ${chosen.accountHolder}`,
      details: [
        'Ví bị trừ ngay; shop chuyển khoản sau khi duyệt (thường trong 1 ngày làm việc).',
        `Phí rút: ${formatCurrency(limits.withdrawFee)}.`,
        'Bạn có thể huỷ khi yêu cầu còn chờ duyệt, tiền sẽ về lại ví.',
      ],
      confirmText: 'Gửi yêu cầu rút',
      onConfirm: async () => {
        try {
          const withdrawal = await walletApi.withdraw({ amount, bankAccountId, currentPassword: password });
          toast.success(`Đã gửi yêu cầu rút ${withdrawal.withdrawalCode}`);
          navigate('/me/wallet/history?tab=withdrawals');
        } catch (failure) {
          const fields = Object.fromEntries((failure.fieldErrors || []).map((item) => [item.field, item.message]));
          setErrors({ ...fields, form: Object.keys(fields).length ? undefined : failure.message });
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      <Link to="/me/wallet" className="inline-flex items-center gap-1 text-sm text-warm-600 hover:text-primary-600">
        <ArrowLeft className="w-4 h-4" /> Ví LoveTee
      </Link>
      <header>
        <h2 className="text-2xl font-bold text-warm-900">Rút tiền về ngân hàng</h2>
        <p className="text-sm text-warm-600 mt-1">Số dư hiện có: <strong className="text-warm-900">{formatCurrency(balance)}</strong></p>
      </header>

      {verified.length === 0 ? (
        <EmptyState icon={Landmark} title={accounts.length ? 'Chưa có tài khoản đã xác minh' : 'Chưa liên kết tài khoản ngân hàng'}
          description={accounts.length
            ? 'Tài khoản của bạn đang chờ xác minh. Chỉ tài khoản đứng tên chính bạn và đã xác minh mới nhận được tiền rút.'
            : 'Liên kết tài khoản ngân hàng đứng tên chính bạn để rút tiền từ Ví LoveTee về bất cứ lúc nào.'}
          action={<Link to="/me/bank-accounts"><Button icon={accounts.length ? Landmark : Plus}>
            {accounts.length ? 'Xem tài khoản ngân hàng' : 'Liên kết tài khoản'}</Button></Link>} />
      ) : (
        <Card padding="md">
          <form onSubmit={submit} noValidate className="grid grid-cols-1 xl:grid-cols-2 gap-6 xl:gap-12 items-start">
            <div className="space-y-5">
            <div>
              <label htmlFor="withdrawAmount" className="block text-sm font-semibold text-warm-800 mb-1.5">Số tiền rút</label>
              <div className="flex gap-2 items-start">
                <MoneyInput id="withdrawAmount" value={amount} onValueChange={(value) => { setAmount(value); setErrors((e) => ({ ...e, amount: undefined })); }}
                  label="Số tiền rút" placeholder="Ví dụ 500.000" error={errors.amount} wrapperClassName="flex-1"
                  className="input-field h-12 text-lg font-semibold" />
                <Button variant="outline" size="lg" onClick={() => setAmount(Math.floor(balance / limits.step) * limits.step)}>Rút hết</Button>
              </div>
              <p className="mt-1.5 text-xs text-warm-500">
                Tối thiểu {formatCurrency(limits.withdrawMin)}, bội số của 1.000 ₫, không quá số dư. Mỗi ngày tối đa {limits.withdrawDailyCount} lần
                và {formatCurrency(limits.withdrawDailyAmount)}. Phí {formatCurrency(limits.withdrawFee)}.
              </p>
            </div>

            </div>

            <div className="space-y-5">
            <fieldset>
              <legend className="block text-sm font-semibold text-warm-800 mb-1.5">Nhận tiền vào</legend>
              <div className="space-y-2">
                {verified.map((account) => (
                  <label key={account.bankAccountId}
                    className={`flex items-center gap-3 rounded-xl border p-3 cursor-pointer transition ${account.bankAccountId === bankAccountId
                      ? 'border-primary-400 bg-primary-50/60 ring-1 ring-primary-200' : 'border-warm-200 hover:border-primary-200'}`}>
                    <input type="radio" name="bankAccount" className="w-4 h-4 accent-primary-600" checked={account.bankAccountId === bankAccountId}
                      onChange={() => { setBankAccountId(account.bankAccountId); setErrors((e) => ({ ...e, bankAccountId: undefined })); }} />
                    <Landmark className="w-5 h-5 text-warm-500" />
                    <span className="flex-1 min-w-0">
                      <span className="block font-semibold text-warm-900">{account.bankName} <span className="font-mono">{account.accountNumberMasked}</span></span>
                      <span className="block text-xs text-warm-500">{account.accountHolder}{account.isDefault ? ' · Mặc định' : ''}</span>
                    </span>
                    <BankStatusBadge account={account} />
                  </label>
                ))}
              </div>
              {errors.bankAccountId && <p className="text-xs text-red-600 mt-1">{errors.bankAccountId}</p>}
            </fieldset>

            <PasswordField value={password} onChange={(value) => { setPassword(value); setErrors((e) => ({ ...e, currentPassword: undefined })); }}
              error={errors.currentPassword} hint="Nhập lại mật khẩu để xác nhận giao dịch tiền." />

            {errors.form && <p role="alert" className="text-sm text-danger-600 bg-danger-50 rounded-xl p-3">{errors.form}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" size="lg" icon={ArrowUpRight}>Rút tiền</Button>
              <span className="inline-flex items-center gap-1 text-xs text-warm-500"><ShieldCheck className="w-4 h-4" /> Chỉ chuyển về tài khoản đứng tên bạn</span>
            </div>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
};

export default WithdrawPage;
