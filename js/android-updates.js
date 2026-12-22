import { Capacitor, registerPlugin } from '@capacitor/core';
import { checkpointUpdate } from './database.js';

const api = registerPlugin('SchoolUpdates');
export const androidUpdates = Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('SchoolUpdates');
const autoKey = 'school.android.auto';
const enabled = () => localStorage.getItem(autoKey) !== 'off';
let checking;
function check() {
  checking ??= api.check().finally(() => { checking = null; });
  return checking;
}

export function updatePanel({ sheet, modal, esc, ready }, release) {
  const view = (body, action, label) => {
    modal('Обновления Android', '<div class="stack" id="android-version">' + body +
      '<label><input type="checkbox" id="auto-check" '+(enabled()?'checked':'')+'> Проверять при запуске раз в сутки</label>' +
      (label ? '<footer><button type="submit" class="primary">'+label+'</button></footer>' : '') + '</div>',
      async () => {
        if (!action || !active() || busy) return false;
        busy = true;
        const button = root.querySelector('button');
        button.disabled = true;
        button.textContent = 'Подождите…';
        sheet.querySelector('.error').textContent = '';
        try { await action(active, button); }
        catch (err) {
          if (active()) sheet.querySelector('.error').textContent = err.message;
        } finally {
          busy = false;
          button.disabled = false;
          button.textContent = label;
        }
        return false;
      });
    const root = sheet.querySelector('#android-version');
    let busy = false;
    const active = () => sheet.open && sheet.contains(root);
    root.querySelector('input').onchange = (e) => localStorage.setItem(autoKey, e.target.checked ? 'on' : 'off');
    return active;
  };
  const lookup = async (active) => {
    try {
      const r = await check();
      if (active()) display(r);
    } catch (e) {
      if (active()) view('<p>'+esc(e.message)+'</p>', lookup, 'Повторить проверку');
    }
  };
  const display = (r) => {
    const installed = '<p>Установлена '+esc(r.installed)+' · сборка '+r.build+'</p>';
    if (r.code <= r.build) {
      view(installed+'<h3>У вас последняя версия</h3>', lookup, 'Проверить ещё раз');
      return;
    }
    const header = '<h3>School Dashboard '+esc(r.version)+'</h3>';
    const install = async (active, button) => {
      button.textContent = 'Сохраняем профиль…';
      await ready();
      if (!active()) return;
      await checkpointUpdate(r.version, r.code);
      if (!active()) return;
      const { permission } = await api.install({ code: r.code });
      if (active()) view(header+'<p>Копия профиля сохранена в истории.</p><p>'+
        (permission ? 'Разрешите установку из School Dashboard в настройках Android. Вернитесь и нажмите «Установить» ещё раз.' :
          'Подтвердите обновление в Android. Если вы отменили установку, её можно повторить.')+'</p>', install, 'Установить');
    };
    view(installed+header+'<p style="white-space:pre-line;overflow-wrap:anywhere">'+esc(r.notes)+'</p>'+
      '<p class="hint">Файл с GitHub · '+(r.bytes/1048576).toFixed(1)+' МБ. Перед установкой сохраним копию текущего профиля на этом устройстве.</p>',
      async (active, button) => {
        button.textContent = 'Загрузка и проверка APK…';
        await api.prepare({ code: r.code });
        if (active()) view(header+'<p>Подпись и файл проверены. Если Android запросит разрешение на установку из этого источника, включите его и вернитесь сюда.</p>',install,'Установить');
      }, 'Скачать обновление');
  };
  if (release) display(release);
  else lookup(view('<p role="status">Проверяем GitHub…</p>'));
}

export function autoCheck(ui, toast) {
  if (!androidUpdates) return;
  const run = async () => {
    if (!enabled() || document.hidden || !navigator.onLine) return;
    const age = Date.now() - Number(localStorage.getItem('school.android.checked'));
    if (age >= 0 && age < 86400000) return;
    try {
      const release = await check();
      if (!enabled() || document.hidden) return;
      localStorage.setItem('school.android.checked', String(Date.now()));
      if (release.code > release.build) {
        if (ui.sheet.open || document.activeElement?.matches('input,textarea,[contenteditable]'))
          toast('Доступно обновление '+release.version+' · Ещё → Настройки → Обновления Android', 8000);
        else updatePanel(ui,release);
      }
    } catch { /* Offline startup must not interrupt schoolwork. */ }
  };
  setTimeout(run,3500);
  window.addEventListener('online',run);
  document.addEventListener('visibilitychange',run);
}
