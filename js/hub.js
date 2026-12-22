import { finishTask } from './completion.js';
import { manual } from './manual.js';
import { btn, esc, icon, save, section, heading, field, empty } from './ui.js';
import { local, add } from './calendar.js';
import { profileName } from './profiles.js';
import { editor } from './records.js';
import { library, libEdit, flip, fileDownload } from './library.js';
import { share, weekFiles, openWeek } from './share.js';
import { importer } from './importer.js';
import { school, bellTemplate } from './setup.js';
import { selectExams, addTopics, editTopic } from './exams.js';
import { alerts, bulk, propose, natural } from './insights.js';
import { backups, restore } from './database.js';

const links = {
  events: ['Ежедневник', 'week'],
  board: ['План недели', 'tasks'],
  grade: ['Дневник', 'grade'],
  stats: ['Аналитика', 'stats'],
  notes: ['Заметки', 'notes'],
  resource: ['Библиотека', 'lesson'],
  card: ['Карточки', 'exam'],
  project: ['Проекты', 'tasks'],
  goals: ['Цели', 'goals'],
  practice: ['Практика', 'lesson'],
  focus: ['Концентрация', 'focus'],
  bells: ['Звонки', 'bell'],
  alerts: ['Уведомления', 'bell'],
  tools: ['Инструменты', 'settings'],
  help: ['Помощь', 'lesson'],
  about: ['О приложении', 'home'],
};
const entry = (k, [t, i]) => btn('tab', icon(i) + '<span>' + t + '</span>' + icon('arrow'), k, 'destination');
export function extraPage(s, page) {
  if (page in { resource: 1, project: 1, card: 1 }) return library(s, page);
  if (page === 'alerts') return alerts(s);
  if (page === 'more')
    return (
      heading('Ещё', profileName(), btn('sections', 'Разделы')) +
      '<div class="quick">' +
      btn('profiles', 'Профили') +
      btn('atelier', 'Оформление') +
      btn('tab', 'Настройки', 'settings') +
      '</div><div class="hub">' +
      Object.entries(links)
        .filter(([k]) => !s.hiddenPages.includes(k))
        .map(([k, v]) => entry(k, v))
        .join('') +
      '</div>'
    );
  if (page === 'tools')
    return (
      heading('Инструменты') +
      section(
        'Расписание',
        '<div class="stack">' +
          btn('photo', 'Импорт расписания') +
          btn('share', 'QR-код приложения') +
          btn('week-files', 'Файлы расписания') +
          btn('read-week', 'Открыть шаблон') +
          btn('imports', 'История импорта') +
          '</div>',
      ) +
      section(
        'Планирование',
        '<div class="stack">' +
          btn('natural', 'Быстрый ввод') +
          btn('propose', 'План на завтра', '1') +
          btn('propose', 'План на 7 дней', '7') +
          btn('tab', 'Концентрация', 'focus') +
          '</div>',
      ) +
      section(
        'Данные',
        '<div class="stack">' +
          btn('actions', 'История действий') +
          btn('undo-last', 'Отменить последнее действие') +
          btn('backup', 'Восстановить копию') +
          '</div>',
      )
    );
  if (page === 'help')
    return (
      heading('Справочный центр') +
      [
        [
          'Как создать расписание?',
          'В «Расписание → Вручную» выберите день. Нажимайте на блоки или перетаскивайте их в строки. Время и кабинеты можно исправить ниже. Для разовой замены выберите «Только эта дата → Изменить день».',
        ],
        [
          'Как распознать таблицу?',
          'В «Расписание → Импорт» выберите один столбец класса или сетку на 5–6 дней. Обрежьте до предметов без шапки и номеров. Укажите число строк, нажмите «Распознать» и сверьте каждую строку с фото. Для таблицы с названиями дней выберите «Авто».',
        ],
        [
          'Как отменить выполнение ДЗ?',
          'В экзаменах нажмите «Отменить» под счётчиком. Для более раннего задания откройте «Выполнено» у предмета или «Задачи → Архив». Снятие быстрой отметки уменьшает счётчик. Запланированное задание возвращается в открытые с прежней готовностью, если она известна.',
        ],
        [
          'Как восстановить изменения?',
          'В инструментах есть отмена и список копий до изменений. Восстановление возвращает весь профиль на выбранный момент. Для переноса на другое устройство скачайте полную копию JSON.',
        ],
        [
          'Как планируются задачи?',
          'Задайте сроки и оценку длительности. В задачах нажмите «На завтра». Проверьте предложенные окна после учёбы и подтвердите. Для канбана отметьте процент готовности или нажмите «Начать».',
        ],
        [
          'Что сохраняется на телефоне?',
          'Записи остаются в текущем браузере. Профили разделяют данные, но не защищены паролем. Очистка данных сайта удалит записи. Регулярно экспортируйте JSON.',
        ],
        [
          'Как установить?',
          'В меню браузера выберите установку или добавление на главный экран. На iPhone используйте «Поделиться». После первого открытия дождитесь статуса офлайн в настройках.',
        ],
      ]
        .map(([t, p]) => '<details class="faq"><summary>' + t + '</summary><p>' + p + '</p></details>')
        .join('')
    );
  if (page === 'about')
    return (
      '<div class="about"><img src="./icons/clock-light-192.png" width="82" height="82" alt=""><h1>School Dashboard</h1><p>4.2</p>' +
      btn('share', 'Поделиться приложением') +
      '</div>' +
      section(
        'Журнал обновлений',
        [
          ['4.2', 'Обновления Android через GitHub с проверкой подписи и копией профиля.'],
          ['4.1 · бета', 'План дня, итоги концентрации, очередь повторения и виджеты телефона.'],
          ['4.0 · разработка', 'Полный зашифрованный архив и перенос в отдельные профили.'],
          ['3.9.2', 'Вернули исходные часы и адаптировали цвета для светлого фона.'],
          ['3.9.1', 'Светлая иконка приложения для iPhone, Android и браузера.'],
          ['3.9', 'Конструктор из блоков, распознавание ячеек, плавное пламя и навигация жестом.'],
          [
            '3.8',
            'Секундомер и таймер с паузой, огонь в альбомном режиме, новые оформления и динамика пробников.',
          ],
          [
            '3.7',
            'Приветствия при входе, выбор конкретного ДЗ, фильтры архива и перенос дел при изменении уроков.',
          ],
          ['3.6', 'Постоянная отмена у счётчиков и в архиве. Снятие отметки возвращает прогресс задания.'],
          [
            '3.5',
            'Редактор дня, обмен уроков, быстрые отметки по экзаменам, фото профиля, ежедневник и огненный таймер.',
          ],
          [
            '3.4',
            'Светлый и тёмный ЕГЭLAND во всех разделах. Меняйте тему прямо в настройках. Фон и таймер по-прежнему можно выбрать отдельно.',
          ],
          [
            '3.3',
            'Новый дизайн карточек «ЕГЭLAND» с лаймовыми акцентами. В режиме «По дизайну» таймер показывает крупные цифры.',
          ],
          [
            '3.2',
            'Пять новых стилей и «Классика». Независимый выбор фона, карточек и таймера с предпросмотром.',
          ],
          ['3.1', 'Шесть фонов, свои фотографии, настройка размытия, затемнения и прозрачности карточек.'],
          [
            '3.0',
            'Персональная настройка, распознавание фото, обмен неделей, экзамены и учебная библиотека.',
          ],
          ['2.1', 'Профили на устройстве, студия оформления и тренажёры.'],
          ['2.0', 'Дневник, планировщик, фокус и аналитика.'],
        ]
          .map(([v, t]) => '<div class="entry"><b>' + v + '</b><span>' + t + '</span></div>')
          .join(''),
      ) +
      empty('Локальное распознавание Tesseract.js · Manrope · Oswald · QR Code Generator')
    );
}
export async function extraAction(c, a, x) {
  const s = c.data(),
    find = (id) => s.records.find((r) => r.id === id);
  switch (a) {
    case 'school':
      school(c);
      break;
    case 'setup-manual':
      manual(c);
      break;
    case 'setup-bells':
      manual(c, true);
      break;
    case 'bell-template':
      bellTemplate(c);
      break;
    case 'photo':
      importer(c, +x || 0);
      break;
    case 'week-files':
      weekFiles(c);
      return true;
    case 'share':
      share(c);
      break;
    case 'read-week':
      openWeek(c);
      break;
    case 'restore-week': {
      const prev = await restore(Number(x));
      c.confirm(
        'Вернуть расписание?',
        'Вернутся все недельные шаблоны, звонки, разовые изменения и каникулы до этого импорта. Задачи и оценки сохранятся.',
        () =>
          c.update((n) => {
            for (const k of [
              'alternate',
              'second',
              'week',
              'bells',
              'morning',
              'off',
              'dayMode',
              'overrides',
              'specialBells',
              'holidays',
              'morningDates',
            ])
              n[k] = prev[k];
          }, 'Восстановление расписания'),
      );
      break;
    }
    case 'imports':
      c.modal(
        'История импорта',
        s.imports
          .slice()
          .reverse()
          .map(
            (v) =>
              '<p>' +
              esc(v.title) +
              ' · ' +
              new Date(v.at).toLocaleDateString('ru', { timeZone: s.zone }) +
              '</p>',
          )
          .join('') +
          section(
            'Вернуть только расписание',
            (await backups())
              .filter((v) => v.title?.startsWith('Импорт ·'))
              .map((v) =>
                btn(
                  'restore-week',
                  esc(v.title) + ' · ' + new Date(v.at).toLocaleDateString('ru', { timeZone: s.zone }),
                  v.key,
                  'entry',
                ),
              )
              .join('') || empty('Здесь появятся доступные копии до импорта.'),
          ) +
          btn('backup', 'Версии данных'),
        () => false,
      );
      break;
    case 'actions':
      c.modal(
        'История действий',
        s.actions
          ?.slice()
          .reverse()
          .map(
            (v) =>
              '<p>' +
              esc(v.title) +
              '<br><small>' +
              new Date(v.at).toLocaleString('ru', { timeZone: s.zone }) +
              '</small></p>',
          )
          .join('') || empty('История пока пуста.'),
        () => false,
      );
      break;
    case 'undo-last': {
      const last = (await backups())[0];
      if (!last) throw Error('Нет предыдущей версии.');
      const old = await restore(last.key);
      c.confirm('Отменить действие?', last.title, () =>
        c.replace({ ...old, ready: true }, 'Отмена действия'),
      );
      break;
    }
    case 'quick':
      c.modal(
        'Быстрые действия',
        '<div class="stack">' +
          btn('natural', 'Задача одной строкой') +
          btn('create', 'Заметка', 'note') +
          btn('create', 'Событие', 'event') +
          btn('photo', 'Импорт расписания') +
          btn('open-alerts', 'Уведомления') +
          btn('undo-last', 'Отменить действие') +
          '</div>',
        () => false,
      );
      break;
    case 'open-alerts':
      document.querySelector('dialog').close();
      c.tab('alerts');
      break;
    case 'sections':
      c.modal(
        'Видимые разделы',
        Object.entries(links)
          .map(
            ([k, [t]]) =>
              '<label class="check"><input name="visible" type="checkbox" value="' +
              k +
              '" ' +
              (s.hiddenPages.includes(k) ? '' : 'checked') +
              '>' +
              t +
              '</label>',
          )
          .join('') + save,
        (f) =>
          c.update(
            (n) => (n.hiddenPages = Object.keys(links).filter((k) => !f.getAll('visible').includes(k))),
            'Видимость разделов',
          ),
      );
      break;
    case 'exam-select':
      selectExams(c);
      break;
    case 'topics':
      addTopics(c, x);
      break;
    case 'topic-edit':
      editTopic(c, x);
      break;
    case 'lib-add':
      libEdit(c, '', x);
      break;
    case 'lib-for':
      libEdit(c, '', 'resource', x);
      break;
    case 'lib-edit':
      libEdit(c, x);
      break;
    case 'project-task': {
      const v = s.library.find((v) => v.id === x);
      editor(c, 'task', '', { subject: v.subject, date: v.date, title: v.title, tags: v.title });
      break;
    }
    case 'lib-drop':
      c.confirm('Удалить запись?', 'Её можно вернуть из копии.', () =>
        c.update((n) => (n.library = n.library.filter((v) => v.id !== x)), 'Удаление из библиотеки'),
      );
      break;
    case 'flip-card':
      flip(c, x);
      break;
    case 'card-rate': {
      const [id, days] = x.split('|');
      await c.update(
        (n) => (n.library.find((v) => v.id === id).date = add(local().date, +days)),
        'Повторение',
      );
      document.querySelector('dialog').close();
      break;
    }
    case 'download-file':
      await fileDownload(s, x);
      break;
    case 'bulk':
      bulk(c);
      break;
    case 'stage':
      await c.update((n) => {
        const t = n.records.find((r) => r.id === x);
        const done = !t.done && (t.percent > 0 || t.steps?.some((k) => k.done));
        if (done) finishTask(n, t);
        else if (!t.done) t.percent = 1;
      }, 'Статус задачи');
      break;
    case 'propose':
      propose(c, Number(x));
      break;
    case 'natural':
      c.modal(
        'Быстрый ввод',
        field(
          'line',
          'Предмет, задание, срок',
          'text',
          '',
          'placeholder="История, параграф 15, к четвергу" required maxlength="250"',
        ) + '<button type="submit" class="primary">Проверить поля</button>',
        (f) => {
          editor(c, 'task', '', natural(f.get('line')));
          return false;
        },
      );
      break;
    default:
      return false;
  }
  return true;
}
