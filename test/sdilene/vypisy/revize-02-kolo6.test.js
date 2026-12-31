// Nálezy R-52 a R-53 z nezávislé kontroly opravy R-49 (docs/revize/02-revize.md). Data jsou vymyšlená, částky
// spočítané ručně. Kurzy ČNB použité ve výpočtech: USD 6. 1. 2025 = 24,137 a 2. 3. 2026 = 20,737; GBP 31. 1. 2025
// (platí pro sobotu 1. 2.) = 30,095 a 10. 6. 2026 = 28,059.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, pripravMapovani, chybyMapovani, poznamkyMapovani, otazkaNaMenu, zmenSloupec } from '../../../src/js/vypisy/formaty.js';
import { vychoziStav, spocitej } from '../../../src/js/vypisy/jadro.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { mapovaniHtml } from '../../../src/js/vypisy/vystup-import.js';
import { DANE, VYPISY, kurzy, potvrdOtazkuVzdy } from './pomocnik.mjs';

const CP = 'cenny-papir';
const radkySouboru = (...r) => `${r.join('\n')}\n`;
const holy = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

/** Průvodce: návrh s vybraným druhem a úpravou, texty, které brání načtení, a výsledek. */
function pruvodce(text, uprav = () => {}) {
  const { tabulka, navrh: m, uvod } = pripravMapovani(text);
  m.pevne.druh = CP;
  uprav(m, tabulka);
  potvrdOtazkuVzdy(m, tabulka); // obecné potvrzení u cizí měny, viz pomocnik.mjs
  const stav = vychoziStav();
  stav.soubory.push({ nazev: 'x.csv', vysledek: nactiSoubor({ nazev: 'x.csv', text }, { mapovani: m }) });
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  return {
    m, tabulka, v, chyby: chybyMapovani(m, tabulka).join(' '), otazka: otazkaNaMenu(tabulka, m),
    poznamky: poznamkyMapovani(m, tabulka).join(' '),
    html: holy(mapovaniHtml({ nazev: 'x.csv', tabulka, navrh: m, uvod }, 0)),
    dan: Math.round(vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }).vysledek.orientacniDan),
  };
}
const potvrd = (uprav = () => {}) => (m, t) => { uprav(m, t); m.menaPotvrzena = otazkaNaMenu(t, m).klic; };
/** Celý soubor v jedné měně: sloupec s měnou se nepoužije. */
const vJednoMene = (kod) => (m, t) => { zmenSloupec(t, m, 'mena', ''); m.pevne.mena = kod; };

/* ---------- R-52: cena za kus pod jiným názvem ---------- */

// Správně 9 300 Kč: (50 000 − 10 000 + 70 000 − 48 000) × 15 %, když je částka v korunách.
const sCenou = (cena) => radkySouboru(`Date,Type,Symbol,Quantity,${cena},Currency,Total`,
  '2025-01-05,Buy,CEZ,10,1000,CZK,10000', '2025-01-10,Buy,AAPL,10,200,USD,48000',
  '2026-03-05,Sell,CEZ,10,5000,CZK,50000', '2026-06-10,Sell,AAPL,10,300,USD,70000');

const BEZNE_NAZVY = ['Price per share', 'Unit price', 'Price per unit', 'Execution price', 'Share price', 'Trade price', 'Cena za akcii', 'Cena za ks', 'Cena/ks', 'Jednotková cena', 'Cena za jednotku'];
const JINE_NAZVY = ['Price (USD)', 'Nákupní cena', 'Kurs', 'Rate', 'Cost per share', 'Preis', 'Px', 'Unit cost', 'P', 'Avg price', 'Average price'];

test('R-52: běžné názvy ceny za kus se přiřadí a průvodce se zeptá (vstup V)', () => {
  for (const nazev of BEZNE_NAZVY) {
    const p = pruvodce(sCenou(nazev));
    assert.equal(p.m.sloupce.cenaZaKus, nazev, nazev);
    assert.match(p.chyby, /nevychází jako množství × cena\..*v měně USD/, nazev);
  }
});

test('R-52: i cena pod neobvyklým názvem slouží ke kontrole, ale částky se z ní nepočítají', () => {
  for (const nazev of JINE_NAZVY) {
    const p = pruvodce(sCenou(nazev));
    assert.match(p.chyby, /nevychází jako množství × cena\..*v měně USD/, nazev);
    const czk = pruvodce(sCenou(nazev), vJednoMene('CZK'));
    assert.deepEqual([czk.chyby, czk.dan], ['', 9300], nazev);
  }
});

test('R-52: matoucí sloupec vedle ceny (tržní cena, zůstatek, mezisoučet) u správného souboru otázku nevyvolá', () => {
  // „Market price“ se u dvou řádků náhodou shoduje s cenou; soubor je celý v měně ceny
  for (const navic of ['Market price', 'Current price', 'Balance', 'Running total']) {
    const text = radkySouboru(`Date,Type,Symbol,Quantity,Kurs,Currency,Total,${navic}`,
      '2025-01-05,Buy,A,10,100,USD,1000,100', '2025-01-06,Buy,B,10,200,USD,2000,200', '2025-01-07,Buy,C,10,300,USD,3000,900',
      '2025-01-08,Buy,D,10,400,USD,4000,100', '2025-01-09,Buy,E,10,500,USD,5000,100');
    assert.equal(pruvodce(text).otazka, null, navic);
  }
});

test('R-52: kontrola běží, i když uživatel cenu za kus zruší', () => {
  const p = pruvodce(sCenou('Price'), (m, t) => zmenSloupec(t, m, 'cenaZaKus', ''));
  assert.match(p.chyby, /v měně USD/);
});

// Očekávání změněné kvůli R-59: dřív tu bylo „žádná otázka“. Soubor má dvě měny a nic, čím by šla měna částky
// ověřit, takže se průvodce zeptá (pojistka neovereneMeny). Že se kurz nebo limitní cena nebere jako cena za kus
// (to by byla otázka s příkladem „10 × 24,3“), test hlídá dál.
test('R-52: kurz, limitní nebo tržní cena se jako cena za kus neberou; se dvěma měnami se průvodce zeptá bez příkladu', () => {
  for (const nazev of ['Exchange rate', 'Kurz ČNB', 'Stop price', 'Limit price', 'Market price', 'Fee rate', 'Balance', 'Kurz měny', 'Tax rate']) {
    const text = radkySouboru(`Date,Type,Symbol,Quantity,${nazev},Currency,Total`,
      '2025-01-05,Buy,CEZ,10,24.3,CZK,10000', '2025-01-10,Buy,AAPL,10,24.3,USD,2000', '2026-03-05,Sell,CEZ,10,20.7,CZK,50000', '2026-06-10,Sell,AAPL,10,21,USD,3000');
    const { otazka } = pruvodce(text);
    assert.deepEqual([otazka.bezCeny, otazka.radek], [{ sloupec: 'Currency', meny: ['CZK', 'USD'] }, undefined], nazev);
    assert.equal(pruvodce(text, potvrd()).chyby, '', nazev);
    // celé v korunách: není co ověřovat
    assert.equal(pruvodce(text.replace(/USD/g, 'CZK')).otazka, null, nazev);
  }
});

/* ---------- R-53: rada a částka v pencích ---------- */

const VSTUP_N = radkySouboru('Date,Type,Symbol,Quantity,Price,Currency,Total',
  '2025-01-05,Buy,CEZ,10,1000,CZK,10000', '2025-01-06,Buy,MSFT,100,200,USD,20000',
  '2025-02-03,Buy,KO,0.1,200,USD,21.50', '2025-03-03,Buy,KO,0.1,210,USD,22.50', '2025-04-03,Buy,KO,0.1,220,USD,23.50',
  '2026-03-02,Sell,CEZ,10,5000,CZK,50000', '2026-03-02,Sell,MSFT,100,250,USD,25000');

test('R-53: u malého rozdílu průvodce nenavádí na koruny (vstup N)', () => {
  // Od R-54 se u celého vstupu N neptá: velké obchody MSFT sedí přesně. Bez nich otázka zůstává.
  const p = pruvodce(VSTUP_N.split('\n').filter((r) => !r.includes('MSFT')).join('\n'));
  assert.doesNotMatch(p.html, /nejspíš CZK/);
  assert.match(p.html, /Rozdíl je malý.*poplatek v částce.*pak vyber „Ano, je“/);
  // (25 000 × 20,737 − 20 000 × 24,137 + 40 000) × 15 % = 11 353 Kč
  const ano = pruvodce(VSTUP_N);
  assert.deepEqual([ano.chyby, ano.dan], ['', 11353]);
});

test('R-53: kdo u vstupu N přesto vybere koruny, dostane další otázku', () => {
  const p = pruvodce(VSTUP_N, vJednoMene('CZK'));
  assert.match(p.chyby, /Částka ve sloupci „Total“ vypadá, že není v měně CZK/);
  assert.match(p.html, /sloupec „Currency“ u něj ale říká USD.*vyber u pole Měna protihodnoty sloupec „Currency“/);
});

test('R-53: kdo u vstupu G vybere koruny pro celý soubor, dostane otázku na částku v librách', () => {
  const p = pruvodce(VSTUP_G, vJednoMene('CZK'));
  assert.match(p.chyby, /vypadá, že není v měně CZK/);
  assert.match(p.html, /říká GBX\. Částka pak nejspíš není v měně CZK\. Jestli je v GBP, vyber u pole Měna protihodnoty sloupec „Currency“/);
});

test('R-53: u několikanásobného rozdílu rada na koruny zůstává a správná volba se neptá', () => {
  assert.match(pruvodce(sCenou('Price')).html, /nejspíš CZK, tam to vychází/);
  assert.deepEqual([pruvodce(sCenou('Price'), vJednoMene('CZK')).chyby], ['']);
});

const VSTUP_G = radkySouboru('Date,Type,Symbol,Quantity,Price,Currency,Total',
  '2025-01-05,Buy,CEZ,10,1000,CZK,10000', '2025-02-01,Buy,VOD,10000,80,GBX,8000',
  '2026-03-05,Sell,CEZ,10,5000,CZK,50000', '2026-06-10,Sell,VOD,10000,100,GBX,10000');

test('R-53: cena v pencích a částka v librách se spočítá správně a průvodce to řekne (vstup G)', () => {
  const p = pruvodce(VSTUP_G);
  // VOD: 10 000 GBP × 28,059 − 8 000 GBP × 30,095 = 39 830 Kč; ČEZ 40 000 Kč; × 15 % = 11 975 Kč
  assert.deepEqual([p.chyby, p.dan], ['', 11975]);
  assert.match(p.poznamky, /„GBX“ je setina měny GBP\..*částka už je v GBP, tu nedělíme/);
});

test('R-53: u pencí a liber rozhoduje řád, i když řádek na 5 % nevychází (poplatek v částce)', () => {
  // druhý nákup: 10 × 80 pencí = 8 GBP, ale zaplaceno 11 GBP i s poplatkem; částka se stem dělit nesmí
  const p = pruvodce(`${VSTUP_G}2025-02-01,Buy,VOD,10,80,GBX,11\n`);
  assert.equal(p.v.transakce.find((t) => t.mnozstvi === 10 && t.aktivum === 'VOD').protihodnota, 11);
});

test('R-53: částka v pencích se dál dělí stem', () => {
  const p = pruvodce(VSTUP_G.replace(',GBX,8000', ',GBX,800000').replace(',GBX,10000', ',GBX,1000000'));
  assert.deepEqual([p.chyby, p.dan], ['', 11975]);
  assert.match(p.poznamky, /Částky v ní dělíme stem/);
});
