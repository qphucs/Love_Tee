import apiClient from './apiClient';

export const staffApi = {
  // 1. Thống kê KPI
  getStatistics: () => apiClient.get('/admin/staff/statistics'),

  // 2. Danh sách nhân viên + phân trang + tìm kiếm/lọc
  getStaffList: (params) => apiClient.get('/admin/staff', { params }),

  // 3. Chi tiết nhân viên
  getStaffById: (id) => apiClient.get(`/admin/staff/${id}`),

  // 4. Thêm nhân viên
  createStaff: (data) => apiClient.post('/admin/staff', data),

  // 5. Cập nhật nhân viên
  updateStaff: (id, data) => apiClient.put(`/admin/staff/${id}`, data),

  // 6. Khóa/mở nhân viên
  updateStaffStatus: (id, isActive) => apiClient.patch(`/admin/staff/${id}/status`, { isActive }),

  // 7. Lấy danh sách chức vụ
  getPositions: () => apiClient.get('/admin/staff/positions'),

  // 8. Lấy danh sách cửa hàng
  getStores: () => apiClient.get('/admin/stores'),

  // 9. Nhập Excel (multipart: apiClient lets the browser set the boundary for FormData)
  importExcel: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post('/admin/staff/import', formData);
  },

  // 10. Xuất Excel
  exportExcel: async (params) => {
    const { blob, fileName } = await apiClient.get('/admin/staff/export', {
      params,
      responseType: 'blob',
    });

    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName || 'danh-sach-nhan-vien.xlsx');
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};

export default staffApi;
