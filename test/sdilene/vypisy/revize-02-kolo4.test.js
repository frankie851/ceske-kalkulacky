// Nálezy z kola 4 revize kroku 02 (docs/revize/02-revize.md): R-35 a R-41 (zbytky) a R-45. Každý test nese ID nálezu
// a začíná vstupem z revize, na kterém nástroj dřív počítal špatně. Data jsou vymyšlená, částky spočítané ručně.
// Test k R-44 (jeden záznam o stavu zákona) je v src/nastroje/co-se-mi-meni-2027/test/vyber.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, pripravMapovani, chybyMapovani, poznamkyMapovani, otazkaNaMenu, navrhniTyp } from '../../../src/js/vypisy/formaty.js';
import { STAV_VYPLNENO } from '../../../src/js/vypisy/navrh-sloupcu.js';
import { vychoziStav, spocitej } from '../../../src/js/vypisy/jadro.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { mapovaniHtml } from '../../../src/js/vypisy/vystup-import.js';
import { simulaceHtml } from '../../../src/nastroje/hlidac-casoveho-testu/vystup.js';
import { H, DANE, VYPISY, kurzy, cti, potvrdOtazkuVzdy } from './pomocnik.mjs';

const PRAVIDLA = JSON.parse(cti('src/nastroje/hlidac-casoveho-testu/rules.json'));
const KRYPTO = 'kryptoaktivum';
const CP = 'cenny-papir';
const radkySouboru = (...r) => `${r.join('\n')}\n`;
const holy = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

/** Načte soubory [název, text, mapování]; bez mapování čeká neznámý soubor v průvodci. */
function spocti(...soubory) {
  const stav = vychoziStav();
  for (const [nazev, text, mapovani] of soubory) stav.soubory.push({ nazev, vysledek: nactiSoubor({ nazev, text }, { mapovani }) });
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  return { v, stav, dan: vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }).vysledek.orientacniDan };
}
/** Průvodce: návrh s vybraným druhem a úpravou, texty, které brání načtení, a výsledek. */
function pruvodce(text, druh, uprav = () => {}) {
  const { tabulka, navrh: m, uvod } = pripravMapovani(text);
  m.pevne.druh = druh;
  uprav(m, tabulka);
  potvrdOtazkuVzdy(m, tabulka); // obecné potvrzení u cizí měny, viz pomocnik.mjs
  const html = mapovaniHtml({ nazev: 'x.csv', tabulka, navrh: m, uvod }, 0);
  return { tabulka, m, html, chyby: chybyMapovani(m, tabulka).join(' '), poznamky: poznamkyMapovani(m, tabulka).join(' '), ...spocti(['x.csv', text, m]) };
}
const duvody = (seznam) => seznam.map((x) => `${x.radek}: ${x.duvod}`).join(' | ');

/* ---------- R-35: simulace prodeje ví o souboru, který ještě není načtený ---------- */

const NAKUP_O = radkySouboru(H, '2025-02-01;nakup;krypto;BTC;1;1000000;CZK;;;;;A;');
const PRODEJ_O = radkySouboru('Kdy;Co;Mince;Kolik;Utrzeno', '2026-02-01;Prodej;BTC;0,05;100000');
const VSTUP_O = { aktivum: 'BTC', druh: KRYPTO, mnozstvi: 0.02, cenaZaKus: 2000000, datum: '2026-12-25' };
function simulace(...soubory) {
  const { v, stav } = spocti(...soubory);
  return simulaceHtml(VSTUP_O, { v, stav, dane: DANE, vypisy: VYPISY, pravidla: PRAVIDLA, dnes: '2026-12-25', zdanimTo: '../zdanim-to/' });
}

test('R-35: simulace s čekajícím souborem to řekne a osvobození neslibuje (vstup O)', () => {
  const s = holy(simulace(['nakupy.csv', NAKUP_O], ['prodeje.csv', PRODEJ_O]));
  assert.match(s, /bez souboru „prodeje\.csv“/);
  assert.match(s, /zatím 0 Kč orientační daň z tohoto prodeje\. Může vyjít víc i míň, protože nejsou načtené všechny soubory/);
  assert.match(s, /Podle načtených souborů se do limitu vejdeš\. S dalšími letošními prodeji to může vyjít jinak/);
  assert.doesNotMatch(s, /proto je prodej osvobozený celý|nevychází žádná daň|Čekáním nic neušetříš/);
});

test('R-35: po načtení druhého souboru simulace ukáže skutečnou daň a upozornění zmizí', () => {
  const { navrh } = pripravMapovani(PRODEJ_O);
  Object.assign(navrh.sloupce, { datum: 'Kdy', typ: 'Co', aktivum: 'Mince', mnozstvi: 'Kolik', protihodnota: 'Utrzeno' });
  Object.assign(navrh.pevne, { druh: KRYPTO, mena: 'CZK' });
  navrh.typy = { Prodej: 'prodej' };
  const s = holy(simulace(['nakupy.csv', NAKUP_O], ['prodeje.csv', PRODEJ_O, navrh]));
  // příjem 100 000 + 40 000 = 140 000 Kč je nad limitem 100 000 Kč, takže se zdaní oba letošní prodeje:
  // simulovaný (40 000 − 20 000) × 15 % = 3 000 Kč a dřívější, dosud osvobozený (100 000 − 50 000) × 15 % = 7 500 Kč
  assert.match(s, /10 500 Kč orientační daň z tohoto prodeje \(25\. 12\. 2026/);
  assert.match(s, /Tímhle prodejem překročíš roční limit/);
  assert.match(s, /před prodejem 100 000 Kč, po něm 140 000 Kč/);
  assert.doesNotMatch(s, /bez souboru|zatím/);
});

test('R-35: bez držených nákupů simulace na čekající soubor také upozorní', () => {
  assert.match(holy(simulace(['prodeje.csv', PRODEJ_O])), /bez souboru „prodeje\.csv“.*Až tu budou držené nákupy/);
});

/* ---------- R-41: ze dvou sloupců „Currency“ jde vybrat ten špatný ---------- */

const VSTUP_P = radkySouboru('Date,Type,Symbol,Quantity,Price,Currency,Total,Currency', '2025-01-10,Buy,AAPL,10,200,USD,48000,CZK', '2026-06-10,Sell,AAPL,10,300,USD,62000,CZK');

test('R-41: i po ruční volbě měny průvodce zkontroluje množství × cena (vstup P)', () => {
  const prvni = pruvodce(VSTUP_P, CP, (m) => { m.sloupce.mena = 'Currency'; });
  assert.match(prvni.chyby, /Částka ve sloupci „Total“ nevychází jako množství × cena\..*v měně USD/);
  assert.match(holy(prvni.html), /10 × 200 = 2 000, ale částka je 48 000.*Na stejném řádku je i CZK \(sloupec „Currency \(2\)“\)/);
  // Od R-61 se po výběru druhého sloupce průvodce znovu neptá: cena v dolarech a částka v korunách se liší o kurz.
  const druhy = pruvodce(VSTUP_P, CP, (m) => { m.sloupce.mena = 'Currency (2)'; });
  // prodej za 62 000 Kč se vejde do limitu 100 000 Kč (s dolary vycházela daň 19 705 Kč)
  assert.deepEqual([druhy.chyby, druhy.dan], ['', 0]);
});

test('R-41: potvrzení platí jen pro měnu, u které vzniklo', () => {
  // Druhá měna je tu euro: u podobného kurzu se průvodce ptá na oba sloupce (u korun se od R-61 ptá jen na ten špatný).
  const vEurech = VSTUP_P.replace('48000,CZK', '1860,EUR').replace('62000,CZK', '2790,EUR');
  const p = pruvodce(vEurech, CP, (m, t) => { m.sloupce.mena = 'Currency (2)'; m.menaPotvrzena = otazkaNaMenu(t, m).klic; m.sloupce.mena = 'Currency'; });
  assert.match(p.chyby, /v měně USD/);
});

test('R-41: nabídka sloupců s měnou ukazuje, jaká měna v nich je', () => {
  const { html } = pruvodce(VSTUP_P, CP);
  assert.match(html, /<option value="Currency"[^>]*>Currency – USD</);
  assert.match(html, /<option value="Currency \(2\)"[^>]*>Currency \(2\) – CZK</);
  assert.match(html, /<option value="Total"[^>]*>Total</, 'u sloupců bez měny se nic nepřidává');
});

test('R-41: když množství × cena sedí, průvodce se neptá ani u dvou sloupců s měnou', () => {
  const p = pruvodce(VSTUP_P.replace(/48000,CZK/, '2000,USD').replace(/62000,CZK/, '3000,USD'), CP, (m) => { m.sloupce.mena = 'Currency (2)'; });
  assert.equal(p.chyby, '');
});

/* ---------- R-45 a): zrušení je poznat jen z vyplněného pole ---------- */

const seSloupcem = (nazev, nakup, prodej) => radkySouboru(`Date,Type,Asset,Quantity,Total,Currency,${nazev}`, `2025-02-01,BUY,BTC,1,1000000,CZK,${nakup}`, `2026-02-01,SELL,BTC,1,2000000,CZK,${prodej}`);
const VSTUP_Q = seSloupcem('Canceled At', '', '2026-02-01 12:00');

test('R-45: zrušení jen s datem v „Canceled At“: průvodce se zeptá a bez odpovědi prodej nepočítá (vstup Q)', () => {
  const p = pruvodce(VSTUP_Q, KRYPTO);
  assert.equal(p.m.sloupce.stav, 'Canceled At');
  assert.deepEqual(p.m.stavy, { [STAV_VYPLNENO]: null, '': 'pocitat' });
  assert.match(p.chyby, /Urči, jestli se obchod provedl, když je ve sloupci „Canceled At“: vyplněné pole\./);
  assert.match(p.html, /Vyplněné pole \(třeba „2026-02-01 12:00“\) znamená/);
  assert.match(duvody(p.v.nerozpoznane), /^3: Ve sloupci „Canceled At“ je „2026-02-01 12:00“ a nejde poznat/);
  // neproběhl → nic se neprodalo, daň 0 Kč; řádek je mezi vynechanými
  const ne = pruvodce(VSTUP_Q, KRYPTO, (m) => { m.stavy[STAV_VYPLNENO] = 'nepocitat'; });
  assert.deepEqual([ne.chyby, ne.dan, ne.v.nerozpoznane.length], ['', 0, 0]);
  assert.match(ne.poznamky, /1 řádek neprovedl/);
  assert.match(duvody(ne.v.vynechane), /^3: Ve sloupci „Canceled At“ je „2026-02-01 12:00“: obchod se podle tvého nastavení neprovedl/);
  // proběhl → (2 000 000 − 1 000 000) × 15 % = 150 000 Kč
  const ano = pruvodce(VSTUP_Q, KRYPTO, (m) => { m.stavy[STAV_VYPLNENO] = 'pocitat'; });
  assert.deepEqual([ano.chyby, ano.dan], ['', 150000]);
});

test('R-45: důvod, české datum i množství zrušení mají jednu otázku; pomlčka a nula nic neznamenají', () => {
  for (const [nazev, prazdne, vyplnene] of [['Cancel reason', '', 'User requested it'], ['Zrušeno dne', '-', '01.02.2026'], ['Cancelled Qty', '0', '0.4'], ['Cancelled Qty', '0', '1'], ['Rejected at', 'N/A', '2026-02-01']]) {
    const p = pruvodce(seSloupcem(nazev, prazdne, vyplnene), KRYPTO);
    assert.deepEqual([p.m.sloupce.stav, p.m.stavy], [nazev, { [STAV_VYPLNENO]: null, '': 'pocitat' }], `${nazev}: ${vyplnene}`);
    assert.equal(p.v.nerozpoznane.length, 1);
  }
});

test('R-45: i 25 různých časů zrušení je jedna otázka a žádný řádek nezmizí', () => {
  const den = (i) => `2026-01-${String(i + 1).padStart(2, '0')}`;
  const prodeje = Array.from({ length: 25 }, (_, i) => `${den(i)},SELL,BTC,0.01,20000,CZK,${den(i)} 10:${String(i).padStart(2, '0')}`);
  const text = radkySouboru('Date,Type,Asset,Quantity,Total,Currency,Canceled At', '2025-01-01,BUY,BTC,1,1000000,CZK,', ...prodeje);
  const p = pruvodce(text, KRYPTO);
  assert.equal(p.html.match(/data-map-stav=/g).length, 2);
  assert.equal(p.v.nerozpoznane.length, 25);
  const ne = pruvodce(text, KRYPTO, (m) => { m.stavy[STAV_VYPLNENO] = 'nepocitat'; });
  assert.deepEqual([ne.chyby, ne.v.transakce.length, ne.v.vynechane.length], ['', 1, 25]);
});

test('R-45: vedle sloupce „Filled“ rozhoduje provedené množství', () => {
  const s = (filled) => radkySouboru('Date,Type,Asset,Amount,Filled,Total,Currency,Canceled At', '2025-02-01,BUY,BTC,1,1,1000000,CZK,', `2026-02-01,SELL,BTC,2,${filled},2000000,CZK,2026-02-01 10:00`);
  assert.equal(pruvodce(s(0), KRYPTO).m.stavy[STAV_VYPLNENO], 'nepocitat', 'neprovedlo se nic');
  assert.equal(pruvodce(s(1), KRYPTO).m.stavy[STAV_VYPLNENO], null, 'půlka se provedla: rozhodne uživatel');
  // zrušené množství vedle provedeného nic nového neříká: průvodce se neptá, počítá se provedený 1 BTC
  const p = pruvodce(s(1).replace('Canceled At', 'Cancelled Qty').replace('2026-02-01 10:00', '1'), KRYPTO);
  assert.deepEqual([p.chyby, p.dan], ['', 150000]);
});

test('R-45: vyplněné zrušení ve sloupci, který uživatel nepoužil, průvodce aspoň ohlásí', () => {
  const p = pruvodce(VSTUP_Q, KRYPTO, (m) => { m.sloupce.stav = null; m.stavy = {}; });
  assert.match(p.poznamky, /Sloupec „Canceled At“ je vyplněný i u řádků, které počítáme \(řádek 3\)/);
  const dva = radkySouboru('Date,Type,Asset,Quantity,Total,Currency,Status,Canceled At', '2025-02-01,BUY,BTC,1,1000000,CZK,FILLED,', '2026-02-01,SELL,BTC,1,2000000,CZK,CANCELED,2026-02-01 12:00');
  assert.doesNotMatch(pruvodce(dva, KRYPTO).poznamky, /Canceled At/, 'zrušený řádek už vynechal Status');
});

test('R-45: sloupce, které o zrušení nic neříkají, novou otázku nepřidají', () => {
  for (const [nazev, a, b] of [['Canceled At', '', ''], ['Canceled', 'No', 'No'], ['Expiration', '2027-01-01', '2027-02-01'], ['Time in force', 'GTC', 'GTC'], ['Cancelled Qty', '0', '0']]) {
    const p = pruvodce(seSloupcem(nazev, a, b), KRYPTO);
    assert.deepEqual([p.chyby, p.dan], ['', 150000], nazev);
  }
});

test('R-45: vzorová šablona se sloupcem „Canceled At“ jde do průvodce, s prázdným se načte rovnou', () => {
  const s = (kdy) => radkySouboru(`${H};Canceled At`, '2025-02-01;nakup;krypto;BTC;1;1000000;CZK;;;;;A;;', `2026-02-01;prodej;krypto;BTC;1;2000000;CZK;;;;;A;;${kdy}`);
  assert.equal(nactiSoubor({ nazev: 's.csv', text: s('2026-02-01 12:00') }).stav, 'mapovani');
  const prazdny = nactiSoubor({ nazev: 's.csv', text: s('') });
  assert.deepEqual([prazdny.stav, prazdny.transakce.length], ['hotovo', 2]);
});

test('R-45: poznámka, která začíná „Zrušeno“, řádek nezapočítá a řekne proč', () => {
  const p = pruvodce(seSloupcem('Info', '', 'Zrušeno klientem 1. 2.'), KRYPTO);
  assert.equal(p.dan, 0);
  assert.match(duvody(p.v.nerozpoznane), /^3: Ve sloupci „Info“ je „Zrušeno klientem 1\. 2\.“, takže se obchod nejspíš neprovedl/);
});

/* ---------- R-45 b): nepovedený nebo čekající pokyn v typu ---------- */

const VSTUP_R = radkySouboru('Date,Type,Asset,Quantity,Total,Currency', '2022-01-10,Failed buy,BTC,1,100000,CZK', '2025-02-01,Buy,BTC,1,1000000,CZK', '2026-02-01,Sell,BTC,1,2000000,CZK');

test('R-45: „Failed buy“ není nákup, průvodce se zeptá (vstup R)', () => {
  const p = pruvodce(VSTUP_R, KRYPTO);
  assert.equal(p.m.typy['Failed buy'], null);
  assert.match(p.chyby, /Urči, co znamená: „Failed buy“/);
  const s = pruvodce(VSTUP_R, KRYPTO, (m) => { m.typy['Failed buy'] = 'preskocit'; });
  // nákup 1. 2. 2025: (2 000 000 − 1 000 000) × 15 % = 150 000 Kč (dřív 0 Kč, protože „nákup“ 2022 prošel časovým testem)
  assert.deepEqual([s.chyby, s.dan], ['', 150000]);
  // ve vzorové šabloně je takový řádek mezi nerozpoznanými
  const sablona = nactiSoubor({ nazev: 's.csv', text: radkySouboru(H, '2022-01-10;Failed buy;krypto;BTC;1;100000;CZK;;;;;A;') });
  assert.match(duvody(sablona.nerozpoznane), /2: Neznámý typ „Failed buy“/);
});

test('R-45: které typy se nenavrhnou a které zůstávají', () => {
  for (const t of ['Failed buy', 'Declined purchase', 'Pending buy', 'Partial sell', 'Unsuccessful buy', 'Invalid sell', 'Uncompleted purchase', 'Failed deposit', 'Čekající nákup', 'Neúspěšný prodej', 'Nevyřízený nákup', 'Částečný prodej']) assert.equal(navrhniTyp(t), null, t);
  for (const [t, typ] of [['Market buy', 'nakup'], ['Limit sell', 'prodej'], ['Buy (completed)', 'nakup'], ['Recurring buy', 'nakup'], ['Nákup', 'nakup'], ['Prodej', 'prodej'], ['Deposit', 'vklad'], ['Staking reward', 'odmena']]) assert.equal(navrhniTyp(t), typ, t);
});
