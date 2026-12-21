import { local } from './calendar.js';
import { btn, esc, dateText } from './ui.js';

export const kinds = ['Домашнее задание', 'Вебинар', 'Практика'];
export const caption = ['ДЗ по вебинару', 'Вебинар', 'Практика'];
export const quickTitle = (k, date) => caption[k] + ' · ' + dateText(date);

// Timestamps order completions even when multiple tasks have the same due date.
export function finishTask(s, task, date = local().date, quick = false, previous = task.percent) {
  const at = s.records.reduce(
    (time, r) => (r.finished === date && r.completion ? Math.max(time, r.completion.at + 1) : time),
    Date.now(),
  );
  task.completion = { at, previous: Number.isInteger(previous) && previous < 100 ? previous : 0, quick };
  Object.assign(task, { done: true, finished: date, percent: 100 });
}
export function reopenTask(task) {
  Object.assign(task, { done: false, finished: '', percent: task.completion?.previous ?? 0 });
  delete task.completion;
}
export function completed(list) {
  return list
    .filter((r) => r.done)
    .reverse()
    .sort(
      (a, b) => b.finished.localeCompare(a.finished) || (b.completion?.at ?? 0) - (a.completion?.at ?? 0),
    );
}
export function cancelButton(task, label = 'Отменить') {
  if (!task) return '';
  return (
    '<button class="unfinish" type="button" data-act="cancel-completion" data-x="' +
    esc(task.id) +
    '" aria-label="' +
    esc(label + ' · ' + task.subject + ' · ' + task.title) +
    '"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 5 3 11l6 6M4 11h10q7 0 7 8"/></svg>' +
    esc(label) +
    '</button>'
  );
}
// Never remove a planned task, a record with personal edits, or a linked session.
export function cancellation(s, task) {
  if (!task || task.type !== 'task' || !task.done) throw Error('Эта отметка уже снята.');
  const k = kinds.indexOf(task.kind);
  if (
    !task.ege ||
    k < 0 ||
    task.completion?.quick === false ||
    task.body ||
    task.file ||
    task.steps ||
    task.resume ||
    task.estimate ||
    task.tags ||
    task.taskId ||
    task.priority !== 'Обычный' ||
    task.date !== task.finished ||
    task.title !== quickTitle(k, task.date) ||
    s.timer?.taskId === task.id ||
    s.records.some((x) => x.taskId === task.id)
  )
    return 'reopen';
  // 3.5 didn't store provenance. Ask before removing anything ambiguous.
  return task.completion?.quick ? 'remove' : 'ask';
}
export function unfinish(s, id, legacyChoice) {
  const task = s.records.find((r) => r.id === id);
  const action = cancellation(s, task);
  if (action === 'ask' && !['remove', 'reopen'].includes(legacyChoice))
    throw Error('Выберите, как отменить старую отметку.');
  if (action === 'remove' || (action === 'ask' && legacyChoice === 'remove')) {
    s.records.splice(s.records.indexOf(task), 1);
    return 'Отметка снята';
  }
  reopenTask(task);
  return 'Задание снова открыто' + (task.percent ? ' · ' + task.percent + '%' : '');
}
export async function cancelCompletion(c, id) {
  if (c.busy()) return;
  const s = c.data(),
    task = s.records.find((r) => r.id === id);
  const apply = async (choice) => {
    const log = document.querySelector('.exam-log');
    const expanded = log?.open;
    const scroll = window.scrollY;
    let message;
    await c.undoable(
      (n) => {
        message = unfinish(n, id, choice);
      },
      'Отмена выполнения · ' + task.title,
      () => message,
      'Вернуть',
    );
    const current = document.querySelector('.exam-log');
    if (expanded && current) {
      current.open = true;
      current.dispatchEvent(new Event('toggle'));
    }
    if (expanded || c.page?.() === 'tasks') window.scrollTo({ top: scroll, behavior: 'instant' });
  };
  if (cancellation(s, task) === 'ask') {
    c.modal(
      'Отменить выполнение?',
      '<p>' +
        esc(task.subject) +
        ' · ' +
        esc(task.title) +
        '</p><p class="hint">В старой версии тип отметки не сохранялся. Если вы просто увеличили счётчик, снимите отметку. Если это задание с дедлайном, верните его в список.</p><footer><button type="submit" class="primary">Снять отметку</button><button type="button" id="keep-task">Вернуть в задачи</button></footer>',
      () => apply('remove'),
    );
    document.querySelector('#keep-task').onclick = async () => {
      try {
        await apply('reopen');
        document.querySelector('#sheet').close();
      } catch (e) {
        c.error(e);
      }
    };
    return;
  }
  await apply();
}
