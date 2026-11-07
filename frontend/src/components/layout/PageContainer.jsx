/**
 * The one frame of every customer page: the whole width of the screen with the same side margins as the header
 * (16px on a phone, 24px tablet, 40px large screen). No max-width: what is inside spreads over the width with its own
 * grids (see ProductList, LoveDay, Custom). Narrow things (sign-in card, dialogs) are limited by themselves, not here.
 */
const PageContainer = ({ as: Tag = 'div', className = '', children, ...rest }) => (
  <Tag className={`w-full px-4 sm:px-6 lg:px-10 ${className}`} {...rest}>{children}</Tag>
);

export default PageContainer;
