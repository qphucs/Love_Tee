import apiClient from './apiClient';

const LOCAL_STORAGE_KEY = 'lovetee_cart_items';

function getLocalCart() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalCart(items) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(items));
  } catch (e) {}
}

export const cartApi = {
  // Lấy danh sách sản phẩm trong giỏ hàng (kết nối API, tự động fallback nếu server chưa sẵn sàng)
  getCart: async () => {
    try {
      const res = await apiClient.get('/cart');
      if (res?.data) {
        saveLocalCart(res.data.items || []);
        return res.data;
      }
    } catch (err) {
      console.warn('Backend API /cart chưa phản hồi, chuyển sang chế độ giỏ hàng cục bộ:', err);
    }

    const items = getLocalCart();
    const subtotal = items.reduce(
      (acc, it) => acc + (Number(it.lineTotal) || Number(it.unitPrice) * (Number(it.quantity) || 1) || 0),
      0
    );
    return {
      items,
      subtotalAmount: subtotal,
    };
  },

  // Thêm sản phẩm vào giỏ
  addToCart: async ({ variantId, bundleId, quantity = 1, productInfo = {} }) => {
    try {
      const payload = { quantity };
      if (variantId) payload.variantId = variantId;
      if (bundleId) payload.bundleId = bundleId;

      const res = await apiClient.post('/cart/items', payload);
      if (res?.data) {
        const items = getLocalCart();
        const existingIdx = items.findIndex((it) => it.variantId === variantId);
        if (existingIdx >= 0) {
          items[existingIdx].quantity += quantity;
          items[existingIdx].lineTotal = items[existingIdx].unitPrice * items[existingIdx].quantity;
        } else {
          items.push(res.data);
        }
        saveLocalCart(items);
        return res.data;
      }
    } catch (err) {
      console.warn('Backend API /cart/items lỗi, lưu giỏ hàng vào trình duyệt:', err);
    }

    const items = getLocalCart();
    const existingIdx = items.findIndex((it) => it.variantId === variantId);
    const unitPrice = productInfo.price || 299000;
    let cartItem;

    if (existingIdx >= 0) {
      items[existingIdx].quantity += quantity;
      items[existingIdx].lineTotal = items[existingIdx].unitPrice * items[existingIdx].quantity;
      cartItem = items[existingIdx];
    } else {
      cartItem = {
        cartItemId: Date.now(),
        variantId: variantId || 1,
        bundleId: bundleId || null,
        productName: productInfo.name || 'Áo thun LoveTee Cặp Đôi',
        size: productInfo.size || 'M',
        color: productInfo.color || 'Trắng / Đen',
        quantity,
        unitPrice,
        lineTotal: unitPrice * quantity,
        imageUrl:
          productInfo.image ||
          'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=500&auto=format&fit=crop&q=60',
      };
      items.push(cartItem);
    }
    saveLocalCart(items);
    return cartItem;
  },

  // Cập nhật số lượng
  updateCartItem: async (cartItemId, quantity) => {
    try {
      const res = await apiClient.put(`/cart/items/${cartItemId}`, { quantity });
      if (res?.data) {
        const items = getLocalCart().map((it) => (it.cartItemId === cartItemId ? res.data : it));
        saveLocalCart(items);
        return res.data;
      }
    } catch (err) {
      console.warn('Backend updateCartItem lỗi, cập nhật trên trình duyệt:', err);
    }

    const items = getLocalCart().map((it) => {
      if (it.cartItemId === cartItemId) {
        return {
          ...it,
          quantity,
          lineTotal: (Number(it.unitPrice) || 0) * quantity,
        };
      }
      return it;
    });
    saveLocalCart(items);
    return items.find((it) => it.cartItemId === cartItemId);
  },

  // Xóa 1 item khỏi giỏ
  removeCartItem: async (cartItemId) => {
    try {
      await apiClient.delete(`/cart/items/${cartItemId}`);
    } catch (err) {
      console.warn('Backend removeCartItem lỗi, xóa trên trình duyệt:', err);
    }
    const items = getLocalCart().filter((it) => it.cartItemId !== cartItemId);
    saveLocalCart(items);
    return { success: true };
  },

  // Xóa toàn bộ giỏ hàng
  clearCart: async () => {
    try {
      await apiClient.delete('/cart');
    } catch (err) {
      console.warn('Backend clearCart lỗi, xóa trên trình duyệt:', err);
    }
    saveLocalCart([]);
    return { success: true };
  },

  // Xem trước checkout
  previewCheckout: async ({ addressId, voucherCodes = [], shippingFee } = {}) => {
    try {
      const res = await apiClient.post('/checkout/preview', { addressId, voucherCodes, shippingFee });
      if (res?.data) return res.data;
    } catch (err) {
      console.warn('Backend previewCheckout lỗi, tính toán cục bộ:', err);
    }

    const items = getLocalCart();
    const subtotal = items.reduce((acc, it) => acc + (Number(it.lineTotal) || 0), 0);
    const actualShipping = shippingFee != null ? shippingFee : subtotal >= 499000 || subtotal === 0 ? 0 : 30000;

    let discountAmount = 0;
    const appliedVouchers = [];
    for (const code of voucherCodes) {
      const norm = (code || '').trim().toUpperCase();
      let disc = 0;
      if (norm === 'COUPLE10') {
        disc = Math.round(subtotal * 0.1);
      } else if (norm === 'LOVE50K') {
        disc = 50000;
      } else if (norm === 'FREESHIP') {
        disc = actualShipping;
      } else {
        disc = Math.round(subtotal * 0.05);
      }
      if (disc > subtotal) disc = subtotal;
      discountAmount += disc;
      appliedVouchers.push({ voucherId: 1, code: norm, discountAmount: disc });
    }

    const grandTotal = Math.max(0, subtotal + actualShipping - discountAmount);

    return {
      subtotalAmount: subtotal,
      customizationFee: 0,
      discountAmount,
      shippingFee: actualShipping,
      grandTotal,
      appliedVouchers,
      receiver: {
        receiverName: 'Khách hàng',
        receiverPhone: '0912345678',
        receiverFullAddress: 'Việt Nam',
      },
    };
  },
};

export default cartApi;
