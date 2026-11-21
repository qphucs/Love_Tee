import { splitByKeyword } from '../../utils/searchText';

/** `text` with the part matching the search keyword in bold ("nguyen" bolds "Nguyễn", "0901 234" bolds "0901234"). */
const Highlight = ({ text, keyword, className = 'font-semibold text-gray-900 bg-yellow-100 rounded-sm' }) => {
  if (text === null || text === undefined || text === '') return text ?? null;
  if (!keyword) return text;
  return splitByKeyword(text, keyword).map((part, index) => (part.match
    ? <mark key={index} className={className}>{part.text}</mark>
    : <span key={index}>{part.text}</span>));
};

export default Highlight;
