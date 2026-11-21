import { useEffect, useState } from 'react';

/** True from 1280px (xl): a detail panel can then sit beside the list instead of covering it. */
const useWideScreen = () => {
  const query = '(min-width: 1280px)';
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setWide(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return wide;
};

export default useWideScreen;
