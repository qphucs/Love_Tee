import apiClient from './apiClient';

const download = async (path, params, fallbackName) => {
  const { blob, fileName } = await apiClient.get(path, { params, responseType: 'blob' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName || fallbackName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

export const staffApi = {
  // 1. Thống kê KPI
  getStatistics: () => apiClient.get('/admin/staff/statistics'),

  // 2. Danh sách nhân viên + phân trang + tìm kiếm/lọc
  getStaffList: (params, options) => apiClient.get('/admin/staff', { params, ...options }),

  // 3. Chi tiết nhân viên: { staff, sales, openShift }
  getStaffById: (id) => apiClient.get(`/admin/staff/${id}`),
  // Ca bán hàng của nhân viên (phân trang)
  getShifts: (id, params) => apiClient.get(`/admin/staff/${id}/shifts`, { params }),
  // Đặt lại mật khẩu: { newPassword, confirmPassword }
  resetPassword: (id, payload) => apiClient.post(`/admin/staff/${id}/reset-password`, payload),

  // 4. Thêm nhân viên
  createStaff: (data) => apiClient.post('/admin/staff', data),

  // 5. Cập nhật nhân viên
  updateStaff: (id, data) => apiClient.put(`/admin/staff/${id}`, data),

  // 6. Khóa/mở nhân viên
  updateStaffStatus: (id, isActive) => apiClient.patch(`/admin/staff/${id}/status`, { isActive }),

  // 7. Lấy danh sách chức vụ
  getPositions: () => apiClient.get('/admin/staff/positions'),

  // 8. Lấy danh sách cửa hàng (đang hoạt động; includeInactive cho bộ lọc)
  getStores: (includeInactive = false) => apiClient.get('/admin/stores', { params: { includeInactive } }),

  // 9. Nhập Excel (multipart: apiClient lets the browser set the boundary for FormData)
  importExcel: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post('/admin/staff/import', formData);
  },

  // 10. Xuất Excel
  exportExcel: (params) => download('/admin/staff/export', params, 'danh-sach-nhan-vien.xlsx'),

  // 11. File mẫu nhập Excel (.xlsx)
  downloadTemplate: () => download('/admin/staff/import-template', undefined, 'mau-nhap-nhan-vien.xlsx'),
};

export default staffApi;
