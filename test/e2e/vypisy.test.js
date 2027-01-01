// E2E: DAC8 zrcadlo a Hlídač časového testu ve skutečném prohlížeči.
// Spuštění: npx eleventy && node --test test/e2e/vypisy.test.js
// Soubory jsou vymyšlené (src/js/vypisy/vzory nebo napsané tady), žádné skutečné výpisy.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AxePuppeteer } from '@axe-core/puppeteer';
import { otevri as otevriStranku, vypln, zavri } from './pomocnik.mjs';
import { KOREN } from '../../tools/kontroly/server.mjs';

after(zavri);

// Hlídač i simulace počítají s dnešním datem, proto mají testy hodiny zastavené na 25. 12. 2026.
const DNES = '2026-12-25T12:00:00+01:00';
const otevri = (cesta, volby = {}) => otevriStranku(cesta, { cas: DNES, ...volby });

/** Viditelný text prvku (jako ho čte člověk: mezi bloky je mezera), pevné mezery → běžné. */
async function text(page, selektor) {
  const t = await page.$eval(selektor, (el) => el.innerText);
  return t.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
}

const HLIDAC = 'penize/hlidac-casoveho-testu/';
const ZRCADLO = 'penize/dac8-zrcadlo/';
const VZORY = path.join(KOREN, 'src/js/vypisy/vzory');
const vzor = (nazev) => path.join(VZORY, nazev);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vypisy-e2e-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

/** Zapíše vymyšlený soubor a vrátí cestu. */
function soubor(nazev, obsah) {
  const cesta = path.join(tmp, nazev);
  fs.writeFileSync(cesta, obsah);
  return cesta;
}

/** Nahraje soubory přes pole pro výběr a počká na přepočet. */
async function nahraj(page, ...cesty) {
  // Hláška z předchozího nahrání by čekání ukončila dřív, než se nový soubor zpracuje.
  await page.$eval('[data-vy-oznameni]', (e) => { e.textContent = ''; });
  const vstup = await page.$('#vy-soubor');
  await vstup.uploadFile(...cesty);
  await page.waitForFunction(() => /Načteno|na určení sloupců|neumí načíst|sešit Excelu|prázdný|nepodařilo/.test(document.querySelector('[data-vy-oznameni]').textContent), { timeout: 10000 });
}

const pretek = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const H = 'datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;poplatek;mena_poplatku;hodnota;mena_hodnoty;platforma;poznamka\n';

/* ---------- Načtení a ukázka ---------- */

test('hlídač: po načtení ukáže ukázku z vymyšlených dat a řekne to', async () => {
  const { page, chyby } = await otevri(HLIDAC);
  assert.match(await text(page, '#vysledek-nadpis'), /Po časovém testu jsou 2 z 7 držených nákupů/);
  assert.match(await text(page, '[data-vy-soubory]'), /vymyšlená ukázková data/);
  assert.match(await text(page, '.vy-soukromi'), /nikam se neposílají a neukládají se/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('bez JavaScriptu obě stránky ukážou spočítanou ukázku', async () => {
  for (const cesta of [HLIDAC, ZRCADLO]) {
    const { page } = await otevri(cesta, { js: false });
    assert.ok(await page.$('#vysledek[data-ukazka]'), `${cesta}: ukázkový výsledek`);
    assert.notEqual(await text(page, '[data-vysledek-cislo]'), '');
    await page.close();
  }
  const { page } = await otevri(ZRCADLO, { js: false });
  assert.match(await text(page, '[data-dz-a]'), /Burza B/);
  assert.match(await text(page, '[data-dz-b]'), /Vejdeš se do ročního limitu 100 000 Kč/);
  await page.close();
});

test('zrcadlo: nahoře je pruh se stavem zákona a datem ověření', async () => {
  const { page, chyby } = await otevri(ZRCADLO);
  const pruh = await text(page, '#stav-zakona-pruh');
  assert.match(pruh, /zatím neplatí/);
  assert.match(pruh, /ověřeno k 25\. 12\. 2026/);
  assert.match(pruh, /Senát/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('vnitřní odkazy na obou stránkách vedou na existující stránky (i když web běží v podadresáři)', async () => {
  for (const cesta of [HLIDAC, ZRCADLO]) {
    const { page, url } = await otevri(cesta);
    for (const d of await page.$$('details')) await d.evaluate((e) => { e.open = true; });
    const puvod = new URL(url).origin;
    const odkazy = await page.$$eval('main a[href]', (a) => [...new Set(a.map((x) => x.href.split('#')[0]))]);
    const vnitrni = odkazy.filter((o) => o.startsWith(puvod));
    assert.ok(vnitrni.some((o) => o.endsWith('/penize/zdanim-to/')), `${cesta}: odkaz do Zdaním to?`);
    for (const o of vnitrni) {
      const r = await fetch(o);
      assert.equal(r.status, 200, `${cesta}: odkaz ${o} vrací ${r.status}`);
    }
    await page.close();
  }
});

/* ---------- Nahrání souborů ---------- */

test('víc souborů najednou se spojí do jedné historie; cizí měna se přepočte přiloženým kurzem ČNB', async () => {
  const { page, chyby } = await otevri(HLIDAC);
  await nahraj(page, vzor('sablona.csv'), vzor('kraken-ledger.csv'));
  const soubory = await text(page, '[data-vy-soubory]');
  assert.match(soubory, /sablona\.csv/);
  assert.match(soubory, /kraken-ledger\.csv/);
  assert.match(soubory, /Kraken – Ledger/);
  assert.match(soubory, /Neověřeno na skutečném exportu/);
  assert.doesNotMatch(soubory, /vymyšlená ukázková data/);
  // Volba kurzu se ukáže jen s cizí měnou; kurzy jsou soubor tohoto webu
  assert.equal(await page.$eval('[data-vy-volba="zpusobKurzu"]', (e) => e.hidden), false);
  assert.match(await text(page, '[data-vy-kurzy-info]'), /Kurzy ČNB přiložené k webu sahají od 1\. 1\. 2013/);
  assert.doesNotMatch(await text(page, '[data-vy-kontrola]'), /Chybí kurz/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('nerozpoznané řádky nikdy nezmizí: počet i seznam s číslem řádku', async () => {
  const { page } = await otevri(ZRCADLO);
  await nahraj(page, soubor('s-chybou.csv', `${H}`
    + '2026-01-10;nakup;krypto;BTC;0,01;20000;CZK;;;;;Burza X;\n'
    + '2026-02-01;margin call;krypto;BTC;1;5;CZK;;;;;Burza X;\n'
    + 'tohle není datum;prodej;krypto;BTC;0,01;25000;CZK;;;;;Burza X;\n'));
  assert.match(await text(page, '[data-vy-soubory]'), /2 nerozpoznané řádky/);
  const blok = await page.$('#vy-blok-nerozpoznane');
  assert.equal(await blok.evaluate((e) => e.open), true, 'blok je rozbalený');
  assert.equal(await text(page, '#vy-blok-nerozpoznane .vy-pocet'), '2');
  const obsah = await text(page, '#vy-blok-nerozpoznane');
  assert.match(obsah, /řádek 3/);
  assert.match(obsah, /margin call/);
  assert.match(obsah, /řádek 4/);
  assert.match(obsah, /tohle není datum/);
  await page.close();
});

test('sešit Excelu se nenačte a nástroj řekne, jak ho uložit jako CSV', async () => {
  const { page } = await otevri(HLIDAC);
  await nahraj(page, soubor('vypis.xlsx', Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0])));
  assert.match(await text(page, '[data-vy-oznameni]'), /sešit Excelu\. Ulož ho jako CSV/);
  assert.match(await text(page, '[data-vy-soubory]'), /vymyšlená ukázková data/, 'ukázka zůstala');
  await page.close();
});

test('průvodce mapováním: neznámý formát se zeptá na sloupce a po potvrzení se načte', async () => {
  const { page, chyby } = await otevri(HLIDAC);
  await nahraj(page, soubor('moje-burza.csv', 'Kdy,Akce,Coin,Kolik,Zaplaceno\n'
    + '2023-01-05,BUY,BTC,0.5,200000\n'
    + '2026-03-01,SELL,BTC,0.1,90000\n'
    + '2026-03-02,XQZ,BTC,0.001,0\n'));
  assert.match(await text(page, '[data-vy-soubory]'), /Ještě není načtený/);
  const pruvodce = '[data-vy-mapovani] [data-map="0"]';
  assert.ok(await page.$(pruvodce), 'průvodce je vidět');
  // Tlačítko je zamčené, dokud chybí povinné sloupce
  assert.equal(await page.$eval(`${pruvodce} [data-akce="pouzit-mapovani"]`, (e) => e.disabled), true);
  await page.select(`${pruvodce} [data-map-sloupec="datum"]`, 'Kdy');
  await page.select(`${pruvodce} [data-map-sloupec="typ"]`, 'Akce');
  await page.select(`${pruvodce} [data-map-sloupec="aktivum"]`, 'Coin');
  await page.select(`${pruvodce} [data-map-sloupec="mnozstvi"]`, 'Kolik');
  await page.select(`${pruvodce} [data-map-sloupec="protihodnota"]`, 'Zaplaceno');
  // Měna se vybírá ze seznamu, psané „korun“ by nástroj vzal jako neznámé krypto (revize R-29)
  await page.select(`${pruvodce} [data-map-pevne="mena"]`, 'CZK');
  // BUY a SELL pozná sám, XQZ je potřeba určit
  assert.match(await text(page, `${pruvodce} .vy-map-chyby`), /XQZ/);
  await page.select(`${pruvodce} [data-map-typ="XQZ"]`, 'odmena');
  // Druh v souboru není a nic se nepředvoluje, tlačítko čeká na volbu (revize R-04)
  assert.match(await text(page, `${pruvodce} .vy-map-chyby`), /kryptoaktiva, nebo cenné papíry/);
  assert.equal(await page.$eval(`${pruvodce} [data-akce="pouzit-mapovani"]`, (e) => e.disabled), true);
  await page.select(`${pruvodce} [data-map-pevne="druh"]`, 'kryptoaktivum');
  assert.equal(await page.$eval(`${pruvodce} [data-akce="pouzit-mapovani"]`, (e) => e.disabled), false);
  await page.click(`${pruvodce} [data-akce="pouzit-mapovani"]`);
  await page.waitForFunction(() => /Vlastní mapování sloupců/.test(document.querySelector('[data-vy-soubory]').textContent));
  assert.match(await text(page, '[data-vy-soubory]'), /3 řádky: 3 transakce/);
  // 0,5 − 0,1 = 0,4 BTC z nákupu 5. 1. 2023 (po časovém testu od 6. 1. 2026) + odměna 0,001
  assert.match(await text(page, '[data-hc-detail]'), /6\. 1\. 2026/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('číslo „45,000“ jde číst dvěma způsoby: průvodce neodhaduje a chce desetinnou značku', async () => {
  const { page } = await otevri(ZRCADLO);
  await nahraj(page, soubor('tisice.csv', `${H}`
    + '2025-01-10;nakup;krypto;BTC;1;100.000;CZK;;;;;Burza X;\n'
    + '2026-02-01;prodej;krypto;BTC;1;150.000;CZK;;;;;Burza X;\n'));
  const pruvodce = '[data-vy-mapovani] [data-map="0"]';
  assert.match(await text(page, pruvodce), /Šablonu jsme poznali, ale některá čísla nebo data jdou přečíst dvěma způsoby/);
  assert.match(await text(page, `${pruvodce} .vy-map-chyby`), /„100\.000“, „150\.000“ jdou přečíst dvěma způsoby/);
  assert.equal(await page.$eval(`${pruvodce} [data-akce="pouzit-mapovani"]`, (e) => e.disabled), true);
  // Dokud to uživatel neurčí, soubor se do výsledků nepočítá
  assert.equal(await text(page, '[data-vysledek-cislo]'), '–');
  await page.select(`${pruvodce} [data-map-volba="desetinna"]`, ',');
  await page.click(`${pruvodce} [data-akce="pouzit-mapovani"]`);
  await page.waitForFunction(() => document.querySelector('[data-vysledek-cislo]').textContent.replace(/\s/g, ' ') === '150 000 Kč');
  await page.close();
});

test('tentýž soubor podruhé se nenačte; stejné transakce ve dvou různých souborech nástroj ohlásí', async () => {
  const { page } = await otevri(HLIDAC);
  const radky = '2025-01-10 10:00;nakup;krypto;BTC;1;100000;CZK;;;;;Burza X;\n2026-02-01 10:00;prodej;krypto;BTC;0,5;90000;CZK;;;;;Burza X;\n';
  const a = soubor('rok.csv', `${H}${radky}`);
  await nahraj(page, a);
  await nahraj(page, a);
  assert.match(await text(page, '[data-vy-oznameni]'), /tenhle soubor už je nahraný jako rok\.csv, podruhé jsme ho nenačetli/);
  assert.equal((await page.$$('[data-vy-soubory] [data-akce="odebrat-soubor"]')).length, 1);
  // Překrývající se výpis (jiný soubor se stejnými řádky a jedním navíc)
  await nahraj(page, soubor('rok-a-neco.csv', `${H}${radky}2026-03-01 10:00;nakup;krypto;ETH;1;50000;CZK;;;;;Burza X;\n`));
  assert.equal(await text(page, '#vy-blok-duplicity .vy-pocet'), '2');
  assert.match(await text(page, '#vy-blok-duplicity'), /Počítáme je tolikrát, kolikrát jsou nahrané/);
  await page.close();
});

/* ---------- Doplnění ---------- */

test('prodej bez nákupu: „chybí nákup“, daň se neurčí; ruční nákup to opraví', async () => {
  const { page } = await otevri(ZRCADLO);
  await nahraj(page, soubor('jen-prodej.csv', `${H}2026-04-01;prodej;krypto;BTC;0,1;250000;CZK;;;;;Burza X;\n`));
  assert.match(await text(page, '#vy-blok-nakup'), /nepočítáme jako osvobozené ani s nulovou cenou/);
  const b1 = await text(page, '[data-dz-b]');
  assert.match(b1, /Výsledek není úplný/);
  assert.match(b1, /u prodejů za 250 000 Kč chybí nákup/);
  assert.match(b1, /orientační daň zatím 0 Kč/);
  assert.match(b1, /Může vyjít víc i míň/);
  // Ručně doplněný nákup: 0,1 BTC 1. 2. 2025 za 150 000 Kč → zisk 100 000 Kč, daň 15 000 Kč
  await page.$eval('[data-vy-rucni]', (d) => { d.open = true; });
  await vypln(page, '#vy-rucni-aktivum', 'btc');
  await vypln(page, '#vy-rucni-datum', '2025-02-01');
  await vypln(page, '#vy-rucni-mnozstvi', '0,1');
  await vypln(page, '#vy-rucni-cena', '150 000');
  await page.click('[data-vy-rucni-form] button[type="submit"]');
  await page.waitForFunction(() => !document.querySelector('#vy-blok-nakup'));
  const b2 = await text(page, '[data-dz-b]');
  assert.doesNotMatch(b2, /Výsledek není úplný/);
  assert.match(b2, /zisk z nich 100 000 Kč a orientační daň 15 000 Kč/);
  assert.match(await text(page, '#vy-blok-rucni'), /nákup 0,1 BTC za 150 000 Kč/);
  await page.close();
});

test('ruční nákup bez údajů se nepřidá a řekne proč', async () => {
  const { page } = await otevri(HLIDAC);
  await page.$eval('[data-vy-rucni]', (d) => { d.open = true; });
  await page.click('[data-vy-rucni-form] button[type="submit"]');
  const chyby = await text(page, '[data-vy-rucni-chyby]');
  assert.match(chyby, /Doplň datum nákupu/);
  assert.match(chyby, /Množství musí být kladné číslo/);
  assert.equal(await page.$('#vy-blok-rucni'), null);
  await page.close();
});

test('převod mezi vlastními účty není prodej; po zrušení dvojice se z vkladu stane „nevíme odkud“', async () => {
  const { page } = await otevri(HLIDAC);
  // Ukázka: výběr 0,0302 BTC z Burzy A a vklad 0,03 BTC na Burzu B o 40 minut později
  assert.match(await text(page, '#vy-blok-prevody'), /Čeká na tvoje potvrzení\. Zatím počítáme jako převod\./);
  assert.match(await text(page, '[data-hc-detail]'), /10\. 3\. 2023/);
  await page.click('#vy-blok-prevody [data-hodnota="potvrzeno"]');
  assert.match(await text(page, '#vy-blok-prevody'), /Potvrzeno: převod mezi tvými účty/);
  await page.click('#vy-blok-prevody [data-hodnota="zruseno"]');
  assert.match(await text(page, '#vy-blok-prevody'), /Zrušeno/);
  assert.ok(await page.$('#vy-blok-vybery'), 'výběr čeká na určení povahy');
  assert.ok(await page.$('#vy-blok-vklady'), 'vklad bez původu');
  await page.close();
});

test('směna bez hodnoty je „chybí ocenění“ mimo součty, dokud ji uživatel nedoplní', async () => {
  const { page } = await otevri(ZRCADLO);
  await nahraj(page, soubor('smena.csv', `${H}`
    + '2025-03-01;nakup;krypto;ETH;2;100000;CZK;;;;;Burza X;\n'
    + '2026-05-01;smena;krypto;ETH;1;0,03;BTC;;;;;Burza X;\n'));
  assert.equal(await text(page, '#vy-blok-oceneni .vy-pocet'), '1');
  // hodnotu neznáme, takže hlavní číslo není „0 Kč“ (revize R-05)
  assert.equal(await text(page, '[data-vysledek-cislo]'), '–');
  assert.match(await text(page, '[data-vysledek-popis]'), /hodnotu neznáme/);
  assert.match(await text(page, '[data-dz-a]'), /1 transakce bez hodnoty v korunách, v součtu není/);
  assert.match(await text(page, '[data-dz-b]'), /Zatím nejde určit, jestli se vejdeš do ročního limitu/);
  assert.equal(await page.$('.dz-zaver-ok h3') && /Vejdeš se/.test(await text(page, '.dz-zaver-ok h3')), false);
  await vypln(page, '#vy-oceneni-0', '80 000');
  await page.waitForFunction(() => document.querySelector('[data-vysledek-cislo]').textContent.replace(/\s/g, ' ') === '80 000 Kč');
  assert.equal(await text(page, '#vy-blok-oceneni .vy-pocet'), '0');
  await page.close();
});

/* ---------- Výsledky ---------- */

test('zrcadlo: součty za rok se rovnají součtu nahraných transakcí', async () => {
  const { page } = await otevri(ZRCADLO);
  await nahraj(page, soubor('soucty.csv', `${H}`
    + '2025-01-10;nakup;krypto;BTC;0,5;500000;CZK;;;;;Burza X;\n'
    + '2026-02-01;prodej;krypto;BTC;0,1;120000;CZK;;;;;Burza X;\n'
    + '2026-03-01;prodej;krypto;BTC;0,05;70000;CZK;;;;;Burza X;\n'
    + '2026-04-01;nakup;krypto;BTC;0,02;30000;CZK;;;;;Burza X;\n'
    + '2026-05-01;vyber;krypto;BTC;0,1;;;;;;;Burza X;\n'));
  // prodeje 120 000 + 70 000 = 190 000 Kč, 0,15 BTC, 2 transakce; nákup 30 000 Kč; 1 převod ven 0,1 BTC
  assert.equal(await text(page, '[data-vysledek-cislo]'), '190 000 Kč');
  const a = await text(page, '[data-dz-a]');
  assert.match(a, /190 000 Kč prodeje za běžnou měnu \(2 prodeje\)/);
  assert.match(a, /30 000 Kč nákupy za běžnou měnu \(1 nákup\)/);
  assert.match(a, /1 převod z burzy ven/);
  assert.match(a, /Prodeje za běžnou měnu bod 3 190 000 Kč 0,15 BTC 2/);
  assert.match(a, /Převody z účtu bod 8 tržní hodnotu určí burza 0,1 BTC 1/);
  assert.match(a, /roky 2025\. Za ně se podle návrhu nehlásí/);
  // nad limitem 100 000 Kč, držba pod 3 roky: zisk 190 000 − 150 000 = 40 000 Kč, daň 6 000 Kč
  assert.match(await text(page, '[data-dz-b]'), /Jsi nad ročním limitem 100 000 Kč/);
  assert.match(await text(page, '[data-dz-b]'), /zisk z nich 40 000 Kč a orientační daň 6 000 Kč/);
  await page.close();
});

test('hlídač: simulace prodeje reaguje na zadání a ukáže úsporu počkáním i větu o vyšší sazbě', async () => {
  const { page } = await otevri(HLIDAC);
  await nahraj(page, soubor('sim.csv', `${H}`
    + '2022-01-10;nakup;cenný papír;VWCE;10;20000;CZK;;;;;Broker;\n'
    + '2026-06-01;nakup;cenný papír;VWCE;10;30000;CZK;;;;;Broker;\n'));
  await page.select('#hc-sim-aktivum', 'VWCE');
  await vypln(page, '#hc-sim-mnozstvi', '20');
  await vypln(page, '#hc-sim-cena', '10 000');
  // příjem 200 000 Kč nad limitem; první nákup je po časovém testu, druhý ne: zisk 100 000 − 30 000 = 70 000 Kč, daň 10 500 Kč
  const s = await text(page, '[data-hc-sim]');
  assert.match(s, /10 500 Kč orientační daň z tohoto prodeje/);
  assert.match(s, /Osvobozeno časovým testem/);
  assert.match(s, /osvobozeno až od 2\. 6\. 2029/);
  assert.match(s, /Kolik ušetříš, když počkáš/);
  assert.match(s, /Vyšší sazba 23 % platí pro část ročního základu daně nad 1 762 812 Kč/);
  // jen 10 kusů: použije se nejstarší nákup, vše osvobozeno
  await vypln(page, '#hc-sim-mnozstvi', '10');
  assert.match(await text(page, '[data-hc-sim]'), /^0 Kč orientační daň z tohoto prodeje/);
  await page.close();
});

test('volba způsobu přiřazení nákupů ukáže, jak se výsledek liší', async () => {
  const { page } = await otevri(ZRCADLO);
  await nahraj(page, soubor('metoda.csv', `${H}`
    + '2025-01-10;nakup;krypto;BTC;1;1000000;CZK;;;;;Burza X;\n'
    + '2025-06-10;nakup;krypto;BTC;1;2000000;CZK;;;;;Burza X;\n'
    + '2026-02-01;prodej;krypto;BTC;1;2200000;CZK;;;;;Burza X;\n'));
  // od nejstaršího: zisk 1 200 000 → daň 180 000; průměr 1 500 000: zisk 700 000 → daň 105 000
  assert.match(await text(page, '[data-vy-rozdil="metoda"]'), /Průměrná cena\) by orientační daň z prodejů za rok 2026 vyšla 105 000 Kč místo 180 000 Kč/);
  await page.click('label[for="vy-metoda-prumer"]');
  assert.match(await text(page, '[data-dz-b]'), /orientační daň 105 000 Kč/);
  assert.match(await text(page, '[data-vy-rozdil="metoda"]'), /vyšla 180 000 Kč místo 105 000 Kč/);
  await page.close();
});

/* ---------- Soukromí ---------- */

test('soukromí: po nahrání souboru neodejde žádný požadavek s daty a nic se neuloží bez kliknutí', async () => {
  for (const cesta of [HLIDAC, ZRCADLO]) {
    const { page, url } = await otevri(cesta);
    const puvod = new URL(url).origin;
    const pozadavky = [];
    page.on('request', (r) => pozadavky.push({ url: r.url(), metoda: r.method(), telo: r.postData() ?? null }));
    const tajne = 'TAJNYCOIN';
    await nahraj(page, soubor(`soukrome-${cesta.split('/')[1]}.csv`, `${H}`
      + `2025-01-10;nakup;krypto;${tajne};3;123457;EUR;;;;;Moje Tajna Burza;\n`
      + `2026-02-01;prodej;krypto;${tajne};1;98765;EUR;;;;;Moje Tajna Burza;\n`), vzor('ibkr-activity.csv'));
    await page.$eval('[data-vy-rucni]', (d) => { d.open = true; });
    await vypln(page, '#vy-rucni-aktivum', tajne);
    await vypln(page, '#vy-rucni-datum', '2024-05-05');
    await vypln(page, '#vy-rucni-mnozstvi', '2');
    await vypln(page, '#vy-rucni-cena', '54321');
    await page.click('[data-vy-rucni-form] button[type="submit"]');
    await new Promise((r) => setTimeout(r, 500));
    for (const p of pozadavky) {
      assert.equal(new URL(p.url).origin, puvod, `cizí adresa: ${p.url}`);
      assert.equal(p.metoda, 'GET', `jiná metoda než GET: ${p.metoda} ${p.url}`);
      assert.equal(p.telo, null, `požadavek s tělem: ${p.url}`);
      for (const kousek of [tajne, 'Tajna', '123457', '98765', '54321', 'soukrome']) {
        assert.ok(!decodeURIComponent(p.url).includes(kousek), `data v adrese: ${p.url}`);
      }
    }
    // Jediné, co se po nahrání smí stáhnout, jsou soubory tohoto webu (kurzy ČNB)
    assert.deepEqual(pozadavky.map((p) => new URL(p.url).pathname).filter((x) => !x.endsWith('/js/vypisy/kurzy-data.js')), []);
    const uloziste = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage }, cookie: document.cookie }));
    assert.deepEqual(uloziste, { local: {}, session: {}, cookie: '' }, 'nic se neuložilo samo');
    await page.close();
  }
});

test('uložení jen na kliknutí: uloží se v prohlížeči, druhý nástroj si data načte, smazání je smaže', async () => {
  const { page } = await otevri(HLIDAC);
  await nahraj(page, soubor('ulozit.csv', `${H}2024-01-10;nakup;krypto;SOL;7;14000;CZK;;;;;Burza X;\n`));
  await page.click('[data-ulozeni="vypisy"] [data-ulozeni-ulozit]');
  const klice = await page.evaluate(() => Object.keys(localStorage));
  assert.deepEqual(klice, ['spocitano-vypisy']);
  // DAC8 zrcadlo ve stejném prohlížeči: nenačte nic samo, až po kliknutí
  await page.goto(page.url().replace(HLIDAC, ZRCADLO), { waitUntil: 'networkidle0' });
  assert.match(await text(page, '[data-vy-soubory]'), /vymyšlená ukázková data/);
  await page.click('[data-ulozeni="vypisy"] [data-ulozeni-nacist]');
  await page.waitForFunction(() => /ulozit\.csv/.test(document.querySelector('[data-vy-soubory]').textContent));
  await page.click('[data-ulozeni="vypisy"] [data-ulozeni-smazat]');
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), []);
  await page.close();
});

/* ---------- Revize kroku 02 (docs/revize/02-revize.md) ---------- */

test('R-01: Kraken uložený z českého Excelu: množství i částky sedí a daň je 0 Kč', async () => {
  const { page, chyby } = await otevri(ZRCADLO);
  await nahraj(page, soubor('ledgers-excel.csv', 'txid;refid;time;type;subtype;aclass;asset;wallet;amount;fee;balance\n'
    + 'L2;R2;10.01.2024 9:15;spend;;currency;EUR;spot / main;-500;7,5;492,5\n'
    + 'L3;R2;10.01.2024 9:15;receive;;currency;BTC;spot / main;0,0125;0;0,0125\n'
    + 'L4;R3;02.03.2026 17:40;trade;tradespot;currency;BTC;spot / main;-0,005;0;0,0075\n'
    + 'L5;R3;02.03.2026 17:40;trade;tradespot;currency;EUR;spot / main;400,25;1,04;891,46\n'));
  assert.equal(await text(page, '[data-vysledek-cislo]'), '9 716 Kč');
  assert.match(await text(page, '[data-dz-a]'), /400,25 EUR/);
  assert.match(await text(page, '[data-dz-a]'), /0,005 BTC/);
  assert.match(await text(page, '[data-dz-b]'), /Vejdeš se do ročního limitu/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-02 a R-08: výpis s úvodními řádky a prodejem jen se znaménkem minus projde průvodcem', async () => {
  const { page, chyby } = await otevri(ZRCADLO);
  await nahraj(page, soubor('trade.csv', 'Account statement,,,,,\nPeriod: 2025-2026,,,,,\n'
    + 'date,type,asset,quantity,total,currency\n2025-02-01,Trade,BTC,1,1000000,CZK\n2026-02-01,Trade,BTC,-1,2000000,CZK\n'));
  const pruvodce = '[data-vy-mapovani] [data-map="0"]';
  // Řádek s názvy sloupců se našel sám a jde změnit tam i zpátky
  assert.equal(await page.$eval(`${pruvodce} [data-map-hlavicka]`, (e) => e.value), '2');
  await page.select(`${pruvodce} [data-map-hlavicka]`, '0');
  assert.match(await text(page, `${pruvodce} table`), /Account statement/);
  assert.equal(await page.$eval(`${pruvodce} [data-akce="pouzit-mapovani"]`, (e) => e.disabled), true);
  await page.select(`${pruvodce} [data-map-hlavicka]`, '2');
  await page.select(`${pruvodce} [data-map-pevne="druh"]`, 'kryptoaktivum');
  await page.select(`${pruvodce} [data-map-typ="Trade"]`, 'nakup');
  assert.match(await text(page, `${pruvodce} .vy-map-chyby`), /mají plus i minus\. Vyber, co znamená minus/);
  assert.equal(await page.$eval(`${pruvodce} [data-akce="pouzit-mapovani"]`, (e) => e.disabled), true);
  await page.select(`${pruvodce} [data-map-znamenko="Trade"]`, 'smer');
  await page.click(`${pruvodce} [data-akce="pouzit-mapovani"]`);
  await page.waitForFunction(() => /Vlastní mapování sloupců/.test(document.querySelector('[data-vy-soubory]').textContent));
  assert.match(await text(page, '[data-dz-b]'), /zisk z nich 1 000 000 Kč a orientační daň 150 000 Kč/);
  assert.match(await text(page, '[data-vy-soubory]'), /4 řádky: 2 transakce, 2 vynechané řádky/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-03: akcie a krypto DASH jdou v simulaci vybrat zvlášť', async () => {
  const { page } = await otevri(HLIDAC);
  await nahraj(page, soubor('dash.csv', `${H}`
    + '2020-01-10;nakup;krypto;DASH;10;12000;CZK;;;;;Burza X;\n2026-01-15;nakup;akcie;DASH;10;20000;CZK;;;;;Broker;\n'));
  assert.deepEqual(await page.$$eval('#hc-sim-aktivum option', (o) => o.map((x) => x.textContent)), ['DASH (cenný papír)', 'DASH (krypto)']);
  await vypln(page, '#hc-sim-cena', '20 000');
  // akcie: zisk 200 000 − 20 000 = 180 000 Kč, daň 27 000 Kč
  assert.match(await text(page, '[data-hc-sim]'), /27 000 Kč orientační daň/);
  await page.select('#hc-sim-aktivum', await page.$eval('#hc-sim-aktivum option:nth-child(2)', (o) => o.value));
  await vypln(page, '#hc-sim-cena', '20 000');
  assert.match(await text(page, '[data-hc-sim]'), /^0 Kč orientační daň/);
  await page.close();
});

test('R-15: spodní lišta říká „ukázka“, dokud není nahraný vlastní soubor, a na mobilu se neuřízne', async () => {
  for (const cesta of [HLIDAC, ZRCADLO]) {
    const { page } = await otevri(cesta, { sirka: 375, vyska: 800 });
    assert.match(await text(page, '[data-lista-popis]'), /^Ukázka: /);
    for (const width of [360, 375]) {
      await page.setViewport({ width, height: 800 });
      assert.ok(await page.$eval('[data-lista-popis]', (e) => e.scrollWidth <= e.clientWidth), `${cesta} ${width} px: popisek se vejde celý`);
    }
    await nahraj(page, soubor(`lista-${cesta.split('/')[1]}.csv`, `${H}2026-01-10;nakup;krypto;BTC;0,01;20000;CZK;;;;;Burza X;\n`));
    assert.doesNotMatch(await text(page, '[data-lista-popis]'), /ukázka/);
    await page.close();
  }
});

/** Je tlačítko průvodce zamčené? */
const zamcene = (page) => page.$eval('[data-akce="pouzit-mapovani"]', (e) => e.disabled);
/** Odpoví „Ano, je“ na otázku, jestli je částka opravdu ve zvolené měně. */
const potvrdMenu = (page) => page.$eval('[data-map-volba="menaPotvrzena"]', (e) => { e.value = e.options[1].value; e.dispatchEvent(new Event('change', { bubbles: true })); });
async function pouzijMapovani(page) {
  await page.click('[data-akce="pouzit-mapovani"]');
  await page.waitForFunction(() => /Vlastní mapování sloupců/.test(document.querySelector('[data-vy-soubory]').textContent));
}

test('R-25: směr obchodu ve sloupci „Side“: průvodce ho navrhne a špatný sloupec nepustí bez volby', async () => {
  const { page, chyby } = await otevri(ZRCADLO, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('side.csv', 'Date,Pair,Asset,Type,Side,Quantity,Total,Currency,Status\n'
    + '2025-02-01 10:00:00,BTC/CZK,BTC,MARKET,BUY,1,1000000,CZK,FILLED\n2026-02-01 10:00:00,BTC/CZK,BTC,MARKET,SELL,1,2000000,CZK,FILLED\n'));
  await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
  assert.equal(await page.$eval('[data-map-sloupec="typ"]', (e) => e.value), 'Side');
  assert.equal(await zamcene(page), false);
  // Kdo přepne na „Type“ a řekne, že MARKET je nákup, musí nejdřív rozhodnout, který sloupec platí
  await page.select('[data-map-sloupec="typ"]', 'Type');
  await page.select('[data-map-typ="MARKET"]', 'nakup');
  assert.match(await text(page, '.vy-map-chyby'), /Ve sloupci „Side“ je u 1 řádku jiný směr obchodu .* než podle sloupce „Type“/);
  assert.equal(await zamcene(page), true);
  await page.select('[data-map-smer]', 'Type');
  assert.equal(await zamcene(page), false);
  await page.select('[data-map-smer]', 'Side');
  assert.equal(await page.$eval('[data-map-sloupec="typ"]', (e) => e.value), 'Side');
  assert.equal(await page.$('[data-map-smer]'), null);
  assert.equal(await pretek(page), 0);
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-dz-b]'), /zisk z nich 1 000 000 Kč a orientační daň 150 000 Kč/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-26: výpis bez sloupce s typem se načte podle znaménka', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('bez-typu.csv', 'Datum,Produkt,ISIN,Počet,Cena,,Poplatky,,Celkem,\n'
    + '15-01-2025,ETF SVET,IE00BK5BQT80,10,100.00,EUR,-50.00,CZK,-25050.00,CZK\n10-06-2026,ETF SVET,IE00BK5BQT80,-10,600.00,EUR,-50.00,CZK,149950.00,CZK\n'));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  await page.select('[data-map-pevne="mena"]', 'CZK');
  assert.match(await text(page, '.vy-map-chyby'), /Typ transakce\. Když ve výpisu není, zvol tam, že se nákup a prodej pozná podle znaménka/);
  await page.select('[data-map-sloupec="typ"]', ' znamenko-mnozstvi');
  assert.match(await text(page, '[data-map="0"]'), /Řádek se záporným množstvím je prodej, s kladným nákup/);
  assert.equal(await zamcene(page), true, 'zbývá otázka na poplatek');
  await page.select('[data-map-volba="poplatekVCastce"]', 'ano');
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-vy-soubory]'), /2 řádky: 2 transakce/);
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 150 000 Kč/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-26: celý vstup G: prodej se spáruje s nákupem; samé plus chce potvrzení', async () => {
  const { page, chyby } = await otevri(HLIDAC);
  const g = 'Datum,Čas,Produkt,ISIN,Reference,Venue,Počet,Cena,,Hodnota v domácí měně,,Hodnota,,Směnný kurz,Transakční a/nebo poplatky třetích stran,,Celkem,,ID objednávky\n'
    + '15-01-2025,10:30,VANGUARD FTSE ALL-WORLD UCITS ETF,IE00BK5BQT80,XET,XETA,10,100.00,EUR,-25000.00,CZK,-1000.00,EUR,25.0,-50.00,CZK,-25050.00,CZK,abc\n'
    + '10-06-2026,15:45,VANGUARD FTSE ALL-WORLD UCITS ETF,IE00BK5BQT80,XET,XETA,-10,600.00,EUR,150000.00,CZK,6000.00,EUR,25.0,-50.00,CZK,149950.00,CZK,def\n';
  await nahraj(page, soubor('znamenko.csv', g));
  // Volba „není“ se nepředvybírá, sloupec s typem se může jen jmenovat nezvykle
  assert.equal(await page.$eval('[data-map-sloupec="typ"]', (e) => e.value), '');
  await page.select('[data-map-sloupec="typ"]', ' znamenko-mnozstvi');
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  await page.select('[data-map-pevne="mena"]', 'CZK');
  await page.select('[data-map-sloupec="protihodnota"]', 'Hodnota v domácí měně');
  await page.select('[data-map-volba="poplatekVCastce"]', 'ne');
  // Sloupec bez jediného minus: potvrzení je výslovná volba a po změně sloupce přestane platit
  await page.select('[data-map-sloupec="mnozstvi"]', 'Cena');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '.vy-map-smer'), /Jsou v souboru opravdu jen nákupy\?/);
  await page.select('[data-map-smer]', 'Cena');
  assert.equal(await zamcene(page), false);
  await page.select('[data-map-sloupec="mnozstvi"]', 'Počet');
  assert.equal(await page.$('[data-map-smer]'), null);
  assert.equal(await zamcene(page), false);
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-vy-soubory]'), /2 řádky: 2 transakce/);
  assert.doesNotMatch(await text(page, '[data-vy-kontrola]'), /chybí nákup/i);
  assert.equal(await text(page, '#vysledek-nadpis'), 'Žádné držené nákupy');
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-29: krypto jako měnu celého souboru průvodce ohlásí', async () => {
  const { page } = await otevri(ZRCADLO, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('mena.csv', 'Datum;Typ;Aktivum;Mnozstvi;Celkem\n2025-01-10;BUY;SOL;1;50000\n'));
  await page.select('[data-map-pevne="mena"]', 'USDT');
  assert.match(await text(page, '.vy-map-poznamky'), /„USDT“ bereme jako kryptoaktivum, ne jako běžnou měnu/);
  await page.select('[data-map-pevne="mena"]', 'CZK');
  assert.equal(await page.$('.vy-map-poznamky'), null);
  assert.equal(await pretek(page), 0);
  await page.close();
});

test('R-27: „Celkem“ po odečtení poplatku: průvodce se zeptá a příjem počítá před poplatkem', async () => {
  const { page, chyby } = await otevri(ZRCADLO, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('celkem.csv', 'Datum;Typ;Aktivum;Mnozstvi;Celkem;Mena;Poplatek\n2025-01-10;BUY;ETH;1;50000;CZK;0\n2026-03-10;SELL;ETH;1;99900;CZK;500\n'));
  await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
  assert.match(await text(page, '[data-map="0"]'), /Když ti přišlo 99 900, zvol Ano\. Když ti přišlo 99 400, zvol Ne\./);
  assert.equal(await zamcene(page), true);
  await page.select('[data-map-volba="poplatekVCastce"]', 'ano');
  assert.equal(await zamcene(page), false);
  // jiný sloupec s částkou = odpověď už neplatí
  await page.select('[data-map-sloupec="protihodnota"]', 'Mnozstvi');
  await page.select('[data-map-sloupec="protihodnota"]', 'Celkem');
  assert.equal(await zamcene(page), true);
  await page.select('[data-map-volba="poplatekVCastce"]', 'ano');
  await pouzijMapovani(page);
  assert.equal(await text(page, '[data-vysledek-cislo]'), '100 400 Kč');
  assert.match(await text(page, '[data-dz-b]'), /zisk z nich 49 900 Kč a orientační daň 7 485 Kč/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-28: Crypto ETP má vlastní limit a do DAC8 zrcadla nepatří', async () => {
  const { page } = await otevri(ZRCADLO);
  await nahraj(page, soubor('etp.csv', `${H}`
    + '2025-01-01;nakup;Crypto ETP;BTCE;10;70000;CZK;;;;;XTB;\n2026-02-01;prodej;Crypto ETP;BTCE;10;90000;CZK;;;;;XTB;\n'
    + '2025-01-01;nakup;krypto;ETH;1;50000;CZK;;;;;A;\n2026-02-01;prodej;krypto;ETH;1;80000;CZK;;;;;A;\n'));
  assert.equal(await text(page, '[data-vysledek-cislo]'), '80 000 Kč');
  assert.match(await text(page, '[data-dz-b]'), /Vejdeš se do ročního limitu/);
  assert.doesNotMatch(await text(page, '[data-dz-a]'), /BTCE/);
  await page.close();
});

test('R-22: ručně psaná cena „150.000“ je 150 tisíc a dvojznačné množství „1.250“ se nehádá', async () => {
  const { page } = await otevri(HLIDAC);
  await page.$eval('[data-vy-rucni]', (d) => { d.open = true; });
  await vypln(page, '#vy-rucni-aktivum', 'btc');
  await vypln(page, '#vy-rucni-datum', '2025-02-01');
  await vypln(page, '#vy-rucni-mnozstvi', '1.250');
  await vypln(page, '#vy-rucni-cena', '150.000');
  await page.click('[data-vy-rucni-form] button[type="submit"]');
  assert.match(await text(page, '[data-vy-rucni-chyby]'), /Množství jde přečíst víc způsoby/);
  await vypln(page, '#vy-rucni-mnozstvi', '1,25');
  await page.click('[data-vy-rucni-form] button[type="submit"]');
  await page.waitForSelector('#vy-blok-rucni');
  assert.match(await text(page, '#vy-blok-rucni'), /nákup 1,25 BTC za 150 000 Kč/);
  await page.close();
});

/* ---------- Kolo 3 revize ---------- */

test('R-33: zrušený prodej se nezapočítá, nejasný stav drží průvodce zamčený (vstup J)', async () => {
  const { page, chyby } = await otevri(ZRCADLO, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('pokyny.csv', 'Date,Asset,Type,Quantity,Total,Currency,Status\n2025-02-01,BTC,BUY,1,1000000,CZK,FILLED\n2026-02-01,BTC,SELL,1,2000000,CZK,CANCELED\n2026-02-02,BTC,SELL,1,2000000,CZK,Pending\n'));
  await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
  assert.equal(await page.$eval('[data-map-stav="CANCELED"]', (e) => e.value), 'nepocitat');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '.vy-map-chyby'), /Urči, jestli se obchod provedl, když je ve sloupci „Status“: „Pending“/);
  await page.select('[data-map-stav="Pending"]', 'nepocitat');
  assert.equal(await zamcene(page), false);
  // jiný sloupec se stavem a zpátky: hodnoty se navrhnou znovu
  await page.select('[data-map-sloupec="stav"]', '');
  assert.equal(await page.$('[data-map-stav="CANCELED"]'), null);
  await page.select('[data-map-sloupec="stav"]', 'Status');
  await page.select('[data-map-stav="Pending"]', 'nepocitat');
  assert.equal(await pretek(page), 0);
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-vy-soubory]'), /3 řádky: 1 transakce, 2 vynechané řádky/);
  assert.match(await text(page, '#vysledek-nadpis'), /nic k hlášení není/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-34: odkoupení se počítá jako prodej (vstup K)', async () => {
  const { page } = await otevri(HLIDAC);
  await nahraj(page, soubor('fond.csv', 'Datum;Typ;Aktivum;Množství;Celkem;Měna\n10.01.2025;Nákup;FOND1;1000;1000000;CZK\n10.06.2026;Odkoupení;FOND1;1000;2000000;CZK\n'));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  assert.equal(await page.$eval('[data-map-typ="Odkoupení"]', (e) => e.value), 'prodej');
  await pouzijMapovani(page);
  assert.equal(await text(page, '#vysledek-nadpis'), 'Žádné držené nákupy');
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 2 000 000 Kč/);
  await page.close();
});

test('R-35: soubor, který čeká v průvodci, je vidět v kontrole, výsledku i spodní liště (vstup L)', async () => {
  for (const cesta of [ZRCADLO, HLIDAC]) {
    const { page, chyby } = await otevri(cesta, { sirka: 375, vyska: 800 });
    const prodeje = soubor('prodeje-ceka.csv', 'Kdy;Co;Mince;Kolik;Utrzeno\n2026-02-01;Prodej;BTC;1;2000000\n');
    await nahraj(page, soubor('nakupy-ceka.csv', `${H}2025-02-01;nakup;krypto;BTC;1;1000000;CZK;;;;;A;\n`), prodeje);
    assert.match(await text(page, '[data-vy-oznameni]'), /Načteno\. Celkem 1 soubor, 1 transakce.* 1 soubor čeká na určení sloupců/);
    const kontrola = await text(page, '[data-vy-kontrola]');
    assert.doesNotMatch(kontrola, /Všechny řádky se podařilo přečíst/);
    assert.match(kontrola, /Soubor ještě není načtený.*prodeje-ceka\.csv/s);
    assert.match(await text(page, '[data-vysledek-vysvetleni]'), /^Výsledek je bez souboru „prodeje-ceka\.csv“/);
    assert.match(await text(page, '[data-lista-popis]'), /^Bez 1 souboru: /);
    assert.match(await text(page, cesta === ZRCADLO ? '[data-dz-b]' : '[data-hc-limity]'), /Výsledek je bez souboru „prodeje-ceka\.csv“/);
    assert.equal(await pretek(page), 0);
    // po odebrání čekajícího souboru upozornění zmizí
    await page.click('[data-akce="odebrat-soubor"][data-i="1"]');
    await page.waitForFunction(() => /Všechny řádky se podařilo přečíst/.test(document.querySelector('[data-vy-kontrola]').textContent));
    assert.doesNotMatch(await text(page, '[data-lista-popis]'), /Bez/);
    assert.deepEqual(chyby, []);
    await page.close();
  }
});

test('R-36: měna částky: „Total Currency“ se navrhne sama, u dvou stejných názvů se průvodce zeptá (vstup M)', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  const m = (a, b) => `Date,Type,Symbol,Quantity,Price,${a},Total,${b}\n2025-01-10,Buy,AAPL,10,200,USD,48000,CZK\n2026-06-10,Sell,AAPL,10,300,USD,62000,CZK\n`;
  await nahraj(page, soubor('dve-meny.csv', m('Price Currency', 'Total Currency')));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  assert.equal(await page.$eval('[data-map-sloupec="mena"]', (e) => e.value), 'Total Currency');
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 62 000 Kč/);
  await page.click('[data-akce="odebrat-soubor"]');
  await nahraj(page, soubor('stejne-nazvy.csv', m('Currency', 'Currency')));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '.vy-map-chyby'), /víc sloupců s měnou: „Currency“, „Currency \(2\)“/);
  // R-41: v nabídce je vidět, jaká měna v kterém sloupci je, a špatně zvolený sloupec neprojde
  assert.match(await page.$eval('[data-map-sloupec="mena"]', (e) => e.textContent), /Currency – USD.*Currency \(2\) – CZK/s);
  await page.select('[data-map-sloupec="mena"]', 'Currency');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /Na stejném řádku je i CZK \(sloupec „Currency \(2\)“\)/);
  // R-60: u správného sloupce rozdíl odpovídá kurzu (48 000 ÷ 2 000 = 24), otázka s čísly ze souboru nepřijde.
  // Pravidlo „otázka vždy“: u obchodu je v souboru cizí měna, proto se volba ještě jednou potvrzuje.
  await page.select('[data-map-sloupec="mena"]', 'Currency (2)');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /Je částka ve sloupci „Total“ opravdu v měně CZK\?.*U výpisu s cizí měnou se ptáme vždy/);
  assert.doesNotMatch(await text(page, '[data-map="0"]'), /ale částka je/);
  await potvrdMenu(page);
  assert.equal(await zamcene(page), false);
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 62 000 Kč/);
  // cena v dolarech, částka v korunách a jediný sloupec s měnou: měnu je potřeba potvrdit, nebo změnit
  await page.click('[data-akce="odebrat-soubor"]');
  await nahraj(page, soubor('jedna-mena.csv', m('Price Currency', 'X').replace(/,CZK/g, ',')));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  assert.match(await text(page, '[data-map="0"]'), /10 × 200 = 2 000, ale částka je 48 000/);
  assert.equal(await zamcene(page), true);
  await page.select('[data-map-volba="menaPotvrzena"]', 'Total|Price Currency|');
  assert.equal(await zamcene(page), false);
  assert.equal(await pretek(page), 0);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-35: simulace prodeje ví o souboru, který čeká v průvodci (vstup O)', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('nakupy-o.csv', `${H}2025-02-01;nakup;krypto;BTC;1;1000000;CZK;;;;;A;\n`), soubor('prodeje-o.csv', 'Kdy;Co;Mince;Kolik;Utrzeno\n2026-02-01;Prodej;BTC;0,05;100000\n'));
  await page.$eval('[data-hc-sim]', (e) => e.scrollIntoView());
  for (const [jmeno, hodnota] of [['mnozstvi', '0,02'], ['cena', '2000000']]) {
    await page.$eval(`#hc-sim-${jmeno}`, (e, h) => { e.value = h; e.dispatchEvent(new Event('input', { bubbles: true })); }, hodnota);
  }
  const ceka = await text(page, '[data-hc-sim]');
  assert.match(ceka, /bez souboru „prodeje-o\.csv“/);
  assert.match(ceka, /zatím 0 Kč/);
  assert.doesNotMatch(ceka, /proto je prodej osvobozený celý|nevychází žádná daň|nejvýš/);
  assert.equal(await pretek(page), 0);
  // druhý soubor se načte: zadání v simulaci zůstane a daň zahrne i letošní prodej za 100 000 Kč (3 000 + 7 500 Kč)
  for (const [pole, sloupec] of [['datum', 'Kdy'], ['typ', 'Co'], ['aktivum', 'Mince'], ['mnozstvi', 'Kolik'], ['protihodnota', 'Utrzeno']]) await page.select(`[data-map-sloupec="${pole}"]`, sloupec);
  await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
  await page.select('[data-map-pevne="mena"]', 'CZK');
  await pouzijMapovani(page);
  await page.waitForFunction(() => !/bez souboru/.test(document.querySelector('[data-hc-sim]').textContent));
  assert.match(await text(page, '[data-hc-sim]'), /10 500 Kč orientační daň z tohoto prodeje/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-45: zrušení jen s datem i „Failed buy“ drží průvodce zamčený, dokud uživatel neodpoví (vstupy Q a R)', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('canceled-at.csv', 'Date,Type,Asset,Quantity,Total,Currency,Canceled At\n2025-02-01,BUY,BTC,1,1000000,CZK,\n2026-02-01,SELL,BTC,1,2000000,CZK,2026-02-01 12:00\n'));
  await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /Vyplněné pole \(třeba „2026-02-01 12:00“\) znamená/);
  await page.select('[data-map-stav=" vyplneno"]', 'nepocitat');
  assert.equal(await pretek(page), 0);
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-hc-limity]'), /Letos jsme v nahraných datech nenašli žádný prodej/);
  await page.click('[data-akce="odebrat-soubor"]');
  await nahraj(page, soubor('failed-buy.csv', 'Date,Type,Asset,Quantity,Total,Currency\n2022-01-10,Failed buy,BTC,1,100000,CZK\n2025-02-01,Buy,BTC,1,1000000,CZK\n2026-02-01,Sell,BTC,1,2000000,CZK\n'));
  await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
  assert.equal(await zamcene(page), true);
  await page.select('[data-map-typ="Failed buy"]', 'preskocit');
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 2 000 000 Kč/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-49: dolarové obchody mezi korunovými: průvodce se zeptá, poradí a po opravě je daň 22 950 Kč (vstup U)', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('smisene-meny.csv', 'Date,Type,Symbol,Quantity,Price,Currency,Total\n2025-01-05,Buy,CEZ,10,1000,CZK,10000\n2025-01-10,Buy,AAPL,10,200,USD,48000\n2025-01-20,Buy,KB,10,800,CZK,8000\n2026-03-05,Sell,CEZ,10,1100,CZK,11000\n'));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  assert.equal(await zamcene(page), true);
  const pruvodce = await text(page, '[data-map="0"]');
  assert.match(pruvodce, /Zkontroluj, že v souboru nejsou zrušené nebo nepovedené pokyny\./);
  assert.match(pruvodce, /nejspíš CZK, tam to vychází/);
  assert.equal(await pretek(page), 0);
  // přesně podle rady: sloupec s měnou „V souboru není“ a pod ním koruny
  await page.select('[data-map-sloupec="mena"]', '');
  await page.select('[data-map-pevne="mena"]', 'CZK');
  assert.equal(await zamcene(page), false);
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 11 000 Kč/);
  await page.$eval('[data-hc-sim]', (e) => e.scrollIntoView());
  const volba = await page.$$eval('#hc-sim-aktivum option', (o) => o.find((x) => /AAPL/.test(x.textContent)).value);
  await page.select('#hc-sim-aktivum', volba);
  for (const [jmeno, hodnota] of [['mnozstvi', '10'], ['cena', '20000']]) {
    await page.$eval(`#hc-sim-${jmeno}`, (e, h) => { e.value = h; e.dispatchEvent(new Event('input', { bubbles: true })); }, hodnota);
  }
  await page.waitForFunction(() => /22\s950/.test(document.querySelector('[data-hc-sim]').textContent), { timeout: 5000 });
  assert.match(await text(page, '[data-hc-sim]'), /22 950 Kč orientační daň z tohoto prodeje/);
  assert.equal(await pretek(page), 0);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-45 a R-50: „Provedeno = Ne“ se nezapočítá, u zčásti provedeného pokynu se průvodce zeptá', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('provedeno.csv', 'Date,Type,Asset,Quantity,Total,Currency,Provedeno\n2025-02-01,BUY,BTC,1,1000000,CZK,Ano\n2026-02-01,SELL,BTC,1,2000000,CZK,Ne\n'));
  await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
  assert.match(await text(page, '.vy-map-poznamky'), /Podle sloupce „Provedeno“ se 1 řádek neprovedl/);
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-hc-limity]'), /Letos jsme v nahraných datech nenašli žádný prodej/);
  await page.click('[data-akce="odebrat-soubor"]');
  await nahraj(page, soubor('zcasti.csv', 'Date,Type,Asset,Quantity,Cum Filled Qty,Total,Currency,Status\n2025-02-01,BUY,BTC,1,1,1000000,CZK,FILLED\n2026-02-01,SELL,BTC,1,0.4,800000,CZK,CANCELED\n'));
  await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
  assert.equal(await page.$eval('[data-map-sloupec="mnozstvi"]', (e) => e.value), 'Cum Filled Qty');
  assert.equal(await zamcene(page), true);
  await page.select('[data-map-stav="CANCELED"]', 'pocitat');
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 800 000 Kč/);
  assert.equal(await pretek(page), 0);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-49: cizí obchody v menšině: průvodce se zeptá a po výběru korun počítá správně (vstup T)', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('smisene-meny.csv', 'Date,Type,Symbol,Quantity,Price,Currency,Total\n'
    + '2025-01-05,Buy,CEZ,10,1000,CZK,10000\n2025-01-10,Buy,AAPL,10,200,USD,48000\n2025-01-20,Buy,KB,10,800,CZK,8000\n'
    + '2026-03-05,Sell,CEZ,10,1100,CZK,11000\n2026-06-10,Sell,AAPL,10,300,USD,62000\n'));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /Na řádku 3 je 10 × 200 = 2 000, ale částka je 48 000.*vyber u pole Měna protihodnoty „V souboru není“/);
  await page.select('[data-map-sloupec="mena"]', '');
  await page.select('[data-map-pevne="mena"]', 'CZK');
  assert.equal(await zamcene(page), false);
  assert.equal(await pretek(page), 0);
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 73 000 Kč/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-52 a R-53: neobvyklý název ceny se zkontroluje a u malého rozdílu koruny bez varování neprojdou', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  // „Fill price“ průvodce jako cenu za kus sám nepřiřadí, jen podle ní kontroluje měnu částky (R-63)
  await nahraj(page, soubor('cena-jinak.csv', 'Date,Type,Symbol,Quantity,Fill price,Currency,Total\n'
    + '2025-01-05,Buy,CEZ,10,1000,CZK,10000\n2025-01-10,Buy,AAPL,10,200,USD,48000\n2026-03-05,Sell,CEZ,10,5000,CZK,50000\n2026-06-10,Sell,AAPL,10,300,USD,70000\n'));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  assert.equal(await page.$eval('[data-map-sloupec="cenaZaKus"]', (e) => e.value), '');
  assert.match(await text(page, '[data-map="0"]'), /10 × 200 = 2 000, ale částka je 48 000/);
  assert.equal(await zamcene(page), true);
  await page.select('[data-map-sloupec="mena"]', '');
  await page.select('[data-map-pevne="mena"]', 'CZK');
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 120 000 Kč/);
  await page.click('[data-akce="odebrat-soubor"]');
  await nahraj(page, soubor('maly-rozdil.csv', 'Date,Type,Symbol,Quantity,Price,Currency,Total\n'
    + '2025-01-05,Buy,CEZ,10,1000,CZK,10000\n2025-01-06,Buy,MSFT,1,200,USD,200\n2025-02-03,Buy,KO,0.1,200,USD,21.50\n2025-03-03,Buy,KO,0.1,210,USD,22.50\n'));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  assert.match(await text(page, '[data-map="0"]'), /Rozdíl je malý/);
  await page.select('[data-map-sloupec="mena"]', '');
  await page.select('[data-map-pevne="mena"]', 'CZK');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /sloupec „Currency“ u něj ale říká USD/);
  assert.equal(await pretek(page), 0);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-55 až R-57: menšina nesedících řádků zamkne načtení; po volbě korun nic nezmizí ani se nespočítá v jiné měně', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  const hlavicka = 'Date,Type,Symbol,Quantity,Price,Currency,Total\n';
  const cez = '2025-01-05,Buy,CEZ,10,1000,CZK,10000\n2026-03-05,Sell,CEZ,10,5000,CZK,50000\n';
  const apple = '2025-01-10,Buy,AAPL,10,200,USD,48000\n2026-06-10,Sell,AAPL,10,300,USD,70000\n';
  const nahrajAkcie = async (nazev, obsah) => { await nahraj(page, soubor(nazev, obsah)); await page.select('[data-map-pevne="druh"]', 'cenny-papir'); };
  const vKorunach = async () => { await page.select('[data-map-sloupec="mena"]', ''); await page.select('[data-map-pevne="mena"]', 'CZK'); };
  // R-55: část dolarových obchodů má částku v dolarech, část v korunách
  await nahrajAkcie('polovina.csv', `${hlavicka}${cez}2025-01-10,Buy,MSFT,1,400,USD,400\n2025-02-10,Buy,KO,10,60,USD,600\n${apple}`);
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /Je částka ve sloupci „Total“ na řádcích 6, 7 opravdu v měně USD\?/);
  assert.equal(await pretek(page), 0);
  await page.select('[data-map-volba="menaPotvrzena"]', 'Total|Currency|');
  assert.equal(await zamcene(page), false);
  await page.click('[data-akce="odebrat-soubor"]');
  // R-56: řádky bez částky se po volbě korun nezapočítají a průvodce to řekne předem
  await nahrajAkcie('prazdna.csv', `${hlavicka}${cez}${apple}2025-01-10,Buy,MSFT,10,100,USD,\n2026-06-10,Sell,MSFT,10,3000,USD,\n`);
  await vKorunach();
  assert.match(await text(page, '[data-map="0"]'), /Na řádcích 6, 7 chybí částka a cena za kus je podle sloupce „Currency“ v USD, ne v CZK/);
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 120 000 Kč/);
  assert.match(await text(page, 'main'), /Doplň do souboru částku v CZK a nahraj ho znovu/);
  await page.click('[data-akce="odebrat-soubor"]');
  // R-57: provedené množství a částka v korunách u dolarových obchodů
  await nahrajAkcie('provedene.csv', `${hlavicka.replace('Quantity', 'Filled')}${cez}${apple}`);
  assert.equal(await zamcene(page), true);
  await vKorunach();
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 120 000 Kč/);
  assert.doesNotMatch(await text(page, 'main'), /nejspíš za celý pokyn/);
  assert.equal(await pretek(page), 0);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-52 a R-59: cenu za kus nejde najít a měn je víc: průvodce se zeptá a s korunami je prodáno za 120 000 Kč (vstup W)', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('cena-bez-poplatku.csv', 'Date,Type,Symbol,Quantity,Price excl. fees,Currency,Total\n'
    + '2025-01-05,Buy,CEZ,10,1000,CZK,10000\n2025-01-10,Buy,AAPL,10,200,USD,48000\n2026-03-05,Sell,CEZ,10,5000,CZK,50000\n2026-06-10,Sell,AAPL,10,300,USD,70000\n'));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  assert.equal(await zamcene(page), true);
  const pruvodce = await text(page, '[data-map="0"]');
  assert.match(pruvodce, /Je částka ve sloupci „Total“ opravdu v měnách CZK a USD\?/);
  assert.match(pruvodce, /V souboru jsme nenašli cenu za kus, podle které by to šlo ověřit/);
  assert.equal(await pretek(page), 0);
  // „Ano, je“ tlačítko odemkne (kdo má částky opravdu v obou měnách, pokračuje jedním kliknutím)
  await page.$eval('[data-map-volba="menaPotvrzena"]', (e) => { e.value = e.options[1].value; e.dispatchEvent(new Event('change', { bubbles: true })); });
  assert.equal(await zamcene(page), false);
  // rada z otázky: částka je u všech řádků v korunách
  await page.select('[data-map-sloupec="mena"]', '');
  await page.select('[data-map-pevne="mena"]', 'CZK');
  assert.equal(await zamcene(page), false);
  await pouzijMapovani(page);
  // 50 000 + 70 000 Kč; s dolary místo korun by to bylo přes milion a půl
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 120 000 Kč\. Limit 100 000 Kč je překročený/);
  assert.equal(await pretek(page), 0);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-60 až R-62: dva sloupce s měnou, cena v pencích, kurz a cena v korunách: otázky dávají smysl a prodeje sedí', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  const nahrajAkcie = async (nazev, obsah) => { await nahraj(page, soubor(nazev, obsah)); await page.select('[data-map-pevne="druh"]', 'cenny-papir'); };
  const prodano = async (castka) => {
    await pouzijMapovani(page);
    assert.match(await text(page, '[data-hc-limity]'), new RegExp(`Letos prodáno za ${castka} Kč`));
    await page.click('[data-akce="odebrat-soubor"]');
  };
  // R-61, vstup P1: měna obchodu a měna platby; průvodce řekne, co zkontrolovat, a „Ano, je“ stačí
  await nahrajAkcie('dve-meny.csv', 'Date,Type,Symbol,Quantity,Price,Currency,Total,Payment currency\n2025-01-05,Buy,CEZ,10,1000,CZK,10000,CZK\n2025-01-06,Buy,MSFT,100,200,USD,20000,CZK\n'
    + '2026-03-02,Sell,CEZ,10,5000,CZK,50000,CZK\n2026-03-02,Sell,MSFT,100,250,USD,25000,CZK\n');
  await page.select('[data-map-sloupec="mena"]', 'Payment currency');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /Když v USD, vyber u pole Měna protihodnoty sloupec „Currency“ a potvrď to u něj/);
  assert.equal(await pretek(page), 0);
  await page.select('[data-map-sloupec="mena"]', 'Currency');
  assert.match(await text(page, '[data-map="0"]'), /V souboru jsou ale u toho řádku dvě měny: USD \(sloupec „Currency“\) a CZK \(sloupec „Payment currency“\)/);
  assert.equal(await pretek(page), 0);
  await page.select('[data-map-volba="menaPotvrzena"]', 'Total|Currency|');
  await prodano('568 425'); // 50 000 + 25 000 USD × 20,737
  // R-62, vstup PC: cena v pencích pod názvem „Price (GBX)“, částka v librách
  await nahrajAkcie('pence.csv', 'Date,Type,Symbol,Quantity,Price (GBX),Currency,Total\n2025-01-05,Buy,CEZ,10,1000,CZK,10000\n2025-02-01,Buy,VOD,10000,80,GBX,8000\n'
    + '2026-03-05,Sell,CEZ,10,5000,CZK,50000\n2026-06-10,Sell,VOD,10000,100,GBX,10000\n');
  // otázka s čísly ze souboru nepřijde; zbývá jen potvrzení, které se u cizí měny chce vždy
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /částka už je v GBP, tu nedělíme/);
  assert.match(await text(page, '[data-map="0"]'), /„GBX“ je setina měny GBP; jak s ní počítáme, je v poznámce pod nastavením\. U výpisu s cizí měnou se ptáme vždy/);
  await potvrdMenu(page);
  assert.equal(await zamcene(page), false);
  await prodano('330 590'); // 50 000 + 10 000 GBP × 28,059
  // R-60, vstup R1: jediný sloupec s číslem navíc je kurz; otázka je bez nesmyslného „10 × 1“
  const bezCeny = (nazev, h) => `Date,Type,Symbol,Quantity,Currency,Total,${nazev}\n2025-01-05,Buy,CEZ,10,CZK,10000,${h[0]}\n2025-01-06,Buy,MSFT,100,USD,20000,${h[1]}\n2026-03-02,Sell,CEZ,10,CZK,50000,${h[2]}\n2026-03-02,Sell,MSFT,100,USD,25000,${h[3]}\n`;
  await nahrajAkcie('kurz.csv', bezCeny('Rate', [1, 24.137, 1, 20.737]));
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /nenašli cenu za kus/);
  assert.doesNotMatch(await text(page, '[data-map="0"]'), /10 × 1 =/);
  assert.equal(await pretek(page), 0);
  await page.$eval('[data-map-volba="menaPotvrzena"]', (e) => { e.value = e.options[1].value; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await prodano('568 425'); // 50 000 + 25 000 USD × 20,737
  // R-60, vstup R4: cena přepočtená na koruny, částka v dolarech
  await nahrajAkcie('cena-v-korunach.csv', bezCeny('Price in CZK', [1000, 4827.4, 5000, 5184.25]));
  // bez nesmyslné rady; zbývá jen potvrzení, které se u cizí měny chce vždy
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /U výpisu s cizí měnou se ptáme vždy/);
  assert.doesNotMatch(await text(page, '[data-map="0"]'), /nejspíš CZK|ale částka je/);
  await potvrdMenu(page);
  assert.equal(await zamcene(page), false);
  await prodano('568 425'); // 50 000 + 25 000 USD × 20,737
  assert.deepEqual(chyby, []);
  await page.close();
});

test('otázka vždy: cizí měna v obecném sloupci se potvrzuje, i když čísla sedí nebo je není čím ověřit', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  // krypto s jedinou cizí měnou a bez ceny za kus; částky jsou ve skutečnosti v korunách
  await nahraj(page, soubor('krypto-eur.csv', 'Datum,Typ,Aktivum,Množství,Celkem,Měna\n2025-01-10,Nákup,ETH,2,150600,EUR\n2026-03-10,Prodej,ETH,2,170100,EUR\n'));
  await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /Je částka ve sloupci „Celkem“ opravdu v měně EUR\?.*Na řádku 2 je částka 150 600 a sloupec „Měna“ u něj říká EUR/);
  assert.equal(await pretek(page), 0);
  await page.select('[data-map-sloupec="mena"]', '');
  await page.select('[data-map-pevne="mena"]', 'CZK');
  assert.equal(await zamcene(page), false);
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 170 100 Kč/);
  await page.click('[data-akce="odebrat-soubor"]');
  // akcie v dolarech, množství × cena vychází: potvrzení se chce taky, po „Ano, je“ 25 000 USD × 20,737
  await nahraj(page, soubor('v-dolarech.csv', 'Date,Type,Symbol,Quantity,Price,Currency,Total\n2025-01-06,Buy,MSFT,100,200,USD,20000\n2026-03-02,Sell,MSFT,100,250,USD,25000\n'));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /100 × 200 = 20 000 a částka je 20 000, takže je nejspíš ve stejné měně jako cena za kus/);
  await potvrdMenu(page);
  assert.equal(await zamcene(page), false);
  assert.equal(await pretek(page), 0);
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 518 425 Kč/);
  assert.deepEqual(chyby, []);
  await page.close();
});

/* ---------- Závěrečná kontrola: R-65 až R-71 ---------- */

test('R-65: přehled uzavřených pozic se nenačte, stránka řekne proč a výsledek netvrdí, že prodej není', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('pozice.csv', 'Position;Symbol;Type;Volume;Open time;Open price;Close time;Close price;Purchase value;Sale value;Commission;Gross P/L\n'
    + '900001;AAPL.US;BUY;10;16.01.2025 16:00:00;200;13.03.2026 16:00:00;300;48274;62211;0;13937\n900002;CEZ.CZ;BUY;100;16.01.2025 10:00:00;900;13.03.2026 10:00:00;1500;90000;150000;0;60000\n'));
  const stranka = await text(page, 'main');
  assert.match(await text(page, '[data-vy-oznameni]'), /1 soubor nástroj neumí načíst, protože má na jednom řádku nákup i prodej/);
  assert.match(stranka, /Tenhle soubor nástroj neumí načíst: pozice\.csv/);
  assert.match(stranka, /nákup i prodej/);
  assert.equal(await page.$('[data-akce="pouzit-mapovani"]'), null, 'tlačítko tam není');
  assert.doesNotMatch(stranka, /Všechny řádky se podařilo přečíst|nenašli žádný prodej/);
  assert.equal(await pretek(page), 0);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-66: poplatek zapsaný jako „20000SHIB“ se nebere jako eura: daň 18 851 Kč', async () => {
  const { page, chyby } = await otevri(ZRCADLO, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('burza.csv', 'Date(UTC),Pair,Side,Price,Executed,Amount,Fee\n2025-02-03 10:00:00,SHIBEUR,BUY,0.000015,20000000SHIB,300.00EUR,20000SHIB\n2026-03-02 10:00:00,SHIBEUR,SELL,0.000275,19980000SHIB,5494.50EUR,5.49EUR\n'));
  await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
  await page.select('[data-map-volba="poplatekVCastce"]', 'ne');
  assert.equal(await pretek(page), 0);
  assert.equal(await zamcene(page), false);
  await pouzijMapovani(page);
  assert.match(await text(page, 'main'), /18 851 Kč/);
  assert.equal(await pretek(page), 0);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-67: symboly € a $ u částek se přečtou samy; „150 600 Kč“ vedle sloupce s eury chce odpověď', async () => {
  const { page, chyby } = await otevri(ZRCADLO, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('symboly.csv', 'Symbol,Type,Quantity,Price,Value,Fees,Date\nBTC,Buy,0.5,"€40,000.00","€20,000.00",€0.00,"Jan 6, 2025, 10:00:00 AM"\nETH,Buy,2,"$3,000.00","$6,000.00",$0.00,"Jan 6, 2025, 11:00:00 AM"\n'
    + 'BTC,Sell,0.5,"€60,000.00","€30,000.00",€0.00,"Mar 2, 2026, 10:00:00 AM"\nETH,Sell,2,"$4,000.00","$8,000.00",$0.00,"Mar 2, 2026, 11:00:00 AM"\n'));
  await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
  assert.equal(await zamcene(page), false);
  // jedna měna pro celý soubor: dolarové řádky se nesmí tiše přepočítat jako eura
  await page.select('[data-map-sloupec="mena"]', '');
  await page.select('[data-map-pevne="mena"]', 'EUR');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /U částky je napsané „\$“\. Je přesto v měně EUR\?/);
  assert.equal(await pretek(page), 0);
  await page.select('[data-map-sloupec="mena"]', 'Value (měna u čísla)');
  assert.equal(await zamcene(page), false);
  await pouzijMapovani(page);
  assert.match(await text(page, 'main'), /36 919 Kč/);
  assert.deepEqual(chyby, []);
  await page.close();

  const druha = await otevri(ZRCADLO, { sirka: 375, vyska: 800 });
  await nahraj(druha.page, soubor('koruny.csv', 'Datum,Typ,Kryptoměna,Množství,Měna,Celkem\n6.1.2025,Nákup,ETH,2,EUR,150 600 Kč\n2.3.2026,Prodej,ETH,2,EUR,170 100 Kč\n'));
  await druha.page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
  assert.equal(await zamcene(druha.page), true);
  await druha.page.select('[data-map-sloupec="mena"]', 'Celkem (měna u čísla)');
  assert.equal(await pretek(druha.page), 0);
  await pouzijMapovani(druha.page);
  assert.match(await text(druha.page, 'main'), /2 925 Kč/);
  assert.deepEqual(druha.chyby, []);
  await druha.page.close();
});

test('R-68 a R-69: štěpení a nepřečtený řádek mají varování u výsledku i ve spodní liště', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  assert.match(await text(page, 'main'), /Štěpily se tvoje akcie od nákupu\?/);
  assert.doesNotMatch(await text(page, 'main'), /Výsledek je bez \d+ řádk/, 'ukázka je bez výhrad');
  await nahraj(page, soubor('stepeni.csv', 'Date,Type,Symbol,Quantity,Price,Currency,Total\n2024-01-10,Buy,NVDA,100,500,USD,50000\n2024-06-10,Stock split,NVDA,900,,USD,0\n2026-03-02,Sell,NVDA,100,180,USD,18000\n'));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  const volba = await text(page, '[data-map-typ="Stock split"]');
  assert.equal(volba, 'Nepočítat (nástroj to neumí)');
  assert.match(await text(page, '[data-map="0"]'), /na daň to vliv má/);
  assert.equal(await pretek(page), 0);
  await potvrdMenu(page); // částky jsou v dolarech: potvrzení, které se u cizí měny chce vždy
  await pouzijMapovani(page);
  const vysledek = await text(page, 'main');
  assert.match(vysledek, /Ve výpisu je štěpení, spojení nebo jiná změna počtu kusů/);
  assert.match(vysledek, /Výsledek je bez 1 řádku/);
  assert.match(await text(page, '[data-lista-popis]'), /^Bez 1 řádku: /);
  assert.equal(await pretek(page), 0);
  assert.deepEqual(chyby, []);
  await page.close();

  // Prodej za 500 000 Kč s datem, které nejde přečíst: žádné „Vejdeš se“.
  const zrcadlo = await otevri(ZRCADLO, { sirka: 375, vyska: 800 });
  await nahraj(zrcadlo.page, soubor('datum.csv', `${H}2025-01-10;nakup;krypto;XYZ;60;60000;CZK;;;;;Burza;\n2026-03-02;prodej;krypto;XYZ;9;90000;CZK;;;;;Burza;\n2.III.2026;prodej;krypto;XYZ;50;500000;CZK;;;;;Burza;\n`));
  const b = await text(zrcadlo.page, 'main');
  assert.match(b, /Zatím nejde určit, jestli se vejdeš do ročního limitu/);
  assert.match(b, /Výsledek je bez 1 řádku, kterému nástroj nerozumí/);
  assert.match(await text(zrcadlo.page, '[data-lista-popis]'), /^Bez 1 řádku: /);
  assert.doesNotMatch(b, /Vejdeš se do ročního limitu/);
  assert.equal(await pretek(zrcadlo.page), 0);
  assert.deepEqual(zrcadlo.chyby, []);
  await zrcadlo.page.close();
});

/* ---------- Kolo 7: R-46, R-65, R-66, R-73, R-75, R-76 a náhled přečtených obchodů ---------- */

const zmen = (page, selektor, hodnota) => page.$eval(selektor, (e, h) => { e.value = h ?? e.options[1].value; e.dispatchEvent(new Event('change', { bubbles: true })); }, hodnota ?? null);

test('náhled: před potvrzením je vidět, jak se soubor přečetl, a po změně sloupce se přepočítá (R-73: daň 20 756 Kč)', async () => {
  for (const sirka of [375, 1280]) {
    const { page, chyby } = await otevri(HLIDAC, { sirka, vyska: 800 });
    await nahraj(page, soubor(`nahled-${sirka}.csv`, 'Datum;Typ;Symbol;Počet;Cena;Měna;Poplatek (CZK);Poradce\n6.1.2025;Nákup;AAPL;100;200;USD;500;Eva\n2.3.2026;Prodej;AAPL;100;300;USD;500;Eva\n3.3.2026;Vklad;;;;USD;;Eva\n'));
    await page.select('[data-map-pevne="druh"]', 'cenny-papir');
    assert.equal(await page.$('.vy-precteno'), null, 'dokud něco chybí, náhled není');
    assert.match(await text(page, '[data-map="0"]'), /Až to vyplníš, ukážeme ti tady, jak jsme soubor přečetli/);
    await potvrdMenu(page);
    const nahled = await text(page, '.vy-precteno');
    for (const vzorek of [/Zkontroluj, jak jsme soubor přečetli/, /1 nákup celkem za 20 000 USD/, /1 prodej celkem za 30 000 USD/, /Poplatky: celkem 1 000 CZK/, /nákup 100 AAPL 6\. 1\. 2025 za 20 000 USD \(200 USD za kus\), poplatek 500 CZK/,
      /Sloupce, které jsme nepoužili: „Poradce“/, /Schválně vynecháme 1 řádek/]) assert.match(nahled, vzorek);
    assert.equal(await pretek(page), 0);
    // Poplatek uživatel odebere a v náhledu to hned vidí, pak ho vrátí.
    await zmen(page, '[data-map-sloupec="poplatek"]', '');
    assert.match(await text(page, '.vy-precteno'), /Poplatky: žádné/);
    await zmen(page, '[data-map-sloupec="poplatek"]', 'Poplatek (CZK)');
    assert.match(await text(page, '.vy-precteno'), /Poplatky: celkem 1 000 CZK/);
    assert.match(await text(page, '[data-akce="pouzit-mapovani"]'), /Sedí to, načíst soubor/);
    await pouzijMapovani(page);
    assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 622 110 Kč/);
    assert.match(await text(page, 'main'), /20 756 Kč/);
    assert.equal(await page.$('.vy-precteno'), null, 'po načtení průvodce zmizí');
    assert.deepEqual(chyby, []);
    await page.close();
  }
});

test('náhled: soubor bez prodejů na to upozorní dřív, než se načte', async () => {
  const { page } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('bez-prodeje.csv', 'Datum;Typ;Symbol;Počet;Celkem;Měna;Výstup\n6.1.2025;Nákup;CEZ;10;10000;CZK;15000\n7.1.2025;Nákup;KB;10;20000;CZK;25000\n'));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  const nahled = await text(page, '.vy-precteno');
  assert.match(nahled, /2 nákupy celkem za 30 000 CZK/);
  assert.match(nahled, /V souboru jsme nenašli žádný prodej/);
  assert.match(nahled, /„Výstup“ \(15000\)/);
  assert.equal(await pretek(page), 0);
  await page.close();
});

test('R-66, R-65: otázky na minci poplatku a na jeden obchod na řádku jdou zodpovědět klepnutím', async () => {
  const { page, chyby } = await otevri(ZRCADLO, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('mince.csv', 'Date,Side,Asset,Quantity,Total,Currency,Fee,Coin,Date 2\n2025-01-06,Buy,ETH,1,30000,CZK,0.01,BNB,2025-06-06\n2026-03-02,Sell,ETH,1,40000,CZK,0.01,BNB,2026-08-02\n'));
  await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
  await page.select('[data-map-volba="poplatekVCastce"]', 'ne');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /Je na každém řádku jen jeden obchod\?/);
  await zmen(page, '[data-map-volba="jedenObchod"]');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /Je měna poplatku ve sloupci „Coin“\?/);
  await zmen(page, '[data-map-mena-poplatku]', 'sloupec');
  assert.equal(await page.$eval('[data-map-sloupec="menaPoplatku"]', (e) => e.value), 'Coin');
  assert.equal(await zamcene(page), false);
  assert.match(await text(page, '.vy-precteno'), /poplatek 0,01 BNB/);
  assert.equal(await pretek(page), 0);
  await pouzijMapovani(page);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-75: částka v jiném sloupci než množství × cena: po výběru sloupce Amount vyjde daň 20 906 Kč', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('castka.csv', 'Date,Type,Symbol,Quantity,Price,Amount,Currency\n2025-01-06,Buy,MSFT,100,200,482740,CZK\n2026-03-02,Sell,MSFT,100,300,622110,CZK\n'));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /100 × 200 = 20 000, ale ve sloupci „Amount“ je 482 740/);
  await zmen(page, '[data-map-sloupec="protihodnota"]', 'Amount');
  // Teď se průvodce ptá na měnu částky, protože množství × cena s ní nevychází.
  if (await page.$('[data-map-volba="menaPotvrzena"]')) await potvrdMenu(page);
  assert.equal(await zamcene(page), false);
  assert.match(await text(page, '.vy-precteno'), /1 prodej celkem za 622 110 CZK/);
  await pouzijMapovani(page);
  assert.match(await text(page, 'main'), /20 906 Kč/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-76: počet kusů jen v komentáři: soubor se nenačte a stránka řekne proč', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('komentar.csv', 'ID;Type;Time;Comment;Symbol;Amount\n1;Stocks/ETF purchase;06.01.2025 10:00:00;OPEN BUY 100 @ 900.00;CEZ.CZ;-90000\n2;Stocks/ETF sale;02.03.2026 10:00:00;CLOSE BUY 100 @ 1500.00;CEZ.CZ;150000\n'));
  assert.match(await text(page, '[data-vy-oznameni]'), /1 soubor nástroj neumí načíst, protože má počet kusů jen v textu/);
  assert.match(await text(page, '[data-map="0"]'), /Počet kusů je v souboru jen v textu/);
  assert.equal(await page.$('[data-akce="pouzit-mapovani"]'), null);
  assert.equal(await pretek(page), 0);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-46: spodní lišta se na mobilu vejde celá, i když ve výsledku něco chybí', async () => {
  for (const cesta of [HLIDAC, ZRCADLO]) {
    const { page } = await otevri(cesta, { sirka: 375, vyska: 800 });
    await nahraj(page, soubor(`chybi-${cesta.split('/')[1]}.csv`, `${H}2025-01-10;nakup;krypto;XYZ;60;60000;CZK;;;;;Burza;\n2026-03-02;prodej;krypto;XYZ;9;90000;CZK;;;;;Burza;\n${'2.III.2026;prodej;krypto;XYZ;5;50000;CZK;;;;;Burza;\n'.repeat(12)}`));
    for (const width of [360, 375]) {
      await page.setViewport({ width, height: 800 });
      const popisek = await page.$eval('[data-lista-popis]', (e) => [e.textContent.replace(/\u00a0/g, ' '), e.scrollWidth, e.clientWidth]);
      assert.match(popisek[0], /^Bez 12 řádků: /);
      assert.ok(popisek[1] <= popisek[2], `${cesta} ${width} px: ${popisek.join(' | ')}`);
    }
    await page.close();
  }
});

test('průvodce, náhled i seznam toho, co chybí, jsou přístupné ve světlém i tmavém režimu', async () => {
  for (const rezim of ['light', 'dark']) {
    const { page } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
    await page.evaluate((r) => { document.documentElement.dataset.theme = r; }, rezim);
    await nahraj(page, soubor(`pristupnost-${rezim}.csv`, 'Datum;Typ;Symbol;Počet;Cena;Měna;Výstup\n6.1.2025;Nákup;CEZ;10;900;CZK;1\n;;;;;;\n7.1.2025;Vklad;;;100;CZK;2\n'));
    const chyby = async () => (await new AxePuppeteer(page).include('[data-map="0"]').analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`);
    assert.equal(await page.$('.vy-precteno'), null);
    assert.deepEqual(await chyby(), [], `${rezim}: průvodce, kterému něco chybí`);
    await page.select('[data-map-pevne="druh"]', 'cenny-papir');
    assert.ok(await page.$('.vy-precteno'));
    assert.deepEqual(await chyby(), [], `${rezim}: náhled`);
    await page.close();
  }
});

const DEGIRO_KONVERZE = (celkem) => `Datum,Čas,Produkt,ISIN,Referenční burza,Venue,Počet,Cena,,Hodnota v domácí měně,,Hodnota CZK,Směnný kurz,Poplatek AutoFX,Transakční a/nebo poplatky třetích stran CZK,Celkem CZK,ID objednávky,
13-01-2025,15:00,APPLE INC,US0378331005,NDQ,XNAS,100,200.00,USD,-20000.00,USD,-482740.00,0.0414,-1206.85,-100.00,${celkem[0]},,a1
16-03-2026,15:00,APPLE INC,US0378331005,NDQ,XNAS,-100,300.00,USD,30000.00,USD,622110.00,0.0482,-1555.28,-100.00,${celkem[1]},,a2
`;
const a11y = async (page) => (await new AxePuppeteer(page).include('[data-map="0"]').analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`);

test('R-79: Degiro s poplatkem za směnu měny: poplatky jsou v korunách a sečtené, daň 21 129 Kč', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('degiro-autofx.csv', DEGIRO_KONVERZE(['-484046.85', '620454.72'])));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  await zmen(page, '[data-map-sloupec="typ"]', ' znamenko-mnozstvi');
  assert.equal(await zamcene(page), false);
  assert.equal(await page.$eval('[data-map-volba="sectiPoplatky"]', (e) => e.value), 'ano');
  const nahled = await text(page, '.vy-precteno');
  assert.match(nahled, /Poplatky: celkem 2 962,13 CZK/);
  assert.match(await text(page, '[data-map="0"]'), /liší přesně o všechny poplatky, takže patří sečíst/);
  assert.deepEqual([await a11y(page), await pretek(page)], [[], 0]);
  await pouzijMapovani(page);
  assert.match(await text(page, 'main'), /21 129 Kč/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-79 a R-87: když to soubor nedokládá, průvodce se na sečtení a měnu poplatků zeptá a odpovědi platí', async () => {
  for (const rezim of ['light', 'dark']) {
    const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
    await page.evaluate((r) => { document.documentElement.dataset.theme = r; }, rezim);
    await nahraj(page, soubor(`dva-poplatky-${rezim}.csv`, 'Date,Type,Symbol,Quantity,Price,Currency,Fee (CZK),Exchange fee\n2025-01-13,Buy,AAPL,100,200,USD,100,5\n2026-03-16,Sell,AAPL,100,300,USD,100,5\n'));
    await page.select('[data-map-pevne="druh"]', 'cenny-papir');
    await potvrdMenu(page);
    assert.equal(await zamcene(page), true);
    assert.match(await text(page, '[data-map="0"]'), /Poplatky jsou i ve sloupci „Exchange fee“\. Máme je sečíst\?/);
    await zmen(page, '[data-map-volba="sectiPoplatky"]', 'ano');
    assert.equal(await zamcene(page), true);
    assert.match(await text(page, '[data-map="0"]'), /V jaké měně je poplatek ve sloupci „Exchange fee“\?/);
    assert.deepEqual([await a11y(page), await pretek(page)], [[], 0], rezim);
    await zmen(page, '[data-map-volba="menaDalsich"]', 'obchod');
    assert.equal(await zamcene(page), false);
    assert.match(await text(page, '.vy-precteno'), /poplatky 100 CZK a 5 USD/);
    await zmen(page, '[data-map-volba="sectiPoplatky"]', 'ne');
    assert.match(await text(page, '.vy-precteno'), /Poplatky: celkem 200 CZK/);
    await zmen(page, '[data-map-volba="sectiPoplatky"]', 'ano');
    assert.deepEqual([await a11y(page), await pretek(page)], [[], 0], rezim);
    await pouzijMapovani(page);
    // 638 520 − 100 − 106,42 − (494 700 + 100 + 123,68) = 143 389,90; × 15 % = 21 508,49
    assert.match(await text(page, 'main'), /21 508 Kč/);
    assert.deepEqual(chyby, []);
    await page.close();
  }
});

test('R-79: měna poplatku, který ji v souboru nemá, jde zodpovědět klepnutím', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('poplatek-bez-meny.csv', 'Date,Type,Symbol,Quantity,Price,Currency,Fee,Hodnota CZK\n2025-01-13,Buy,AAPL,100,200,USD,500,494700\n2026-03-16,Sell,AAPL,100,300,USD,500,638520\n'));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  await potvrdMenu(page);
  assert.equal(await zamcene(page), true);
  await zmen(page, '[data-map-mena-poplatku]', 'jinak');
  assert.match(await text(page, '.vy-precteno'), /Poplatky: celkem 1 000 USD/);
  await zmen(page, '[data-map-mena-poplatku]', 'sloupec');
  assert.match(await text(page, '.vy-precteno'), /Poplatky: celkem 1 000 CZK/);
  assert.deepEqual([await a11y(page), await pretek(page)], [[], 0]);
  await pouzijMapovani(page);
  // 638 520 − 500 − (494 700 + 500) = 142 820; × 15 % = 21 423
  assert.match(await text(page, 'main'), /21 423 Kč/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-90: cena v pencích a druhý poplatek bez měny: otázka jde zodpovědět a soubor se načte', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('pence.csv', 'Date,Type,Symbol,Quantity,Price,Currency,Fee (GBP),Exchange fee\n2025-01-13,Buy,VOD,10000,70,GBX,5,2\n2026-03-16,Sell,VOD,10000,300,GBX,5,2\n'));
  await page.select('[data-map-pevne="druh"]', 'cenny-papir');
  await potvrdMenu(page);
  await zmen(page, '[data-map-volba="sectiPoplatky"]', 'ano');
  assert.equal(await zamcene(page), true);
  assert.match(await text(page, '[data-map="0"]'), /obchod je v GBX, což je setina měny GBP\. U poplatku měna v souboru není\./);
  assert.deepEqual([await a11y(page), await pretek(page)], [[], 0]);
  await zmen(page, '[data-map-volba="menaDalsich"]', 'obchod');
  assert.match(await text(page, '.vy-precteno'), /Poplatky: celkem 10,04 GBP/);
  await zmen(page, '[data-map-volba="menaDalsich"]', 'GBP');
  assert.match(await text(page, '.vy-precteno'), /Poplatky: celkem 14 GBP/);
  await pouzijMapovani(page);
  // 848 400 − 7 × 28,28 − 7 007 × 29,982 = 638 118,17; × 15 % = 95 717,72
  assert.match(await text(page, '[data-hc-limity]'), /Orientační daň z prodejů za rok 2026: 95 718 Kč/);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-91, R-89: „Fee Coin“ nepatří druhému poplatku a korunový poplatek v částce neodmítne řádky s BNB', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('fee-coin.csv', 'Date,Type,Asset,Amount,Total,Currency,Fee,Fee Coin,Service fee\n2025-01-01,Buy,BNB,100,1000000,CZK,,,\n2025-02-01,Buy,BTC,1,1000000,CZK,0.01,BNB,\n2026-03-01,Sell,BTC,1,1999950,CZK,0.02,BNB,50\n'));
  await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
  await zmen(page, '[data-map-volba="sectiPoplatky"]', 'ano');
  assert.equal(await zamcene(page), true);
  assert.deepEqual(await page.$$eval('[data-map-volba="menaDalsich"] option', (o) => o.map((x) => x.textContent)), ['Vyber', 'Stejně jako „Fee“, podle sloupce „Fee Coin“', 'V CZK, stejně jako obchod']);
  assert.deepEqual([await a11y(page), await pretek(page)], [[], 0]);
  await zmen(page, '[data-map-volba="menaDalsich"]', 'obchod');
  await zmen(page, '[data-map-volba="poplatekVCastce"]', 'ano');
  assert.match(await text(page, '[data-map="0"]'), /Poplatek v BNB bereme vždycky jako zaplacený zvlášť/);
  const nahled = await text(page, '.vy-precteno');
  assert.match(nahled, /1 prodej celkem za 2 000 000 CZK/);
  assert.doesNotMatch(nahled, /nepřečteme/);
  await pouzijMapovani(page);
  // (2 000 000 − 50 − 1 000 000) × 15 % = 149 992,50
  assert.match(await text(page, '[data-hc-limity]'), /Orientační daň z prodejů za rok 2026: 149 993 Kč/);
  assert.match(await text(page, '[data-hc-detail]'), /99,97 (ks )?BNB|99,97/);
  assert.deepEqual(chyby, []);
  await page.close();
});

/* ---------- R-92: Hlídač po Novém roce ---------- */

const LEDEN = '2027-01-20T12:00:00+01:00';
const PRODEJ_2026 = 'datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;platforma\n2025-01-13;nakup;cenny papir;MSFT;100;500000;CZK;X\n2026-03-16;prodej;cenny papir;MSFT;100;640000;CZK;X\n';
const axeStranky = async (page, kde) => (await new AxePuppeteer(page).include(kde).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`);

test('R-92: v lednu 2027 je vidět daň z prodejů za rok 2026 a rok jde přepnout', async () => {
  for (const rezim of ['light', 'dark']) {
    const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800, cas: LEDEN });
    await page.evaluate((r) => { document.documentElement.dataset.theme = r; }, rezim);
    await nahraj(page, soubor(`loni-${rezim}.csv`, PRODEJ_2026));
    assert.equal(await text(page, '#hc-limit-nadpis'), 'Roční limit a daň za rok 2026');
    assert.equal(await page.$eval('#hc-rok', (e) => e.value), '2026');
    const loni = await text(page, '[data-hc-limity]');
    assert.match(loni, /Letos \(2027\) jsme v datech žádný prodej nenašli, proto ukazujeme rok 2026/);
    assert.match(loni, /Orientační daň z prodejů za rok 2026: 21 000 Kč/);
    assert.match(await text(page, '[data-vy-rozdil="metoda"]'), /za rok 2026 stejně: 21 000 Kč/);
    assert.deepEqual([await axeStranky(page, '#limit'), await pretek(page)], [[], 0], rezim);
    // přepnutí na letošek platí i pro krok 3 a vydrží i po dalším nahrání
    await page.select('#hc-rok', '2027');
    assert.equal(await text(page, '#hc-limit-nadpis'), 'Roční limit a daň za rok 2027');
    assert.match(await text(page, '[data-hc-limity]'), /Prodeje máš i v roce 2026/);
    assert.match(await text(page, '[data-vy-rozdil="metoda"]'), /za rok 2027/);
    await nahraj(page, soubor(`dalsi-${rezim}.csv`, 'datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;platforma\n2026-12-01;nakup;krypto;BTC;1;100000;CZK;Y\n2027-01-10;prodej;krypto;BTC;0.5;60000;CZK;Y\n'));
    assert.equal(await page.$eval('#hc-rok', (e) => e.value), '2027');
    assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 60 000 Kč z limitu 100 000 Kč/);
    // simulace zůstává u dneška
    assert.equal(await page.$eval('#hc-sim-datum', (e) => e.value), '2027-01-20');
    assert.deepEqual(chyby, []);
    await page.close();
  }
});

test('R-92: v prosinci 2026 je v nabídce jen rok 2026 a bez JavaScriptu je rok vyplněný', async () => {
  const { page } = await otevri(HLIDAC);
  await nahraj(page, soubor('prosinec.csv', PRODEJ_2026));
  assert.deepEqual(await page.$$eval('#hc-rok option', (o) => o.map((x) => x.value)), ['2026']);
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 640 000 Kč/);
  await page.close();
  const bez = await otevri(HLIDAC, { js: false });
  assert.match(await text(bez.page, '#hc-limit-nadpis'), /^Roční limit a daň za rok 20\d\d$/);
  assert.match(await text(bez.page, '[data-hc-limity]'), /Orientační daň z prodejů za rok 20\d\d/);
  await bez.page.close();
});

test('R-98, R-97: poplatek jen v jiné měně: průvodce se zeptá, obě odpovědi vedou k výsledku a prázdná částka se nenavýší', async () => {
  for (const rezim of ['light', 'dark']) {
    const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
    await page.evaluate((r) => { document.documentElement.dataset.theme = r; }, rezim);
    await nahraj(page, soubor(`eur-${rezim}.csv`, 'Date,Type,Asset,Amount,Total,Currency,Fee,Fee currency\n2026-01-13,Buy,BTC,1,50000,CZK,,\n2026-03-16,Sell,BTC,1,99500,CZK,40,EUR\n'));
    await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
    assert.equal(await zamcene(page), true);
    assert.match(await text(page, '[data-map="0"]'), /částka 99 500 CZK, poplatek 40 EUR\. Když je 99 500 CZK to, co zbylo po stržení poplatku, zvol Ano\./);
    assert.deepEqual([await a11y(page), await pretek(page)], [[], 0], rezim);
    await zmen(page, '[data-map-volba="poplatekVCastce"]', rezim === 'light' ? 'ano' : 'ne');
    assert.equal(await zamcene(page), false);
    await pouzijMapovani(page);
    const limit = await text(page, '[data-hc-limity]');
    // Ano: 99 500 + 40 × 24,435 = 100 477,40 Kč, tedy nad limitem; Ne: 99 500 Kč, tedy pod ním
    if (rezim === 'light') assert.match(limit, /Letos prodáno za 100 477 Kč.*Orientační daň z prodejů za rok 2026: 7 425 Kč/);
    else assert.match(limit, /Letos prodáno za 99 500 Kč.*Orientační daň z prodejů za rok 2026: 0 Kč/);
    assert.deepEqual(chyby, []);
    await page.close();
  }
  const { page } = await otevri(HLIDAC);
  await nahraj(page, soubor('prazdna.csv', 'Date,Type,Asset,Amount,Price,Currency,Total,Fee,Fee currency\n2026-01-13,Buy,BTC,1,50000,CZK,50100,100,CZK\n2026-03-16,Sell,BTC,1,99500,CZK,,40,EUR\n'));
  await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
  await zmen(page, '[data-map-volba="poplatekVCastce"]', 'ano');
  await pouzijMapovani(page);
  assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 99 500 Kč.*Orientační daň z prodejů za rok 2026: 0 Kč/);
  await page.close();
});

test('dopočtený jednotný kurz: pod volbou kurzu je napsané, pro které roky a měny není úřední', async () => {
  const sablona = (...r) => `datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;platforma\n${r.join('\n')}\n`;
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('koruny.csv', sablona('2024-05-02;nakup;cenny papir;MSFT;1;10000;CZK;X')));
  assert.equal(await page.$eval('[data-vy-volba="zpusobKurzu"]', (e) => e.hidden), true);
  await nahraj(page, soubor('dolary.csv', sablona('2024-05-03;nakup;cenny papir;AAPL;1;200;USD;X')));
  assert.match(await text(page, '[data-vy-kurzy-info]'), /Jednotný kurz pro rok 2024 \(1 USD = 23,28 Kč\) jsme dopočítali podle zákona/);
  assert.equal(await pretek(page), 0);
  assert.deepEqual(chyby, []);
  await page.close();
});

test('R-106: výpis jen v korunách a USDC: tlačítko „Ocenit stablecoiny 1 : 1“ načte kurzy ČNB a daň se spočítá v obou nástrojích', async () => {
  const csv = 'datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;platforma\n2025-01-13;nakup;krypto;BTC;1;500000;CZK;X\n2026-03-16;smena;krypto;BTC;1;99000;USDC;X\n';
  for (const cesta of [HLIDAC, ZRCADLO]) {
    const { page, chyby } = await otevri(cesta, { sirka: 375, vyska: 800 });
    await nahraj(page, soubor('usdc.csv', csv));
    assert.equal(await page.$eval('[data-vy-volba="zpusobKurzu"]', (e) => e.hidden), true, 'dokud se neoceňuje, kurz není potřeba');
    await page.click('[data-akce="parita"]');
    await page.waitForFunction(() => document.querySelector('[data-vy-parita]').checked);
    assert.doesNotMatch(await text(page, '[data-vy-kontrola]'), /Chybí kurz|Chybí ocenění/);
    assert.match(await text(page, '[data-vy-kurzy-info]'), /sahají od/);
    assert.equal(await page.$eval('[data-vy-volba="zpusobKurzu"]', (e) => e.hidden), false, 'volba denního a jednotného kurzu se ukáže');
    // 99 000 × 21,284 = 2 107 116 Kč, zisk 1 607 116 Kč
    if (cesta === HLIDAC) assert.match(await text(page, '[data-hc-limity]'), /Orientační daň z prodejů za rok 2026: 241 067 Kč/);
    else assert.match(await text(page, 'main'), /2 107 116 Kč/);
    assert.deepEqual([await axeStranky(page, '[data-vy-volba="zpusobKurzu"]'), await pretek(page), chyby], [[], 0, []], cesta);
    await page.close();
  }
});

test('R-107, R-108: poplatek bez kurzu: nákup se spočítá, u prodeje návod řekne, co doplnit, a opsaná částka po poplatku neprojde', async () => {
  for (const rezim of ['light', 'dark']) {
    const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
    await page.evaluate((r) => { document.documentElement.dataset.theme = r; }, rezim);
    await nahraj(page, soubor(`hkd-${rezim}.csv`, 'Date,Type,Asset,Amount,Total,Currency,Fee,Fee currency\n2026-01-13,Buy,BTC,1,50000,CZK,300,HKD\n2026-03-16,Sell,BTC,1,99600,CZK,300,HKD\n'));
    await page.select('[data-map-pevne="druh"]', 'kryptoaktivum');
    await zmen(page, '[data-map-volba="poplatekVCastce"]', 'ano');
    await pouzijMapovani(page);
    const kontrola = () => text(page, '[data-vy-kontrola]');
    assert.equal((await page.$$('[data-oceneni]')).length, 1, 'doplnit se má jen prodej');
    assert.match(await kontrola(), /odečtený poplatek 300 HKD\. Doplň částku před odečtením, tedy víc než 99 600 Kč\./);
    await zmen(page, '[data-oceneni]', '99 600');
    assert.match(await kontrola(), /Doplněná částka je moc nízká, obchod zatím nepočítáme\./);
    assert.equal(await page.$eval('[data-oceneni]', (e) => e.value), '99 600');
    assert.match(await text(page, '[data-hc-limity]'), /neúplné/);
    assert.deepEqual([await axeStranky(page, '[data-vy-kontrola]'), await pretek(page)], [[], 0], rezim);
    await zmen(page, '[data-oceneni]', '100 400');
    assert.doesNotMatch(await kontrola(), /moc nízká/);
    // příjem 100 400 Kč je nad limitem; 100 400 − 800 − 50 000 = 49 600 Kč
    assert.match(await text(page, '[data-hc-limity]'), /Letos prodáno za 100 400 Kč.*Orientační daň z prodejů za rok 2026: 7 440 Kč/);
    assert.deepEqual(chyby, []);
    await page.close();
  }
});

test('R-105: jednotný kurz jenu: věta ho uvádí za 100 jednotek', async () => {
  const { page, chyby } = await otevri(HLIDAC, { sirka: 375, vyska: 800 });
  await nahraj(page, soubor('jeny.csv', 'datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;platforma\n2024-01-15;nakup;cenny papir;SONY;1000;3000000;JPY;X\n'));
  assert.match(await text(page, '[data-vy-kurzy-info]'), /2024 \(100 JPY = 15,35 Kč\)/);
  assert.equal(await pretek(page), 0);
  assert.deepEqual(chyby, []);
  await page.close();
});

/* ---------- Mobil ---------- */

test('375 px: stránky nepřetékají ani s nahranými daty, průvodcem mapováním a tabulkami', async () => {
  for (const cesta of [HLIDAC, ZRCADLO]) {
    const { page } = await otevri(cesta, { sirka: 375, vyska: 800 });
    assert.equal(await pretek(page), 0, `${cesta}: ukázka`);
    await nahraj(page, vzor('sablona.csv'), vzor('kraken-ledger.csv'), vzor('ibkr-activity.csv'),
      soubor(`dlouhy-nazev-souboru-ktery-se-musi-zalomit-${cesta.split('/')[1]}.csv`, 'Sloupec s velmi dlouhým názvem,Akce,Coin,Kolik,Zaplaceno\n2023-01-05,BUY,BTC,0.5,200000\n'),
      soubor(`trade-${cesta.split('/')[1]}.csv`, 'Account statement for a very long account name 1234567890123456789012345678901234567890,,,,,\ndate,type,asset,quantity,total,currency\n2025-02-01,Trade,BTC,1,1000000,CZK\n2026-02-01,Trade,BTC,-1,2000000,CZK\n'));
    await page.select('[data-map="4"] [data-map-typ="Trade"]', 'nakup');
    assert.ok(await page.$('[data-map="4"] [data-map-znamenko="Trade"]'), 'otázka na minus je vidět');
    for (const d of await page.$$('.vy-stranka details')) await d.evaluate((e) => { e.open = true; });
    assert.equal(await pretek(page), 0, `${cesta}: s daty a rozbaleným obsahem`);
    await page.close();
  }
});
