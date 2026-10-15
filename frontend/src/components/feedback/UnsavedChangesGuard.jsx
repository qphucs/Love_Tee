import { useCallback, useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';
import useConfirm from '../../hooks/useConfirm';
import { clearDirtySources, hasUnsavedChanges, UNSAVED_CONFIRM } from './unsavedChangesStore';

/**
 * The one navigation blocker of a layout (react-router allows one at a time): while a form has unsaved changes,
 * going to another page asks "Bạn có thay đổi chưa lưu. Rời đi và bỏ thay đổi?", and closing / reloading the tab
 * shows the browser's own warning.
 */
const UnsavedChangesGuard = () => {
  const confirm = useConfirm();
  const shouldBlock = useCallback(({ currentLocation, nextLocation }) => hasUnsavedChanges()
    && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search), []);
  const blocker = useBlocker(shouldBlock);
  const blockerRef = useRef(blocker);
  useEffect(() => {
    blockerRef.current = blocker;
  });

  // asked once per blocked navigation (the blocker object changes on every render)
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    confirm(UNSAVED_CONFIRM).then((ok) => {
      const current = blockerRef.current;
      if (current.state !== 'blocked') return;
      if (ok) {
        clearDirtySources();
        current.proceed();
      } else {
        current.reset();
      }
    });
  }, [blocker.state, confirm]);

  useEffect(() => {
    const warn = (event) => {
      if (!hasUnsavedChanges()) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  return null;
};

export default UnsavedChangesGuard;
