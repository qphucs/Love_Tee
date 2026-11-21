import { useCallback, useEffect, useId, useRef } from 'react';
import useConfirm from './useConfirm';
import { setDirtySource, removeDirtySource, UNSAVED_CONFIRM } from '../components/feedback/unsavedChangesStore';

export { UNSAVED_CONFIRM };

/**
 * Marks a form as having unsaved changes while `dirty`. <UnsavedChangesGuard> (one per layout) then asks before going
 * to another page, and the browser warns before closing or reloading the tab.
 *  - guardClose(close): a function that asks the same question before close() — for the X / "Huỷ" / Escape of a form.
 *  - release(): call right after a successful save (before navigating), so the save itself is not blocked.
 */
const useUnsavedChanges = (dirty) => {
  const id = useId();
  const confirm = useConfirm();
  const dirtyRef = useRef(dirty);

  useEffect(() => {
    dirtyRef.current = dirty;
    setDirtySource(id, dirty);
  }, [id, dirty]);
  useEffect(() => () => removeDirtySource(id), [id]);

  const guardClose = useCallback((close) => async () => {
    if (dirtyRef.current && !(await confirm(UNSAVED_CONFIRM))) return;
    dirtyRef.current = false;
    setDirtySource(id, false);
    close();
  }, [confirm, id]);

  const release = useCallback(() => {
    dirtyRef.current = false;
    setDirtySource(id, false);
  }, [id]);

  return { guardClose, release };
};

/** true when the form differs from what it was opened with. */
export const isDirty = (form, initial) => Boolean(form && initial) && JSON.stringify(form) !== JSON.stringify(initial);

export default useUnsavedChanges;
