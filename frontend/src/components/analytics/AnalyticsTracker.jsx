import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { initGA, trackPageView } from '../../utils/analytics';

/**
 * AnalyticsTracker: listens to React Router location changes and automatically
 * sends page_view events to Google Analytics 4.
 */
export function AnalyticsTracker() {
  const location = useLocation();

  useEffect(() => {
    // Ensure GA is initialized
    initGA();
  }, []);

  useEffect(() => {
    // Wait for document.title to update
    const timer = setTimeout(() => {
      trackPageView(location.pathname + location.search, document.title);
    }, 100);

    return () => clearTimeout(timer);
  }, [location.pathname, location.search]);

  return null;
}

export default AnalyticsTracker;
