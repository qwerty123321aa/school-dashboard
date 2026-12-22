import { local, add } from './calendar.js';
import { subjects } from './model.js';
import { btn, esc, field, select, save, section, heading, empty, panel, dateText } from './ui.js';
const reasons = ['Не знал', 'Перепутал', 'Не успел'];
export function reviewQueue(s, today = local().date) {
  const queue = [];
  for (const v of s.practice || []) {
    const due = v.repeatAt || v.date;
    if (v.kind !== 'oral' && due <= today)
      queue.push({
        action: 'practice-open',
        id: v.id,
        title: v.title,
        subject: v.subject,
        due,
        label: v.kind === 'error' ? 'Ошибка' : 'Повторение',
      });
  }
  for (const card of s.library) {
    if (card.type === 'card' && card.date <= today)
      queue.push({
        action: 'flip-card',
        id: card.id,
        title: card.title,
        subject: card.subject,
        due: card.date,
        label: 'Карточка',
      });
  }
  s.exam.forEach((v, i) =>
    v.topics.forEach((topic, j) => {
      if (topic.status === 'Повторить')
        queue.push({
          action: 'topic-edit',
          id: i + ':' + j,
          title: topic.name,
          subject: v.name,
          due: today,
          label: 'Тема',
        });
    }),
  );
  return queue.sort((a, b) => a.due.localeCompare(b.due));
}

export function practice(c) {
  let mode = 'Ошибки',
    stop = null;
  const list = () => c.data().practice || [],
    find = (id) => list().find((v) => v.id === id);
  const change = (fn, label) =>
    c.update((n) => {
      n.practice ??= [];
      fn(n.practice);
    }, label);
  function view() {
    const errors = list().filter((v) => v.kind === 'error'),
      counts = new Map();
    for (const e of errors) {
      const k = e.subject + ' · ' + e.title;
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    const type = { Ошибки: 'error', Повторение: 'review', Устно: 'oral' }[mode],
      items = list()
        .filter((v) => v.kind === type && (type !== 'review' || v.date > local().date))
        .sort((a, b) => a.date.localeCompare(b.date));
    return (
      heading('Практика', 'Ошибки, повторение и устные ответы') +
      '<div class="segments">' +
      ['Ошибки', 'Повторение', 'Устно']
        .map((v) => btn('practice-mode', v, v, mode === v ? 'selected' : ''))
        .join('') +
      '</div>' +
      btn(
        'practice-new',
        '+ ' + { error: 'Ошибка', review: 'Карточка', oral: 'Вопрос' }[type],
        type,
        'primary',
      ) +
      (type === 'error' && counts.size
        ? section(
            'Повторяющиеся темы',
            panel(
              [...counts]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)
                .map(([k, n]) => '<div class="spread"><span>' + esc(k) + '</span><b>' + n + '</b></div>')
                .join(''),
            ),
          )
        : '') +
      (type === 'review'
        ? section(
            'Повторить сегодня',
            reviewQueue(c.data())
              .map((v) =>
                btn(
                  v.action,
                  '<span><b>' +
                    esc(v.title) +
                    '</b><small>' +
                    esc([v.label, v.subject].filter(Boolean).join(' · ')) +
                    '</small></span>›',
                  v.id,
                  'entry',
                ),
              )
              .join('') || empty('Всё повторено.'),
          )
        : '') +
      section(
        type === 'review' ? 'Дальше по плану' : mode,
        items.length
          ? items
              .map((v) =>
                btn(
                  'practice-open',
                  '<span><b>' +
                    esc(v.title) +
                    '</b><small>' +
                    esc(v.subject) +
                    ' · ' +
                    (v.kind === 'error'
                      ? esc(v.reason)
                      : v.kind === 'review'
                        ? v.date <= local().date
                          ? 'Пора повторить'
                          : dateText(v.date)
                        : 'Ответов: ' + v.attempts.length) +
                    '</small></span>›',
                  v.id,
                  'entry',
                ),
              )
              .join('')
          : empty(type === 'review' ? 'Позже повторять пока нечего.' : 'Добавьте свою первую запись.'),
      )
    );
  }
  function edit(kind, old, preset = {}) {
    const v = old || {
      id: crypto.randomUUID(),
      title: '',
      body: '',
      date: local().date,
      subject: subjects[0] || 'Общее',
      attempts: [],
      ...preset,
    };
    c.modal(
      { error: 'Ошибка пробника', review: 'Карточка повторения', oral: 'Устный вопрос' }[kind],
      field('title', kind === 'oral' ? 'Вопрос' : 'Тема', 'text', v.title, 'required maxlength="180"') +
        select(
          'subject',
          'Предмет',
          [
            ...new Set([
              ...subjects,
              ...c
                .data()
                .week.flat()
                .filter(Boolean)
                .map((r) => r.name),
              v.subject,
            ]),
          ],
          v.subject,
        ) +
        (kind === 'error' ? select('reason', 'Причина', reasons, v.reason) : '') +
        field('date', kind === 'review' ? 'Дата повторения' : 'Дата', 'date', v.date, 'required') +
        '<label>План ответа или пояснение<textarea maxlength="3000" name="body">' +
        esc(v.body) +
        '</textarea></label>' +
        save,
      (f) =>
        change((a) => {
          const x = {
            ...v,
            kind,
            title: f.get('title').trim(),
            body: f.get('body'),
            date: f.get('date'),
            subject: f.get('subject'),
            reason: f.get('reason') || '',
          };
          if (!x.title) throw Error('Введите тему.');
          if (old) a[a.findIndex((t) => t.id === v.id)] = x;
          else a.push(x);
        }, 'Учебная запись'),
    );
  }
  function detail(v) {
    const id = v.id;
    c.modal(
      v.title,
      '<p class="hint">' +
        esc(v.subject) +
        ' · ' +
        dateText(v.date) +
        '</p>' +
        (v.kind === 'error' ? '<b>' + esc(v.reason) + '</b>' : '') +
        (v.kind === 'oral' || v.kind === 'review'
          ? '<details><summary>Свериться с планом ответа</summary><p>' + esc(v.body) + '</p></details>'
          : '<p>' + esc(v.body) + '</p>') +
        (v.kind !== 'oral'
          ? '<div class="quick">' +
            ['Трудно', 'Нормально', 'Легко'].map((l, i) => btn('rate', l, id + '|' + i)).join('') +
            '</div>'
          : '') +
        (v.kind === 'error'
          ? btn('error-drill', 'Создать задание по ошибке', id) + btn('error-review', 'Повторить тему', id)
          : '') +
        (v.kind === 'oral'
          ? '<p>На ответ — одна минута.</p><div class="quick">' +
            btn('oral-start', 'Ответить с записью', id) +
            btn('oral-silent', 'Без микрофона', id) +
            '</div><output id="oral-time"></output>' +
            v.attempts
              .map(
                (t) =>
                  '<div class="take"><small>' +
                  dateText(t.date) +
                  '</small>' +
                  (t.audio
                    ? '<audio controls preload="none" src="' + esc(t.audio) + '"></audio>'
                    : 'Устная практика') +
                  '</div>',
              )
              .join('')
          : '') +
        '<div class="tools">' +
        btn('practice-edit', 'Изменить', id) +
        btn('practice-delete', 'Удалить', id, 'danger') +
        '</div>',
      () => true,
    );
  }
  async function oral(id, audio) {
    if (stop || !find(id)) return;
    const sheet = document.querySelector('dialog'),
      out = sheet.querySelector('#oral-time');
    let stream,
      rec,
      timer,
      chunks = [],
      ended = false;
    async function finish(keep) {
      if (ended) return;
      ended = true;
      clearInterval(timer);
      sheet.removeEventListener('close', cancel);
      document.removeEventListener('visibilitychange', hide);
      if (rec?.state === 'recording')
        await new Promise((r) => {
          rec.onstop = r;
          rec.stop();
        });
      stream?.getTracks().forEach((t) => t.stop());
      stop = null;
      if (!keep) return;
      try {
        let src = '';
        if (chunks.length) {
          const blob = new Blob(chunks, { type: rec.mimeType });
          if (blob.size > 2000000) throw Error('Слишком большая запись.');
          src = await new Promise((ok, no) => {
            const reader = new FileReader();
            reader.onload = () => ok(reader.result);
            reader.onerror = no;
            reader.readAsDataURL(blob);
          });
        }
        await change(
          (a) => a.find((v) => v.id === id).attempts.push({ date: local().date, audio: src }),
          'Устный ответ',
        );
        if (sheet.open) detail(find(id));
      } catch (e) {
        c.error(e);
      }
    }
    const cancel = () => finish(false),
      hide = () => {
        if (document.hidden) finish(!!timer);
      };
    document.addEventListener('visibilitychange', hide);
    stop = () => finish(true);
    sheet.addEventListener('close', cancel, { once: true });
    try {
      if (audio) {
        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
          throw Error('Этот браузер не поддерживает запись. Доступен ответ без микрофона.');
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (ended || !out.isConnected) {
          stream.getTracks().forEach((t) => t.stop());
          await finish(false);
          return;
        }
        rec = new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
        rec.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        rec.start();
      }
      const deadline = Date.now() + 60000;
      out.innerHTML = '<b>60 с</b> ' + btn('oral-stop', 'Сохранить ответ');
      sheet
        .querySelectorAll('button:not([data-act=oral-stop]):not([data-act=close])')
        .forEach((b) => (b.disabled = true));
      timer = setInterval(() => {
        const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        out.querySelector('b').textContent = left + ' с';
        if (!left) finish(true);
      }, 250);
    } catch (e) {
      await finish(false);
      throw e;
    }
  }
  async function action(act, x) {
    const v = find(x);
    switch (act) {
      case 'review-due':
        mode = 'Повторение';
        c.tab('practice');
        break;
      case 'mock-error': {
        const r = c.data().records.find((t) => t.id === x);
        edit('error', null, { subject: r.subject, date: r.date, mockId: x });
        break;
      }
      case 'task-review': {
        const r = c.data().records.find((t) => t.id === x);
        edit('review', null, { title: r.title, subject: r.subject, body: r.body.slice(0, 3000) });
        break;
      }
      case 'practice-mode':
        mode = x;
        c.render();
        break;
      case 'practice-new':
        edit(x);
        break;
      case 'practice-open':
        detail(v);
        break;
      case 'practice-edit':
        edit(v.kind, v);
        break;
      case 'practice-delete':
        c.confirm('Удалить запись?', v.title, () =>
          change(
            (a) =>
              a.splice(
                a.findIndex((t) => t.id === x),
                1,
              ),
            'Удаление',
          ),
        );
        break;
      case 'error-review':
        edit('review', null, { title: v.title, subject: v.subject, body: v.body });
        break;
      case 'error-drill':
        await c.update(
          (n) =>
            n.records.push({
              id: crypto.randomUUID(),
              type: 'task',
              title: 'Разобрать: ' + v.title.slice(0, 160),
              body: v.body,
              subject: v.subject,
              date: local().date,
              priority: 'Обычный',
              kind: 'Практика',
              ege: subjects.includes(v.subject),
              done: false,
              finished: '',
            }),
          'Задание по ошибке',
        );
        document.querySelector('dialog').close();
        c.tab('tasks');
        break;
      case 'rate': {
        const [id, i] = x.split('|');
        await change((a) => {
          const t = a.find((v) => v.id === id);
          t.interval = i === '0' ? 1 : Math.min(90, (t.interval || 1) * (i === '1' ? 3 : 7));
          const next = add(local().date, t.interval);
          if (t.kind === 'error') t.repeatAt = next;
          else t.date = next;
        }, 'Следующее повторение');
        document.querySelector('dialog').close();
        break;
      }
      case 'oral-start':
      case 'oral-silent':
        await oral(x, act === 'oral-start');
        break;
      case 'oral-stop':
        await stop?.();
        break;
      default:
        return false;
    }
    return true;
  }
  return { view, action };
}
