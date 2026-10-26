// Canvas drawing of a T-shirt mockup with the customer's print / embroidery.
// Logical size 600 x 700; callers scale for devicePixelRatio or export size.

export const CANVAS_WIDTH = 600;
export const CANVAS_HEIGHT = 700;
export const DEFAULT_SHIRT_COLOR = '#cbd5e1';
export const DISCLAIMER = 'Ảnh minh họa — bản in thực tế có thể chênh lệch nhẹ';

// ------------------------------------------------------------------ colours

/** Removes Vietnamese accents and normalises spaces: "Xanh Đen" -> "xanh den". */
export const normalizeName = (value) =>
  (value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

// Longer aliases first so "xanh navy" wins over "xanh".
const SHIRT_COLOR_ALIASES = [
  ['xanh navy', '#1e3a8a'], ['xanh den', '#1e3a8a'], ['navy', '#1e3a8a'],
  ['xanh duong', '#2563eb'], ['blue', '#2563eb'],
  ['xanh la', '#16a34a'], ['green', '#16a34a'],
  ['den', '#1f2937'], ['black', '#1f2937'],
  ['trang', '#f8fafc'], ['white', '#f8fafc'],
  ['xam', '#9ca3af'], ['gray', '#9ca3af'], ['grey', '#9ca3af'],
  ['hong', '#f9a8d4'], ['pink', '#f9a8d4'],
  ['do', '#dc2626'], ['red', '#dc2626'],
  ['be', '#e7dcc6'], ['beige', '#e7dcc6'], ['kem', '#f3ead3'], ['cream', '#f3ead3'],
  ['vang', '#facc15'], ['yellow', '#facc15'],
  ['tim', '#7c3aed'], ['purple', '#7c3aed'],
  ['nau', '#92400e'], ['brown', '#92400e'],
  ['xanh', '#2563eb'],
];

/** Shirt colour name (Vietnamese or English, any case/accents) -> hex; unknown names give a neutral grey. */
export function resolveShirtColor(colorName) {
  const name = normalizeName(colorName);
  if (!name) return DEFAULT_SHIRT_COLOR;
  if (/^#[0-9a-f]{6}$/i.test(name)) return name;
  const words = ` ${name} `;
  for (const [alias, hex] of SHIRT_COLOR_ALIASES) {
    if (name === alias || words.includes(` ${alias} `)) return hex;
  }
  return DEFAULT_SHIRT_COLOR;
}

const hexToRgb = (hex) => {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((offset) => parseInt(value.substring(offset, offset + 2), 16));
};

/** Relative luminance 0 (black) .. 1 (white). */
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** White on dark shirts, near-black on light shirts. */
export const contrastTextColor = (shirtHex) => (luminance(shirtHex) < 0.45 ? '#FFFFFF' : '#111111');

/** Lighter (amount > 0) or darker (amount < 0) version of a colour. */
export function shade(hex, amount) {
  const [r, g, b] = hexToRgb(hex).map((channel) =>
    Math.max(0, Math.min(255, Math.round(amount < 0 ? channel * (1 + amount) : channel + (255 - channel) * amount))));
  return `rgb(${r}, ${g}, ${b})`;
}

// ------------------------------------------------------------------ print areas

/** Relative print areas; chest_left is the wearer's left = the viewer's right. */
export const PRINT_AREAS = {
  front_center: { x0: 0.32, x1: 0.68, y0: 0.28, y1: 0.58, view: 'front' },
  chest_left: { x0: 0.56, x1: 0.7, y0: 0.26, y1: 0.36, view: 'front' },
  back_center: { x0: 0.28, x1: 0.72, y0: 0.22, y1: 0.6, view: 'back' },
};

export const viewOfPlacement = (placement) => PRINT_AREAS[placement]?.view || 'front';

// ------------------------------------------------------------------ fonts

const FONT_DEFINITIONS = {
  be_vietnam_pro: { family: "'Be Vietnam Pro', sans-serif", google: 'Be+Vietnam+Pro:wght@600', weight: 600 },
  dancing_script: { family: "'Dancing Script', cursive", google: 'Dancing+Script:wght@600', weight: 600 },
  pacifico: { family: "'Pacifico', cursive", google: 'Pacifico', weight: 400 },
  playfair_display: { family: "'Playfair Display', serif", google: 'Playfair+Display:wght@600', weight: 600 },
  lobster: { family: "'Lobster', cursive", google: 'Lobster', weight: 400 },
};
const FALLBACK_FONT = FONT_DEFINITIONS.be_vietnam_pro;
const fontPromises = new Map();

export const fontDefinition = (key) => FONT_DEFINITIONS[key] || FALLBACK_FONT;

/** Adds the Google Fonts stylesheet once (Vietnamese subset) and waits until the glyphs can be drawn. */
export function ensureFontLoaded(key, sampleText = 'Aa') {
  const definition = fontDefinition(key);
  if (typeof document === 'undefined') return Promise.resolve();
  const cacheKey = `${key}|${sampleText}`;
  if (fontPromises.has(cacheKey)) return fontPromises.get(cacheKey);

  const stylesheetLoaded = new Promise((resolve) => {
    const selector = `link[data-custom-font="${key}"]`;
    const existing = document.querySelector(selector);
    if (existing) {
      if (existing.dataset.loaded === 'true') resolve();
      else {
        existing.addEventListener('load', resolve, { once: true });
        existing.addEventListener('error', resolve, { once: true });
      }
      return;
    }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${definition.google}&subset=vietnamese&display=swap`;
    link.dataset.customFont = key;
    link.addEventListener('load', () => { link.dataset.loaded = 'true'; resolve(); }, { once: true });
    link.addEventListener('error', resolve, { once: true });
    document.head.appendChild(link);
  });

  const promise = stylesheetLoaded
    .then(() => document.fonts.load(`${definition.weight} 48px ${definition.family}`, sampleText))
    .catch(() => undefined);
  fontPromises.set(cacheKey, promise);
  return promise;
}

// ------------------------------------------------------------------ images

const imageCache = new Map();

/** Loads an image; server images use CORS so the canvas stays exportable. */
export function loadImage(src) {
  if (!src) return Promise.resolve(null);
  if (imageCache.has(src)) return imageCache.get(src);
  const promise = new Promise((resolve, reject) => {
    const image = new Image();
    if (!src.startsWith('blob:') && !src.startsWith('data:')) image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Không tải được ảnh ${src}`));
    image.src = src;
  });
  imageCache.set(src, promise);
  promise.catch(() => imageCache.delete(src));
  return promise;
}

// ------------------------------------------------------------------ shirt

function shirtPath(view) {
  const path = new Path2D();
  path.moveTo(232, 92);
  path.lineTo(150, 118);
  path.lineTo(58, 212);
  path.lineTo(108, 284);
  path.lineTo(160, 240);
  path.lineTo(162, 628);
  path.quadraticCurveTo(300, 646, 438, 628);
  path.lineTo(440, 240);
  path.lineTo(492, 284);
  path.lineTo(542, 212);
  path.lineTo(450, 118);
  path.lineTo(368, 92);
  // the back has a higher, shallower collar than the front
  path.quadraticCurveTo(300, view === 'back' ? 112 : 158, 232, 92);
  path.closePath();
  return path;
}

function drawShirt(ctx, shirtHex, view) {
  const body = shirtPath(view);

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.18)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = shirtHex;
  ctx.fill(body);
  ctx.restore();

  // soft side shading for volume
  ctx.save();
  ctx.clip(body);
  const sides = ctx.createLinearGradient(60, 0, 540, 0);
  sides.addColorStop(0, 'rgba(0, 0, 0, 0.12)');
  sides.addColorStop(0.28, 'rgba(0, 0, 0, 0)');
  sides.addColorStop(0.72, 'rgba(0, 0, 0, 0)');
  sides.addColorStop(1, 'rgba(0, 0, 0, 0.12)');
  ctx.fillStyle = sides;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const top = ctx.createLinearGradient(0, 90, 0, 640);
  top.addColorStop(0, 'rgba(255, 255, 255, 0.10)');
  top.addColorStop(1, 'rgba(0, 0, 0, 0.06)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // sleeve seams and fold hints
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.10)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(150, 118); ctx.quadraticCurveTo(165, 180, 160, 240);
  ctx.moveTo(450, 118); ctx.quadraticCurveTo(435, 180, 440, 240);
  ctx.moveTo(84, 252); ctx.lineTo(132, 262);
  ctx.moveTo(516, 252); ctx.lineTo(468, 262);
  ctx.stroke();
  ctx.restore();

  // outline
  ctx.strokeStyle = shade(shirtHex, -0.28);
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.stroke(body);

  // collar rib
  ctx.beginPath();
  ctx.moveTo(232, 92);
  ctx.quadraticCurveTo(300, view === 'back' ? 112 : 158, 368, 92);
  ctx.strokeStyle = shade(shirtHex, -0.18);
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = shade(shirtHex, 0.12);
  ctx.lineWidth = 2;
  ctx.stroke();

  // hem stitch
  ctx.beginPath();
  ctx.setLineDash([6, 6]);
  ctx.moveTo(170, 612);
  ctx.quadraticCurveTo(300, 628, 430, 612);
  ctx.strokeStyle = shade(shirtHex, -0.2);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.setLineDash([]);
}

// ------------------------------------------------------------------ content

/** Splits text into `lines` lines, balancing the widths. */
function splitLines(ctx, text, lines) {
  if (lines === 1) return [text];
  const words = text.split(' ');
  if (words.length < 2) return [text];
  let best = [text];
  let bestWidth = Infinity;
  for (let index = 1; index < words.length; index += 1) {
    const candidate = [words.slice(0, index).join(' '), words.slice(index).join(' ')];
    const width = Math.max(...candidate.map((line) => ctx.measureText(line).width));
    if (width < bestWidth) {
      bestWidth = width;
      best = candidate;
    }
  }
  return best;
}

/** Largest font size (max 2 lines) for which the text fits the rectangle. */
function fitText(ctx, text, rect, definition) {
  let best = null;
  for (const lineCount of [1, 2]) {
    for (let size = Math.floor(rect.h / lineCount / 1.2); size >= 8; size -= 1) {
      ctx.font = `${definition.weight} ${size}px ${definition.family}`;
      const lines = splitLines(ctx, text, lineCount);
      const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
      if (widest <= rect.w * 0.96 && lines.length * size * 1.18 <= rect.h) {
        if (!best || size > best.size) best = { size, lines };
        break;
      }
    }
  }
  return best || { size: 8, lines: [text] };
}

function drawText(ctx, text, rect, item, shirtHex) {
  const definition = fontDefinition(item.fontStyle);
  const { size, lines } = fitText(ctx, text, rect, definition);
  const color = item.textColor || contrastTextColor(shirtHex);
  ctx.save();
  ctx.font = `${definition.weight} ${size}px ${definition.family}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lineHeight = size * 1.18;
  const startY = rect.y + rect.h / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, index) => {
    const x = rect.x + rect.w / 2;
    const y = startY + index * lineHeight;
    if (item.customType === 'embroidery') {
      // thread look: thin darker outline and a slight raised shadow
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 2.5;
      ctx.shadowOffsetY = 1;
      ctx.lineWidth = Math.max(1, size / 18);
      ctx.strokeStyle = shade(color.startsWith('#') ? color : '#111111', -0.35);
      ctx.strokeText(line, x, y);
      ctx.shadowColor = 'transparent';
    }
    ctx.fillStyle = color;
    ctx.fillText(line, x, y);
  });
  ctx.restore();
}

function drawImageContained(ctx, image, rect) {
  const scale = Math.min(rect.w / image.width, rect.h / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  ctx.drawImage(image, rect.x + (rect.w - width) / 2, rect.y + (rect.h - height) / 2, width, height);
}

/**
 * Draws the whole mockup. item: { customType, placement, textContent, fontStyle, textColor, imageSrc }.
 * Returns once fonts and images are loaded and drawn.
 */
export async function renderShirt(canvas, { color, item, view = 'front', scale = 1, background = '#ffffff', showDisclaimer = true }) {
  const shirtHex = resolveShirtColor(color);
  const text = item?.textContent?.trim();
  const area = item ? PRINT_AREAS[item.placement] : null;
  const showContent = Boolean(area && area.view === view);

  // load everything first, then draw synchronously (no half-drawn frames)
  if (showContent && text) await ensureFontLoaded(item.fontStyle || 'be_vietnam_pro', text);
  let image = null;
  if (showContent && item.imageSrc && item.customType !== 'embroidery') {
    image = await loadImage(item.imageSrc).catch(() => null);
  }

  canvas.width = Math.round(CANVAS_WIDTH * scale);
  canvas.height = Math.round(CANVAS_HEIGHT * scale);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }

  drawShirt(ctx, shirtHex, view);

  if (showContent) {
    const rect = {
      x: area.x0 * CANVAS_WIDTH,
      y: area.y0 * CANVAS_HEIGHT,
      w: (area.x1 - area.x0) * CANVAS_WIDTH,
      h: (area.y1 - area.y0) * CANVAS_HEIGHT,
    };
    if (image && text) {
      drawImageContained(ctx, image, { ...rect, h: rect.h * 0.7 });
      drawText(ctx, text, { ...rect, y: rect.y + rect.h * 0.7, h: rect.h * 0.3 }, item, shirtHex);
    } else if (image) {
      drawImageContained(ctx, image, rect);
    } else if (text) {
      drawText(ctx, text, rect, item, shirtHex);
    }
  }

  if (showDisclaimer) {
    ctx.font = '400 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#64748b';
    ctx.fillText(DISCLAIMER, CANVAS_WIDTH / 2, CANVAS_HEIGHT - 14);
  }
  return canvas;
}

/** True when the canvas can be exported (not tainted by an image without CORS). */
export function isCanvasExportable(canvas) {
  try {
    canvas.getContext('2d').getImageData(0, 0, 1, 1);
    return true;
  } catch {
    return false;
  }
}
