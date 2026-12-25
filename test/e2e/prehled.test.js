// E2E: vzhled „Přehled“ – úvod (hledání a filtr témat na místě, bez JS odkazy a formulář),
// stránka nástroje (pás, dva sloupce, prstenec, posuvníky) a patička.
// Spuštění: npx eleventy && node --test test/e2e/prehled.test.js
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { otevri, zavri, text } from './pomocnik.mjs';

after(zavri);

const viditelneKarty = (page) => page.$$eval('[data-prehled] > li', (li) => li.filter((l) => !l.hidden).map((l) => l.querySelector('[data-karta]').dataset.id));

test('úvod: pás s názvem webu, počtem nástrojů, hledáním a filtry; karta je celá odkaz', async () => {
  const { page, chyby } = await otevri('', { sirka: 1440, vyska: 900 });
  const karty = await viditelneKarty(page);
  assert.equal(karty.length, 18);
  assert.match(await text(page, '.header-info'), /^18 nástrojů, pravidla ověřena k \d+\. \d+\. \d{4}$/);
  assert.equal(await text(page, 'h1'), 'S čím ti můžeme pomoct?');
  assert.equal(await text(page, 'label[for="hledat"]'), 'Hledat nástroj');
  assert.equal(await text(page, '[data-filtr-hlaska]'), '18 nástrojů podle českých pravidel.');
  assert.equal(await page.$eval('[data-filtr-hlaska]', (el) => el.getAttribute('role')), 'status');
  const karta = await page.$eval('[data-karta][data-id="plan48"]', (a) => ({
    tag: a.tagName, href: a.getAttribute('href'), odkazuUvnitr: a.querySelectorAll('a').length,
    nazev: a.querySelector('.kar-nazev').textContent.trim(), kategorie: a.querySelector('.kar-kat').textContent.trim(),
    ikona: !!a.querySelector('.kar-ikona svg'),
  }));
  assert.deepEqual(karta, { tag: 'A', href: karta.href, odkazuUvnitr: 0, nazev: 'Plán48', kategorie: 'Peníze a investice', ikona: true });
  assert.match(karta.href, /\/penize\/plan48\/$/);
  // mřížka má na 1440 px víc sloupců, žádné ilustrace
  const sloupce = await page.$eval('[data-prehled]', (ul) => getComputedStyle(ul).gridTemplateColumns.split(' ').length);
  assert.ok(sloupce >= 3, `sloupců: ${sloupce}`);
  assert.equal(await page.$$eval('main svg:not(.ikona)', (s) => s.length), 0, 'na úvodu nejsou ilustrace');
  assert.deepEqual(chyby, []);
  await page.close();
});

test('úvod: filtr tématu a hledání fungují na místě a hláška říká počet', async () => {
  const { page, chyby, url } = await otevri('', { sirka: 1440, vyska: 900 });
  await page.click('[data-filtr="dane-podnikani"]');
  assert.equal(new URL(page.url()).pathname, new URL(url).pathname, 'filtr neodejde ze stránky');
  assert.deepEqual(await viditelneKarty(page), ['co-se-mi-meni-2027', 'mam-eet', 'osvc-2027', 'slevy-2027', 'cestovni-prikaz-2027']);
  assert.equal(await text(page, '[data-filtr-hlaska]'), 'Daně a podnikání: 5 nástrojů.');
  assert.equal(await page.$eval('[data-filtr="dane-podnikani"]', (a) => a.getAttribute('aria-pressed')), 'true');
  assert.equal(await page.$eval('[data-filtr=""]', (a) => a.getAttribute('aria-pressed')), 'false');

  await page.type('#hledat', 'penzijko');
  assert.deepEqual(await viditelneKarty(page), [], 'penzijko není v tématu Daně');
  assert.match(await text(page, '[data-filtr-hlaska]'), /^Pro „penzijko“ jsme v tématu Daně a podnikání nic nenašli/);

  await page.click('[data-filtr=""]');
  const nalezene = await viditelneKarty(page);
  assert.ok(nalezene.includes('plan48') && nalezene.includes('penzijko-kompas'), nalezene.join(', '));
  assert.ok(nalezene.length < 18);
  assert.match(await text(page, '[data-filtr-hlaska]'), /^Hledání „penzijko“: \d+ nástroj/);

  // Enter v poli neodešle formulář, hledá se na místě
  await page.focus('#hledat');
  await page.keyboard.press('Enter');
  assert.equal(new URL(page.url()).pathname, new URL(url).pathname);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('úvod: dotaz na dluhy ukáže bezplatnou pomoc', async () => {
  const { page } = await otevri('', { sirka: 390, vyska: 844 });
  assert.equal(await page.$eval('#hledani-pomoc', (el) => el.hidden), true);
  await page.type('#hledat', 'exekuce');
  assert.equal(await page.$eval('#hledani-pomoc', (el) => el.hidden), false);
  assert.ok(await page.$eval('#hledani-pomoc [data-pomoc]', (a) => a.checkVisibility()));
  assert.ok((await viditelneKarty(page)).includes('exekuce-nebo-oddluzeni'));
  await page.close();
});

test('úvod bez JavaScriptu: všechny karty, filtry vedou na kategorie, hledání na /hledat/', async () => {
  const { page } = await otevri('', { js: false });
  assert.equal((await viditelneKarty(page)).length, 18);
  const filtry = await page.$$eval('[data-filtry] a', (a) => a.map((x) => x.getAttribute('href')));
  assert.equal(filtry.length, 6);
  for (const k of ['penize', 'dane-podnikani', 'bydleni-energie', 'prace-rodina', 'dluhy']) {
    assert.ok(filtry.some((h) => h.endsWith(`/${k}/`)), `chybí odkaz na ${k}`);
  }
  const formular = await page.$eval('[data-hledani]', (f) => ({ action: f.getAttribute('action'), method: f.method, pole: f.querySelector('input').name }));
  assert.match(formular.action, /\/hledat\/$/);
  assert.equal(formular.method, 'get');
  assert.equal(formular.pole, 'q');
  // pomoc s dluhy na úvodu nechybí
  assert.ok(await page.$eval('#pomoc-uvod [data-pomoc]', (a) => a.checkVisibility()));
  await page.close();
});

test('úvod na úzké obrazovce: jeden sloupec, ikona vlevo od textu, nic nepřetéká', async () => {
  const { page } = await otevri('', { sirka: 360, vyska: 740 });
  const stav = await page.evaluate(() => {
    const ul = document.querySelector('[data-prehled]');
    const a = ul.querySelector('[data-karta]');
    const ikona = a.querySelector('.kar-ikona').getBoundingClientRect();
    const nazev = a.querySelector('.kar-nazev').getBoundingClientRect();
    return {
      sloupce: getComputedStyle(ul).gridTemplateColumns.split(' ').length,
      ikonaVlevo: ikona.right <= nazev.left && ikona.top < nazev.bottom,
      preteka: document.documentElement.scrollWidth > innerWidth,
    };
  });
  assert.deepEqual(stav, { sloupce: 1, ikonaVlevo: true, preteka: false });
  await page.close();
});

test('stránka kategorie: filtry jsou odkazy, aktuální má aria-current', async () => {
  const { page } = await otevri('penize/', { sirka: 1440, vyska: 900 });
  assert.equal(await text(page, '.filtry [aria-current="page"]'), 'Peníze a investice');
  assert.equal(await page.$$eval('[data-karta]', (k) => k.length), 5);
  await page.close();
});

test('Plán48: pás, dva stejné sloupce, prstenec 190 px a doporučení pod výsledkem', async () => {
  const { page, chyby } = await otevri('penize/plan48/', { sirka: 1440, vyska: 900 });
  const stav = await page.evaluate(() => {
    const r = (sel) => document.querySelector(sel).getBoundingClientRect();
    const formular = r('.calc-side'); const vysledek = r('#vysledek'); const todo = r('.todo'); const kruh = r('.graf-prstenec svg');
    const barva = (sel) => getComputedStyle(document.querySelector(sel)).backgroundColor;
    return {
      vedle: Math.abs(formular.top - vysledek.top) < 2 && vysledek.left > formular.right,
      stejne: Math.abs(formular.width - vysledek.width) < 2,
      todoPod: todo.top >= vysledek.bottom && Math.abs(todo.left - vysledek.left) < 2,
      kruh: [Math.round(kruh.width), Math.round(kruh.height)],
      pas: barva('.pas'), panel: barva('#vysledek'), todo: barva('.todo'), karta: barva('.calc-side'),
      stred: document.querySelector('.graf-prstenec-stred').textContent.replace(/\s+/g, ' ').trim(),
      pismo: getComputedStyle(document.body).fontFamily,
    };
  });
  assert.equal(stav.vedle, true);
  assert.equal(stav.stejne, true);
  assert.equal(stav.todoPod, true);
  assert.deepEqual(stav.kruh, [190, 190]);
  assert.equal(stav.pas, 'rgb(14, 59, 67)');
  assert.equal(stav.panel, 'rgb(14, 59, 67)');
  assert.equal(stav.todo, 'rgb(247, 201, 92)');
  assert.equal(stav.karta, 'rgb(255, 255, 255)');
  assert.equal(stav.stred, '45 600 Kčz 48 000 Kč');
  assert.match(stav.pismo, /^"?Manrope/);
  assert.match(await text(page, '.pas .badges'), /^Pravidla ověřena k /);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('Plán48: posuvník přepíše pole a přepočítá výsledek, pole posune posuvník', async () => {
  const { page, chyby } = await otevri('penize/plan48/', { sirka: 1440, vyska: 900 });
  const posuvnik = '[data-posuvnik-pro="dps"]';
  assert.equal(await page.$eval(posuvnik, (el) => el.hidden), false);
  assert.equal(await page.$eval(posuvnik, (el) => el.value), '3000');
  await page.$eval(posuvnik, (el) => { el.value = '5700'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  // rozsah posuvníku končí na 5 000 Kč
  assert.equal(await page.$eval('#dps', (el) => el.value), '5 000');
  await page.$eval('#zp', (el) => { el.value = '0'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await page.$eval('[data-posuvnik-pro="zp"]', (el) => el.value), '0');
  await page.waitForFunction(() => document.querySelector('#vysledek [data-vysledek-cislo]').textContent.replace(/\s/g, '') === '39600Kč');
  // ruční hodnota nad rozsah zůstane v poli, posuvník stojí na kraji
  await page.$eval('#dps', (el) => { el.value = '5700'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await page.$eval(posuvnik, (el) => el.value), '5000');
  await page.waitForFunction(() => document.querySelector('#vysledek [data-vysledek-cislo]').textContent.replace(/\s/g, '') === '48000Kč');
  assert.deepEqual(chyby, []);
  await page.close();
});

test('Plán48 bez JavaScriptu: posuvníky jsou skryté, formulář i ukázka zůstávají', async () => {
  const { page } = await otevri('penize/plan48/', { js: false });
  assert.ok((await page.$$eval('input[type="range"]', (p) => p.map((el) => el.hidden))).every(Boolean));
  assert.ok(await page.$eval('#dps', (el) => el.checkVisibility()));
  assert.ok(await page.$eval('.graf-prstenec svg', (el) => el.checkVisibility()));
  await page.close();
});

test('chyba pole se ohlásí přes role="alert"', async () => {
  const { page } = await otevri('penize/plan48/');
  assert.equal(await page.$eval('#vek-chyba', (el) => el.getAttribute('role')), 'alert');
  await page.close();
});

test('patička: tři věty, odkaz na pomoc s dluhy a přepínač režimu; tmavý režim drží petrolový pás', async () => {
  const { page } = await otevri('o-webu/', { sirka: 1440, vyska: 900 });
  const vety = await page.$$eval('.footer-vety > p:not([data-paticka-poznamka])', (p) => p.map((x) => x.textContent.replace(/\u00a0/g, ' ').trim()));
  assert.equal(vety.length, 3);
  assert.match(vety[0], /^Poslední kontrola pravidel \d+\. \d+\. \d{4}\.$/);
  assert.ok(await page.$eval('.site-footer [data-pomoc]', (a) => a.checkVisibility()));
  await page.click('label[for="t-dark"]');
  const tmavy = await page.evaluate(() => ({
    pozadi: getComputedStyle(document.body).backgroundColor,
    pas: getComputedStyle(document.querySelector('.pas')).backgroundColor,
    karta: getComputedStyle(document.querySelector('.card')).backgroundColor,
  }));
  assert.deepEqual(tmavy, { pozadi: 'rgb(10, 26, 30)', pas: 'rgb(14, 59, 67)', karta: 'rgb(19, 41, 47)' });
  await page.close();
});
