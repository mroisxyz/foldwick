// Canvas text and shape helpers: a font cache, optional letter spacing, and a rounded-rectangle
// path. Every drawing module uses these so the typography stays consistent.

import { FONT } from './config.js';

const fontCache = new Map();

export function setFont(context, size, weight = '400', family = FONT.ui) {
  const key = `${weight}|${size}|${family}`;
  let font = fontCache.get(key);
  if (font === undefined) {
    font = `${weight} ${size}px ${family}`;
    fontCache.set(key, font);
  }
  context.font = font;
}

export function text(context, value, x, y, options = {}) {
  const {
    size = 16,
    weight = '400',
    family = FONT.ui,
    color = '#ffffff',
    align = 'left',
    baseline = 'alphabetic',
    alpha = 1,
  } = options;
  setFont(context, size, weight, family);
  context.fillStyle = color;
  context.textAlign = align;
  context.textBaseline = baseline;
  context.globalAlpha = alpha;
  context.fillText(value, x, y);
  context.globalAlpha = 1;
}

/** Text with fixed extra space between letters, for small caps labels and the wordmark. */
export function spaced(context, value, x, y, options = {}) {
  const { spacing = 2, align = 'left', ...rest } = options;
  setFont(context, rest.size ?? 16, rest.weight ?? '400', rest.family ?? FONT.ui);
  const chars = String(value).split('');
  let width = 0;
  const widths = chars.map((char) => {
    const w = context.measureText(char).width;
    width += w + spacing;
    return w;
  });
  width -= spacing;
  let cursor = x;
  if (align === 'center') cursor = x - width / 2;
  else if (align === 'right') cursor = x - width;
  context.fillStyle = rest.color ?? '#ffffff';
  context.textAlign = 'left';
  context.textBaseline = rest.baseline ?? 'alphabetic';
  context.globalAlpha = rest.alpha ?? 1;
  for (let i = 0; i < chars.length; i += 1) {
    context.fillText(chars[i], cursor, y);
    cursor += widths[i] + spacing;
  }
  context.globalAlpha = 1;
  return width;
}

export function measureSpaced(context, value, options = {}) {
  const { spacing = 2, size = 16, weight = '400', family = FONT.ui } = options;
  setFont(context, size, weight, family);
  let width = 0;
  for (const char of String(value)) width += context.measureText(char).width + spacing;
  return Math.max(0, width - spacing);
}

export function roundRect(context, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}
