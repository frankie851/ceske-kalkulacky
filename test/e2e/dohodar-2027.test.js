// E2E: Dohodář 2027 nad sestaveným webem. Spuštění: npx eleventy && node --test test/e2e/dohodar-2027.test.js
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { otevri, zavri, text, vypln } from './pomocnik.mjs';

after(zavri);
const CESTA = 'prace-rodina/dohodar-2027/';
const zvol = (page, nazev, hodnota) => page.click(`label[for="${nazev}-${hodnota}"]`);

test('výchozí výsledek, upozornění na hranici a přeplatek', async () => {
  const { page, chyby } = await otevri(CESTA);
  assert.equal(await text(page, '[data-vysledek-cislo]'), '7 500 Kč');
  // 12 500 − 888 − 563 − doplatek 1 674 − záloha 1 875 = 7 500; pod hranicí 10 624 − 3 362 = 7 262
  const vse = await text(page, '#dohodar-vysledek');
  assert.match(vse, /takže by ti zbylo o 238 Kč méně/);
  assert.match(vse, /můžeš dostat zpět 22 500 Kč/);
  assert.match(vse, /16 725 Kč/);
  assert.equal(await page.$eval('#vysledek', (el) => el.hasAttribute('data-ukazka')), false);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('student s prohlášením 25 000 Kč, 3 měsíce: čistá, přeplatek a skrytá otázka na pojištění', async () => {
  const { page, chyby } = await otevri(CESTA);
  await vypln(page, '#odmena', '25 000');
  await zvol(page, 'prohlaseni', 'ano');
  await zvol(page, 'student', 'ano');
  await page.select('#mesice', '3');
  assert.equal(await text(page, '[data-vysledek-cislo]'), '21 255 Kč');
  assert.equal(await text(page, '[data-lista-cislo]'), '21 255 Kč');
  assert.match(await text(page, '#rok-nadpis'), /vrátí se ti 2 535 Kč/);
  assert.equal(await page.$eval('[data-pojisteni]', (el) => el.checkVisibility()), false);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('jiná práce: upozornění na hranici, otázka na jiné příjmy zmizí a přeplatek se neslibuje', async () => {
  const { page } = await otevri(CESTA);
  await page.select('#pojisteni', 'jinde');
  assert.equal(await text(page, '[data-vysledek-cislo]'), '9 174 Kč');
  assert.match(await text(page, '#dohodar-vysledek'), /při odměně 12 499 Kč ti zbude o 1 450 Kč víc/);
  assert.equal(await page.$eval('[data-jine]', (el) => el.checkVisibility()), false);
  assert.match(await text(page, '#rok-nadpis'), /Záleží na tvých dalších příjmech/);
  await page.close();
});

test('důchod: sleva na pojistném jen u řádného starobního důchodu', async () => {
  const { page } = await otevri(CESTA);
  await vypln(page, '#odmena', '13 000');
  await page.select('#pojisteni', 'duchodce');
  assert.equal(await text(page, '[data-vysledek-cislo]'), '10 387 Kč');
  assert.match(await text(page, '#dohodar-vysledek'), /slevou pro pracující důchodce: 845 Kč/);
  await page.select('#pojisteni', 'jiny-duchod');
  assert.equal(await text(page, '[data-vysledek-cislo]'), '9 542 Kč');
  assert.doesNotMatch(await text(page, '#dohodar-vysledek'), /pracující důchodce/);
  await page.close();
});

test('malé dohody nad 100 000 Kč za rok: upozornění ověřit si přiznání', async () => {
  const { page } = await otevri(CESTA);
  await vypln(page, '#odmena', '12 499');
  assert.match(await text(page, '#dohodar-rok'), /zákon jasně neříká/);
  await page.select('#mesice', '8');
  assert.doesNotMatch(await text(page, '#dohodar-rok'), /zákon jasně neříká/);
  await page.close();
});

test('jiné příjmy: žádná částka přeplatku, jen vysvětlení', async () => {
  const { page } = await otevri(CESTA);
  await zvol(page, 'jine', 'ano');
  const t = await text(page, '#dohodar-rok');
  assert.match(t, /Záleží na tvých dalších příjmech/);
  assert.doesNotMatch(t, /dostat zpět|vrátí se ti/);
  await page.close();
});

test('chybná odměna: hláška u pole, starý výsledek řekne, pro co platí', async () => {
  const { page } = await otevri(CESTA);
  for (const spatne of ['', 'abc', '0', '-5', '12,5', '999999']) {
    await vypln(page, '#odmena', spatne);
    assert.equal(await page.$eval('#odmena', (el) => el.getAttribute('aria-invalid')), 'true', spatne);
    assert.ok((await text(page, '#odmena-chyba')).length > 10, spatne);
    assert.match(await text(page, '[data-stary]'), /platí pro odměnu 12 500 Kč/);
    assert.equal(await text(page, '[data-lista-cislo]'), '–');
  }
  await vypln(page, '#odmena', '12 499');
  assert.equal(await page.$eval('#odmena', (el) => el.hasAttribute('aria-invalid')), false);
  assert.equal(await text(page, '[data-vysledek-cislo]'), '10 624 Kč');
  assert.equal(await page.$('[data-stary]'), null);
  assert.equal(await text(page, '[data-lista-cislo]'), '10 624 Kč');
  await page.close();
});

test('klávesnice: přepnutí na DPČ šipkou', async () => {
  const { page } = await otevri(CESTA, { sirka: 375, vyska: 740 });
  await page.focus('#typ-dpp');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.$eval('#typ-dpc', (el) => el.checked), true);
  assert.match(await text(page, '#vysledek'), /DPČ/);
  await page.close();
});

test('bez JavaScriptu je vidět ukázka', async () => {
  const { page } = await otevri(CESTA, { js: false });
  assert.equal(await text(page, '[data-vysledek-cislo]'), '7 500 Kč');
  await page.close();
});
