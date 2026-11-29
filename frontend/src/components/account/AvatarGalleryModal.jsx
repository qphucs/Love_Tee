import { useState } from 'react';
import { Sparkles, Check, Loader2 } from 'lucide-react';
import { Button } from '../ui';
import Modal from '../ui/Modal';
import useToast from '../../hooks/useToast';

const AI_AVATARS = [
  { id: 1, name: 'Anime Couple Aesthetic', url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&q=80' },
  { id: 2, name: 'Romantic Sunset', url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&q=80' },
  { id: 3, name: 'Sweetheart Portrait', url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400&q=80' },
  { id: 4, name: 'Chibi Love Blossom', url: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&q=80' },
  { id: 5, name: 'Dreamy Pastel Vibe', url: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400&q=80' },
  { id: 6, name: 'Cosmic Starry Heart', url: 'https://images.unsplash.com/photo-1501196354995-cbb51c65aaea?w=400&q=80' },
  { id: 7, name: 'Warm Golden Hour', url: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=400&q=80' },
  { id: 8, name: 'Lovely Smile', url: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=400&q=80' },
];

const AvatarGalleryModal = ({ open, onClose, onSelect }) => {
  const toast = useToast();
  const [selectedId, setSelectedId] = useState(null);
  const [loadingUrl, setLoadingUrl] = useState(null);

  const handleSelect = async (item) => {
    setSelectedId(item.id);
    setLoadingUrl(item.url);
    try {
      const response = await fetch(item.url);
      const blob = await response.blob();
      const file = new File([blob], `ai-avatar-${item.id}.jpg`, { type: 'image/jpeg' });
      onSelect(file);
      onClose();
    } catch (err) {
      console.error(err);
      toast.error('Không thể chọn ảnh từ thư viện AI.');
    } finally {
      setLoadingUrl(null);
      setSelectedId(null);
    }
  };

  return (
    <Modal open={open} title="Chọn Avatar AI & Thư viện mẫu" size="lg" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-xs text-warm-500 flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-primary-500" />
          Chọn một avatar AI độc đáo để làm ảnh đại diện cho tài khoản của bạn.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 max-h-[60vh] overflow-y-auto p-1">
          {AI_AVATARS.map((item) => {
            const isLoading = loadingUrl === item.url;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item)}
                disabled={Boolean(loadingUrl)}
                className={`group relative rounded-2xl overflow-hidden border-2 aspect-square transition-all focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                  selectedId === item.id ? 'border-primary-600 ring-2 ring-primary-300 scale-98' : 'border-warm-200 hover:border-primary-400'
                }`}
              >
                <img src={item.url} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent p-2 text-left">
                  <p className="text-[11px] font-semibold text-white truncate">{item.name}</p>
                </div>
                {isLoading && (
                  <div className="absolute inset-0 bg-white/60 backdrop-blur-xs flex items-center justify-center">
                    <Loader2 className="w-6 h-6 text-primary-600 animate-spin" />
                  </div>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex justify-end pt-2">
          <Button variant="ghost" onClick={onClose}>Đóng</Button>
        </div>
      </div>
    </Modal>
  );
};

export default AvatarGalleryModal;
