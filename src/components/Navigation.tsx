import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { paths } from '../../js/ui.js';
import { navigation } from '../../js/navigation.js';

const labels = {
  home: 'Сегодня',
  week: 'Расписание',
  tasks: 'Задачи',
  exam: 'Экзамены',
  more: 'Ещё',
} as const;
type Page = keyof typeof labels;
function Tab({ page, selected }: { page: Page; selected: boolean }) {
  return (
    <button type="button" data-act="tab" data-x={page} aria-current={selected ? 'page' : undefined}>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={paths[page]} />
      </svg>
      <span>{labels[page]}</span>
    </button>
  );
}
export function attachNavigation(element: HTMLElement) {
  const root = createRoot(element);
  const position = navigation(element);
  let previous = '';
  return (page: string, exams: boolean) => {
    const selected = Object.hasOwn(labels, page) ? page : page === 'bells' ? 'week' : 'more';
    const signature = selected + String(exams);
    if (signature === previous) return;
    previous = signature;
    const tabs = (Object.keys(labels) as Page[]).filter((key) => key !== 'exam' || exams);
    flushSync(() => root.render(tabs.map((key) => <Tab key={key} page={key} selected={key === selected} />)));
    position();
  };
}
