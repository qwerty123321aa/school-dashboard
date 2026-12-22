export const variants = {
  dark: { bg: '#0d0b14', ink: '#fcfaff', card: '#211e30', accent: '#dfff49', on: '#161422' },
  light: { bg: '#f3f1fa', ink: '#1c142e', card: '#ffffff', accent: '#6524ca', on: '#ffffff' },
};
export function variant(s: { theme: string; background: string }) {
  if (s.theme === 'custom') {
    const parts = [1, 3, 5].map((i) => parseInt(s.background.slice(i, i + 2), 16));
    return parts[0]! * 0.299 + parts[1]! * 0.587 + parts[2]! * 0.114 > 155 ? 'light' : 'dark';
  }
  if (s.theme === 'system')
    return globalThis.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  return ['light', 'material'].includes(s.theme) ? 'light' : 'dark';
}
export const schools = {
  land: 'ЕГЭLAND',
  cats: 'История и котики',
  points: '100Б Репетитор',
};
export const palettes = {
  cats: {
    light: ['#fff6e9', '#ffffff', '#203957', '#a13a08', '#ffffff', '#ffe6cc', '#ffb768'],
    dark: ['#101f32', '#1c324b', '#fffaf2', '#ffb575', '#13243c', '#304258', '#ffb575'],
  },
  points: {
    light: ['#eff3ff', '#ffffff', '#121624', '#244de2', '#ffffff', '#e1e9ff', '#a2c6ff'],
    dark: ['#07080a', '#181a20', '#fafbff', '#99bcff', '#081127', '#252f4c', '#99bcff'],
  },
};
