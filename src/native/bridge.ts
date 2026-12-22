import { Capacitor } from '@capacitor/core';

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
