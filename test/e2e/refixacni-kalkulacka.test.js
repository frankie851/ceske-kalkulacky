// E2E test Refixační kalkulačky (_site/bydleni-energie/refixacni-kalkulacka/).
// Spuštění: npx eleventy && node --test test/e2e/refixacni-kalkulacka.test.js
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { otevri, vypln, text, zavri } from './pomocnik.mjs';

const CESTA = 'bydleni-energie/refixacni-kalkulacka/';
after(zavri);

/** Rok pevně v budoucnu, aby testy nezávisely na dnešku. */
const ROK = new Date().getFullYear() + 2;
const skryte = (page, sel) => page.$eval(sel, (el) => el.offsetParent === null);
const cast = (t) => Number(t.replace(/[^\d−]/g, '').replace('−', '-'));
const bunka = async (page, radek, sloupec) => text(page, `[data-tabulka-scenaru] tr[data-radek="${radek}"] td:nth-of-type(${sloupec})`);

/** Zadání bez úroku: 1 200 000 Kč na 10 let, všechny sazby 0 %. */
async function zadejBezUroku(page) {
  for (const [id, h] of [['zustatek', '1 200 000'], ['sazba', '0'], ['roky', '10'], ['mesice', ''], ['zustatek-konec', '1 200 000'], ['sazba-nizsi', '0'], ['sazba-stredni', '0'], ['sazba-vyssi', '0'], ['mimoradna', '']]) await vypln(page, `#rk-${id}`, h);
}

test('výsledek z buildu, navigace z kategorie i pomocníka, bez chyb v konzoli', async () => {
  const kat = await otevri('bydleni-energie/');
  assert.ok(await kat.page.$$eval('main a[href$="/refixacni-kalkulacka/"]', (a) => a.length) >= 2, 'karta i pomocník');
  await kat.page.close();
  const { page, chyby } = await otevri(CESTA);
  assert.match(await text(page, '[data-vysledek-cislo]'), /^\d{1,3}( \d{3})* Kč$/);
  assert.equal(await page.$$eval('[data-tabulka-scenaru] tbody tr', (r) => r.length), 3);
  assert.equal(await page.$$eval('[data-fixace]', (r) => r.length), 5);
  assert.equal(await page.$$eval('[data-tabulka-mimoradna] tbody tr', (r) => r.length), 3);
  assert.equal(await page.$$eval('[data-termin]', (r) => r.length), 4);
  assert.equal(await page.$$eval('[data-blok-nabidky]', (r) => r.length), 0, 'blok pro nabídky je vypnutý');
  assert.doesNotMatch(await page.$eval('body', (el) => el.innerText), /Chci porovnat nabídky/);
  assert.match(await text(page, 'main'), /Orientační výpočet, ne finanční poradenství/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('stránka nevolá žádnou cizí službu', async () => {
  const { page } = await otevri(CESTA);
  const hosti = new Set();
  page.on('request', (r) => hosti.add(new URL(r.url()).host));
  await page.reload({ waitUntil: 'networkidle0' });
  await zadejBezUroku(page);
  assert.deepEqual([...hosti].filter(Boolean), [new URL(page.url()).host]);
  await page.close();
});

test('scénáře: přepsaná sazba změní splátku a rozdíly za měsíc, rok a fixaci', async () => {
  const { page } = await otevri(CESTA);
  await zadejBezUroku(page);
  await vypln(page, '#rk-sazba-vyssi', '6');
  // Dnešní splátka 10 000 Kč. Zbývající doba ke konci fixace je kratší než 120 měsíců, proto splátka jen řádově
  assert.equal(await text(page, '.stats li:first-child b'), '10 000 Kč');
  const [splatka, mesic, rok, fixace] = await Promise.all([1, 2, 3, 4].map(async (i) => cast(await bunka(page, 'vyssi', i))));
  assert.equal(mesic, splatka - 10_000);
  assert.equal(rok, mesic * 12);
  assert.equal(fixace, mesic * 60);
  assert.ok(splatka > cast(await bunka(page, 'stredni', 1)));
  await page.close();
});

test('délka fixace předvyplní sazby, ruční přepis zůstane a jde vrátit', async () => {
  const { page } = await otevri(CESTA);
  const sazba = () => page.$eval('#rk-sazba-stredni', (el) => el.value);
  const pet = await sazba();
  await page.select('#rk-fixace', '10');
  assert.notEqual(await sazba(), pet);
  await vypln(page, '#rk-sazba-stredni', '4,5');
  await page.select('#rk-fixace', '5');
  assert.equal(await sazba(), '4,5');
  await page.click('[data-vratit-sazby]');
  assert.equal(await sazba(), pet);
  assert.ok(await skryte(page, '[data-vratit-sazby]'));
  await page.close();
});

test('zůstatek ke konci fixace: dopočet, přepis, vrácení i smazání z klávesnice', async () => {
  const { page } = await otevri(CESTA);
  const hodnota = () => page.$eval('#rk-zustatek-konec', (el) => el.value);
  const dopocet = await hodnota();
  await vypln(page, '#rk-zustatek-konec', '1 000 000');
  assert.equal(await text(page, '.stats li:nth-child(2) b'), '1 000 000 Kč');
  await page.click('[data-vratit-zustatek]');
  assert.equal(await hodnota(), dopocet);
  await page.$eval('#rk-zustatek-konec', (el) => { el.focus(); el.select(); });
  await page.keyboard.press('Backspace');
  assert.equal(await hodnota(), '', 'během psaní se číslo nevrací');
  await page.keyboard.type('900000');
  assert.equal(await text(page, '.stats li:nth-child(2) b'), '900 000 Kč');
  await page.$eval('#rk-zustatek-konec', (el) => { el.focus(); el.select(); });
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab');
  await page.waitForFunction((d) => document.querySelector('#rk-zustatek-konec').value === d, { timeout: 2000 }, dopocet);
  await page.close();
});

test('porovnání fixací: sazba řádku jde přepsat, chyba vyřadí jen ten řádek', async () => {
  const { page } = await otevri(CESTA);
  const radek = (r, k) => text(page, `[data-fixace="${r}"] [data-bunka="${k}"]`);
  const pred = await radek(7, 'splatka');
  await vypln(page, '#rk-fix-7', '0');
  assert.equal(await radek(7, 'uroky'), '0 Kč');
  assert.notEqual(await radek(7, 'splatka'), pred);
  await vypln(page, '#rk-fix-7', 'abc');
  assert.equal(await radek(7, 'splatka'), '–');
  assert.equal(await page.$eval('#rk-fix-7', (el) => el.getAttribute('aria-invalid')), 'true');
  assert.ok(!(await skryte(page, '#vysledek')));
  assert.match(await radek(5, 'splatka'), /Kč$/);
  await page.close();
});

test('mimořádná splátka: část, celý zůstatek a víc než zůstatek', async () => {
  const { page } = await otevri(CESTA);
  await zadejBezUroku(page);
  await vypln(page, '#rk-mimoradna', '600 000');
  const b = (i) => text(page, `[data-tabulka-mimoradna] tr[data-radek="stredni"] td:nth-of-type(${i})`);
  assert.equal(cast(await b(1)) - cast(await b(2)), cast(await b(3)));
  await vypln(page, '#rk-mimoradna', '1 200 000');
  assert.match(await text(page, '[data-mimoradna-uvod]'), /zaplatí celý zůstatek/);
  assert.equal(await b(2), '0 Kč');
  await vypln(page, '#rk-mimoradna', '1 200 001');
  assert.ok(await skryte(page, '#vysledek'));
  assert.match(await text(page, '#rk-mimoradna-chyba'), /splatit nejde/);
  await page.close();
});

test('chybné zadání schová výsledky a po opravě se vrátí; kontrola splátky', async () => {
  const { page } = await otevri(CESTA);
  await vypln(page, '#rk-zustatek', '');
  assert.ok(await skryte(page, '#vysledek'));
  assert.match(await text(page, '[data-neplatne]'), /označená pole \(1\)/);
  assert.equal(await text(page, '[data-lista-cislo]'), '–');
  await zadejBezUroku(page);
  assert.ok(!(await skryte(page, '#vysledek')));
  await vypln(page, '#rk-splatka', '10 000');
  assert.match(await text(page, '[data-kontrola]'), /odpovídá zadání/);
  await vypln(page, '#rk-splatka', '12 000');
  assert.match(await text(page, '[data-kontrola]'), /vychází splátka 10 000 Kč/);
  await page.close();
});

test('termíny a stažení .ics: soubor odpovídá stránce', async () => {
  const { page } = await otevri(CESTA);
  await vypln(page, '#rk-konec', `${ROK}-10-15`);
  await page.evaluate(() => {
    const puvodni = URL.createObjectURL;
    URL.createObjectURL = (b) => { window.__blob = b; return puvodni.call(URL, b); };
    HTMLAnchorElement.prototype.click = function klik() { window.__soubor = this.download; };
  });
  await page.focus('[data-ics]');
  await page.keyboard.press('Enter');
  const ics = await page.evaluate(() => window.__blob.text());
  assert.equal(await page.evaluate(() => window.__soubor), 'terminy-konec-fixace.ics');
  assert.match(await page.evaluate(() => window.__blob.type), /^text\/calendar/);
  const vSouboru = [...ics.matchAll(/^DTSTART;VALUE=DATE:(\d{8})\r$/gm)].map((m) => m[1]);
  const naStrance = await page.$$eval('[data-termin] time', (t) => t.map((x) => x.dateTime.replaceAll('-', '')));
  assert.deepEqual(vSouboru, [`${ROK}0715`, `${ROK}1015`], 'termíny na stejný den jsou jedna událost');
  assert.deepEqual(naStrance, [`${ROK}0715`, `${ROK}0715`, `${ROK}1015`, `${ROK}1015`]);
  assert.match(await text(page, '[data-ics-stav]'), /je stažený/);

  await vypln(page, '#rk-sdeleno', `${ROK}-06-01`);
  assert.equal(await page.$eval('[data-termin="do"] time', (t) => t.dateTime), `${ROK}-09-01`);
  assert.match(await text(page, '[data-terminy-poznamky]'), /před koncem fixace.*znovu bez poplatku/);
  assert.equal(await page.$eval('[data-termin="konec"] time', (t) => t.dateTime), `${ROK}-10-15`);
  await vypln(page, '#rk-konec', '');
  assert.ok(await skryte(page, '[data-ics]'));
  await page.close();
});

for (const sirka of [320, 375, 768, 1440]) {
  test(`šířka ${sirka} px: nic nepřetéká, ani s chybami a velkými čísly`, async () => {
    const { page } = await otevri(CESTA, { sirka });
    const preteka = () => page.evaluate(() => {
      const w = document.documentElement.clientWidth;
      const mimo = [...document.querySelectorAll('[data-refixacni] *')].filter((el) => el.offsetParent && !el.closest('.sr-only') && el.getBoundingClientRect().right > w + 1).map((el) => el.outerHTML.slice(0, 80));
      return [document.documentElement.scrollWidth - w, mimo.length, mimo[0]];
    });
    assert.deepEqual((await preteka()).slice(0, 2), [0, 0]);
    await vypln(page, '#rk-zustatek', '99 000 000');
    await vypln(page, '#rk-sazba-vyssi', '25');
    await vypln(page, '#rk-fix-5', 'x');
    const p = await preteka();
    assert.deepEqual(p.slice(0, 2), [0, 0], p[2]);
    await page.close();
  });
}

test('klávesnice: Tab projde všechna pole a tlačítka, fokus je vidět', async () => {
  const { page } = await otevri(CESTA, { sirka: 375 });
  await vypln(page, '#rk-sazba-vyssi', '7');
  await vypln(page, '#rk-fix-1', '4');
  const cekame = await page.$$eval('[data-refixacni] input, [data-refixacni] select, [data-refixacni] button', (e) => e.filter((x) => x.offsetParent).map((x) => x.id || Object.keys(x.dataset)[0]));
  const prosle = new Set();
  let bezObrysu = null;
  await page.focus('[data-refixacni] summary');
  for (let i = 0; i < 90; i++) {
    const s = await page.evaluate(() => {
      const el = document.activeElement;
      const obrys = (x) => { const c = x && getComputedStyle(x); return c && ((c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0) || c.boxShadow !== 'none'); };
      // Zastávka na ikoně kalendáře uvnitř pole s datem: obrys kolem ikony kreslí sám prohlížeč, ze stylů se nepozná
      const ikonaKalendare = el.type === 'date' && !el.matches(':focus-visible') && el.matches(':focus-within');
      return { id: el.id || Object.keys(el.dataset)[0], uvnitr: Boolean(el.closest('[data-refixacni]')), obrys: obrys(el) || obrys(el.closest('.input')) || ikonaKalendare };
    });
    if (s.uvnitr) { prosle.add(s.id); if (!s.obrys) bezObrysu ??= s.id; }
    await page.keyboard.press('Tab');
  }
  assert.deepEqual(cekame.filter((x) => !prosle.has(x)), []);
  assert.equal(bezObrysu, null);
  await page.close();
});

test('bez JavaScriptu je vidět ukázkový výsledek a termíny', async () => {
  const { page } = await otevri(CESTA, { js: false });
  const html = await page.content();
  assert.match(await text(page, '[data-vysledek-cislo]'), /^\d{1,3}( \d{3})* Kč$/);
  assert.equal(await page.$$eval('[data-termin]', (t) => t.length), 4);
  assert.match(html, /potřebuje zapnutý JavaScript/);
  assert.match(html, /data-ics(="")? hidden/);
  await page.close();
});
