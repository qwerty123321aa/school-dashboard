import { btn, esc, save, select, field, empty } from './ui.js';
import { validDate, local, add, weekday, days, template } from './calendar.js';
import { modes, scopes, parse, changes, table } from './parse.js';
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
async function recognize(canvas, status, cols = 1, rows = 7) {
  const base = new URL('./vendor/ocr/', location.href).href;
  const t = await script();
  let worker;
  try {
    worker = await t.createWorker(['rus', 'eng'], 1, {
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
    const params = { tessedit_pageseg_mode: '6' };
    if (cols > 1) params.tessedit_char_whitelist = '0123456789:.-';
    await worker.setParameters(params);
    const { data } = await worker.recognize(
      cols > 1 ? bellColumns(canvas, cols, rows) : canvas,
      {},
      { text: true, blocks: true },
    );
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
    return table(words, data.text).trim();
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
      field('nrows', 'Строк уроков на снимке (без заголовков)', 'number', 7, 'min="1" max="18"') +
      '<div id="crop" hidden><canvas></canvas><div class="grid2">' +
      ['Слева', 'Справа', 'Сверху', 'Снизу']
        .map((l, i) => field('cut' + i, l, 'range', 0, 'min="0" max="90"'))
        .join('') +
      '</div>' +
      field('rotate', 'Наклон, °', 'range', 0, 'min="-15" max="15" step=".5"') +
      field('contrast', 'Контраст', 'range', 130, 'min="70" max="250"') +
      btn('rotate', 'Повернуть 90°') +
      btn('ocr', 'Распознать', '', 'primary') +
      '</div><p class="hint" role="status">Фото остаётся на устройстве. Для первого распознавания нужен интернет, около 12 МБ.</p>' +
      '<label>Текст для проверки<textarea name="source" rows="6" maxlength="24000" placeholder="Пн&#10;1 08:00-08:45 Алг. 14&#10;2 08:55-09:40 Рус. яз. 13">' +
      esc(draft.text || '') +
      '</textarea></label><p class="hint" id="advice"></p>' +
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
      const diff = changes(ctx.data(), rows, { scope, from, to, mode: m });
      review(ctx, diff, modes[m] + ' · ' + scopes[scope] + ' · ' + from, () =>
        importer(ctx, m, { from, to, scope, text, aliases }),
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
      $('details').open = false;
    } catch (e) {
      ctx.error(e);
    }
  };
  function advice() {
    const m = el.mode.selectedIndex;
    el.columns.parentElement.hidden = m !== 6;
    el.nrows.parentElement.hidden = m !== 6 || !el.columns.selectedIndex;
    el.to.parentElement.hidden = el.scope.selectedIndex !== 1;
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
        ? 'Без дня используется ' + days[weekday(el.from.value || from)] + '. '
        : '') +
      'Пропуски не удаляют уроки. Для удаления напишите «2 отмена». Укажите время для новых интервалов.';
  }
  el.mode.onchange = () => {
    el.scope.selectedIndex = [0, 6].includes(el.mode.selectedIndex) ? 2 : 0;
    advice();
  };
  el.columns.onchange = el.scope.onchange = el.from.onchange = advice;
  advice();
  let image,
    turn = 0;
  const canvas = $('canvas'),
    status = $('[role=status]'),
    run = $('[data-act=ocr]');
  function draw() {
    const [l, r, t, b] = [0, 1, 2, 3].map((i) => el['cut' + i].value / 100);
    if (l + r >= 0.99 || t + b >= 0.99) {
      run.disabled = true;
      status.textContent = 'Уменьшите обрезку.';
      return;
    }
    run.disabled = false;
    const scale = Math.min(2, 2400 / Math.max(image.width, image.height)),
      w = image.width * scale,
      h = image.height * scale;
    const W = turn % 2 ? h : w,
      H = turn % 2 ? w : h;
    canvas.width = W * (1 - l - r);
    canvas.height = H * (1 - t - b);
    const c = canvas.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.translate(W * (0.5 - l), H * (0.5 - t));
    c.rotate(((turn * 90 + Number(el.rotate.value)) * Math.PI) / 180);
    c.filter = 'grayscale(1) contrast(' + el.contrast.value + '%)';
    c.drawImage(image, -w / 2, -h / 2, w, h);
  }
  form.querySelectorAll('input[type=file]').forEach(
    (input) =>
      (input.onchange = async () => {
        if (!input.files.length) return;
        try {
          const file = input.files[0];
          if (file.size > 25000000) throw Error();
          image?.close();
          image = await createImageBitmap(file);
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
    run.disabled = true;
    status.classList.add('loading');
    try {
      const cols = el.mode.selectedIndex === 6 ? [1, 5, 6][el.columns.selectedIndex] : 1;
      if (cols > 1 && (!Number.isInteger(+el.nrows.value) || +el.nrows.value < 1 || +el.nrows.value > 18)) {
        status.textContent = 'Укажите от 1 до 18 строк в одном снимке.';
        return;
      }
      const v = await recognize(canvas, status, cols, Number(el.nrows.value) || 7);
      if (v) el.source.value = v;
      else status.textContent = 'Текст не найден. Обрежьте снимок или введите строки вручную.';
    } catch {
      status.textContent = 'OCR недоступен. Проверьте соединение при первом запуске или вставьте текст.';
    } finally {
      run.disabled = false;
      status.classList.remove('loading');
    }
  };
}
