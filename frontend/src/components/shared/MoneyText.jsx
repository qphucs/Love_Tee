import formatCurrency from '../../utils/formatCurrency';

/** Money in Vietnamese format, e.g. 299.000 ₫. */
const MoneyText = ({ value, className = '' }) => <span className={className}>{formatCurrency(Number(value) || 0)}</span>;

export default MoneyText;
