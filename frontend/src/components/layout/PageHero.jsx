/**
 * Dải tiêu đề đỏ rượu ở đầu mỗi trang khách (cùng phong cách banner trang chủ): nhãn nhỏ có gạch, tiêu đề Oswald in hoa,
 * mô tả ngắn; children (nút, tab...) nằm bên phải trên màn hình rộng.
 */
const PageHero = ({ eyebrow, title, description, children, compact = false }) => (
  <section className="bg-primary-600 text-cream">
    <div className={`container-page flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between ${compact ? 'py-8' : 'py-10 lg:py-14'}`}>
      <div className="flex min-w-0 flex-col gap-3">
        {eyebrow && <span className="eyebrow text-cream/70">{eyebrow}</span>}
        <h1 className="font-display text-[34px] font-bold uppercase leading-none tracking-[0.005em] sm:text-[48px]">{title}</h1>
        {description && <p className="max-w-xl text-sm leading-relaxed text-cream/75">{description}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  </section>
);

export default PageHero;
