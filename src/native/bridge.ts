import { Capacitor, registerPlugin } from '@capacitor/core';

export const native = Capacitor.isNativePlatform();

export async function connect(onActive: (active: boolean) => void, back: () => boolean) {
  const { App } = await import('@capacitor/app');
  await App.addListener('appStateChange', ({ isActive }) => onActive(isActive));
  if (Capacitor.getPlatform() === 'android') {
    await App.addListener('backButton', () => {
      if (!back()) void App.minimizeApp();
    });
  }
}

export async function allowNotifications() {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  return (await LocalNotifications.requestPermissions()).display === 'granted';
}
export async function alertNow(title: string, body: string, id: number) {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  if ((await LocalNotifications.checkPermissions()).display === 'granted')
    await LocalNotifications.schedule({ notifications: [{ title, body, id }] });
}

function encode(part: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.readAsDataURL(part);
  });
}

// Keep the JS-to-native bridge payload bounded even for a large encrypted archive.
export async function saveToDevice(name: string, file: Blob) {
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const { Share } = await import('@capacitor/share');
  const target = {
    directory: Directory.Cache,
    path: 'sd-export-' + crypto.randomUUID() + '-' + name.replace(/[^\p{L}\p{N}_.-]+/gu, '-').slice(-100),
  };
  const chunk = 384 * 1024;
  const remove = () => Filesystem.deleteFile(target).catch(() => {});
  try {
    const { uri } = await Filesystem.writeFile({ ...target, data: await encode(file.slice(0, chunk)) });
    for (let i = chunk; i < file.size; i += chunk) {
      await Filesystem.appendFile({ ...target, data: await encode(file.slice(i, i + chunk)) });
    }
    await Share.share({ title: name, files: [uri], dialogTitle: 'Сохранить или отправить файл' });
    // Android recipients may open the URI after the chooser returns.
    setTimeout(remove, 300000);
  } catch {
    await remove();
    throw Error('Файл не отправлен. Проверьте свободное место и повторите сохранение.');
  }
}

type WidgetData = {
  lessons: { date: string; name: string; room: string; start: number; end: number; time: string }[];
  task: string;
};
const widget = registerPlugin<{ write(options: { json: string }): Promise<void> }>('SchoolWidget');
export async function updateWidget(data: WidgetData) {
  if (Capacitor.isPluginAvailable('SchoolWidget')) {
    await widget.write({ json: JSON.stringify(data) });
  }
}
export async function syncReminders(items: { at: number; title: string }[], profile: string) {
  const { LocalNotifications: api } = await import('@capacitor/local-notifications');
  if ((await api.checkPermissions()).display !== 'granted') return;
  const wanted = items.map((r, i) => ({
    id: 10000 + i,
    title: r.title,
    body: 'School Dashboard',
    schedule: { at: new Date(r.at) },
    extra: { profile, at: r.at },
  }));
  const existing = (await api.getPending()).notifications.filter((n) => n.id >= 10000 && n.id < 10048);
  const equal = (a: (typeof existing)[number], b: (typeof wanted)[number]) =>
    a.id === b.id && a.title === b.title && a.extra?.at === b.extra.at && a.extra?.profile === profile;
  const remove = existing.filter((n) => !wanted.some((w) => equal(n, w)));
  const create = wanted.filter((w) => !existing.some((n) => equal(n, w)));
  if (remove.length) await api.cancel({ notifications: remove });
  if (create.length) await api.schedule({ notifications: create });
}
