// Forms with unsaved changes (useUnsavedChanges registers them); read by <UnsavedChangesGuard>.

export const UNSAVED_CONFIRM = {
  title: 'Bỏ thay đổi chưa lưu?',
  message: 'Bạn có thay đổi chưa lưu. Rời đi và bỏ thay đổi?',
  confirmText: 'Rời đi',
  cancelText: 'Ở lại',
  tone: 'warning',
};

const sources = new Map();

export const setDirtySource = (id, dirty) => sources.set(id, Boolean(dirty));
export const removeDirtySource = (id) => sources.delete(id);
export const hasUnsavedChanges = () => [...sources.values()].some(Boolean);
/** After "Rời đi": the forms being left no longer hold the navigation. */
export const clearDirtySources = () => sources.forEach((_, id) => sources.set(id, false));
