/**
 * The one frame of every customer page: the whole width of the screen with the same side margins as the header
 * (16px phone, 24px tablet, 32px desktop), at most 1280px wide and centred so large screens do not stretch. Inside, content uses its own
 * grids (see ProductList, LoveDay, Custom). Narrow things (sign-in card, dialogs) are limited by themselves, not here.
 */
const PageContainer = ({ as: Tag = 'div', className = '', children, ...rest }) => (
  <Tag className={`w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 ${className}`} {...rest}>{children}</Tag>
);

export default PageContainer;
