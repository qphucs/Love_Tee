import apiClient from './apiClient';

const INVOICE_STORAGE_KEY = 'lovetee_user_invoices';

function getLocalInvoices() {
  try {
    const raw = localStorage.getItem(INVOICE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalInvoices(invoices) {
  try {
    localStorage.setItem(INVOICE_STORAGE_KEY, JSON.stringify(invoices));
  } catch (e) {}
}

export const invoiceApi = {
  // Tạo hóa đơn đặt hàng
  createInvoice: async (payload) => {
    try {
      const res = await apiClient.post('/invoices', payload);
      if (res?.data) {
        const list = getLocalInvoices();
        list.unshift(res.data);
        saveLocalInvoices(list);
        return res.data;
      }
    } catch (err) {
      console.warn('Backend /invoices chưa phản hồi, tạo hóa đơn trên bộ nhớ cục bộ:', err);
    }

    // Fallback: Generate local invoice
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomCode = 'INV' + dateStr + Math.floor(1000 + Math.random() * 9000);
    const localInvoice = {
      invoiceId: Date.now(),
      invoiceCode: randomCode,
      invoiceStatus: 'pending',
      paymentStatus: 'unpaid',
      shippingStatus: 'pending',
      grandTotal: payload.grandTotal || 0,
      receiverName: payload.recipientName || 'Khách hàng',
      receiverPhone: payload.receiverPhone || '0912345678',
      receiverFullAddress: payload.receiverFullAddress || 'Việt Nam',
      paymentMethod: payload.paymentMethod || 'cod',
      createdAt: new Date().toISOString(),
      items: payload.items || [],
    };

    const list = getLocalInvoices();
    list.unshift(localInvoice);
    saveLocalInvoices(list);

    return localInvoice;
  },

  // Danh sách hóa đơn của tôi
  getMyInvoices: async () => {
    try {
      const res = await apiClient.get('/me/invoices');
      if (res?.data) {
        saveLocalInvoices(res.data);
        return res.data;
      }
    } catch (err) {
      console.warn('Backend /me/invoices chưa phản hồi, lấy hóa đơn cục bộ:', err);
    }
    return getLocalInvoices();
  },

  // Chi tiết 1 hóa đơn
  getInvoice: async (invoiceId) => {
    try {
      const res = await apiClient.get(`/me/invoices/${invoiceId}`);
      if (res?.data) return res.data;
    } catch (err) {
      console.warn('Backend getInvoice lỗi, tìm trong bộ nhớ cục bộ:', err);
    }
    const list = getLocalInvoices();
    return list.find((it) => String(it.invoiceId) === String(invoiceId) || it.invoiceCode === String(invoiceId));
  },

  // Hủy hóa đơn
  cancelInvoice: async (invoiceId, reason) => {
    try {
      const res = await apiClient.put(`/me/invoices/${invoiceId}/cancel`, { reason });
      if (res?.data) return res.data;
    } catch (err) {
      console.warn('Backend cancelInvoice lỗi, cập nhật cục bộ:', err);
    }

    const list = getLocalInvoices().map((it) => {
      if (String(it.invoiceId) === String(invoiceId)) {
        return { ...it, invoiceStatus: 'cancelled', note: (it.note ? it.note + ' | ' : '') + 'Lý do: ' + reason };
      }
      return it;
    });
    saveLocalInvoices(list);
    return { success: true };
  },
};

export default invoiceApi;
