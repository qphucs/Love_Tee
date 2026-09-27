export const products = [
  {
    id: 1,
    name: 'Áo Hoodie Couple "Endless Love"',
    category: 'Couple',
    price: 499000,
    originalPrice: 650000,
    rating: 4.9,
    reviews: 124,
    colors: ['#fbcfe8', '#000000', '#ffffff'],
    sizes: ['S', 'M', 'L', 'XL'],
    image: 'https://images.unsplash.com/photo-1517423568366-8b83523034fd?q=80&w=1000&auto=format&fit=crop',
    badge: 'Best Seller',
    inStock: true
  },
  {
    id: 2,
    name: 'Áo Phông Đôi "Better Together"',
    category: 'Basic',
    price: 299000,
    originalPrice: 350000,
    rating: 4.8,
    reviews: 89,
    colors: ['#ffffff', '#fbcfe8'],
    sizes: ['M', 'L', 'XL'],
    image: 'https://images.unsplash.com/photo-1517423568366-8b83523034fd?q=80&w=1000&auto=format&fit=crop',
    badge: 'Mới',
    inStock: true
  },
  {
    id: 3,
    name: 'Áo Sơ Mi Đôi "Sweet Date"',
    category: 'Đồ Thường',
    price: 550000,
    originalPrice: 700000,
    rating: 4.7,
    reviews: 56,
    colors: ['#fbcfe8', '#ffffff'],
    sizes: ['S', 'M', 'L'],
    image: 'https://images.unsplash.com/photo-1517423568366-8b83523034fd?q=80&w=1000&auto=format&fit=crop',
    badge: null,
    inStock: true
  },
  {
    id: 4,
    name: 'Áo Nỉ Đôi "Winter Warmth"',
    category: 'Couple',
    price: 599000,
    originalPrice: 800000,
    rating: 4.9,
    reviews: 210,
    colors: ['#e11d48', '#000000'],
    sizes: ['M', 'L', 'XL', 'XXL'],
    image: 'https://images.unsplash.com/photo-1517423568366-8b83523034fd?q=80&w=1000&auto=format&fit=crop',
    badge: 'Hot',
    inStock: true
  },
  {
    id: 5,
    name: 'Set Đồ Đôi Dạo Phố "City Walk"',
    category: 'Đồ Thường',
    price: 799000,
    originalPrice: 950000,
    rating: 4.6,
    reviews: 45,
    colors: ['#ffffff', '#000000', '#fce7f3'],
    sizes: ['S', 'M', 'L', 'XL'],
    image: 'https://images.unsplash.com/photo-1517423568366-8b83523034fd?q=80&w=1000&auto=format&fit=crop',
    badge: 'Sale 15%',
    inStock: true
  },
  {
    id: 6,
    name: 'Áo Phông Custom Tên Riêng',
    category: 'Custom',
    price: 349000,
    originalPrice: 400000,
    rating: 5.0,
    reviews: 312,
    colors: ['#ffffff', '#000000'],
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    image: 'https://images.unsplash.com/photo-1517423568366-8b83523034fd?q=80&w=1000&auto=format&fit=crop',
    badge: 'Custom',
    inStock: true
  }
];

export const cartItems = [
  {
    id: 1,
    productId: 1,
    name: 'Áo Hoodie Couple "Endless Love"',
    price: 499000,
    color: '#fbcfe8',
    sizeMale: 'L',
    sizeFemale: 'M',
    quantity: 1,
    image: 'https://images.unsplash.com/photo-1517423568366-8b83523034fd?q=80&w=1000&auto=format&fit=crop'
  }
];

export const orders = [
  { id: 'ORD-001', customer: 'Nguyễn Văn A', total: 499000, status: 'Đang giao', date: '2023-10-24' },
  { id: 'ORD-002', customer: 'Trần Thị B', total: 799000, status: 'Hoàn thành', date: '2023-10-23' },
  { id: 'ORD-003', customer: 'Lê Văn C', total: 299000, status: 'Chờ xử lý', date: '2023-10-24' },
  { id: 'ORD-004', customer: 'Phạm Thị D', total: 1250000, status: 'Đang giao', date: '2023-10-22' },
  { id: 'ORD-005', customer: 'Hoàng Văn E', total: 599000, status: 'Đã hủy', date: '2023-10-20' },
];

export const adminStats = {
  revenue: '125.4M',
  orders: 342,
  customRequests: 18,
  newCouples: 56
};

export const detailedOrders = [
  { id: 'ORD-001', customer: 'Nguyễn Văn A', phone: '0912345678', products: 'Áo Hoodie Couple (Hồng, M/L)', date: '2023-10-24 14:30', total: 499000, payment: 'COD', status: 'Đang xử lý' },
  { id: 'ORD-002', customer: 'Trần Thị B', phone: '0987654321', products: 'Set Đồ Đôi Dạo Phố', date: '2023-10-23 09:15', total: 799000, payment: 'Chuyển khoản', status: 'Hoàn thành' },
  { id: 'ORD-003', customer: 'Lê Văn C', phone: '0901234567', products: 'Áo Phông Đôi', date: '2023-10-24 16:45', total: 299000, payment: 'Ví điện tử', status: 'Chờ xác nhận' },
  { id: 'ORD-004', customer: 'Phạm Thị D', phone: '0934567890', products: 'Áo Nỉ Đôi "Winter Warmth" x2', date: '2023-10-22 11:20', total: 1198000, payment: 'Chuyển khoản', status: 'Đang giao' },
  { id: 'ORD-005', customer: 'Hoàng Văn E', phone: '0967890123', products: 'Áo Sơ Mi Đôi', date: '2023-10-20 08:00', total: 550000, payment: 'COD', status: 'Đã hủy' },
];

export const customRequests = [
  { id: 'REQ-001', customer: 'Hải & Trà', type: 'Áo Phông', color: 'Trắng', content: 'In hình chibi + Tên Hải & Trà 14/02/2023', date: '2023-10-24', status: 'Yêu cầu mới', image: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=150' },
  { id: 'REQ-002', customer: 'Minh & Lan', type: 'Áo Hoodie', color: 'Đen', content: 'In logo riêng thiết kế đính kèm', date: '2023-10-23', status: 'Đang thiết kế', image: 'https://images.unsplash.com/photo-1517423568366-8b83523034fd?w=150' },
  { id: 'REQ-003', customer: 'Tùng & Mai', type: 'Áo Nỉ', color: 'Hồng', content: 'In chữ "Together Forever" phông nghệ thuật', date: '2023-10-22', status: 'Chờ duyệt', image: 'https://images.unsplash.com/photo-1516091490216-92f7d3d28913?w=150' },
  { id: 'REQ-004', customer: 'Khoa & Nhi', type: 'Áo Phông', color: 'Trắng', content: 'Chỉ in icon trái tim nhỏ ngực trái', date: '2023-10-20', status: 'Đã hoàn thành', image: 'https://images.unsplash.com/photo-1520113412537-88229bd490a2?w=150' },
];

export const customersList = [
  { id: 'CUS-001', name: 'Nguyễn Văn A', email: 'vana@gmail.com', phone: '0912345678', orders: 3, spent: 1549000, loveDate: '14/02/2022', rank: 'Couple', status: 'Active' },
  { id: 'CUS-002', name: 'Trần Thị B', email: 'tranb@gmail.com', phone: '0987654321', orders: 8, spent: 4500000, loveDate: '01/01/2020', rank: 'Loyal', status: 'Active' },
  { id: 'CUS-003', name: 'Lê Văn C', email: 'levanc@gmail.com', phone: '0901234567', orders: 1, spent: 299000, loveDate: 'Chưa cập nhật', rank: 'New', status: 'Active' },
  { id: 'CUS-004', name: 'Phạm Thị D', email: 'phamd@gmail.com', phone: '0934567890', orders: 15, spent: 12500000, loveDate: '20/10/2018', rank: 'VIP', status: 'Active' },
];

export const vouchers = [
  { id: 'VOU-001', code: 'LOVEDAY2023', type: 'Giảm tiền', value: '50.000đ', condition: 'Đơn từ 499k', expire: '31/12/2023', used: 145, status: 'Đang chạy' },
  { id: 'VOU-002', code: 'COUPLE10', type: 'Giảm %', value: '10%', condition: 'Không giới hạn', expire: '30/11/2023', used: 89, status: 'Đang chạy' },
  { id: 'VOU-003', code: 'FREESHIP', type: 'Freeship', value: 'Tối đa 30k', condition: 'Đơn từ 299k', expire: '31/10/2023', used: 312, status: 'Đang chạy' },
  { id: 'VOU-004', code: 'MILESTONE100', type: 'Quà tặng', value: 'Móc khóa đôi', condition: 'Đạt mốc 100 ngày', expire: 'Không hạn', used: 56, status: 'Đang chạy' },
  { id: 'VOU-005', code: 'SUMMER23', type: 'Giảm %', value: '15%', condition: 'Đơn từ 999k', expire: '31/08/2023', used: 420, status: 'Hết hạn' },
];

export const milestones = [
  { couple: 'Hải & Trà', days: 98, nextMilestone: '100 Ngày', reachDate: '26/10/2023', reward: 'Voucher 10%', status: 'Chưa gửi' },
  { couple: 'Minh & Lan', days: 362, nextMilestone: '365 Ngày (1 Năm)', reachDate: '27/10/2023', reward: 'Voucher 25% + Hộp quà', status: 'Chưa gửi' },
  { couple: 'Tùng & Mai', days: 1000, nextMilestone: '1000 Ngày', reachDate: '24/10/2023', reward: 'Áo Custom Miễn Phí', status: 'Đã tự động gửi' },
];
