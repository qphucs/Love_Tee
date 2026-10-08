import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users, UserCheck, UserX, UserPlus, Search, Download, Upload,
  Plus, Eye, Edit3, Lock, Unlock, X, AlertCircle, CheckCircle2,
  FileSpreadsheet, Building2, Mail, Phone, ShieldCheck, RefreshCw
} from 'lucide-react';
import staffApi from '../../services/staffApi';
import { ROLE_LABELS } from '../../utils/constants';

const StaffManagement = () => {
  // State: Data
  const [staffList, setStaffList] = useState([]);
  const [statistics, setStatistics] = useState({
    totalStaff: 0,
    activeStaff: 0,
    inactiveStaff: 0,
    newThisMonth: 0,
  });
  const [positions, setPositions] = useState([]);
  const [stores, setStores] = useState([]);

  // State: Pagination & Filters
  const [pagination, setPagination] = useState({
    page: 0,
    size: 10,
    totalPages: 0,
    totalElements: 0,
  });
  const [searchKeyword, setSearchKeyword] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterPosition, setFilterPosition] = useState('');
  const [filterStore, setFilterStore] = useState('');

  // State: UI & Modals
  const [loading, setLoading] = useState(false);
  const [statsLoading, setStatsLoading] = useState(false);
  const [selectedStaffIds, setSelectedStaffIds] = useState([]);
  const [toast, setToast] = useState(null); // { type: 'success' | 'error', message: '' }

  // Modals
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const [currentStaff, setCurrentStaff] = useState(null); // For detail or edit
  const [isEditing, setIsEditing] = useState(false);
  const [statusConfirmTarget, setStatusConfirmTarget] = useState(null);

  // Form State
  const initialFormState = {
    staffCode: '',
    fullName: '',
    email: '',
    phone: '',
    positionName: 'Nhân viên bán hàng',
    role: 'staff',
    storeId: '',
    password: '',
    confirmPassword: '',
    isActive: true,
  };
  const [formData, setFormData] = useState(initialFormState);
  const [formErrors, setFormErrors] = useState({});
  const [formSubmitting, setFormSubmitting] = useState(false);

  // Excel Import State
  const [importFile, setImportFile] = useState(null);
  const [importLoading, setImportLoading] = useState(false);
  const [importResult, setImportResult] = useState(null);

  // Show toast helper
  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  // Fetch KPI Statistics
  const fetchStatistics = async () => {
    setStatsLoading(true);
    try {
      const res = await staffApi.getStatistics();
      if (res && res.data) {
        setStatistics(res.data);
      }
    } catch (err) {
      console.error('Failed to load staff statistics:', err);
    } finally {
      setStatsLoading(false);
    }
  };

  // Fetch Stores and Positions
  const fetchMetadata = async () => {
    try {
      const [posRes, storeRes] = await Promise.all([
        staffApi.getPositions(),
        staffApi.getStores(),
      ]);
      if (posRes?.data) setPositions(posRes.data);
      if (storeRes?.data) setStores(storeRes.data);
    } catch (err) {
      console.error('Failed to load stores or positions:', err);
    }
  };

  // Fetch Staff List with pagination and filter
  const fetchStaffList = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page: pagination.page,
        size: pagination.size,
      };
      if (searchKeyword.trim()) params.keyword = searchKeyword.trim();
      if (filterStatus !== '') params.status = filterStatus === 'active';
      if (filterPosition && filterPosition !== 'all') params.position = filterPosition;
      if (filterStore && filterStore !== 'all') params.storeId = filterStore;

      const res = await staffApi.getStaffList(params);
      if (res && res.data) {
        const pageData = res.data;
        setStaffList(pageData.content || []);
        setPagination((prev) => ({
          ...prev,
          totalPages: pageData.totalPages || 0,
          totalElements: pageData.totalElements || 0,
        }));
      }
    } catch (err) {
      console.error('Failed to load staff list:', err);
      showToast('error', 'Không thể tải danh sách nhân viên. Vui lòng thử lại!');
    } finally {
      setLoading(false);
    }
  }, [pagination.page, pagination.size, searchKeyword, filterStatus, filterPosition, filterStore]);

  // Initial load
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        fetchStatistics();
        fetchMetadata();
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Fetch staff on dependencies change
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        fetchStaffList();
      }
    });
    return () => {
      active = false;
    };
  }, [fetchStaffList]);

  // Debounced Search Handler
  const [searchInput, setSearchInput] = useState('');
  useEffect(() => {
    const handler = setTimeout(() => {
      setSearchKeyword(searchInput);
      setPagination((prev) => ({ ...prev, page: 0 }));
    }, 400);
    return () => clearTimeout(handler);
  }, [searchInput]);

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setIsEditing(false);
    setFormData(initialFormState);
    setFormErrors({});
    setIsFormModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (staff) => {
    setIsEditing(true);
    setCurrentStaff(staff);
    setFormData({
      staffCode: staff.staffCode || '',
      fullName: staff.fullName || '',
      email: staff.email || '',
      phone: staff.phone || '',
      positionName: staff.positionName || 'Nhân viên bán hàng',
      role: staff.role || 'staff',
      storeId: staff.storeId ? String(staff.storeId) : '',
      password: '',
      confirmPassword: '',
      isActive: staff.isActive ?? true,
    });
    setFormErrors({});
    setIsFormModalOpen(true);
  };

  // Open Detail Modal
  const handleOpenDetailModal = (staff) => {
    setCurrentStaff(staff);
    setIsDetailModalOpen(true);
  };

  // Open Status Confirm Modal
  const handleOpenConfirmStatus = (staff) => {
    setStatusConfirmTarget(staff);
    setIsConfirmModalOpen(true);
  };

  // Execute Status Toggle (Lock / Unlock)
  const handleConfirmToggleStatus = async () => {
    if (!statusConfirmTarget) return;
    try {
      const nextStatus = !statusConfirmTarget.isActive;
      await staffApi.updateStaffStatus(statusConfirmTarget.staffId, nextStatus);
      showToast('success', `${nextStatus ? 'Mở khóa' : 'Ngừng hoạt động'} nhân viên ${statusConfirmTarget.fullName} thành công!`);
      setIsConfirmModalOpen(false);
      setStatusConfirmTarget(null);
      fetchStaffList();
      fetchStatistics();
    } catch (err) {
      console.error('Error toggling staff status:', err);
      const msg = err.message || 'Có lỗi xảy ra khi đổi trạng thái nhân viên.';
      showToast('error', msg);
    }
  };

  // Validate form
  const validateForm = () => {
    const errors = {};
    if (!formData.fullName.trim()) {
      errors.fullName = 'Họ và tên không được để trống';
    }
    if (!formData.email.trim()) {
      errors.email = 'Email không được để trống';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errors.email = 'Email không đúng định dạng';
    }

    if (formData.phone && !/^[0-9+() -]{8,15}$/.test(formData.phone.trim())) {
      errors.phone = 'Số điện thoại không hợp lệ';
    }
    // a staff member sells and manages stock in one store
    if ((formData.role || 'staff') === 'staff' && !formData.storeId) {
      errors.storeId = 'Nhân viên cửa hàng phải thuộc một cửa hàng';
    }

    if (!isEditing) {
      if (!formData.password) {
        errors.password = 'Vui lòng nhập mật khẩu';
      } else if (formData.password.length < 6) {
        errors.password = 'Mật khẩu tối thiểu 6 ký tự';
      }
      if (formData.password !== formData.confirmPassword) {
        errors.confirmPassword = 'Mật khẩu xác nhận không khớp';
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Submit Create or Edit Form
  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setFormSubmitting(true);
    try {
      const payload = {
        fullName: formData.fullName.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim() || null,
        positionName: formData.positionName || null,
        role: formData.role || 'staff',
        storeId: formData.storeId ? parseInt(formData.storeId, 10) : null,
        isActive: formData.isActive,
      };

      if (!isEditing) {
        payload.staffCode = formData.staffCode.trim() || null;
        payload.password = formData.password;
        payload.confirmPassword = formData.confirmPassword;
        await staffApi.createStaff(payload);
        showToast('success', 'Thêm nhân viên mới thành công!');
      } else {
        await staffApi.updateStaff(currentStaff.staffId, payload);
        showToast('success', 'Cập nhật thông tin nhân viên thành công!');
      }

      setIsFormModalOpen(false);
      fetchStaffList();
      fetchStatistics();
      fetchMetadata();
    } catch (err) {
      console.error('Error submitting staff form:', err);
      const msg = err.message || 'Thao tác không thành công!';
      showToast('error', msg);
    } finally {
      setFormSubmitting(false);
    }
  };

  // Export to Excel
  const handleExportExcel = async () => {
    try {
      const params = {};
      if (searchKeyword.trim()) params.keyword = searchKeyword.trim();
      if (filterStatus !== '') params.status = filterStatus === 'active';
      if (filterPosition && filterPosition !== 'all') params.position = filterPosition;
      if (filterStore && filterStore !== 'all') params.storeId = filterStore;

      showToast('success', 'Đang tải file Excel về máy...');
      await staffApi.exportExcel(params);
    } catch (err) {
      console.error('Export Excel failed:', err);
      showToast('error', 'Xuất file Excel thất bại. Vui lòng kiểm tra lại!');
    }
  };

  // Handle Excel Import
  const handleImportSubmit = async (e) => {
    e.preventDefault();
    if (!importFile) {
      showToast('error', 'Vui lòng chọn file Excel .xlsx để nhập!');
      return;
    }

    setImportLoading(true);
    setImportResult(null);
    try {
      const res = await staffApi.importExcel(importFile);
      if (res && res.data) {
        setImportResult(res.data);
        if (res.data.successCount > 0) {
          showToast('success', `Đã nhập thành công ${res.data.successCount} nhân viên!`);
          fetchStaffList();
          fetchStatistics();
          fetchMetadata();
        } else {
          showToast('error', 'Không thể nhập nhân viên nào do dữ liệu lỗi.');
        }
      }
    } catch (err) {
      console.error('Import Excel failed:', err);
      const msg = err.message || 'Lỗi xử lý file Excel!';
      showToast('error', msg);
    } finally {
      setImportLoading(false);
    }
  };

  // Helper download sample Excel template
  const handleDownloadSampleTemplate = () => {
    // CSV fallback with BOM for immediate download without extra request
    const csvContent = '\uFEFFMã NV,Họ và tên,Email,Số điện thoại,Chức vụ,Mã cửa hàng,Mật khẩu,Vai trò\n' +
      'NV101,Nguyễn Văn Mẫu,mau.nguyen@lovetee.com,0987654321,Nhân viên bán hàng,ST-HN-01,123456,staff\n' +
      'NV102,Trần Thị Hoa,hoa.tran@lovetee.com,0987654322,Thu ngân,ST-HN-01,123456,staff';
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'mau_nhap_nhan_vien.csv');
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  // Select all checkbox
  const isAllSelected = useMemo(() => {
    if (staffList.length === 0) return false;
    return staffList.every((s) => selectedStaffIds.includes(s.staffId));
  }, [staffList, selectedStaffIds]);

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedStaffIds([]);
    } else {
      setSelectedStaffIds(staffList.map((s) => s.staffId));
    }
  };

  const handleToggleSelectRow = (id) => {
    setSelectedStaffIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // KPI items configuration
  const kpis = [
    {
      title: 'Tổng nhân viên',
      value: statistics.totalStaff,
      icon: <Users className="w-6 h-6 text-blue-500" />,
      bg: 'bg-blue-50',
    },
    {
      title: 'Đang hoạt động',
      value: statistics.activeStaff,
      icon: <UserCheck className="w-6 h-6 text-green-500" />,
      bg: 'bg-green-50',
    },
    {
      title: 'Ngừng hoạt động',
      value: statistics.inactiveStaff,
      icon: <UserX className="w-6 h-6 text-gray-500" />,
      bg: 'bg-gray-100',
    },
    {
      title: 'Nhân viên mới tháng này',
      value: statistics.newThisMonth,
      icon: <UserPlus className="w-6 h-6 text-primary-500" />,
      bg: 'bg-primary-50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-3 px-5 py-3 rounded-2xl shadow-xl transition-all border ${
            toast.type === 'success'
              ? 'bg-green-50 border-green-200 text-green-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          <span className="text-sm font-medium">{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Quản lý Nhân viên</h2>
          <p className="text-sm text-gray-500 mt-1">
            Quản lý thông tin, tài khoản và trạng thái làm việc của nhân viên.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => {
              setImportFile(null);
              setImportResult(null);
              setIsImportModalOpen(true);
            }}
            className="px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-gray-50 transition-colors shadow-sm"
          >
            <Upload className="w-4 h-4 text-gray-500" /> Nhập Excel
          </button>

          <button
            onClick={handleExportExcel}
            className="px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-gray-50 transition-colors shadow-sm"
          >
            <Download className="w-4 h-4 text-gray-500" /> Xuất Excel
          </button>

          <button
            onClick={handleOpenCreateModal}
            className="px-4 py-2 bg-primary-600 text-white rounded-xl text-sm font-semibold flex items-center gap-2 hover:bg-primary-700 transition-colors shadow-sm shadow-primary-200"
          >
            <Plus className="w-4 h-4" /> Thêm nhân viên mới
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, index) => (
          <div
            key={index}
            className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex items-center justify-between transition-all hover:shadow-md"
          >
            <div>
              <p className="text-sm font-medium text-gray-500 mb-1">{kpi.title}</p>
              <h3 className="text-2xl font-bold text-gray-900">
                {statsLoading ? '...' : kpi.value}
              </h3>
            </div>
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${kpi.bg}`}>
              {kpi.icon}
            </div>
          </div>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col md:flex-row justify-between gap-4">
        <div className="relative w-full md:w-96">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm theo mã, tên, email, SĐT..."
            className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all"
          />
        </div>

        <div className="flex flex-wrap gap-3">
          {/* Position Filter */}
          <select
            value={filterPosition}
            onChange={(e) => {
              setFilterPosition(e.target.value);
              setPagination((p) => ({ ...p, page: 0 }));
            }}
            className="bg-white border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 text-gray-700"
          >
            <option value="">Chức vụ (Tất cả)</option>
            {positions.map((pos, idx) => (
              <option key={idx} value={pos}>
                {pos}
              </option>
            ))}
          </select>

          {/* Store Filter */}
          <select
            value={filterStore}
            onChange={(e) => {
              setFilterStore(e.target.value);
              setPagination((p) => ({ ...p, page: 0 }));
            }}
            className="bg-white border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 text-gray-700"
          >
            <option value="">Cửa hàng (Tất cả)</option>
            {stores.map((s) => (
              <option key={s.storeId} value={s.storeId}>
                {s.storeName}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={filterStatus}
            onChange={(e) => {
              setFilterStatus(e.target.value);
              setPagination((p) => ({ ...p, page: 0 }));
            }}
            className="bg-white border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 text-gray-700"
          >
            <option value="">Trạng thái (Tất cả)</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Ngừng hoạt động</option>
          </select>

          {/* Reset button */}
          {(searchInput || filterStatus || filterPosition || filterStore) && (
            <button
              onClick={() => {
                setSearchInput('');
                setSearchKeyword('');
                setFilterStatus('');
                setFilterPosition('');
                setFilterStore('');
                setPagination((p) => ({ ...p, page: 0 }));
              }}
              className="p-2 text-gray-400 hover:text-gray-700 border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
              title="Đặt lại bộ lọc"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-primary-50 text-gray-600 font-medium">
              <tr>
                <th className="px-6 py-4 rounded-tl-2xl w-12">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={handleToggleSelectAll}
                    className="rounded text-primary-500 focus:ring-primary-500"
                  />
                </th>
                <th className="px-6 py-4">Nhân viên</th>
                <th className="px-6 py-4">Mã nhân viên</th>
                <th className="px-6 py-4">Email / SĐT</th>
                <th className="px-6 py-4">Chức vụ</th>
                <th className="px-6 py-4">Cửa hàng</th>
                <th className="px-6 py-4">Trạng thái</th>
                <th className="px-6 py-4">Ngày tạo</th>
                <th className="px-6 py-4 rounded-tr-2xl text-center">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan="9" className="px-6 py-12 text-center text-gray-500">
                    <div className="flex items-center justify-center gap-3">
                      <div className="w-6 h-6 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
                      <span>Đang tải danh sách nhân viên...</span>
                    </div>
                  </td>
                </tr>
              ) : staffList.length === 0 ? (
                <tr>
                  <td colSpan="9" className="px-6 py-12 text-center text-gray-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Users className="w-10 h-10 text-gray-300" />
                      <p className="text-gray-600 font-medium">Không tìm thấy nhân viên nào</p>
                      <p className="text-xs text-gray-400">
                        Thử thay đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                staffList.map((staff) => (
                  <tr key={staff.staffId} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <input
                        type="checkbox"
                        checked={selectedStaffIds.includes(staff.staffId)}
                        onChange={() => handleToggleSelectRow(staff.staffId)}
                        className="rounded text-primary-500 focus:ring-primary-500"
                      />
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 font-bold text-xs shrink-0">
                          {staff.fullName ? staff.fullName.charAt(0).toUpperCase() : 'NV'}
                        </div>
                        <div>
                          <span className="font-medium text-gray-900">{staff.fullName}</span>
                          {staff.role && (
                            <span className="ml-2 px-1.5 py-0.5 text-[10px] uppercase font-semibold bg-gray-100 text-gray-600 rounded">
                              {ROLE_LABELS[staff.role] || staff.role}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-semibold text-primary-700 bg-primary-50 px-2.5 py-1 rounded-lg text-xs">
                        {staff.staffCode}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-gray-900">{staff.email || '-'}</p>
                      <p className="text-xs text-gray-500">{staff.phone || '-'}</p>
                    </td>
                    <td className="px-6 py-4 font-medium text-gray-700">
                      {staff.positionName || 'Nhân viên'}
                    </td>
                    <td className="px-6 py-4 text-gray-600">
                      {staff.storeName || (
                        <span className="text-gray-400 italic">Toàn hệ thống</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${
                          staff.isActive
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            staff.isActive ? 'bg-green-500' : 'bg-gray-400'
                          }`}
                        />
                        {staff.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-gray-500 text-xs">
                      {staff.createdAt
                        ? new Date(staff.createdAt).toLocaleDateString('vi-VN', {
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                          })
                        : '-'}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex justify-center gap-1.5 text-gray-400">
                        <button
                          onClick={() => handleOpenDetailModal(staff)}
                          className="hover:text-primary-600 p-1.5 bg-white border border-gray-200 rounded-lg shadow-sm hover:border-primary-300 transition-colors"
                          title="Xem chi tiết"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleOpenEditModal(staff)}
                          className="hover:text-blue-600 p-1.5 bg-white border border-gray-200 rounded-lg shadow-sm hover:border-blue-300 transition-colors"
                          title="Chỉnh sửa thông tin"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleOpenConfirmStatus(staff)}
                          className={`p-1.5 bg-white border border-gray-200 rounded-lg shadow-sm transition-colors ${
                            staff.isActive
                              ? 'hover:text-red-600 hover:border-red-300'
                              : 'hover:text-green-600 hover:border-green-300'
                          }`}
                          title={staff.isActive ? 'Ngừng hoạt động nhân viên' : 'Kích hoạt lại'}
                        >
                          {staff.isActive ? (
                            <Lock className="w-4 h-4 text-red-500" />
                          ) : (
                            <Unlock className="w-4 h-4 text-green-600" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="p-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between text-sm text-gray-500 bg-gray-50/50 gap-4">
          <p>
            Hiển thị{' '}
            <span className="font-semibold text-gray-700">
              {pagination.totalElements > 0 ? pagination.page * pagination.size + 1 : 0}
            </span>{' '}
            -{' '}
            <span className="font-semibold text-gray-700">
              {Math.min((pagination.page + 1) * pagination.size, pagination.totalElements)}
            </span>{' '}
            của <span className="font-semibold text-gray-700">{pagination.totalElements}</span>{' '}
            nhân viên
          </p>

          <div className="flex items-center gap-1">
            <button
              disabled={pagination.page === 0}
              onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
              className="px-3 py-1 border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Trước
            </button>

            {Array.from({ length: pagination.totalPages }, (_, i) => i)
              .filter((i) => {
                // Hiển thị các trang gần trang hiện tại
                return (
                  i === 0 ||
                  i === pagination.totalPages - 1 ||
                  Math.abs(i - pagination.page) <= 1
                );
              })
              .map((pageNum, idx, arr) => {
                const prev = arr[idx - 1];
                const showEllipsis = prev !== undefined && pageNum - prev > 1;

                return (
                  <div key={pageNum} className="flex items-center">
                    {showEllipsis && <span className="px-2 text-gray-400">...</span>}
                    <button
                      onClick={() => setPagination((p) => ({ ...p, page: pageNum }))}
                      className={`px-3 py-1 rounded-lg text-sm font-medium transition-colors ${
                        pagination.page === pageNum
                          ? 'bg-primary-600 text-white shadow-sm'
                          : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      {pageNum + 1}
                    </button>
                  </div>
                );
              })}

            <button
              disabled={
                pagination.totalPages === 0 || pagination.page >= pagination.totalPages - 1
              }
              onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
              className="px-3 py-1 border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Sau
            </button>
          </div>
        </div>
      </div>

      {/* ================= MODAL: CREATE / EDIT STAFF ================= */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="p-6 border-b border-gray-100 flex items-center justify-between sticky top-0 bg-white z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-primary-50 flex items-center justify-center text-primary-600">
                  {isEditing ? <Edit3 className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">
                    {isEditing ? 'Chỉnh sửa thông tin nhân viên' : 'Thêm nhân viên mới'}
                  </h3>
                  <p className="text-xs text-gray-500">
                    {isEditing
                      ? `Cập nhật thông tin cho mã NV: ${formData.staffCode}`
                      : 'Tạo tài khoản và hồ sơ nhân viên trong hệ thống LoveTee'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsFormModalOpen(false)}
                className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleFormSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Staff Code */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Mã nhân viên {isEditing ? '' : '(Tùy chọn)'}
                  </label>
                  <input
                    type="text"
                    disabled={isEditing}
                    value={formData.staffCode}
                    onChange={(e) => setFormData({ ...formData, staffCode: e.target.value })}
                    placeholder={isEditing ? '' : 'Tự động tạo (ví dụ: NV003)'}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 bg-gray-50/50 disabled:bg-gray-100 disabled:text-gray-500"
                  />
                  {!isEditing && (
                    <p className="text-[11px] text-gray-400 mt-1">Để trống để hệ thống tự sinh mã NV</p>
                  )}
                </div>

                {/* Full Name */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Họ và tên <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    placeholder="Nguyễn Văn A"
                    className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 ${
                      formErrors.fullName ? 'border-red-400 bg-red-50/20' : 'border-gray-200'
                    }`}
                  />
                  {formErrors.fullName && (
                    <p className="text-xs text-red-500 mt-1">{formErrors.fullName}</p>
                  )}
                </div>

                {/* Email */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Email tài khoản <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="nhanvien@lovetee.com"
                    className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 ${
                      formErrors.email ? 'border-red-400 bg-red-50/20' : 'border-gray-200'
                    }`}
                  />
                  {formErrors.email && (
                    <p className="text-xs text-red-500 mt-1">{formErrors.email}</p>
                  )}
                </div>

                {/* Phone */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="0912345678"
                    className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 ${
                      formErrors.phone ? 'border-red-400 bg-red-50/20' : 'border-gray-200'
                    }`}
                  />
                  {formErrors.phone && (
                    <p className="text-xs text-red-500 mt-1">{formErrors.phone}</p>
                  )}
                </div>

                {/* Position Name */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Chức danh / Vị trí
                  </label>
                  <input
                    type="text"
                    value={formData.positionName}
                    onChange={(e) => setFormData({ ...formData, positionName: e.target.value })}
                    placeholder="Nhân viên bán hàng, Thu ngân..."
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200"
                  />
                </div>

                {/* Store Select */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Cửa hàng làm việc
                  </label>
                  <select
                    value={formData.storeId}
                    onChange={(e) => setFormData({ ...formData, storeId: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 text-gray-700"
                  >
                    <option value="">{formData.role === 'admin' ? 'Toàn hệ thống (không gắn cửa hàng)' : 'Chọn cửa hàng'}</option>
                    {stores.map((s) => (
                      <option key={s.storeId} value={s.storeId}>
                        {s.storeName} ({s.storeCode})
                      </option>
                    ))}
                  </select>
                  {formErrors.storeId && <p className="text-xs text-red-600 mt-1">{formErrors.storeId}</p>}
                </div>

                {/* System Role */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Vai trò phân quyền
                  </label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 text-gray-700"
                  >
                    <option value="staff">Nhân viên cửa hàng (staff)</option>
                    <option value="admin">Quản trị viên (admin)</option>
                  </select>
                </div>

                {/* Working Status */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Trạng thái làm việc
                  </label>
                  <select
                    value={formData.isActive ? 'true' : 'false'}
                    onChange={(e) =>
                      setFormData({ ...formData, isActive: e.target.value === 'true' })
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 text-gray-700"
                  >
                    <option value="true">Đang hoạt động</option>
                    <option value="false">Ngừng hoạt động / Khóa</option>
                  </select>
                </div>
              </div>

              {/* Password section only on CREATE */}
              {!isEditing && (
                <div className="pt-2 border-t border-gray-100">
                  <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-3">
                    Mật khẩu đăng nhập
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Mật khẩu <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="password"
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        placeholder="Tối thiểu 6 ký tự"
                        className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 ${
                          formErrors.password ? 'border-red-400 bg-red-50/20' : 'border-gray-200'
                        }`}
                      />
                      {formErrors.password && (
                        <p className="text-xs text-red-500 mt-1">{formErrors.password}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Xác nhận mật khẩu <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="password"
                        value={formData.confirmPassword}
                        onChange={(e) =>
                          setFormData({ ...formData, confirmPassword: e.target.value })
                        }
                        placeholder="Nhập lại mật khẩu"
                        className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 ${
                          formErrors.confirmPassword
                            ? 'border-red-400 bg-red-50/20'
                            : 'border-gray-200'
                        }`}
                      />
                      {formErrors.confirmPassword && (
                        <p className="text-xs text-red-500 mt-1">{formErrors.confirmPassword}</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-4 border-t border-gray-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={formSubmitting}
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50 transition-colors"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                  {formSubmitting && (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  )}
                  {isEditing ? 'Lưu thay đổi' : 'Xác nhận tạo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: DETAIL ================= */}
      {isDetailModalOpen && currentStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 w-full max-w-lg overflow-hidden">
            {/* Modal Header */}
            <div className="p-6 bg-gradient-to-r from-primary-50 to-pink-50 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-white shadow-sm flex items-center justify-center text-primary-600 font-bold text-lg">
                  {currentStaff.fullName ? currentStaff.fullName.charAt(0).toUpperCase() : 'NV'}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">{currentStaff.fullName}</h3>
                  <p className="text-xs text-primary-600 font-semibold">{currentStaff.staffCode}</p>
                </div>
              </div>
              <button
                onClick={() => setIsDetailModalOpen(false)}
                className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-white/80 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="bg-gray-50/80 p-3.5 rounded-2xl">
                  <p className="text-xs text-gray-400 mb-1 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" /> Email
                  </p>
                  <p className="font-medium text-gray-900 break-all">{currentStaff.email || '-'}</p>
                </div>

                <div className="bg-gray-50/80 p-3.5 rounded-2xl">
                  <p className="text-xs text-gray-400 mb-1 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" /> Số điện thoại
                  </p>
                  <p className="font-medium text-gray-900">{currentStaff.phone || '-'}</p>
                </div>

                <div className="bg-gray-50/80 p-3.5 rounded-2xl">
                  <p className="text-xs text-gray-400 mb-1">Chức vụ</p>
                  <p className="font-semibold text-gray-800">
                    {currentStaff.positionName || 'Nhân viên'}
                  </p>
                </div>

                <div className="bg-gray-50/80 p-3.5 rounded-2xl">
                  <p className="text-xs text-gray-400 mb-1 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" /> Cửa hàng
                  </p>
                  <p className="font-semibold text-gray-800">
                    {currentStaff.storeName || 'Toàn hệ thống'}
                  </p>
                </div>

                <div className="bg-gray-50/80 p-3.5 rounded-2xl">
                  <p className="text-xs text-gray-400 mb-1 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" /> Vai trò tài khoản
                  </p>
                  <span className="inline-block px-2 py-0.5 rounded text-xs font-bold uppercase bg-primary-100 text-primary-700">
                    {ROLE_LABELS[currentStaff.role] || currentStaff.role || ROLE_LABELS.staff}
                  </span>
                </div>

                <div className="bg-gray-50/80 p-3.5 rounded-2xl">
                  <p className="text-xs text-gray-400 mb-1">Trạng thái nhân viên</p>
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      currentStaff.isActive
                        ? 'bg-green-100 text-green-700'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {currentStaff.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động'}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-400">
                <span>
                  Ngày tham gia:{' '}
                  {currentStaff.createdAt
                    ? new Date(currentStaff.createdAt).toLocaleDateString('vi-VN', {
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '-'}
                </span>
                <span>ID Hồ sơ: #{currentStaff.staffId}</span>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <button
                onClick={() => {
                  setIsDetailModalOpen(false);
                  handleOpenEditModal(currentStaff);
                }}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-sm font-semibold transition-colors"
              >
                Chỉnh sửa
              </button>
              <button
                onClick={() => setIsDetailModalOpen(false)}
                className="px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-100 transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: CONFIRM TOGGLE STATUS ================= */}
      {isConfirmModalOpen && statusConfirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 w-full max-w-md p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                  statusConfirmTarget.isActive
                    ? 'bg-red-50 text-red-600'
                    : 'bg-green-50 text-green-600'
                }`}
              >
                {statusConfirmTarget.isActive ? (
                  <Lock className="w-6 h-6" />
                ) : (
                  <Unlock className="w-6 h-6" />
                )}
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  {statusConfirmTarget.isActive
                    ? 'Xác nhận ngừng hoạt động?'
                    : 'Xác nhận mở khóa nhân viên?'}
                </h3>
                <p className="text-xs text-gray-500">
                  {statusConfirmTarget.fullName} ({statusConfirmTarget.staffCode})
                </p>
              </div>
            </div>

            <p className="text-sm text-gray-600 leading-relaxed">
              {statusConfirmTarget.isActive ? (
                <>
                  Bạn có chắc muốn ngừng hoạt động nhân viên này? Tài khoản sẽ bị khóa đăng nhập và
                  trạng thái chuyển thành <span className="font-bold text-red-600">Ngừng hoạt động</span>.
                  Dữ liệu lịch sử vẫn được bảo toàn.
                </>
              ) : (
                <>
                  Bạn có chắc muốn kích hoạt lại nhân viên này? Tài khoản sẽ được phép đăng nhập lại
                  bình thường.
                </>
              )}
            </p>

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => {
                  setIsConfirmModalOpen(false);
                  setStatusConfirmTarget(null);
                }}
                className="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50 transition-colors"
              >
                Hủy bỏ
              </button>
              <button
                onClick={handleConfirmToggleStatus}
                className={`px-5 py-2 rounded-xl text-white text-sm font-semibold transition-colors ${
                  statusConfirmTarget.isActive
                    ? 'bg-red-600 hover:bg-red-700 shadow-sm shadow-red-200'
                    : 'bg-green-600 hover:bg-green-700 shadow-sm shadow-green-200'
                }`}
              >
                {statusConfirmTarget.isActive ? 'Đồng ý ngừng hoạt động' : 'Kích hoạt lại'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: IMPORT EXCEL ================= */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="p-6 border-b border-gray-100 flex items-center justify-between sticky top-0 bg-white z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-green-50 flex items-center justify-center text-green-600">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Nhập danh sách từ Excel</h3>
                  <p className="text-xs text-gray-500">
                    Hỗ trợ định dạng file .xlsx / .xls với các cột theo mẫu
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsImportModalOpen(false)}
                className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-5">
              {/* Instructions and Download Template */}
              <div className="bg-primary-50/60 rounded-2xl p-4 border border-primary-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                  <p className="text-xs font-semibold text-primary-900 mb-1">
                    Cấu trúc các cột trong file Excel:
                  </p>
                  <p className="text-[11px] text-primary-700 leading-relaxed">
                    [1] STT | [2] Mã NV | [3] Họ tên (*) | [4] Email (*) | [5] SĐT | [6] Chức vụ | [7] Mã cửa hàng | [8] Mật khẩu
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSampleTemplate}
                  className="px-3 py-1.5 bg-white border border-primary-200 text-primary-700 rounded-xl text-xs font-semibold hover:bg-primary-50 transition-colors shrink-0 shadow-xs flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Tải file mẫu
                </button>
              </div>

              {/* File upload input */}
              <form onSubmit={handleImportSubmit} className="space-y-4">
                <div className="border-2 border-dashed border-gray-200 hover:border-primary-400 rounded-2xl p-6 text-center transition-colors">
                  <input
                    type="file"
                    id="excelFileInput"
                    accept=".xlsx, .xls, .csv"
                    onChange={(e) => setImportFile(e.target.files[0] || null)}
                    className="hidden"
                  />
                  <label
                    htmlFor="excelFileInput"
                    className="cursor-pointer flex flex-col items-center gap-2"
                  >
                    <Upload className="w-8 h-8 text-primary-500 mb-1" />
                    <p className="text-sm font-semibold text-gray-700">
                      {importFile ? importFile.name : 'Nhấp để chọn file Excel (.xlsx) từ máy'}
                    </p>
                    <p className="text-xs text-gray-400">
                      Dung lượng tối đa 10MB. Kiểm tra dữ liệu trùng trước khi gửi.
                    </p>
                  </label>
                </div>

                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    disabled={importLoading}
                    onClick={() => setIsImportModalOpen(false)}
                    className="px-4 py-2 border border-gray-200 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={!importFile || importLoading}
                    className="px-6 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 flex items-center gap-2"
                  >
                    {importLoading && (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    )}
                    Bắt đầu nhập dữ liệu
                  </button>
                </div>
              </form>

              {/* Import Results Box */}
              {importResult && (
                <div className="space-y-3 pt-3 border-t border-gray-100">
                  <h4 className="text-sm font-bold text-gray-900">Kết quả xử lý:</h4>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
                      <p className="text-xs text-gray-500 mb-1">Tổng số dòng</p>
                      <p className="text-xl font-bold text-gray-800">{importResult.totalRows}</p>
                    </div>
                    <div className="bg-green-50 p-3 rounded-xl border border-green-100">
                      <p className="text-xs text-green-700 mb-1">Thành công</p>
                      <p className="text-xl font-bold text-green-700">{importResult.successCount}</p>
                    </div>
                    <div className="bg-red-50 p-3 rounded-xl border border-red-100">
                      <p className="text-xs text-red-700 mb-1">Thất bại</p>
                      <p className="text-xl font-bold text-red-700">{importResult.failureCount}</p>
                    </div>
                  </div>

                  {/* List of errors if any */}
                  {importResult.errors && importResult.errors.length > 0 && (
                    <div className="mt-3">
                      <p className="text-xs font-bold text-red-600 mb-2">
                        Chi tiết các dòng bị lỗi:
                      </p>
                      <div className="max-h-48 overflow-y-auto border border-red-100 rounded-xl bg-red-50/30 divide-y divide-red-100 text-xs">
                        {importResult.errors.map((err, i) => (
                          <div key={i} className="p-2.5 flex items-start gap-2">
                            <span className="font-semibold text-red-800 shrink-0">
                              Dòng {err.rowNumber}:
                            </span>
                            <span className="text-gray-700">
                              <span className="font-medium text-gray-900">[{err.field}]</span>{' '}
                              {err.reason}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StaffManagement;
