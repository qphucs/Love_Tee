#!/usr/bin/env python3
"""
Sinh database/seed_realistic.sql: XOÁ SẠCH dữ liệu cũ rồi nạp dữ liệu "như web đã chạy thật" từ ngày dựng dự án
(28/09/2026) đến hiện tại (12/12/2026). Chỉ dùng cho DB dev.

Cách làm: mô phỏng theo thời gian (hàng đợi sự kiện): đơn online (COD / chuyển khoản / ví) đi qua các trạng thái,
bán tại quầy theo ca, nhập kho khi tồn thấp, nạp / rút ví... Mỗi sự kiện ghi sổ kho (stock_movements) và sổ ví
(wallet_transactions) theo đúng thứ tự thời gian nên tồn kho = tổng sổ kho, số dư ví = tổng sổ ví.

Chạy:  python database/tools/gen_seed_realistic.py   ->  database/seed_realistic.sql
Nạp:   sqlcmd -S localhost -U sa -P ... -C -d CouplesClothingDB_Reviewed -f 65001 -i database/seed_realistic.sql
"""
import collections
import datetime as dt
import heapq
import itertools
import math
import os
import random
import subprocess
import sys

R = random.Random(20261212)
D = dt.datetime
PROJECT_START = D(2026, 9, 28, 9, 0)
OPENING = D(2026, 10, 1, 8, 0)
NOW = D(2026, 12, 12, 13, 40)
DEMO_HASH = '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK'  # 123456
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'seed_realistic.sql')
# hệ số nhân dữ liệu giao dịch (đơn online, bán tại quầy, nạp ví, khách, yêu cầu tuỳ chỉnh): bản này gấp 3 bản trước
VOLUME = 3


def sh(minutes=0, hours=0, days=0, seconds=0):
    return dt.timedelta(minutes=minutes, hours=hours, days=days, seconds=seconds)


def at(day, hh, mm=0, ss=0):
    return D(day.year, day.month, day.day, hh, mm, ss)


def rnd(lo, hi):
    return R.randint(lo, hi)


# ---------------------------------------------------------------------------------------------- SQL output
TABLES = collections.OrderedDict()
COUNTER = collections.Counter()
NO_IDENTITY = {'promotion_products', 'store_settings'}


def nid(table):
    COUNTER[table] += 1
    return COUNTER[table]


def add(table, **vals):
    TABLES.setdefault(table, []).append(vals)
    return vals


def q(v):
    if v is None:
        return 'NULL'
    if isinstance(v, bool):
        return '1' if v else '0'
    if isinstance(v, int):
        return str(v)
    if isinstance(v, float):
        return '%.2f' % v
    if isinstance(v, D):
        return "'%s'" % v.strftime('%Y-%m-%d %H:%M:%S')
    if isinstance(v, dt.date):
        return "'%s'" % v.isoformat()
    if v == '__DEFAULT__':
        return 'DEFAULT'
    return "N'%s'" % str(v).replace("'", "''")


def money(v):
    return float(v)


# ---------------------------------------------------------------------------------------------- helpers
def slug(text):
    table = {'à': 'a', 'á': 'a', 'ả': 'a', 'ã': 'a', 'ạ': 'a', 'ă': 'a', 'ằ': 'a', 'ắ': 'a', 'ẳ': 'a', 'ẵ': 'a', 'ặ': 'a',
             'â': 'a', 'ầ': 'a', 'ấ': 'a', 'ẩ': 'a', 'ẫ': 'a', 'ậ': 'a', 'è': 'e', 'é': 'e', 'ẻ': 'e', 'ẽ': 'e', 'ẹ': 'e',
             'ê': 'e', 'ề': 'e', 'ế': 'e', 'ể': 'e', 'ễ': 'e', 'ệ': 'e', 'ì': 'i', 'í': 'i', 'ỉ': 'i', 'ĩ': 'i', 'ị': 'i',
             'ò': 'o', 'ó': 'o', 'ỏ': 'o', 'õ': 'o', 'ọ': 'o', 'ô': 'o', 'ồ': 'o', 'ố': 'o', 'ổ': 'o', 'ỗ': 'o', 'ộ': 'o',
             'ơ': 'o', 'ờ': 'o', 'ớ': 'o', 'ở': 'o', 'ỡ': 'o', 'ợ': 'o', 'ù': 'u', 'ú': 'u', 'ủ': 'u', 'ũ': 'u', 'ụ': 'u',
             'ư': 'u', 'ừ': 'u', 'ứ': 'u', 'ử': 'u', 'ữ': 'u', 'ự': 'u', 'ỳ': 'y', 'ý': 'y', 'ỷ': 'y', 'ỹ': 'y', 'ỵ': 'y',
             'đ': 'd'}
    out = ''
    for ch in text.lower():
        out += table.get(ch, ch)
    return ''.join(c if c.isalnum() else '-' for c in out).strip('-').replace('--', '-')


def work_time(t):
    """Đưa thời điểm vào giờ làm việc của shop (08:30–22:00)."""
    if t.hour < 8 or (t.hour == 8 and t.minute < 30):
        return at(t, 8, 30 + rnd(0, 25), rnd(0, 59))
    if t.hour >= 22:
        n = t + sh(days=1)
        return at(n, 8, 30 + rnd(0, 25), rnd(0, 59))
    return t


def fetch_hash(email, default):
    try:
        res = subprocess.run(['sqlcmd', '-S', 'localhost', '-U', 'sa', '-P', '123456', '-C', '-d', 'CouplesClothingDB_Reviewed',
                              '-h', '-1', '-W', '-Q', "SET NOCOUNT ON; SELECT password_hash FROM accounts WHERE email='%s'" % email],
                             capture_output=True, text=True, timeout=30)
        h = res.stdout.strip()
        return h if h.startswith('$2') else default
    except Exception:
        return default


# ---------------------------------------------------------------------------------------------- tài khoản nhân sự
ADMIN, MANAGER, OWNER, POS1, POS2 = 1, 2, 3, 4, 5
OWNER_HASH = fetch_hash('vu2134764@gmail.com', DEMO_HASH)
ADMINS = [ADMIN, MANAGER, OWNER]

STAFF = [
    (1, ADMIN, 'admin@lovetee.com', 'admin', 'NV001', 'Nguyễn Hoàng Long', '0999999990', 'Quản trị viên', DEMO_HASH),
    (2, MANAGER, 'manager@lovetee.com', 'admin', 'MGR001', 'Trần Quản Lý', '0999999991', 'Quản lý cửa hàng', DEMO_HASH),
    (3, OWNER, 'vu2134764@gmail.com', 'admin', 'NV003', 'Vũ Quang Phúc', '0399182294', 'Chủ cửa hàng', OWNER_HASH),
    (4, POS1, 'pos1@lovetee.com', 'staff', 'POS001', 'Lê Thu Ngân', '0999999992', 'Thu ngân', DEMO_HASH),
    (5, POS2, 'pos2@lovetee.com', 'staff', 'POS002', 'Trịnh Văn Bán', '0999999993', 'Nhân viên bán hàng', DEMO_HASH),
]
for sid, acc, email, role, code, name, phone, pos, pw in STAFF:
    add('accounts', account_id=acc, email=email, password_hash=pw, role=role, status='active',
        created_at=PROJECT_START, updated_at=PROJECT_START)
    add('staff_profiles', staff_id=sid, account_id=acc, staff_code=code, full_name=name, phone=phone, position_name=pos,
        is_active=True, created_at=PROJECT_START)
STAFF_ID_OF_ACCOUNT = {POS1: 4, POS2: 5, ADMIN: 1, MANAGER: 2, OWNER: 3}
COUNTER['accounts'] = 5

# ---------------------------------------------------------------------------------------------- cài đặt cửa hàng
add('store_settings', store_settings_id=1, store_name='LoveTee Flagship Store', phone='0399182294', email='lovetee.shop@gmail.com',
    address='123 Cầu Giấy, Hà Nội', receipt_footer='Cảm ơn quý khách. Hẹn gặp lại!', updated_at=D(2026, 10, 1, 8, 0),
    updated_by_account_id=OWNER, bank_code='MB', bank_name='MBBank', bank_account_number='9999000011112',
    bank_account_holder='LOVETEE TAI KHOAN TEST')
for i, (key, name, fee) in enumerate([('print_text', 'In chữ', 30000), ('print_image', 'In hình', 50000),
                                      ('print_text_image', 'In hình + chữ', 60000), ('embroidery_text', 'Thêu chữ', 80000),
                                      ('surcharge_back_center', 'Phụ thu in mặt lưng', 10000)], 1):
    add('custom_fee_rules', rule_id=i, rule_key=key, rule_name=name, fee_amount=money(fee), is_active=True, updated_at=D(2026, 9, 30, 10, 0))
COUNTER['custom_fee_rules'] = 5

# ---------------------------------------------------------------------------------------------- danh mục, màu, size
CATS = [
    (1, 'Áo thun đôi', 'ao-thun-doi', 'uploads/products/2026/10/lovetee-kem-truoc.png'),
    (2, 'Áo thun in LoveTee', 'ao-thun-in-lovetee', 'uploads/products/2026/10/lovetee-heart-xam.png'),
    (3, 'Áo thun trơn', 'ao-thun-tron', 'uploads/products/2026/10/lovetee-burgundy-truoc.png'),
    (4, 'Áo cặp custom', 'ao-cap-custom', 'uploads/products/2026/10/lovetee-lavender-truoc.png'),
    (5, 'Quà tặng (hệ thống)', 'qua-tang-he-thong', None),
]
for cid, name, sl, img in CATS:
    add('categories', category_id=cid, category_name=name, slug=sl, is_active=True,
        image_url=('/' + img) if img else None, created_at=D(2026, 9, 29, 10, 0), updated_at=D(2026, 9, 29, 10, 0))
COUNTER['categories'] = 5

COLORS = [  # id, name, hex
    (1, 'Trắng', '#FFFFFF'), (2, 'Đen', '#111827'), (3, 'Xám', '#D1D5DB'), (4, 'Hồng', '#F9A8D4'),
    (5, 'Đỏ Burgundy', '#790B13'), (6, 'Kem', '#F5E6CC'), (7, 'Tím Lavender', '#C4B5E0'), (8, 'Xanh Baby', '#A7C7E7'),
    (9, 'Xanh Mint', '#A8E6CF'),
]
for cid, name, hx in COLORS:
    add('product_colors', color_id=cid, color_name=name, hex_code=hx, display_order=cid, is_active=True,
        created_at=D(2026, 9, 29, 10, 0), updated_at=D(2026, 9, 29, 10, 0))
COUNTER['product_colors'] = len(COLORS)
COLOR = {n: i for i, n, _ in COLORS}
SIZES = ['S', 'M', 'L', 'XL']
for i, s in enumerate(SIZES + ['XXL', 'Free'], 1):
    add('product_sizes', size_id=i, size_name=s, display_order=i, is_active=(s != 'Free' and s != 'XXL'),
        created_at=D(2026, 9, 29, 10, 0), updated_at=D(2026, 9, 29, 10, 0))
COUNTER['product_sizes'] = 6

IMG = {  # tên file ảnh trong image/LoveTee_mau_moi/mau_moi -> tên sau khi chép vào uploads
    'Đỏ Burgundy': ('LoveTee_do_burgundy_truoc.png', 'LoveTee_do_burgundy_sau.png', 'burgundy'),
    'Kem': ('LoveTee_kem_truoc.png', 'LoveTee_kem_sau.png', 'kem'),
    'Tím Lavender': ('LoveTee_tim_lavender_truoc.png', 'LoveTee_tim_lavender_sau.png', 'lavender'),
    'Xanh Baby': ('LoveTee_xanh_baby_truoc.png', 'LoveTee_xanh_baby_sau.png', 'baby'),
    'Xanh Mint': ('LoveTee_xanh_mint_truoc.png', 'LoveTee_xanh_mint_sau.png', 'mint'),
}


def img_url(color, side):
    return '/uploads/products/2026/10/lovetee-%s-%s.png' % (IMG[color][2], side)


PLAIN5 = ['Kem', 'Đỏ Burgundy', 'Tím Lavender', 'Xanh Baby', 'Xanh Mint']
# id, category, name, price, cost, colors, desc, allow_custom, pair_price, supplier, weight popularity
PRODUCTS = [
    (1, 3, 'Áo thun trơn Basic Oversize', 199000, 78000, PLAIN5,
     'Áo thun trơn form oversize, cotton 100% 250gsm, dày dặn, mềm và thấm hút tốt. Hợp mặc đôi hoặc in tên theo yêu cầu.', 1, None, 'Xưởng may Minh Phát', 25),
    (2, 1, 'Áo thun đôi Basic Couple', 199000, 82000, PLAIN5,
     'Áo thun đôi cotton form oversize, nhiều màu pastel dễ phối. Mua theo cặp để được giá ưu đãi.', 0, 349000, 'Xưởng may Minh Phát', 30),
    (3, 2, 'Áo thun LoveTee Heart – Xám', 289000, 118000, ['Xám'],
     'Áo thun in hình trái tim LoveTee (in lụa cao cấp, không bong tróc) trên nền xám tro.', 0, None, 'Công ty TNHH Dệt may Hà Thành', 12),
    (4, 2, 'Áo thun LoveTee Heart – Hồng', 289000, 118000, ['Hồng'],
     'Áo thun màu hồng in trái tim LoveTee màu đen, mẫu bán chạy dịp Valentine và kỷ niệm.', 0, None, 'Công ty TNHH Dệt may Hà Thành', 12),
    (5, 4, 'Áo thun Custom Tên Riêng', 229000, 98000, ['Kem', 'Đỏ Burgundy', 'Tím Lavender'],
     'Áo thun cho khách tự thiết kế: in chữ, in hình hoặc thêu tên theo cặp. Giá chưa gồm phí custom.', 1, None, 'Xưởng in ThanhArt', 12),
    (6, 3, 'Áo thun Summer Pastel', 249000, 102000, ['Xanh Baby', 'Xanh Mint'],
     'Áo thun màu xanh pastel mát mắt, chất cotton compact không xù lông, bộ sưu tập mùa hè.', 0, None, 'Công ty TNHH Dệt may Hà Thành', 9),
]
GIFT_PRODUCT = (7, 5, 'Móc khóa đôi khắc tên (quà tặng)')

PRODUCT = {}
VARIANT = {}
for pid, cat, name, price, cost, colors, desc, custom, pair, supplier, pop in PRODUCTS:
    created = D(2026, 9, 29, 14, 0) + sh(minutes=pid * 7)
    add('products', product_id=pid, category_id=cat, product_name=name, slug=slug(name), description=desc, price_base=money(price),
        allow_customization=bool(custom), is_active=True, created_at=created, updated_at=created, allow_pair=bool(pair),
        pair_price=money(pair) if pair else None, is_gift=False)
    PRODUCT[pid] = dict(id=pid, name=name, price=price, cost=cost, colors=colors, supplier=supplier, pop=pop, variants=[])
add('products', product_id=7, category_id=5, product_name=GIFT_PRODUCT[2], slug=slug(GIFT_PRODUCT[2]), description='Quà tặng kèm theo voucher, không bán lẻ.',
    price_base=0.0, allow_customization=False, is_active=False, created_at=D(2026, 9, 29, 16, 0), updated_at=D(2026, 9, 29, 16, 0),
    allow_pair=False, is_gift=True)
COUNTER['products'] = 7

# ảnh sản phẩm
_img = 0
for pid, cat, name, price, cost, colors, *_ in PRODUCTS:
    order = 1
    first = True
    for color in colors:
        if color in IMG:
            for side in ('truoc', 'sau'):
                _img += 1
                add('product_images', image_id=_img, product_id=pid, image_url=img_url(color, side), is_thumbnail=(first and side == 'truoc'),
                    display_order=order, is_active=True, color_id=COLOR[color])
                order += 1
            first = False
        elif color == 'Xám':
            _img += 1
            add('product_images', image_id=_img, product_id=pid, image_url='/uploads/products/2026/10/lovetee-heart-xam.png', is_thumbnail=True,
                display_order=order, is_active=True, color_id=COLOR[color])
        elif color == 'Hồng':
            _img += 1
            add('product_images', image_id=_img, product_id=pid, image_url='/uploads/products/2026/10/lovetee-heart-hong.png', is_thumbnail=True,
                display_order=order, is_active=True, color_id=COLOR[color])
COUNTER['product_images'] = _img

# biến thể
WEIGHT = {'S': 220, 'M': 230, 'L': 240, 'XL': 250}
_v = 0
for pid, cat, name, price, cost, colors, *_ in PRODUCTS:
    code = 'SP%06d' % pid
    for color in colors:
        for size in SIZES:
            _v += 1
            sku = '%s-%s-%s' % (code, slug(color).upper().replace('-', ''), size)
            add('product_variants', variant_id=_v, product_id=pid, sku=sku, barcode='893%010d' % (_v * 7919 + 1000), gender='unisex', size=size,
                color=color, weight_g=WEIGHT[size], is_active=True, cost_price=money(cost))
            v = dict(id=_v, pid=pid, sku=sku, size=size, color=color, cost=cost, weight=WEIGHT[size])
            VARIANT[_v] = v
            PRODUCT[pid]['variants'].append(v)
_v += 1
add('product_variants', variant_id=_v, product_id=7, sku='SP000007-BAC-FREE', gender='unisex', size='Free', color='Trắng', weight_g=30,
    is_active=False, cost_price=money(18000))
COUNTER['product_variants'] = _v
GIFT_VARIANT = _v

# ---------------------------------------------------------------------------------------------- khuyến mãi
PROMOS = [
    (1, 'Khai trương LoveTee – giảm 15%', 15, D(2026, 10, 1, 0, 0), D(2026, 10, 16, 0, 0), [1, 2], 1),
    (2, 'Săn sale 11.11', 20, D(2026, 11, 10, 0, 0), D(2026, 11, 12, 0, 0), [1, 2, 3, 4, 6], 1),
    (3, 'Sale 12.12 – áo thun đôi', 12, D(2026, 12, 12, 0, 0), D(2026, 12, 13, 0, 0), [2, 3, 4], OWNER),
]
for pr_id, name, pct, a, b, prods, by in PROMOS:
    add('promotions', promotion_id=pr_id, promotion_name=name, discount_percent=pct, starts_at=a, ends_at=b, is_active=True,
        created_at=a - sh(days=2), updated_at=a - sh(days=2), created_by_account_id=OWNER if by == 1 else by)
    for p in prods:
        add('promotion_products', promotion_id=pr_id, product_id=p)
COUNTER['promotions'] = 3


def price_of(pid, t):
    base = PRODUCT[pid]['price']
    for pr_id, name, pct, a, b, prods, by in PROMOS:
        if pid in prods and a <= t < b:
            return int(round(base * (100 - pct) / 100 / 1000.0)) * 1000, base
    return base, None


# ---------------------------------------------------------------------------------------------- voucher & mốc
VOUCHERS = {}


def voucher(code, title, typ, value, min_inv, max_disc, limit, couple_only, start, end, public, channel, first=False, active=True):
    vid = nid('vouchers')
    row = add('vouchers', voucher_id=vid, code=code, title=title, discount_type=typ, discount_value=money(value), min_invoice_value=money(min_inv),
              max_discount_amount=money(max_disc) if max_disc is not None else None, usage_limit=limit, used_count=0, is_couple_only=couple_only,
              start_date=start, end_date=end, is_active=active, is_public=public, channel=channel, first_order_only=first)
    VOUCHERS[code] = dict(id=vid, row=row)
    return VOUCHERS[code]


EOY = D(2027, 12, 31, 23, 59, 59)
voucher('LOVE10', 'Giảm 10% đơn từ 500k', 'percent', 10, 500000, 100000, 100, False, D(2026, 10, 1), EOY, True, 'all')
voucher('FREESHIP', 'Freeship 30k', 'free_shipping', 30000, 200000, 30000, 500, False, D(2026, 10, 1), EOY, True, 'online')
voucher('LOVE100', 'Quà 100 ngày yêu - giảm 5%', 'percent', 5, 0, 50000, 0, True, D(2026, 10, 1), EOY, False, 'all')
voucher('LOVE365', 'Quà 1 năm yêu - giảm 10%', 'percent', 10, 0, 100000, 0, True, D(2026, 10, 1), EOY, False, 'all')
voucher('LOVE500', 'Quà 500 ngày yêu - giảm 12%', 'percent', 12, 0, 150000, 0, True, D(2026, 10, 1), EOY, False, 'all')
voucher('LOVE1000', 'Quà 1000 ngày yêu - giảm 20%', 'percent', 20, 0, 300000, 0, True, D(2026, 10, 1), EOY, False, 'all')
voucher('CHAOBAN20', 'Chào bạn mới – giảm 20k đơn đầu', 'fixed', 20000, 150000, None, 300, False, D(2026, 10, 1), EOY, True, 'online', first=True)
voucher('SALE1212', 'Sale 12.12 – giảm 8% đơn từ 400k', 'percent', 8, 400000, 80000, 200, False, D(2026, 12, 10), D(2026, 12, 14, 23, 59, 59), True, 'all')

for i, (name, days, rtype, vcode, desc, pts) in enumerate([
        ('100 ngày yêu', 100, 'voucher', 'LOVE100', 'Kỷ niệm 100 ngày bên nhau', None),
        ('200 ngày bên nhau', 200, 'points', None, 'Cộng 200 điểm chung cho cặp đôi', 200),
        ('1 năm yêu nhau', 365, 'voucher', 'LOVE365', 'Tròn một năm yêu nhau', None),
        ('500 ngày yêu', 500, 'voucher', 'LOVE500', 'Nửa chặng đường nghìn ngày', None),
        ('2 năm - quà tặng', 730, 'gift', None, 'Shop tặng cặp móc khóa khắc tên', None),
        ('1000 ngày yêu', 1000, 'voucher', 'LOVE1000', 'Một nghìn ngày thương nhau', None)], 1):
    add('milestones', milestone_id=i, milestone_name=name, required_days=days, reward_type=rtype,
        voucher_id=VOUCHERS[vcode]['id'] if vcode else None, description=desc, is_active=True, reward_points=pts,
        created_at=D(2026, 9, 30, 9, 0), updated_at=D(2026, 9, 30, 9, 0))
COUNTER['milestones'] = 6

# ---------------------------------------------------------------------------------------------- khách hàng
PROVINCES = {  # tên: (mã, miền)
    'Thành phố Hà Nội': ('01', 'B'), 'Thành phố Hồ Chí Minh': ('79', 'N'), 'Thành phố Đà Nẵng': ('48', 'T'),
    'Thành phố Hải Phòng': ('31', 'B'), 'Thành phố Cần Thơ': ('92', 'N'), 'Tỉnh Quảng Ninh': ('22', 'B'),
    'Tỉnh Bắc Ninh': ('24', 'B'), 'Tỉnh Nghệ An': ('40', 'T'), 'Thành phố Huế': ('46', 'T'), 'Tỉnh Khánh Hòa': ('56', 'T'),
    'Tỉnh Đồng Nai': ('75', 'N'), 'Tỉnh Lâm Đồng': ('68', 'T'), 'Tỉnh Thanh Hóa': ('38', 'T'),
}
WARDS = {
    'Thành phố Hà Nội': [('Phường Dịch Vọng', '25 ngõ 82 Duy Tân'), ('Phường Cầu Giấy', '12 Trần Thái Tông'), ('Phường Láng', '88 Láng Hạ'),
                         ('Phường Thanh Xuân', '45 Nguyễn Trãi'), ('Phường Khương Đình', '17 ngõ 120 Khương Trung'),
                         ('Phường Tây Hồ', '9 Xuân Diệu'), ('Phường Hoàng Mai', '203 Giải Phóng'), ('Phường Đống Đa', '34 Tây Sơn'),
                         ('Phường Từ Liêm', '56 Phạm Văn Đồng'), ('Phường Long Biên', '71 Nguyễn Văn Cừ')],
    'Thành phố Hồ Chí Minh': [('Phường Bến Nghé', '15 Lê Thánh Tôn'), ('Phường Tân Định', '102 Hai Bà Trưng'), ('Phường Thảo Điền', '27 Xuân Thủy'),
                              ('Phường Phú Nhuận', '66 Phan Xích Long')],
    'Thành phố Đà Nẵng': [('Phường Hải Châu', '41 Bạch Đằng'), ('Phường Thanh Khê', '78 Hà Huy Tập')],
    'Thành phố Hải Phòng': [('Phường Lê Chân', '23 Tô Hiệu'), ('Phường Ngô Quyền', '90 Lạch Tray')],
    'Thành phố Cần Thơ': [('Phường Ninh Kiều', '14 Nguyễn Trãi')],
    'Tỉnh Quảng Ninh': [('Phường Hồng Gai', '36 Lê Thánh Tông')],
    'Tỉnh Bắc Ninh': [('Phường Võ Cường', '52 Lý Thái Tổ')],
    'Tỉnh Nghệ An': [('Phường Vinh Phú', '19 Lê Lợi')],
    'Thành phố Huế': [('Phường Thuận Hóa', '8 Lê Duẩn')],
    'Tỉnh Khánh Hòa': [('Phường Nha Trang', '61 Trần Phú')],
    'Tỉnh Đồng Nai': [('Phường Biên Hòa', '30 Phạm Văn Thuận')],
    'Tỉnh Lâm Đồng': [('Phường Xuân Hương', '5 Hùng Vương')],
    'Tỉnh Thanh Hóa': [('Phường Hạc Thành', '28 Lê Hoàn')],
}
HN = 'Thành phố Hà Nội'

# tên, giới tính, tỉnh, ngày đăng ký (offset ngày từ 1/10), cặp (nhóm)
CUSTOMERS = [
    ('cus1@gmail.com', 'Nguyễn Trọng Anh', 'male', HN, 1, 'A', 'CUS001', '0901234567'),
    ('cus2@gmail.com', 'Phạm Thu Hiền', 'female', HN, 1, 'A', 'CUS002', '0901234568'),
    ('love.minh@lovetee.demo', 'Đặng Văn Minh', 'male', HN, 3, 'B', 'CUSLOVE01', '0966100001'),
    ('love.lan@lovetee.demo', 'Ngô Thị Lan', 'female', HN, 3, 'B', 'CUSLOVE02', '0966100002'),
    ('love.khoa@lovetee.demo', 'Bùi Anh Khoa', 'male', 'Thành phố Hồ Chí Minh', 8, None, 'CUSLOVE03', '0966100003'),
    ('love.tuan@lovetee.demo', 'Lê Minh Tuấn', 'male', 'Thành phố Hải Phòng', 11, 'C', 'CUSLOVE04', '0966100004'),
    ('love.vy@lovetee.demo', 'Trần Thảo Vy', 'female', 'Thành phố Hải Phòng', 11, 'C', 'CUSLOVE05', '0966100005'),
    ('nam.nguyen92@gmail.com', 'Nguyễn Hoàng Nam', 'male', HN, 14, 'D', None, None),
    ('linh.tranmy@gmail.com', 'Trần Mỹ Linh', 'female', HN, 14, 'D', None, None),
    ('huy.pham.quoc@gmail.com', 'Phạm Quốc Huy', 'male', 'Thành phố Đà Nẵng', 17, None, None, None),
    ('anh.vongoc95@gmail.com', 'Võ Ngọc Ánh', 'female', 'Thành phố Hồ Chí Minh', 19, None, None, None),
    ('tung.dothanh@gmail.com', 'Đỗ Thanh Tùng', 'male', HN, 22, 'E', None, None),
    ('khanhlinh.ng@gmail.com', 'Nguyễn Khánh Linh', 'female', HN, 22, 'E', None, None),
    ('chau.hoangminh@gmail.com', 'Hoàng Minh Châu', 'female', 'Tỉnh Bắc Ninh', 25, None, None, None),
    ('giabao.ly@gmail.com', 'Lý Gia Bảo', 'male', HN, 27, None, None, None),
    ('huong.vu.thi@gmail.com', 'Vũ Thị Hương', 'female', 'Thành phố Hồ Chí Minh', 29, None, None, None),
    ('ducanh.bui@gmail.com', 'Bùi Đức Anh', 'male', HN, 31, None, None, None),
    ('phuong.truongmai@gmail.com', 'Trương Mai Phương', 'female', 'Thành phố Cần Thơ', 33, None, None, None),
    ('thanh.dinhcong@gmail.com', 'Đinh Công Thành', 'male', 'Tỉnh Quảng Ninh', 35, None, None, None),
    ('trang.luongthu@gmail.com', 'Lương Thu Trang', 'female', HN, 36, None, None, None),
    ('hoang.phanviet@gmail.com', 'Phan Việt Hoàng', 'male', 'Thành phố Hồ Chí Minh', 38, None, None, None),
    ('ngoc.caobao@gmail.com', 'Cao Bảo Ngọc', 'female', HN, 41, None, None, None),
    ('dung.ngoquang@gmail.com', 'Ngô Quang Dũng', 'male', 'Tỉnh Nghệ An', 43, None, None, None),
    ('yen.duonghai@gmail.com', 'Dương Hải Yến', 'female', 'Thành phố Huế', 45, None, None, None),
    ('dat.maitien@gmail.com', 'Mai Tiến Đạt', 'male', HN, 47, None, None, None),
    ('thao.taphuong@gmail.com', 'Tạ Phương Thảo', 'female', HN, 49, None, None, None),
    ('khai.levan@gmail.com', 'Lê Văn Khải', 'male', 'Tỉnh Khánh Hòa', 52, None, None, None),
    ('ha.nguyenthu@gmail.com', 'Nguyễn Thị Thu Hà', 'female', HN, 54, None, None, None),
    ('tu.hoanh@gmail.com', 'Hồ Anh Tú', 'male', 'Tỉnh Đồng Nai', 56, None, None, None),
    ('my.kieudiem@gmail.com', 'Kiều Diễm My', 'female', 'Thành phố Hồ Chí Minh', 58, None, None, None),
    ('vinh.dangthe@gmail.com', 'Đặng Thế Vinh', 'male', HN, 60, None, None, None),
    ('hamy.pham@gmail.com', 'Phạm Hà My', 'female', 'Tỉnh Lâm Đồng', 62, None, None, None),
    ('phuoc.trinhhuu@gmail.com', 'Trịnh Hữu Phước', 'male', 'Tỉnh Thanh Hóa', 65, None, None, None),
    ('quynh.lenhu@gmail.com', 'Lê Như Quỳnh', 'female', HN, 67, None, None, None),
    ('long.tranhai@gmail.com', 'Trần Hải Long', 'male', HN, 69, None, None, None),
    ('mai.phamthi@gmail.com', 'Phạm Thị Mai', 'female', HN, 71, None, None, None),
]
WALKINS = [('Khách vãng lai', 'other', '0909999999'), ('Nguyễn Văn Thắng', 'male', '0912345601'), ('Trần Thị Hạnh', 'female', '0912345602'),
           ('Lê Quang Vinh', 'male', '0912345603'), ('Phạm Thanh Mai', 'female', '0912345604'), ('Đoàn Minh Khôi', 'male', '0912345605'),
           ('Vũ Bảo Châu', 'female', '0912345606'), ('Hà Đức Minh', 'male', '0912345607')]

LOVE_ID_ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
used_love = set(['LT-MNH226', 'LT-NGA226', 'LT-KHA226', 'LT-TUA226', 'LT-VYY226'])
FIXED_LOVE = {'CUSLOVE01': 'LT-MNH226', 'CUSLOVE02': 'LT-NGA226', 'CUSLOVE03': 'LT-KHA226', 'CUSLOVE04': 'LT-TUA226', 'CUSLOVE05': 'LT-VYY226'}


def new_love_id():
    while True:
        c = 'LT-' + ''.join(R.choice(LOVE_ID_ALPHA) for _ in range(6))
        if c not in used_love:
            used_love.add(c)
            return c


used_phone = set(['0399182294', '0999999990', '0999999991', '0999999992', '0999999993'])
def make_extra_customers(n):
    """Khách sinh thêm (tên, email, SĐT, tỉnh ngẫu nhiên) để có đủ khách cho dữ liệu gấp 3."""
    import unicodedata
    last = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý']
    mid_m, mid_f = ['Văn', 'Hữu', 'Đức', 'Minh', 'Quang'], ['Thị', 'Ngọc', 'Thu', 'Khánh', 'Bảo']
    first_m = ['An', 'Bình', 'Dũng', 'Khang', 'Phúc', 'Quân', 'Sơn', 'Tú', 'Hải', 'Kiệt', 'Lâm', 'Phong', 'Vinh', 'Giang', 'Đức']
    first_f = ['Châu', 'Hạnh', 'Linh', 'Mai', 'Nhi', 'Trang', 'Uyên', 'Yến', 'Hương', 'Nga', 'Oanh', 'Quỳnh', 'Thảo', 'Xuân', 'Ý']
    used = set(e for e, *_ in CUSTOMERS)
    rows = []
    while len(rows) < n:
        gender = R.choice(['male', 'female'])
        name = ' '.join([R.choice(last), R.choice(mid_m if gender == 'male' else mid_f),
                         R.choice(first_m if gender == 'male' else first_f)])
        base = unicodedata.normalize('NFKD', name.replace('Đ', 'D').replace('đ', 'd'))
        base = ''.join(ch for ch in base if not unicodedata.combining(ch)).lower().replace(' ', '.')
        email = '%s%d@gmail.com' % (base, rnd(10, 99))
        if email in used:
            continue
        used.add(email)
        prov = R.choice(list(WARDS.keys()))
        rows.append((email, name, gender, prov, rnd(1, 60), None, None, None))
    return rows


CUST = {}  # customer_id -> dict
BY_GROUP = collections.defaultdict(list)
ACC = 5
CID = 0
# vãng lai CUS003 chiếm id 3: tạo theo thứ tự id 1,2 (cus1, cus2), 3 (vãng lai), rồi các khách còn lại
order = list(CUSTOMERS) + make_extra_customers(2 * len(CUSTOMERS))
rows_acc = []
for idx, (email, name, gender, prov, off, group, code, phone) in enumerate(order):
    if idx == 2:
        CID += 1
        wname, wg, wphone = WALKINS[0]
        used_phone.add(wphone)
        create = OPENING
        CUST[CID] = dict(id=CID, account=None, name=wname, gender=wg, phone=wphone, prov=HN, created=create, group=None, wallet=0, orders=0,
                         email=None, addr=None, couple=None, first_order=True, used_codes=set(), love=None)
        add('customer_profiles', customer_id=CID, account_id=None, customer_code='CUS003', full_name=wname, phone=wphone, email=None,
            gender=wg, total_points=0, status='active', created_at=create, updated_at=create, love_id=None, wallet_balance=0.0)
    CID += 1
    ACC += 1
    if phone is None:
        while True:
            phone = '09%08d' % rnd(10000000, 99999999)
            if phone not in used_phone:
                break
    used_phone.add(phone)
    create = at(OPENING + sh(days=off), rnd(8, 22), rnd(0, 59), rnd(0, 59))
    if create > NOW:
        create = NOW - sh(days=2)
    code = code or ('CUS%06d' % CID)
    love = FIXED_LOVE.get(code) or new_love_id()
    pw = DEMO_HASH
    add('accounts', account_id=ACC, email=email, password_hash=pw, role='customer', status='active', created_at=create, updated_at=create)
    dob = dt.date(rnd(1994, 2004), rnd(1, 12), rnd(1, 28))
    add('customer_profiles', customer_id=CID, account_id=ACC, customer_code=code, full_name=name, phone=phone, email=email, gender=gender,
        dob=dob, total_points=0, status='active', created_at=create, updated_at=create, love_id=love, wallet_balance=0.0)
    CUST[CID] = dict(id=CID, account=ACC, name=name, gender=gender, phone=phone, prov=prov, created=create, group=group, wallet=0, orders=0,
                     email=email, addr=None, couple=None, first_order=True, used_codes=set(), love=love, topup_user=R.random() < 0.5)
    if group:
        BY_GROUP[group].append(CID)
COUNTER['accounts'] = ACC
# khách vãng lai không tài khoản
for wname, wg, wphone in WALKINS[1:]:
    CID += 1
    used_phone.add(wphone)
    create = OPENING + sh(days=rnd(2, 60), hours=rnd(1, 12))
    CUST[CID] = dict(id=CID, account=None, name=wname, gender=wg, phone=wphone, prov=HN, created=create, group=None, wallet=0, orders=0,
                     email=None, addr=None, couple=None, first_order=True, used_codes=set(), love=None)
    add('customer_profiles', customer_id=CID, account_id=None, customer_code='CUS%06d' % CID, full_name=wname, phone=wphone, email=None,
        gender=wg, total_points=0, status='active', created_at=create, updated_at=create, love_id=None, wallet_balance=0.0)
COUNTER['customer_profiles'] = CID

# địa chỉ
for cid, c in CUST.items():
    if c['account'] is None:
        continue
    prov = c['prov']
    ward, street = R.choice(WARDS[prov])
    code = PROVINCES[prov][0]
    wcode = '%05d' % rnd(100, 33999)
    aid = nid('customer_addresses')
    row = add('customer_addresses', address_id=aid, customer_id=cid, recipient_name=c['name'], phone=c['phone'], ward_code=wcode,
              street_address=street, is_default=True, created_at=c['created'] + sh(minutes=rnd(2, 40)), province_code=code, province_name=prov,
              ward_name=ward, label='home', label_name='Nhà riêng', is_active=True, updated_at=c['created'] + sh(minutes=rnd(2, 40)))
    c['addr'] = dict(name=c['name'], phone=c['phone'], text='%s, %s, %s' % (street, ward, prov), prov=prov)
    if R.random() < 0.25:
        ward2, street2 = R.choice(WARDS[prov])
        add('customer_addresses', address_id=nid('customer_addresses'), customer_id=cid, recipient_name=c['name'], phone=c['phone'],
            ward_code='%05d' % rnd(100, 33999), street_address=street2, is_default=False, created_at=c['created'] + sh(days=rnd(3, 20)),
            province_code=code, province_name=prov, ward_name=ward2, label='office', label_name='Văn phòng', is_active=True,
            updated_at=c['created'] + sh(days=rnd(3, 20)))

# ---------------------------------------------------------------------------------------------- cặp đôi
COUPLES = {}
COUPLE_INFO = {}
EARLY_NOTES = []
# paired_at = ngày bắt đầu yêu mà cặp khai trong app (Love Day đếm ngày từ đây); cặp tạo trong app sau khi đăng ký
PAIR_DATES = {'A': D(2023, 1, 1, 20, 15, 30), 'B': D(2025, 6, 20, 21, 3, 12), 'C': D(2026, 3, 5, 19, 45, 30),
              'D': D(2026, 8, 24, 22, 15, 41), 'E': D(2026, 10, 2, 18, 30, 9)}
ANNIV = {g: d.date() for g, d in PAIR_DATES.items()}
CNAME = {'A': 'Trọng Anh & Thu Hiền', 'B': 'Minh & Lan', 'C': 'Tuấn & Vy', 'D': 'Nam & Linh', 'E': 'Tùng & Khánh Linh'}
for g, (m, f) in BY_GROUP.items():
    a, b = CUST[m], CUST[f]
    cpid = nid('couples')
    paired = PAIR_DATES[g]
    made = max(a['created'], b['created']) + sh(minutes=rnd(20, 240))
    accepted = made + sh(minutes=rnd(3, 40))
    couple_row = add('couples', couple_id=cpid, owner_customer_id=m, partner_customer_id=f, couple_name=CNAME[g], anniversary_date=ANNIV[g], shared_points=0,
        status='active', created_at=made, updated_at=accepted, invited_phone=b['phone'], invited_customer_id=f,
        invite_expires_at=made + sh(days=7), paired_at=paired)
    a['couple'] = b['couple'] = cpid
    a['couple_since'] = b['couple_since'] = accepted
    COUPLE_INFO[g] = dict(id=cpid, row=couple_row, made=accepted, owner=m, partner=f)
    COUPLES[g] = cpid
# lời mời đang chờ & bị từ chối
khoa = [c for c in CUST.values() if c['email'] == 'love.khoa@lovetee.demo'][0]
chau = [c for c in CUST.values() if c['email'] == 'chau.hoangminh@gmail.com'][0]
add('couples', couple_id=nid('couples'), owner_customer_id=khoa['id'], partner_customer_id=None, couple_name='Khoa & Châu',
    anniversary_date=dt.date(2025, 11, 11), shared_points=0, status='pending', created_at=D(2026, 12, 9, 21, 20), updated_at=D(2026, 12, 9, 21, 20),
    invited_phone=chau['phone'], invited_customer_id=chau['id'], invite_expires_at=D(2026, 12, 16, 21, 20))
bao = [c for c in CUST.values() if c['email'] == 'giabao.ly@gmail.com'][0]
phuong = [c for c in CUST.values() if c['email'] == 'phuong.truongmai@gmail.com'][0]
add('couples', couple_id=nid('couples'), owner_customer_id=bao['id'], partner_customer_id=None, couple_name='Bảo & Phương',
    anniversary_date=dt.date(2025, 2, 14), shared_points=0, status='declined', created_at=D(2026, 11, 20, 10, 5), updated_at=D(2026, 11, 20, 18, 40),
    invited_phone=phuong['phone'], invited_customer_id=phuong['id'], invite_expires_at=D(2026, 11, 27, 10, 5))
# mốc kỷ niệm đã đạt / đã nhận quà (achieved_at = paired_at + số ngày; quà voucher hạn 30 ngày từ lúc nhận)
MILESTONE_ROWS = {6: None}
MS = {100: (3, 'LOVE100'), 200: (2, None), 365: (5, 'LOVE365'), 500: (6, 'LOVE500'), 730: (4, None), 1000: (7, 'LOVE1000')}
MS_ID = {100: 1, 200: 2, 365: 3, 500: 4, 730: 5, 1000: 6}
MS_NAME = {100: '100 ngày yêu', 200: '200 ngày bên nhau', 365: '1 năm yêu nhau', 500: '500 ngày yêu', 730: '2 năm - quà tặng', 1000: '1000 ngày yêu'}
# những mốc đã nhận quà; mốc đạt mà không có trong danh sách thì đang chờ nhận
CLAIMED = {'A': [100, 200], 'B': [100, 200, 365], 'C': [100, 200], 'D': [100], 'E': []}
for g, info in COUPLE_INFO.items():
    paired = PAIR_DATES[g]
    owner, partner = CUST[info['owner']], CUST[info['partner']]
    for days in (100, 200, 365, 500, 730, 1000):
        reached = paired + sh(days=days)
        if reached > NOW:
            continue
        rid = nid('couple_milestone_rewards')
        row = dict(reward_id=rid, couple_id=info['id'], milestone_id=MS_ID[days], achieved_at=reached, status='achieved')
        kind = {100: 'voucher', 200: 'points', 365: 'voucher', 500: 'voucher', 730: 'gift', 1000: 'voucher'}[days]
        if days in CLAIMED[g]:
            claimed = max(reached, info['made']) + sh(hours=rnd(1, 30), minutes=rnd(0, 59))
            row.update(status='claimed', claimed_at=claimed)
            if kind == 'voucher':
                end = claimed + sh(days=30)
                cvid = nid('customer_vouchers')
                add('customer_vouchers', customer_voucher_id=cvid, customer_id=owner['id'], couple_id=info['id'], voucher_id=VOUCHERS[MS[days][1]]['id'],
                    milestone_id=MS_ID[days], assigned_at=claimed, expires_at=end, status='available' if end > NOW else 'expired')
                row['customer_voucher_id'] = cvid
            elif kind == 'points':
                add('couple_point_logs', log_id=nid('couple_point_logs'), couple_id=info['id'], points_change=200, reason='Quà mốc %s' % MS_NAME[days], created_at=claimed)
                info['row']['shared_points'] += 200
            notice_t = claimed
        else:
            notice_t = max(reached, info['made'])
        add('couple_milestone_rewards', **row)
        for who in (owner, partner):
            EARLY_NOTES.append(dict(account=who['account'], type='milestone_reward', title='Hai bạn vừa đạt mốc %s!' % MS_NAME[days],
                                    content='Chúc mừng %s! Vào Love Day để nhận quà.' % CNAME[g], ref=None, rid=None, t=notice_t))
        if days in (100, 365) and days in CLAIMED[g]:
            add('couple_greetings', greeting_id=nid('couple_greetings'), couple_id=info['id'], moment_name='Kỷ niệm %s' % MS_NAME[days], moment_days=days,
                message='LoveTee chúc %s thêm nhiều ngày hạnh phúc bên nhau. Cảm ơn hai bạn đã đồng hành cùng shop!' % CNAME[g],
                sent_by_account_id=OWNER, sent_at=notice_t + sh(minutes=5))
# wishlist
for g, pids in (('A', [3, 4]), ('B', [2]), ('C', [4, 6]), ('D', [2, 5]), ('E', [3])):
    for p in pids:
        m = BY_GROUP[g][R.randint(0, 1)]
        add('couple_wishlists', wishlist_id=nid('couple_wishlists'), couple_id=COUPLES[g], product_id=p, added_by_customer_id=m,
            note=R.choice(['Mua tặng kỷ niệm', 'Mẫu này đẹp quá', None, 'Chờ sale rồi mua']), created_at=COUPLE_INFO[g]['made'] + sh(days=rnd(1, 20)))

# ---------------------------------------------------------------------------------------------- tồn kho / sổ kho
STOCK = {v: 0 for v in VARIANT}
RESERVED = {v: 0 for v in VARIANT}
LAST_MOVE = {}


def mv(vid, delta, typ, reason, t, actor, invoice=None, doc=None, unit_cost=None):
    STOCK[vid] += delta
    assert STOCK[vid] >= 0, (vid, typ, t)
    LAST_MOVE[vid] = t
    add('stock_movements', movement_id=nid('stock_movements'), variant_id=vid, change_qty=delta, qty_after=STOCK[vid], type=typ, reason=reason,
        invoice_id=invoice, created_by_account_id=actor, created_at=t, document_id=doc, unit_cost=money(unit_cost) if unit_cost is not None else None)


def avail(vid):
    return STOCK[vid] - RESERVED[vid]


def stock_document(kind, supplier, note, t, actor, lines, declared=None):
    """lines: [(vid, qty, unit_cost)] ; qty có dấu cho adjust."""
    did = nid('stock_documents')
    total = sum(abs(q_) for _, q_, _ in lines)
    add('stock_documents', document_id=did, document_type=kind, supplier_name=supplier, note=note, created_by_account_id=actor, created_at=t,
        declared_quantity=declared if declared is not None else (total if kind == 'import' else None))
    reason = {'import': 'Nhập hàng', 'export': note, 'dispose': note, 'adjust': note}[kind]
    for vid, qty, cost in lines:
        if kind == 'import':
            mv(vid, qty, 'import', 'Nhập hàng ' + (supplier or ''), t, actor, doc=did, unit_cost=cost)
        elif kind == 'export':
            mv(vid, -qty, 'export', reason, t, actor, doc=did)
        elif kind == 'dispose':
            mv(vid, -qty, 'dispose', reason, t, actor, doc=did)
        else:
            mv(vid, qty, 'adjust', reason, t, actor, doc=did)
    return did


def opening_import(t):
    by_supplier = collections.defaultdict(list)
    for p in PRODUCT.values():
        for v in p['variants']:
            base = 38 if p['pop'] >= 25 else (28 if p['pop'] >= 12 else 22)
            if v['size'] in ('S', 'XL'):
                base = int(base * 0.6)
            by_supplier[p['supplier']].append((v['id'], base + rnd(-4, 6), v['cost']))
    for supplier, lines in by_supplier.items():
        stock_document('import', supplier, 'Nhập kho đầu kỳ trước ngày khai trương', t + sh(minutes=rnd(0, 90)), OWNER, lines)


def restock_check(t):
    low = collections.defaultdict(list)
    for p in PRODUCT.values():
        for v in p['variants']:
            if avail(v['id']) <= 6:
                qty = (60 if p['pop'] >= 25 else 40) if v['size'] in ('M', 'L') else 30
                low[p['supplier']].append((v['id'], qty + rnd(-3, 5), v['cost']))
    for supplier, lines in low.items():
        stock_document('import', supplier, 'Bổ sung hàng sắp hết', t + sh(minutes=rnd(0, 40)), R.choice([OWNER, MANAGER]), lines)


# ---------------------------------------------------------------------------------------------- ví
WALLET_NEXT_TX = itertools.count(1)


def wal(cid, typ, amount, t, ref_type, ref_id, note, actor):
    c = CUST[cid]
    c['wallet'] += amount
    assert c['wallet'] >= 0, (cid, typ, t, c['wallet'])
    add('wallet_transactions', wallet_transaction_id=nid('wallet_transactions'), customer_id=cid, type=typ, amount=money(amount),
        balance_after=money(c['wallet']), reference_type=ref_type, reference_id=ref_id, note=note, created_by_account_id=actor, created_at=t)


NOTES = list(EARLY_NOTES)


def notify(account, typ, title, content, ref_type, ref_id, t):
    NOTES.append(dict(account=account, type=typ, title=title, content=content, ref=ref_type, rid=ref_id, t=t))


def vnd(n):
    return '{:,.0f}'.format(n).replace(',', '.') + ' ₫'


# ---------------------------------------------------------------------------------------------- hàng đợi sự kiện
HEAP = []
SEQ = itertools.count()


def push(t, fn, *args):
    heapq.heappush(HEAP, (t, next(SEQ), fn, args))


DAY_INV = collections.Counter()


def invoice_code(t):
    DAY_INV[t.date()] += 1
    return 'INV%s%04d' % (t.strftime('%Y%m%d'), DAY_INV[t.date()])


def history(inv, frm, to, actor, note, t):
    add('invoice_histories', history_id=nid('invoice_histories'), invoice_id=inv['invoice_id'], status_from=frm, status_to=to,
        updated_by_account_id=actor, note=note, created_at=t)


def bank_ref():
    return 'FT26%010d' % rnd(1000000000, 9999999999)


CARRIERS = [('GHN', 'Giao Hàng Nhanh', 40), ('GHTK', 'Giao Hàng Tiết Kiệm', 25), ('VTP', 'Viettel Post', 18), ('JNT', 'J&T Express', 9),
            ('SPX', 'SPX Express', 8)]
ZONE_FEE = {'same': 20000, 'region': 30000, 'other': 40000}


def shipping_fee(prov, weight):
    if prov == HN:
        base = ZONE_FEE['same']
    elif PROVINCES[prov][1] == 'B':
        base = ZONE_FEE['region']
    else:
        base = ZONE_FEE['other']
    extra = 0 if weight <= 500 else int(math.ceil((weight - 500) / 500.0)) * 5000
    return base + extra


SIZE_W = {'S': 0.17, 'M': 0.36, 'L': 0.32, 'XL': 0.15}


def pick_variant(pid, qty):
    cands = PRODUCT[pid]['variants']
    for _ in range(14):
        color = R.choice(sorted({v['color'] for v in cands}))
        size = R.choices(SIZES, [SIZE_W[s] for s in SIZES])[0]
        v = [x for x in cands if x['color'] == color and x['size'] == size][0]
        if avail(v['id']) >= qty:
            return v
    return None


def build_lines(t, channel, fate_ok=True):
    n = R.choices([1, 2, 3], [0.62, 0.28, 0.10])[0]
    pids = []
    weights = [p['pop'] for p in PRODUCT.values()]
    keys = list(PRODUCT.keys())
    for _ in range(n):
        pid = R.choices(keys, weights)[0]
        if pid not in pids:
            pids.append(pid)
    lines = []
    for pid in pids:
        qty = 2 if (pid == 2 and R.random() < 0.6) or R.random() < 0.12 else 1
        v = pick_variant(pid, qty)
        if v is None:
            continue
        price, orig = price_of(pid, t)
        lines.append(dict(v=v, qty=qty, price=price, orig=orig))
        # giữ chỗ tạm để dòng sau không trùng biến thể
        RESERVED[v['id']] += qty
    for ln in lines:
        RESERVED[ln['v']['id']] -= ln['qty']
    return lines


def add_details(inv, lines):
    for ln in lines:
        v = ln['v']
        add('invoice_details', invoice_detail_id=nid('invoice_details'), invoice_id=inv['invoice_id'], variant_id=v['id'],
            product_name_snapshot=PRODUCT[v['pid']]['name'], sku_snapshot=v['sku'], option_snapshot='Size: %s | Màu: %s' % (v['size'], v['color']),
            quantity=ln['qty'], unit_price=money(ln['price']), line_total=money(ln['price'] * ln['qty']), original_unit_price=money(ln['orig']) if ln['orig'] else None,
            is_gift=False)
        ln['detail_id'] = COUNTER['invoice_details']
    inv['lines'] = lines


# ---------------------------------------------------------------------------------------------- đơn online
CUSTOMER_LIST = [c for c in CUST.values() if c['account']]
CANCEL_REASONS_CUSTOMER = ['Đổi ý không mua nữa', 'Đặt nhầm size', 'Muốn đổi sang màu khác', 'Đặt trùng đơn', 'Tìm được giá tốt hơn']
REFUND_REASONS = ['Size không vừa', 'Màu thực tế khác ảnh', 'Áo bị lỗi đường may', 'Đổi ý, không thích form áo']
CUSTOMER_NOTES = ['Giao giờ hành chính giúp mình nhé', 'Gói quà giúp mình, mình tặng người yêu', 'Gọi trước khi giao 15 phút', 'Cho mình xin hóa đơn', None]
ONLINE_INVOICES = []


def couple_at(c, t):
    return c['couple'] if c.get('couple') and t >= c['couple_since'] else None


def pick_customer(t):
    pool = [c for c in CUSTOMER_LIST if c['created'] + sh(minutes=15) <= t]
    if not pool:
        return None
    weights = [1.0 + 2.2 * math.sqrt(c['orders']) for c in pool]
    return R.choices(pool, weights)[0]


def online_order(t):
    c = pick_customer(t)
    if c is None:
        return
    lines = build_lines(t, 'online')
    if not lines:
        return
    subtotal = sum(l['price'] * l['qty'] for l in lines)
    weight = sum(l['v']['weight'] * l['qty'] for l in lines)
    addr = c['addr']
    ship = shipping_fee(addr['prov'], weight)

    # vận mệnh của đơn (quyết định ngay từ đầu, các sự kiện sau chỉ chạy khi đã đến giờ)
    fate = R.choices(['complete', 'cancel_pending', 'cancel_confirmed', 'failed', 'refund'], [0.855, 0.06, 0.04, 0.02, 0.025])[0]

    if c['wallet'] >= subtotal + ship and R.random() < 0.35:
        method = 'wallet'
    else:
        method = 'bank_transfer' if R.random() < 0.52 else 'cod'
    never_pays = method == 'bank_transfer' and R.random() < 0.07
    if never_pays:
        fate = 'expire'

    discount, vouchers = 0, []
    if fate in ('complete',):
        goods = None
        if subtotal >= 500000 and 'LOVE10' not in c['used_codes'] and R.random() < 0.7:
            goods = ('LOVE10', min(int(subtotal * 0.10), 100000))
        elif c['first_order'] and subtotal >= 150000 and R.random() < 0.55:
            goods = ('CHAOBAN20', 20000)
        elif t >= D(2026, 12, 10) and subtotal >= 400000 and 'SALE1212' not in c['used_codes'] and R.random() < 0.7:
            goods = ('SALE1212', min(int(subtotal * 0.08), 80000))
        if goods and goods[0] not in c['used_codes']:
            vouchers.append(goods)
        if subtotal >= 200000 and 'FREESHIP' not in c['used_codes'] and R.random() < 0.3:
            vouchers.append(('FREESHIP', min(ship, 30000)))
        discount = sum(d for _, d in vouchers)
    grand = subtotal + ship - discount

    iid = nid('invoices')
    code = invoice_code(t)
    inv = dict(invoice_id=iid, invoice_code=code, invoice_channel='online', customer_id=c['id'], couple_id=couple_at(c, t),
               receiver_name=addr['name'], receiver_phone=addr['phone'], receiver_full_address=addr['text'], subtotal_amount=money(subtotal),
               customization_fee=0.0, discount_amount=money(discount), shipping_fee=money(ship), grand_total=money(grand),
               invoice_status='pending', payment_status='unpaid', shipping_status='pending', note=R.choice(CUSTOMER_NOTES),
               created_at=t, updated_at=t, shipping_source='estimate', c=c, method=method, tx=[], prov=addr['prov'])
    TABLES.setdefault('invoices', []).append(inv)
    ONLINE_INVOICES.append(inv)
    add_details(inv, lines)
    for l in lines:
        RESERVED[l['v']['id']] += l['qty']
    history(inv, None, 'pending', None, 'Tạo từ giỏ hàng', t)
    c['orders'] += 1
    c['first_order'] = False
    for vcode, d in vouchers:
        vo = VOUCHERS[vcode]
        cvid = nid('customer_vouchers')
        add('customer_vouchers', customer_voucher_id=cvid, customer_id=c['id'], voucher_id=vo['id'], assigned_at=t, used_at=t, status='used')
        add('invoice_vouchers', invoice_voucher_id=nid('invoice_vouchers'), invoice_id=iid, voucher_id=vo['id'], customer_voucher_id=cvid, discount_amount=money(d))
        vo['row']['used_count'] += 1
        c['used_codes'].add(vcode)

    def new_tx(method_, status, paid_at=None, ref=None, note=None):
        row = add('payment_transactions', payment_transaction_id=nid('payment_transactions'), invoice_id=iid, payment_method=method_, amount=money(grand),
                  provider_transaction_id=ref, transaction_note=note, status=status, paid_at=paid_at, created_at=t)
        inv['tx'].append(row)
        return row

    base = t
    if method == 'wallet':
        wal(c['id'], 'payment_out', -grand, t, 'invoice', iid, 'Thanh toán đơn ' + code, c['account'])
        new_tx('wallet', 'success', t, None, 'Thanh toán bằng Ví LoveTee')
        inv['payment_status'] = 'paid'
    elif method == 'bank_transfer':
        inv['payment_expires_at'] = t + sh(minutes=120)
        tx = new_tx('bank_transfer', 'pending')
        if never_pays:
            push(t + sh(minutes=120), expire_unpaid, inv, tx)
            return
        paid_t = t + sh(minutes=rnd(2, 55), seconds=rnd(0, 59))
        push(paid_t, transfer_received, inv, tx)
        base = paid_t
    else:
        new_tx('cod', 'pending')
    inv['fate'] = fate
    confirm_t = work_time(base + sh(minutes=rnd(25, 330)))
    if fate == 'cancel_pending':
        push(confirm_t, cancel_order, inv, False, R.choice(['customer', 'customer', 'admin']))
        return
    push(confirm_t, confirm_order, inv)


def expire_unpaid(t, inv, tx):
    if inv['invoice_status'] != 'pending':
        return
    tx['status'] = 'failed'
    inv['invoice_status'] = 'cancelled'
    inv['payment_expires_at'] = None
    inv['updated_at'] = t
    for l in inv['lines']:
        RESERVED[l['v']['id']] -= l['qty']
    history(inv, 'pending', 'cancelled', None, 'Hết hạn chờ chuyển khoản, đơn tự hủy', t)
    notify(inv['c']['account'], 'invoice_status', 'Đơn hàng %s: Đã hủy' % inv['invoice_code'], 'Đơn quá hạn thanh toán nên đã được hủy.', 'invoice', inv['invoice_id'], t)


def transfer_received(t, inv, tx):
    if inv['invoice_status'] != 'pending':
        return
    ref = bank_ref()
    tx['status'] = 'success'
    tx['paid_at'] = t
    tx['provider_transaction_id'] = ref
    tx['transaction_note'] = 'Đã nhận chuyển khoản – mã GD ' + ref
    inv['payment_status'] = 'paid'
    inv['payment_expires_at'] = None
    inv['updated_at'] = t
    amount = inv['grand_total']
    auto = R.random() < 0.85
    add('payment_webhook_events', event_id=nid('payment_webhook_events'), provider='sepay', provider_transaction_id=ref, amount=amount,
        content='%s thanh toan don LoveTee' % inv['invoice_code'], receiving_account='9999000011112', transaction_time=t, result='matched', received_at=t)
    history(inv, 'pending', 'pending', None if auto else R.choice(ADMINS),
            ('Ngân hàng báo đã nhận %s – mã GD %s' % (vnd(amount), ref)) if auto else 'Đã nhận chuyển khoản %s – mã GD %s' % (vnd(amount), ref), t)
    notify(inv['c']['account'], 'invoice_status', 'Đơn hàng %s: đã nhận thanh toán' % inv['invoice_code'],
           'Cửa hàng đã nhận %s. Đơn sẽ được xác nhận sớm.' % vnd(amount), 'invoice', inv['invoice_id'], t)


def release_reserved(inv):
    for l in inv['lines']:
        RESERVED[l['v']['id']] -= l['qty']


def confirm_order(t, inv):
    if inv['invoice_status'] != 'pending':
        return
    actor = R.choice(ADMINS)
    for l in inv['lines']:
        RESERVED[l['v']['id']] -= l['qty']
        mv(l['v']['id'], -l['qty'], 'online_sale', 'Xuất hàng đơn online ' + inv['invoice_code'], t, actor, invoice=inv['invoice_id'])
    inv['invoice_status'] = 'confirmed'
    inv['updated_at'] = t
    history(inv, 'pending', 'confirmed', actor, None, t)
    notify(inv['c']['account'], 'invoice_status', 'Đơn hàng %s: Đã xác nhận' % inv['invoice_code'], 'Shop đang chuẩn bị hàng cho bạn.', 'invoice', inv['invoice_id'], t)
    fate = inv['fate']
    if fate == 'cancel_confirmed':
        push(work_time(t + sh(hours=rnd(1, 9))), cancel_order, inv, True, 'customer')
        return
    push(work_time(t + sh(hours=rnd(2, 18))), ship_order, inv)


def ship_order(t, inv):
    if inv['invoice_status'] != 'confirmed':
        return
    actor = R.choice(ADMINS)
    code, label, _ = R.choices(CARRIERS, [w for _, _, w in CARRIERS])[0]
    tracking = '%s%s%06d' % (code, t.strftime('%y%m%d'), inv['invoice_id'])
    inv.update(carrier_name=label, tracking_code=tracking, shipping_status='shipping', invoice_status='shipping', updated_at=t)
    history(inv, 'confirmed', 'shipping', actor, 'Bàn giao %s, mã vận đơn %s' % (label, tracking), t)
    notify(inv['c']['account'], 'invoice_status', 'Đơn hàng %s: Đang giao' % inv['invoice_code'],
           'Đơn vị vận chuyển %s, mã vận đơn %s' % (label, tracking), 'invoice', inv['invoice_id'], t)
    if inv['fate'] == 'failed':
        push(work_time(t + sh(days=rnd(2, 4), hours=rnd(0, 5))), fail_delivery, inv)
        return
    days = rnd(1, 2) if inv['prov'] == HN else rnd(2, 4)
    done = t + sh(days=days, hours=rnd(-2, 6))
    done = at(done, min(max(done.hour, 9), 20), done.minute, done.second)
    push(done, complete_order, inv)


def complete_order(t, inv):
    if inv['invoice_status'] != 'shipping':
        return
    actor = R.choice(ADMINS)
    inv.update(invoice_status='completed', shipping_status='delivered', completed_at=t, updated_at=t)
    for tx in inv['tx']:
        if tx['payment_method'] == 'cod' and tx['status'] == 'pending':
            tx['status'] = 'success'
            tx['paid_at'] = t
            inv['payment_status'] = 'paid'
    history(inv, 'shipping', 'completed', actor, 'Giao thành công', t)
    notify(inv['c']['account'], 'invoice_status', 'Đơn hàng %s: Hoàn thành' % inv['invoice_code'], 'Cảm ơn bạn đã mua sắm tại LoveTee!', 'invoice', inv['invoice_id'], t)
    if inv['fate'] == 'refund':
        push(t + sh(days=rnd(1, 2), hours=rnd(0, 8)), refund_order, inv)
    elif R.random() < 0.42:
        push(t + sh(days=rnd(1, 7), hours=rnd(0, 10)), write_review, inv)


def fail_delivery(t, inv):
    if inv['invoice_status'] != 'shipping':
        return
    actor = R.choice(ADMINS)
    _cancel_common(t, inv, actor, 'shipping', 'Giao không thành công: khách không nhận hàng', restore=True, returned=True)


def _cancel_common(t, inv, actor, frm, note, restore, returned=False):
    iid = inv['invoice_id']
    if restore:
        for l in inv['lines']:
            mv(l['v']['id'], l['qty'], 'cancel_restore', 'Hoàn kho đơn hủy ' + inv['invoice_code'], t, actor, invoice=iid)
    else:
        release_reserved(inv)
    reversed_amt = 0.0
    for tx in inv['tx']:
        if tx['status'] == 'pending':
            tx['status'] = 'failed'
        elif tx['status'] == 'success':
            tx['status'] = 'refunded'
            reversed_amt += tx['amount']
    if reversed_amt > 0:
        wal(inv['c']['id'], 'payment_reversal', reversed_amt, t, 'invoice', iid, 'Hoàn tiền đơn huỷ ' + inv['invoice_code'], actor)
        inv['payment_status'] = 'refunded'
        note += ' (đã hoàn %s vào Ví LoveTee)' % vnd(reversed_amt)
    inv.update(invoice_status='cancelled', updated_at=t, payment_expires_at=None)
    if returned:
        inv['shipping_status'] = 'returned'
    history(inv, frm, 'cancelled', actor, note, t)
    notify(inv['c']['account'], 'invoice_status', 'Đơn hàng %s: Đã hủy' % inv['invoice_code'], note, 'invoice', iid, t)


def cancel_order(t, inv, after_confirm, who):
    expect = 'confirmed' if after_confirm else 'pending'
    if inv['invoice_status'] != expect:
        return
    if who == 'customer':
        actor, note = inv['c']['account'], 'Khách hủy: ' + R.choice(CANCEL_REASONS_CUSTOMER)
    else:
        actor, note = R.choice(ADMINS), 'Shop hủy: không liên lạc được với khách'
    _cancel_common(t, inv, actor, expect, note, restore=after_confirm)


def refund_order(t, inv):
    if inv['invoice_status'] != 'completed':
        return
    actor = R.choice(ADMINS)
    iid = inv['invoice_id']
    for l in inv['lines']:
        mv(l['v']['id'], l['qty'], 'cancel_restore', 'Hoàn kho đơn hoàn trả ' + inv['invoice_code'], t, actor, invoice=iid)
    paid = 0.0
    for tx in inv['tx']:
        if tx['status'] == 'success':
            tx['status'] = 'refunded'
            paid += tx['amount']
    note = 'Khách trả hàng: %s' % R.choice(REFUND_REASONS)
    if paid > 0:
        wal(inv['c']['id'], 'refund_in', paid, t, 'invoice', iid, 'Hoàn tiền đơn ' + inv['invoice_code'], actor)
        note += ' – Hoàn %s vào Ví LoveTee' % vnd(paid)
    inv.update(invoice_status='refunded', payment_status='refunded', updated_at=t)
    history(inv, 'completed', 'refunded', actor, note, t)
    notify(inv['c']['account'], 'invoice_status', 'Đơn hàng %s: Đã hoàn tiền' % inv['invoice_code'], note, 'invoice', iid, t)


REVIEW_TEXT = {
    5: ['Áo đẹp, vải dày dặn mặc rất thích. Mặc đôi với người yêu siêu dễ thương!', 'Giao hàng nhanh, đóng gói cẩn thận. Màu ngoài thật còn đẹp hơn ảnh.',
        'Form oversize chuẩn, chất cotton mát. Sẽ ủng hộ shop tiếp.', 'Mua tặng bạn trai nhân dịp kỷ niệm, bạn ấy rất thích. Cảm ơn shop!'],
    4: ['Áo đẹp, giao hơi chậm một chút nhưng chất lượng ok.', 'Vải ổn, màu đúng ảnh. Trừ 1 sao vì tem hơi cộm.', 'Mặc vừa, form rộng đúng ý mình. Giá hợp lý.'],
    3: ['Áo tạm ổn, màu hơi khác ảnh một chút.', 'Chất vải ok nhưng size L hơi rộng so với bảng size.'],
    2: ['Áo bị lệch đường may ở tay, shop đã hỗ trợ nhưng hơi mất công.'],
}


def write_review(t, inv):
    if inv['invoice_status'] != 'completed':
        return
    lines = list(inv['lines'])
    R.shuffle(lines)
    seen = set()
    for l in lines[:R.choice([1, 1, 2])]:
        pid = l['v']['pid']
        if pid in seen:
            continue
        seen.add(pid)
        rating = R.choices([5, 4, 3, 2], [0.62, 0.25, 0.10, 0.03])[0]
        add('reviews', review_id=nid('reviews'), product_id=pid, customer_id=inv['c']['id'], invoice_id=inv['invoice_id'], rating=rating,
            comment=R.choice(REVIEW_TEXT[rating]), is_approved=R.random() < 0.92, created_at=t)


# ---------------------------------------------------------------------------------------------- bán tại quầy
SHIFTS = []
SHIFT_OPEN = {}


def make_shifts():
    day = dt.date(2026, 10, 1)
    while day <= NOW.date():
        for staff_acc, (h_open, h_close) in ((POS1, ((8, 30), (15, 0))), (POS2, ((15, 0), (21, 40)))):
            opened = at(day, h_open[0], h_open[1] + (rnd(0, 8) if h_open[0] == 8 else rnd(5, 12)), rnd(0, 59))
            closed = at(day, h_close[0], h_close[1] + rnd(0, 20) if h_close[0] == 15 else h_close[1] + rnd(0, 15), rnd(0, 59))
            if opened > NOW:
                continue
            sid = nid('pos_shifts')
            sh_ = dict(id=sid, staff_acc=staff_acc, staff=STAFF_ID_OF_ACCOUNT[staff_acc], opened=opened, closed=closed, initial=2000000,
                       cash=0, refunds=0, day=day, row=None)
            sh_['row'] = add('pos_shifts', shift_id=sid, staff_id=sh_['staff'], opened_at=opened, closed_at=None, initial_cash=money(2000000),
                             expected_cash=None, actual_cash=None, note=None)
            SHIFTS.append(sh_)
            push(closed, close_shift, sh_)
            lam = VOLUME * (0.9 + 0.012 * (day - dt.date(2026, 10, 1)).days)
            if day.weekday() >= 5:
                lam *= 1.35
            n = int(R.gauss(lam, 1.0) + 0.5)
            for _ in range(max(n, 0)):
                st = opened + sh(minutes=rnd(10, int((closed - opened).total_seconds() / 60) - 10))
                push(st, pos_sale, sh_)
        day += dt.timedelta(days=1)


def close_shift(t, s):
    expected = s['initial'] + s['cash'] - s['refunds']
    diff = 0
    note = None
    if R.random() < 0.18:
        diff = R.choice([-50000, -20000, -10000, 10000, 20000])
        note = ('Lệch %s%s: %s' % ('+' if diff > 0 else '-', vnd(abs(diff)),
                                     'trả thừa tiền thối cho khách' if diff < 0 else 'khách chưa nhận tiền thối'))
    s['row'].update(closed_at=t, expected_cash=money(expected), actual_cash=money(expected + diff), note=note)


def pos_pay_customer():
    r = R.random()
    if r < 0.18:
        cands = [c for c in CUSTOMER_LIST]
        return R.choice(cands)
    if r < 0.32:
        return R.choice([c for c in CUST.values() if c['account'] is None and c['id'] != 3])
    return None


POS_RETURN_CANDIDATES = []
HOLD_SEQ = itertools.count(1)


def hold_key(created):
    """Mã hold giống client: mốc mili-giây + số thứ tự (duy nhất trong ca)."""
    return '%d-%d' % (int((created - D(1970, 1, 1)).total_seconds() * 1000), next(HOLD_SEQ))


def pos_sale(t, s):
    lines = build_lines(t, 'pos')
    if not lines:
        return
    subtotal = sum(l['price'] * l['qty'] for l in lines)
    c = pos_pay_customer()
    if c is not None and c['created'] > t:
        c = None
    iid = nid('invoices')
    code = invoice_code(t)
    inv = dict(invoice_id=iid, invoice_code=code, invoice_channel='pos', seller_staff_id=s['staff'], shift_id=s['id'], customer_id=c['id'] if c else None,
               couple_id=couple_at(c, t) if c else None, buyer_name=c['name'] if c else 'Khách lẻ', buyer_phone=c['phone'] if c else None,
               subtotal_amount=money(subtotal), customization_fee=0.0, discount_amount=0.0, shipping_fee=0.0, grand_total=money(subtotal),
               invoice_status='completed', payment_status='paid', shipping_status='not_required', created_at=t, updated_at=t, completed_at=t, c=c, lines=lines)
    TABLES.setdefault('invoices', []).append(inv)
    add_details(inv, lines)
    for l in lines:
        mv(l['v']['id'], -l['qty'], 'pos_sale', 'Bán tại quầy ' + code, t, s['staff_acc'], invoice=iid)
    history(inv, None, 'completed', s['staff_acc'], 'Bán tại quầy', t)
    by_transfer = R.random() < 0.36
    if by_transfer:
        ref = bank_ref()
        created = t - sh(minutes=rnd(1, 3))
        tid = nid('pos_transfer_requests')
        add('pos_transfer_requests', transfer_id=tid, amount=money(subtotal), status='used', created_by_account_id=s['staff_acc'], provider='sepay',
            provider_transaction_id=ref, received_amount=money(subtotal), paid_at=t - sh(seconds=rnd(20, 60)), invoice_id=iid, created_at=created,
            expires_at=created + sh(minutes=15))
        add('payment_webhook_events', event_id=nid('payment_webhook_events'), provider='sepay', provider_transaction_id=ref, amount=money(subtotal),
            content='LTQ%06d thanh toan LoveTee' % tid, receiving_account='9999000011112', transaction_time=t - sh(seconds=30), result='matched',
            received_at=t - sh(seconds=30), pos_transfer_id=tid)
        add('payment_transactions', payment_transaction_id=nid('payment_transactions'), invoice_id=iid, payment_method='bank_transfer',
            amount=money(subtotal), provider_transaction_id=ref, transaction_note='Chuyển khoản QR tại quầy – mã GD ' + ref, status='success', paid_at=t, created_at=t)
    else:
        given = int(math.ceil(subtotal / 50000.0)) * 50000
        if R.random() < 0.35:
            given = int(math.ceil(subtotal / 100000.0)) * 100000
        if R.random() < 0.3:
            given = subtotal
        add('payment_transactions', payment_transaction_id=nid('payment_transactions'), invoice_id=iid, payment_method='cash', amount=money(subtotal),
            cash_given=money(given), change_amount=money(given - subtotal), status='success', paid_at=t, created_at=t)
        s['cash'] += subtotal
        # đôi khi thu ngân bấm tạo QR nhưng khách trả tiền mặt -> mã QR hết hạn
    if R.random() < 0.05:
        created = t - sh(minutes=rnd(5, 20))
        add('pos_transfer_requests', transfer_id=nid('pos_transfer_requests'), amount=money(subtotal), status=R.choice(['expired', 'cancelled']),
            created_by_account_id=s['staff_acc'], created_at=created, expires_at=created + sh(minutes=15))
    # hold 30 phút: thu ngân mở tab (tạo hold), thanh toán thì đóng; một số tab bỏ dở để hết hạn
    hold_created = t - sh(minutes=rnd(3, 25))
    extended = 1 if R.random() < 0.2 else 0
    add('pos_sale_holds', hold_id=nid('pos_sale_holds'), staff_id=s['staff'], hold_key=hold_key(hold_created),
        created_at=hold_created, expires_at=hold_created + sh(minutes=30 * (1 + extended)), extended_count=extended, closed_at=t)
    if R.random() < 0.08:
        abandoned = t - sh(minutes=rnd(40, 200))
        add('pos_sale_holds', hold_id=nid('pos_sale_holds'), staff_id=s['staff'], hold_key=hold_key(abandoned),
            created_at=abandoned, expires_at=abandoned + sh(minutes=30), extended_count=0, closed_at=abandoned + sh(minutes=30))
    if sum(l['qty'] for l in lines) >= 2 and R.random() < 0.09:
        delay = rnd(1, 5)
        rt = at(t.date() + dt.timedelta(days=delay), rnd(9, 14), rnd(0, 59), rnd(0, 59))
        push(rt, pos_return, inv, by_transfer)


RETURN_REASONS = ['Khách đổi ý, áo còn nguyên tem', 'Size không vừa', 'Khách đặt nhầm màu', 'Áo bị lỗi đường may']


def pos_return(t, inv, by_transfer):
    # ca đang mở lúc trả hàng
    shift = None
    for s in SHIFTS:
        if s['opened'] <= t < s['closed'] and s['row']['closed_at'] is None:
            shift = s
    if shift is None:
        return
    cand = [l for l in inv['lines']]
    l = R.choice(cand)
    qty = 1
    value = l['price'] * qty
    method = 'bank_transfer' if by_transfer else 'cash'
    rid = nid('pos_returns')
    add('pos_returns', return_id=rid, invoice_id=inv['invoice_id'], shift_id=shift['id'], staff_id=shift['staff'], returned_value=money(value),
        refund_amount=money(value), refund_method=method, reason=R.choice(RETURN_REASONS), created_by_account_id=shift['staff_acc'], created_at=t)
    add('pos_return_lines', return_line_id=nid('pos_return_lines'), return_id=rid, invoice_detail_id=l['detail_id'], variant_id=l['v']['id'],
        quantity=qty, returned_value=money(value))
    mv(l['v']['id'], qty, 'pos_return', 'Khách trả hàng tại quầy ' + inv['invoice_code'], t, shift['staff_acc'], invoice=inv['invoice_id'])
    if method == 'cash':
        shift['refunds'] += value


# ---------------------------------------------------------------------------------------------- nạp / rút ví
TOPUP_AMOUNTS = [100000, 200000, 300000, 500000, 500000, 1000000, 2000000]


def topup(t, c):
    amount = R.choice(TOPUP_AMOUNTS)
    tid = nid('wallet_topups')
    roll = R.random()
    exp = t + sh(minutes=30)
    if roll < 0.08:
        add('wallet_topups', topup_id=tid, customer_id=c['id'], amount=money(amount), status='expired', provider='sepay', expires_at=exp, created_at=t)
        return
    ref = bank_ref()
    done = t + sh(minutes=rnd(1, 12), seconds=rnd(0, 59))
    if roll < 0.11:
        got = amount - 50000 if amount > 100000 else amount + 20000
        add('wallet_topups', topup_id=tid, customer_id=c['id'], amount=money(amount), status='mismatch', provider='sepay', provider_transaction_id=ref,
            received_amount=money(got), late_payment=False, admin_note='Khách chuyển sai số tiền, đã liên hệ khách', processed_by_account_id=ADMIN,
            expires_at=exp, created_at=t)
        add('payment_webhook_events', event_id=nid('payment_webhook_events'), provider='sepay', provider_transaction_id=ref, amount=money(got),
            content='LTNAP%06d nap vi LoveTee' % tid, receiving_account='9999000011112', transaction_time=done, result='mismatch', topup_id=tid, received_at=done)
        return
    add('wallet_topups', topup_id=tid, customer_id=c['id'], amount=money(amount), status='completed', provider='sepay', provider_transaction_id=ref,
        received_amount=money(amount), late_payment=False, expires_at=exp, completed_at=done, created_at=t)
    add('payment_webhook_events', event_id=nid('payment_webhook_events'), provider='sepay', provider_transaction_id=ref, amount=money(amount),
        content='LTNAP%06d nap vi LoveTee' % tid, receiving_account='9999000011112', transaction_time=done, result='matched', topup_id=tid, received_at=done)
    wal(c['id'], 'topup', amount, done, 'topup', tid, 'Nạp ví qua chuyển khoản', None)
    notify(c['account'], 'wallet', 'Nạp ví thành công +%s' % vnd(amount), 'Số dư ví của bạn đã được cập nhật.', 'wallet_topup', tid, done)


BANKS = [('VCB', 'Vietcombank'), ('TCB', 'Techcombank'), ('MB', 'MBBank'), ('ACB', 'ACB'), ('BIDV', 'BIDV')]


def withdraw(t, c, outcome):
    if c['wallet'] < 150000:
        return
    amount = min(c['wallet'], R.choice([100000, 200000, 300000, 500000]))
    amount = int(amount // 50000 * 50000)
    if amount < 100000:
        return
    bank = R.choice(BANKS)
    baid = nid('customer_bank_accounts')
    holder = ''.join(ch for ch in c['name'].upper())
    num = ''.join(str(rnd(0, 9)) for _ in range(rnd(9, 13)))
    add('customer_bank_accounts', bank_account_id=baid, customer_id=c['id'], bank_code=bank[0], bank_name=bank[1], account_number=num,
        account_holder=slug(c['name']).upper().replace('-', ' '), is_default=True, status='verified', is_active=True, verified_at=t - sh(hours=3),
        created_at=t - sh(hours=5), updated_at=t - sh(hours=3))
    wid = nid('wallet_withdrawals')
    row = dict(withdrawal_id=wid, customer_id=c['id'], bank_account_id=baid, bank_code=bank[0], bank_name=bank[1], account_number=num,
               account_holder=slug(c['name']).upper().replace('-', ' '), amount=money(amount), fee=0.0, created_at=t, updated_at=t)
    wal(c['id'], 'withdraw', -amount, t, 'withdrawal', wid, 'Rút tiền về %s' % bank[1], c['account'])
    done = work_time(t + sh(hours=rnd(2, 20)))
    if outcome == 'pending':
        row.update(status='pending')
    elif outcome == 'rejected':
        row.update(status='rejected', reject_reason='Thông tin tài khoản không khớp tên chủ ví', processed_by_account_id=ADMIN, processed_at=done, updated_at=done)
        wal(c['id'], 'withdraw_reversal', amount, done, 'withdrawal', wid, 'Hoàn tiền rút bị từ chối', ADMIN)
    else:
        row.update(status='completed', transfer_reference=bank_ref(), processed_by_account_id=R.choice([ADMIN, OWNER]), processed_at=done, updated_at=done)
    add('wallet_withdrawals', **row)
    notify(c['account'], 'wallet', 'Yêu cầu rút tiền %s' % vnd(amount), 'Trạng thái: %s' % {'pending': 'đang chờ xử lý', 'rejected': 'bị từ chối', 'completed': 'đã chuyển khoản'}[outcome],
           'wallet_withdrawal', wid, done if outcome != 'pending' else t)


# ---------------------------------------------------------------------------------------------- kho đặc biệt
def special_export(t, desc, picks):
    lines = []
    for pid, color, size, qty in picks:
        v = [x for x in PRODUCT[pid]['variants'] if x['color'] == color and x['size'] == size][0]
        if avail(v['id']) >= qty:
            lines.append((v['id'], qty, None))
    if lines:
        stock_document('export', None, desc, t, R.choice([OWNER, MANAGER]), lines)


def special_dispose(t, desc, picks):
    lines = []
    for pid, color, size, qty in picks:
        v = [x for x in PRODUCT[pid]['variants'] if x['color'] == color and x['size'] == size][0]
        if avail(v['id']) >= qty:
            lines.append((v['id'], qty, None))
    if lines:
        stock_document('dispose', None, desc, t, MANAGER, lines)


def stock_take(t):
    lines = []
    for v in R.sample(list(VARIANT.values()), 9):
        d = R.choice([-2, -1, -1, 1, 1, 2])
        if STOCK[v['id']] + d >= 0 and avail(v['id']) + d >= 0:
            lines.append((v['id'], d, None))
    if lines:
        stock_document('adjust', None, 'Kiểm kê cuối tháng, chênh lệch so với sổ sách', t, OWNER, lines)


# ---------------------------------------------------------------------------------------------- lập lịch
def schedule():
    push(D(2026, 9, 30, 10, 0), lambda t: opening_import(t))
    # đơn online theo ngày
    day = dt.date(2026, 10, 1)
    SPIKE = {dt.date(2026, 10, 1): 2.2, dt.date(2026, 10, 2): 1.8, dt.date(2026, 10, 3): 1.4, dt.date(2026, 11, 11): 4.5, dt.date(2026, 11, 10): 2.2,
             dt.date(2026, 11, 12): 1.6, dt.date(2026, 12, 12): 3.0, dt.date(2026, 12, 11): 1.8, dt.date(2026, 10, 20): 1.5, dt.date(2026, 10, 14): 1.4}
    while day <= NOW.date():
        lam = VOLUME * (1.2 + 0.045 * (day - dt.date(2026, 10, 1)).days)
        if day.weekday() >= 5:
            lam *= 1.3
        lam *= SPIKE.get(day, 1.0)
        n = 0
        L = math.exp(-lam)
        p = 1.0
        while True:
            p *= R.random()
            if p <= L:
                break
            n += 1
        for _ in range(n):
            hour = R.choices(range(0, 24), [0.5, 0.3, 0.1, 0.1, 0.1, 0.2, 0.6, 1.2, 2.2, 3, 3.5, 4, 4, 3, 3, 3.2, 3.5, 3.8, 4.5, 6, 7.5, 7, 4.5, 1.8])[0]
            push(at(day, hour, rnd(0, 59), rnd(0, 59)), online_order)
        # kiểm tra nhập hàng mỗi sáng
        push(at(day, 10, 0), restock_check)
        day += dt.timedelta(days=1)
    make_shifts()
    # ví
    for c in CUSTOMER_LIST:
        if c.get('topup_user'):
            for _ in range(VOLUME * R.choice([1, 1, 2, 3])):
                tt = c['created'] + sh(days=rnd(0, 55), hours=rnd(0, 12))
                if tt < NOW - sh(hours=1):
                    push(tt, topup, c)
    for email, tt, outcome in (('anh.vongoc95@gmail.com', D(2026, 11, 22, 20, 30), 'completed'), ('nam.nguyen92@gmail.com', D(2026, 12, 2, 21, 5), 'completed'),
                               ('huong.vu.thi@gmail.com', D(2026, 12, 6, 15, 40), 'rejected'), ('trang.luongthu@gmail.com', D(2026, 12, 11, 22, 10), 'pending'),
                               ('love.minh@lovetee.demo', D(2026, 11, 28, 19, 0), 'completed')):
        c = [x for x in CUSTOMER_LIST if x['email'] == email][0]
        push(tt, withdraw, c, outcome)
    # nghiệp vụ kho đặc biệt
    push(D(2026, 10, 20, 15, 0), special_export, 'Xuất tặng KOC chụp ảnh lookbook', [(2, 'Kem', 'M', 2), (2, 'Kem', 'L', 2), (1, 'Đỏ Burgundy', 'M', 1)])
    push(D(2026, 11, 8, 16, 30), special_export, 'Xuất mẫu cho đối tác in ấn', [(5, 'Kem', 'M', 3), (5, 'Đỏ Burgundy', 'L', 2)])
    push(D(2026, 10, 29, 11, 0), special_dispose, 'Hàng lỗi bung chỉ, không bán được', [(1, 'Kem', 'S', 1), (6, 'Xanh Mint', 'M', 2)])
    push(D(2026, 11, 24, 11, 0), special_dispose, 'Hàng lỗi dính vết bẩn khi in', [(3, 'Xám', 'L', 1), (4, 'Hồng', 'M', 1)])
    push(D(2026, 11, 30, 17, 30), stock_take)


def run():
    schedule()
    while HEAP and HEAP[0][0] <= NOW:
        t, _, fn, args = heapq.heappop(HEAP)
        fn(t, *args)


# ---------------------------------------------------------------------------------------------- tùy chỉnh (custom)
def extra_inquiry_rows(by_email):
    """Thêm thư tư vấn in theo nhu cầu (khách có tài khoản, ngày ngẫu nhiên trong dự án)."""
    rows = []
    accounts = [c for c in CUSTOMER_LIST if c['created'] < NOW - sh(days=3)]
    for k in range(10):
        c = R.choice(accounts)
        status = R.choices(['pending', 'accepted', 'cancelled'], [0.3, 0.5, 0.2])[0]
        created = c['created'] + sh(days=rnd(3, max(4, (NOW - c['created']).days - 1)), hours=rnd(1, 10))
        if created > NOW:
            created = NOW - sh(days=1)
        needed = (created + sh(days=rnd(10, 30))).date()
        qt = R.choice(['single', 'couple', 'group'])
        rows.append(('x%d' % k, c['email'], status, qt, rnd(3, 12) if qt == 'group' else None, R.choice(['L', 'M', 'S x2, M x2']),
                     R.choice(['Kem', 'Đỏ Burgundy', 'Xanh Mint', 'Tím Lavender']), R.choice(['print_text', 'print_image', 'embroidery']), needed,
                     R.choice(['Muốn in tên và ngày kỷ niệm lên áo', 'Đặt áo nhóm lớp, cần báo giá sớm', 'In hình thú cưng nhà mình lên áo',
                               'Thêu logo nhỏ ở tay áo']), R.choice([None, 'Cần xuất hóa đơn', 'Liên hệ qua Zalo giúp mình']), created))
    return rows


def extra_request_rows():
    """Thêm yêu cầu thiết kế trên sản phẩm Custom (chọn ngẫu nhiên khách, trạng thái đa dạng)."""
    rows = []
    accounts = [c for c in CUSTOMER_LIST if c.get('couple') or c['created'] < NOW - sh(days=3)]
    statuses = ['submitted', 'approved', 'reviewing', 'rejected', 'cancelled', 'revision_required', 'expired']
    notes = {'rejected': 'Hình in có logo thương hiệu khác nên shop không in được',
             'revision_required': 'Chữ quá nhỏ, vui lòng tăng cỡ chữ hoặc đổi vị trí in'}
    for k in range(14):
        c = R.choice(accounts)
        status = R.choices(statuses, [0.2, 0.25, 0.1, 0.1, 0.1, 0.1, 0.15])[0]
        created = c['created'] + sh(days=rnd(2, max(3, (NOW - c['created']).days - 1)))
        if created > NOW - sh(days=1):
            created = NOW - sh(days=rnd(2, 20))
        rows.append((c['email'], R.choice(['A', 'B', 'C', 'D', 'E']), status, 'Tuấn', 'Vy', 'Since %d' % created.year,
                     notes.get(status) or ('Đã duyệt mẫu, phí chốt 60.000 ₫' if status in ('approved', 'expired') else None), created))
    return rows


def custom_data():
    # mẫu tham khảo
    for i, title in enumerate(['Chữ tên đôi phong cách retro', 'Trái tim & ngày kỷ niệm', 'Tên viết tay + ngày yêu nhau'], 1):
        add('custom_samples', sample_id=i, title=title, image_url='/uploads/products/2026/10/lovetee-%s-truoc.png' % ['kem', 'burgundy', 'lavender'][i - 1],
            display_order=i, is_active=True, created_at=D(2026, 10, 2, 10, 0), updated_at=D(2026, 10, 2, 10, 0))
    COUNTER['custom_samples'] = 3
    by_email = {c['email']: c for c in CUSTOMER_LIST}
    inquiries = [
        ('minh', 'love.minh@lovetee.demo', 'pending', 'couple', None, 'Áo 1: M · Áo 2: S', 'Đỏ Burgundy', 'print_text', dt.date(2026, 12, 25),
         'In tên hai đứa và ngày 12/10 ở ngực trái, làm quà Noel', 'Liên hệ qua Zalo giúp mình', D(2026, 12, 10, 21, 15)),
        ('chau', 'chau.hoangminh@gmail.com', 'accepted', 'group', 6, 'S x2, M x3, L x1', 'Kem', 'print_image', dt.date(2026, 11, 30),
         'Áo nhóm bạn thân, in logo nhóm mặt trước và tên mỗi người mặt lưng', 'Cần báo giá trước ngày 20/11', D(2026, 11, 12, 14, 30)),
        ('tung', 'tung.dothanh@gmail.com', 'accepted', 'couple', None, 'Áo 1: L · Áo 2: M', 'Tím Lavender', 'embroidery', dt.date(2026, 11, 20),
         'Thêu tên hai bạn kèm hình trái tim nhỏ ở tay áo', None, D(2026, 11, 3, 9, 40)),
        ('hoang', 'hoang.phanviet@gmail.com', 'cancelled', 'single', None, 'L', 'Xanh Baby', 'unsure', dt.date(2026, 10, 30),
         'Muốn in hình con mèo nhà mình', 'Chưa có file ảnh', D(2026, 10, 24, 18, 5)),
        ('ngoc', 'ngoc.caobao@gmail.com', 'pending', 'group', 12, 'M x6, L x6', 'Xanh Mint', 'print_text', dt.date(2027, 1, 10),
         'Đồng phục lớp, in tên và biệt danh từng bạn', 'Cần xuất hóa đơn', D(2026, 12, 11, 20, 50)),
    ]
    inquiries += extra_inquiry_rows(by_email)
    for i, (tok, email, status, qt, gs, sizes, color, style, needed, desc, note, created) in enumerate(inquiries, 1):
        c = by_email[email]
        row = dict(inquiry_id=i, customer_id=c['id'], status=status, quantity_type=qt, group_size=gs, sizes=sizes, shirt_color=color, custom_style=style,
                   needed_by=needed, description=desc, note=note, contact_name=c['name'], contact_phone=c['phone'], zalo_phone=c['phone'],
                   client_token='%08x-0000-4000-8000-%012x' % (0x1b2c3d00 + i, 0xabc000 + i), created_at=created, updated_at=created)
        if status == 'accepted':
            row.update(processed_by_account_id=MANAGER, processed_at=created + sh(hours=rnd(2, 20)), updated_at=created + sh(hours=3))
        if status == 'cancelled':
            row.update(processed_by_account_id=c['account'], processed_at=created + sh(days=1), cancel_reason='Khách chưa chuẩn bị file thiết kế', updated_at=created + sh(days=1))
        add('custom_inquiries', **row)
    COUNTER['custom_inquiries'] = len(inquiries)

    # yêu cầu thiết kế trên sản phẩm Custom (không gắn đơn)
    reqs = [
        ('love.tuan@lovetee.demo', 'C', 'approved', 'Tuấn', 'Vy', 'Since 2023', 'Đã duyệt mẫu, phí chốt 60.000 ₫', D(2026, 11, 5, 20, 10)),
        ('nam.nguyen92@gmail.com', 'D', 'submitted', 'Nam', 'Linh', '24.12.2025', None, D(2026, 12, 11, 22, 40)),
        ('tung.dothanh@gmail.com', 'E', 'reviewing', 'Tùng', 'Khánh Linh', 'T & KL', None, D(2026, 12, 8, 19, 25)),
        ('cus1@gmail.com', 'A', 'rejected', 'Anh', 'Hiền', 'Logo thương hiệu khác', 'Hình in có logo thương hiệu khác nên shop không in được', D(2026, 10, 25, 11, 0)),
        ('love.minh@lovetee.demo', 'B', 'cancelled', 'Minh', 'Lan', 'M♥L', None, D(2026, 11, 1, 21, 30)),
        ('cus2@gmail.com', 'A', 'expired', 'Hiền', 'Anh', 'Forever', 'Báo giá hết hạn, khách chưa đặt hàng', D(2026, 10, 30, 16, 20)),
        ('love.vy@lovetee.demo', 'C', 'revision_required', 'Vy', 'Tuấn', '100 ngày', 'Chữ quá nhỏ, vui lòng tăng cỡ chữ hoặc đổi vị trí in', D(2026, 12, 4, 13, 15)),
    ]
    reqs += extra_request_rows()
    rid = 0
    hid = 0
    iid_ = 0
    for email, grp, status, w1, w2, text, staff_note, created in reqs:
        rid += 1
        c = by_email[email]
        d = created
        code = 'REQ%s%04d' % (d.strftime('%Y%m%d'), rid)
        fee = 60000
        row = dict(custom_request_id=rid, customer_id=c['id'], couple_id=c['couple'], product_id=5, request_code=code, customer_note=None,
                   staff_note=staff_note, extra_fee=money(fee) if status in ('approved', 'expired') else 0.0, status=status, created_at=d, updated_at=d,
                   estimated_fee=money(fee), revision_count=1 if status == 'revision_required' else 0)
        hist = [(None, 'submitted', c['account'], 'Khách gửi yêu cầu', d)]
        if status in ('approved', 'expired'):
            row.update(handled_by_account_id=MANAGER, approved_at=d + sh(hours=3), quote_expires_at=d + sh(days=14, hours=3), updated_at=d + sh(hours=3))
            hist.append(('submitted', 'approved', MANAGER, 'Phí chốt 60.000 ₫', d + sh(hours=3)))
        if status == 'expired':
            row['updated_at'] = d + sh(days=14, hours=3)
            hist.append(('approved', 'expired', None, 'Báo giá hết hạn, khách chưa đặt hàng', d + sh(days=14, hours=3)))
        if status == 'rejected':
            row.update(handled_by_account_id=MANAGER, updated_at=d + sh(hours=5))
            hist.append(('submitted', 'rejected', MANAGER, staff_note, d + sh(hours=5)))
        if status == 'reviewing':
            row.update(handled_by_account_id=MANAGER, updated_at=d + sh(hours=2))
            hist.append(('submitted', 'reviewing', MANAGER, 'Đang xem mẫu', d + sh(hours=2)))
        if status == 'revision_required':
            row.update(handled_by_account_id=MANAGER, updated_at=d + sh(hours=6))
            hist.append(('submitted', 'revision_required', MANAGER, staff_note, d + sh(hours=6)))
        if status == 'cancelled':
            row.update(updated_at=d + sh(hours=20))
            hist.append(('submitted', 'cancelled', c['account'], 'Khách hủy: Đổi ý chọn mẫu khác', d + sh(hours=20)))
        add('custom_requests', **row)
        pvs = [v for v in PRODUCT[5]['variants'] if v['color'] == 'Kem' and v['size'] in ('M', 'L')]
        for order, (wl, v) in enumerate(((w1, pvs[0]), (w2, pvs[1])), 1):
            iid_ += 1
            add('custom_request_items', item_id=iid_, custom_request_id=rid, display_order=order, wearer_label=wl, variant_id=v['id'], custom_type='print',
                placement='front_center', text_content=text, font_style=R.choice(['playfair_display', 'lobster', 'dancing_script']),
                text_color=R.choice(['#790B13', '#111111', '#FFFFFF']), estimated_item_fee=money(30000))
        for frm, to, actor, note, tt in hist:
            hid += 1
            add('custom_request_histories', history_id=hid, custom_request_id=rid, status_from=frm, status_to=to, changed_by_account_id=actor, note=note, created_at=tt)
    COUNTER['custom_requests'] = rid
    COUNTER['custom_request_items'] = iid_
    COUNTER['custom_request_histories'] = hid


# ---------------------------------------------------------------------------------------------- mini game lật thẻ
def card_flips():
    by_email = {c['email']: c for c in CUSTOMER_LIST}
    plays = [
        ('cus1@gmail.com', D(2026, 11, 18, 20, 5), 2, 'miss', None), ('cus1@gmail.com', D(2026, 11, 18, 20, 6), 4, 'voucher', 20000),
        ('love.lan@lovetee.demo', D(2026, 11, 25, 21, 30), 0, 'miss', None), ('nam.nguyen92@gmail.com', D(2026, 12, 1, 19, 45), 5, 'voucher', 10000),
        ('trang.luongthu@gmail.com', D(2026, 12, 3, 22, 10), 1, 'miss', None), ('trang.luongthu@gmail.com', D(2026, 12, 3, 22, 11), 3, 'miss', None),
        ('anh.vongoc95@gmail.com', D(2026, 12, 8, 20, 0), 2, 'voucher', 50000), ('love.vy@lovetee.demo', D(2026, 12, 10, 23, 5), 4, 'miss', None),
        ('khai.levan@gmail.com', D(2026, 12, 11, 18, 20), 1, 'voucher', 20000),
    ]
    daycount = collections.Counter()
    for email, when, idx, prize, value in plays:
        c = by_email[email]
        daycount[(c['id'], when.date())] += 1
        cvid = None
        if prize == 'voucher':
            vid = nid('vouchers')
            end = when + sh(days=30)
            add('vouchers', voucher_id=vid, code='GAP-%020X' % R.getrandbits(80), title='Quà lật thẻ – giảm %s' % vnd(value), discount_type='fixed',
                discount_value=money(value), min_invoice_value=money(200000), usage_limit=1, used_count=0, is_couple_only=False, start_date=when, end_date=end,
                is_active=True, is_public=False, channel='all', first_order_only=False)
            cvid = nid('customer_vouchers')
            add('customer_vouchers', customer_voucher_id=cvid, customer_id=c['id'], voucher_id=vid, assigned_at=when, expires_at=end,
                status='available' if end > NOW else 'expired')
        add('card_flip_plays', play_id=nid('card_flip_plays'), customer_id=c['id'], played_on=when.date(), played_at=when, card_index=idx,
            customer_voucher_id=cvid, play_no=daycount[(c['id'], when.date())], prize_type=prize)


# ---------------------------------------------------------------------------------------------- hoàn tất & ghi file
def finalize():
    # thông báo
    for n in sorted(NOTES, key=lambda x: x['t']):
        recent = n['t'] > NOW - sh(days=2)
        read = R.random() < (0.35 if recent else 0.93)
        add('notifications', notification_id=nid('notifications'), account_id=n['account'], type=n['type'], title=n['title'][:200], content=(n['content'] or '')[:500] or None,
            ref_type=n['ref'], ref_id=n['rid'], is_read=read, read_at=(n['t'] + sh(minutes=rnd(2, 600))) if read else None, created_at=n['t'])
    # tồn kho
    for vid, v in VARIANT.items():
        add('inventories', inventory_id=vid, variant_id=vid, stock_quantity=STOCK[vid], shelf_location='K%d-%02d' % (1 + (v['pid'] - 1) % 3, 1 + vid % 18),
            updated_at=LAST_MOVE.get(vid, OPENING))
    add('inventories', inventory_id=GIFT_VARIANT, variant_id=GIFT_VARIANT, stock_quantity=0, shelf_location=None, updated_at=OPENING)
    # số dư ví
    for c in CUST.values():
        for row in TABLES['customer_profiles']:
            if row['customer_id'] == c['id']:
                row['wallet_balance'] = money(c['wallet'])
    # khóa tạm thời trong dict hoá đơn
    for inv in TABLES['invoices']:
        for k in ('c', 'lines', 'tx', 'method', 'fate', 'prov'):
            inv.pop(k, None)


COLUMNS_ORDER = ['accounts', 'staff_profiles', 'customer_profiles', 'customer_addresses', 'customer_bank_accounts', 'categories', 'products', 'product_colors',
                 'product_sizes', 'product_images', 'product_variants', 'vouchers', 'milestones', 'couples', 'customer_vouchers', 'couple_wishlists', 'promotions',
                 'promotion_products', 'couple_milestone_rewards', 'couple_point_logs', 'couple_greetings', 'stock_documents', 'pos_shifts', 'pos_sale_holds', 'invoices', 'invoice_details', 'invoice_histories', 'invoice_vouchers',
                 'payment_transactions', 'pos_transfer_requests', 'wallet_topups', 'wallet_withdrawals', 'payment_webhook_events', 'stock_movements',
                 'inventories', 'wallet_transactions', 'pos_returns', 'pos_return_lines', 'reviews', 'notifications', 'custom_samples', 'custom_inquiries',
                 'custom_requests', 'custom_request_items', 'custom_request_histories', 'custom_fee_rules', 'store_settings', 'card_flip_plays']

WIPE = """SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;
-- 1) tắt ràng buộc, xoá hết dữ liệu mọi bảng, đặt lại bộ đếm id
DECLARE @sql NVARCHAR(MAX) = N'';
SELECT @sql += N'ALTER TABLE ' + QUOTENAME(s.name) + N'.' + QUOTENAME(t.name) + N' NOCHECK CONSTRAINT ALL;' + CHAR(10)
FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id;
EXEC sp_executesql @sql;
SET @sql = N'';
SELECT @sql += N'DELETE FROM ' + QUOTENAME(s.name) + N'.' + QUOTENAME(t.name) + N';' + CHAR(10)
FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id;
EXEC sp_executesql @sql;
SET @sql = N'';
SELECT @sql += N'DBCC CHECKIDENT (''' + QUOTENAME(s.name) + N'.' + QUOTENAME(t.name) + N''', RESEED, 0) WITH NO_INFOMSGS;' + CHAR(10)
FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id
WHERE EXISTS (SELECT 1 FROM sys.identity_columns ic WHERE ic.object_id = t.object_id);
EXEC sp_executesql @sql;
GO
"""


def write_sql():
    parts = [WIPE]
    for table in COLUMNS_ORDER:
        rows = TABLES.get(table)
        if not rows:
            continue
        cols = []
        for r in rows:
            for k in r:
                if k not in cols:
                    cols.append(k)
        ident = table not in NO_IDENTITY
        if ident:
            parts.append('SET IDENTITY_INSERT dbo.%s ON;\n' % table)
        for i in range(0, len(rows), 300):
            chunk = rows[i:i + 300]
            parts.append('INSERT INTO dbo.%s (%s) VALUES\n' % (table, ', '.join(cols)))
            parts.append(',\n'.join('(' + ', '.join(q(r[c]) if c in r else 'DEFAULT' for c in cols) + ')' for r in chunk) + ';\n')
        if ident:
            parts.append('SET IDENTITY_INSERT dbo.%s OFF;\n' % table)
    parts.append("""
DECLARE @sql NVARCHAR(MAX) = N'';
SELECT @sql += N'ALTER TABLE ' + QUOTENAME(s.name) + N'.' + QUOTENAME(t.name) + N' WITH CHECK CHECK CONSTRAINT ALL;' + CHAR(10)
FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id;
EXEC sp_executesql @sql;
COMMIT TRANSACTION;
PRINT N'Đã nạp dữ liệu thực tế.';
""")
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('-- SINH TỰ ĐỘNG bởi database/tools/gen_seed_realistic.py — đừng sửa tay.\n')
        f.write('-- XOÁ SẠCH dữ liệu mọi bảng rồi nạp dữ liệu mô phỏng 28/09/2026 → 12/12/2026. Chỉ chạy trên DB dev.\n')
        f.write(''.join(parts))


if __name__ == '__main__':
    run()
    custom_data()
    card_flips()
    finalize()
    write_sql()
    inv = TABLES['invoices']
    print('invoices', len(inv), 'online', sum(1 for i in inv if i['invoice_channel'] == 'online'), 'pos', sum(1 for i in inv if i['invoice_channel'] == 'pos'))
    print(collections.Counter(i['invoice_status'] for i in inv))
    print('movements', len(TABLES['stock_movements']), 'wallet tx', len(TABLES['wallet_transactions']), 'notifications', len(TABLES['notifications']))
    print('stock total', sum(STOCK.values()), 'zero-stock variants', sum(1 for v in STOCK.values() if v == 0))
