const base = './icons/subjects/';
export const catalogue = [
  ['algebra', 'Алгебра', ['алгебр', 'математ'], '#cee9c7'],
  ['geometry', 'Геометрия', ['геометр'], '#bfe5e8'],
  ['probability', 'Вероятность и статистика', ['вероят', 'статист'], '#d2defb'],
  ['russian', 'Русский язык', ['русск'], '#ffdac9'],
  ['literature', 'Литература', ['литерат', 'чтение'], '#edd9b4'],
  ['civics', 'Обществознание', ['обществ', 'э.общ'], '#ded6f7'],
  ['history', 'История', ['истор'], '#ecd6ba'],
  ['english', 'Иностранный язык', ['англ', 'иностран'], '#d6e6fc'],
  ['computing', 'Информатика', ['информ', 'программ'], '#c2e5cf'],
  ['chemistry', 'Химия', ['хими'], '#d8d1f9'],
  ['project', 'Индивидуальный проект', ['проект'], '#d4e4f1'],
  ['pe', 'Физкультура', ['физкульт', 'физическая культура', 'физ-ра'], '#ffdbc6'],
  ['geography', 'География', ['географ'], '#cde5cf'],
  ['physics', 'Физика', ['физик'], '#cddff7'],
  ['biology', 'Биология', ['биолог'], '#d6eac3'],
  ['safety', 'ОБЗР', ['обзр', 'обж', 'безопасност'], '#f1d0c4'],
  ['psychology', 'Психология', ['псих'], '#e2d5ee'],
  ['morning', 'Разговоры о важном', ['разговор', 'флага'], '#d3dfef'],
  ['horizon', 'Россия — мои горизонты', ['горизонт'], '#f4dfb8'],
  ['book', 'Учебный предмет', [], '#d4dfe1'],
];
export const iconNames = catalogue.map(([id]) => id);
const normalize = (s) => s.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е');
export function autoIcon(name) {
  const text = normalize(name);
  return catalogue.find(([, label, keys]) => keys.some((k) => text.includes(k)))?.[0] || 'book';
}
export function subjectIcon(name, data) {
  const custom = data?.subjectIcons?.find((v) => v.subject === name);
  return custom?.icon ?? autoIcon(name);
}
export function subjectBadge(name, data) {
  const id = subjectIcon(name, data);
  return (
    '<img class="subject-icon" src="' +
    base +
    (data?.look?.icons === 'Контурные' ? 'line/' + id + '.svg' : id + '.png') +
    '" alt="" width="34" height="34">'
  );
}
export function picker(name, data) {
  const id = subjectIcon(name, data);
  return (
    '<details class="icon-picker"><summary>' +
    subjectBadge(name, data) +
    ' Значок предмета</summary><div class="icon-options"><label title="По названию"><input type="radio" name="icon" value="auto" ' +
    (!data.subjectIcons.some((v) => v.subject === name) ? 'checked' : '') +
    '><span>Авто</span></label>' +
    catalogue
      .map(
        ([key, label]) =>
          '<label title="' +
          label +
          '"><input aria-label="' +
          label +
          '" type="radio" name="icon" value="' +
          key +
          '" ' +
          (key === id && data.subjectIcons.some((v) => v.subject === name) ? 'checked' : '') +
          '><img class="subject-icon" src="' +
          base +
          key +
          '.png" alt="" width="34" height="34"></label>',
      )
      .join('') +
    '</div></details>'
  );
}
