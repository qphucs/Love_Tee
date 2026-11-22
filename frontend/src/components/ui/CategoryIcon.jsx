const ICONS = {
  tee: <path d="M11 5 4 9l3 5 3-1.500V27h12V12.500L25 14l3-5-7-4c-1 2.500-9 2.500-10 0Z" />,
  polo: (
    <>
      <path d="M11 5 4 9l3 5 3-1.500V27h12V12.500L25 14l3-5-7-4-5 5-5-5Z" />
      <path d="M16 10v7M14.500 10.500h3" />
    </>
  ),
  hoodie: (
    <>
      <path d="M11 8 4 12l1 12 4 .5.5-8V27h13V16.500l.5 8 4-.5 1-12-7-4" />
      <path d="M11 8c0-4 10-4 10 0-1 3-2 5-5 5S12 11 11 8Z" />
      <path d="M13.500 20h5v4h-5z" />
    </>
  ),
  sweater: (
    <>
      <path d="M11 5 5 9 4 24h4l1-10v13h14V14l1 10h4l-1-15-6-4c-1 2.500-9 2.500-10 0Z" />
      <path d="M9 24h-1M23 24h1" />
    </>
  ),
  jacket: (
    <>
      <path d="M11 5 4 9l1 15 4-.5V27h14v-3.500l4 .5 1-15-7-4-5 4-5-4Z" />
      <path d="M16 9v18M12 19h2M18 19h2" />
    </>
  ),
  denim: (
    <>
      <path d="M11 5 4 9l1 15 4-.5V27h14v-3.500l4 .5 1-15-7-4-5 4-5-4Z" />
      <path d="M16 9v18M10.500 14h3.500v3h-3.500zM18 14h3.500v3H18z" />
    </>
  ),
  cap: (
    <>
      <path d="M5 20c0-7 5-11 11-11s10 4 10 11H5Z" />
      <path d="M26 20c3 .5 5 1.500 5 2.500-1 1-4 1.500-9 1.500" />
      <path d="M16 9v11" />
    </>
  ),
  sock: <path d="M12 4h8v11l6 6c2.500 2.500.5 7-3 6l-10-5c-2.500-1.200-2-4 0-5.500l-1-1.500V4Z" />,
};

/** Picks the line icon from the category name (Áo thun, Polo, Hoodie, Sweater, Áo khoác, Khoác denim, Nón, Tất). */
const categoryIconKey = (name = '') => {
  const text = name.toLowerCase();
  if (/denim|jean/.test(text)) return 'denim';
  if (/kho[aá]c|jacket/.test(text)) return 'jacket';
  if (/hoodie/.test(text)) return 'hoodie';
  if (/sweater|n[ỉi]/.test(text)) return 'sweater';
  if (/polo/.test(text)) return 'polo';
  if (/n[óo]n|m[ũu]|cap/.test(text)) return 'cap';
  if (/t[ấa]t|v[ớo]/.test(text)) return 'sock';
  return 'tee';
};

const CategoryIcon = ({ name, className = 'h-9 w-9' }) => (
  <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
    className={className} aria-hidden="true">
    {ICONS[categoryIconKey(name)]}
  </svg>
);

export default CategoryIcon;
