// E2E: Sdílet, nebo nesdílet? nad sestaveným webem.
// Spuštění: npx eleventy && node --test test/e2e/sdilet-nebo-nesdilet.test.js
// Kontrolní příklady mají ručně rozepsaný postup v src/nastroje/sdilet-nebo-nesdilet/test/vypocet.test.js.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { otevri, zavri, text, vypln } from './pomocnik.mjs';

after(zavri);
const CESTA = 'prace-rodina/sdilet-nebo-nesdilet/';
const RADY = /doporuč|vyplat[íi]|výhodn|sdílejte|nesdílejte|měli byste|radíme|je lepší/i;
const radky = (page) => page.$$eval('#vysledek tbody tr', (trs) => trs.map((tr) => [...tr.children].map((td) => td.textContent.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim())));

// Přesný režim: oba narození 2003, důchod 2027 (rozhodné období 2022–2026), 40 let pojištění, sňatek 2024.
async function presnyPriklad(page, vzA, vzB) {
  await page.click('label[for="rezim-presny"]');
  for (const [kdo, vz] of [['a', vzA], ['b', vzB]]) {
    await vypln(page, `#narozeni-${kdo}`, '2003');
    await vypln(page, `#odchod-${kdo}`, '2027');
    await vypln(page, `#let-${kdo}`, '40');
    await page.click(`[data-vymazat="${kdo}"]`);
    for (const [rok, castka] of Object.entries(vz)) await vypln(page, `[data-tabulka="${kdo}"] input[data-rok="${rok}"][data-sloupec="vz"]`, castka);
  }
  await vypln(page, '#snatek', '2024');
}

test('výchozí rychlý odhad: částky, věta bez rady a žádné chyby', async () => {
  const { page, chyby } = await otevri(CESTA);
  assert.equal(await text(page, '[data-vysledek-cislo]'), '2 005 Kč');
  assert.equal(await text(page, '[data-shrnuti]'), 'Se sdílením dostane první z manželů o 2 005 Kč měsíčně méně a druhý z manželů o 2 004 Kč měsíčně více. Domácnost dohromady dostane o 1 Kč měsíčně méně.');
  const r = await radky(page);
  assert.deepEqual(r[0].slice(1), ['25 620 Kč', '23 615 Kč', '−2 005 Kč']);
  assert.deepEqual(r[1].slice(1), ['21 106 Kč', '23 110 Kč', '+2 004 Kč']);
  const vse = await text(page, '#sdilet-vysledek');
  assert.match(vse, /Nástroj neradí, jestli sdílet/);
  assert.match(vse, /Sdílejí se roky 1997 až 2034/);
  assert.doesNotMatch(vse, RADY);
  assert.equal(await page.$eval('#vysledek', (el) => el.hasAttribute('data-ukazka')), false);
  assert.equal(await page.$eval('[data-tisk]', (el) => el.hidden), false);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('kontrolní příklad 1 v přesném režimu: oba pod první redukční hranicí', async () => {
  const { page, chyby } = await otevri(CESTA);
  await presnyPriklad(page, { 2025: '600 000', 2026: '600 000' }, { 2025: '400 000', 2026: '400 000' });
  const r = await radky(page);
  assert.deepEqual(r[0].slice(1), ['17 176 Kč', '15 176 Kč', '−2 000 Kč']);
  assert.deepEqual(r[1].slice(1), ['13 174 Kč', '15 176 Kč', '+2 002 Kč']);
  assert.match(await text(page, '[data-shrnuti]'), /Domácnost dohromady dostane o 2 Kč měsíčně více\./);
  assert.match(await text(page, '#sdilet-vysledek'), /Sdílejí se roky 2025 až 2026/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('kontrolní příklad 2 v přesném režimu: jeden nad první hranicí, druhý pod ní', async () => {
  const { page } = await otevri(CESTA);
  await presnyPriklad(page, { 2025: '1200000', 2026: '1200000' }, { 2025: '300000', 2026: '300000' });
  const r = await radky(page);
  assert.deepEqual(r[0].slice(1), ['21 296 Kč', '18 907 Kč', '−2 389 Kč']);
  assert.deepEqual(r[1].slice(1), ['11 173 Kč', '18 907 Kč', '+7 734 Kč']);
  assert.match(await text(page, '[data-shrnuti]'), /Domácnost dohromady dostane o 5 345 Kč měsíčně více\./);
  assert.doesNotMatch(await text(page, '#sdilet-vysledek'), RADY);
  await page.close();
});

test('přepnutí na přesný režim výsledek nezmění; vložení sloupce a kopírování dolů fungují', async () => {
  const { page, chyby } = await otevri(CESTA);
  const pred = await radky(page);
  await page.click('label[for="rezim-presny"]');
  assert.deepEqual(await radky(page), pred);
  assert.equal(await page.$eval('#od-a', (el) => el.checkVisibility()), false);
  assert.equal(await page.$eval('#let-a', (el) => el.checkVisibility()), true);
  // vložení dvou řádků se dvěma sloupci (výdělek a vyloučené dny) od roku 2000
  await page.$eval('[data-tabulka="a"] input[data-rok="2000"][data-sloupec="vz"]', (el) => {
    const dt = new DataTransfer();
    dt.setData('text', '111 111\t30\n222 222\t0\n');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  const hodnota = (rok, sloupec) => page.$eval(`[data-tabulka="a"] input[data-rok="${rok}"][data-sloupec="${sloupec}"]`, (el) => el.value);
  assert.deepEqual([await hodnota(2000, 'vz'), await hodnota(2000, 'vyl'), await hodnota(2001, 'vz')], ['111 111', '30', '222 222']);
  assert.notDeepEqual(await radky(page), pred);
  await page.click('[data-tabulka="a"] [data-dolu="2001"]');
  assert.equal(await hodnota(2010, 'vz'), '222 222');
  assert.equal(await hodnota(1999, 'vz') !== '222 222', true);
  await page.click('[data-odhad="a"]');
  assert.deepEqual(await radky(page), pred);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('chybné zadání: hláška u pole, starý výsledek řekne, že k zadání nepatří', async () => {
  const { page } = await otevri(CESTA);
  await vypln(page, '#mzda-a', 'abc');
  assert.equal(await page.$eval('#mzda-a', (el) => el.getAttribute('aria-invalid')), 'true');
  assert.equal(await page.$eval('#mzda-a-chyba', (el) => el.hidden), false);
  assert.match(await text(page, '#vysledek [data-stary]'), /patří k předchozímu zadání/);
  await vypln(page, '#mzda-a', '62 000');
  assert.equal(await page.$('[data-stary]'), null);
  assert.equal(await page.$eval('#mzda-a', (el) => el.hasAttribute('aria-invalid')), false);
  await vypln(page, '#odchod-b', '2026');
  assert.match(await text(page, '#odchod-b-chyba'), /od roku 2027/);
  await page.close();
});

test('rok narození předvyplní rok odchodu, dokud ho člověk nepřepíše', async () => {
  const { page } = await otevri(CESTA);
  await vypln(page, '#narozeni-a', '1975');
  assert.equal(await page.$eval('#odchod-a', (el) => el.value), '2041'); // 65 let a 10 měsíců
  await vypln(page, '#odchod-a', '2042');
  await vypln(page, '#narozeni-a', '1976');
  assert.equal(await page.$eval('#odchod-a', (el) => el.value), '2042');
  await page.close();
});

test('klávesnice: psaní do pole přepočítá, Enter skočí na výsledek', async () => {
  const { page } = await otevri(CESTA);
  await page.focus('#mzda-b');
  await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control');
  await page.keyboard.type('62000');
  assert.equal(await text(page, '[data-vysledek-cislo]') !== '2 005 Kč', true);
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => window.scrollY > 0), true);
  await page.close();
});

test('stránka nic neposílá jinam a nic neukládá do adresy ani do úložiště', async () => {
  const { page, url } = await otevri(CESTA);
  const jinam = [];
  const puvod = new URL(url).origin;
  page.on('request', (r) => { if (!r.url().startsWith(puvod) && !r.url().startsWith('data:')) jinam.push(r.url()); });
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload({ waitUntil: 'networkidle0' });
  const ulozenoPred = await page.evaluate(() => JSON.stringify([Object.keys(localStorage), Object.keys(sessionStorage), document.cookie]));
  await vypln(page, '#jmeno-a', 'Petr');
  await vypln(page, '#mzda-a', '80 000');
  await page.click('label[for="rezim-presny"]');
  await vypln(page, '#snatek', '2001');
  assert.deepEqual(jinam, []);
  assert.equal(page.url(), url);
  assert.equal(await page.evaluate(() => JSON.stringify([Object.keys(localStorage), Object.keys(sessionStorage), document.cookie])), ulozenoPred);
  assert.match(await text(page, '[data-shrnuti]'), /dostane Petr o/);
  await page.close();
});

test('bez JavaScriptu: formulář a ukázkový výsledek', async () => {
  const { page } = await otevri(CESTA, { js: false });
  assert.equal(await page.$eval('#vysledek', (el) => el.hasAttribute('data-ukazka')), true);
  assert.equal(await text(page, '[data-vysledek-cislo]'), '2 005 Kč');
  assert.equal(await page.$eval('#mzda-a', (el) => el.checkVisibility()), true);
  assert.match(await text(page, '#sdilet-formular'), /Přepočet potřebuje JavaScript/);
  assert.equal(await page.$eval('[data-tisk]', (el) => el.checkVisibility()), false);
  await page.close();
});

test('360 px: nic nepřetéká v rychlém ani v přesném režimu', async () => {
  const { page } = await otevri(CESTA, { sirka: 360, vyska: 740 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  await page.click('label[for="rezim-presny"]');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  await page.close();
});

test('nástroj je v kategorii, na stránce změn 2027 a ve vyhledávání', async () => {
  const { page } = await otevri('prace-rodina/');
  assert.ok(await page.$('a[href$="/prace-rodina/sdilet-nebo-nesdilet/"]'));
  await page.close();
  const zmeny = await otevri('co-se-meni-2027/');
  assert.ok(await zmeny.page.$('a[href$="/prace-rodina/sdilet-nebo-nesdilet/"]'));
  await zmeny.page.close();
  for (const dotaz of ['sdílení', 'duchod manzele', 'sdilet']) {
    const h = await otevri(`hledat/?q=${encodeURIComponent(dotaz)}`);
    await h.page.waitForSelector('main a[href$="/prace-rodina/sdilet-nebo-nesdilet/"]', { visible: true, timeout: 5000 });
    await h.page.close();
  }
});
