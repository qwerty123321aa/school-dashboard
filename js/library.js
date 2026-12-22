import { local, add } from './calendar.js';
import { btn, esc, empty, field, save, section, heading, select, icon } from './ui.js';
import { download } from './share.js';
const titles = { resource: 'Библиотека', project: 'Проекты', card: 'Карточки' };
export function fileField(r) {
  return (
    (r.file
      ? btn('download-file', esc(r.file.name), r.id) +
        '<label class="check"><input type="checkbox" name="unfile">Удалить вложение</label>'
      : '') + '<label>Вложение до 5 МБ<input type="file" name="attachment"></label>'
  );
}
export async function fileRead(f, item) {
  const file = f.get('attachment');
  if (f.has('unfile')) delete item.file;
  if (!file?.size) return;
  if (file.size > 5000000) throw Error('Максимальный размер файла 5 МБ.');
  const payload = await new Promise((ok, no) => {
    const reader = new FileReader();
    reader.onerror = () => no(Error('Не удалось открыть файл'));
    reader.onload = () => ok(reader.result);
    reader.readAsDataURL(new Blob([file], { type: 'application/octet-stream' }));
  });
  item.file = { name: file.name, payload };
}
export async function fileDownload(s, id) {
  const v = [...s.library, ...s.records].find((r) => r.id === id)?.file;
  if (!v) throw Error('Вложение не найдено.');
  await download(v.name, await (await fetch(v.payload)).blob());
}
export function libRow(v) {
  return btn(
    v.type === 'card' ? 'flip-card' : 'lib-edit',
    '<span>' +
      esc(v.title) +
      '<small>' +
      esc(
        [
          v.subject,
          v.category,
          v.type === 'resource' ? '' : v.date,
          v.type === 'project' && v.done ? 'Готово' : '',
          v.file?.name,
        ]
          .filter(Boolean)
          .join(' · '),
      ) +
      '</small></span>' +
      icon('arrow'),
    v.id,
    'entry',
  );
}
export function library(s, type) {
  const list = s.library.filter((v) => v.type === type).sort((a, b) => a.date.localeCompare(b.date));
  return (
    heading(
      titles[type],
      type === 'card'
        ? 'Повторить сегодня · ' + list.filter((v) => v.date <= local().date).length
        : 'Файлы, ссылки и записи на устройстве',
      btn('lib-add', icon('plus') + ' Добавить', type, 'add'),
    ) +
    '<input type="search" class="searchbox" id="libquery" placeholder="Предмет, название или категория" aria-label="Поиск по материалам">' +
    section('Все · ' + list.length, list.map(libRow).join('') || empty('Добавьте первую запись.'))
  );
}
export function libEdit(c, id, type, subject = '') {
  const old = c.data().library.find((v) => v.id === id),
    v = old || { type, id: crypto.randomUUID(), date: local().date, subject, level: 0 };
  c.modal(
    titles[v.type],
    field('title', v.type === 'card' ? 'Вопрос' : 'Название', 'text', v.title, 'required maxlength="180"') +
      field('subject', 'Предмет', 'text', v.subject, 'maxlength="70"') +
      field('category', 'Категория', 'text', v.category, 'maxlength="80"') +
      field('date', v.type === 'card' ? 'Повторить' : 'Дата', 'date', v.date, 'required') +
      '<label>' +
      (v.type === 'card' ? 'Ответ' : 'Описание') +
      '<textarea name="body" rows="4" maxlength="12000">' +
      esc(v.body) +
      '</textarea></label>' +
      field('link', 'Ссылка', 'url', v.link, 'maxlength="1500"') +
      (v.link
        ? '<a target="_blank" rel="noopener noreferrer" href="' + esc(v.link) + '">Открыть источник</a>'
        : '') +
      (v.type === 'project'
        ? '<label class="check"><input name="done" type="checkbox" ' +
          (v.done ? 'checked' : '') +
          '>Завершён</label>' +
          (old ? btn('project-task', 'Создать задачу', id) : '')
        : '') +
      fileField(v) +
      (old ? btn('lib-drop', 'Удалить', id, 'danger') : '') +
      save,
    async (f) => {
      const item = { ...v, done: f.has('done') };
      for (const k of ['title', 'subject', 'body', 'category', 'link', 'date']) item[k] = f.get(k).trim();
      await fileRead(f, item);
      await c.update(
        (s) => {
          s.library = s.library.filter((v) => v.id !== id);
          s.library.push(item);
        },
        titles[item.type] + ' · ' + item.title,
      );
    },
  );
}
export function flip(c, id) {
  const v = c.data().library.find((v) => v.id === id);
  c.modal(
    v.title,
    '<details class="answer"><summary>Показать ответ</summary><p>' +
      esc(v.body) +
      '</p><div class="quick">' +
      [1, 3, 7, 14, 30].map((d) => btn('card-rate', '+' + d + ' дн.', id + '|' + d)).join('') +
      '</div></details>' +
      btn('lib-edit', 'Изменить', id),
    () => false,
  );
}
