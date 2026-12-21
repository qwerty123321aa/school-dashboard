// Adapt old preferences at the view boundary. Backups and saved combinations keep their original data.
import { btn, esc, icon } from './ui.js';
export const variants = {
  dark: { bg: '#0d0b14', ink: '#fcfaff', card: '#211e30', accent: '#dfff49', on: '#161422' },
  light: { bg: '#f3f1fa', ink: '#1c142e', card: '#ffffff', accent: '#6524ca', on: '#ffffff' },
};
export function variant(s) {
  if (s.theme === 'custom') {
    const parts = [1, 3, 5].map((i) => parseInt(s.background.slice(i, i + 2), 16));
    return parts[0] * 0.299 + parts[1] * 0.587 + parts[2] * 0.114 > 155 ? 'light' : 'dark';
  }
  if (s.theme === 'system')
    return globalThis.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  return ['light', 'material'].includes(s.theme) ? 'light' : 'dark';
}
export const asLand = (look) => ({ ...look, cards: 'ЕГЭLAND', style: 'Стандарт' });
export function themes(value, instant = false) {
  return (
    '<div class="land-modes" role="group" aria-label="Цветовая тема">' +
    Object.keys(variants)
      .map((id) => {
        const body =
          '<i class="mode-art" aria-hidden="true"></i><b>' + (id === 'dark' ? 'Тёмная' : 'Светлая') + '</b>';
        return instant
          ? '<button type="button" class="mode-tile" data-act="land-theme" data-x="' +
              id +
              '" data-mode="' +
              id +
              '" aria-pressed="' +
              (value === id) +
              '">' +
              body +
              '</button>'
          : '<label class="mode-tile" data-mode="' +
              id +
              '"><input type="radio" name="theme" value="' +
              id +
              '" ' +
              (value === id ? 'checked' : '') +
              '>' +
              body +
              '</label>';
      })
      .join('') +
    '</div>'
  );
}
export function preference(act, label, glyph, x = '', danger = false) {
  return btn(
    act,
    icon(glyph) + '<span>' + esc(label) + '</span>' + icon('arrow'),
    x,
    'preference' + (danger ? ' danger' : ''),
  );
}
// Small original vector stickers, bundled with the app for offline use.
const drawings = {
  week: '<rect x="17" y="21" width="64" height="58" rx="9" fill="#faf6ff"/><path d="M17 38V30Q17 21 26 21H72Q81 21 81 30V38Z" fill="#dfff49"/><path d="M32 15V28M66 15V28"/><path d="M30 50h6m10 0h6m10 0h6M30 62h6m10 0h6"/><path fill="#b68aff" d="M63 58h9v9h-9z"/>',
  tasks:
    '<rect x="21" y="15" width="57" height="69" rx="8" fill="#faf6ff"/><rect x="34" y="10" width="31" height="13" rx="5" fill="#dfff49"/><path d="m32 38 4 4 6-8m-10 20 4 4 6-8m9-12h14M51 54h14m-33 14h21"/><circle fill="#dfff49" cx="73" cy="72" r="17"/><path d="m65 72 6 6 10-12"/>',
  exam: '<path d="M22 44v21q27 23 55 0V44" fill="#b68aff"/><path d="m6 37 44-21 44 21-44 21z" fill="#dfff49"/><path d="M50 37 85 48V69"/><path d="m86 64-5 13h10z" fill="#faf6ff"/>',
  settings:
    '<rect x="16" y="16" width="68" height="68" rx="15" fill="#faf6ff"/><path d="M28 34h44M28 50h44M28 66h44"/><circle fill="#dfff49" cx="42" cy="34" r="7"/><circle fill="#bf95ff" cx="62" cy="50" r="7"/><circle fill="#dfff49" cx="37" cy="66" r="7"/>',
  more: '<path d="M13 68V28q0-9 9-9h19l10 11h29q6 0 6 9v32q0 8-7 8H23q-10 0-10-11" fill="#c6a9ff"/><path d="M17 76 9 44h67l9 34H22Z" fill="#dfff49"/><path d="M31 56v4m22-4v4m-18 6q8 6 16 0"/>',
};
export function sticker(page) {
  const art = drawings[page];
  if (!art) return '';
  return (
    '<svg class="land-art" aria-hidden="true" viewBox="0 0 120 108"><g stroke="#191027" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" transform="translate(9 4) rotate(12 50 50)">' +
    art +
    '</g><path fill="currentColor" d="M13 5 16 14 25 17 16 20 13 29 10 20 1 17 10 14Z M100 77l3 9 9 3-9 3-3 9-3-9-9-3 9-3Z"/></svg>'
  );
}
