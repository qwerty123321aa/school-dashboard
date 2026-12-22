import { listProfiles } from './transfer/registry.js';
const prefix = 'school.profile.',
  key = 'school.active-profile';
export const roster = listProfiles;
const wanted = sessionStorage.getItem(key) || localStorage.getItem(key) || 'main';
export const profile = roster().some((p) => p.id === wanted) ? wanted : 'main';
sessionStorage.setItem(key, profile);
export const profileName = () => roster().find((p) => p.id === profile)?.name || 'Мой профиль';
export function switchProfile(id) {
  if (!roster().some((p) => p.id === id)) throw Error('Профиль не найден.');
  localStorage.setItem(key, id);
  sessionStorage.setItem(key, id);
  location.reload();
}
export function setName(name, id = profile) {
  if (!name.trim() || name.trim().length > 48) throw Error('Введите имя до 48 символов.');
  localStorage.setItem(prefix + id, name.trim());
}
export function createProfile(name, copy, data, year = false) {
  const id = crypto.randomUUID();
  if (copy)
    localStorage.setItem(
      'school.seed.' + id,
      JSON.stringify({
        ...(year
          ? {
              mode: data.mode,
              exam: data.exam.map((v) => ({
                ...v,
                date: '',
                current: null,
                progressNote: '',
                target: null,
                topics: v.topics.map((t) => ({ ...t, status: 'Не изучено' })),
              })),
            }
          : {}),
        alternate: data.alternate,
        second: data.second,
        zone: data.zone,
        week: data.week,
        bells: data.bells,
        morning: data.morning,
        off: data.off,
        subjectIcons: data.subjectIcons,
      }),
    );
  setName(name, id);
  switchProfile(id);
}
