// Wait for horizontal intent so the ordinary tap, vertical scroll and browser back gesture still work.
export function bindTaskGestures(root, run) {
  let start, suppress;
  root.addEventListener('pointerdown', (e) => {
    const row = e.target.closest('.land-task');
    start =
      row && e.isPrimary && e.button === 0 && e.clientX > 22 && e.clientX < innerWidth - 22
        ? { row, x: e.clientX, y: e.clientY, id: e.pointerId }
        : null;
    if (start) row.setPointerCapture(e.pointerId);
    suppress = null;
  });
  root.addEventListener('pointercancel', () => {
    start = null;
  });
  root.addEventListener('pointerup', (e) => {
    if (!start || e.pointerId !== start.id) return;
    const { row, x, y } = start;
    start = null;
    const dx = e.clientX - x,
      dy = Math.abs(e.clientY - y);
    if (Math.abs(dx) < 70 || Math.abs(dx) < dy * 2 || dy > 48) return;
    if (dx < 0 && row.classList.contains('finished')) return;
    suppress = row;
    run(
      dx < 0 ? 'task-reschedule' : row.classList.contains('finished') ? 'cancel-completion' : 'task-finish',
      row.dataset.x,
    );
  });
  root.addEventListener(
    'click',
    (e) => {
      if (suppress && e.detail && suppress.contains(e.target)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      suppress = null;
    },
    true,
  );
}
