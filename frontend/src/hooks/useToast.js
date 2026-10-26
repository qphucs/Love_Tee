import toast from '../components/feedback/toastStore';

/** toast.success / error / warning / info(message). The same object can be imported outside React. */
const useToast = () => toast;

export default useToast;
