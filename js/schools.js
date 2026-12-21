import { btn } from './ui.js';

export const schools = {
  land: 'ЕГЭLAND',
  cats: 'История и котики',
  points: '100Б Репетитор',
};
const palettes = {
  cats: {
    light: ['#fff6e9', '#ffffff', '#203957', '#a13a08', '#ffffff', '#ffe6cc', '#ffb768'],
    dark: ['#101f32', '#1c324b', '#fffaf2', '#ffb575', '#13243c', '#304258', '#ffb575'],
  },
  points: {
    light: ['#eff3ff', '#ffffff', '#121624', '#244de2', '#ffffff', '#e1e9ff', '#a2c6ff'],
    dark: ['#07080a', '#181a20', '#fafbff', '#99bcff', '#081127', '#252f4c', '#99bcff'],
  },
};
export function applySchool(root, school, tone) {
  root.dataset.school = school;
  const colors = palettes[school]?.[tone];
  if (!colors) return;
  const [bg, card, ink, accent, on, wash, label] = colors;
  for (const [key, value] of Object.entries({
    bg,
    card,
    ink,
    a: accent,
    'fg-a': accent,
    'on-a': on,
    'el-decor': accent,
    'el-wash': wash,
    'el-action': accent,
    'el-action-text': on,
    'land-lime': label,
    'land-violet': accent,
    'sd-highlight': accent,
    'sd-surface': card,
  }))
    root.style.setProperty('--' + key, value);
  return bg;
}

export function schoolPicker(current = 'land') {
  return (
    '<div class="school-picker" role="group" aria-label="Дизайн приложения">' +
    Object.entries(schools)
      .map(([id, name]) =>
        btn('school-style', '<i aria-hidden="true"></i>' + name, id, 'school-option').replace(
          '<button ',
          '<button aria-pressed="' + (current === id) + '" ',
        ),
      )
      .join('') +
    '</div>'
  );
}
export function schoolArt(id) {
  if (id === 'cats')
    return `<svg class="land-art cat-art" aria-hidden="true" viewBox="0 0 124 118">
    <g stroke="#203957" stroke-linecap="round" stroke-linejoin="round" stroke-width="3">
    <path d="M20 53 18 13q1-6 7-3L47 24Q60 20 73 24L94 8Q101 5 102 13L104 55Q109 85 64 92T20 53" fill="#ffb24c"/>
    <path d="m27 33-1-14 12 9m45 0 11-10 1 16" fill="#fc916a" stroke="none"/>
    <path d="M48 24l4 10m8-11 1 11m12-10-3 9" stroke="#d7651d" stroke-width="5"/>
    <path d="M32 52q5-10 12-1m30 0q7-10 13-1M59 57l3 2 3-2zM62 59q-4 9-10 3m10-3q3 10 10 3M27 58 8 55m19 8L9 67m88-9 18-6M97 63l19 2" fill="none"/>
    <path d="M17 71Q44 67 62 81Q83 67 107 71V105Q81 102 62 114Q37 101 17 106Z" fill="#fffdf5"/>
    <path d="M62 81v32M30 81l16 2m-16 7 11 2m37-7 14-4m-14 13 12-4" fill="none"/>
    <path d="M13 78c-11 5-9 23 7 21s10-24-7-21M110 78c15 2 12 22-4 21s-10-24 4-21" fill="#ffbd64"/>
    </g></svg>`;
  if (id === 'points')
    return `<svg class="land-art points-art" aria-hidden="true" viewBox="0 0 120 108"><path d="M5 18 114 4 103 77 63 81 46 103 42 84 11 88Z" fill="#2958ff" stroke="white" stroke-width="3"/><text x="59" y="65" text-anchor="middle" fill="white" font-family="Oswald,sans-serif" font-size="54" font-weight="700" transform="rotate(-6 59 65)">100</text></svg>`;
  return '';
}
