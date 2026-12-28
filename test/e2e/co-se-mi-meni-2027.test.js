// E2E: Co se mi mění v roce 2027. Spuštění: npx eleventy && node --test test/e2e/co-se-mi-meni-2027.test.js
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { otevri, zavri, text } from './pomocnik.mjs';

after(zavri);
const CESTA = 'dane-podnikani/co-se-mi-meni-2027/';
const zvol = async (page, ...hodnoty) => {
  for (const h of hodnoty) await page.click(`input[value="${h}"] + label`);
  await page.click('.quiz button[type="submit"]');
};
const zmeny = (page) => page.$$eval('[data-zmena]', (els) => els.map((el) => el.dataset.zmena));

test('OSVČ na paušální dani s hotovostí: tři obrazovky a tři změny', async () => {
  const { page, chyby } = await otevri(CESTA);
  assert.equal(await page.$('#zmeny-bez-js'), null);
  await zvol(page, 'osvc-hlavni');
  assert.match(await text(page, '.bar-label'), /Krok 2 z 3/);
  await zvol(page, 'pasmo1');
  await zvol(page, 'ano');
  assert.deepEqual(await zmeny(page), ['eet-off', 'pausalni-dan', 'eet-2']);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'vysledek-nadpis');
  assert.deepEqual(chyby, []);
  await page.close();
});

test('každá změna má štítek, zdroj a údaje před a po', async () => {
  const { page } = await otevri(CESTA);
  await zvol(page, 'zamestnanec', 'rodic-skolka');
  const karty = await page.$$eval('[data-zmena]', (els) => els.map((el) => ({
    stitek: el.querySelector('.badge')?.textContent, zdroj: el.querySelector('.zmena-odkazy a')?.href, udaju: el.querySelectorAll('dt').length,
  })));
  assert.equal(karty.length, 8);
  for (const k of karty) {
    assert.match(k.stitek.replace(/\u00a0/g, ' '), /^(Platí|Platí od 1\. 1\. 2027|Schváleno, čeká na vyhlášení|V legislativním procesu)$/);
    assert.match(k.zdroj, /^https:\/\//);
    assert.equal(k.udaju, 4);
  }
  await page.close();
});

test('bez výběru se objeví chyba; Zpět a Upravit si odpovědi pamatují, Začít znovu je smaže', async () => {
  const { page } = await otevri(CESTA);
  await page.click('.quiz button[type="submit"]');
  assert.match(await text(page, '#krok-chyba'), /Zaškrtni aspoň jednu/);
  await zvol(page, 'duchodce');
  await page.click('[data-akce="zpet"]');
  assert.equal(await page.$eval('input[value="duchodce"]', (el) => el.checked), true);
  await page.click('.quiz button[type="submit"]');
  await zvol(page, 'pobiram');
  assert.ok((await zmeny(page)).includes('duchody-valorizace'));
  await page.click('[data-akce="upravit"]');
  assert.equal(await page.$eval('input[value="duchodce"]', (el) => el.checked), true);
  await page.click('.quiz button[type="submit"]');
  await page.click('.quiz button[type="submit"]');
  await page.click('[data-akce="znovu"]');
  assert.equal(await page.$$eval('#zmeny-app input:checked', (els) => els.length), 0);
  await page.close();
});

test('celý průchod klávesnicí na 375 px', async () => {
  const { page } = await otevri(CESTA, { sirka: 375, vyska: 740 });
  await page.focus('input[value="zamestnanec"]');
  await page.keyboard.press('Space');
  for (let i = 0; i < 30 && !(await page.evaluate(() => document.activeElement.matches('.quiz [type="submit"]'))); i += 1) await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  assert.ok((await zmeny(page)).includes('minimalni-mzda'));
  await page.close();
});

test('tlačítko tisku otevře tisk prohlížeče a v tisku nejsou tlačítka', async () => {
  const { page } = await otevri(CESTA);
  await page.evaluate(() => { window.print = () => { window.tisknuto = true; }; });
  await zvol(page, 'student');
  await page.click('[data-akce="tisk"]');
  assert.equal(await page.evaluate(() => window.tisknuto), true);
  await page.emulateMediaType('print');
  assert.equal(await page.$eval('[data-akce="tisk"]', (el) => el.checkVisibility()), false);
  assert.equal(await page.$eval('[data-zmena]', (el) => el.checkVisibility()), true);
  await page.close();
});

test('R-44: u DAC8 je stejný stav zákona jako v DAC8 zrcadle a odkaz vede tam, s JavaScriptem i bez něj', async () => {
  const { kratce } = JSON.parse(fs.readFileSync(new URL('../../src/_data/zmeny2027.json', import.meta.url), 'utf8')).find((z) => z.id === 'dac8');
  for (const js of [true, false]) {
    const { page } = await otevri(CESTA, { js });
    if (js) await zvol(page, 'krypto');
    const karta = await text(page, '[data-zmena="dac8"]');
    const odkazy = await page.$$eval('[data-zmena="dac8"] a', (els) => els.map((e) => e.href));
    assert.ok(odkazy.some((h) => /\/penize\/dac8-zrcadlo\/$/.test(h)), odkazy.join(' '));
    await page.close();
    const zrcadlo = await otevri('penize/dac8-zrcadlo/', { js });
    const pruh = await text(zrcadlo.page, 'main');
    for (const t of [karta, pruh]) assert.ok(t.replace(/\s+/g, ' ').includes(kratce), kratce);
    await zrcadlo.page.close();
  }
});

test('bez JavaScriptu jsou vidět všechny změny', async () => {
  const { page } = await otevri(CESTA, { js: false });
  assert.ok((await zmeny(page)).length >= 15);
  await page.close();
});
