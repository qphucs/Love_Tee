/** The generated ID of a record in a form: never editable. value empty = a new record, the ID comes after saving. */
const IdField = ({ value, className = '' }) => (
  <label className={`block text-sm ${className}`}>
    <span className="block font-medium text-gray-700 mb-1">ID</span>
    <input readOnly tabIndex={-1} value={value ?? 'Tự sinh sau khi lưu'} aria-readonly="true"
      className={`w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-100 text-gray-600 cursor-not-allowed focus:outline-none ${value == null ? '' : 'font-mono'}`} />
    {value != null && <span className="block mt-1 text-xs text-gray-500">Tự sinh, không sửa được</span>}
  </label>
);

export default IdField;
