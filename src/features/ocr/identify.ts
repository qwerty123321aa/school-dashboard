import { key } from '../../../js/parse.js';
type Dictionary = ReadonlyMap<string, string>;
// Offer single-character repairs only when the dictionary points to one
// subject. Never infer a room from a previous lesson or a similar name.
function repair(value: string, map: Dictionary) {
  const k = key(value);
  if (k.length < 4 || k.length > 27) return;
  const found = new Set<string>();
  for (const [code, name] of map) {
    if (Math.abs(code.length - k.length) > 1) continue;
    let i = 0;
    while (i < k.length && k[i] === code[i]) i++;
    if (k.slice(i + Number(k.length >= code.length)) === code.slice(i + Number(code.length >= k.length)))
      found.add(name);
  }
  if (found.size === 1) return [...found][0];
}
export function identify(text: string, map: Dictionary) {
  const value = text
    .replace(/[|_{}\[\]«»'‘’"“”„`!]/g, ' ')
    .replace(/^[\s.,—-]+|[\s.,:—-]+$/g, '')
    .replace(/\s+/g, ' ');
  if (!value) return { value: '', check: true };
  const parts = value.match(/^(.+?)(?:\s*(?:каб\.?|№)?\s*(\d{1,4}[а-яa-z]?))?$/i);
  const name = parts?.[1] || value;
  const exact = map.get(key(name));
  const first = name.match(/^([а-яё.]{3,})\s+[\/\d?]/i);
  const suggested = exact || repair(name, map) || (first && map.get(key(first[1]!)));
  return {
    value: suggested ? suggested + (parts?.[2] ? ' ' + parts[2] : '') : value,
    check: !exact || /[!?/]/.test(text),
  };
}
