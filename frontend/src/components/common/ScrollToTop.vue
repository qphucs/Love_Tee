<script setup>
import { ref, onMounted, onUnmounted } from 'vue';

// Props cho phép tùy biến ngưỡng cuộn và khoảng cách
const props = defineProps({
  threshold: {
    type: Number,
    default: 300,
  },
  bottom: {
    type: String,
    default: '32px',
  },
  right: {
    type: String,
    default: '32px',
  },
});

const isVisible = ref(false);

/**
 * Kiểm tra vị trí cuộn hiện tại của window
 */
const handleScroll = () => {
  const scrollTop = window.scrollY || document.documentElement.scrollTop;
  isVisible.value = scrollTop > props.threshold;
};

/**
 * Cuộn mượt mà lên vị trí đầu trang
 */
const scrollToTop = () => {
  window.scrollTo({
    top: 0,
    behavior: 'smooth',
  });
};

onMounted(() => {
  window.addEventListener('scroll', handleScroll, { passive: true });
  // Kiểm tra ngay khi mount trong trường hợp trang đã ở vị trí cuộn
  handleScroll();
});

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll);
});
</script>

<template>
  <Transition name="fade-slide">
    <button
      v-if="isVisible"
      type="button"
      class="scroll-to-top-btn"
      :style="{ bottom: props.bottom, right: props.right }"
      @click="scrollToTop"
      aria-label="Cuộn lên đầu trang"
      title="Cuộn lên đầu trang"
    >
      <!-- Icon Mũi tên hướng lên -->
      <svg
        class="icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <line x1="12" y1="19" x2="12" y2="5" />
        <polyline points="5 12 12 5 19 12" />
      </svg>
    </button>
  </Transition>
</template>

<style scoped>
/* Nút cố định ở góc dưới bên phải màn hình */
.scroll-to-top-btn {
  position: fixed;
  z-index: 999;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  border: none;
  background: linear-gradient(135deg, #e11d48, #be123c); /* Tone đỏ LoveTee sang trọng */
  color: #ffffff;
  box-shadow: 0 4px 14px rgba(225, 29, 72, 0.35);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  outline: none;
  transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1),
              box-shadow 0.25s cubic-bezier(0.4, 0, 0.2, 1),
              background 0.25s ease;
}

.scroll-to-top-btn:hover {
  transform: translateY(-4px) scale(1.05);
  box-shadow: 0 8px 20px rgba(225, 29, 72, 0.45);
  background: linear-gradient(135deg, #f43f5e, #e11d48);
}

.scroll-to-top-btn:active {
  transform: translateY(-1px) scale(0.98);
  box-shadow: 0 3px 10px rgba(225, 29, 72, 0.3);
}

.icon {
  width: 20px;
  height: 20px;
  transition: transform 0.2s ease;
}

.scroll-to-top-btn:hover .icon {
  transform: translateY(-2px);
}

/* Hiệu ứng Fade & Slide mượt mà khi xuất hiện/biến mất */
.fade-slide-enter-active,
.fade-slide-leave-active {
  transition: opacity 0.3s ease, transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.fade-slide-enter-from,
.fade-slide-leave-to {
  opacity: 0;
  transform: translateY(16px) scale(0.9);
}
</style>
