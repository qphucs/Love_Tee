#!/usr/bin/env python3
"""
Sinh database/seed_realistic.sql: XOÁ SẠCH dữ liệu cũ rồi nạp dữ liệu demo "như cửa hàng đã chạy thật" từ ngày khai
trương (01/10/2026) đến lúc chạy script. Chỉ dùng cho DB dev / demo.

Theo đúng các luật đang có trong code:
- Bán tại quầy luôn có khách (tên + SĐT), không còn khách lẻ.
- Ca bán hàng chỉ mở trong ca làm đã duyệt (Ca sáng 08–16, Ca chiều 14–22); có đi muộn, về sớm, vắng, chỉnh công.
- Đổi / trả: khách online gửi yêu cầu → admin duyệt → shop nhận hàng mới hoàn tiền; tại quầy nhân viên gửi yêu cầu
  → admin duyệt → nhân viên bấm Hoàn tất. Hàng lỗi vào sổ kho rồi xuất huỷ ngay. Hạn 7 ngày.
- Huỷ đơn đã trả tiền: hoàn về ví, hoặc về tài khoản ngân hàng đã xác minh (phiếu LTHT chờ admin chuyển).
- Giữ nguyên 5 giao dịch SePay thật ngày 17/12/2026 (2 lệnh nạp ví + 3 đơn online của cus1).

Cách làm: mô phỏng theo thời gian (hàng đợi sự kiện). Mỗi sự kiện ghi sổ kho (stock_movements) và sổ ví
(wallet_transactions) theo đúng thứ tự thời gian nên tồn kho = tổng sổ kho, số dư ví = tổng sổ ví.

Ảnh sản phẩm: image/san-pham/** (đã đặt tên lại) được chép vào backend/uploads/products/san-pham/** khi chạy script.

Chạy:  python database/tools/gen_seed_realistic.py   ->  database/seed_realistic.sql (+ chép ảnh)
Nạp:   sqlcmd -S localhost -U sa -P ... -C -I -d CouplesClothingDB_Reviewed -f 65001 -i database/seed_realistic.sql
"""
import collections
import datetime as dt
import heapq
import itertools
import json
import math
import os
import random
import shutil
import subprocess

R = random.Random(20261218)
D = dt.datetime
PROJECT_START = D(2026, 9, 28, 9, 0)
OPENING = D(2026, 10, 1, 8, 0)
NOW = dt.datetime.now().replace(microsecond=0)
DEMO_HASH = '$2a$10$BKn17iswV8XnaQjow0.lP.AQPAuz/LGhBcK8PItScdwbxIkxCcSGK'  # 123456
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'database', 'seed_realistic.sql')
IMAGE_SRC = os.path.join(ROOT, 'image', 'san-pham')
IMAGE_DST = os.path.join(ROOT, 'backend', 'uploads', 'products', 'san-pham')
IMG_URL = '/uploads/products/san-pham/'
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
    return "N'%s'" % str(v).replace("'", "''")


def money(v):
    return float(round(v))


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
    out = ''.join(c if c.isalnum() else '-' for c in out).strip('-')
    while '--' in out:
        out = out.replace('--', '-')
    return out


def work_time(t):
    """Đưa thời điểm vào giờ làm việc của shop (08:30–22:00)."""
    if t.hour < 8 or (t.hour == 8 and t.minute < 30):
        return at(t, 8, 30 + rnd(0, 25), rnd(0, 59))
    if t.hour >= 22:
        n = t + sh(days=1)
        return at(n, 8, 30 + rnd(0, 25), rnd(0, 59))
    return t


def sql_scalar(query):
    try:
        res = subprocess.run(['sqlcmd', '-S', 'localhost', '-U', 'sa', '-P', '123456', '-C', '-d', 'CouplesClothingDB_Reviewed',
                              '-h', '-1', '-W', '-f', '65001', '-Q', 'SET NOCOUNT ON; ' + query],
                             capture_output=True, timeout=30)
        return res.stdout.decode('utf-8', 'replace').strip()
    except Exception:
        return ''


def fetch_hash(email, default):
    h = sql_scalar("SELECT password_hash FROM accounts WHERE email='%s'" % email)
    return h if h.startswith('$2') else default


def vnd(n):
    return '{:,.0f}'.format(n).replace(',', '.') + ' ₫'


def mask(number):
    return '****' + number[-4:]


# ---------------------------------------------------------------------------------------------- tài khoản nhân sự
ADMIN, MANAGER, OWNER, POS1, POS2, POS3, POS4 = 1, 2, 3, 4, 5, 6, 7
OWNER_EMAIL = 'vu2134764@gmail.com'
OWNER_HASH = fetch_hash(OWNER_EMAIL, DEMO_HASH)
ADMINS = [ADMIN, MANAGER, OWNER]

# staff_id = account_id; lương / giờ chỉ cho nhân viên bán hàng
STAFF = [
    (ADMIN, 'admin@lovetee.com', 'admin', 'NV001', 'Nguyễn Hoàng Long', '0999999990', 'Quản trị viên', DEMO_HASH, None),
    (MANAGER, 'manager@lovetee.com', 'admin', 'MGR001', 'Trần Quản Lý', '0999999991', 'Quản lý cửa hàng', DEMO_HASH, None),
    (OWNER, OWNER_EMAIL, 'admin', 'NV003', 'Vũ Quang Phúc', '0399182294', 'Chủ cửa hàng', OWNER_HASH, None),
    (POS1, 'pos1@lovetee.com', 'staff', 'POS001', 'Lê Thu Ngân', '0999999992', 'Thu ngân (toàn thời gian)', DEMO_HASH, 28000),
    (POS2, 'pos2@lovetee.com', 'staff', 'POS002', 'Trịnh Văn Bán', '0999999993', 'Nhân viên bán hàng (toàn thời gian)', DEMO_HASH, 27000),
    (POS3, 'pos3@lovetee.com', 'staff', 'POS003', 'Phạm Ngọc Hân', '0999999994', 'Nhân viên bán hàng (bán thời gian)', DEMO_HASH, 25000),
    (POS4, 'pos4@lovetee.com', 'staff', 'POS004', 'Đỗ Minh Quân', '0999999995', 'Nhân viên bán hàng (bán thời gian)', DEMO_HASH, 25000),
]
STAFF_NAME = {}
for acc, email, role, code, name, phone, pos, pw, wage in STAFF:
    add('accounts', account_id=acc, email=email, password_hash=pw, role=role, status='active',
        created_at=PROJECT_START, updated_at=PROJECT_START)
    add('staff_profiles', staff_id=acc, account_id=acc, staff_code=code, full_name=name, phone=phone, position_name=pos,
        is_active=True, created_at=PROJECT_START, hourly_wage=money(wage) if wage else None)
    STAFF_NAME[acc] = name
COUNTER['accounts'] = len(STAFF)
COUNTER['staff_profiles'] = len(STAFF)
SELLERS = [POS1, POS2, POS3, POS4]

# ---------------------------------------------------------------------------------------------- cài đặt cửa hàng
# tài khoản nhận tiền: lấy từ DB hiện tại (tài khoản SePay thật của shop), chưa có thì dùng số giả
_bank = sql_scalar("SELECT CONCAT(bank_code, '|', bank_name, '|', bank_account_number, '|', bank_account_holder) FROM store_settings")
BANK_CODE, BANK_NAME, BANK_NUMBER, BANK_HOLDER = (_bank.split('|') if _bank.count('|') == 3 and _bank.split('|')[2]
                                                  else ['MB', 'MBBank', '9999000011112', 'LOVETEE TAI KHOAN TEST'])
add('store_settings', store_settings_id=1, store_name='LoveTee Flagship Store', phone='0399182294', email='lovetee.shop@gmail.com',
    address='123 Cầu Giấy, Hà Nội', receipt_footer='Cảm ơn quý khách. Hẹn gặp lại!', updated_at=D(2026, 10, 1, 8, 0),
    updated_by_account_id=OWNER, bank_code=BANK_CODE, bank_name=BANK_NAME, bank_account_number=BANK_NUMBER,
    bank_account_holder=BANK_HOLDER)
for i, (key, name, fee) in enumerate([('print_text', 'In chữ', 30000), ('print_image', 'In hình', 50000),
                                      ('print_text_image', 'In hình + chữ', 60000), ('embroidery_text', 'Thêu chữ', 80000),
                                      ('surcharge_back_center', 'Phụ thu in mặt lưng', 10000)], 1):
    add('custom_fee_rules', rule_id=i, rule_key=key, rule_name=name, fee_amount=money(fee), is_active=True, updated_at=D(2026, 9, 30, 10, 0))
COUNTER['custom_fee_rules'] = 5

# ---------------------------------------------------------------------------------------------- danh mục, màu, size
CATS = [
    (1, 'Áo thun', 'ao-thun', 'ao-thun/ao-thun-kem-truoc.webp'),
    (2, 'Áo hoodie', 'ao-hoodie', 'hoodie/hoodie-hong-dat-truoc.webp'),
    (3, 'Áo sweater', 'ao-sweater', 'sweater/sweater-tim-lavender-truoc.webp'),
    (4, 'Áo in theo yêu cầu', 'ao-in-theo-yeu-cau', 'ao-thun/ao-thun-kem-sau.webp'),
    (5, 'Quà tặng', 'qua-tang', 'qua-tang/qua-tang-gau-bong-nau.webp'),
]
for cid, name, sl, img in CATS:
    add('categories', category_id=cid, category_name=name, slug=sl, is_active=True, image_url=IMG_URL + img,
        created_at=D(2026, 9, 29, 10, 0), updated_at=D(2026, 9, 29, 10, 0))
COUNTER['categories'] = len(CATS)

# tên màu, mã màu (lấy từ ảnh), tên file ảnh
COLORS = [
    ('Kem', '#E5DBC5', 'kem'), ('Đen', '#1E1E1E', 'den'), ('Hồng phấn', '#E6A0AD', 'hong-phan'), ('Xám', '#A6A5A4', 'xam'),
    ('Đỏ mận', '#6D1D2D', 'do-man'), ('Tím lavender', '#B9A7D5', 'tim-lavender'), ('Xanh baby', '#A3C3DF', 'xanh-baby'),
    ('Xanh mint', '#A7D1BB', 'xanh-mint'), ('Vàng bơ', '#E9DDB3', 'vang-bo'), ('Xám than', '#3B3C40', 'xam-than'),
    ('Xanh khói', '#8A9DB1', 'xanh-khoi'), ('Hồng đất', '#D1A4A3', 'hong-dat'), ('Nâu mocha', '#745C4E', 'nau-mocha'),
    ('Be yến mạch', '#D6C9B7', 'be-yen-mach'), ('Xanh sage', '#9DA893', 'xanh-sage'), ('Xám nhạt', '#D2D2D2', 'xam-nhat'),
    ('Nâu', '#8B5A2B', 'nau'),
]
COLOR = {}
COLOR_FILE = {}
for i, (name, hx, f) in enumerate(COLORS, 1):
    add('product_colors', color_id=i, color_name=name, hex_code=hx, display_order=i, is_active=True,
        created_at=D(2026, 9, 29, 10, 0), updated_at=D(2026, 9, 29, 10, 0))
    COLOR[name] = i
    COLOR_FILE[name] = f
COUNTER['product_colors'] = len(COLORS)
SIZES = ['S', 'M', 'L', 'XL']
for i, s in enumerate(SIZES + ['XXL', 'Free'], 1):
    add('product_sizes', size_id=i, size_name=s, display_order=i, is_active=(s != 'XXL'),
        created_at=D(2026, 9, 29, 10, 0), updated_at=D(2026, 9, 29, 10, 0))
COUNTER['product_sizes'] = 6

TEE = ['Kem', 'Đen', 'Hồng phấn', 'Xám', 'Đỏ mận', 'Tím lavender', 'Xanh baby', 'Xanh mint']
HOODIE = ['Hồng đất', 'Đen', 'Vàng bơ', 'Xám than', 'Xanh khói', 'Tím lavender', 'Nâu mocha', 'Be yến mạch', 'Xanh sage']
SWEATER = ['Tím lavender', 'Xám nhạt', 'Vàng bơ', 'Xám than', 'Xanh khói', 'Hồng đất', 'Nâu mocha', 'Be yến mạch', 'Xanh sage']
# id, danh mục, tên, giá, giá vốn, màu, mô tả, cho in theo yêu cầu, giá cặp, nhà cung cấp, độ phổ biến, thư mục ảnh, cân nặng (g)
PRODUCTS = [
    (1, 1, 'Áo thun LoveTee Heart', 270000, 98000, TEE,
     'Áo thun cotton 100% 250gsm form oversize, in lụa trái tim LoveTee ở ngực. 8 màu, mua lẻ hoặc mua theo cặp để được giá ưu đãi.',
     False, 498000, 'Xưởng may Minh Phát', 30, 'ao-thun', 230),
    (2, 2, 'Áo hoodie LoveTee Heart', 459000, 185000, HOODIE,
     'Hoodie nỉ bông 380gsm, mũ hai lớp, túi trước, in trái tim LoveTee to trước ngực. Ấm, dày dặn, hợp mặc đôi mùa đông.',
     False, 858000, 'Công ty TNHH Dệt may Hà Thành', 16, 'hoodie', 620),
    (3, 3, 'Áo sweater LoveTee Heart', 389000, 152000, SWEATER,
     'Sweater nỉ da cá 320gsm cổ tròn, in trái tim LoveTee. Mặc một mình hoặc khoác ngoài áo thun đều đẹp.',
     False, 718000, 'Công ty TNHH Dệt may Hà Thành', 15, 'sweater', 480),
    (4, 4, 'Áo thun trơn in tên theo yêu cầu', 199000, 80000, TEE,
     'Áo thun trơn cotton 250gsm để in chữ, in hình hoặc thêu theo thiết kế của bạn. Giá chưa gồm phí in / thêu.',
     True, None, 'Xưởng in ThanhArt', 10, 'ao-thun', 230),
]
GIFT_PID = 5

PRODUCT = {}
VARIANT = {}
for pid, cat, name, price, cost, colors, desc, custom, pair, supplier, pop, kind, weight in PRODUCTS:
    created = D(2026, 9, 29, 14, 0) + sh(minutes=pid * 7)
    add('products', product_id=pid, category_id=cat, product_name=name, slug=slug(name), description=desc, price_base=money(price),
        allow_customization=custom, is_active=True, created_at=created, updated_at=created, allow_pair=bool(pair),
        pair_price=money(pair) if pair else None, is_gift=False)
    PRODUCT[pid] = dict(id=pid, name=name, price=price, cost=cost, colors=colors, supplier=supplier, pop=pop, variants=[],
                        pair=pair, kind=kind, weight=weight)
add('products', product_id=GIFT_PID, category_id=5, product_name='Gấu bông LoveTee', slug='gau-bong-lovetee',
    description='Gấu bông nâu 30cm thêu logo LoveTee ở chân. Quà tặng kèm voucher, gắp gấu và quà mốc kỷ niệm, không bán lẻ.',
    price_base=0.0, allow_customization=False, is_active=True, created_at=D(2026, 9, 29, 16, 0), updated_at=D(2026, 9, 29, 16, 0),
    allow_pair=False, is_gift=True)
COUNTER['products'] = GIFT_PID

# ảnh: áo in sẵn có mặt trước + mặt sau mỗi màu; áo trơn dùng ảnh mặt sau (áo trơn); quà 1 ảnh
_img = 0
for pid, p in PRODUCT.items():
    order = 1
    for ci, color in enumerate(p['colors']):
        sides = ('sau',) if pid == 4 else ('truoc', 'sau')
        for side in sides:
            _img += 1
            add('product_images', image_id=_img, product_id=pid,
                image_url='%s%s/%s-%s-%s.webp' % (IMG_URL, p['kind'], p['kind'], COLOR_FILE[color], side),
                is_thumbnail=(ci == 0 and side == sides[0]), display_order=order, is_active=True, color_id=COLOR[color])
            order += 1
_img += 1
add('product_images', image_id=_img, product_id=GIFT_PID, image_url=IMG_URL + 'qua-tang/qua-tang-gau-bong-nau.webp', is_thumbnail=True,
    display_order=1, is_active=True, color_id=COLOR['Nâu'])
COUNTER['product_images'] = _img

_v = 0
for pid, p in PRODUCT.items():
    for color in p['colors']:
        for size in SIZES:
            _v += 1
            sku = 'SP%06d-%s-%s' % (pid, slug(color).upper().replace('-', ''), size)
            w = p['weight'] + {'S': -10, 'M': 0, 'L': 10, 'XL': 20}[size]
            add('product_variants', variant_id=_v, product_id=pid, sku=sku, barcode='893%010d' % (_v * 7919 + 1000), gender='unisex', size=size,
                color=color, weight_g=w, is_active=True, cost_price=money(p['cost']))
            v = dict(id=_v, pid=pid, sku=sku, size=size, color=color, cost=p['cost'], weight=w)
            VARIANT[_v] = v
            p['variants'].append(v)
_v += 1
GIFT_VARIANT = _v
GIFT_SKU = 'SP%06d-NAU-FREE' % GIFT_PID
add('product_variants', variant_id=_v, product_id=GIFT_PID, sku=GIFT_SKU, barcode='893%010d' % (_v * 7919 + 1000), gender='unisex',
    size='Free', color='Nâu', weight_g=250, is_active=True, cost_price=money(45000))
VARIANT[_v] = dict(id=_v, pid=GIFT_PID, sku=GIFT_SKU, size='Free', color='Nâu', cost=45000, weight=250)
COUNTER['product_variants'] = _v

# ---------------------------------------------------------------------------------------------- khuyến mãi
PROMOS = [
    (1, 'Khai trương LoveTee – giảm 15%', 15, D(2026, 10, 1, 0, 0), D(2026, 10, 16, 0, 0), [1, 4]),
    (2, 'Săn sale 11.11', 20, D(2026, 11, 10, 0, 0), D(2026, 11, 12, 0, 0), [1, 2, 3]),
    (3, 'Sale 12.12 – hoodie & sweater', 12, D(2026, 12, 12, 0, 0), D(2026, 12, 13, 0, 0), [2, 3]),
    (4, 'Giáng sinh ấm áp – hoodie giảm 10%', 10, D(2026, 12, 15, 0, 0), D(2026, 12, 26, 0, 0), [2]),
]
for pr_id, name, pct, a, b, prods in PROMOS:
    add('promotions', promotion_id=pr_id, promotion_name=name, discount_percent=pct, starts_at=a, ends_at=b, is_active=True,
        created_at=a - sh(days=2), updated_at=a - sh(days=2), created_by_account_id=OWNER)
    for p in prods:
        add('promotion_products', promotion_id=pr_id, product_id=p)
COUNTER['promotions'] = len(PROMOS)


def on_promo(pid, t):
    return any(pid in prods and a <= t < b for _, _, _, a, b, prods in PROMOS)


def price_of(pid, t):
    base = PRODUCT[pid]['price']
    for pr_id, name, pct, a, b, prods in PROMOS:
        if pid in prods and a <= t < b:
            return int(round(base * (100 - pct) / 100 / 1000.0)) * 1000, base
    return base, None


# ---------------------------------------------------------------------------------------------- voucher & mốc
VOUCHERS = {}


def voucher(code, title, typ, value, min_inv, max_disc, limit, couple_only, start, end, public, channel, first=False, active=True,
            gift_variant=None, gift_qty=None):
    vid = nid('vouchers')
    row = add('vouchers', voucher_id=vid, code=code, title=title, discount_type=typ, discount_value=money(value), min_invoice_value=money(min_inv),
              max_discount_amount=money(max_disc) if max_disc is not None else None, usage_limit=limit, used_count=0, is_couple_only=couple_only,
              start_date=start, end_date=end, is_active=active, is_public=public, channel=channel, first_order_only=first,
              gift_variant_id=gift_variant, gift_quantity=gift_qty)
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
voucher('TANGGAU', 'Tặng gấu bông LoveTee cho đơn từ 800k', 'gift', 0, 800000, None, 150, False, D(2026, 11, 20), EOY, True, 'all',
        gift_variant=GIFT_VARIANT, gift_qty=1)

for i, (name, days, rtype, vcode, desc, pts) in enumerate([
        ('100 ngày yêu', 100, 'voucher', 'LOVE100', 'Kỷ niệm 100 ngày bên nhau', None),
        ('200 ngày bên nhau', 200, 'points', None, 'Cộng 200 điểm chung cho cặp đôi', 200),
        ('1 năm yêu nhau', 365, 'voucher', 'LOVE365', 'Tròn một năm yêu nhau', None),
        ('500 ngày yêu', 500, 'voucher', 'LOVE500', 'Nửa chặng đường nghìn ngày', None),
        ('2 năm - quà tặng', 730, 'gift', None, 'Shop tặng gấu bông LoveTee', None),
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

# email, tên, giới tính, tỉnh, ngày đăng ký (offset ngày từ 1/10), cặp (nhóm), mã, SĐT
CUSTOMERS = [
    ('cus1@gmail.com', 'Nguyễn Trọng Anh', 'male', HN, 1, 'A', 'CUS001', '0901234567'),
    ('cus2@gmail.com', 'Phạm Thu Hiền', 'female', HN, 1, 'A', 'CUS002', '0901234568'),
    ('love.minh@lovetee.demo', 'Đặng Văn Minh', 'male', HN, 3, None, 'CUSLOVE01', '0966100001'),
    ('love.lan@lovetee.demo', 'Ngô Thị Lan', 'female', HN, 3, None, 'CUSLOVE02', '0966100002'),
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

LOVE_ID_ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
FIXED_LOVE = {'CUSLOVE01': 'LT-MNH226', 'CUSLOVE02': 'LT-NGA226', 'CUSLOVE03': 'LT-KHA226', 'CUSLOVE04': 'LT-TUA226', 'CUSLOVE05': 'LT-VYY226'}
used_love = set(FIXED_LOVE.values())


def new_love_id():
    while True:
        c = 'LT-' + ''.join(R.choice(LOVE_ID_ALPHA) for _ in range(6))
        if c not in used_love:
            used_love.add(c)
            return c


LAST = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý']
MID = {'male': ['Văn', 'Hữu', 'Đức', 'Minh', 'Quang'], 'female': ['Thị', 'Ngọc', 'Thu', 'Khánh', 'Bảo']}
FIRST = {'male': ['An', 'Bình', 'Dũng', 'Khang', 'Phúc', 'Quân', 'Sơn', 'Tú', 'Hải', 'Kiệt', 'Lâm', 'Phong', 'Vinh', 'Giang', 'Đức'],
         'female': ['Châu', 'Hạnh', 'Linh', 'Mai', 'Nhi', 'Trang', 'Uyên', 'Yến', 'Hương', 'Nga', 'Oanh', 'Quỳnh', 'Thảo', 'Xuân', 'Ý']}
used_phone = set(s[5] for s in STAFF)


def random_person():
    gender = R.choice(['male', 'female'])
    return gender, ' '.join([R.choice(LAST), R.choice(MID[gender]), R.choice(FIRST[gender])])


def new_phone():
    while True:
        phone = R.choice(['09', '03', '08', '07']) + '%08d' % rnd(10000000, 99999999)
        if phone not in used_phone:
            used_phone.add(phone)
            return phone


def make_extra_customers(n):
    """Khách có tài khoản sinh thêm (tên, email, SĐT, tỉnh ngẫu nhiên)."""
    used = set(e for e, *_ in CUSTOMERS)
    rows = []
    while len(rows) < n:
        gender, name = random_person()
        email = '%s%d@gmail.com' % (slug(name).replace('-', '.'), rnd(10, 99))
        if email in used:
            continue
        used.add(email)
        rows.append((email, name, gender, R.choice(list(WARDS.keys())), rnd(1, 70), None, None, None))
    return rows


CUST = {}  # customer_id -> dict
BY_GROUP = collections.defaultdict(list)
BY_EMAIL = {}
ACC = COUNTER['accounts']
CID = 0
for email, name, gender, prov, off, group, code, phone in list(CUSTOMERS) + make_extra_customers(2 * len(CUSTOMERS)):
    CID += 1
    ACC += 1
    if phone is None:
        phone = new_phone()
    used_phone.add(phone)
    create = at(OPENING + sh(days=off), rnd(8, 22), rnd(0, 59), rnd(0, 59))
    if create > NOW - sh(days=2):
        create = NOW - sh(days=2, hours=rnd(1, 20))
    code = code or ('CUS%06d' % CID)
    love = FIXED_LOVE.get(code) or new_love_id()
    add('accounts', account_id=ACC, email=email, password_hash=DEMO_HASH, role='customer', status='active', created_at=create, updated_at=create)
    dob = dt.date(rnd(1994, 2004), rnd(1, 12), rnd(1, 28))
    add('customer_profiles', customer_id=CID, account_id=ACC, customer_code=code, full_name=name, phone=phone, email=email, gender=gender,
        dob=dob, total_points=0, status='active', created_at=create, updated_at=create, love_id=love, wallet_balance=0.0)
    CUST[CID] = dict(id=CID, account=ACC, name=name, gender=gender, phone=phone, prov=prov, created=create, group=group, wallet=0, orders=0,
                     email=email, addr=None, couple=None, first_order=True, used_codes=set(), love=love, topup_user=R.random() < 0.5,
                     bank=None)
    BY_EMAIL[email] = CUST[CID]
    if group:
        BY_GROUP[group].append(CID)
COUNTER['accounts'] = ACC
COUNTER['customer_profiles'] = CID
CUSTOMER_LIST = list(CUST.values())
POS_ONLY = []  # khách mua tại quầy, không có tài khoản (vẫn có tên + SĐT)


def new_pos_customer(t):
    gender, name = random_person()
    cid = nid('customer_profiles')
    c = dict(id=cid, account=None, name=name, gender=gender, phone=new_phone(), prov=HN, created=t, group=None, wallet=0, orders=0,
             email=None, addr=None, couple=None, first_order=False, used_codes=set(), love=None, bank=None)
    add('customer_profiles', customer_id=cid, account_id=None, customer_code='CUS%06d' % cid, full_name=name, phone=c['phone'], email=None,
        gender=gender, total_points=0, status='active', created_at=t, updated_at=t, love_id=None, wallet_balance=0.0)
    CUST[cid] = c
    POS_ONLY.append(c)
    return c


def add_address(c, ward, street, default, label, label_name, created):
    prov = c['prov']
    add('customer_addresses', address_id=nid('customer_addresses'), customer_id=c['id'], recipient_name=c['name'], phone=c['phone'],
        ward_code='%05d' % rnd(100, 33999), street_address=street, is_default=default, created_at=created, province_code=PROVINCES[prov][0],
        province_name=prov, ward_name=ward, label=label, label_name=label_name, is_active=True, updated_at=created)
    return dict(name=c['name'], phone=c['phone'], text='%s, %s, %s' % (street, ward, prov), prov=prov)


for c in CUSTOMER_LIST:
    t0 = c['created'] + sh(minutes=rnd(2, 40))
    if c['email'] == 'cus1@gmail.com':
        c['addr'] = add_address(c, 'Phường Đống Đa', '34 Tây Sơn', True, 'home', 'Nhà riêng', t0)
        c['addr2'] = add_address(c, 'Phường Long Biên', '71 Nguyễn Văn Cừ', False, 'office', 'Văn phòng', t0 + sh(days=3))
        continue
    ward, street = R.choice(WARDS[c['prov']])
    c['addr'] = add_address(c, ward, street, True, 'home', 'Nhà riêng', t0)
    if R.random() < 0.25:
        ward2, street2 = R.choice(WARDS[c['prov']])
        add_address(c, ward2, street2, False, 'office', 'Văn phòng', t0 + sh(days=rnd(3, 20)))

BANKS = [('VCB', 'Vietcombank'), ('TCB', 'Techcombank'), ('MB', 'MBBank'), ('ACB', 'ACB'), ('BIDV', 'BIDV'), ('VPB', 'VPBank')]


def bank_account(c, t):
    """Tài khoản ngân hàng đã xác minh của khách (tạo một lần, trước thời điểm t)."""
    if c['bank'] is None:
        bank = R.choice(BANKS)
        created = max(c['created'] + sh(minutes=30), t - sh(days=rnd(1, 6)))
        created = min(created, t - sh(minutes=20))
        num = ''.join(str(rnd(0, 9)) for _ in range(rnd(10, 13)))
        holder = slug(c['name']).upper().replace('-', ' ')
        baid = nid('customer_bank_accounts')
        add('customer_bank_accounts', bank_account_id=baid, customer_id=c['id'], bank_code=bank[0], bank_name=bank[1], account_number=num,
            account_holder=holder, is_default=True, status='verified', is_active=True, verified_at=created + sh(minutes=10),
            created_at=created, updated_at=created + sh(minutes=10))
        c['bank'] = dict(id=baid, code=bank[0], name=bank[1], number=num, holder=holder)
    return c['bank']


# ---------------------------------------------------------------------------------------------- cặp đôi
COUPLES = {}
COUPLE_INFO = {}
EARLY_NOTES = []
# paired_at = ngày bắt đầu yêu mà cặp khai trong app (Love Day đếm ngày từ đây); Tuấn & Vy: còn 1 ngày tới mốc 100
PAIR_DATES = {'A': D(2023, 1, 1, 20, 15, 30), 'C': (NOW - sh(days=99)).replace(hour=19, minute=45, second=30),
              'D': D(2026, 8, 24, 22, 15, 41), 'E': D(2026, 10, 2, 18, 30, 9)}
CNAME = {'A': 'Anh & Hiền', 'C': 'Tuấn & Vy', 'D': 'Nam & Linh', 'E': 'Tùng & Khánh Linh'}
for g, (m, f) in BY_GROUP.items():
    a, b = CUST[m], CUST[f]
    cpid = nid('couples')
    paired = PAIR_DATES[g]
    made = max(a['created'], b['created']) + sh(minutes=rnd(20, 240))
    accepted = made + sh(minutes=rnd(3, 40))
    row = add('couples', couple_id=cpid, owner_customer_id=m, partner_customer_id=f, couple_name=CNAME[g], anniversary_date=paired.date(),
              shared_points=0, status='active', created_at=made, updated_at=accepted, invited_phone=b['phone'], invited_customer_id=f,
              invite_expires_at=made + sh(days=7), paired_at=paired)
    a['couple'] = b['couple'] = cpid
    a['couple_since'] = b['couple_since'] = accepted
    COUPLE_INFO[g] = dict(id=cpid, row=row, made=accepted, owner=m, partner=f)
    COUPLES[g] = cpid
# Minh vừa mời Lan bằng ID LoveTee (đang chờ), Bảo mời Phương bị từ chối
minh, lan = BY_EMAIL['love.minh@lovetee.demo'], BY_EMAIL['love.lan@lovetee.demo']
inv_t = NOW - sh(days=1, hours=2)
add('couples', couple_id=nid('couples'), owner_customer_id=minh['id'], partner_customer_id=None, couple_name='Minh & Lan',
    anniversary_date=inv_t.date(), shared_points=0, status='pending', created_at=inv_t, updated_at=inv_t,
    invited_phone=None, invited_customer_id=lan['id'], invite_expires_at=inv_t + sh(days=7))
EARLY_NOTES.append(dict(account=lan['account'], type='system', title='Bạn có lời mời ghép đôi',
                        content='Đặng Văn Minh mời bạn cùng tạo cặp đôi "Minh & Lan" trên LoveTee. Lời mời có hiệu lực 7 ngày.',
                        ref=None, rid=None, t=inv_t))
bao, phuong = BY_EMAIL['giabao.ly@gmail.com'], BY_EMAIL['phuong.truongmai@gmail.com']
add('couples', couple_id=nid('couples'), owner_customer_id=bao['id'], partner_customer_id=None, couple_name='Bảo & Phương',
    anniversary_date=dt.date(2025, 2, 14), shared_points=0, status='declined', created_at=D(2026, 11, 20, 10, 5), updated_at=D(2026, 11, 20, 18, 40),
    invited_phone=phuong['phone'], invited_customer_id=phuong['id'], invite_expires_at=D(2026, 11, 27, 10, 5))
MS = {100: 'LOVE100', 365: 'LOVE365', 500: 'LOVE500', 1000: 'LOVE1000'}
MS_ID = {100: 1, 200: 2, 365: 3, 500: 4, 730: 5, 1000: 6}
MS_NAME = {100: '100 ngày yêu', 200: '200 ngày bên nhau', 365: '1 năm yêu nhau', 500: '500 ngày yêu', 730: '2 năm - quà tặng', 1000: '1000 ngày yêu'}
CLAIMED = {'A': [100, 200, 730], 'C': [], 'D': [100], 'E': []}
GIFT_HANDOUTS = []  # quà hiện vật mốc 730 đã trao: xuất kho gấu bông
for g, info in COUPLE_INFO.items():
    paired = PAIR_DATES[g]
    owner, partner = CUST[info['owner']], CUST[info['partner']]
    for days in (100, 200, 365, 500, 730, 1000):
        reached = paired + sh(days=days)
        if reached > NOW:
            continue
        rid = nid('couple_milestone_rewards')
        row = dict(reward_id=rid, couple_id=info['id'], milestone_id=MS_ID[days], achieved_at=reached, status='achieved')
        if days in CLAIMED[g]:
            claimed = max(reached, info['made']) + sh(hours=rnd(1, 30), minutes=rnd(0, 59))
            row.update(status='claimed', claimed_at=claimed)
            if days in MS:
                end = claimed + sh(days=30)
                cvid = nid('customer_vouchers')
                add('customer_vouchers', customer_voucher_id=cvid, customer_id=owner['id'], couple_id=info['id'], voucher_id=VOUCHERS[MS[days]]['id'],
                    milestone_id=MS_ID[days], assigned_at=claimed, expires_at=end, status='available' if end > NOW else 'expired')
                row['customer_voucher_id'] = cvid
            elif days == 200:
                add('couple_point_logs', log_id=nid('couple_point_logs'), couple_id=info['id'], points_change=200, reason='Quà mốc %s' % MS_NAME[days],
                    created_at=claimed)
                info['row']['shared_points'] += 200
            elif days == 730:
                row['fulfilled_at'] = claimed + sh(days=2)
                GIFT_HANDOUTS.append(claimed + sh(days=2))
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
for g, pids in (('A', [1, 2]), ('C', [2, 3]), ('D', [1, 4]), ('E', [3])):
    for p in pids:
        m = BY_GROUP[g][R.randint(0, 1)]
        add('couple_wishlists', wishlist_id=nid('couple_wishlists'), couple_id=COUPLES[g], product_id=p, added_by_customer_id=m,
            note=R.choice(['Mua tặng kỷ niệm', 'Mẫu này đẹp quá', None, 'Chờ sale rồi mua']),
            created_at=min(COUPLE_INFO[g]['made'] + sh(days=rnd(1, 20)), NOW - sh(hours=3)))

# ---------------------------------------------------------------------------------------------- tồn kho / sổ kho
STOCK = {v: 0 for v in VARIANT}
RESERVED = {v: 0 for v in VARIANT}
LAST_MOVE = {}


def mv(vid, delta, typ, reason, t, actor, invoice=None, doc=None, unit_cost=None):
    STOCK[vid] += delta
    assert STOCK[vid] >= 0, (vid, typ, t)
    LAST_MOVE[vid] = t
    add('stock_movements', movement_id=nid('stock_movements'), variant_id=vid, change_qty=delta, qty_after=STOCK[vid], type=typ, reason=reason[:255],
        invoice_id=invoice, created_by_account_id=actor, created_at=t, document_id=doc, unit_cost=money(unit_cost) if unit_cost is not None else None)


def avail(vid):
    return STOCK[vid] - RESERVED[vid]


def stock_document(kind, supplier, note, t, actor, lines, declared=None):
    """lines: [(vid, qty, unit_cost)] ; qty có dấu cho adjust."""
    did = nid('stock_documents')
    total = sum(abs(q_) for _, q_, _ in lines)
    add('stock_documents', document_id=did, document_type=kind, supplier_name=supplier, note=note, created_by_account_id=actor, created_at=t,
        declared_quantity=declared if declared is not None else (total if kind == 'import' else None))
    for vid, qty, cost in lines:
        if kind == 'import':
            mv(vid, qty, 'import', 'Nhập hàng ' + (supplier or ''), t, actor, doc=did, unit_cost=cost)
        elif kind == 'export':
            mv(vid, -qty, 'export', note, t, actor, doc=did)
        elif kind == 'dispose':
            mv(vid, -qty, 'dispose', note, t, actor, doc=did)
        else:
            mv(vid, qty, 'adjust', note, t, actor, doc=did)
    return did


def pop_of(pid, t):
    p = PRODUCT[pid]['pop']
    if pid in (2, 3):  # hoodie / sweater bán chạy dần khi trời lạnh
        p *= {10: 0.6, 11: 1.0, 12: 1.7}.get(t.month, 1.0)
    return p


def opening_import(t):
    by_supplier = collections.defaultdict(list)
    for p in PRODUCT.values():
        for v in p['variants']:
            base = 34 if p['pop'] >= 25 else (24 if p['pop'] >= 12 else 18)
            if v['size'] in ('S', 'XL'):
                base = int(base * 0.6)
            by_supplier[p['supplier']].append((v['id'], base + rnd(-3, 5), v['cost']))
    for supplier, lines in by_supplier.items():
        stock_document('import', supplier, 'Nhập kho đầu kỳ trước ngày khai trương', t + sh(minutes=rnd(0, 90)), OWNER, lines)
    stock_document('import', 'Xưởng thú bông Bông Xinh', 'Nhập gấu bông làm quà tặng', t + sh(hours=2), OWNER, [(GIFT_VARIANT, 80, 45000)])


def restock_check(t):
    low = collections.defaultdict(list)
    for p in PRODUCT.values():
        for v in p['variants']:
            if avail(v['id']) <= 5:
                qty = (40 if p['pop'] >= 25 else 30) if v['size'] in ('M', 'L') else 20
                if v['pid'] in (2, 3) and t.month == 12:
                    qty += 10
                low[p['supplier']].append((v['id'], qty + rnd(-3, 5), v['cost']))
    for supplier, lines in low.items():
        stock_document('import', supplier, 'Bổ sung hàng sắp hết', t + sh(minutes=rnd(0, 40)), R.choice([OWNER, MANAGER]), lines)
    if avail(GIFT_VARIANT) <= 10:
        stock_document('import', 'Xưởng thú bông Bông Xinh', 'Bổ sung gấu bông quà tặng', t + sh(minutes=rnd(0, 40)), MANAGER, [(GIFT_VARIANT, 60, 45000)])


# ---------------------------------------------------------------------------------------------- ví, thông báo, phiếu hoàn
def wal(cid, typ, amount, t, ref_type, ref_id, note, actor):
    c = CUST[cid]
    c['wallet'] += amount
    assert c['wallet'] >= 0, (cid, typ, t, c['wallet'])
    add('wallet_transactions', wallet_transaction_id=nid('wallet_transactions'), customer_id=cid, type=typ, amount=money(amount),
        balance_after=money(c['wallet']), reference_type=ref_type, reference_id=ref_id, note=note, created_by_account_id=actor, created_at=t)


NOTES = list(EARLY_NOTES)


def notify(account, typ, title, content, ref_type, ref_id, t):
    if account:
        NOTES.append(dict(account=account, type=typ, title=title, content=content, ref=ref_type, rid=ref_id, t=t))


def notify_admins(title, content, t, ref_type=None, ref_id=None):
    for a in ADMINS:
        notify(a, 'system', title, content, ref_type, ref_id, t)


USED_REFS = set()


def bank_ref():
    while True:
        r = 'FT26%010d' % rnd(1000000000, 9999999999)
        if r not in USED_REFS:
            USED_REFS.add(r)
            return r


SEPAY_IDS = set()


def sepay_id(t):
    """Mã giao dịch SePay (số tăng dần theo thời gian, nhỏ hơn mã của các giao dịch thật ngày 17/12)."""
    base = 100000000 + int((t - D(2026, 9, 28)).total_seconds() / 1.1)
    while base in SEPAY_IDS:
        base += 1
    SEPAY_IDS.add(base)
    return str(base)


def sepay_content(code):
    return '%s %s %s/%06d' % (code, bank_ref(), 'k9' + ''.join(R.choice('ABCDEFGHJKMNPQRSTUVWXYZ23456789') for _ in range(6)), rnd(100000, 999999))


def refund_slip(inv, amount, method, reason, t, actor, account=None, manual=None, completed=None):
    """Phiếu hoàn tiền LTHT: ví / tiền mặt hoàn tất ngay, chuyển khoản chờ admin chuyển (completed = (thời điểm, người))."""
    rid = nid('invoice_refunds')
    row = dict(refund_id=rid, invoice_id=inv['invoice_id'], customer_id=inv['customer_id'], amount=money(amount), method=method,
               status='pending', reason=reason[:255], created_by_account_id=actor, created_at=t)
    if method in ('wallet', 'cash'):
        row.update(status='completed', processed_by_account_id=actor, completed_at=t)
    if account:
        row.update(bank_account_id=account['id'], bank_code=account['code'], bank_name=account['name'], account_number=account['number'],
                   account_holder=account['holder'])
    if manual:
        row.update(bank_name=manual[0], account_number=manual[1], account_holder=manual[2])
    row = add('invoice_refunds', **row)
    if method == 'bank_transfer':
        push(work_time(t + sh(hours=rnd(2, 26))), finish_bank_refund, row, inv)
    return row


def finish_bank_refund(t, row, inv):
    if row['status'] != 'pending':
        return
    ref = bank_ref()
    actor = R.choice([OWNER, MANAGER])
    row.update(status='completed', transfer_reference=ref, processed_by_account_id=actor, completed_at=t)
    acc = CUST[inv['customer_id']]['account'] if inv['customer_id'] else None
    notify(acc, 'invoice_status', 'Shop đã chuyển tiền hoàn đơn %s' % inv['invoice_code'],
           'Đã chuyển %s về %s %s – mã GD %s' % (vnd(row['amount']), row['bank_name'], mask(row['account_number']), ref),
           'invoice', inv['invoice_id'], t)


# ---------------------------------------------------------------------------------------------- hàng đợi sự kiện
HEAP = []
SEQ = itertools.count()


def push(t, fn, *args):
    heapq.heappush(HEAP, (t, next(SEQ), fn, args))


DAY_INV = collections.Counter()
RESERVED_CODES = {'INV202612170010', 'INV202612170011', 'INV202612170012'}  # 3 đơn SePay thật


def invoice_code(t):
    while True:
        DAY_INV[t.date()] += 1
        code = 'INV%s%04d' % (t.strftime('%Y%m%d'), DAY_INV[t.date()])
        if code not in RESERVED_CODES:
            return code


def history(inv, frm, to, actor, note, t):
    add('invoice_histories', history_id=nid('invoice_histories'), invoice_id=inv['invoice_id'], status_from=frm, status_to=to,
        updated_by_account_id=actor, note=note[:500] if note else None, created_at=t)


CARRIERS = [('GHN', 'Giao Hàng Nhanh', 40), ('GHTK', 'Giao Hàng Tiết Kiệm', 25), ('VTP', 'Viettel Post', 18), ('JNT', 'J&T Express', 9),
            ('SPX', 'SPX Express', 8)]
ZONE_FEE = {'same': 20000, 'region': 30000, 'other': 40000}


def shipping_fee(prov, weight):
    base = ZONE_FEE['same'] if prov == HN else (ZONE_FEE['region'] if PROVINCES[prov][1] == 'B' else ZONE_FEE['other'])
    extra = 0 if weight <= 500 else int(math.ceil((weight - 500) / 500.0)) * 5000
    return base + extra


SIZE_W = {'S': 0.17, 'M': 0.36, 'L': 0.32, 'XL': 0.15}


def pick_variant(pid, qty, avoid=None):
    cands = PRODUCT[pid]['variants']
    for _ in range(14):
        color = R.choice(PRODUCT[pid]['colors'])
        size = R.choices(SIZES, [SIZE_W[s] for s in SIZES])[0]
        v = [x for x in cands if x['color'] == color and x['size'] == size][0]
        need = qty + (avoid.get(v['id'], 0) if avoid else 0)
        if avail(v['id']) >= need:
            return v
    return None


def pair_group():
    return '%08x-%04x-4%03x-8%03x-%012x' % (R.getrandbits(32), R.getrandbits(16), R.getrandbits(12), R.getrandbits(12), R.getrandbits(48))


def build_lines(t):
    n = R.choices([1, 2, 3], [0.65, 0.27, 0.08])[0]
    keys = list(PRODUCT.keys())
    weights = [pop_of(k, t) for k in keys]
    pids = []
    for _ in range(n):
        pid = R.choices(keys, weights)[0]
        if pid not in pids:
            pids.append(pid)
    lines = []
    taken = collections.Counter()
    for pid in pids:
        p = PRODUCT[pid]
        if p['pair'] and not on_promo(pid, t) and R.random() < 0.35:
            # mua theo cặp: 2 áo cùng mẫu (mỗi áo một size / màu), giá cặp chia đôi
            v1 = pick_variant(pid, 1, taken)
            if v1:
                taken[v1['id']] += 1
            v2 = pick_variant(pid, 1, taken) if v1 else None
            if v1 and v2:
                taken[v2['id']] += 1
                g = pair_group()
                share = p['pair'] // 2
                lines.append(dict(v=v1, qty=1, price=share, orig=p['price'], pair=g))
                lines.append(dict(v=v2, qty=1, price=p['pair'] - share, orig=p['price'], pair=g))
                continue
            if v1:
                taken[v1['id']] -= 1
        qty = 2 if R.random() < 0.10 else 1
        v = pick_variant(pid, qty, taken)
        if v is None:
            continue
        taken[v['id']] += qty
        price, orig = price_of(pid, t)
        lines.append(dict(v=v, qty=qty, price=price, orig=orig, pair=None))
    return lines


def gift_line(code):
    return dict(v=VARIANT[GIFT_VARIANT], qty=1, price=0, orig=0, pair=None, gift=code)


def add_details(inv, lines):
    for ln in lines:
        v = ln['v']
        gift = ln.get('gift')
        add('invoice_details', invoice_detail_id=nid('invoice_details'), invoice_id=inv['invoice_id'], variant_id=v['id'],
            product_name_snapshot=('Quà tặng: Gấu bông LoveTee' if gift else PRODUCT[v['pid']]['name']), sku_snapshot=v['sku'],
            option_snapshot=('Quà tặng từ voucher ' + gift) if gift else 'Size: %s | Màu: %s' % (v['size'], v['color']),
            quantity=ln['qty'], unit_price=money(ln['price']), line_total=money(ln['price'] * ln['qty']),
            original_unit_price=money(ln['orig']) if (ln['orig'] or gift) else None, is_gift=bool(gift), pair_group_id=ln.get('pair'))
        ln['detail_id'] = COUNTER['invoice_details']
        ln['returned'] = 0
    inv['lines'] = lines


def per_variant(lines):
    """Sổ kho ghi mỗi SKU một dòng cho mỗi đơn (gộp các dòng cùng SKU, ví dụ mua cặp cùng size / màu)."""
    out = collections.OrderedDict()
    for l in lines:
        out[l['v']['id']] = out.get(l['v']['id'], 0) + l['qty']
    return out


def new_invoice(**kw):
    inv = dict(kw)
    TABLES.setdefault('invoices', []).append(inv)
    return inv


# ---------------------------------------------------------------------------------------------- đơn online
CANCEL_REASONS_CUSTOMER = ['Đổi ý không mua nữa', 'Đặt nhầm size', 'Muốn đổi sang màu khác', 'Đặt trùng đơn', 'Tìm được giá tốt hơn']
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


def use_voucher(inv, c, code, amount, t):
    vo = VOUCHERS[code]
    cvid = nid('customer_vouchers')
    add('customer_vouchers', customer_voucher_id=cvid, customer_id=c['id'], voucher_id=vo['id'], assigned_at=t, used_at=t, status='used')
    add('invoice_vouchers', invoice_voucher_id=nid('invoice_vouchers'), invoice_id=inv['invoice_id'], voucher_id=vo['id'], customer_voucher_id=cvid,
        discount_amount=money(amount))
    vo['row']['used_count'] += 1
    c['used_codes'].add(code)


def new_tx(inv, method_, status, t, paid_at=None, ref=None, note=None):
    row = add('payment_transactions', payment_transaction_id=nid('payment_transactions'), invoice_id=inv['invoice_id'], payment_method=method_,
              amount=inv['grand_total'], provider_transaction_id=ref, transaction_note=note, status=status, paid_at=paid_at, created_at=t)
    inv['tx'].append(row)
    return row


def online_order(t):
    c = pick_customer(t)
    if c is None:
        return
    lines = build_lines(t)
    if not lines:
        return
    subtotal = sum(l['price'] * l['qty'] for l in lines)
    weight = sum(l['v']['weight'] * l['qty'] for l in lines)
    addr = c['addr']
    ship = shipping_fee(addr['prov'], weight)
    fate = R.choices(['complete', 'cancel_pending', 'cancel_confirmed', 'failed'], [0.88, 0.06, 0.04, 0.02])[0]
    if c['wallet'] >= subtotal + ship and R.random() < 0.35:
        method = 'wallet'
    else:
        method = 'bank_transfer' if R.random() < 0.52 else 'cod'
    never_pays = method == 'bank_transfer' and R.random() < 0.07
    if never_pays:
        fate = 'expire'

    vouchers, goods_disc, ship_disc = [], 0, 0
    if fate == 'complete':
        if t >= D(2026, 11, 20) and subtotal >= 800000 and 'TANGGAU' not in c['used_codes'] and avail(GIFT_VARIANT) >= 3 and R.random() < 0.6:
            vouchers.append(('TANGGAU', 0))
            lines.append(gift_line('TANGGAU'))
        elif subtotal >= 500000 and 'LOVE10' not in c['used_codes'] and R.random() < 0.6:
            vouchers.append(('LOVE10', min(int(subtotal * 0.10), 100000)))
        elif c['first_order'] and subtotal >= 150000 and R.random() < 0.55:
            vouchers.append(('CHAOBAN20', 20000))
        elif D(2026, 12, 10) <= t < D(2026, 12, 15) and subtotal >= 400000 and 'SALE1212' not in c['used_codes'] and R.random() < 0.7:
            vouchers.append(('SALE1212', min(int(subtotal * 0.08), 80000)))
        goods_disc = sum(d for _, d in vouchers)
        if subtotal >= 200000 and 'FREESHIP' not in c['used_codes'] and R.random() < 0.3:
            ship_disc = min(ship, 30000)
            vouchers.append(('FREESHIP', ship_disc))
    discount = goods_disc + ship_disc
    grand = subtotal + ship - discount

    iid = nid('invoices')
    code = invoice_code(t)
    inv = new_invoice(invoice_id=iid, invoice_code=code, invoice_channel='online', customer_id=c['id'], couple_id=couple_at(c, t),
                      receiver_name=addr['name'], receiver_phone=addr['phone'], receiver_full_address=addr['text'], subtotal_amount=money(subtotal),
                      customization_fee=0.0, discount_amount=money(discount), shipping_fee=money(ship), grand_total=money(grand),
                      invoice_status='pending', payment_status='unpaid', shipping_status='pending', note=R.choice(CUSTOMER_NOTES),
                      created_at=t, updated_at=t, shipping_source='estimate', c=c, tx=[], prov=addr['prov'], goods_disc=goods_disc,
                      ship_paid=ship - ship_disc, fate=fate)
    ONLINE_INVOICES.append(inv)
    add_details(inv, lines)
    for l in lines:
        RESERVED[l['v']['id']] += l['qty']
    history(inv, None, 'pending', None, 'Tạo từ giỏ hàng', t)
    c['orders'] += 1
    c['first_order'] = False
    for vcode, d in vouchers:
        use_voucher(inv, c, vcode, d, t)

    base = t
    if method == 'wallet':
        wal(c['id'], 'payment_out', -grand, t, 'invoice', iid, 'Thanh toán đơn ' + code, c['account'])
        new_tx(inv, 'wallet', 'success', t, t, None, 'Thanh toán bằng Ví LoveTee')
        inv['payment_status'] = 'paid'
    elif method == 'bank_transfer':
        inv['payment_expires_at'] = t + sh(minutes=120)
        tx = new_tx(inv, 'bank_transfer', 'pending', t)
        if never_pays:
            push(t + sh(minutes=120), expire_unpaid, inv, tx)
            return
        paid_t = t + sh(minutes=rnd(2, 55), seconds=rnd(0, 59))
        push(paid_t, transfer_received, inv, tx, None)
        base = paid_t
    else:
        new_tx(inv, 'cod', 'pending', t)
    confirm_t = work_time(base + sh(minutes=rnd(25, 330)))
    if fate == 'cancel_pending':
        push(confirm_t, cancel_order, inv, False, R.choice(['customer', 'customer', 'admin']))
        return
    push(confirm_t, confirm_order, inv)


def expire_unpaid(t, inv, tx):
    if inv['invoice_status'] != 'pending':
        return
    tx['status'] = 'failed'
    inv.update(invoice_status='cancelled', payment_expires_at=None, updated_at=t)
    release_reserved(inv)
    history(inv, 'pending', 'cancelled', None, 'Hết hạn chờ chuyển khoản, đơn tự hủy', t)
    notify(inv['c']['account'], 'invoice_status', 'Đơn hàng %s: Đã hủy' % inv['invoice_code'], 'Đơn quá hạn thanh toán nên đã được hủy.', 'invoice', inv['invoice_id'], t)


def transfer_received(t, inv, tx, real):
    """Ngân hàng báo đã nhận tiền. real = (mã SePay, nội dung, giờ GD) của giao dịch thật; None = sinh mã."""
    if inv['invoice_status'] != 'pending':
        return
    sid, content, tx_time = real if real else (sepay_id(t), sepay_content(inv['invoice_code']), t - sh(seconds=rnd(5, 50)))
    ref = 'SEPAY-' + sid
    amount = inv['grand_total']
    tx.update(status='success', paid_at=t, provider_transaction_id=ref, transaction_note='Đã nhận chuyển khoản - mã GD ' + ref)
    inv.update(payment_status='paid', payment_expires_at=None, updated_at=t)
    add('payment_webhook_events', event_id=nid('payment_webhook_events'), provider='sepay', provider_transaction_id=sid, amount=amount,
        content=content, receiving_account=BANK_NUMBER, transaction_time=tx_time, result='matched', received_at=t, invoice_id=inv['invoice_id'])
    history(inv, 'pending', 'pending', None, 'Đã nhận chuyển khoản %s - mã GD %s' % (vnd(amount), ref), t)
    notify(inv['c']['account'], 'invoice_status', 'Đơn hàng %s: đã nhận thanh toán' % inv['invoice_code'],
           'Cửa hàng đã nhận %s. Đơn sẽ được xác nhận sớm.' % vnd(amount), 'invoice', inv['invoice_id'], t)


def release_reserved(inv):
    for l in inv['lines']:
        RESERVED[l['v']['id']] -= l['qty']


def confirm_order(t, inv):
    if inv['invoice_status'] != 'pending':
        return
    if any(tx['payment_method'] == 'bank_transfer' and tx['status'] != 'success' for tx in inv['tx']):
        push(t + sh(hours=1), confirm_order, inv)
        return
    actor = R.choice(ADMINS)
    for vid, qty in per_variant(inv['lines']).items():
        RESERVED[vid] -= qty
        mv(vid, -qty, 'online_sale', 'Xuất hàng đơn online ' + inv['invoice_code'], t, actor, invoice=inv['invoice_id'])
    inv.update(invoice_status='confirmed', updated_at=t)
    history(inv, 'pending', 'confirmed', actor, None, t)
    notify(inv['c']['account'], 'invoice_status', 'Đơn hàng %s: Đã xác nhận' % inv['invoice_code'], 'Shop đang chuẩn bị hàng cho bạn.', 'invoice', inv['invoice_id'], t)
    if inv['fate'] == 'cancel_confirmed':
        push(work_time(t + sh(hours=rnd(1, 9))), cancel_order, inv, True, 'customer')
        return
    if inv.get('real'):
        if inv['ship_at']:
            push(inv['ship_at'], ship_order, inv)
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
    if inv.get('real'):
        if inv['done_at']:
            push(inv['done_at'], complete_order, inv)
        return
    days = rnd(1, 2) if inv['prov'] == HN else rnd(2, 4)
    done = t + sh(days=days, hours=rnd(-2, 6))
    push(at(done, min(max(done.hour, 9), 20), done.minute, done.second), complete_order, inv)


def complete_order(t, inv):
    if inv['invoice_status'] != 'shipping':
        return
    actor = R.choice(ADMINS)
    inv.update(invoice_status='completed', shipping_status='delivered', completed_at=t, updated_at=t)
    for tx in inv['tx']:
        if tx['payment_method'] == 'cod' and tx['status'] == 'pending':
            tx.update(status='success', paid_at=t)
            inv['payment_status'] = 'paid'
    history(inv, 'shipping', 'completed', actor, 'Giao thành công', t)
    notify(inv['c']['account'], 'invoice_status', 'Đơn hàng %s: Hoàn thành' % inv['invoice_code'], 'Cảm ơn bạn đã mua sắm tại LoveTee!', 'invoice', inv['invoice_id'], t)
    if inv.get('real'):
        return
    has_gift = any(l.get('gift') for l in inv['lines'])
    if not has_gift and R.random() < 0.075:
        push(t + sh(days=rnd(1, 5), hours=rnd(0, 10)), request_online_return, inv)
    elif R.random() < 0.42:
        push(t + sh(days=rnd(1, 7), hours=rnd(0, 10)), write_review, inv)


def fail_delivery(t, inv):
    if inv['invoice_status'] != 'shipping':
        return
    _cancel_common(t, inv, R.choice(ADMINS), 'shipping', 'Giao không thành công: khách không nhận hàng', restore=True, returned=True)


def _cancel_common(t, inv, actor, frm, note, restore, returned=False):
    iid = inv['invoice_id']
    if restore:
        for vid, qty in per_variant(inv['lines']).items():
            mv(vid, qty, 'cancel_restore', 'Hoàn kho đơn hủy ' + inv['invoice_code'], t, actor, invoice=iid)
    else:
        release_reserved(inv)
    wallet_paid = sum(tx['amount'] for tx in inv['tx'] if tx['status'] == 'success' and tx['payment_method'] == 'wallet')
    other_paid = sum(tx['amount'] for tx in inv['tx'] if tx['status'] == 'success' and tx['payment_method'] != 'wallet')
    for tx in inv['tx']:
        tx['status'] = {'pending': 'failed', 'success': 'refunded'}.get(tx['status'], tx['status'])
    parts = []
    c = inv['c']
    if wallet_paid + other_paid > 0:
        to_bank = other_paid > 0 and R.random() < 0.35
        to_wallet = wallet_paid + (0 if to_bank else other_paid)
        if to_wallet > 0:
            wal(c['id'], 'payment_reversal', to_wallet, t, 'invoice', iid, 'Hoàn tiền đơn huỷ ' + inv['invoice_code'], actor)
            refund_slip(inv, to_wallet, 'wallet', 'Huỷ đơn', t, actor)
            parts.append('đã hoàn %s vào Ví LoveTee' % vnd(to_wallet))
        if to_bank:
            acc = bank_account(c, t)
            slip = refund_slip(inv, other_paid, 'bank_transfer', 'Huỷ đơn', t, actor, account=acc)
            parts.append('hoàn %s về %s %s – phiếu LTHT%06d chờ shop chuyển khoản' % (vnd(other_paid), acc['name'], mask(acc['number']), slip['refund_id']))
        inv['payment_status'] = 'refunded'
    if parts:
        note += ' (' + '; '.join(parts) + ')'
    inv.update(invoice_status='cancelled', updated_at=t, payment_expires_at=None)
    if returned:
        inv['shipping_status'] = 'returned'
    history(inv, frm, 'cancelled', actor, note, t)
    notify(c['account'], 'invoice_status', 'Đơn hàng %s: Đã hủy' % inv['invoice_code'], note, 'invoice', iid, t)


def cancel_order(t, inv, after_confirm, who):
    expect = 'confirmed' if after_confirm else 'pending'
    if inv['invoice_status'] != expect:
        return
    if who == 'customer':
        actor, note = inv['c']['account'], 'Khách hủy: ' + R.choice(CANCEL_REASONS_CUSTOMER)
    else:
        actor, note = R.choice(ADMINS), 'Shop hủy: không liên lạc được với khách'
    _cancel_common(t, inv, actor, expect, note, restore=after_confirm)


REVIEW_TEXT = {
    5: ['Áo đẹp, vải dày dặn mặc rất thích. Mặc đôi với người yêu siêu dễ thương!', 'Giao hàng nhanh, đóng gói cẩn thận. Màu ngoài thật còn đẹp hơn ảnh.',
        'Form rộng chuẩn, chất vải mềm. Sẽ ủng hộ shop tiếp.', 'Mua tặng người yêu nhân dịp kỷ niệm, bạn ấy rất thích. Cảm ơn shop!',
        'Hoodie dày và ấm, in trái tim rất xinh.'],
    4: ['Áo đẹp, giao hơi chậm một chút nhưng chất lượng ok.', 'Vải ổn, màu đúng ảnh. Trừ 1 sao vì tem hơi cộm.', 'Mặc vừa, form rộng đúng ý mình. Giá hợp lý.'],
    3: ['Áo tạm ổn, màu hơi khác ảnh một chút.', 'Chất vải ok nhưng size L hơi rộng so với bảng size.'],
    2: ['Áo bị lệch đường may ở tay, shop đã hỗ trợ nhưng hơi mất công.'],
}


def write_review(t, inv):
    if inv['invoice_status'] != 'completed':
        return
    seen = set()
    lines = [l for l in inv['lines'] if not l.get('gift')]
    R.shuffle(lines)
    for l in lines[:R.choice([1, 1, 2])]:
        pid = l['v']['pid']
        if pid in seen:
            continue
        seen.add(pid)
        rating = R.choices([5, 4, 3, 2], [0.62, 0.25, 0.10, 0.03])[0]
        rid = nid('reviews')
        edited = t + sh(days=rnd(1, 6), hours=rnd(0, 10)) if R.random() < 0.08 else None
        add('reviews', review_id=rid, product_id=pid, customer_id=inv['c']['id'], invoice_id=inv['invoice_id'], rating=rating,
            comment=R.choice(REVIEW_TEXT[rating]), is_approved=R.random() < 0.92, created_at=t,
            updated_at=edited if edited and edited <= NOW else None)
        if R.random() < 0.27:
            review_images(rid, l['v'], t)


def review_images(rid, v, t):
    """1–3 ảnh khách gửi kèm đánh giá: ảnh mặt trước / sau đúng màu áo đã mua. Thỉnh thoảng shop ẩn 1 ảnh."""
    kind = PRODUCT[v['pid']]['kind']
    sides = ['sau'] if v['pid'] == 4 else R.sample(['truoc', 'sau'], 2)
    urls = ['%s%s/%s-%s-%s.webp' % (IMG_URL, kind, kind, COLOR_FILE[v['color']], side) for side in sides]
    for order, url in enumerate(urls[:rnd(1, len(urls))], 1):
        row = add('review_images', image_id=nid('review_images'), review_id=rid, image_url=url, display_order=order, is_active=True,
                  is_hidden=False, created_at=t)
        if R.random() < 0.04:
            row.update(is_hidden=True, hidden_by_account_id=MANAGER, hidden_at=min(work_time(t + sh(hours=rnd(2, 20))), NOW))


# ---------------------------------------------------------------------------------------------- đổi / trả (cần admin duyệt)
REASONS = {
    'defective': ['Áo bị bung chỉ ở vai', 'Hình in bị nứt sau lần giặt đầu', 'Áo có vết bẩn khó giặt từ lúc nhận', 'Đường may ở nách bị lỗi'],
    'wrong_item': ['Shop giao nhầm màu', 'Shop giao nhầm size'],
    'change_mind': ['Mặc không vừa, muốn trả', 'Màu thực tế không hợp với mình', 'Form rộng hơn mình nghĩ'],
    'other': ['Khách mặc thử không vừa, áo còn nguyên tem', 'Người nhận quà không hợp size', 'Khách muốn đổi sang size khác'],
}
REJECT_REASONS = ['Áo đã giặt và có dấu hiệu sử dụng, không đủ điều kiện trả', 'Ảnh chụp không cho thấy lỗi như mô tả, shop đã liên hệ khách',
                  'Áo không còn tem mác, không đủ điều kiện đổi trả']
RETURN_REQUESTS = []


def open_shift_at(t, prefer=None):
    best = None
    for s in SHIFTS:
        if s['opened'] <= t and (s['closed_at'] is None or t < s['closed_at']) and t < s['close_plan']:
            if s['staff'] == prefer:
                return s
            best = best or s
    return best


def request_open(inv):
    return any(r['invoice_id'] == inv['invoice_id'] and r['status'] in ('pending', 'approved') for r in RETURN_REQUESTS)


def new_request(inv, t, channel, reason_type, reason, method, picks, staff=None, account=None, manual=None, exchange=None):
    rid = nid('return_requests')
    row = add('return_requests', request_id=rid, invoice_id=inv['invoice_id'], customer_id=inv['customer_id'], status='pending',
              reason_type=reason_type, reason=reason, refund_method=method, bank_account_id=account['id'] if account else None,
              created_at=t, channel=channel, created_by_staff_id=staff,
              refund_bank_name=manual[0] if manual else None, refund_account_number=manual[1] if manual else None,
              refund_account_holder=manual[2] if manual else None,
              exchange_items=json.dumps([{'variantId': v['id'], 'quantity': 1} for v in exchange]) if exchange else None)
    RETURN_REQUESTS.append(row)
    row['_picks'] = picks
    row['_exchange'] = exchange
    for l, qty, defective in picks:
        add('return_request_lines', line_id=nid('return_request_lines'), request_id=rid, invoice_detail_id=l['detail_id'], quantity=qty,
            defective=defective)
    return row


def manual_bank(c):
    if c.get('bank'):
        b = c['bank']
        return b['name'], b['number'], b['holder']
    bank = R.choice(BANKS)
    return bank[1], ''.join(str(rnd(0, 9)) for _ in range(rnd(10, 13))), slug(c['name']).upper().replace('-', ' ')


def request_online_return(t, inv):
    """Khách đơn online muốn trả (trong 7 ngày): gửi trên web, hoặc mang ra quầy (nhân viên gửi yêu cầu)."""
    if inv['invoice_status'] != 'completed' or t > inv['completed_at'] + sh(days=7) or request_open(inv):
        return
    c = inv['c']
    lines = [l for l in inv['lines'] if not l.get('gift') and l['qty'] > l['returned']]
    if not lines:
        return
    l = R.choice(lines)
    qty = l['qty'] - l['returned']
    shift = open_shift_at(t) if c['prov'] == HN and R.random() < 0.3 else None
    if shift:
        defective = R.random() < 0.35
        rtype = 'defective' if defective else 'other'
        reason = R.choice(REASONS[rtype])
        method = 'cash' if R.random() < 0.6 else 'bank_transfer'
        req = new_request(inv, t, 'counter', rtype, reason, method, [(l, qty, defective)], staff=shift['staff'],
                          manual=manual_bank(c) if method == 'bank_transfer' else None)
        notify_admins('Yêu cầu đổi / trả tại quầy YCTH%06d' % req['request_id'],
                      '%s gửi yêu cầu trả hàng đơn online %s: %s' % (STAFF_NAME[shift['staff']], inv['invoice_code'], reason), t)
        push(t + sh(minutes=rnd(8, 50)), decide_return, req, inv)
        return
    rtype = R.choices(['defective', 'wrong_item', 'change_mind', 'other'], [0.3, 0.12, 0.43, 0.15])[0]
    reason = R.choice(REASONS[rtype])
    method = 'wallet' if R.random() < 0.6 else 'bank_transfer'
    acc = bank_account(c, t) if method == 'bank_transfer' else None
    req = new_request(inv, t, 'online', rtype, reason, method, [(l, qty, rtype == 'defective')], account=acc)
    notify_admins('Yêu cầu trả hàng YCTH%06d' % req['request_id'], '%s muốn trả đơn %s: %s' % (c['name'], inv['invoice_code'], reason), t)
    push(work_time(t + sh(hours=rnd(1, 10))), decide_return, req, inv)


def decide_return(t, req, inv):
    if req['status'] != 'pending':
        return
    acc = inv['c']['account'] if inv.get('c') else None
    code = 'YCTH%06d' % req['request_id']
    counter = req['channel'] == 'counter'
    roll = R.random()
    if not counter and roll < 0.07:
        req.update(status='cancelled')
        return
    actor = R.choice([OWNER, MANAGER])
    req.update(processed_by_account_id=actor, processed_at=t)
    if roll > 0.88:
        req.update(status='rejected', reject_reason=R.choice(REJECT_REASONS))
        if counter:
            notify(req['created_by_staff_id'], 'system', 'Yêu cầu %s bị từ chối' % code, req['reject_reason'], None, None, t)
        notify(acc, 'invoice_status', 'Yêu cầu trả hàng %s bị từ chối' % code, req['reject_reason'], 'invoice', inv['invoice_id'], t)
        return
    req['status'] = 'approved'
    if counter:
        notify(req['created_by_staff_id'], 'system', 'Yêu cầu %s đã được duyệt' % code, 'Bấm Hoàn tất ở màn Đổi / trả để nhập kho và trả tiền.', None, None, t)
        push(t + sh(minutes=rnd(3, 30)), complete_counter_return, req, inv)
    else:
        notify(acc, 'invoice_status', 'Yêu cầu trả hàng %s đã được duyệt' % code,
               'Bạn gửi hàng về shop giúp mình nhé. Shop nhận hàng sẽ hoàn tiền ngay.', 'invoice', inv['invoice_id'], t)
        push(work_time(t + sh(days=rnd(2, 4), hours=rnd(0, 6))), complete_online_return, req, inv)


def goods_value(inv, l, qty):
    """Giá trị hàng trả: giá đã bán, trừ phần giảm giá của voucher chia đều theo tiền hàng."""
    sub = inv['subtotal_amount']
    factor = (sub - inv.get('goods_disc', 0)) / sub if sub else 1
    return int(round(l['price'] * qty * factor))


def restock_return(inv, picks, code, t, actor, where):
    for l, qty, defective in picks:
        vid = l['v']['id']
        mv(vid, qty, 'pos_return', 'Khách trả hàng %s %s (%s %s)' % (where, code, 'đơn' if inv['invoice_channel'] == 'online' else 'hoá đơn',
                                                                     inv['invoice_code']), t, actor, invoice=inv['invoice_id'])
        if defective:
            mv(vid, -qty, 'dispose', 'Hàng lỗi khách trả %s' % code, t, actor, invoice=inv['invoice_id'])
        l['returned'] += qty


def complete_online_return(t, req, inv):
    """Shop nhận hàng khách gửi về: nhập kho, hoàn tiền (ví ngay / chuyển khoản chờ admin chuyển)."""
    if req['status'] != 'approved':
        return
    actor = req['processed_by_account_id']
    c = inv['c']
    picks = req['_picks']
    goods = sum(goods_value(inv, l, qty) for l, qty, _ in picks)
    everything = all(l.get('gift') or l['qty'] - l['returned'] - sum(q_ for l2, q_, _ in picks if l2 is l) == 0 for l in inv['lines'])
    shop_fault = req['reason_type'] in ('defective', 'wrong_item')
    shipping = inv['ship_paid'] if shop_fault and everything else 0
    value = goods + shipping
    rid = nid('pos_returns')
    code = 'TH%06d' % rid
    reason = req['reason']
    if req['refund_method'] == 'wallet':
        wal(c['id'], 'refund_in', value, t, 'invoice', inv['invoice_id'], 'Hoàn tiền trả hàng đơn ' + inv['invoice_code'], actor)
        slip = refund_slip(inv, value, 'wallet', 'Trả hàng: ' + reason, t, actor)
        sentence = 'hoàn %s vào Ví LoveTee' % vnd(value)
    else:
        acc = c['bank']
        slip = refund_slip(inv, value, 'bank_transfer', 'Trả hàng: ' + reason, t, actor, account=acc)
        sentence = 'hoàn %s về %s %s – phiếu LTHT%06d chờ shop chuyển khoản' % (vnd(value), acc['name'], mask(acc['number']), slip['refund_id'])
    add('pos_returns', return_id=rid, invoice_id=inv['invoice_id'], shift_id=None, staff_id=actor, returned_value=money(value),
        refund_amount=money(value), refund_method=req['refund_method'], reason=reason, created_by_account_id=actor, created_at=t,
        shipping_refund=money(shipping), shop_fault=shop_fault, refund_id=slip['refund_id'])
    for l, qty, _ in picks:
        add('pos_return_lines', return_line_id=nid('pos_return_lines'), return_id=rid, invoice_detail_id=l['detail_id'], variant_id=l['v']['id'],
            quantity=qty, returned_value=money(goods_value(inv, l, qty)))
    restock_return(inv, picks, code, t, actor, 'online')
    req.update(status='completed', return_id=rid)
    units = sum(qty for _, qty, _ in picks)
    history(inv, 'completed', 'completed', actor, 'Trả hàng %s: %d món%s, %s. Lý do: %s' % (code, units, ' + phí ship' if shipping else '', sentence, reason), t)
    notify(c['account'], 'invoice_status', ('Đã cộng %s vào Ví LoveTee (đơn %s)' % (vnd(value), inv['invoice_code'])) if req['refund_method'] == 'wallet'
           else 'Shop đã nhận hàng trả của đơn ' + inv['invoice_code'], 'Shop %s cho %d món bạn trả.' % (sentence, units), 'invoice', inv['invoice_id'], t)


def request_counter_return(t, inv):
    """Khách mang hoá đơn quầy quay lại trong 7 ngày: nhân viên đang trực ca gửi yêu cầu cho admin duyệt."""
    shift = open_shift_at(t)
    if shift is None or request_open(inv) or t > inv['created_at'] + sh(days=7):
        return
    lines = [l for l in inv['lines'] if not l.get('gift') and l['qty'] > l['returned']]
    if not lines:
        return
    l = R.choice(lines)
    exchange = None
    defective = R.random() < 0.3
    if not defective and l['v']['pid'] != 4 and R.random() < 0.45:
        sizes = [v for v in PRODUCT[l['v']['pid']]['variants'] if v['color'] == l['v']['color'] and v['size'] != l['v']['size'] and avail(v['id']) >= 2]
        if sizes:
            exchange = [R.choice(sizes)]
    if exchange:
        rtype, reason = 'other', 'Khách muốn đổi sang size %s' % exchange[0]['size']
    elif defective:
        rtype, reason = 'defective', R.choice(REASONS['defective'])
    else:
        rtype, reason = 'other', R.choice(REASONS['other'][:2])
    method = 'cash' if exchange or R.random() < 0.75 else 'bank_transfer'
    req = new_request(inv, t, 'counter', rtype, reason, method, [(l, 1, defective)], staff=shift['staff'],
                      manual=manual_bank(inv['c']) if method == 'bank_transfer' else None, exchange=exchange)
    notify_admins('Yêu cầu đổi / trả tại quầy YCTH%06d' % req['request_id'],
                  '%s gửi yêu cầu %s hoá đơn %s: %s' % (STAFF_NAME[shift['staff']], 'đổi hàng' if exchange else 'trả hàng', inv['invoice_code'], reason), t)
    push(t + sh(minutes=rnd(8, 50)), decide_return, req, inv)


def complete_counter_return(t, req, inv):
    """Nhân viên bấm Hoàn tất (phải đang mở ca): nhập kho, trả tiền mặt từ két / phiếu chuyển khoản, hoặc lập hoá đơn đổi."""
    if req['status'] != 'approved':
        return
    shift = open_shift_at(t, prefer=req['created_by_staff_id'])
    if shift is None:
        return  # để "Đã duyệt – chờ quầy hoàn tất"
    actor = shift['staff']
    picks = req['_picks']
    c = inv['c']
    online = inv['invoice_channel'] == 'online'
    value = sum(goods_value(inv, l, qty) for l, qty, _ in picks)
    rid = nid('pos_returns')
    code = 'TH%06d' % rid
    exchange_id = None
    refund = value
    if req['_exchange']:
        v = req['_exchange'][0]
        price, orig = price_of(v['pid'], t)
        lines = [dict(v=v, qty=1, price=price, orig=orig, pair=None)]
        ex = pos_invoice(t, shift, c, lines, credit=value, note='Đổi hàng từ hoá đơn ' + inv['invoice_code'])
        exchange_id = ex['invoice_id']
        refund = value - min(value, price)
    method = req['refund_method'] if refund > 0 else None
    refund_id = None
    if refund > 0 and method == 'cash':
        shift['refunds'] += refund
        if online:
            refund_id = refund_slip(inv, refund, 'cash', 'Trả hàng tại quầy: ' + req['reason'], t, actor)['refund_id']
    elif refund > 0:
        manual = (req['refund_bank_name'], req['refund_account_number'], req['refund_account_holder'])
        refund_id = refund_slip(inv, refund, 'bank_transfer', 'Trả hàng tại quầy: ' + req['reason'], t, actor, manual=manual)['refund_id']
    add('pos_returns', return_id=rid, invoice_id=inv['invoice_id'], shift_id=shift['id'], staff_id=actor, returned_value=money(value),
        refund_amount=money(refund), refund_method=method, exchange_invoice_id=exchange_id, reason=req['reason'], created_by_account_id=actor,
        created_at=t, shipping_refund=0.0, shop_fault=req['reason_type'] == 'defective', refund_id=refund_id)
    for l, qty, _ in picks:
        add('pos_return_lines', return_line_id=nid('pos_return_lines'), return_id=rid, invoice_detail_id=l['detail_id'], variant_id=l['v']['id'],
            quantity=qty, returned_value=money(goods_value(inv, l, qty)))
    restock_return(inv, picks, code, t, actor, 'tại quầy')
    req.update(status='completed', return_id=rid, completed_by_account_id=actor, completed_at=t)
    if online:
        history(inv, inv['invoice_status'], inv['invoice_status'], actor,
                'Trả hàng %s tại quầy: %d món, %s. Lý do: %s' % (code, sum(q_ for _, q_, _ in picks),
                                                              ('trả %s tiền mặt tại quầy' % vnd(refund)) if method == 'cash'
                                                              else 'hoàn %s chuyển khoản, chờ shop chuyển' % vnd(refund), req['reason']), t)
    notify(c['account'], 'invoice_status', 'Shop đã nhận hàng trả của %s %s' % ('đơn' if online else 'hoá đơn', inv['invoice_code']),
           'Đổi / trả %s đã hoàn tất tại quầy.' % code, 'invoice', inv['invoice_id'], t)


# ---------------------------------------------------------------------------------------------- lịch làm & ca bán hàng
TEMPLATES = {1: ('Ca sáng', (8, 0), (16, 0)), 2: ('Ca chiều', (14, 0), (22, 0))}
for tid_, (name, a, b) in TEMPLATES.items():
    add('work_shift_templates', template_id=tid_, name=name, start_time='%02d:%02d:00' % a, end_time='%02d:%02d:00' % b, is_active=True)
COUNTER['work_shift_templates'] = 2
SHIFTS = []
SCHEDULES = []


def schedule_row(staff, day, tpl, status, source, created, decided_by=None, decided_at=None, note=None):
    name, a, b = TEMPLATES[tpl]
    row = add('work_schedules', schedule_id=nid('work_schedules'), staff_id=staff, work_date=day, template_id=tpl, shift_name=name,
              start_time='%02d:%02d:00' % a, end_time='%02d:%02d:00' % b, status=status, source=source, note=note,
              decided_by_account_id=decided_by, decided_at=decided_at, created_at=created)
    row['_start'] = at(day, *a)
    row['_end'] = at(day, *b)
    SCHEDULES.append(row)
    return row


def published_at(day):
    """Lịch tuần do admin xếp vào 17:00 thứ Sáu tuần trước."""
    monday = day - dt.timedelta(days=day.weekday())
    return max(at(monday - dt.timedelta(days=3), 17, rnd(0, 20)), PROJECT_START)


OVERDUE_DAY = dt.date(2026, 11, 14)


def make_schedules():
    """Ngày thường: Ca sáng pos1, Ca chiều pos2; cuối tuần: pos3 + pos4 (bán thời gian). Thỉnh thoảng nhân viên bán thời gian
    đăng ký thay ca ngày thường (admin duyệt), có đăng ký bị từ chối / tự huỷ."""
    day = dt.date(2026, 10, 1)
    last = NOW.date() + dt.timedelta(days=(6 - NOW.weekday()))  # hết tuần hiện tại
    while day <= last:
        pub = published_at(day)
        if pub > NOW:
            break
        weekend = day.weekday() >= 5
        for tpl, staff in ((1, POS3 if weekend else POS1), (2, POS4 if weekend else POS2)):
            if not weekend and day < NOW.date() and R.random() < 0.08:
                sub = POS3 if tpl == 1 else POS4
                reg = pub - sh(days=rnd(1, 2), hours=rnd(1, 6))
                schedule_row(sub, day, tpl, 'approved', 'staff', reg, R.choice([OWNER, MANAGER]), reg + sh(hours=rnd(1, 8)),
                             note=R.choice(['Em làm thay chị %s hôm này' % STAFF_NAME[staff].split()[-1], 'Đăng ký thêm ca kiếm thêm giờ']))
                continue
            schedule_row(staff, day, tpl, 'approved', 'admin', pub, OWNER, pub)
        if not weekend and R.random() < 0.05 and day < NOW.date():
            reg = pub - sh(days=1, hours=rnd(1, 5))
            sub = R.choice([POS3, POS4])
            if R.random() < 0.6:
                schedule_row(sub, day, 1 if sub == POS3 else 2, 'rejected', 'staff', reg, MANAGER, reg + sh(hours=3), note='Ca này đã đủ người')
            else:
                schedule_row(sub, day, 1 if sub == POS3 else 2, 'cancelled', 'staff', reg, None, None, note='Em bận việc nhà, xin huỷ')
        day += dt.timedelta(days=1)
    # đăng ký đang chờ admin duyệt (để demo nút Duyệt / Từ chối)
    nxt = NOW.date() + dt.timedelta(days=(7 - NOW.weekday()))  # thứ Hai tuần sau
    created = NOW - sh(hours=3)
    schedule_row(POS3, nxt, 1, 'pending', 'staff', created, note='Em đăng ký ca sáng thứ Hai')
    schedule_row(POS4, nxt + dt.timedelta(days=1), 2, 'pending', 'staff', created + sh(minutes=20), note='Em làm được ca chiều thứ Ba')
    sat = NOW.date() + dt.timedelta(days=(5 - NOW.weekday()) % 7 or 7)
    if not any(s['staff_id'] == POS2 and s['work_date'] == sat and s['status'] in ('approved', 'pending') for s in SCHEDULES):
        schedule_row(POS2, sat, 1, 'pending', 'staff', created + sh(minutes=45), note='Cuối tuần đông khách, em làm thêm ca sáng')


def make_shifts():
    for s in list(SCHEDULES):
        if s['status'] != 'approved' or s['_start'] - sh(minutes=15) > NOW:
            continue
        staff = s['staff_id']
        if s['work_date'] < NOW.date() and R.random() < 0.025:
            continue  # vắng
        late = R.random() < 0.12
        opened = s['_start'] + sh(minutes=rnd(6, 35) if late else rnd(-14, 3), seconds=rnd(0, 59))
        if opened > NOW:
            continue
        early = R.random() < 0.05
        close_plan = s['_end'] - sh(minutes=rnd(20, 75)) if early else s['_end'] + sh(minutes=rnd(0, 18), seconds=rnd(0, 59))
        overdue = s['work_date'] == OVERDUE_DAY and s['template_id'] == 2
        if overdue:
            close_plan = s['_end'] + sh(hours=2, minutes=35)
        sid = nid('pos_shifts')
        row = add('pos_shifts', shift_id=sid, staff_id=staff, opened_at=opened, closed_at=None, initial_cash=money(2000000), expected_cash=None,
                  actual_cash=None, note=None, schedule_id=s['schedule_id'], overdue_notified_at=None)
        sh_ = dict(id=sid, staff=staff, opened=opened, close_plan=close_plan, closed_at=None, cash=0, refunds=0, row=row, day=s['work_date'])
        SHIFTS.append(sh_)
        if overdue:
            row['overdue_notified_at'] = s['_end'] + sh(hours=2, minutes=4)
            notify_admins('Ca #%d chưa đóng' % sid, 'Ca của %s đã quá giờ kết thúc %s hơn 2 tiếng mà chưa đóng.'
                          % (STAFF_NAME[staff], s['_end'].strftime('%H:%M')), s['_end'] + sh(hours=2, minutes=4))
        if close_plan <= NOW:
            push(close_plan, close_shift, sh_)
        lam = VOLUME * (0.95 + 0.012 * (s['work_date'] - dt.date(2026, 10, 1)).days)
        if s['work_date'].weekday() >= 5:
            lam *= 1.35
        n = max(int(R.gauss(lam, 1.0) + 0.5), 0)
        end = min(close_plan, at(s['work_date'], 21, 50))
        span = int((end - opened).total_seconds() / 60) - 20
        for _ in range(n if span > 0 else 0):
            st = opened + sh(minutes=10 + rnd(0, span), seconds=rnd(0, 59))
            if st <= NOW:
                push(st, pos_sale, sh_)


def close_shift(t, s):
    expected = 2000000 + s['cash'] - s['refunds']
    diff, note = 0, None
    if R.random() < 0.15:
        diff = R.choice([-50000, -20000, -10000, 10000, 20000])
        note = 'Lệch %s%s: %s' % ('+' if diff > 0 else '-', vnd(abs(diff)), 'trả thừa tiền thối cho khách' if diff < 0 else 'khách chưa nhận tiền thối')
    s['closed_at'] = t
    s['row'].update(closed_at=t, expected_cash=money(expected), actual_cash=money(expected + diff), note=note)


def adjustments():
    rows = [(POS1, dt.date(2026, 11, 30), 45, 'Ở lại kiểm kê kho cuối tháng sau giờ ca'),
            (POS2, dt.date(2026, 12, 11), 60, 'Ở lại đóng gói đơn 12.12 sau giờ ca'),
            (POS4, dt.date(2026, 11, 14), -30, 'Quên đóng ca, trừ phần ngồi lại không bán hàng'),
            (POS3, dt.date(2026, 10, 18), 30, 'Đến sớm hỗ trợ trưng bày hàng mới')]
    for staff, day, minutes, reason in rows:
        if day < NOW.date():
            add('timesheet_adjustments', adjustment_id=nid('timesheet_adjustments'), staff_id=staff, work_date=day, minutes=minutes, reason=reason,
                created_by_account_id=OWNER, created_at=at(day + dt.timedelta(days=1), 9, 30))


# ---------------------------------------------------------------------------------------------- bán tại quầy
HOLD_SEQ = itertools.count(1)


def hold_key(created):
    return '%d-%d' % (int((created - D(1970, 1, 1)).total_seconds() * 1000), next(HOLD_SEQ))


def pos_customer(t):
    """Bán tại quầy luôn có khách: khách có tài khoản, khách quen tại quầy, hoặc khách mới (tên + SĐT)."""
    r = R.random()
    if r < 0.3:
        pool = [c for c in CUSTOMER_LIST if c['created'] <= t and c['prov'] == HN]
        if pool:
            return R.choice(pool)
    if r < 0.55 and POS_ONLY:
        return R.choice(POS_ONLY)
    return new_pos_customer(t - sh(minutes=rnd(1, 3)))


def pos_invoice(t, s, c, lines, credit=0, note=None):
    subtotal = sum(l['price'] * l['qty'] for l in lines)
    iid = nid('invoices')
    code = invoice_code(t)
    inv = new_invoice(invoice_id=iid, invoice_code=code, invoice_channel='pos', seller_staff_id=s['staff'], shift_id=s['id'], customer_id=c['id'],
                      couple_id=couple_at(c, t), buyer_name=c['name'], buyer_phone=c['phone'], subtotal_amount=money(subtotal),
                      customization_fee=0.0, discount_amount=0.0, shipping_fee=0.0, grand_total=money(subtotal), invoice_status='completed',
                      payment_status='paid', shipping_status='not_required', note=note, created_at=t, updated_at=t, completed_at=t, c=c, tx=[],
                      goods_disc=0)
    add_details(inv, lines)
    for vid, qty in per_variant(lines).items():
        mv(vid, -qty, 'pos_sale', 'Bán tại quầy ' + code, t, s['staff'], invoice=iid)
    history(inv, None, 'completed', s['staff'], note or 'Bán tại quầy', t)
    used = min(credit, subtotal)
    if used > 0:
        add('payment_transactions', payment_transaction_id=nid('payment_transactions'), invoice_id=iid, payment_method='exchange', amount=money(used),
            transaction_note='Trừ vào hàng khách trả', status='success', paid_at=t, created_at=t)
    rest = subtotal - used
    if rest > 0:
        pay_counter(t, s, inv, rest, cash_only=credit > 0)
    c['orders'] += 1
    return inv


def pay_counter(t, s, inv, amount, cash_only=False):
    iid = inv['invoice_id']
    if not cash_only and R.random() < 0.36:
        sid = sepay_id(t)
        created = t - sh(minutes=rnd(1, 3))
        tid = nid('pos_transfer_requests')
        add('pos_transfer_requests', transfer_id=tid, amount=money(amount), status='used', created_by_account_id=s['staff'], provider='sepay',
            provider_transaction_id=sid, received_amount=money(amount), paid_at=t - sh(seconds=rnd(20, 60)), invoice_id=iid, created_at=created,
            expires_at=created + sh(minutes=15))
        add('payment_webhook_events', event_id=nid('payment_webhook_events'), provider='sepay', provider_transaction_id=sid, amount=money(amount),
            content=sepay_content('LTQ%06d' % tid), receiving_account=BANK_NUMBER, transaction_time=t - sh(seconds=50), result='matched',
            received_at=t - sh(seconds=30), pos_transfer_id=tid)
        add('payment_transactions', payment_transaction_id=nid('payment_transactions'), invoice_id=iid, payment_method='bank_transfer',
            amount=money(amount), provider_transaction_id='SEPAY-' + sid, transaction_note='Chuyển khoản QR tại quầy – mã GD SEPAY-' + sid,
            status='success', paid_at=t, created_at=t)
        return
    given = int(math.ceil(amount / 50000.0)) * 50000
    if R.random() < 0.35:
        given = int(math.ceil(amount / 100000.0)) * 100000
    if R.random() < 0.3:
        given = amount
    add('payment_transactions', payment_transaction_id=nid('payment_transactions'), invoice_id=iid, payment_method='cash', amount=money(amount),
        cash_given=money(given), change_amount=money(given - amount), transaction_note='Khách trả thêm khi đổi hàng' if cash_only else None,
        status='success', paid_at=t, created_at=t)
    s['cash'] += amount


def pos_sale(t, s):
    if s['closed_at'] is not None and t >= s['closed_at']:
        return
    lines = build_lines(t)
    if not lines:
        return
    c = pos_customer(t)
    inv = pos_invoice(t, s, c, lines)
    if R.random() < 0.05:
        created = t - sh(minutes=rnd(5, 20))
        add('pos_transfer_requests', transfer_id=nid('pos_transfer_requests'), amount=inv['grand_total'], status=R.choice(['expired', 'cancelled']),
            created_by_account_id=s['staff'], created_at=created, expires_at=created + sh(minutes=15))
    hold_created = t - sh(minutes=rnd(3, 25))
    extended = 1 if R.random() < 0.2 else 0
    add('pos_sale_holds', hold_id=nid('pos_sale_holds'), staff_id=s['staff'], hold_key=hold_key(hold_created),
        created_at=hold_created, expires_at=hold_created + sh(minutes=30 * (1 + extended)), extended_count=extended, closed_at=t)
    if R.random() < 0.055:
        back = at(t.date() + dt.timedelta(days=rnd(1, 5)), rnd(9, 20), rnd(0, 59), rnd(0, 59))
        push(back, request_counter_return, inv)


# ---------------------------------------------------------------------------------------------- nạp / rút ví
TOPUP_AMOUNTS = [100000, 200000, 300000, 500000, 500000, 1000000, 2000000]
REAL_TOPUP_IDS = (236, 237)  # 2 lệnh nạp SePay thật: giữ đúng mã LTNAP000236 / LTNAP000237


def topup(t, c):
    if COUNTER['wallet_topups'] >= min(REAL_TOPUP_IDS) - 1:
        return
    amount = R.choice(TOPUP_AMOUNTS)
    tid = nid('wallet_topups')
    roll = R.random()
    exp = t + sh(minutes=30)
    if roll < 0.08:
        add('wallet_topups', topup_id=tid, customer_id=c['id'], amount=money(amount), status='expired', provider='sepay', expires_at=exp, created_at=t)
        return
    sid = sepay_id(t)
    done = t + sh(minutes=rnd(1, 12), seconds=rnd(0, 59))
    if roll < 0.11:
        got = amount - 50000 if amount > 100000 else amount + 20000
        add('wallet_topups', topup_id=tid, customer_id=c['id'], amount=money(amount), status='mismatch', provider='sepay', provider_transaction_id=sid,
            received_amount=money(got), late_payment=False, admin_note='Khách chuyển sai số tiền, đã liên hệ khách', processed_by_account_id=ADMIN,
            expires_at=exp, created_at=t)
        add('payment_webhook_events', event_id=nid('payment_webhook_events'), provider='sepay', provider_transaction_id=sid, amount=money(got),
            content=sepay_content('LTNAP%06d' % tid), receiving_account=BANK_NUMBER, transaction_time=done - sh(seconds=30), result='mismatch',
            topup_id=tid, received_at=done)
        return
    add('wallet_topups', topup_id=tid, customer_id=c['id'], amount=money(amount), status='completed', provider='sepay', provider_transaction_id=sid,
        received_amount=money(amount), late_payment=False, expires_at=exp, completed_at=done, created_at=t)
    add('payment_webhook_events', event_id=nid('payment_webhook_events'), provider='sepay', provider_transaction_id=sid, amount=money(amount),
        content=sepay_content('LTNAP%06d' % tid), receiving_account=BANK_NUMBER, transaction_time=done - sh(seconds=30), result='matched',
        topup_id=tid, received_at=done)
    wal(c['id'], 'topup', amount, done, 'topup', tid, 'Nạp ví qua chuyển khoản', None)
    notify(c['account'], 'wallet', 'Nạp ví thành công +%s' % vnd(amount), 'Số dư ví của bạn đã được cập nhật.', 'wallet_topup', tid, done)


def withdraw(t, c, outcome):
    if c['wallet'] < 150000:
        return
    amount = int(min(c['wallet'], R.choice([100000, 200000, 300000, 500000])) // 50000 * 50000)
    if amount < 100000:
        return
    acc = bank_account(c, t)
    wid = nid('wallet_withdrawals')
    row = dict(withdrawal_id=wid, customer_id=c['id'], bank_account_id=acc['id'], bank_code=acc['code'], bank_name=acc['name'],
               account_number=acc['number'], account_holder=acc['holder'], amount=money(amount), fee=0.0, created_at=t, updated_at=t)
    wal(c['id'], 'withdraw', -amount, t, 'withdrawal', wid, 'Rút tiền về %s' % acc['name'], c['account'])
    done = work_time(t + sh(hours=rnd(2, 20)))
    if outcome == 'pending':
        row.update(status='pending')
    elif outcome == 'rejected':
        row.update(status='rejected', reject_reason='Thông tin tài khoản không khớp tên chủ ví', processed_by_account_id=ADMIN, processed_at=done, updated_at=done)
        wal(c['id'], 'withdraw_reversal', amount, done, 'withdrawal', wid, 'Hoàn tiền rút bị từ chối', ADMIN)
    else:
        row.update(status='completed', transfer_reference=bank_ref(), processed_by_account_id=R.choice([ADMIN, OWNER]), processed_at=done, updated_at=done)
    add('wallet_withdrawals', **row)
    notify(c['account'], 'wallet', 'Yêu cầu rút tiền %s' % vnd(amount),
           'Trạng thái: %s' % {'pending': 'đang chờ xử lý', 'rejected': 'bị từ chối', 'completed': 'đã chuyển khoản'}[outcome],
           'wallet_withdrawal', wid, done if outcome != 'pending' else t)


# ---------------------------------------------------------------------------------------------- 5 giao dịch SePay thật (17/12/2026)
REAL_TOPUPS = [  # topup_id, tạo lúc, hoàn tất lúc, mã SePay, nội dung, giờ GD
    (236, D(2026, 12, 17, 2, 31, 14), D(2026, 12, 17, 2, 53, 24), '108134102', 'LTNAP000236 FT26351258880764 k9W4ZPKP/115041', D(2026, 12, 17, 2, 31)),
    (237, D(2026, 12, 17, 2, 40, 32), D(2026, 12, 17, 2, 52, 24), '108134528', 'LTNAP000237 FT26351494804062 k9W4ZGXN/118623', D(2026, 12, 17, 2, 40)),
]
REAL_ORDERS = [  # mã đơn, tạo lúc, nhận tiền lúc, mã SePay, nội dung, giờ GD, phí ship, địa chỉ, xác nhận, giao, hoàn tất, màu, size
    ('INV202612170010', D(2026, 12, 17, 3, 23, 37), D(2026, 12, 17, 3, 23, 57), '108136908', 'INV202612170010 FT26351034355799 k9W4HUCR/133442',
     D(2026, 12, 17, 3, 23), 30000, 'addr', D(2026, 12, 17, 9, 12), D(2026, 12, 17, 15, 5), D(2026, 12, 18, 10, 40), 'Kem', 'M'),
    ('INV202612170011', D(2026, 12, 17, 18, 34, 28), D(2026, 12, 17, 18, 39, 36), '108313848', 'INV202612170011 FT26351293490400 k9WZWAR2/176552',
     D(2026, 12, 17, 18, 35), 30000, 'addr', D(2026, 12, 18, 8, 52), D(2026, 12, 18, 14, 10), None, 'Đen', 'L'),
    ('INV202612170012', D(2026, 12, 17, 20, 0, 56), D(2026, 12, 17, 20, 1, 11), '108337628', 'INV202612170012 FT26351626196461 k9WZRG8T/766966',
     D(2026, 12, 17, 20, 1), 40000, 'addr2', D(2026, 12, 18, 9, 5), None, None, 'Hồng phấn', 'S'),
]


def real_topup(t, tid, created, done, sid, content, tx_time):
    c = BY_EMAIL['cus1@gmail.com']
    add('wallet_topups', topup_id=tid, customer_id=c['id'], amount=10000.0, status='completed', provider='sepay', provider_transaction_id=sid,
        received_amount=10000.0, late_payment=False, expires_at=created + sh(minutes=30), completed_at=done, created_at=created)
    add('payment_webhook_events', event_id=nid('payment_webhook_events'), provider='sepay', provider_transaction_id=sid, amount=10000.0,
        content=content, receiving_account=BANK_NUMBER, transaction_time=tx_time, result='matched', topup_id=tid, received_at=done)
    wal(c['id'], 'topup', 10000, done, 'topup', tid, 'Nạp ví qua chuyển khoản', None)
    notify(c['account'], 'wallet', 'Nạp ví thành công +%s' % vnd(10000), 'Số dư ví của bạn đã được cập nhật.', 'wallet_topup', tid, done)


def real_order(t, spec):
    code, created, paid, sid, content, tx_time, ship, addr_key, confirm_t, ship_t, done_t, color, size = spec
    c = BY_EMAIL['cus1@gmail.com']
    addr = c[addr_key]
    v = [x for x in PRODUCT[1]['variants'] if x['color'] == color and x['size'] == size][0]
    price = PRODUCT[1]['price']
    iid = nid('invoices')
    inv = new_invoice(invoice_id=iid, invoice_code=code, invoice_channel='online', customer_id=c['id'], couple_id=couple_at(c, created),
                      receiver_name=addr['name'], receiver_phone=addr['phone'], receiver_full_address=addr['text'], subtotal_amount=money(price),
                      customization_fee=0.0, discount_amount=0.0, shipping_fee=money(ship), grand_total=money(price + ship),
                      invoice_status='pending', payment_status='unpaid', shipping_status='pending', note=None, created_at=created, updated_at=created,
                      shipping_source='estimate', payment_expires_at=created + sh(minutes=120), c=c, tx=[], prov=HN, goods_disc=0, ship_paid=ship,
                      fate='complete', real=True, ship_at=ship_t, done_at=done_t)
    ONLINE_INVOICES.append(inv)
    add_details(inv, [dict(v=v, qty=1, price=price, orig=None, pair=None)])
    RESERVED[v['id']] += 1
    history(inv, None, 'pending', None, 'Tạo từ giỏ hàng', created)
    tx = new_tx(inv, 'bank_transfer', 'pending', created)
    push(paid, transfer_received, inv, tx, (sid, content, tx_time))
    push(confirm_t, confirm_order, inv)


# ---------------------------------------------------------------------------------------------- kho đặc biệt
def pick_lines(picks):
    lines = []
    for pid, color, size, qty in picks:
        v = [x for x in PRODUCT[pid]['variants'] if x['color'] == color and x['size'] == size][0]
        if avail(v['id']) >= qty:
            lines.append((v['id'], qty, None))
    return lines


def special_export(t, desc, picks):
    lines = pick_lines(picks)
    if lines:
        stock_document('export', None, desc, t, R.choice([OWNER, MANAGER]), lines)


def special_dispose(t, desc, picks):
    lines = pick_lines(picks)
    if lines:
        stock_document('dispose', None, desc, t, MANAGER, lines)


def stock_take(t):
    lines = []
    for v in R.sample([x for x in VARIANT.values() if x['pid'] != GIFT_PID], 9):
        d = R.choice([-2, -1, -1, 1, 1, 2])
        if STOCK[v['id']] + d >= 0 and avail(v['id']) + d >= 0:
            lines.append((v['id'], d, None))
    if lines:
        stock_document('adjust', None, 'Kiểm kê cuối tháng, chênh lệch so với sổ sách', t, OWNER, lines)


def gift_handout(t):
    if avail(GIFT_VARIANT) >= 1:
        stock_document('export', None, 'Trao quà mốc 2 năm yêu nhau cho cặp Anh & Hiền', t, MANAGER, [(GIFT_VARIANT, 1, None)])


# ---------------------------------------------------------------------------------------------- lập lịch
def schedule():
    push(D(2026, 9, 30, 10, 0), opening_import)
    day = dt.date(2026, 10, 1)
    SPIKE = {dt.date(2026, 10, 1): 2.2, dt.date(2026, 10, 2): 1.8, dt.date(2026, 10, 3): 1.4, dt.date(2026, 11, 11): 4.5, dt.date(2026, 11, 10): 2.2,
             dt.date(2026, 11, 12): 1.6, dt.date(2026, 12, 12): 3.0, dt.date(2026, 12, 11): 1.8, dt.date(2026, 10, 20): 1.5, dt.date(2026, 10, 14): 1.4}
    while day <= NOW.date():
        lam = VOLUME * (1.2 + 0.045 * (day - dt.date(2026, 10, 1)).days)
        if day.weekday() >= 5:
            lam *= 1.3
        lam *= SPIKE.get(day, 1.0)
        n, L, p = 0, math.exp(-lam), 1.0
        while True:
            p *= R.random()
            if p <= L:
                break
            n += 1
        for _ in range(n):
            hour = R.choices(range(0, 24), [0.5, 0.3, 0.1, 0.1, 0.1, 0.2, 0.6, 1.2, 2.2, 3, 3.5, 4, 4, 3, 3, 3.2, 3.5, 3.8, 4.5, 6, 7.5, 7, 4.5, 1.8])[0]
            tt = at(day, hour, rnd(0, 59), rnd(0, 59))
            if tt <= NOW:
                push(tt, online_order)
        push(at(day, 10, 0), restock_check)
        day += dt.timedelta(days=1)
    make_schedules()
    make_shifts()
    adjustments()
    for c in CUSTOMER_LIST:
        if c.get('topup_user'):
            for _ in range(VOLUME * R.choice([1, 1, 2, 3])):
                tt = c['created'] + sh(days=rnd(0, 55), hours=rnd(0, 12))
                if tt < D(2026, 12, 16):
                    push(tt, topup, c)
    for tid, created, done, sid, content, tx_time in REAL_TOPUPS:
        push(done if tid == 237 else done, real_topup, tid, created, done, sid, content, tx_time)
    for spec in REAL_ORDERS:
        push(spec[1], real_order, spec)
    for email, tt, outcome in (('anh.vongoc95@gmail.com', D(2026, 11, 22, 20, 30), 'completed'), ('nam.nguyen92@gmail.com', D(2026, 12, 2, 21, 5), 'completed'),
                               ('huong.vu.thi@gmail.com', D(2026, 12, 6, 15, 40), 'rejected'), ('trang.luongthu@gmail.com', D(2026, 12, 11, 22, 10), 'pending'),
                               ('love.minh@lovetee.demo', D(2026, 11, 28, 19, 0), 'completed')):
        push(tt, withdraw, BY_EMAIL[email], outcome)
    push(D(2026, 10, 20, 15, 0), special_export, 'Xuất tặng KOC chụp ảnh lookbook', [(1, 'Kem', 'M', 2), (1, 'Kem', 'L', 2), (2, 'Hồng đất', 'M', 1)])
    push(D(2026, 11, 8, 16, 30), special_export, 'Xuất mẫu cho đối tác in ấn', [(4, 'Kem', 'M', 3), (4, 'Đỏ mận', 'L', 2)])
    push(D(2026, 10, 29, 11, 0), special_dispose, 'Hàng lỗi bung chỉ, không bán được', [(1, 'Xanh mint', 'S', 1), (3, 'Vàng bơ', 'M', 1)])
    push(D(2026, 11, 24, 11, 0), special_dispose, 'Hàng lỗi dính vết bẩn khi in', [(1, 'Xám', 'L', 1), (2, 'Be yến mạch', 'M', 1)])
    push(D(2026, 11, 30, 17, 30), stock_take)
    for tt in GIFT_HANDOUTS:
        if tt <= NOW:
            push(tt, gift_handout)


def run():
    schedule()
    while HEAP and HEAP[0][0] <= NOW:
        t, _, fn, args = heapq.heappop(HEAP)
        fn(t, *args)


# ---------------------------------------------------------------------------------------------- áo in theo yêu cầu (custom)
CUSTOM_COLORS = ['Kem', 'Đỏ mận', 'Xanh mint', 'Tím lavender', 'Xanh baby', 'Đen']


def custom_data():
    for i, (title, color) in enumerate([('Chữ tên đôi phong cách retro', 'kem'), ('Trái tim & ngày kỷ niệm', 'do-man'),
                                        ('Tên viết tay + ngày yêu nhau', 'tim-lavender')], 1):
        add('custom_samples', sample_id=i, title=title, image_url='%sao-thun/ao-thun-%s-truoc.webp' % (IMG_URL, color),
            display_order=i, is_active=True, created_at=D(2026, 10, 2, 10, 0), updated_at=D(2026, 10, 2, 10, 0))
    COUNTER['custom_samples'] = 3
    inquiries = [
        ('love.minh@lovetee.demo', 'pending', 'couple', None, 'Áo 1: M · Áo 2: S', 'Đỏ mận', 'print_text', NOW.date() + dt.timedelta(days=8),
         'In tên hai đứa và ngày 12/10 ở ngực trái, làm quà Noel', 'Liên hệ qua Zalo giúp mình', NOW - sh(days=2, hours=3)),
        ('chau.hoangminh@gmail.com', 'accepted', 'group', 6, 'S x2, M x3, L x1', 'Kem', 'print_image', dt.date(2026, 11, 30),
         'Áo nhóm bạn thân, in logo nhóm mặt trước và tên mỗi người mặt lưng', 'Cần báo giá trước ngày 20/11', D(2026, 11, 12, 14, 30)),
        ('tung.dothanh@gmail.com', 'accepted', 'couple', None, 'Áo 1: L · Áo 2: M', 'Tím lavender', 'embroidery', dt.date(2026, 11, 20),
         'Thêu tên hai bạn kèm hình trái tim nhỏ ở tay áo', None, D(2026, 11, 3, 9, 40)),
        ('hoang.phanviet@gmail.com', 'cancelled', 'single', None, 'L', 'Xanh baby', 'unsure', dt.date(2026, 10, 30),
         'Muốn in hình con mèo nhà mình', 'Chưa có file ảnh', D(2026, 10, 24, 18, 5)),
        ('ngoc.caobao@gmail.com', 'pending', 'group', 12, 'M x6, L x6', 'Xanh mint', 'print_text', NOW.date() + dt.timedelta(days=20),
         'Đồng phục lớp, in tên và biệt danh từng bạn', 'Cần xuất hóa đơn', NOW - sh(days=1, hours=5)),
    ]
    accounts = [c for c in CUSTOMER_LIST if c['created'] < NOW - sh(days=5)]
    for k in range(8):
        c = R.choice(accounts)
        status = R.choices(['pending', 'accepted', 'cancelled'], [0.25, 0.55, 0.2])[0]
        created = min(c['created'] + sh(days=rnd(3, 40), hours=rnd(1, 10)), NOW - sh(days=1))
        qt = R.choice(['single', 'couple', 'group'])
        inquiries.append((c['email'], status, qt, rnd(3, 12) if qt == 'group' else None, R.choice(['L', 'M', 'S x2, M x2']),
                          R.choice(CUSTOM_COLORS), R.choice(['print_text', 'print_image', 'embroidery']), (created + sh(days=rnd(10, 30))).date(),
                          R.choice(['Muốn in tên và ngày kỷ niệm lên áo', 'Đặt áo nhóm lớp, cần báo giá sớm', 'In hình thú cưng nhà mình lên áo',
                                    'Thêu logo nhỏ ở tay áo']), R.choice([None, 'Cần xuất hóa đơn', 'Liên hệ qua Zalo giúp mình']), created))
    for i, (email, status, qt, gs, sizes, color, style, needed, desc, note, created) in enumerate(inquiries, 1):
        c = BY_EMAIL[email]
        row = dict(inquiry_id=i, customer_id=c['id'], status=status, quantity_type=qt, group_size=gs, sizes=sizes, shirt_color=color, custom_style=style,
                   needed_by=needed, description=desc, note=note, contact_name=c['name'], contact_phone=c['phone'], zalo_phone=c['phone'],
                   client_token='%08x-0000-4000-8000-%012x' % (0x1b2c3d00 + i, 0xabc000 + i), created_at=created, updated_at=created)
        if status == 'accepted':
            row.update(processed_by_account_id=MANAGER, processed_at=created + sh(hours=rnd(2, 20)), updated_at=created + sh(hours=3))
        if status == 'cancelled':
            row.update(processed_by_account_id=c['account'], processed_at=created + sh(days=1), cancel_reason='Khách chưa chuẩn bị file thiết kế',
                       updated_at=created + sh(days=1))
        add('custom_inquiries', **row)
        if status == 'pending':
            notify_admins('Ý tưởng áo custom mới LTC%06d' % i, '%s gửi ý tưởng: %s' % (c['name'], desc), created, 'custom_inquiry', i)
    COUNTER['custom_inquiries'] = len(inquiries)

    reqs = [
        ('love.tuan@lovetee.demo', 'approved', 'Tuấn', 'Vy', 'Since 2026', 'Đã duyệt mẫu, phí chốt 60.000 ₫', D(2026, 11, 5, 20, 10)),
        ('nam.nguyen92@gmail.com', 'submitted', 'Nam', 'Linh', '24.08.2026', None, NOW - sh(days=1, hours=2)),
        ('tung.dothanh@gmail.com', 'reviewing', 'Tùng', 'Khánh Linh', 'T & KL', None, NOW - sh(days=3, hours=4)),
        ('cus1@gmail.com', 'rejected', 'Anh', 'Hiền', 'Logo thương hiệu khác', 'Hình in có logo thương hiệu khác nên shop không in được', D(2026, 10, 25, 11, 0)),
        ('love.minh@lovetee.demo', 'cancelled', 'Minh', 'Lan', 'M♥L', None, D(2026, 11, 1, 21, 30)),
        ('cus2@gmail.com', 'expired', 'Hiền', 'Anh', 'Forever', 'Báo giá hết hạn, khách chưa đặt hàng', D(2026, 10, 30, 16, 20)),
        ('love.vy@lovetee.demo', 'revision_required', 'Vy', 'Tuấn', '100 ngày', 'Chữ quá nhỏ, vui lòng tăng cỡ chữ hoặc đổi vị trí in', D(2026, 12, 4, 13, 15)),
    ]
    rid = hid = iid_ = 0
    for email, status, w1, w2, text, staff_note, created in reqs:
        rid += 1
        c = BY_EMAIL[email]
        d = created
        fee = 60000
        row = dict(custom_request_id=rid, customer_id=c['id'], couple_id=c['couple'], product_id=4, request_code='REQ%s%04d' % (d.strftime('%Y%m%d'), rid),
                   customer_note=None, staff_note=staff_note, extra_fee=money(fee) if status in ('approved', 'expired') else 0.0, status=status,
                   created_at=d, updated_at=d, estimated_fee=money(fee), revision_count=1 if status == 'revision_required' else 0)
        hist = [(None, 'submitted', c['account'], 'Khách gửi yêu cầu', d)]
        if status in ('approved', 'expired'):
            row.update(handled_by_account_id=MANAGER, approved_at=d + sh(hours=3), quote_expires_at=d + sh(days=14, hours=3), updated_at=d + sh(hours=3))
            hist.append(('submitted', 'approved', MANAGER, 'Phí chốt 60.000 ₫', d + sh(hours=3)))
        if status == 'expired':
            row['updated_at'] = d + sh(days=14, hours=3)
            hist.append(('approved', 'expired', None, 'Báo giá hết hạn, khách chưa đặt hàng', d + sh(days=14, hours=3)))
        if status in ('rejected', 'reviewing', 'revision_required'):
            row.update(handled_by_account_id=MANAGER, updated_at=d + sh(hours=4))
            hist.append(('submitted', status, MANAGER, staff_note or 'Đang xem mẫu', d + sh(hours=4)))
        if status == 'cancelled':
            row.update(updated_at=d + sh(hours=20))
            hist.append(('submitted', 'cancelled', c['account'], 'Khách hủy: Đổi ý chọn mẫu khác', d + sh(hours=20)))
        add('custom_requests', **row)
        pvs = [v for v in PRODUCT[4]['variants'] if v['color'] == 'Kem' and v['size'] in ('M', 'L')]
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


# ---------------------------------------------------------------------------------------------- gắp gấu (3 lượt / ngày)
PRIZES = [('miss', None, 30), ('voucher', 10000, 30), ('voucher', 20000, 15), ('voucher', 50000, 5), ('gift', None, 20)]


def claw_machine():
    players = R.sample([c for c in CUSTOMER_LIST if c['created'] < NOW - sh(days=3)], 30)
    players = list({c['id']: c for c in players + [BY_EMAIL['cus1@gmail.com'], BY_EMAIL['love.lan@lovetee.demo']]}.values())
    for c in players:
        days = sorted(R.sample(range(1, 21), rnd(1, 4)))
        for back in days:
            day = (NOW - sh(days=back)).date()
            if at(day, 0) < c['created']:
                continue
            start = at(day, rnd(12, 22), rnd(0, 50), rnd(0, 59))
            for play_no in range(1, rnd(1, 3) + 1):
                when = start + sh(minutes=play_no - 1, seconds=rnd(5, 40))
                prize, amount, _ = R.choices(PRIZES, [w for *_, w in PRIZES])[0]
                cvid = None
                if prize != 'miss':
                    vid = nid('vouchers')
                    end = when + sh(days=7)
                    if prize == 'voucher':
                        add('vouchers', voucher_id=vid, code='GAP-%020X' % R.getrandbits(80), title='Gắp gấu LoveTee - giảm %dK' % (amount // 1000),
                            discount_type='fixed', discount_value=money(amount), min_invoice_value=money(200000), usage_limit=1, used_count=0,
                            is_couple_only=False, start_date=when, end_date=end, is_active=True, is_public=False, channel='all', first_order_only=False)
                    else:
                        add('vouchers', voucher_id=vid, code='GAP-%020X' % R.getrandbits(80), title='Gắp gấu LoveTee - quà Gấu bông LoveTee',
                            discount_type='gift', discount_value=0.0, min_invoice_value=0.0, usage_limit=1, used_count=0, is_couple_only=False,
                            start_date=when, end_date=end, is_active=True, is_public=False, channel='all', first_order_only=False,
                            gift_variant_id=GIFT_VARIANT, gift_quantity=1)
                    cvid = nid('customer_vouchers')
                    add('customer_vouchers', customer_voucher_id=cvid, customer_id=c['id'], voucher_id=vid, assigned_at=when, expires_at=end,
                        status='available' if end > NOW else 'expired')
                add('card_flip_plays', play_id=nid('card_flip_plays'), customer_id=c['id'], played_on=day, played_at=when, card_index=rnd(0, 5),
                    customer_voucher_id=cvid, play_no=play_no, prize_type=prize)


# ---------------------------------------------------------------------------------------------- hoàn tất & ghi file
def finalize():
    for n in sorted(NOTES, key=lambda x: x['t']):
        if n['t'] > NOW:
            continue
        recent = n['t'] > NOW - sh(days=2)
        read = R.random() < (0.35 if recent else 0.93)
        add('notifications', notification_id=nid('notifications'), account_id=n['account'], type=n['type'], title=n['title'][:200],
            content=(n['content'] or '')[:500] or None, ref_type=n['ref'], ref_id=n['rid'], is_read=read,
            read_at=min(n['t'] + sh(minutes=rnd(2, 600)), NOW) if read else None, created_at=n['t'])
    for vid, v in VARIANT.items():
        add('inventories', inventory_id=vid, variant_id=vid, stock_quantity=STOCK[vid],
            shelf_location='K%d-%02d' % (v['pid'], 1 + vid % 18), updated_at=LAST_MOVE.get(vid, OPENING))
    for row in TABLES['customer_profiles']:
        row['wallet_balance'] = money(CUST[row['customer_id']]['wallet'])
    for inv in TABLES['invoices']:
        for k in [k for k in inv if k in ('c', 'lines', 'tx', 'fate', 'prov', 'goods_disc', 'ship_paid', 'real', 'ship_at', 'done_at')]:
            inv.pop(k)
    for table in ('return_requests', 'work_schedules'):
        for row in TABLES.get(table, []):
            for k in [k for k in row if k.startswith('_')]:
                row.pop(k)


COLUMNS_ORDER = ['accounts', 'staff_profiles', 'customer_profiles', 'customer_addresses', 'customer_bank_accounts', 'categories', 'products', 'product_colors',
                 'product_sizes', 'product_images', 'product_variants', 'vouchers', 'milestones', 'couples', 'customer_vouchers', 'couple_wishlists', 'promotions',
                 'promotion_products', 'couple_milestone_rewards', 'couple_point_logs', 'couple_greetings', 'stock_documents', 'work_shift_templates',
                 'work_schedules', 'timesheet_adjustments', 'pos_shifts', 'pos_sale_holds', 'invoices', 'invoice_details', 'invoice_histories', 'invoice_vouchers',
                 'payment_transactions', 'pos_transfer_requests', 'wallet_topups', 'wallet_withdrawals', 'payment_webhook_events', 'stock_movements',
                 'inventories', 'wallet_transactions', 'invoice_refunds', 'pos_returns', 'pos_return_lines', 'return_requests', 'return_request_lines',
                 'reviews', 'review_images', 'notifications', 'custom_samples', 'custom_inquiries', 'custom_requests', 'custom_request_items', 'custom_request_histories',
                 'custom_fee_rules', 'store_settings', 'card_flip_plays']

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
    missing = [t for t in TABLES if t not in COLUMNS_ORDER]
    assert not missing, missing
    parts.append("""
DECLARE @sql NVARCHAR(MAX) = N'';
SELECT @sql += N'ALTER TABLE ' + QUOTENAME(s.name) + N'.' + QUOTENAME(t.name) + N' WITH CHECK CHECK CONSTRAINT ALL;' + CHAR(10)
FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id;
EXEC sp_executesql @sql;
COMMIT TRANSACTION;
PRINT N'Đã nạp dữ liệu demo LoveTee.';
""")
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('-- SINH TỰ ĐỘNG bởi database/tools/gen_seed_realistic.py — đừng sửa tay.\n')
        f.write('-- XOÁ SẠCH dữ liệu mọi bảng rồi nạp dữ liệu demo 01/10/2026 → %s. Chỉ chạy trên DB dev / demo.\n'
                % NOW.strftime('%d/%m/%Y %H:%M'))
        f.write(''.join(parts))


def copy_images():
    if not os.path.isdir(IMAGE_SRC):
        print('Không thấy thư mục ảnh', IMAGE_SRC)
        return
    shutil.copytree(IMAGE_SRC, IMAGE_DST, dirs_exist_ok=True)
    print('Đã chép ảnh sản phẩm vào', IMAGE_DST)


if __name__ == '__main__':
    run()
    custom_data()
    claw_machine()
    finalize()
    write_sql()
    copy_images()
    inv = TABLES['invoices']
    print('NOW', NOW)
    print('invoices', len(inv), 'online', sum(1 for i in inv if i['invoice_channel'] == 'online'), 'pos', sum(1 for i in inv if i['invoice_channel'] == 'pos'))
    print(collections.Counter(i['invoice_status'] for i in inv))
    print('customers', len(CUST), 'pos-only', len(POS_ONLY), 'shifts', len(SHIFTS), 'open', sum(1 for s in SHIFTS if s['closed_at'] is None))
    print('return requests', collections.Counter((r['channel'], r['status']) for r in TABLES.get('return_requests', [])))
    print('refunds', collections.Counter((r['method'], r['status']) for r in TABLES.get('invoice_refunds', [])))
    print('schedules', collections.Counter(r['status'] for r in TABLES['work_schedules']))
    print('stock total', sum(STOCK.values()), 'zero-stock variants', sum(1 for v in STOCK.values() if v == 0), 'gift', STOCK[GIFT_VARIANT])
