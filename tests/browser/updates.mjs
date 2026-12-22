import { chromium } from 'playwright';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { initial } from '../../js/calendar.js';

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const p = await browser.newPage({ viewport: { width: 360, height: 800 }, hasTouch: true });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.setDefaultTimeout(5000);
  await p.addInitScript(f => {
    localStorage.setItem('school-dashboard.v1', JSON.stringify(f));
    window.androidBridge = {};
    window.steps = [];
    window.Capacitor = {
      PluginHeaders: [{name:'SchoolUpdates',methods:['check','prepare','install'].map(name=>({name,rtype:'promise'}))}],
      async nativePromise(plugin,method) {
        window.steps.push(method);
        if(method==='check') {
          if(window.offline) throw Error('Нет сети');
          return {code:window.same?1001:1002, build:1001, version:'4.3.0', installed:'4.2.0',
            bytes:12345678, notes:'Изменения <b>текст</b>'};
        }
        if (method==='prepare' && window.invalid) throw Error('Ошибка проверки файла');
        if (method==='install') return {permission:window.steps.filter(x=>x==='install').length===1};
      }
    };
  },initial());
  await p.goto(server.resolvedUrls.local[0]);
  const hit = a=>p.locator('[data-act="'+a+'"]').first().click();
  const panel = p.locator('#android-version');
  const submit = ()=>panel.locator('button').click();
  const wait = t=>p.locator('#sheet[open]').getByText(t,{exact:false}).first().waitFor();
  await wait('Скачать обновление');
  assert.equal(await panel.locator('b').count(),0);
  await panel.locator('input').uncheck();
  await p.evaluate(()=>window.invalid=true);
  await submit();
  await wait('Ошибка проверки файла');
  await p.evaluate(()=>window.invalid=false);
  await submit();
  await wait('Подпись и файл');
  await submit();
  await wait('Разрешите установку');
  await submit();
  await wait('Подтвердите обновление');
  assert.deepEqual(await p.evaluate(()=>window.steps),['check','prepare','prepare','install','install']);
  await hit('close');
  await p.locator('[data-act="tab"][data-x="settings"]').first().click();
  await hit('backup');
  await wait('Перед обновлением Android');
  assert.equal(await p.getByText('Перед обновлением Android',{exact:false}).count(),1);
  await hit('close');
  await p.evaluate(()=>window.offline=true);
  await hit('android-update');
  await wait('Нет сети');
  await p.evaluate(()=>{window.offline=false;window.same=true});
  await submit();
  await wait('У вас последняя версия');
  assert.equal(await panel.locator('input').isChecked(),false);
  assert.deepEqual(errors,[]);
  console.log('PASS Android update UI with simulated bridge, real IndexedDB, retries and permissions');
} finally {
  await browser.close();
  await server.close();
}
