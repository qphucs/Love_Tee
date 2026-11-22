import { useEffect, useState } from 'react';

export const LOCAL_SEARCH_DELAY_MS = 300;

/**
 * Search text of a sub-list whose state lives on the page (not in the URL), e.g. a table inside a drawer.
 * `keyword` is the text applied: it follows the typing after 300 ms, at once on Enter, and is trimmed.
 * `search` is the object SearchBox takes:  <SearchBox {...search} ariaLabel="…" />
 */
const useLocalSearch = () => {
  const [text, setText] = useState('');
  const [keyword, setKeyword] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setKeyword(text.trim()), LOCAL_SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);

  return {
    keyword,
    search: {
      value: text,
      onChange: setText,
      onSubmit: () => setKeyword(text.trim()),
      onClear: () => { setText(''); setKeyword(''); },
      pending: text.trim() !== keyword,
    },
  };
};

export default useLocalSearch;
