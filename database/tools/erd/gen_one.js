// ERD một trang A3 ngang: 64 bảng, mỗi bảng hiện khóa chính + khóa ngoại, đủ 125 quan hệ.
// node gen_one.js <schema.json> <out.html>
const fs = require("fs");
const path = require("path");
const [, , schemaPath, outPath] = process.argv;
const S = JSON.parse(fs.readFileSync(schemaPath, "utf8"));
const docs = require(path.join(__dirname, "erd_docs.js"));
const T = Object.fromEntries(S.tables.map(t => [t.name, t]));
const COLOR = Object.fromEntries(docs.clusters.map(c => [c[0], c[2]]));
const fail = m => { console.error("LỖI: " + m); process.exit(1); };

const PW = 1587, PH = 1123, MX = 26, TOP = 66, BOTTOM = PH - 40;
const ROW = 15, HEAD = 20, W = 160, GAP_Y = 9;
const keyCols = t => t.columns.filter(c => c.pk || c.fk);

// "~bảng" = bản sao (nét đứt) để đường nối ngắn; số = khoảng trống
const COLS = [
  ["categories", "products", "product_colors", "product_images", "product_sizes", "product_bundles", "bundle_items", "promotions", "promotion_products", "~accounts"],
  ["product_variants", "inventories", "stock_movements", "stock_documents", "vouchers", "customer_vouchers", "card_flip_plays", "cart_items", "~customer_profiles", "~milestones"],
  ["~custom_requests", "~custom_request_items", "invoice_details", "invoices", "invoice_vouchers", "invoice_histories", "payment_transactions", "invoice_refunds", "~couples"],
  ["accounts", "customer_profiles", "customer_addresses", "love_id_changes", "notifications", "store_settings", "staff_profiles", "pos_shifts", "pos_cash_movements", "pos_sale_holds", "pos_transfer_requests"],
  ["customer_bank_accounts", "wallet_transactions", "wallet_topups", "wallet_withdrawals", "payment_webhook_events", "work_shift_templates", "work_schedules", "timesheet_adjustments", "~pos_shifts", "~invoice_refunds", "~invoices"],
  ["~staff_profiles", "return_requests", "return_request_images", "return_request_lines", "pos_returns", "pos_return_lines", "invoice_returns", "invoice_return_items", "reviews", "review_images"],
  ["~invoice_details", "~product_variants", "~customer_profiles", "couples", "milestones", "~vouchers", "couple_milestone_rewards", "~customer_vouchers", "couple_greetings", "couple_point_logs", "couple_wishlists", "~products", "~accounts"],
  ["custom_samples", "custom_inquiries", "custom_inquiry_images", "custom_requests", "custom_request_items", "custom_request_histories", "custom_fee_rules", "~invoices", "~accounts"],
];

const listed = COLS.flat().filter(x => typeof x === "string" && !x.startsWith("~"));
for (const t of S.tables) if (listed.filter(n => n === t.name).length !== 1) fail(`bảng ${t.name} phải xuất hiện đúng 1 lần (đang ${listed.filter(n => n === t.name).length})`);

const gap = (PW - 2 * MX - COLS.length * W) / (COLS.length - 1);
if (gap < 22) fail("chật ngang " + gap);
const placed = {};
const report = [];
COLS.forEach((col, ci) => {
  const x = MX + ci * (W + gap);
  // chiều cao cột -> giãn đều theo chiều dọc
  const items = col.map(item => {
    if (typeof item === "number") return { space: item };
    const ghost = item.startsWith("~"); const name = ghost ? item.slice(1) : item;
    const t = T[name]; if (!t) fail("không có " + name);
    const rows = ghost ? 1 : keyCols(t).length;
    return { name, ghost, t, h: HEAD + rows * ROW + 4 };
  });
  const total = items.reduce((a, it) => a + (it.space || it.h), 0);
  const free = BOTTOM - TOP - total;
  const n = items.filter(it => !it.space).length;
  const g = Math.max(GAP_Y, Math.min(34, free / Math.max(1, n - 1)));
  report.push(`${ci + 1}:${Math.round(total + (n - 1) * GAP_Y)}`);
  if (total + (n - 1) * GAP_Y > BOTTOM - TOP) fail(`cột ${ci + 1} cao quá: ${Math.round(total + (n - 1) * GAP_Y)} > ${BOTTOM - TOP}`);
  let y = TOP;
  for (const it of items) {
    if (it.space) { y += it.space; continue; }
    const key = it.ghost ? `${it.name}#${ci}` : it.name;
    if (placed[key]) fail("lặp " + key);
    placed[key] = { ...it, x, y, w: W, col: ci };
    y += it.h + g;
  }
});

// quan hệ
const lines = [];
for (const t of S.tables) {
  const c = placed[t.name];
  keyCols(t).forEach((col, ri) => {
    if (!col.fk) return;
    const [pn, pc] = col.fk.split(".");
    const cands = [placed[pn], ...Object.keys(placed).filter(k => k.startsWith(pn + "#")).map(k => placed[k])].filter(Boolean);
    const pp = cands.sort((a, b) => (Math.abs(a.x - c.x) + Math.abs(a.y - c.y) * 0.35) - (Math.abs(b.x - c.x) + Math.abs(b.y - c.y) * 0.35))[0];
    if (!pp) fail("thiếu bảng cha " + pn);
    const pri = pp.ghost ? 0 : keyCols(pp.t).findIndex(x => x.name === pc);
    if (pri < 0) fail("pk " + pn);
    lines.push({ c, pp, col, cy: c.y + HEAD + ri * ROW + ROW / 2 + 1, py: pp.y + HEAD + pri * ROW + ROW / 2 + 1, color: COLOR[pp.t.cluster] });
  });
}
const allFk = S.tables.reduce((a, t) => a + t.columns.filter(c => c.fk).length, 0);
if (lines.length !== allFk) fail(`vẽ ${lines.length}/${allFk}`);

let svg = "";
for (const L of lines) {
  const { c, pp, cy, py } = L;
  let x1, x2, d, s1, s2;
  if (pp.col === c.col) {
    x1 = c.x + c.w; x2 = pp.x + pp.w; s1 = 1; s2 = 1;
    const bx = x1 + 14 + Math.min(18, Math.abs(cy - py) * 0.04);
    d = pp === c ? `M${x1},${cy} C${x1 + 20},${cy} ${x1 + 20},${py} ${x2},${py}` : `M${x1},${cy} C${bx},${cy} ${bx},${py} ${x2},${py}`;
  } else {
    const right = pp.x > c.x;
    x1 = right ? c.x + c.w : c.x; x2 = right ? pp.x : pp.x + pp.w; s1 = right ? 1 : -1; s2 = -s1;
    const k = Math.max(18, Math.abs(x2 - x1) * 0.45);
    d = `M${x1},${cy} C${x1 + s1 * k},${cy} ${x2 + s2 * k},${py} ${x2},${py}`;
  }
  const col = L.color;
  svg += `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.1" stroke-opacity="0.8"/>`;
  if (L.col.uq) svg += `<path d="M${x1 + s1 * 6},${cy - 4} V${cy + 4}" stroke="${col}" stroke-width="1.2"/>`;
  else svg += `<path d="M${x1},${cy - 4} L${x1 + s1 * 7},${cy} L${x1},${cy + 4}" fill="none" stroke="${col}" stroke-width="1.1"/>`;
  svg += `<path d="M${x2 + s2 * 4},${py - 4} V${py + 4} M${x2 + s2 * 7.5},${py - 4} V${py + 4}" stroke="${col}" stroke-width="1.1"/>`;
}

let cards = "";
for (const k in placed) {
  const { t, ghost, x, y, w, h } = placed[k];
  const color = COLOR[t.cluster];
  if (ghost) {
    const pk = t.columns.find(c => c.pk);
    cards += `<div class="card ghost" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-color:${color}"><div class="head" style="color:${color}">${t.name}</div><div class="row"><span class="b pk">PK</span>${pk.name}</div></div>`;
    continue;
  }
  const rows = keyCols(t).map(c => `<div class="row"><span class="b ${c.pk ? "pk" : "fk"}">${c.pk ? "PK" : "FK"}</span>${c.name}</div>`).join("");
  cards += `<div class="card" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-color:${color}"><div class="head" style="background:${color}">${t.name}</div>${rows}</div>`;
}
const legendModules = docs.clusters.map(c => `<span><i style="background:${c[2]}"></i>${c[1]}</span>`).join("");

const html = `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>ERD CSDL LoveTee</title><style>
@page { size: 420mm 297mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: "Segoe UI", Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { position: relative; width: ${PW}px; height: ${PH}px; overflow: hidden; background: #fff; }
h1 { position: absolute; left: ${MX}px; top: 16px; font-size: 26px; font-weight: 800; color: #0f172a; }
h1 small { font-size: 14px; font-weight: 600; color: #64748b; margin-left: 10px; }
svg { position: absolute; left: 0; top: 0; }
.card { position: absolute; background: #fff; border: 1.3px solid; border-radius: 5px; overflow: hidden; }
.head { height: ${HEAD}px; line-height: ${HEAD}px; padding: 0 6px; color: #fff; font-weight: 700; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.row { height: ${ROW}px; line-height: ${ROW}px; padding: 0 5px; font-size: 10.5px; color: #1e293b; white-space: nowrap; overflow: hidden; }
.b { display: inline-block; width: 19px; text-align: center; font-size: 7.5px; font-weight: 800; border-radius: 2px; line-height: 10px; margin-right: 4px; vertical-align: 1px; }
.pk { background: #fde68a; color: #92400e; } .fk { background: #bfdbfe; color: #1e3a8a; }
.ghost { border-style: dashed; background: #f8fafc; } .ghost .head { background: transparent; }
.legend { position: absolute; left: ${MX}px; right: ${MX}px; bottom: 12px; display: flex; flex-wrap: nowrap; gap: 10px; font-size: 10px; white-space: nowrap; color: #475569; align-items: center; }
.legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 4px; vertical-align: -1px; }
</style></head><body><section class="page">
<h1>ERD cơ sở dữ liệu LoveTee <small>64 bảng · 125 quan hệ · hiển thị khóa chính (PK) và khóa ngoại (FK)</small></h1>
<svg width="${PW}" height="${PH}">${svg}</svg>${cards}
<div class="legend">${legendModules}<span style="margin-left:auto">chân chim = phía "nhiều" · ô nét đứt = bản sao</span></div>
</section></body></html>`;
fs.writeFileSync(outPath, html);
console.log("OK", lines.length, "quan hệ; chiều cao cột:", report.join(" "), "| khả dụng", BOTTOM - TOP, "| khoảng cách", gap.toFixed(0));
