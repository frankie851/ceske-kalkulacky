// E2E: Sdílet, nebo nesdílet? nad sestaveným webem.
// Spuštění: npx eleventy && node --test test/e2e/sdilet-nebo-nesdilet.test.js
// Kontrolní příklady mají ručně rozepsaný postup v src/nastroje/sdilet-nebo-nesdilet/test/vypocet.test.js.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { otevri, zavri, text, vypln } from './pomocnik.mjs';
import { rychlaRada } from '../../src/nastroje/sdilet-nebo-nesdilet/vypocet.js';

after(zavri);
const pravidla = JSON.parse(fs.readFileSync(new URL('../../src/nastroje/sdilet-nebo-nesdilet/rules.json', import.meta.url), 'utf8'));
const CESTA = 'prace-rodina/sdilet-nebo-nesdilet/';
const RADY = /doporuč|vyplat[íi]|výhodn|sdílejte|nesdílejte|měli byste|radíme|je lepší/i;
// Vložení textu ze schránky do pole (sloupec čísel pod sebou).
const vloz = (page, selektor, obsah) => page.$eval(selektor, (el, t) => {
  const dt = new DataTransfer();
  dt.setData('text', t);
  el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
}, obsah);
const bunka = (kdo, rok, sloupec) => `[data-tabulka="${kdo}"] input[data-rok="${rok}"][data-sloupec="${sloupec}"]`;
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
  assert.deepEqual([await text(page, '[data-zmena="a"]'), await text(page, '[data-zmena="b"]')], ['−2 005 Kč', '+2 004 Kč']);
  assert.equal(await text(page, '[data-lista-cislo]'), '−2 005 / +2 004 Kč');
  assert.equal(await text(page, '[data-shrnuti]'), 'Se sdílením dostane první z manželů o 2 005 Kč měsíčně méně a druhý z manželů o 2 004 Kč měsíčně více. Domácnost dohromady dostane prakticky stejně.');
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
  assert.match(await text(page, '[data-shrnuti]'), /Domácnost dohromady dostane prakticky stejně\./); // +2 Kč je zaokrouhlení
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
  const ukazka = await radky(page);
  await page.click('label[for="rezim-presny"]');
  assert.deepEqual(await radky(page), ukazka);
  assert.match(await text(page, '[data-tabulka="a"] [data-puvod]'), /^Tabulka i doba pojištění jsou vyplněné ukázkou, ne tvými údaji: mzda 62 000 Kč měsíčně, práce od roku 1989\./);
  // vlastní rychlý odhad: tabulka se předvyplní jím a ruční úpravy ho nemažou celý
  await page.click('label[for="rezim-rychly"]');
  await vypln(page, '#mzda-a', '62 500');
  const pred = await radky(page);
  await page.click('label[for="rezim-presny"]');
  assert.deepEqual(await radky(page), pred);
  assert.match(await text(page, '[data-tabulka="a"] [data-puvod]'), /^Tabulka i doba pojištění jsou vyplněné tvým rychlým odhadem: mzda 62 500 Kč měsíčně, práce od roku 1989\./);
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
  // R-20: vlastní rychlý odhad v nepřepsaných letech zůstává (jsou to údaje člověka) a stránka to říká
  assert.equal(await hodnota(2002, 'vz') !== '', true);
  assert.equal(await hodnota(1999, 'vz') !== '', true);
  assert.equal(await page.$eval('#let-a', (el) => el.value), '46');
  assert.match(await text(page, '[data-tabulka="a"] [data-puvod]'), /^Roky, které zůstaly nepřepsané, jsou dál z rychlého odhadu: mzda 62 500 Kč měsíčně, práce od roku 1989\./);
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
  assert.equal(await text(page, '[data-zmena="a"]') !== '−2 005 Kč', true);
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
  assert.equal(await text(page, '[data-zmena="a"]'), '−2 005 Kč');
  assert.equal(await text(page, '[data-lista-cislo]'), '−2 005 / +2 004 Kč');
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

// ---------- Opravy po revizi, kolo 1 (docs/revize/32-revize.md) ----------

test('R-04 a R-05: různé změny se ukážou zvlášť nahoře i v liště, věta o součtu sedí s číslem', async () => {
  const { page, chyby } = await otevri(CESTA, { sirka: 360, vyska: 740 });
  await vypln(page, '#mzda-a', '22 000');
  await vypln(page, '#mzda-b', '14 000');
  await vypln(page, '#od-b', '2007');
  await vypln(page, '#snatek', '2007');
  assert.deepEqual([await text(page, '[data-zmena="a"]'), await text(page, '[data-zmena="b"]')], ['−1 409 Kč', '0 Kč']);
  assert.equal(await text(page, '[data-lista-cislo]'), '−1 409 / 0 Kč');
  assert.match(await text(page, '[data-lista-popis]'), /první \/ druhý/);
  const vse = await text(page, '#sdilet-vysledek');
  assert.doesNotMatch(vse, /přesune|mění jen málo/);
  assert.match(vse, /Dohromady to u domácnosti dělá o 1 409 Kč měsíčně méně\./);
  // lišta se dvěma čísly se na 360 px vejde vedle tlačítka
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  assert.equal(await page.$eval('[data-lista-cislo]', (el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= document.querySelector('.lepiva-lista .btn').getBoundingClientRect().left), true);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-01 až R-03: upozornění na péči je hned u čísel, doba pojištění 33 let a úprava přiznaného důchodu', async () => {
  const { page } = await otevri(CESTA);
  assert.match(await text(page, '#vysledek'), /Pečoval někdo z vás o dítě do 3 let\? Pak počítej s jinými čísly/);
  assert.equal(await page.$eval('#vysledek .notice', (el) => el.checkVisibility()), true);
  await vypln(page, '#od-b', '2005'); // odchod 2038 → 33 let
  const vse = await text(page, '#sdilet-vysledek');
  assert.match(vse, /Druhý z manželů: doba pojištění 33 let stačí jen bez náhradních dob/);
  assert.doesNotMatch(vse, /na řádný důchod nestačí|na druhém už nezávisí/);
  assert.match(await text(page, '#sdilet-cokdyz'), /Úřad může už přiznaný starobní důchod snížit/);
  const pravidla = await text(page, '#sdilet-pravidla');
  assert.match(pravidla, /Může se už přiznaný důchod změnit/);
  assert.match(pravidla, /Partneři a registrovaní partneři Sdílet můžou i partneři/);
  assert.match(pravidla, /Práce v cizině/);
  assert.doesNotMatch(pravidla, /sdílením se nemění/);
  await page.close();
});

test('R-06: opakované přepnutí na přesný výpočet převezme nový rychlý odhad', async () => {
  const { page, chyby } = await otevri(CESTA);
  const zmeny = async () => [await text(page, '[data-zmena="a"]'), await text(page, '[data-zmena="b"]')];
  await vypln(page, '#mzda-b', '18 000');
  await page.click('label[for="rezim-presny"]');
  assert.deepEqual(await zmeny(), ['−3 150 Kč', '+5 218 Kč']);
  await page.click('label[for="rezim-rychly"]');
  await vypln(page, '#mzda-b', '40 000');
  await vypln(page, '#od-b', '1995');
  const rychle = await zmeny();
  assert.notDeepEqual(rychle, ['−3 150 Kč', '+5 218 Kč']);
  await page.click('label[for="rezim-presny"]');
  assert.deepEqual(await zmeny(), rychle); // dřív se ukázal výsledek ze staré mzdy 18 000 Kč
  assert.equal(await page.$eval('#let-b', (el) => el.value), '43'); // 2038 − 1995, i doba pojištění je nová
  assert.equal(await page.$('[data-zastarala]'), null);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-06: ručně upravená tabulka se nepřepíše, ale řekne, že patří k dřívějšímu odhadu', async () => {
  const { page } = await otevri(CESTA);
  const zmeny = async () => [await text(page, '[data-zmena="a"]'), await text(page, '[data-zmena="b"]')];
  await vypln(page, '#mzda-b', '36 000'); // vlastní rychlý odhad, ne ukázka
  const predUpravou = await zmeny();
  await page.click('label[for="rezim-presny"]');
  await vypln(page, '[data-tabulka="b"] input[data-rok="2000"][data-sloupec="vz"]', '123 456');
  const upravene = await zmeny();
  assert.notDeepEqual(upravene, predUpravou);
  await page.click('label[for="rezim-rychly"]');
  await page.click('label[for="rezim-presny"]');
  assert.equal(await page.$('[data-zastarala]'), null); // odhad se nezměnil, není na co upozorňovat
  await page.click('label[for="rezim-rychly"]');
  await vypln(page, '#mzda-b', '50 000');
  const rychle = await zmeny();
  await page.click('label[for="rezim-presny"]');
  assert.equal(await page.$eval('[data-tabulka="b"] input[data-rok="2000"][data-sloupec="vz"]', (el) => el.value), '123 456');
  assert.deepEqual(await zmeny(), upravene);
  assert.match(await text(page, '[data-tabulka="b"] [data-zastarala]'), /patří k dřívějšímu zadání.*Vyplnit znovu odhadem/);
  assert.equal(await page.$('[data-tabulka="a"] [data-zastarala]'), null); // první z manželů tabulku neupravoval
  await page.click('[data-odhad="b"]');
  assert.equal(await page.$('[data-zastarala]'), null);
  assert.deepEqual(await zmeny(), rychle);
  await page.close();
});

test('R-11 a R-13: sňatek před narozením se odmítne a hláška říká rozsah', async () => {
  const { page } = await otevri(CESTA);
  await vypln(page, '#snatek', '1970');
  assert.equal(await text(page, '#snatek-chyba .error-text'), 'Sňatek nemůže být dřív než v roce 1988, kdy bylo mladšímu z vás 16 let.');
  assert.match(await text(page, '#vysledek [data-stary]'), /patří k předchozímu zadání/);
  await vypln(page, '#snatek', '3000');
  assert.equal(await text(page, '#snatek-chyba .error-text'), 'Zadej rok sňatku mezi 1966 a 2080, třeba 1996.');
  await vypln(page, '#snatek', '1996');
  await vypln(page, '#mzda-a', '45 000,50');
  assert.equal(await text(page, '#mzda-a-chyba .error-text'), 'Zadej hrubou měsíční mzdu v celých korunách, od 1 Kč do 500 000 Kč.');
  await page.close();
});

test('kolo 2, R-08: prázdné roky po rodičovské se dopočítají z posledního roku s výdělkem a stránka to řekne', async () => {
  const { page, chyby } = await otevri(CESTA);
  await vypln(page, '#mzda-b', '36 000'); // vlastní rychlý odhad: 12 × 36 000 = 432 000 Kč ročně v dnešních cenách
  await page.click('label[for="rezim-presny"]');
  assert.equal(await page.$eval('[data-tabulka="b"] [data-dopocet]', (el) => el.hidden), true); // všechny roky jsou vyplněné odhadem
  for (const [rok, dny] of [[2023, 365], [2024, 366], [2025, 365]]) {
    await vypln(page, bunka('b', rok, 'vz'), '0');
    await vypln(page, bunka('b', rok, 'vyl'), dny);
  }
  const dopoctene = await radky(page); // budoucí roky jsou vyplněné odhadem: správný výsledek
  // a) roky od 2026 má dopočítat nástroj. Dřív je doplnil nulou podle roku 2025.
  for (let rok = 2026; rok <= 2037; rok += 1) await vypln(page, bunka('b', rok, 'vz'), '');
  assert.deepEqual(await radky(page), dopoctene);
  assert.match(await text(page, '[data-tabulka="b"] [data-dopocet]'), /^Roky 2026 až 2037 dopočítáváme podle roku 2022: asi 36 000 Kč měsíčně v dnešních cenách\. Počítáme tedy, že od roku 2026 zase vyděláváš jako v roce 2022\. Jestli ne, napiš do roku 2026 nulu a zkopíruj ji šipkou do dalších let\./);
  assert.equal((await page.$eval(bunka('b', 2030, 'vz'), (el) => el.placeholder)).replace(/[\u00a0\u202f]/g, ' '), '≈ 432 000');
  // b) prázdné i roky rodičovské, vyloučené dny zůstaly. Dřív do nich nástroj připsal plný výdělek.
  for (const rok of [2023, 2024, 2025]) await vypln(page, bunka('b', rok, 'vz'), '');
  assert.deepEqual(await radky(page), dopoctene);
  assert.equal(await page.$eval(bunka('b', 2024, 'vz'), (el) => el.placeholder), '≈ 0');
  assert.match(await text(page, '[data-tabulka="b"] [data-dopocet]'), /^Roky 2023 až 2037 dopočítáváme podle roku 2022/);
  // c) pár dnů s odměnou v roce rodičovské: vzorem zůstává rok 2022, žádná milionová mzda
  await vypln(page, bunka('b', 2024, 'vz'), '60 000');
  await vypln(page, bunka('b', 2024, 'vyl'), '350');
  assert.match(await text(page, '[data-tabulka="b"] [data-dopocet]'), /^Roky 2025 až 2037 dopočítáváme podle roku 2022: asi 36 000 Kč měsíčně/);
  assert.equal((await page.$eval(bunka('b', 2030, 'vz'), (el) => el.placeholder)).replace(/[\u00a0\u202f]/g, ' '), '≈ 432 000');
  assert.deepEqual(chyby, []);
  await page.close();
});

test('kolo 2, R-15: změna roku odchodu v přesném výpočtu předvyplní znovu tabulku i dobu pojištění', async () => {
  const { page, chyby } = await otevri(CESTA);
  await page.click('label[for="rezim-presny"]');
  assert.equal(await page.$eval('#let-b', (el) => el.value), '47'); // 2038 − 1991
  await vypln(page, '#odchod-b', '2042');
  assert.equal(await page.$eval('#let-b', (el) => el.value), '51'); // dřív zůstalo 47 let a důchod vyšel 21 106 → 22 953 Kč
  assert.equal(await page.$('[data-tabulka="b"] input[data-rok="2041"][data-sloupec="vz"]') !== null, true);
  const presne = await radky(page);
  assert.deepEqual(presne[1].slice(1), ['22 462 Kč', '24 466 Kč', '+2 004 Kč']);
  assert.equal(await page.$('[data-zastarala]'), null);
  await page.click('label[for="rezim-rychly"]');
  assert.deepEqual(await radky(page), presne); // oba režimy dávají pro stejné zadání stejný výsledek
  // rok narození přepíše rok odchodu (dokud ho člověk nezměnil sám), a tím i tabulku a dobu pojištění
  await page.click('label[for="rezim-presny"]');
  await vypln(page, '#narozeni-a', '1968');
  const odchodA = await page.$eval('#odchod-a', (el) => el.value);
  assert.equal(await page.$eval('#let-a', (el) => el.value), String(Number(odchodA) - 1989));
  const poZmeneNarozeni = await radky(page);
  await page.click('label[for="rezim-rychly"]');
  assert.deepEqual(await radky(page), poZmeneNarozeni);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('kolo 2, R-15: po ruční úpravě se doba pojištění nepřepíše, ale stránka na ni upozorní', async () => {
  const { page } = await otevri(CESTA);
  await page.click('label[for="rezim-presny"]');
  await vypln(page, '#let-b', '44');
  await vypln(page, '#odchod-b', '2042');
  assert.equal(await page.$eval('#let-b', (el) => el.value), '44');
  assert.match(await text(page, '[data-tabulka="b"] [data-zastarala]'), /Tabulka a doba pojištění patří k dřívějšímu zadání.*rok odchodu/);
  assert.equal(await page.$('[data-tabulka="a"] [data-zastarala]'), null);
  await page.click('[data-odhad="b"]');
  assert.equal(await page.$eval('#let-b', (el) => el.value), '51');
  assert.equal(await page.$('[data-zastarala]'), null);
  await page.close();
});

test('kolo 2, R-14, R-16 a R-19: pravidla jsou sbalená, upozornění zmiňuje chystanou novelu, zdroje nemají dvě tečky', async () => {
  const { page, chyby } = await otevri(CESTA, { sirka: 360 });
  assert.equal(await page.$eval('#sdilet-pravidla-vse', (el) => el.open), false);
  assert.equal(await text(page, '#sdilet-pravidla-vse > summary'), 'Ukázat všech 15 pravidel sdílení');
  assert.equal(await page.$eval('#sdilet-pravidla-vse dl', (el) => el.checkVisibility()), false);
  await page.focus('#sdilet-pravidla-vse > summary');
  await page.keyboard.press('Enter'); // rozbalí se i klávesnicí
  assert.equal(await page.$eval('#sdilet-pravidla-vse dl', (el) => el.checkVisibility()), true);
  assert.match(await text(page, '#sdilet-pravidla-vse'), /Partneři a registrovaní partneři/);
  assert.match(await text(page, '#vysledek'), /Tahle pravidla se mají změnit\. Chystaná novela má u nově přiznaných důchodů výchovné i tohle srovnání zrušit\. Zatím neplatí\./);
  assert.doesNotMatch(await text(page, 'main'), /Sb\.\./);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('kolo 3, R-20: rovnou přesný výpočet s vloženými výdělky dá stejný výsledek jako správně vyplněný rychlý odhad', async () => {
  // Druhý z manželů: 18 000 Kč měsíčně od roku 1991. Sloupec výdělků 1991–2025 je přesně to, co z toho udělá rychlý odhad.
  const sloupec = rychlaRada({ mzda: 18000, rokOd: 1991, rokPriznani: 2026 }, pravidla).map((r) => r.vz).join('\n');
  // Postup 1: nejdřív rychlý odhad.
  const prvni = await otevri(CESTA);
  await vypln(prvni.page, '#mzda-b', '18 000');
  const spravne = await radky(prvni.page);
  await prvni.page.close();
  // Postup 2: rovnou přesný výpočet. V tabulce je ukázka (34 000 Kč od roku 1991) a stránka to říká.
  const { page, chyby } = await otevri(CESTA);
  await page.click('label[for="rezim-presny"]');
  assert.match(await text(page, '[data-tabulka="b"] [data-puvod]'), /^Tabulka i doba pojištění jsou vyplněné ukázkou, ne tvými údaji: mzda 34 000 Kč měsíčně, práce od roku 1991\. Jakmile zadáš vlastní výdělek, ukázka z tabulky i z doby pojištění zmizí\./);
  await vloz(page, bunka('b', 1991, 'vz'), sloupec);
  // Ukázka zmizela: roky od 2026 jsou prázdné a dopočítají se z roku 2025. Dřív v nich zůstalo 408 000 Kč z ukázky.
  assert.equal(await page.$eval(bunka('b', 2025, 'vz'), (el) => el.value), String(Math.round(18000 / 51663 * 12 * 48900)));
  assert.equal(await page.$eval(bunka('b', 2026, 'vz'), (el) => el.value), '');
  assert.equal((await page.$eval(bunka('b', 2026, 'vz'), (el) => el.placeholder)).replace(/[\u00a0\u202f]/g, ' '), '≈ 216 000'); // 12 × 18 000
  assert.match(await text(page, '[data-tabulka="b"] [data-dopocet]'), /^Roky 2026 až 2037 dopočítáváme podle roku 2025: asi 18 000 Kč měsíčně/);
  assert.equal(await page.$eval('[data-tabulka="b"] [data-puvod]', (el) => el.hidden), true);
  // I doba pojištění z ukázky zmizela a stránka chce skutečnou. Starý výsledek je označený.
  assert.equal(await page.$eval('#let-b', (el) => el.value), '');
  assert.match(await text(page, '#let-b-chyba'), /Zadej dobu pojištění v celých letech/);
  assert.notEqual(await page.$('[data-stary]'), null);
  await vypln(page, '#let-b', '47');
  assert.equal(await page.$('[data-stary]'), null);
  assert.deepEqual(await radky(page), spravne);
  // První z manželů je dál ukázka a stránka to u něj říká.
  assert.match(await text(page, '[data-tabulka="a"] [data-puvod]'), /ukázkou, ne tvými údaji/);
  assert.equal(await page.$eval('#let-a', (el) => el.value), '46');
  assert.deepEqual(chyby, []);
  await page.close();
});

test('kolo 3, R-20: schovaný začátek práce z ukázky se nepoužije, když k roku narození nesedí', async () => {
  const { page } = await otevri(CESTA);
  await page.click('label[for="rezim-presny"]');
  assert.equal(await page.$eval('#let-b', (el) => el.value), '47');
  await vypln(page, '#narozeni-b', '1980'); // v roce 1991 bylo druhému 11 let: dřív se doba pojištění předvyplnila na 55 let
  assert.equal(await page.$eval('#let-b', (el) => el.value), '');
  assert.equal(await page.$eval(bunka('b', 2010, 'vz'), (el) => el.value), '');
  assert.match(await text(page, '#let-b-chyba'), /Zadej dobu pojištění v celých letech/);
  assert.match(await text(page, '#tabulka-b-chyba'), /Vyplň výdělek aspoň v jednom roce/);
  // ručně zadaná nesmyslně dlouhá doba dostane u výsledku upozornění
  await vypln(page, bunka('b', 2010, 'vz'), '300 000');
  await vypln(page, '#let-b', '55');
  assert.match(await text(page, '#sdilet-vysledek'), /Druhý z manželů: doba pojištění 55 let je delší, než může být/);
  await page.close();
});

test('kolo 3, R-21 a R-22: rok bez výdělku na konci a celý vyloučený rok s výdělkem mají hlášku', async () => {
  const { page, chyby } = await otevri(CESTA);
  await vypln(page, '#mzda-b', '36 000');
  await page.click('label[for="rezim-presny"]');
  assert.equal(await page.$eval('[data-tabulka="b"] [data-vylouceny]', (el) => el.hidden), true);
  // R-22: k roku 1998 dopsaný celý vyloučený rok, výdělek z odhadu v poli zůstal
  await vypln(page, bunka('b', 1998, 'vyl'), '365');
  assert.match(await text(page, '[data-tabulka="b"] [data-vylouceny]'), /^Rok 1998 je celý vyloučený, ale má výdělek\..*Zkontroluj ho podle výpisu\.$/);
  assert.match(await text(page, '#sdilet-vysledek'), /Druhý z manželů: celý vyloučený rok s výdělkem/);
  await vypln(page, bunka('b', 1998, 'vz'), '0');
  assert.equal(await page.$eval('[data-tabulka="b"] [data-vylouceny]', (el) => el.hidden), true);
  assert.doesNotMatch(await text(page, '#sdilet-vysledek'), /celý vyloučený rok s výdělkem/);
  // R-21: rok 2025 bez výdělku a bez vyloučených dnů, další roky prázdné
  await vypln(page, bunka('b', 2025, 'vz'), '0');
  for (let rok = 2026; rok <= 2037; rok += 1) await vypln(page, bunka('b', rok, 'vz'), '');
  assert.match(await text(page, '[data-tabulka="b"] [data-dopocet]'), /^Roky 2026 až 2037 dopočítáváme podle roku 2024: asi 36 000 Kč měsíčně v dnešních cenách\. Počítáme tedy, že od roku 2026 zase vyděláváš jako v roce 2024\. Jestli ne, napiš do roku 2026 nulu a zkopíruj ji šipkou do dalších let\./);
  const sNavratem = await radky(page);
  await vypln(page, bunka('b', 2026, 'vz'), '0');
  await page.click('[data-tabulka="b"] [data-dolu="2026"]');
  assert.equal(await page.$eval('[data-tabulka="b"] [data-dopocet]', (el) => el.hidden), true);
  assert.notDeepEqual(await radky(page), sNavratem);
  // R-25: konec manželství v nesmyslném roce
  await vypln(page, '#konec', '3000');
  assert.match(await text(page, '#konec-chyba'), /Zadej rok konce manželství nejvýš 2080/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('kolo 3, R-26: při tisku se velké bloky smějí dělit mezi strany a sloupec výsledku není mřížka', async () => {
  // Mřížka s rámečky, které se nesměly dělit, se při ukládání do PDF tiskla přes sebe (text přes text na 10. straně).
  const { page } = await otevri(CESTA, { sirka: 1200, vyska: 900 });
  await page.emulateMediaType('print');
  const styl = (selektor, vlastnost) => page.$eval(selektor, (el, v) => getComputedStyle(el)[v], vlastnost);
  assert.equal(await styl('.sdilet .calc-main', 'display'), 'block');
  assert.equal(await styl('#sdilet-vysledek', 'display'), 'block');
  for (const selektor of ['#sdilet-proc', '#sdilet-cokdyz', '#vysledek', '#sdilet-pravidla', '#krok-a']) assert.equal(await styl(selektor, 'breakInside'), 'auto', selektor);
  for (const selektor of ['#sdilet-vysledek .notice', '#sdilet-cokdyz tbody tr', '.sdilet-otazky > div']) assert.equal(await styl(selektor, 'breakInside'), 'avoid', selektor);
  await page.close();
});
