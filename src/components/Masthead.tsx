import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { paths } from '../../js/ui.js';

type HeaderProps = { name: string; portrait?: string; time: string };
const controls = [
  ['plus', 'Быстрые действия', 'quick', ''],
  ['search', 'Поиск', 'tab', 'search'],
  ['bell', 'Уведомления', 'tab', 'alerts'],
  ['settings', 'Настройки', 'tab', 'settings'],
] as const;
function Masthead({ name, portrait, time }: HeaderProps) {
  return (
    <>
      <span className="brand">
        <img src="./icons/clock-light-192.png" width="30" height="30" alt="" />
        School Dashboard
      </span>
      <div className="mast-end">
        <span className="clock" id="clock">
          {time}
        </span>
        {controls.map(([glyph, label, act, x]) => (
          <button
            type="button"
            className={'iconbtn' + (glyph === 'search' ? ' search-btn' : '')}
            key={glyph}
            aria-label={label}
            data-act={act}
            data-x={x}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={paths[glyph]} />
            </svg>
          </button>
        ))}
        <button type="button" className="avatar" data-act="profiles" aria-label={'Профили: ' + name}>
          {portrait ? <img alt="" src={portrait} /> : Array.from(name)[0]?.toUpperCase()}
        </button>
      </div>
    </>
  );
}
export function attachHeader() {
  const header = document.createElement('header');
  header.className = 'mast';
  const root = createRoot(header);
  return (parent: HTMLElement, props: HeaderProps) => {
    flushSync(() => root.render(<Masthead {...props} />));
    parent.prepend(header);
  };
}
