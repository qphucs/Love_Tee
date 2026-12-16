import { useContext } from 'react';
import { ConfirmContext } from '../components/feedback/confirmContext';

/**
 * const confirm = useConfirm();
 * const ok = await confirm({ title, message, confirmText, cancelText, tone: 'danger' | 'warning' | 'default', details,
 *   onConfirm: async (reason) => api..., input: { label, placeholder, required }, blocked,
 *   acknowledge: text of a box that must be ticked before confirming });
 * Resolves false when cancelled; true (or the text typed in `input`) once onConfirm has finished without error.
 */
const useConfirm = () => {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error('useConfirm phải nằm trong <ConfirmProvider>');
  return confirm;
};

export default useConfirm;
