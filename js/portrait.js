import { esc, btn, save } from './ui.js';
export function avatar(s, name) {
  return s.portrait ? '<img alt="" src="' + esc(s.portrait) + '">' : esc(Array.from(name)[0]?.toUpperCase());
}
export function identity(s, name) {
  return (
    '<div class="identity"><div class="portrait">' +
    avatar(s, name) +
    '</div><div><strong>' +
    esc(name) +
    '</strong><small>' +
    esc([s.level, s.group, s.mode === 'Отключены' ? '' : s.mode].filter(Boolean).join(' · ')) +
    '</small>' +
    btn('portrait', s.portrait ? 'Изменить фото' : 'Добавить фото') +
    '</div></div>'
  );
}
export function editPhoto(c, name) {
  let picture = c.data().portrait;
  c.modal(
    'Фото профиля',
    '<div class="portrait big">' +
      avatar(c.data(), name) +
      '</div>' +
      '<input hidden type="file" id="portrait-file" accept="image/jpeg,image/png,image/webp"><div class="quick"><button type="button" id="photo-pick">Выбрать фото</button><button type="button" id="photo-clear">Убрать фото</button></div>' +
      '<p class="hint">JPG, PNG или WebP до 20 МБ. Квадрат по центру снимка сохранится только в этом профиле и его резервных копиях.</p>' +
      save,
    () =>
      c.update((n) => {
        if (picture) n.portrait = picture;
        else delete n.portrait;
      }, 'Фото профиля'),
  );
  const form = document.querySelector('#sheet form'),
    file = form.querySelector('#portrait-file'),
    remove = form.querySelector('#photo-clear'),
    pick = form.querySelector('#photo-pick');
  function show() {
    remove.hidden = !picture;
    form.querySelector('.portrait').innerHTML = avatar({ portrait: picture }, name);
  }
  show();
  remove.onclick = () => {
    picture = null;
    show();
  };
  pick.onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    if (!['image/jpeg', 'image/webp', 'image/png'].includes(f.type) || f.size > 20 * 1024 * 1024)
      return c.error(Error('Выберите JPG, PNG или WebP до 20 МБ.'));
    const url = URL.createObjectURL(f),
      img = new Image();
    try {
      form.inert = true;
      img.src = url;
      await img.decode();
      const canvas = document.createElement('canvas'),
        k = Math.min(img.naturalWidth, img.naturalHeight);
      canvas.width = canvas.height = Math.min(384, k);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#efe8ff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        img,
        (img.naturalWidth - k) / 2,
        (img.naturalHeight - k) / 2,
        k,
        k,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      picture = canvas.toDataURL('image/jpeg', 0.84);
      show();
      form.querySelector('.error').textContent = '';
    } catch {
      if (form.isConnected) c.error(Error('Не удалось прочитать фото. Попробуйте другой файл.'));
    } finally {
      URL.revokeObjectURL(url);
      form.inert = false;
    }
  };
}
