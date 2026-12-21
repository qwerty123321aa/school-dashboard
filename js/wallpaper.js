import { save } from './ui.js';

const names = ['Графит', 'Тайга', 'Орбита', 'Киноварь', 'Утренний свет', 'Лёд'];
const defaults = { id: 'none', blur: 0, dim: 0, transparency: 0, tone: 'auto' };
const limits = { blur: 24, dim: 95, transparency: 100 };
const titles = { blur: 'Размытие', dim: 'Затемнение', transparency: 'Прозрачность карточек' };
const maxLength = 1100000;

export function validWallpaper(w) {
  if (w === undefined) return true;
  if (
    !w ||
    !['none', 'custom', ...names.map((_, i) => String(i + 1))].includes(w.id) ||
    !['auto', 'theme', 'light', 'dark'].includes(w.tone) ||
    !Object.entries(limits).every(([k, max]) => Number.isInteger(w[k]) && w[k] >= 0 && w[k] <= max)
  )
    return false;
  if (w.photo === undefined) return w.id !== 'custom';
  return (
    typeof w.photo === 'string' &&
    w.photo.length <= maxLength &&
    /^data:image\/(?:webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(w.photo) &&
    w.photo.split(',')[1].length % 4 === 0 &&
    Number.isInteger(w.brightness) &&
    w.brightness >= 0 &&
    w.brightness <= 255
  );
}

function source(w) {
  if (w.id === 'none') return '';
  return w.id === 'custom' ? w.photo : './wallpapers/' + w.id + '.webp';
}
function contrast(w) {
  if (w.id === 'none' || w.tone === 'theme') return null;
  if (w.tone !== 'auto') return w.tone;
  const level = w.id === 'custom' ? w.brightness : Number(w.id) > 4 ? 222 : 40;
  return level * (1 - w.dim / 100) > 136 ? 'light' : 'dark';
}

// A URL is used for the decoded photo so the CSS tree never inherits the file contents.
function imageURL() {
  let current = '',
    url = '';
  return (src) => {
    if (src === current) return url;
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    current = src;
    url = src;
    if (src.startsWith('data:')) {
      const [tag, bytes] = src.split(',');
      url = URL.createObjectURL(
        new Blob([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], { type: tag.slice(5, -7) }),
      );
    }
    return url;
  };
}
const liveImage = imageURL();
function styleLayer(el, w, url) {
  el.style.setProperty('--wall-image', url ? 'url("' + url + '")' : 'none');
  el.style.setProperty('--wall-blur', (url ? w.blur : 0) + 'px');
  el.style.setProperty('--wall-dim', url ? w.dim / 100 : 0);
  el.style.setProperty('--wall-opacity', 100 - w.transparency + '%');
}
export function applyWallpaper(w = defaults, theme) {
  const root = document.documentElement;
  root.toggleAttribute('data-wall', w.id !== 'none');
  root.toggleAttribute('data-translucent', w.transparency > 0);
  styleLayer(root, w, liveImage(source(w)));
  const target = contrast(w);
  if (!target) return theme;
  // Retain a compatible palette and never overwrite the profile's actual theme.
  if (target === 'light' && ['light', 'material'].includes(theme)) return theme;
  if (target === 'dark' && ['midnight', 'glass', 'dark'].includes(theme)) return theme;
  return target;
}

async function prepare(file) {
  if (file.size > 20 * 1024 * 1024) throw Error('Выберите изображение до 20 МБ.');
  if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type))
    throw Error('Подойдут JPG, PNG или WebP.');
  const url = URL.createObjectURL(file),
    img = new Image();
  try {
    img.src = url;
    await img.decode().catch(() => {
      throw Error('Не удалось открыть изображение. Выберите другой файл.');
    });
    const canvas = document.createElement('canvas'),
      ctx = canvas.getContext('2d', { alpha: false });
    // Downsample locally, discard metadata and bound the size of the profile snapshots.
    for (const max of [2400, 1600, 1080]) {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(scale * img.naturalWidth));
      canvas.height = Math.max(1, Math.round(scale * img.naturalHeight));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let photo = canvas.toDataURL('image/webp', 0.84);
      if (!photo.startsWith('data:image/webp;')) photo = canvas.toDataURL('image/jpeg', 0.82);
      if (photo.length > maxLength || !photo.startsWith('data:image/')) continue;
      canvas.width = canvas.height = 12;
      ctx.drawImage(img, 0, 0, 12, 12);
      const px = ctx.getImageData(0, 0, 12, 12).data;
      let total = 0;
      for (let i = 0; i < px.length; i += 4) total += 0.213 * px[i] + 0.715 * px[i + 1] + 0.072 * px[i + 2];
      return { id: 'custom', photo, brightness: Math.round(total / 144) };
    }
    throw Error('Не удалось уменьшить фото. Выберите файл меньшего размера.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function wallpaperPanel(c) {
  const w = { ...defaults, ...c.data().wallpaper },
    previewURL = imageURL();
  const tile = (id, title) => '<button type="button" data-wall-id="' + id + '"><i></i>' + title + '</button>';
  c.modal(
    'Фон и карточки',
    '<div id="walls"><div class="wall-preview"><div class="wall-sample"><small>Предпросмотр</small><strong></strong></div></div>' +
      '<div class="wall-grid">' +
      names.map((n, i) => tile(i + 1, n)).join('') +
      tile('none', 'Без фона') +
      tile('custom', 'Моё фото') +
      '<button type="button" id="wall-pick"><i>＋</i>Загрузить</button></div>' +
      '<input type="file" id="wall-file" accept="image/jpeg,image/png,image/webp" hidden>' +
      '<div role="status" id="wall-message"></div>' +
      Object.keys(limits)
        .map(
          (k) =>
            '<label class="wall-control"><span>' +
            titles[k] +
            ' <span class="wall-value" aria-hidden="true"></span></span><input type="range" min="0" max="' +
            limits[k] +
            '" name="' +
            k +
            '"></label>',
        )
        .join('') +
      '<label>Цвет текста и карточек<select name="tone"><option value="auto">По яркости фона</option><option value="theme">Как в моей теме</option><option value="dark">Светлый текст</option><option value="light">Тёмный текст</option></select></label>' +
      '<div class="tools"><button type="button" id="wall-reset">Сбросить</button><button type="button" id="wall-remove">Удалить фото</button></div>' +
      '<p class="hint">JPG, PNG или WebP до 20 МБ. Фото останется в этом профиле и его резервных копиях. В общий шаблон недели оно не попадёт.</p></div>' +
      save,
    () =>
      c.update((n) => {
        n.wallpaper = { ...w };
      }, 'Фон и карточки'),
  );
  const sheet = document.querySelector('#sheet'),
    form = sheet.querySelector('form'),
    find = (q) => form.querySelector(q);
  const preview = find('.wall-preview'),
    file = find('#wall-file'),
    msg = find('#wall-message'),
    submit = find('[type=submit]');
  const choices = form.querySelectorAll('[data-wall-id]');
  const label = () =>
    w.id === 'none' ? 'Фон темы' : w.id === 'custom' ? 'Моё фото' : names[Number(w.id) - 1];
  function paint() {
    const photo = previewURL(w.photo || '');
    for (const b of choices) {
      const id = b.dataset.wallId;
      b.setAttribute('aria-pressed', String(w.id === id));
      b.hidden = id === 'custom' && !photo;
      const src = id === 'custom' ? photo : source({ id });
      b.firstChild.style.backgroundImage = src ? 'url("' + src + '")' : 'none';
    }
    find('#wall-remove').hidden = !photo;
    for (const k of Object.keys(limits)) {
      const range = form.elements[k];
      range.disabled = w.id === 'none' && k !== 'transparency';
      range.value = w[k];
      const value = w[k] + (k === 'blur' ? ' px' : '%');
      range.setAttribute('aria-valuetext', value);
      range.closest('label').querySelector('.wall-value').textContent = value;
    }
    form.elements.tone.value = w.tone;
    form.elements.tone.disabled = w.id === 'none';
    preview.querySelector('strong').textContent = label();
    const original = c.data().theme;
    const systemLight = original === 'system' && matchMedia('(prefers-color-scheme: light)').matches;
    preview.dataset.tone =
      contrast(w) ||
      (original === document.documentElement.dataset.theme
        ? 'theme'
        : ['light', 'material'].includes(original) || systemLight
          ? 'light'
          : 'dark');
    styleLayer(preview, w, w.id === 'custom' ? photo : source(w));
  }
  for (const b of choices)
    b.onclick = () => {
      w.id = b.dataset.wallId;
      paint();
    };
  for (const k of Object.keys(limits))
    form.elements[k].oninput = (e) => {
      w[k] = e.target.valueAsNumber;
      paint();
    };
  form.elements.tone.onchange = (e) => {
    w.tone = e.target.value;
    paint();
  };
  find('#wall-reset').onclick = () => {
    Object.assign(w, defaults);
    msg.textContent = '';
    paint();
  };
  find('#wall-remove').onclick = () => {
    delete w.photo;
    delete w.brightness;
    if (w.id === 'custom') w.id = 'none';
    msg.textContent = 'После сохранения фото останется только в прежних резервных копиях.';
    paint();
  };
  find('#wall-pick').onclick = () => file.click();
  file.onchange = async () => {
    const image = file.files[0];
    file.value = '';
    if (!image) return;
    submit.disabled = true;
    find('#walls').inert = true;
    msg.textContent = 'Подготовка фото…';
    try {
      const data = await prepare(image);
      if (!sheet.open || !form.isConnected) return;
      Object.assign(w, data);
      msg.textContent = '';
      paint();
    } catch (e) {
      msg.textContent = e.message;
    } finally {
      submit.disabled = false;
      find('#walls').inert = false;
    }
  };
  sheet.addEventListener('close', () => previewURL(''), { once: true });
  paint();
}
