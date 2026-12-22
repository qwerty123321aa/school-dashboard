import { btn, esc, select, field, empty } from './ui.js';
import { even, validDate, add, weekday, days } from './calendar.js';
import { dayIndex, modes, scopes, parse, changes, table } from './parse.js';
import { validate } from './model.js';
const $ = (s) => document.querySelector('#sheet ' + s);
const script = () =>
  window.Tesseract ||
  new Promise((ok, no) => {
    const tag = document.createElement('script');
    tag.src = './vendor/ocr/tesseract.min.js';
    tag.onload = () => ok(window.Tesseract);
    tag.onerror = () => no(Error('Для первой загрузки OCR подключитесь к интернету.'));
    document.head.append(tag);
  });
// When day headings are outside the crop, split a regular bell grid into
// equal-width columns, then stack the cleaned columns for a single OCR pass.
function bellColumns(canvas, count, rows) {
  const { width: w, height: h } = canvas;
  const data = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  // Estimate grid dividers around expected boundaries; replace rules with whitespace.
  function cuts(width, height, n, vertical) {
    const score = Array.from({ length: width }, (_, x) => {
      let k = 0;
      for (let y = 0; y < height; y++) if (data[4 * (vertical ? y * w + x : x * w + y)] < 115) k++;
      return k / height;
    });
    return Array.from({ length: n + 1 }, (_, i) => {
      const center = Math.round((width * i) / n),
        pad = (width / n) * 0.42;
      let peak = Math.min(width - 1, center);
      for (let x = Math.max(0, Math.floor(center - pad)); x < Math.min(width, center + pad); x++)
        if (score[x] > score[peak]) peak = x;
      if (score[peak] < 0.46) return [center, center];
      let a = peak,
        b = peak;
      while (score[a] > 0.33) a--;
      while (score[b] > 0.33) b++;
      return [a - 1, b + 1];
    });
  }
  const xs = cuts(w, h, count, true),
    ys = cuts(h, w, rows, false);
  const out = document.createElement('canvas');
  out.width = 490;
  out.height = 102 * count * rows;
  const c = out.getContext('2d');
  c.filter = 'brightness(1.38) contrast(1.4)';
  c.fillStyle = '#fff';
  c.fillRect(0, 0, out.width, out.height);
  for (let i = 0; i < count; i++)
    for (let j = 0; j < rows; j++) {
      const x = xs[i][1],
        y = ys[j][1];
      c.drawImage(canvas, x, y, xs[i + 1][0] - x, ys[j + 1][0] - y, 25, 102 * (i * rows + j) + 15, 440, 72);
    }
  return out;
}
async function recognize(canvas, status, cols = 1, rows = 7, layout, state) {
  const base = new URL('./vendor/ocr/', location.href).href;
  const t = await script();
  let worker;
  try {
    worker = await t.createWorker(layout.count ? ['rus'] : ['rus', 'eng'], 1, {
      workerPath: base + 'worker.min.js',
      corePath: base + 'tesseract-core-lstm.wasm.js',
      langPath: base,
      gzip: false,
      cacheMethod: 'none',
      workerBlobURL: false,
      logger: (m) =>
        (status.textContent =
          (m.status === 'recognizing text' ? 'Читаю строки' : 'Загружаю OCR') +
          ' · ' +
          Math.round(m.progress * 100) +
          '%'),
    });
    const { cleanPage, subjectGrid, resolveGrid, comparePhoto } = await import('./grid-ocr.js');
    const params = { tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' };
    if (cols > 1) params.tessedit_char_whitelist = '0123456789:.-';
    await worker.setParameters(params);
    const grid = layout.count ? subjectGrid(canvas, layout.count, rows) : null;
    const input = grid?.strip || (cols > 1 ? bellColumns(canvas, cols, rows) : cleanPage(canvas));
    const { data } = await worker.recognize(input, {}, { text: true, blocks: true });
    if (grid) {
      const { text, flags, review } = resolveGrid(data, grid, layout.count, rows, layout.day, state);
      if (text && canvas.isConnected)
        comparePhoto(canvas.closest('form'), canvas, review, (img) =>
          recognize(img, status, 1, 1, { count: 0 }, state),
        );
      status.textContent = flags.length
        ? 'Проверьте выделенные строки (' +
          flags.length +
          '), особенно рукописные кабинеты. Очистите поле, чтобы пропустить строку.'
        : 'Распознано по ячейкам. Сверьте предметы и кабинеты с фото.';
      return text;
    }
    const words =
      data.blocks?.flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words))) || [];
    status.textContent =
      'Уверенность OCR · ' + Math.round(data.confidence) + '%. Проверьте числа, кабинеты и названия.';
    if (cols > 1) {
      const lines = data.blocks.flatMap((b) => b.paragraphs.flatMap((p) => p.lines));
      return Array.from(
        { length: cols },
        (_, i) =>
          days[i + 1] +
          '\n' +
          Array.from({ length: rows }, (_, j) => {
            const l = lines.find((l) => Math.floor((l.bbox.y0 + l.bbox.y1) / 204) === i * rows + j);
            return (
              j +
              1 +
              ' ' +
              (l?.text.trim().replace(/(\d{1,2})[.-](\d\d)-(\d{1,2})[.-](\d\d)/, '$1:$2-$3:$4') || '?')
            );
          }).join('\n'),
      ).join('\n');
    }
    const result = table(words, data.text).trim().replace(/ +/g, ' ');
    return layout.week &&
      result &&
      !result.split('\n').some((x) => dayIndex(x.trim().split(/[ :;,]/)[0]) >= 0)
      ? days[layout.day] + '\n' + result
      : result;
  } finally {
    await worker?.terminate();
  }
}
export function review(ctx, diff, title, back) {
  if (!diff.length) throw Error('Различий нет. Проверьте день, период и текст.');
  const original = ctx.data();
  ctx.modal(
    'Сравнение · ' + diff.length,
    empty(title) +
      btn('all-import', 'Выбрать всё') +
      btn('none-import', 'Снять выбор') +
      diff
        .map(
          (v, i) =>
            '<label class="check"><input type="checkbox" name="apply" value="' +
            i +
            '" checked>' +
            esc(v.label) +
            '</label>',
        )
        .join('') +
      (back ? btn('correct-import', 'Исправить строки') : '') +
      '<footer><button type="submit" class="primary">Применить выбранное</button></footer>',
    (f) => {
      if (original !== ctx.data()) throw Error('Данные уже изменились. Сравните повторно.');
      const checked = f.getAll('apply');
      if (!checked.length) throw Error('Выберите изменения.');
      return ctx.update((n) => {
        for (const i of checked) diff[i].apply(n);
        for (const a of [n.bells, n.second?.bells || [], Object.values(n.specialBells)].flat())
          if (Array.from(a).includes(undefined)) throw Error('Сначала задайте все предыдущие интервалы.');
        n.imports.push({ at: Date.now(), title: title + ' · ' + checked.length });
        validate(n);
      }, 'Импорт · ' + title);
    },
  );
  for (const k of ['all', 'none'])
    $('[data-act="' + k + '-import"]').onclick = () =>
      $('form')
        .querySelectorAll('[name=apply]')
        .forEach((x) => (x.checked = k === 'all'));
  if (back) $('[data-act=correct-import]').onclick = back;
}
export function importer(ctx, mode = 0, draft = {}) {
  const from = draft.from || ctx.date(),
    to = draft.to || add(from, 6),
    scope = draft.scope ?? (mode === 0 || mode === 6 ? 2 : 0);
  ctx.modal(
    'Импорт расписания',
    select('mode', 'Что меняется', modes, modes[mode]) +
      select('scope', 'Срок действия', scopes, scopes[scope]) +
      field('from', 'Дата или начало недели', 'date', from, 'required') +
      field('to', 'По дату включительно', 'date', to) +
      '<div class="quick"><label class="filepick">Выбрать фото<input type="file" accept="image/*"></label><label class="filepick">Камера<input type="file" capture="environment" accept="image/*"></label></div>' +
      select(
        'columns',
        'Столбцы звонков',
        ['По заголовкам или один день', 'Пн–Пт без заголовков', 'Пн–Сб без заголовков'],
        'По заголовкам или один день',
      ) +
      select(
        'layout',
        'Таблица предметов',
        ['Авто · по заголовкам', 'Один столбец класса', 'Пн–Пт · 5 столбцов', 'Пн–Сб · 6 столбцов'],
        'Авто · по заголовкам',
      ) +
      '<p class="hint" id="grid-tip"></p>' +
      field('nrows', 'Строк уроков на снимке (без заголовков)', 'number', 7, 'min="1" max="18"') +
      '<div id="crop" hidden><div class="scan-preview"><canvas></canvas><div class="grid-lines" hidden></div></div><div class="grid2">' +
      ['Слева', 'Справа', 'Сверху', 'Снизу']
        .map((l, i) => field('cut' + i, l, 'range', 0, 'min="0" max="90"'))
        .join('') +
      '</div>' +
      field('rotate', 'Наклон, °', 'range', 0, 'min="-15" max="15" step=".5"') +
      field('perspective', 'Перспектива по ширине, %', 'range', 0, 'min="-35" max="35"') +
      field('contrast', 'Контраст', 'range', 130, 'min="70" max="250"') +
      btn('rotate', 'Повернуть 90°') +
      btn('ocr', 'Распознать', '', 'primary') +
      '</div><p class="hint" role="status">Фото остаётся на устройстве. Для первого распознавания нужен интернет, около 12 МБ.</p>' +
      '<details class="scan-review" hidden></details>' +
      '<label>Текст для проверки<textarea name="source" rows="6" maxlength="24000" placeholder="Пн&#10;1 08:00-08:45 Алг. 14&#10;2 08:55-09:40 Рус. яз. 13">' +
      esc(draft.text || '') +
      '</textarea></label><p class="hint" id="advice"></p>' +
      '<div class="scan-times"><label class="check"><input type="checkbox" name="fillTime">Добавить недостающие звонки</label><div class="timing" hidden>' +
      field('firstTime', 'Начало первого урока', 'time', ctx.data().shift === 'Вторая' ? '14:00' : '08:00') +
      '<div class="grid2">' +
      field('lengthTime', 'Урок, мин', 'number', 40, 'min="1" max="300"') +
      field('gapTime', 'Перемена, мин', 'number', 10, 'min="0" max="300"') +
      '</div><p class="hint">Добавятся только отсутствующие интервалы. Проверьте их при сравнении.</p></div></div>' +
      '<details><summary>Мои сокращения</summary><label>По одной паре на строку<textarea name="aliases" placeholder="мхк = Мировая художественная культура">' +
      esc(
        draft.aliases ??
          ctx
            .data()
            .aliases.map((a) => a.join(' = '))
            .join('\n'),
      ) +
      '</textarea></label>' +
      btn('aliases', 'Запомнить сокращения') +
      '</details><footer><button type="submit" class="primary">Сравнить с расписанием</button></footer>',
    (f) => {
      const m = modes.indexOf(f.get('mode')),
        scope = scopes.indexOf(f.get('scope')),
        from = f.get('from'),
        to = f.get('to');
      if (scope === 1 && (!validDate(to) || to < from || add(from, 365) < to))
        throw Error('Выберите период не длиннее года.');
      const text = f.get('source'),
        aliases = f.get('aliases');
      const { rows, errors } = parse(text, { ...ctx.data(), aliases: pairs() }, m);
      if (errors.length || !rows.length)
        throw Error('Проверьте строки, время и формат. ' + errors.slice(0, 5).join(' / '));
      if (scope === 0 && rows.some((r) => r.day >= 0 && r.day !== weekday(from)))
        throw Error('День в тексте не совпадает с датой.');
      if (
        rows.length > 500 ||
        (scope === 1 && rows.length * (1 + (Date.parse(to) - Date.parse(from)) / 86400000) > 20000)
      )
        throw Error('Разделите импорт на несколько частей.');
      const generate =
        m < 4 && f.has('fillTime')
          ? { first: f.get('firstTime'), length: +f.get('lengthTime'), gap: +f.get('gapTime') }
          : null;
      const diff = changes(ctx.data(), rows, { scope, from, to, mode: m, generate });
      review(ctx, diff, modes[m] + ' · ' + scopes[scope] + ' · ' + from, () =>
        importer(ctx, m, { from, to, scope, text, aliases, generate }),
      );
      return false;
    },
  );
  const form = $('form'),
    el = form.elements;
  const pairs = () =>
    el.aliases.value
      .split('\n')
      .filter((a) => a.trim())
      .map((a) => {
        const p = a.split('=').map((x) => x.trim());
        if (p.length !== 2 || p.some((x) => !x)) throw Error('Введите сокращение = предмет');
        return p;
      });
  $('[data-act=aliases]').onclick = async () => {
    try {
      await ctx.update((n) => (n.aliases = pairs()), 'Сокращения');
      el.aliases.closest('details').open = false;
    } catch (e) {
      ctx.error(e);
    }
  };
  function advice() {
    const m = el.mode.selectedIndex;
    $('.scan-times').hidden = m > 3;
    $('.timing').hidden = !el.fillTime.checked;
    for (const input of $('.timing').querySelectorAll('input')) {
      input.disabled = m > 3 || !el.fillTime.checked;
      input.required = !input.disabled;
    }
    el.columns.parentElement.hidden = m !== 6;
    el.layout.parentElement.hidden = m > 3;
    const grid = m < 4 && el.layout.selectedIndex;
    el.nrows.parentElement.hidden = !((m === 6 && el.columns.selectedIndex) || grid);
    el.nrows.disabled = el.nrows.parentElement.hidden;
    $('#grid-tip').textContent = grid
      ? 'Обрежьте до предметов без заголовков и номеров. Учтите пустые строки.' +
        (grid === 1 ? ' День берётся из выбранной даты.' : ' Столбцы идут с понедельника.')
      : m < 4
        ? 'Для фото общей таблицы выберите «Один столбец класса». В режиме «Авто» оставьте названия дней.'
        : '';
    if (image) draw();
    el.to.parentElement.hidden = el.scope.selectedIndex !== 1;
    el.to.disabled = el.to.parentElement.hidden;
    $('#advice').textContent =
      (m === 0
        ? 'Укажите день перед блоком строк, например «Пн». '
        : m === 6
          ? 'Пример «1 08:00-08:45». Для сетки без заголовков обрежьте до ячеек времени, без номеров, и укажите число строк. '
          : m === 4
            ? 'По одному номеру урока на строку. '
            : m === 5
              ? 'Пример «2 каб. 304». '
              : 'Пример «2 Физика 6». ') +
      (el.scope.selectedIndex === 2
        ? (ctx.data().alternate
            ? 'Шаблон по выбранной дате — ' +
              (even(el.from.value || from) ? 'чётная' : 'нечётная') +
              ' неделя. '
            : '') +
          'Без дня используется ' +
          days[weekday(el.from.value || from)] +
          '. '
        : '') +
      'Пропуски не удаляют уроки. Для удаления напишите «2 отмена». Укажите время для новых интервалов.';
  }
  el.mode.onchange = () => {
    el.scope.selectedIndex = [0, 6].includes(el.mode.selectedIndex) ? 2 : 0;
    advice();
  };
  el.fillTime.onchange =
    el.layout.onchange =
    el.columns.onchange =
    el.scope.onchange =
    el.from.onchange =
      advice;
  let image,
    turn = 0;
  const canvas = $('#crop canvas'),
    status = $('[role=status]'),
    run = $('[data-act=ocr]');
  function draw() {
    const [l, r, t, b] = [0, 1, 2, 3].map((i) => el['cut' + i].value / 100);
    if (l + r >= 0.99 || t + b >= 0.99) {
      run.disabled = true;
      status.textContent = 'Уменьшите обрезку.';
      return;
    }
    const scale =
        el.mode.selectedIndex === 6
          ? Math.min(2, 2400 / Math.max(image.width, image.height))
          : Math.min(
              3,
              3000 / Math.max(image.width, image.height),
              2200 / Math.max(image.width * (1 - l - r), image.height * (1 - t - b)),
            ),
      w = image.width * scale,
      h = image.height * scale;
    const W = turn % 2 ? h : w,
      H = turn % 2 ? w : h;
    canvas.width = W * (1 - l - r);
    canvas.height = H * (1 - t - b);
    if (!canvas.width || !canvas.height) {
      run.disabled = true;
      return;
    }
    const c = canvas.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.translate(W * (0.5 - l), H * (0.5 - t));
    c.rotate(((turn * 90 + Number(el.rotate.value)) * Math.PI) / 180);
    c.filter = 'grayscale(1) contrast(' + el.contrast.value + '%)';
    c.drawImage(image, -w / 2, -h / 2, w, h);
    const skew = Number(el.perspective.value) / 100;
    if (skew) {
      const source = document.createElement('canvas');
      source.width = canvas.width;
      source.height = canvas.height;
      source.getContext('2d').drawImage(canvas, 0, 0);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.filter = 'none';
      c.fillRect(0, 0, canvas.width, canvas.height);
      for (let y = 0; y < canvas.height; y++) {
        const factor = 1 - Math.abs(skew) * (skew > 0 ? y / canvas.height : 1 - y / canvas.height);
        const width = canvas.width * factor;
        c.drawImage(source, (canvas.width - width) / 2, y, width, 1, 0, y, canvas.width, 1);
      }
    }
    const grid = el.mode.selectedIndex < 4 ? [0, 1, 5, 6][el.layout.selectedIndex] : 0;
    const overlay = $('#crop .grid-lines');
    overlay.hidden = !grid;
    overlay.style.backgroundSize = 100 / grid + '% ' + 100 / Math.max(1, +el.nrows.value) + '%';
    run.disabled = busy;
  }
  const clearReview = () => {
    const el = form.querySelector('.scan-review');
    el.hidden = true;
    el.replaceChildren();
  };
  el.source.oninput = clearReview;
  if (draft.generate) {
    el.fillTime.checked = true;
    el.firstTime.value = draft.generate.first;
    el.lengthTime.value = draft.generate.length;
    el.gapTime.value = draft.generate.gap;
  }
  let busy = false;
  advice();
  el.nrows.oninput = () => {
    if (image) draw();
  };
  form.querySelectorAll('input[type=file]').forEach(
    (input) =>
      (input.onchange = async () => {
        if (!input.files.length) return;
        try {
          const file = input.files[0];
          if (file.size > 25000000) throw Error();
          const next = await createImageBitmap(file);
          image?.close();
          clearReview();
          image = next;
          $('#crop').hidden = false;
          draw();
        } catch {
          status.textContent = 'Не удалось открыть фото. Попробуйте JPG или PNG до 25 МБ.';
        }
      }),
  );
  $('#crop').oninput = draw;
  $('[data-act=rotate]').onclick = () => {
    turn++;
    draw();
  };
  run.onclick = async () => {
    if (busy) return;
    busy = true;
    run.disabled = true;
    status.classList.add('loading');
    const lock = [...form.querySelectorAll('input,textarea,button,select')].filter((e) => !e.disabled);
    lock.forEach((e) => (e.disabled = true));
    try {
      const cols = el.mode.selectedIndex === 6 ? [1, 5, 6][el.columns.selectedIndex] : 1;
      const count = el.mode.selectedIndex < 4 ? [0, 1, 5, 6][el.layout.selectedIndex] : 0;
      if (
        (cols > 1 || count) &&
        (!Number.isInteger(+el.nrows.value) || +el.nrows.value < 1 || +el.nrows.value > 18)
      ) {
        status.textContent = 'Укажите от 1 до 18 строк в одном снимке.';
        return;
      }
      clearReview();
      const aliases = pairs();
      const v = await recognize(
        canvas,
        status,
        cols,
        Number(el.nrows.value) || 7,
        { count, day: weekday(el.from.value || from), week: el.mode.selectedIndex === 0 },
        { ...ctx.data(), aliases },
      );
      if (v) {
        el.source.value = v;
        status.scrollIntoView({ block: 'start' });
      } else status.textContent = 'Текст не найден. Обрежьте снимок или введите строки вручную.';
    } catch (e) {
      status.textContent = /^(Слишком|Проверьте границы|Введите сокращение)/.test(e.message)
        ? e.message
        : 'OCR недоступен. Проверьте соединение при первом запуске или вставьте текст.';
    } finally {
      lock.forEach((e) => (e.disabled = false));
      busy = false;
      run.disabled = false;
      status.classList.remove('loading');
    }
  };
}
