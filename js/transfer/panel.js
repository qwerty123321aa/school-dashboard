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
export function transferPanel({ modal, sheet, active, switchProfile, replace, context }) {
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
  const stamp = () => localStorage.setItem('school.archive-export', String(Date.now()));
  function home() {
    clear();
    screen(
      'Перенос данных',
      '<p class="hint">Полный архив включает все профили на этом устройстве, расписание, настройки, вложения и предыдущие версии. Данные обрабатываются на устройстве.</p><div class="stack">' +
        btn('archive-new', 'Создать полный архив', '', 'primary') +
        btn('archive-open', 'Открыть файл и перенести данные') +
        '</div><p class="hint">' +
        (localStorage.getItem('school.archive-export')
          ? 'Последняя отправка архива · ' +
            new Date(Number(localStorage.getItem('school.archive-export'))).toLocaleDateString('ru-RU')
          : 'На этом устройстве ещё не отмечена отправка полного архива.') +
        '</p>',
      () => {},
    );
    const bind = (id, fn) => (sheet.querySelector('[data-act=' + id + ']').onclick = fn);
    bind('archive-new', create);
    bind('archive-open', load);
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
            async () => {
              await saveToDevice(name, file);
              stamp();
            },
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
        sheet.querySelector('[data-save-archive]').onclick = stamp;
      },
    );
  }
  function load() {
    screen(
      'Проверка файла',
      '<label>Резервная копия<input type="file" name="archive" required></label>' +
        '<label hidden>Пароль архива<input type="password" name="password" autocomplete="off"></label>' +
        '<label hidden>Название нового профиля<input name="title" maxlength="48" value="Из копии"></label>' +
        submit('Проверить'),
      async (f, report) => {
        const file = f.get('archive');
        if (!file?.size || file.size > maxBytes) throw Error('Выберите файл до 128 МБ.');
        const json = await isJson(file);
        report('Проверяю файл…');
        let archive, summary;
        if (json) {
          const value = JSON.parse(await file.text());
          if (value?.format === 'SchoolWeek-1') {
            if (!replace) throw Error('Для загрузки шаблона сначала создайте профиль.');
            const { readWeek, templateDiff } = await import('../share.js');
            const { review } = await import('../importer.js');
            const d = context.date();
            const week = await readWeek(file);
            review(context, templateDiff(context.data(), week, d), 'Шаблон недели · ' + d);
            return;
          }
          archive = singleProfile(value, f.get('title').trim());
          summary = await verifyArchive(archive);
        } else ({ archive, summary } = await unseal(file, f.get('password')));
        screen(
          'Копия проверена',
          (json ? '' : '<p>' + new Date(archive.created).toLocaleString('ru-RU') + '</p>') +
            preview(summary) +
            '<p class="hint">По умолчанию копия открывается в новом профиле. Для выхода без изменений закройте окно.</p>' +
            (json && replace
              ? '<label>Куда восстановить<select name="destination"><option value="new">Новый профиль</option><option value="active">Заменить текущий профиль с сохранением предыдущей версии</option></select></label>'
              : '') +
            submit('Восстановить · ' + summary.length),
          async (choice, progress) => {
            if (json && replace && choice.get('destination') === 'active') {
              await replace(archive.profiles[0].meta.find(([k]) => k === 'live')[1].data);
              sheet.close();
              return;
            }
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
    const input = sheet.querySelector('[name=archive]');
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      const json = await isJson(file);
      if (!input.isConnected || input.files[0] !== file) return;
      for (const [name, show] of [
        ['password', !json],
        ['title', json],
      ]) {
        const field = sheet.querySelector('[name=' + name + ']');
        field.closest('label').hidden = !show;
        field.required = show;
      }
    };
  }
  async function isJson(file) {
    return !(await file.slice(0, 15).text()).startsWith('SchoolBackup/1\n');
  }
  home();
}
