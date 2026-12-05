import { useState, useEffect } from 'react';
import { ArrowUp } from 'lucide-react';

/**
 * ScrollToTop Component
 *
 * Renders a floating button fixed at the bottom-right corner of the viewport.
 * Remains hidden until the user scrolls past the threshold (default: 300px).
 * Clicking triggers a smooth scroll back to the top of the page.
 *
 * @param {Object} props
 * @param {number} [props.threshold=300] - Scroll distance in pixels before the button appears
 * @param {string} [props.className] - Additional CSS classes
 */
const ScrollToTop = ({ threshold = 300, className = '' }) => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY || document.documentElement.scrollTop;
      setIsVisible(currentScrollY > threshold);
    };

    // Passive listener for optimal scrolling performance
    window.addEventListener('scroll', handleScroll, { passive: true });
    // Check initial position on mount
    handleScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, [threshold]);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  };

  return (
    <>
      {isVisible && (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Cuộn lên đầu trang"
          title="Cuộn lên đầu trang"
          className={`animate-fade-in fixed bottom-7 right-7 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-primary-600 text-cream shadow-md transition-colors hover:bg-primary-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 ${className}`}
        >
          <ArrowUp className="h-5 w-5 stroke-[2.5]" />
        </button>
      )}
    </>
  );
};

export default ScrollToTop;
