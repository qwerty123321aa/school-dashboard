// Keep the bar mounted across page renders, including when a timer ticks.
export function navigation(nav) {
  let drag,
    model,
    skip = 0;
  const place = (target) => {
    if (!target || !target.offsetWidth) return;
    nav.style.setProperty('--dx', target.offsetLeft + 'px');
    nav.style.setProperty('--dy', target.offsetTop + 'px');
    nav.style.setProperty('--nw', target.offsetWidth + 'px');
    nav.style.setProperty('--nh', target.offsetHeight + 'px');
    for (const item of nav.children) item.classList.toggle('here', item === target);
  };
  const reset = () => place(nav.querySelector('[aria-current]'));
  new ResizeObserver(reset).observe(nav);
  const nearest = (e) => {
    const horizontal = getComputedStyle(nav).flexDirection === 'row';
    const bounds = nav.getBoundingClientRect();
    if (
      e.clientY < bounds.top - 40 ||
      e.clientY > bounds.bottom + 40 ||
      e.clientX < bounds.left - 32 ||
      e.clientX > bounds.right + 32
    )
      return null;
    const distance = (item) => {
      const r = item.getBoundingClientRect();
      return horizontal
        ? Math.abs(e.clientX - r.left - r.width / 2)
        : Math.abs(e.clientY - r.top - r.height / 2);
    };
    return [...nav.children].reduce((a, b) => (distance(a) < distance(b) ? a : b));
  };
  nav.addEventListener('pointerdown', (e) => {
    const item = e.target.closest('button');
    if (!item || !e.isPrimary || e.button !== 0) return;
    skip = 0;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, item };
    item.setPointerCapture(e.pointerId);
    place(item);
  });
  nav.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6 && !drag.moved) return;
    drag.moved = true;
    nav.classList.add('sliding');
    const over = nearest(e);
    if (over) place(over);
    else reset();
  });
  const cancel = () => {
    drag = null;
    nav.classList.remove('sliding');
    reset();
  };
  nav.addEventListener('pointerup', (e) => {
    if (drag?.id !== e.pointerId) return;
    const moved = drag.moved,
      target = nearest(e);
    drag = null;
    nav.classList.remove('sliding');
    if (!moved) return;
    skip = performance.now() + 450;
    if (target) target.click();
    else reset();
  });
  nav.addEventListener(
    'click',
    (e) => {
      if (e.detail && performance.now() < skip) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  nav.addEventListener('contextmenu', (e) => e.preventDefault());
  nav.addEventListener('pointercancel', cancel);
  nav.addEventListener('lostpointercapture', () => {
    if (drag) cancel();
  });
  window.addEventListener('blur', cancel);
  return (markup, active) => {
    if (model !== markup) {
      nav.innerHTML = markup;
      model = markup;
      drag = null;
    }
    for (const item of nav.children) {
      if (item.dataset.x === active) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    }
    if (!drag) reset();
  };
}
