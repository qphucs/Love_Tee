import toast from '../components/feedback/toastStore';

/** Copies text to the clipboard with a toast; false when the browser refuses (the text stays visible on screen). */
export const copyText = async (text, successMessage = 'Đã sao chép') => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(successMessage);
    return true;
  } catch {
    toast.warning('Trình duyệt không cho sao chép tự động, hãy chọn và sao chép thủ công');
    return false;
  }
};

/**
 * Share sheet of the phone (Web Share API); on browsers without it the text is copied instead.
 * Closing the share sheet is not an error.
 */
export const shareText = async ({ title, text, url, copyValue, copiedMessage }) => {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return true;
    } catch (error) {
      if (error?.name === 'AbortError') return false;
    }
  }
  return copyText(copyValue ?? text, copiedMessage);
};
