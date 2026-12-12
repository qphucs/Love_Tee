import CoupleRanking from './CoupleRanking';

/**
 * Khung trang đăng nhập / đăng ký: bên trái dải đỏ rượu giới thiệu (chỉ màn hình rộng), bên phải form trên nền kem.
 * eyebrow / title / description là phần tiêu đề của form.
 */
const AuthShell = ({ eyebrow, title, description, wide = false, children }) => (
  <div className="container-page grid items-stretch gap-0 py-10 lg:grid-cols-2 lg:py-16">
    <aside className="relative hidden flex-col justify-between overflow-hidden rounded-l-xl bg-primary-600 bg-[radial-gradient(circle_at_80%_20%,var(--color-primary-500)_0%,transparent_55%)] p-12 text-cream lg:flex">
      <div className="flex flex-col gap-5">
        <span className="eyebrow text-cream/70">LoveTee</span>
        <p className="font-display text-[64px] font-bold uppercase leading-[0.92]">Wear<br />together<br />feel closer</p>
        <p className="max-w-xs text-sm italic text-cream/80">Thời trang cặp đôi, cùng nhau mặc đẹp hơn.</p>
      </div>
      <CoupleRanking />
    </aside>

    <div className="flex items-center justify-center rounded-xl border border-warm-200 bg-white px-6 py-10 sm:px-12 lg:rounded-l-none lg:border-l-0">
      <div className={`w-full ${wide ? 'max-w-lg' : 'max-w-md'}`}>
        <div className="mb-8 flex flex-col gap-3">
          {eyebrow && <span className="eyebrow text-primary-600">{eyebrow}</span>}
          <h1 className="font-display text-[34px] font-bold uppercase leading-none text-ink">{title}</h1>
          {description && <p className="text-sm text-warm-500">{description}</p>}
        </div>
        {children}
      </div>
    </div>
  </div>
);

export default AuthShell;
