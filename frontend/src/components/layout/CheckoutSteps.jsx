import { Check } from 'lucide-react';

const STEPS = ['Giỏ hàng', 'Giao hàng', 'Hoàn tất'];

/** 3 bước đặt hàng, đặt trong dải đỏ PageHero: bước đã qua có dấu tích, bước hiện tại nền kem. current đếm từ 0. */
const CheckoutSteps = ({ current = 0 }) => (
  <ol className="flex items-center gap-2 sm:gap-3" aria-label="Các bước đặt hàng">
    {STEPS.map((label, index) => {
      const done = index < current;
      const active = index === current;
      return (
        <li key={label} className="flex items-center gap-2 sm:gap-3" aria-current={active ? 'step' : undefined}>
          {index > 0 && <span className={`h-px w-5 sm:w-10 ${done || active ? 'bg-cream' : 'bg-cream/30'}`} aria-hidden="true" />}
          <span className={`inline-flex h-8 w-8 items-center justify-center rounded-full border text-[12px] font-semibold ${active ? 'border-cream bg-cream text-primary-700' : done ? 'border-cream text-cream' : 'border-cream/30 text-cream/60'}`}>
            {done ? <Check className="h-4 w-4" aria-hidden="true" /> : index + 1}
          </span>
          <span className={`whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.14em] max-sm:hidden ${active ? 'text-cream' : 'text-cream/60'}`}>{label}</span>
        </li>
      );
    })}
  </ol>
);

export default CheckoutSteps;
