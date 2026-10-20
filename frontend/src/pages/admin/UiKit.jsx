import { useState } from 'react';
import {
  Heart, Plus, Trash2, Edit3, Download, Search, Check, Eye, Send,
  AlertCircle, DollarSign, Package, Users, ShoppingCart
} from 'lucide-react';
import {
  Button, IconButton, Input, Textarea, Select, Checkbox, Switch,
  Badge, StatusBadge, Card, CardHeader, CardTitle, CardDescription,
  CardContent, CardFooter, PageHeader, Tabs, Table, TableHeader,
  TableBody, TableRow, TableHead, TableCell, TableEmpty, Pagination,
  Modal, Drawer, Tooltip, Dropdown, DropdownItem, DropdownDivider,
  DropdownLabel, Skeleton, SkeletonCard, EmptyState, Avatar, StatCard, NumberInput
} from '../../components/ui';

export default function UiKit() {
  // State for interactive demos
  const [activeTab, setActiveTab] = useState('all');
  const [activePillTab, setActivePillTab] = useState('tab1');
  const [modalOpen, setModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [switchOn, setSwitchOn] = useState(true);
  const [check1, setCheck1] = useState(true);
  const [check2, setCheck2] = useState(false);
  const [inputValue, setInputValue] = useState('Nội dung thử nghiệm');
  const [numberVal, setNumberVal] = useState(250000);
  const [page, setPage] = useState(0);

  const demoTabs = [
    { id: 'all', label: 'Tất cả sản phẩm', count: 48 },
    { id: 'tshirt', label: 'Áo thun đôi', count: 24 },
    { id: 'hoodie', label: 'Áo hoodie đôi', count: 16 },
    { id: 'custom', label: 'Áo custom', count: 8 },
  ];

  const pillTabs = [
    { id: 'tab1', label: 'Hôm nay' },
    { id: 'tab2', label: '7 ngày qua' },
    { id: 'tab3', label: 'Tháng này' },
  ];

  return (
    <div className="space-y-10 pb-16 max-w-7xl mx-auto">
      <PageHeader
        title="UI Kit & Design System"
        description="Trưng bày toàn bộ component, token màu sắc, typography và hiệu ứng chuyển động dùng chung trên toàn hệ thống LoveTee."
        breadcrumbs={
          <>
            <span>Quản trị</span>
            <span>/</span>
            <span className="text-warm-800">UI Kit</span>
          </>
        }
        actions={
          <>
            <Button variant="outline" icon={Download} size="sm">Xuất tài liệu</Button>
            <Button variant="primary" icon={Plus} size="sm" onClick={() => setModalOpen(true)}>Mở Modal mẫu</Button>
          </>
        }
      />

      {/* 1. TYPOGRAPHY & BRANDING */}
      <Card padding="md" className="space-y-6">
        <CardTitle as="h2">1. Typography & Kiểu chữ</CardTitle>
        <CardDescription>
          Toàn bộ giao diện sử dụng Be Vietnam Pro làm font chính. Tiêu đề lớn của Shop và Love Day dùng Playfair Display.
        </CardDescription>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          <div className="space-y-4 p-5 rounded-2xl bg-warm-50/70 border border-warm-200/60">
            <span className="text-xs font-bold uppercase tracking-wider text-primary-600 block">Tiêu đề Shop (Playfair Display)</span>
            <p className="font-serif text-3xl sm:text-4xl font-bold text-warm-900 leading-tight">
              Gắn Kết Yêu Thương Từng Khoảnh Khắc
            </p>
            <p className="font-serif text-xl sm:text-2xl font-semibold text-primary-700">
              Bộ Sưu Tập Mùa Tình Yêu
            </p>
          </div>

          <div className="space-y-3 p-5 rounded-2xl bg-white border border-warm-200/80">
            <span className="text-xs font-bold uppercase tracking-wider text-warm-500 block">Thang chữ chuẩn (Be Vietnam Pro)</span>
            <p className="text-2xl font-bold text-warm-900 tracking-tight">Display / H1: 24-32px Đậm</p>
            <p className="text-lg font-semibold text-warm-800">Heading 2: 18-20px Bán đậm</p>
            <p className="text-base font-medium text-warm-700">Body text: 16px Rõ ràng, dễ đọc</p>
            <p className="text-sm text-warm-600">Small body: 14px Phổ biến trong bảng & form</p>
            <p className="text-xs text-warm-400">Caption & Chú thích: 12px</p>
            <p className="text-sm font-semibold text-primary-600 tabular-nums">Số tiền Tabular: 1.250.000 ₫ (thẳng hàng)</p>
          </div>
        </div>
      </Card>

      {/* 2. COLOR PALETTES */}
      <Card padding="md" className="space-y-6">
        <CardTitle as="h2">2. Bảng màu & Token ngữ nghĩa</CardTitle>
        <CardDescription>
          Màu thương hiệu Rose là điểm nhấn cảm xúc. Neutral ấm cho khách hàng, Neutral lạnh cho Admin.
        </CardDescription>

        {/* Primary Rose */}
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-warm-500 block mb-2">Thương hiệu Rose (Primary)</span>
          <div className="grid grid-cols-2 sm:grid-cols-5 md:grid-cols-10 gap-2 text-center text-xs">
            <div className="p-3 rounded-xl bg-primary-50 text-primary-900 border border-primary-100 font-medium">50</div>
            <div className="p-3 rounded-xl bg-primary-100 text-primary-900 font-medium">100</div>
            <div className="p-3 rounded-xl bg-primary-200 text-primary-900 font-medium">200</div>
            <div className="p-3 rounded-xl bg-primary-300 text-primary-900 font-medium">300</div>
            <div className="p-3 rounded-xl bg-primary-400 text-white font-medium">400</div>
            <div className="p-3 rounded-xl bg-primary-500 text-white font-semibold">500</div>
            <div className="p-3 rounded-xl bg-primary-600 text-white font-bold ring-2 ring-primary-600/30">600 (Chính)</div>
            <div className="p-3 rounded-xl bg-primary-700 text-white font-medium">700</div>
            <div className="p-3 rounded-xl bg-primary-800 text-white font-medium">800</div>
            <div className="p-3 rounded-xl bg-primary-900 text-white font-medium">900</div>
          </div>
        </div>

        {/* Semantics */}
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-warm-500 block mb-2">Màu ngữ nghĩa (Trạng thái)</span>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-success-50 text-success-800 border border-success-200 text-sm font-medium flex items-center justify-between">
              <span>Thành công (Success)</span>
              <span className="w-3 h-3 rounded-full bg-success-500" />
            </div>
            <div className="p-3.5 rounded-xl bg-warning-50 text-warning-800 border border-warning-200 text-sm font-medium flex items-center justify-between">
              <span>Cảnh báo (Warning)</span>
              <span className="w-3 h-3 rounded-full bg-warning-500" />
            </div>
            <div className="p-3.5 rounded-xl bg-danger-50 text-danger-700 border border-danger-200 text-sm font-medium flex items-center justify-between">
              <span>Nguy hiểm (Danger)</span>
              <span className="w-3 h-3 rounded-full bg-danger-500" />
            </div>
            <div className="p-3.5 rounded-xl bg-info-50 text-info-700 border border-info-200 text-sm font-medium flex items-center justify-between">
              <span>Thông tin (Info)</span>
              <span className="w-3 h-3 rounded-full bg-info-500" />
            </div>
          </div>
        </div>
      </Card>

      {/* 3. BUTTONS & ACTIONS */}
      <Card padding="md" className="space-y-6">
        <CardTitle as="h2">3. Nút bấm (Button & IconButton)</CardTitle>
        <CardDescription>
          Đầy đủ trạng thái: mặc định, hover, active (nhấn nảy nhẹ 0.98), focus-visible, disabled, loading giữ nguyên kích thước.
        </CardDescription>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary">Nút chính (Primary)</Button>
            <Button variant="secondary">Nút phụ (Secondary)</Button>
            <Button variant="outline">Nút viền (Outline)</Button>
            <Button variant="ghost">Nút chữ (Ghost)</Button>
            <Button variant="danger">Nút xóa (Danger)</Button>
            <Button variant="danger-outline">Xóa viền</Button>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button variant="primary" size="sm">Cỡ nhỏ (SM)</Button>
            <Button variant="primary" size="md">Cỡ vừa (MD)</Button>
            <Button variant="primary" size="lg">Cỡ lớn (LG)</Button>
            <Button variant="primary" icon={Plus}>Có icon trái</Button>
            <Button variant="outline" iconRight={Send}>Có icon phải</Button>
            <Button variant="primary" loading>Đang tải...</Button>
            <Button variant="primary" disabled>Bị vô hiệu</Button>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <span className="text-xs text-warm-500 mr-2 font-medium">IconButton:</span>
            <IconButton icon={Heart} variant="primary" ariaLabel="Yêu thích" />
            <IconButton icon={Edit3} variant="secondary" ariaLabel="Sửa" />
            <IconButton icon={Eye} variant="outline" ariaLabel="Xem chi tiết" />
            <IconButton icon={Search} variant="ghost" ariaLabel="Tìm kiếm" />
            <IconButton icon={Trash2} variant="danger" ariaLabel="Xóa" />
            <IconButton icon={Trash2} variant="danger" loading ariaLabel="Đang xóa" />
            <IconButton icon={Heart} variant="primary" disabled ariaLabel="Vô hiệu" />
          </div>
        </div>
      </Card>

      {/* 4. FORM CONTROLS */}
      <Card padding="md" className="space-y-6">
        <CardTitle as="h2">4. Trường nhập liệu (Form Controls)</CardTitle>
        <CardDescription>
          Ô nhập bo góc 8px chuẩn, nhãn phía trên rõ ràng, focus ring tinh tế, thông báo lỗi có hiệu ứng mờ dần.
        </CardDescription>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Input
            label="Họ và tên"
            placeholder="Nhập họ và tên..."
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            clearable
            onClear={() => setInputValue('')}
            helperText="Tên xuất hiện trên hóa đơn và bưu phẩm."
            required
          />

          <Input
            label="Địa chỉ email"
            placeholder="email@example.com"
            defaultValue="sai_dinh_dang"
            error="Vui lòng nhập định dạng email hợp lệ."
            required
          />

          <Select
            label="Khu vực / Tỉnh thành"
            placeholder="Chọn tỉnh thành..."
            options={[
              { value: 'hn', label: 'Hà Nội' },
              { value: 'hcm', label: 'TP. Hồ Chí Minh' },
              { value: 'dn', label: 'Đà Nẵng' },
            ]}
            defaultValue="hn"
            helperText="Dùng để tính phí vận chuyển tự động."
          />

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-warm-700 mb-1.5 select-none">
              Số tiền bán (NumberInput)
            </label>
            <NumberInput
              value={numberVal}
              onChange={setNumberVal}
              min={0}
              step={10000}
              stepper
              allowDecimal={false}
              grouping
              suffix=" ₫"
            />
            <p className="text-xs text-warm-400 mt-1">Định dạng số ngàn tự động có nút tăng/giảm.</p>
          </div>

          <div className="md:col-span-2">
            <Textarea
              label="Ghi chú đơn hàng"
              placeholder="Ghi chú thêm về thời gian giao hàng, địa chỉ cụ thể..."
              rows={3}
              maxLength={200}
              showCount
              helperText="Tối đa 200 ký tự."
            />
          </div>
        </div>

        <div className="pt-3 border-t border-warm-100 flex flex-wrap items-center gap-8">
          <Checkbox
            label="Đồng ý điều khoản dịch vụ"
            description="Tôi đã đọc và chấp thuận chính sách đổi trả hàng."
            checked={check1}
            onChange={(e) => setCheck1(e.target.checked)}
          />

          <Checkbox
            label="Trạng thái nửa chọn"
            indeterminate
          />

          <Switch
            label="Nhận thông báo đơn hàng"
            description="Gửi email cập nhật khi có trạng thái mới."
            checked={switchOn}
            onChange={setSwitchOn}
          />
        </div>
      </Card>

      {/* 5. BADGES & STATUS BADGES */}
      <Card padding="md" className="space-y-6">
        <CardTitle as="h2">5. Huy hiệu & Trạng thái (Badges)</CardTitle>
        <CardDescription>
          Màu sắc đạt WCAG AA (nền nhạt + chữ đậm), có chấm tròn chỉ thị, map sẵn các trạng thái hóa đơn, kho, voucher.
        </CardDescription>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge variant="primary" dot>Primary</Badge>
            <Badge variant="secondary">Secondary</Badge>
            <Badge variant="neutral" dot>Neutral</Badge>
            <Badge variant="success" dot>Hoàn thành</Badge>
            <Badge variant="warning" dot>Chờ duyệt</Badge>
            <Badge variant="danger" dot>Đã hủy</Badge>
            <Badge variant="info" dot>Đang giao</Badge>
            <Badge variant="solid-primary">99+</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <span className="text-xs text-warm-500 mr-2 font-medium">StatusBadge tự động:</span>
            <StatusBadge type="invoice" status="pending" />
            <StatusBadge type="invoice" status="shipping" />
            <StatusBadge type="invoice" status="completed" />
            <StatusBadge type="invoice" status="cancelled" />
            <StatusBadge type="stock" status="low_stock" />
            <StatusBadge type="voucher" status="active" />
            <StatusBadge type="shift" status="open" />
            <StatusBadge type="couple" status="active" />
          </div>
        </div>
      </Card>

      {/* 6. STAT CARDS */}
      <div>
        <h2 className="text-lg font-bold text-warm-900 mb-3 tracking-tight">6. Thẻ số liệu (Stat Cards)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            icon={DollarSign}
            iconColor="bg-emerald-50 text-emerald-600"
            label="Doanh thu hôm nay"
            value="18.450.000 ₫"
            change="+14.2%"
            trend="up"
            subtitle="so với hôm qua"
          />
          <StatCard
            icon={ShoppingCart}
            iconColor="bg-primary-50 text-primary-600"
            label="Đơn hàng mới"
            value="38 đơn"
            change="+8 đơn"
            trend="up"
            subtitle="đang chờ xử lý"
          />
          <StatCard
            icon={Package}
            iconColor="bg-amber-50 text-amber-600"
            label="Sản phẩm tồn thấp"
            value="5 mẫu"
            change="Cần nhập"
            trend="down"
            subtitle="dưới 10 chiếc"
          />
          <StatCard
            icon={Users}
            iconColor="bg-sky-50 text-sky-600"
            label="Cặp đôi đang yêu"
            value="142 cặp"
            change="+3 cặp"
            trend="up"
            subtitle="trong tuần này"
          />
        </div>
      </div>

      {/* 7. TABS & NAVIGATION */}
      <Card padding="md" className="space-y-6">
        <CardTitle as="h2">7. Tab trượt chuyển động (Tabs with layoutId)</CardTitle>
        <CardDescription>
          Thanh gạch chân hoặc nền pill trượt mượt mà theo tab đang chọn mà không giật nhảy.
        </CardDescription>

        <div className="space-y-6">
          <div>
            <span className="text-xs text-warm-500 font-medium block mb-2">Dạng gạch chân (Underline):</span>
            <Tabs tabs={demoTabs} activeId={activeTab} onChange={setActiveTab} variant="underline" />
          </div>

          <div>
            <span className="text-xs text-warm-500 font-medium block mb-2">Dạng viên thuốc (Pills):</span>
            <Tabs tabs={pillTabs} activeId={activePillTab} onChange={setActivePillTab} variant="pills" />
          </div>
        </div>
      </Card>

      {/* 8. TABLE & DATA DISPLAY */}
      <Card padding="none" className="space-y-0">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle>8. Bảng dữ liệu chuẩn (Table)</CardTitle>
              <CardDescription>Header dính, hàng hover mềm, cột số và tiền căn phải tự động.</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Dropdown
                trigger={<Button variant="outline" size="sm">Thao tác hàng loạt</Button>}
              >
                <DropdownLabel>Lựa chọn</DropdownLabel>
                <DropdownItem icon={Check}>Đánh dấu đã giao</DropdownItem>
                <DropdownItem icon={Download}>Xuất danh sách</DropdownItem>
                <DropdownDivider />
                <DropdownItem icon={Trash2} danger>Hủy các đơn chọn</DropdownItem>
              </Dropdown>
            </div>
          </div>
        </CardHeader>

        <Table>
          <TableHeader sticky>
            <TableRow hover={false}>
              <TableHead>Mã đơn</TableHead>
              <TableHead>Khách hàng</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead numeric>Số lượng</TableHead>
              <TableHead numeric>Tổng tiền</TableHead>
              <TableHead className="text-center">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="font-semibold text-primary-700">HD-2026-001</TableCell>
              <TableCell>
                <div className="flex items-center gap-2.5">
                  <Avatar name="Nguyễn Trọng Anh" size="sm" />
                  <div>
                    <span className="font-medium block text-warm-900 leading-tight">Nguyễn Trọng Anh</span>
                    <span className="text-xs text-warm-400">0901234567</span>
                  </div>
                </div>
              </TableCell>
              <TableCell><StatusBadge type="invoice" status="completed" /></TableCell>
              <TableCell numeric>2</TableCell>
              <TableCell numeric className="font-semibold text-warm-900">500.000 ₫</TableCell>
              <TableCell className="text-center">
                <Tooltip content="Xem chi tiết đơn">
                  <IconButton icon={Eye} size="sm" variant="ghost" ariaLabel="Xem" />
                </Tooltip>
              </TableCell>
            </TableRow>

            <TableRow>
              <TableCell className="font-semibold text-primary-700">HD-2026-002</TableCell>
              <TableCell>
                <div className="flex items-center gap-2.5">
                  <Avatar name="Phạm Thu Hiền" size="sm" />
                  <div>
                    <span className="font-medium block text-warm-900 leading-tight">Phạm Thu Hiền</span>
                    <span className="text-xs text-warm-400">0901234568</span>
                  </div>
                </div>
              </TableCell>
              <TableCell><StatusBadge type="invoice" status="shipping" /></TableCell>
              <TableCell numeric>1</TableCell>
              <TableCell numeric className="font-semibold text-warm-900">450.000 ₫</TableCell>
              <TableCell className="text-center">
                <Tooltip content="Xem chi tiết đơn">
                  <IconButton icon={Eye} size="sm" variant="ghost" ariaLabel="Xem" />
                </Tooltip>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>

        <Pagination
          page={page}
          size={10}
          totalItems={38}
          totalPages={4}
          onPageChange={setPage}
        />
      </Card>

      {/* 9. OVERLAYS: MODAL & DRAWER */}
      <Card padding="md" className="space-y-4">
        <CardTitle as="h2">9. Cửa sổ nổi (Modal & Drawer)</CardTitle>
        <CardDescription>
          Backdrop mờ, hoạt ảnh vào/ra mượt, bẫy tiêu điểm bàn phím, đóng bằng phím Esc hoặc bấm ra ngoài.
        </CardDescription>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button variant="primary" onClick={() => setModalOpen(true)}>
            Mở Modal mẫu
          </Button>
          <Button variant="outline" onClick={() => setDrawerOpen(true)}>
            Mở Drawer trượt từ phải
          </Button>
        </div>

        {/* Modal Demo */}
        <Modal
          open={modalOpen}
          title="Xác nhận thêm sản phẩm mới"
          description="Sản phẩm sẽ được hiển thị công khai trên gian hàng ngay sau khi lưu."
          onClose={() => setModalOpen(false)}
          footer={
            <>
              <Button variant="outline" onClick={() => setModalOpen(false)}>Hủy bỏ</Button>
              <Button variant="primary" onClick={() => setModalOpen(false)}>Lưu & Kích hoạt</Button>
            </>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-warm-700">
              Đây là nội dung thử nghiệm bên trong Modal. Bấm phím <kbd className="px-1.5 py-0.5 bg-warm-100 rounded text-xs font-mono">Tab</kbd> để di chuyển giữa các nút hoặc nhấn <kbd className="px-1.5 py-0.5 bg-warm-100 rounded text-xs font-mono">Esc</kbd> để đóng.
            </p>
            <Input label="Tên sản phẩm mẫu" defaultValue="Áo Thun Sweet Love 2026" />
          </div>
        </Modal>

        {/* Drawer Demo */}
        <Drawer
          open={drawerOpen}
          title="Chi tiết đơn hàng #HD-2026-001"
          description="Khởi tạo lúc 14:30 ngày hôm nay"
          onClose={() => setDrawerOpen(false)}
          footer={
            <>
              <Button variant="outline" size="sm" onClick={() => setDrawerOpen(false)}>Đóng</Button>
              <Button variant="primary" size="sm" onClick={() => setDrawerOpen(false)}>In hóa đơn</Button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-warm-50 border border-warm-200/60 space-y-2">
              <span className="text-xs font-bold text-warm-500 uppercase tracking-wider">Thông tin người nhận</span>
              <p className="text-sm font-semibold text-warm-900">Nguyễn Trọng Anh - 0901234567</p>
              <p className="text-xs text-warm-600">Số 123 Đường Cầu Giấy, Phường Dịch Vọng, Quận Cầu Giấy, Hà Nội</p>
            </div>
            <p className="text-xs text-warm-500">Drawer trượt từ bên phải mượt mà, phù hợp xem chi tiết đơn, sản phẩm và khách hàng.</p>
          </div>
        </Drawer>
      </Card>

      {/* 10. SKELETON & EMPTY STATE */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card padding="md" className="space-y-4">
          <CardTitle as="h2">10. Trạng thái tải (Skeleton Shimmer)</CardTitle>
          <CardDescription>Hiệu ứng ánh sáng quét (shimmer) mềm mại khi dữ liệu đang tải.</CardDescription>
          <SkeletonCard />
        </Card>

        <Card padding="md" className="space-y-4">
          <CardTitle as="h2">11. Trạng thái trống (Empty State)</CardTitle>
          <CardDescription>Hiển thị câu thông báo thân thiện và nút hành động khi danh sách rỗng.</CardDescription>
          <EmptyState
            title="Chưa có voucher nào trong ví"
            description="Hãy tham gia Love Day hoặc tích điểm để nhận thêm nhiều ưu đãi ngọt ngào."
            action={<Button variant="primary" size="sm">Khám phá Love Day</Button>}
          />
        </Card>
      </div>
    </div>
  );
}
