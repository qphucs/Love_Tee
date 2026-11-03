import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDownLeft, ArrowLeft, Info } from 'lucide-react';
import { Button, Card, Skeleton } from '../../components/ui';
import { MoneyInput } from '../../components/ui/NumberInput';
import ErrorState from '../../components/shared/ErrorState';
import { QUICK_AMOUNTS } from '../../components/wallet/walletConstants';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import formatCurrency from '../../utils/formatCurrency';
import { walletApi } from '../../services/walletApi';

/** /me/wallet/topup — choose the amount; the next screen shows where to transfer. */
const TopupPage = () => {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const [wallet, setWallet] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [amount, setAmount] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    walletApi.overview().then(setWallet).catch(setLoadError);
  }, []);

  if (loadError) return <ErrorState title="Không tải được Ví LoveTee" message={loadError.message} />;
  const limits = wallet?.limits;

  const check = () => {
    if (!amount) return 'Vui lòng nhập số tiền nạp';
    if (amount < limits.topupMin || amount > limits.topupMax) {
      return `Số tiền nạp từ ${formatCurrency(limits.topupMin)} đến ${formatCurrency(limits.topupMax)}`;
    }
    if (amount % limits.step !== 0) return 'Số tiền nạp là bội số của 1.000 ₫';
    return '';
  };

  const submit = (event) => {
    event.preventDefault();
    const problem = check();
    setError(problem);
    if (problem) return;
    confirm({
      title: `Tạo lệnh nạp ${formatCurrency(amount)}?`,
      message: 'Bước tiếp theo, bạn chuyển khoản đúng số tiền và đúng nội dung để ví được cộng tự động.',
      details: ['Lệnh nạp có hiệu lực 30 phút.', 'Chưa chuyển thì chưa mất tiền; bạn có thể huỷ lệnh bất cứ lúc nào.'],
      confirmText: 'Tạo lệnh nạp',
      onConfirm: async () => {
        try {
          const topup = await walletApi.createTopup(amount);
          toast.success(`Đã tạo lệnh nạp ${topup.topupCode}`);
          navigate(`/me/wallet/topups/${topup.topupId}`);
        } catch (failure) {
          setError(failure.fieldErrors?.find((item) => item.field === 'amount')?.message || failure.message);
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
        <h2 className="text-2xl font-bold text-warm-900">Nạp tiền vào ví</h2>
        <p className="text-sm text-warm-600 mt-1">Chuyển khoản từ bất kỳ ngân hàng nào; ví được cộng tự động khi tiền về tài khoản của shop.</p>
      </header>

      {!wallet ? <Card padding="md"><Skeleton height="120px" /></Card> : !limits.topupOpen ? (
        <Card padding="md" className="flex gap-3 items-start">
          <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-sm text-warm-700">Shop chưa mở nạp tiền vào ví. Bạn vẫn đặt hàng và thanh toán khi nhận hàng như bình thường.</p>
        </Card>
      ) : (
        <Card padding="md">
          <form onSubmit={submit} noValidate className="grid grid-cols-1 xl:grid-cols-2 gap-6 xl:gap-12 items-start">
            <div>
              <label htmlFor="topupAmount" className="block text-sm font-semibold text-warm-800 mb-1.5">Số tiền muốn nạp</label>
              <MoneyInput id="topupAmount" value={amount} onValueChange={(value) => { setAmount(value); setError(''); }}
                label="Số tiền nạp" placeholder="Ví dụ 200.000" error={error || undefined}
                className="input-field h-12 text-lg font-semibold" />
              <p className="mt-1.5 text-xs text-warm-500">
                Từ {formatCurrency(limits.topupMin)} đến {formatCurrency(limits.topupMax)}, là bội số của 1.000 ₫.
                Tối đa {limits.maxPendingTopups} lệnh nạp chờ chuyển khoản cùng lúc.
              </p>
            </div>
            <div className="space-y-5">
            <div className="flex flex-wrap gap-2" aria-label="Chọn nhanh số tiền">
              {QUICK_AMOUNTS.map((value) => (
                <button key={value} type="button" onClick={() => { setAmount(value); setError(''); }}
                  className={`h-10 px-4 rounded-xl border text-sm font-semibold transition ${amount === value
                    ? 'border-primary-400 bg-primary-50 text-primary-700' : 'border-warm-200 text-warm-700 hover:border-primary-200'}`}>
                  {formatCurrency(value)}
                </button>
              ))}
            </div>
            <Button type="submit" size="lg" icon={ArrowDownLeft} className="w-full sm:w-auto">Tiếp tục</Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
};

export default TopupPage;
