import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { taskPresentation, type TaskCardData } from '../features/tasks/presentation.ts';
import { local } from '../../js/calendar.js';
import { empty } from '../../js/ui.js';

function TaskCard({ task, today }: { task: TaskCardData; today: string }) {
  const { date, when, meta, className } = taskPresentation(task, today);
  const entry = (
    <button type="button" className={className} data-act="record" data-x={task.id}>
      <span>
        <span className="task-meta">
          <b>{task.subject}</b>
          <time dateTime={date}>{when}</time>
        </span>
        <strong>{task.title}</strong>
        <small>{meta}</small>
      </span>
      <b aria-hidden="true">{task.done ? '✓' : '›'}</b>
    </button>
  );
  if (!task.done) return entry;
  return (
    <div className="done-row">
      {entry}
      <button
        className="unfinish"
        type="button"
        data-act="cancel-completion"
        data-x={task.id}
        aria-label={['Отменить', task.subject, task.title].filter(Boolean).join(' · ')}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="M9 5 3 11l6 6M4 11h10q7 0 7 8" />
        </svg>
        Отменить
      </button>
    </div>
  );
}

export function attachTaskList() {
  const host = document.createElement('div');
  host.className = 'entries';
  const root = createRoot(host);
  let tasks: TaskCardData[] = [];
  return {
    placeholder(items: TaskCardData[], message: string) {
      tasks = items;
      return items.length ? '<div data-task-list></div>' : empty(message);
    },
    mount(parent: HTMLElement) {
      const slot = parent.querySelector('[data-task-list]');
      if (!slot && !host.childNodes.length) return;
      const today = local().date;
      flushSync(() =>
        root.render(slot ? tasks.map((task) => <TaskCard key={task.id} task={task} today={today} />) : null),
      );
      slot?.replaceWith(host);
      tasks = [];
    },
  };
}
