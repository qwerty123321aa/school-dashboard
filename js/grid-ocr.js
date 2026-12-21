import { days, short } from './calendar.js';
import { subjectMap, key } from './parse.js';

// Flatten local illumination, then suppress long thin table rules. Preserves
// neighbouring characters and small subscripts better than one global threshold.
export function cleanPage(source, stripRules = true) {
  const { width: w, height: h } = source;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0);
  const frame = g.getImageData(0, 0, w, h),
    pix = frame.data;
  const step = w + 1,
    total = new Uint32Array(step * (h + 1));
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let x = 0; x < w; x++) {
      acc += pix[4 * (y * w + x)];
      const k = y * step + x + 1;
      total[k + step] = total[k] + acc;
    }
  }
  const radius = Math.max(14, Math.min(52, Math.round(Math.max(w, h) / 42)));
  for (let y = 0; y < h; y++) {
    const a = Math.max(0, y - radius),
      b = Math.min(h, y + radius + 1);
    for (let x = 0; x < w; x++) {
      const l = Math.max(0, x - radius),
        r = Math.min(w, x + radius + 1);
      const mean =
        (total[b * step + r] - total[a * step + r] - total[b * step + l] + total[a * step + l]) /
        ((b - a) * (r - l));
      const i = 4 * (y * w + x);
      pix[i] = pix[i + 1] = pix[i + 2] = 255 + (pix[i] - mean + 10) * 4.5;
    }
  }
  if (stripRules) {
    for (const vertical of [false, true]) {
      const len = vertical ? h : w,
        cross = vertical ? w : h;
      for (let j = 0; j < cross; j++) {
        const base = vertical ? j : j * w,
          delta = vertical ? w : 1;
        let ink = 0;
        for (let z = 0; z < len; z++) if (pix[4 * (base + z * delta)] < 145) ink++;
        if (ink < len * 0.59) continue;
        for (let z = 0; z < len; z++) {
          const i = 4 * (base + z * delta);
          pix[i] = pix[i + 1] = pix[i + 2] = 255;
        }
      }
    }
  }
  g.putImageData(frame, 0, 0);
  return canvas;
}

// Correct for uneven photographed rows near expected boundaries.
function dividers(n, len, cross, pix, vertical) {
  const cell = len / n;
  return Array.from({ length: n + 1 }, (_, i) => {
    let best = Math.round(i * cell),
      max = 0.33;
    for (let x = Math.max(0, Math.floor(cell * (i - 0.34))); x < Math.min(len, cell * (i + 0.34)); x++) {
      let ink = 0;
      for (let y = 0; y < cross; y++) if (pix[(vertical ? y * len + x : x * cross + y) * 4] < 155) ink++;
      const score = ink / cross - 0.27 * Math.abs(x / cell - i);
      if (score > max) {
        best = x;
        max = score;
      }
    }
    return best;
  });
}
export function subjectGrid(source, count, rows) {
  const norm = cleanPage(source, false);
  const w = norm.width,
    h = norm.height;
  if (w < count * 24 || h < rows * 9)
    throw Error('Слишком мелкие ячейки. Выберите более крупное фото или уменьшите число строк.');
  const pix = norm.getContext('2d').getImageData(0, 0, w, h).data;
  const xs = dividers(count, w, h, pix, true),
    ys = dividers(rows, h, w, pix, false);
  const strip = document.createElement('canvas');
  const pitch = 90;
  strip.width = 610;
  strip.height = pitch * rows * count;
  const g = strip.getContext('2d', { willReadFrequently: true });
  g.fillStyle = 'white';
  g.fillRect(0, 0, strip.width, strip.height);
  const filled = [],
    rects = [];
  for (let i = 0; i < count; i++)
    for (let j = 0; j < rows; j++) {
      rects.push([xs[i], ys[j], xs[i + 1] - xs[i], ys[j + 1] - ys[j]]);
      const dx = xs[i + 1] - xs[i],
        dy = ys[j + 1] - ys[j];
      const mx = Math.max(2, Math.round(dx * 0.03)),
        my = Math.max(2, Math.round(dy * 0.105));
      const sw = dx - 2 * mx,
        sh = dy - 2 * my;
      if (sw < 5 || sh < 4) throw Error('Проверьте границы таблицы и число строк.');
      const ratio = Math.min(562 / sw, 53 / sh),
        k = i * rows + j;
      g.drawImage(
        norm,
        xs[i] + mx,
        ys[j] + my,
        sw,
        sh,
        22,
        k * pitch + (pitch - sh * ratio) / 2,
        sw * ratio,
        sh * ratio,
      );
      let dark = 0;
      for (let y = ys[j] + my; y < ys[j + 1] - my; y += 2)
        for (let x = xs[i] + mx; x < xs[i + 1] - mx; x += 2) if (pix[4 * (y * w + x)] < 115) dark++;
      filled.push((dark * 4) / (sw * sh) > 0.009);
    }
  return { strip, pitch, filled, rects };
}

// Offer single-character repairs only when the dictionary points to one
// subject. Never infer a room from a previous lesson or a similar name.
function repair(value, map) {
  const k = key(value);
  if (k.length < 4 || k.length > 27) return;
  const found = new Set();
  for (const [code, name] of map) {
    if (Math.abs(code.length - k.length) > 1) continue;
    let i = 0;
    while (i < k.length && k[i] === code[i]) i++;
    if (k.slice(i + Number(k.length >= code.length)) === code.slice(i + Number(code.length >= k.length)))
      found.add(name);
  }
  if (found.size === 1) return [...found][0];
}
export function identify(text, map) {
  const value = text
    .replace(/[|_{}\[\]«»'‘’"“”„`!]/g, ' ')
    .replace(/^[\s.,—-]+|[\s.,:—-]+$/g, '')
    .replace(/\s+/g, ' ');
  if (!value) return { value: '', check: true };
  const parts = value.match(/^(.+?)(?:\s*(?:каб\.?|№)?\s*(\d{1,4}[а-яa-z]?))?$/i);
  const name = parts?.[1] || value;
  const exact = map.get(key(name));
  const first = name.match(/^([а-яё.]{3,})\s+[\/\d?]/i);
  const suggested = exact || repair(name, map) || (first && map.get(key(first[1])));
  return {
    value: suggested ? suggested + (parts?.[2] ? ' ' + parts[2] : '') : value,
    check: !exact || /[!?/]/.test(text),
  };
}
export function resolveGrid(data, grid, count, rows, day, s) {
  const map = subjectMap(s);
  const cells = Array.from({ length: rows * count }, () => []);
  for (const block of data.blocks || [])
    for (const par of block.paragraphs)
      for (const line of par.lines) {
        const i = Math.floor((line.bbox.y0 + line.bbox.y1) / (2 * grid.pitch));
        cells[i]?.push(line);
      }
  const flags = [],
    review = [];
  const text = Array.from({ length: count }, (_, i) => {
    const d = count === 1 ? day : i + 1;
    const entries = [];
    for (let j = 0; j < rows; j++) {
      const idx = i * rows + j,
        lines = cells[idx];
      const raw = lines.map((l) => l.text.trim()).join(' ');
      const { value, check } = identify(raw, map);
      if (!value && !grid.filled[idx]) continue;
      const label = short[d] + ' ' + (j + 1);
      const flagged = check || lines.some((l) => l.confidence < 74);
      if (flagged) flags.push(label);
      review.push({ label, day: d, slot: j + 1, rect: grid.rects[idx], value: value || '?', flagged });
      entries.push(j + 1 + ' ' + (value || '?'));
    }
    return entries.length ? [days[d], ...entries].join('\n') : '';
  })
    .filter(Boolean)
    .join('\n');
  return { text, flags, review };
}

// Keep the editable transcript in sync until the user switches to plain text.
export function comparePhoto(form, source, rows) {
  const target = form.querySelector('.scan-review'),
    text = form.elements.source;
  target.replaceChildren();
  const summary = document.createElement('summary');
  summary.textContent = 'Сверить строки с фото · ' + rows.length;
  target.append(summary);
  target.hidden = false;
  target.open = rows.some((r) => r.flagged);
  const sync = () => {
    let last = -1,
      lines = [];
    for (const r of rows) {
      const value = r.value.trim();
      if (!value) continue;
      if (r.day !== last) lines.push(days[(last = r.day)]);
      lines.push(r.slot + ' ' + value);
    }
    text.value = lines.join('\n');
  };
  for (const r of rows) {
    const label = document.createElement('label');
    const img = document.createElement('canvas'),
      field = document.createElement('input');
    const [x, y, w, h] = r.rect;
    img.width = Math.min(w, 432);
    img.height = Math.min(170, Math.round((h * img.width) / w));
    img.getContext('2d').drawImage(source, x, y, w, h, 0, 0, img.width, img.height);
    const name = document.createElement('strong');
    name.textContent = r.label;
    if (r.flagged) {
      name.textContent += ' · проверить';
      label.className = 'check-scan';
    }
    field.value = r.value;
    field.maxLength = 130;
    field.placeholder = 'Пусто · пропустить';
    field.setAttribute('aria-label', r.label);
    field.oninput = () => {
      r.value = field.value;
      sync();
    };
    label.append(name, img, field);
    target.append(label);
  }
}
