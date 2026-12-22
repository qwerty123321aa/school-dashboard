import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { minute } from '../../js/calendar.js';
import { hhmm } from '../../js/planning.js';

type Lesson = { name: string; room?: string } | null;
type Slot = { key: number; lesson: Lesson; start: string; end: string };

function SlotFields({ slot, index, remove }: { slot: Slot; index: number; remove: () => void }) {
  return (
    <fieldset className="slot-form">
      <legend>Урок {index + 1}</legend>
      <div className="slot-pair">
        <label>
          Предмет
          <input
            name="subject"
            type="text"
            defaultValue={slot.lesson?.name ?? ''}
            list="subject-choices"
            placeholder="Свободно"
            maxLength={70}
          />
        </label>
        <label>
          Кабинет
          <input name="room" type="text" defaultValue={slot.lesson?.room ?? ''} maxLength={40} />
        </label>
      </div>
      <div className="slot-times">
        <label>
          Начало
          <input name="start" type="time" defaultValue={slot.start} required />
        </label>
        <label>
          Конец
          <input name="end" type="time" defaultValue={slot.end} required />
        </label>
        <button
          type="button"
          className="cut-slot"
          aria-label={'Удалить интервал ' + (index + 1)}
          onClick={remove}
        >
          ×
        </button>
      </div>
    </fieldset>
  );
}

// The drag-and-drop editor writes to native inputs. Stable keys keep unsaved edits
// attached to the right lesson when a preceding row disappears.
export function mountDaySlots(
  list: HTMLElement,
  lessons: Lesson[],
  bells: string[],
  first: string,
  duration: number,
) {
  const root = createRoot(list);
  let serial = 0;
  let slots: Slot[] = [];
  function render() {
    flushSync(() =>
      root.render(
        <>
          {slots.map((slot, index) => (
            <SlotFields
              key={slot.key}
              slot={slot}
              index={index}
              remove={() => {
                slots.splice(index, 1);
                render();
              }}
            />
          ))}
          {!slots.length && !!bells.length && (
            <label className="check">
              <input type="checkbox" name="clear" />
              Удалить все интервалы этого дня
            </label>
          )}
        </>,
      ),
    );
  }
  function load(items: Lesson[], times: string[]) {
    slots = times.map((time, i) => {
      const [start = '', end = ''] = time.split('-');
      return { key: serial++, lesson: items[i] ?? null, start, end };
    });
    render();
    // A replacement may have the same number of rows as the previous draft.
    list.dispatchEvent(new Event('input'));
  }
  function append(focus = false) {
    const previous = Array.from(list.querySelectorAll<HTMLInputElement>('[name=end]')).at(-1)?.value;
    const start = previous ? minute(previous) + 10 : minute(first);
    const fits = start + duration < 1440;
    slots.push({
      key: serial++,
      lesson: null,
      start: fits ? hhmm(start) : '',
      end: fits ? hhmm(start + duration) : '',
    });
    render();
    if (focus) list.lastElementChild?.querySelector('input')?.focus();
  }
  load(lessons, bells);
  list.closest('dialog')?.addEventListener('close', () => root.unmount(), { once: true });
  return { load, append };
}
