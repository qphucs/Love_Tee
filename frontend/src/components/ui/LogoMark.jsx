/** Two overlapping hearts: the LoveTee mark (outline, takes the current text colour). */
const LogoMark = ({ className = 'h-9 w-11' }) => (
  <svg viewBox="0 0 44 36" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"
    className={className} aria-hidden="true">
    <path d="M14 33C6 26 2 21 2 14.5 2 9.5 5.8 6 10.2 6c3 0 5.2 1.7 6.3 4 1.1-2.3 3.3-4 6.3-4C27.2 6 31 9.5 31 14.5 31 21 27 26 19 33l-2.500 2.200z" />
    <path d="M24 29c7-6 12-10.500 12-16.200C36 8.600 32.800 5.500 29 5.500c-2.200 0-4 .9-5.200 2.400" />
    <path d="M10 14c0-2 1.600-3.200 3.400-3.200" />
  </svg>
);

export default LogoMark;
