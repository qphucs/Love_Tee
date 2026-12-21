// ERD in khổ A3 ngang: trang tổng quan, 6 trang phân hệ (đủ cột), trang đối chiếu với ERD ban đầu.
// node gen_a3.js <schema.json> <old_tables.txt> <out.html>
const fs = require("fs");
const path = require("path");
const [, , schemaPath, oldPath, outPath] = process.argv;
const S = JSON.parse(fs.readFileSync(schemaPath, "utf8"));
const docs = require(path.join(__dirname, "erd_docs.js"));
const OLD = fs.readFileSync(oldPath, "utf8").split(/\s+/).filter(Boolean);
const T = Object.fromEntries(S.tables.map(t => [t.name, t]));
const COLOR = Object.fromEntries(docs.clusters.map(c => [c[0], c[2]]));
const CLNAME = Object.fromEntries(docs.clusters.map(c => [c[0], c[1]]));
const fail = m => { console.error("LỖI: " + m); process.exit(1); };
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const PW = 1587, PH = 1123;                 // A3 ngang ở 96 dpi
const MX = 40, TOP = 94, BOTTOM = PH - 62;  // vùng vẽ
const ROW = 16.5, HEAD = 23, CARD_W = 238, GHOST_W = 164, GAP_Y = 15;
const DATE = "22/12/2026";

// ---------- trang phân hệ (thứ tự cột trái -> phải; "~" = bảng ở trang khác; số = khoảng trống) ----------
const PAGES = [
  { key: "P2", title: "Tài khoản, khách hàng & nhân sự", clusters: ["USERS", "STAFF"], cols: [
      ["accounts", 40, "store_settings"],
      ["customer_profiles", "notifications", "staff_profiles"],
      ["customer_addresses", "love_id_changes", 20, "timesheet_adjustments", "work_schedules"],
      [480, "work_shift_templates"],
  ] },
  { key: "P3", title: "Sản phẩm & kho hàng", clusters: ["CATALOG", "INVENTORY"], cols: [
      ["categories", "product_colors", "product_sizes", 20, "product_bundles"],
      ["products", "bundle_items"],
      ["product_variants", "product_images"],
      ["inventories", "stock_movements"],
      ["stock_documents", 40, "~accounts", "~invoices"],
  ] },
  { key: "P4", title: "Giỏ hàng, hóa đơn, thanh toán & bán tại quầy", clusters: ["SALES", "POS"], cols: [
      ["~customer_profiles", "~customer_bank_accounts", "~couples", "~staff_profiles", "~work_schedules", "~accounts"],
      ["invoice_refunds", "pos_shifts", "pos_sale_holds", "pos_cash_movements"],
      ["invoices"],
      ["invoice_details", "invoice_histories", "payment_transactions"],
      ["cart_items", "invoice_vouchers", "pos_transfer_requests"],
      ["~product_variants", "~product_bundles", "~custom_requests", "~custom_request_items", "~vouchers", "~customer_vouchers"],
  ] },
  { key: "P5", title: "Đổi trả hàng & đánh giá", clusters: ["AFTER_SALES"], cols: [
      ["~customer_profiles", "~customer_bank_accounts", "~staff_profiles", "~accounts", "~pos_shifts", "~invoice_refunds"],
      ["return_requests", "return_request_images"],
      ["pos_returns", "return_request_lines", "pos_return_lines"],
      ["~invoices", "~invoice_details", "~product_variants", "~products", "~customer_profiles", "~accounts"],
      ["invoice_returns", "invoice_return_items", "reviews", "review_images"],
  ] },
  { key: "P6", title: "Ví LoveTee, voucher, khuyến mãi & minigame", clusters: ["WALLET", "PROMO"], cols: [
      ["~customer_profiles", "~accounts", "~pos_transfer_requests"],
      ["customer_bank_accounts", "wallet_transactions", "wallet_topups"],
      ["wallet_withdrawals", "payment_webhook_events"],
      ["vouchers", "promotions", "promotion_products"],
      ["customer_vouchers", "card_flip_plays"],
      ["~product_variants", "~products", "~couples", "~milestones", "~customer_profiles", "~accounts"],
  ] },
  { key: "P7", title: "Cặp đôi, Love Day & áo custom", clusters: ["COUPLE", "CUSTOM"], cols: [
      ["couple_milestone_rewards", "couple_greetings", "couple_point_logs", "couple_wishlists"],
      ["couples", "milestones"],
      ["~customer_profiles", "~customer_vouchers", "~vouchers", "~accounts", "~invoices", "~products", "~product_variants"],
      ["custom_samples", "custom_inquiries", "custom_inquiry_images"],
      ["custom_requests", "custom_request_items", "custom_request_histories", "custom_fee_rules"],
  ] },
];
const PAGE_NO = {}; // bảng -> số trang có đủ cột
PAGES.forEach((p, i) => { p.no = i + 2; });
for (const p of PAGES) for (const c of p.clusters) for (const t of S.tables.filter(t => t.cluster === c)) PAGE_NO[t.name] = p.no;
if (Object.keys(PAGE_NO).length !== S.tables.length) fail("có bảng không thuộc trang nào");

const cardH = (t, ghost) => ghost ? HEAD + ROW + 6 : HEAD + t.columns.length * ROW + 6;
const tag = s => s.replace(/\(\d+\)$/, m => m); // giữ nguyên kiểu
function typeShort(ty) { return ty.toLowerCase().replace("datetime2", "datetime2"); }

// ---------- vẽ một trang phân hệ ----------
const drawn = new Set();
function modulePage(p) {
  const pageTables = new Set(S.tables.filter(t => p.clusters.includes(t.cluster)).map(t => t.name));
  const placed = {};
  // kiểm tra: mọi bảng của phân hệ có mặt đúng 1 lần
  const listed = p.cols.flat().filter(x => typeof x === "string" && !x.startsWith("~"));
  for (const n of pageTables) if (listed.filter(x => x === n).length !== 1) fail(`${p.key}: bảng ${n} phải có đúng 1 lần`);
  for (const n of listed) if (!pageTables.has(n)) fail(`${p.key}: ${n} không thuộc trang này`);
  const widths = p.cols.map(col => col.some(x => typeof x === "string" && !x.startsWith("~")) ? CARD_W : GHOST_W);
  const sumW = widths.reduce((a, b) => a + b, 0);
  const gap = Math.min(150, (PW - 2 * MX - sumW) / (p.cols.length - 1));
  if (gap < 45) fail(`${p.key}: quá chật (khoảng cách ${gap.toFixed(0)})`);
  let x = MX + (PW - 2 * MX - sumW - gap * (p.cols.length - 1)) / 2;
  p.cols.forEach((col, ci) => {
    let y = TOP;
    for (const item of col) {
      if (typeof item === "number") { y += item; continue; }
      const ghost = item.startsWith("~");
      const name = ghost ? item.slice(1) : item;
      const t = T[name]; if (!t) fail(`không có bảng ${name}`);
      const w = ghost ? GHOST_W : CARD_W;
      const h = cardH(t, ghost);
      const keyName = ghost ? `${name}#${ci}` : name; if (placed[keyName]) fail(`${p.key}: ${item} lặp trong một cột`);
      placed[keyName] = { t, ghost, x: x + (widths[ci] - w) / 2, y, w, h, col: ci };
      y += h + GAP_Y;
    }
    if (y - GAP_Y > BOTTOM) fail(`${p.key}: cột ${ci + 1} cao quá (${(y - GAP_Y).toFixed(0)} > ${BOTTOM})`);
    x += widths[ci] + gap;
  });
  // đường quan hệ: mọi FK của bảng thuộc trang
  const lines = [];
  for (const name of pageTables) {
    const c = placed[name];
    c.t.columns.forEach((col, ri) => {
      if (!col.fk) return;
      const [pn, pc] = col.fk.split(".");
      const pp = placed[pn] || Object.keys(placed).filter(k => k.startsWith(pn + "#")).map(k => placed[k]).sort((a, b) => Math.abs(a.x - c.x) - Math.abs(b.x - c.x))[0]; if (!pp) fail(`${p.key}: thiếu ô cho bảng cha ${pn} (FK ${name}.${col.name})`);
      const pri = pp.ghost ? 0 : pp.t.columns.findIndex(x => x.name === pc);
      if (pri < 0) fail("pk?");
      const key = `${name}.${col.name}`; if (drawn.has(key)) fail("FK vẽ 2 lần " + key); drawn.add(key);
      const cy = c.y + HEAD + ri * ROW + ROW / 2 + 1;
      const py = pp.y + HEAD + pri * ROW + ROW / 2 + 1;
      lines.push({ c, pp, cy, py, col, child: name, parent: pn, color: COLOR[pp.t.cluster] });
    });
  }
  let svg = "";
  for (const L of lines) {
    const { c, pp, cy, py } = L;
    let x1, x2, d, dir1, dir2;
    if (pp === c) { // tự tham chiếu
      x1 = c.x + c.w; x2 = c.x + c.w; const bx = x1 + 26;
      d = `M${x1},${cy} C${bx},${cy} ${bx},${py} ${x2},${py}`; dir1 = 1; dir2 = 1;
    } else if (pp.col === c.col) { // cùng cột: vòng bên phải
      x1 = c.x + c.w; x2 = pp.x + pp.w; const bx = Math.max(x1, x2) + 22 + Math.min(40, Math.abs(cy - py) * 0.05);
      d = `M${x1},${cy} C${bx},${cy} ${bx},${py} ${x2},${py}`; dir1 = 1; dir2 = 1;
    } else {
      const right = pp.x > c.x;
      x1 = right ? c.x + c.w : c.x; x2 = right ? pp.x : pp.x + pp.w;
      dir1 = right ? 1 : -1; dir2 = -dir1;
      const k = Math.max(30, Math.abs(x2 - x1) * 0.45);
      d = `M${x1},${cy} C${x1 + dir1 * k},${cy} ${x2 + dir2 * k},${py} ${x2},${py}`;
    }
    svg += `<path d="${d}" fill="none" stroke="${L.color}" stroke-width="1.15" stroke-opacity="0.85"/>`;
    // đầu con: chân chim (N) hoặc vạch (1-1); vòng tròn nếu FK cho phép NULL
    const s = dir1, X = x1, Y = cy;
    if (L.col.uq) svg += `<path d="M${X + s * 7},${Y - 4.5} L${X + s * 7},${Y + 4.5}" stroke="${L.color}" stroke-width="1.3"/>`;
    else svg += `<path d="M${X},${Y - 4.5} L${X + s * 8},${Y} L${X},${Y + 4.5}" fill="none" stroke="${L.color}" stroke-width="1.2"/>`;
    if (!L.col.notNull) svg += `<circle cx="${X + s * 12}" cy="${Y}" r="2.6" fill="#fff" stroke="${L.color}" stroke-width="1.1"/>`;
    else svg += `<path d="M${X + s * 11},${Y - 4.5} L${X + s * 11},${Y + 4.5}" stroke="${L.color}" stroke-width="1.2"/>`;
    // đầu cha: hai vạch (đúng một)
    const s2 = dir2;
    svg += `<path d="M${x2 + s2 * 5},${py - 4.5} L${x2 + s2 * 5},${py + 4.5} M${x2 + s2 * 9},${py - 4.5} L${x2 + s2 * 9},${py + 4.5}" stroke="${L.color}" stroke-width="1.2"/>`;
  }
  let cards = "";
  for (const name in placed) {
    const { t, ghost, x, y, w, h } = placed[name];
    const color = COLOR[t.cluster];
    if (ghost) {
      const pk = t.columns.find(c => c.pk);
      cards += `<div class="card ghost" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-color:${color}">
        <div class="head" style="color:${color}"><span>${t.name}</span><span class="pg">tr.${PAGE_NO[t.name]}</span></div>
        <div class="row"><span class="b pk">PK</span><span class="n">${pk.name}</span></div></div>`;
      continue;
    }
    const rows = t.columns.map(c => {
      const b = c.pk ? '<span class="b pk">PK</span>' : c.fk ? '<span class="b fk">FK</span>' : (c.uq || c.uqWhere) ? `<span class="b uq">UQ${c.uqWhere ? "*" : ""}</span>` : '<span class="b"></span>';
      const extra = c.pk && c.fk ? '<span class="b fk mini">FK</span>' : "";
      return `<div class="row${c.notNull ? " nn" : ""}">${b}${extra}<span class="n">${c.name}</span><span class="ty">${typeShort(c.type)}</span></div>`;
    }).join("");
    const flag = t.legacy ? '<span class="flag">không dùng</span>' : "";
    cards += `<div class="card${t.legacy ? " legacy" : ""}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">
      <div class="head" style="background:${color}"><span>${t.name}</span>${flag}</div>${rows}</div>`;
  }
  const counts = p.clusters.map(c => `${CLNAME[c]} (${S.tables.filter(t => t.cluster === c).length} bảng)`).join(" · ");
  const nfk = lines.length;
  return pageFrame(p.no, `${p.no - 1}. ${p.title}`, `${counts} · ${nfk} khóa ngoại vẽ trên trang này`,
    `<svg class="lines" width="${PW}" height="${PH}">${svg}</svg>${cards}`, true);
}

function pageFrame(no, title, sub, body, legend) {
  const lg = legend ? `<div class="legend">
    <span><span class="b pk">PK</span> khóa chính</span><span><span class="b fk">FK</span> khóa ngoại</span><span><span class="b uq">UQ</span> duy nhất (UQ* = có điều kiện)</span>
    <span><b>Tên cột đậm</b> = NOT NULL</span>
    <span><svg width="44" height="12"><path d="M2,6 L34,6" stroke="#475569"/><path d="M2,1.5 L10,6 L2,10.5" fill="none" stroke="#475569" stroke-width="1.2"/><path d="M13,1.5 L13,10.5" stroke="#475569" stroke-width="1.2"/><path d="M37,1.5 L37,10.5 M41,1.5 L41,10.5" stroke="#475569" stroke-width="1.2"/></svg> nhiều – một (bắt buộc)</span>
    <span><svg width="44" height="12"><path d="M2,6 L34,6" stroke="#475569"/><path d="M2,1.5 L10,6 L2,10.5" fill="none" stroke="#475569" stroke-width="1.2"/><circle cx="14" cy="6" r="2.6" fill="#fff" stroke="#475569"/><path d="M37,1.5 L37,10.5 M41,1.5 L41,10.5" stroke="#475569" stroke-width="1.2"/></svg> nhiều – một (FK được NULL)</span>
    <span><svg width="44" height="12"><path d="M2,6 L34,6" stroke="#475569"/><path d="M8,1.5 L8,10.5" stroke="#475569" stroke-width="1.3"/><path d="M37,1.5 L37,10.5 M41,1.5 L41,10.5" stroke="#475569" stroke-width="1.2"/></svg> một – một</span>
    <span><span class="ghostchip">bảng</span> nét đứt = bảng thuộc trang khác (tr.x)</span><span><span class="legchip">bảng</span> đầu xám = bảng ERD ban đầu, ứng dụng không dùng</span></div>` : "";
  return `<section class="page">
  <header><div><h1>${esc(title)}</h1><div class="sub">${esc(sub)}</div></div>
    <div class="brand">ERD CSDL LoveTee<br><small>64 bảng · 125 khóa ngoại · 666 cột</small></div></header>
  ${body}
  <footer>${lg}<div class="fr">CSDL CouplesClothingDB_Reviewed (SQL Server) · cập nhật ${DATE} · Trang ${no}/8</div></footer>
</section>`;
}

// ---------- trang 1: tổng quan ----------
function overviewPage() {
  const crossFk = {};
  let hub = {};
  for (const t of S.tables) for (const c of t.columns) if (c.fk) {
    const pt = T[c.fk.split(".")[0]];
    hub[pt.name] = (hub[pt.name] || 0) + 1;
  }
  const boxes = docs.clusters.map(([key, label, color, names]) => {
    const chips = names.map(n => `<div class="chip${T[n].legacy ? " leg" : ""}"><span>${n}</span><span class="cn">${T[n].columns.length} cột</span></div>`).join("");
    return `<div class="mod" style="border-color:${color}"><div class="mh" style="background:${color}"><span>${label}</span><span>${names.length} bảng · tr.${PAGE_NO[names[0]]}</span></div><div class="chips">${chips}</div></div>`;
  }).join("");
  const top = Object.entries(hub).sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([n, k]) => `<tr><td>${n}</td><td>${CLNAME[T[n].cluster]}</td><td class="r">${k}</td></tr>`).join("");
  const body = `<div class="ov">
    <div class="mods">${boxes}</div>
    <div class="side">
      <div class="stat"><div><b>64</b><span>bảng</span></div><div><b>666</b><span>cột</span></div><div><b>125</b><span>khóa ngoại</span></div><div><b>11</b><span>phân hệ</span></div></div>
      <h3>Bảng trung tâm (được nhiều bảng tham chiếu)</h3>
      <table class="tb"><tr><th>Bảng</th><th>Phân hệ</th><th class="r">Số FK trỏ tới</th></tr>${top}</table>
      <h3>Luồng nghiệp vụ chính</h3>
      <ol class="flow">
        <li><b>Mua online:</b> cart_items → invoices + invoice_details → payment_transactions / Ví LoveTee → invoice_histories; kho trừ qua stock_movements.</li>
        <li><b>Bán tại quầy:</b> work_schedules → pos_shifts (mở ca) → invoices kênh pos → pos_cash_movements → chốt ca.</li>
        <li><b>Đổi trả:</b> return_requests → admin duyệt → pos_returns + pos_return_lines → invoice_refunds.</li>
        <li><b>Cặp đôi:</b> couples (ghép đôi bằng ID LoveTee) → milestones → couple_milestone_rewards → customer_vouchers.</li>
        <li><b>Ví:</b> wallet_topups ← payment_webhook_events (SePay) → wallet_transactions; rút tiền qua wallet_withdrawals.</li>
      </ol>
      <h3>Cách đọc</h3>
      <p class="note">Trang 2–7: mỗi trang một nhóm phân hệ, đủ cột, kiểu dữ liệu và ký hiệu quan hệ (chân chim). Mỗi khóa ngoại được vẽ đúng một lần ở trang của bảng con; bảng cha thuộc nhóm khác hiện bằng ô nét đứt kèm số trang. Trang 8: đối chiếu với ERD ban đầu.</p>
      <p class="note"><span class="chip leg inl">bảng</span> nền xám = bảng của ERD ban đầu vẫn giữ trong CSDL nhưng ứng dụng hiện tại không dùng.</p>
    </div></div>`;
  return pageFrame(1, "Tổng quan cơ sở dữ liệu LoveTee", "Hệ thống bán áo đôi online + bán tại quầy · 11 phân hệ · nguồn: cấu trúc thật của CSDL", body, false);
}

// ---------- trang 8: đối chiếu với ERD ban đầu ----------
function comparePage() {
  const kept = OLD.filter(n => T[n]);
  const removed = OLD.filter(n => !T[n]);
  const added = S.tables.map(t => t.name).filter(n => !OLD.includes(n));
  if (kept.length + removed.length !== OLD.length || kept.length + added.length !== 64) fail("đối chiếu lệch");
  const byCl = {};
  added.forEach(n => (byCl[T[n].cluster] = byCl[T[n].cluster] || []).push(n));
  const addedHtml = docs.clusters.filter(c => byCl[c[0]]).map(([k, label, color]) =>
    `<div class="grp"><div class="gh" style="color:${color}">${label} (${byCl[k].length})</div>${byCl[k].map(n => `<span class="chip inl${T[n].legacy ? " leg" : ""}">${n}${n === "store_settings" ? " (thay stores)" : n === "inventories" ? " (thay store_inventories)" : ""}</span>`).join(" ")}</div>`).join("");
  const keptHtml = kept.map(n => `<span class="chip inl${T[n].legacy ? " leg" : ""}">${n}</span>`).join(" ");
  const body = `<div class="cmp">
    <div class="ccol">
      <div class="box"><h3>ERD ban đầu (đã duyệt): ${OLD.length} bảng → hiện tại: 64 bảng</h3>
        <table class="tb big"><tr><th>Nội dung</th><th class="r">Số bảng</th></tr>
        <tr><td>Giữ nguyên tên (nhiều bảng được thêm cột)</td><td class="r">${kept.length}</td></tr>
        <tr><td>Đổi thiết kế, thay bằng bảng khác</td><td class="r">${removed.length}</td></tr>
        <tr><td>Thêm mới theo nghiệp vụ phát sinh</td><td class="r">${added.length}</td></tr>
        <tr><td><b>Tổng hiện tại</b></td><td class="r"><b>64</b></td></tr></table></div>
      <div class="box"><h3>Thay đổi thiết kế (không mất dữ liệu nghiệp vụ)</h3>
        <table class="tb"><tr><th>ERD ban đầu</th><th>Hiện tại</th><th>Lý do</th></tr>
        <tr><td>stores</td><td>store_settings</td><td>Chuyển từ nhiều cửa hàng sang một cửa hàng: thông tin cửa hàng thành 1 dòng cấu hình (tên, địa chỉ, SĐT, tài khoản nhận tiền).</td></tr>
        <tr><td>store_inventories</td><td>inventories</td><td>Một kho chung cho online và tại quầy: giữ cột tồn kho, vị trí kệ; bỏ store_id.</td></tr>
        <tr><td>store_id ở invoices, pos_shifts, staff_profiles</td><td>bỏ cột</td><td>Chỉ còn một cửa hàng nên không cần.</td></tr>
        <tr><td>6 cột thiết kế áo trong custom_requests</td><td>custom_request_items</td><td>Một yêu cầu custom có nhiều áo (áo 1, áo 2), mỗi áo một dòng.</td></tr></table></div>
      <div class="box"><h3>${kept.length} bảng giữ nguyên tên</h3><div>${keptHtml}</div>
        <p class="note"><span class="chip leg inl">bảng</span> nền xám: vẫn giữ đủ trong CSDL, ứng dụng hiện tại thay bằng luồng mới (combo → mua theo cặp; custom kiểu cũ → custom_inquiries; invoice_returns → return_requests + pos_returns).</p></div>
    </div>
    <div class="ccol"><div class="box"><h3>${added.length} bảng thêm mới, theo phân hệ</h3>${addedHtml}</div></div>
  </div>`;
  return pageFrame(8, "7. Đối chiếu với ERD ban đầu", `ERD ban đầu: LoveTee_SQLServer_DB_Reviewed_By_Teacher.sql (28/09/2026) · hiện tại: sau 41 migration`, body, false);
}

const pages = [overviewPage(), ...PAGES.map(modulePage), comparePage()];
const allFk = S.tables.reduce((a, t) => a + t.columns.filter(c => c.fk).length, 0);
if (drawn.size !== allFk) fail(`vẽ ${drawn.size}/${allFk} khóa ngoại`);

const css = `
@page { size: 420mm 297mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; background: #e2e8f0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { position: relative; width: ${PW}px; height: ${PH}px; background: #fff; overflow: hidden; page-break-after: always; margin: 0 auto 20px; }
@media print { body { background: #fff; } .page { margin: 0; } }
header { position: absolute; left: ${MX}px; right: ${MX}px; top: 22px; height: 56px; display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; }
h1 { font-size: 25px; font-weight: 800; letter-spacing: -0.2px; }
.sub { font-size: 12.5px; color: #475569; margin-top: 2px; }
.brand { text-align: right; font-weight: 800; font-size: 15px; color: #be123c; line-height: 1.2; }
.brand small { font-weight: 600; font-size: 11.5px; color: #475569; }
footer { position: absolute; left: ${MX}px; right: ${MX}px; bottom: 10px; display: flex; flex-direction: column; gap: 4px; font-size: 10.5px; color: #475569; border-top: 1px solid #cbd5e1; padding-top: 5px; }
.legend { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
.legend > span { display: inline-flex; align-items: center; gap: 4px; }
.fr { white-space: nowrap; text-align: right; }
.legchip { background: #64748b; color: #fff; padding: 0 5px; border-radius: 3px; font-size: 9px; }
svg.lines { position: absolute; left: 0; top: 0; z-index: 1; }
.card { position: absolute; z-index: 2; background: #fff; border: 1.2px solid #334155; border-radius: 5px; overflow: hidden; }
.card .head { height: ${HEAD}px; padding: 0 7px; display: flex; align-items: center; justify-content: space-between; color: #fff; font-weight: 700; font-size: 12.5px; }
.card.legacy { border-style: dashed; border-color: #64748b; }
.card.legacy .head { background: #64748b !important; }
.flag { font-size: 8.5px; font-weight: 600; background: rgba(255,255,255,.25); padding: 1px 4px; border-radius: 3px; }
.row { height: ${ROW}px; display: flex; align-items: center; padding: 0 6px; font-size: 10.6px; color: #334155; border-top: 1px solid #f1f5f9; }
.row.nn .n { font-weight: 700; color: #0f172a; }
.row .n { flex: 1; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.row .ty { color: #64748b; font-size: 9.6px; margin-left: 4px; white-space: nowrap; }
.b { display: inline-block; width: 22px; font-size: 8.2px; font-weight: 800; text-align: center; border-radius: 2px; margin-right: 4px; flex: none; line-height: 11px; }
.b.pk { background: #fef3c7; color: #92400e; }
.b.fk { background: #dbeafe; color: #1e40af; }
.b.uq { background: #f3e8ff; color: #6b21a8; }
.b.mini { margin-left: -2px; }
.card.ghost { border: 1.4px dashed; background: #f8fafc; }
.card.ghost .head { background: transparent; font-size: 11px; gap: 4px; }
.card.ghost .head span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.card.ghost .pg { font-size: 9.5px; font-weight: 600; color: #64748b; }
.ghostchip { border: 1.3px dashed #64748b; padding: 0 5px; border-radius: 3px; font-size: 9px; }
.ov { position: absolute; left: ${MX}px; right: ${MX}px; top: 96px; bottom: 50px; display: flex; gap: 22px; }
.mods { flex: 1; display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; align-content: start; }
.mod { border: 2px solid; border-radius: 7px; overflow: hidden; }
.mh { color: #fff; font-weight: 700; font-size: 14.5px; padding: 8px 10px; display: flex; justify-content: space-between; gap: 6px; }
.mh span:last-child { font-weight: 600; font-size: 10.5px; opacity: .95; white-space: nowrap; }
.chips { padding: 9px; display: flex; flex-direction: column; gap: 5px; }
.chip { display: flex; justify-content: space-between; font-size: 13px; padding: 3px 8px; background: #f1f5f9; border-radius: 3px; font-weight: 600; }
.chip .cn { color: #64748b; font-weight: 400; font-size: 11.5px; }
.chip.leg { background: #e2e8f0; color: #64748b; font-style: italic; }
.chip.inl { display: inline-block; margin: 2px 1px; font-size: 12px; }
.side { width: 430px; display: flex; flex-direction: column; gap: 9px; }
.stat { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.stat div { background: #fff1f2; border: 1px solid #fecdd3; border-radius: 7px; text-align: center; padding: 8px 0; }
.stat b { display: block; font-size: 26px; color: #be123c; line-height: 1.1; }
.stat span { font-size: 11px; color: #475569; }
h3 { font-size: 14px; margin-top: 4px; }
.tb { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.tb th, .tb td { border: 1px solid #cbd5e1; padding: 4px 7px; text-align: left; vertical-align: top; }
.tb th { background: #f1f5f9; }
.tb .r { text-align: right; }
.tb.big { font-size: 13px; }
.flow { font-size: 12.5px; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; }
.note { font-size: 12px; color: #475569; line-height: 1.45; }
.cmp { position: absolute; left: ${MX}px; right: ${MX}px; top: 96px; bottom: 50px; display: flex; gap: 22px; }
.ccol { flex: 1; display: flex; flex-direction: column; gap: 14px; }
.box { border: 1px solid #cbd5e1; border-radius: 7px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; }
.grp { font-size: 11px; }
.gh { font-weight: 700; font-size: 12.5px; margin: 4px 0 2px; }
`;
fs.writeFileSync(outPath, `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>ERD CSDL LoveTee - khổ A3</title><style>${css}</style></head><body>
${pages.join("\n")}
<script>const p=new URLSearchParams(location.search).get("page");if(p){document.querySelectorAll(".page").forEach((e,i)=>{if(i+1!=p)e.remove();else e.style.margin="0"});document.body.style.background="#fff";}</script>
</body></html>`);
console.log(`OK: 8 trang, ${drawn.size} khóa ngoại`);
