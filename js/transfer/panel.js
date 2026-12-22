import { native, saveToDevice } from '../../src/native/bridge.ts';
import { esc, btn } from '../ui.js';
import { seal, unseal, verifyArchive, maxBytes } from './archive.js';
import { collect, restoreAll, singleProfile } from './storage.js';
import { listProfiles } from './registry.js';

const password = (again = false) =>
  '<label>' +
  (again ? 'Повторите пароль' : 'Пароль архива · от 10 символов') +
  '<input type="password" name="' +
  (again ? 'repeat' : 'password') +
  '" required minlength="10" autocomplete="off"></label>';
const submit = (text) => '<footer><button type="submit" class="primary">' + text + '</button></footer>';
const status = '<p class="hint" role="status" data-progress></p>';
function preview(summary) {
  return summary
    .map(
      (x) =>
        '<div class="entry"><span><strong>' +
        esc(x.name) +
        '</strong><small>Уроков в основной неделе · ' +
        x.lessons +
        ' · Записей · ' +
        x.records +
        ' · Экзаменов с архивом · ' +
        x.courses +
        ' · Материалов · ' +
        x.library +
        ' · Версий · ' +
        x.history +
        '</small></span></div>',
    )
    .join('');
}
export function transferPanel({ modal, sheet, active, switchProfile }) {
  let url;
  const clear = () => {
    if (url) URL.revokeObjectURL(url);
    url = null;
  };
  sheet.addEventListener('close', clear, { once: true });
  function screen(title, content, action) {
    modal(title, content + status, async (f) => {
      const form = sheet.querySelector('form');
      const report = (text) => (form.querySelector('[data-progress]').textContent = text);
      const controls = Array.from(sheet.querySelectorAll('button,input'));
      const lock = (e) => e.preventDefault();
      controls.forEach((b) => (b.disabled = true));
      sheet.addEventListener('cancel', lock);
      try {
        await action(f, report);
      } catch (e) {
        report('');
        if (e.name === 'QuotaExceededError')
          throw Error('Недостаточно места. Освободите память и повторите.');
        if (e.name === 'SyntaxError') throw Error('Не удалось прочитать данные. Проверьте формат файла.');
        throw e;
      } finally {
        sheet.removeEventListener('cancel', lock);
        controls.forEach((b) => (b.disabled = false));
      }
      return false;
    });
  }
  function home() {
    clear();
    screen(
      'Перенос данных',
      '<p class="hint">Полный архив включает все профили на этом устройстве, расписание, настройки, вложения и предыдущие версии. Данные обрабатываются на устройстве.</p><div class="stack">' +
        btn('archive-new', 'Создать полный архив', '', 'primary') +
        btn('archive-open', 'Проверить или восстановить архив') +
        btn('archive-json', 'Добавить профиль из JSON') +
        '</div>',
      () => {},
    );
    const bind = (id, fn) => (sheet.querySelector('[data-act=' + id + ']').onclick = fn);
    bind('archive-new', create);
    bind('archive-open', () => load(false));
    bind('archive-json', () => load(true));
  }
  function create() {
    screen(
      'Полный архив',
      '<p>' +
        listProfiles()
          .map((p) => esc(p.name))
          .join(' · ') +
        '</p><p class="hint">Сохраните пароль отдельно. Без него восстановить архив нельзя. Не закрывайте приложение до конца проверки.</p>' +
        password() +
        password(true) +
        submit('Подготовить архив'),
      async (f, report) => {
        const pass = f.get('password');
        if (f.get('repeat') !== pass) throw Error('Пароли не совпадают.');
        const data = await collect(active, report);
        report('Проверка записей и шифрование…');
        const file = await seal(data, pass);
        report('Контрольное чтение архива…');
        const { summary } = await unseal(file, pass);
        if (native) {
          const name = 'School-' + new Date().toISOString().slice(0, 10) + '.schoolbackup';
          screen(
            'Архив проверен',
            preview(summary) + submit('Сохранить архив · ' + Math.ceil(file.size / 1024) + ' КБ'),
            async () => saveToDevice(name, file),
          );
          return;
        }
        url = URL.createObjectURL(file);
        const fileName =
          'School-' + new Date().toISOString().replaceAll(':', '-').slice(0, 19) + '.schoolbackup';
        screen(
          'Архив проверен',
          preview(summary) +
            '<p class="hint">Сохраните файл в надёжном месте. После загрузки его можно проверить через «Перенос данных».</p><a class="entry" style="color:var(--ink)" data-save-archive download="' +
            fileName +
            '" href="' +
            url +
            '">Скачать архив · ' +
            Math.ceil(file.size / 1024) +
            ' КБ</a>',
          () => {},
        );
      },
    );
  }
  function load(json) {
    screen(
      json ? 'Копия одного профиля' : 'Проверка архива',
      '<label>Выберите файл<input required type="file" name="archive" accept="' +
        (native ? '*/*' : json ? '.json,application/json' : '.schoolbackup,application/octet-stream') +
        '"></label>' +
        (json
          ? '<label>Название нового профиля<input required name="title" maxlength="48" value="Из копии"></label>'
          : password()) +
        '<p class="hint">Проверка ничего не меняет. Используйте только свои копии.</p>' +
        submit('Проверить'),
      async (f, report) => {
        report('Проверяю файл…');
        const file = f.get('archive');
        let archive, summary;
        if (json) {
          if (!file?.size || file.size > maxBytes) throw Error('Выберите JSON до 128 МБ.');
          archive = singleProfile(JSON.parse(await file.text()), f.get('title').trim());
          summary = await verifyArchive(archive);
        } else ({ archive, summary } = await unseal(file, f.get('password')));
        screen(
          'Копия проверена',
          (json ? '' : '<p>' + new Date(archive.created).toLocaleString('ru-RU') + '</p>') +
            preview(summary) +
            '<p class="hint">Восстановленные профили будут добавлены отдельно. Ваши текущие данные сохранятся. Для выхода без изменений закройте окно.</p>' +
            submit('Добавить профили · ' + summary.length),
          async (_, progress) => {
            const { selected, added } = await restoreAll(archive, progress);
            screen(
              'Перенос завершён',
              '<p>Проверено и добавлено · ' +
                added.length +
                '</p><p>' +
                added.map((p) => esc(p.name)).join(' · ') +
                '</p>' +
                submit('Открыть профиль «' + esc(selected.name) + '»'),
              () => switchProfile(selected.id),
            );
          },
        );
      },
    );
  }
  home();
}
