// Nálezy z kola 5 revize kroku 02 (docs/revize/02-revize.md): R-49, R-50 a zbytky R-35 a R-45. R-49 má další testy
// v revize-02-kolo5.test.js. Každý test nese ID
// nálezu a začíná vstupem z revize, na kterém nástroj dřív počítal špatně. Data jsou vymyšlená, částky spočítané ručně.
// Test k R-44 (texty po vyhlášení zákona) je v src/nastroje/co-se-mi-meni-2027/test/vyber.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, pripravMapovani, chybyMapovani, poznamkyMapovani, otazkaNaMenu, navrhniTyp, zmenSloupec } from '../../../src/js/vypisy/formaty.js';
import { jeProvedene } from '../../../src/js/vypisy/navrh-sloupcu.js';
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

function spocti(...soubory) {
  const stav = vychoziStav();
  for (const [nazev, text, mapovani] of soubory) stav.soubory.push({ nazev, vysledek: nactiSoubor({ nazev, text }, { mapovani }) });
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  return { v, stav, dan: vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }).vysledek.orientacniDan };
}
function pruvodce(text, druh, uprav = () => {}) {
  const { tabulka, navrh: m, uvod } = pripravMapovani(text);
  m.pevne.druh = druh;
  uprav(m, tabulka);
  potvrdOtazkuVzdy(m, tabulka); // obecné potvrzení u cizí měny, viz pomocnik.mjs
  const html = holy(mapovaniHtml({ nazev: 'x.csv', tabulka, navrh: m, uvod }, 0));
  return { tabulka, m, html, chyby: chybyMapovani(m, tabulka).join(' '), poznamky: poznamkyMapovani(m, tabulka).join(' '), ...spocti(['x.csv', text, m]) };
}
const simulace = (vstup, { v, stav }) => holy(simulaceHtml(vstup, { v, stav, dane: DANE, vypisy: VYPISY, pravidla: PRAVIDLA, dnes: '2026-12-25', zdanimTo: '../zdanim-to/' }));

/* ---------- R-49: měna se posuzuje zvlášť, ne podle většiny řádků ---------- */

const NAKUPY_U = ['2025-01-05,Buy,CEZ,10,1000,CZK,10000', '2025-01-10,Buy,AAPL,10,200,USD,48000', '2025-01-20,Buy,KB,10,800,CZK,8000', '2026-03-05,Sell,CEZ,10,1100,CZK,11000'];
const HLAVICKA_T = 'Date,Type,Symbol,Quantity,Price,Currency,Total';
const VSTUP_T = radkySouboru(HLAVICKA_T, ...NAKUPY_U, '2026-06-10,Sell,AAPL,10,300,USD,62000');
const VSTUP_U = radkySouboru(HLAVICKA_T, ...NAKUPY_U);
/** V průvodci: Měna = „V souboru není“, celý soubor v korunách. */
const vsechnoKc = (m, t) => { zmenSloupec(t, m, 'mena', ''); m.pevne.mena = 'CZK'; };

test('R-49: dolarové obchody mezi korunovými, celkem vždy v korunách → průvodce se zeptá (vstup T)', () => {
  const p = pruvodce(VSTUP_T, CP);
  assert.match(p.chyby, /Částka ve sloupci „Total“ nevychází jako množství × cena\. .*opravdu v měně USD/);
  const o = otazkaNaMenu(p.tabulka, p.m);
  assert.deepEqual([o.radek, o.meny, o.sedi], [3, ['USD'], 'CZK']);
  assert.match(p.html, /Na řádku 3 je 10 × 200 = 2 000, ale částka je 48 000/);
  assert.match(p.html, /u všech řádků ve stejné měně \(nejspíš CZK, tam to vychází\), vyber u pole Měna protihodnoty „V souboru není“ a pod tím tu měnu\./);
});

test('R-49: rada z otázky funguje: celý soubor v korunách dá příjmy 73 000 Kč a daň 0 Kč', () => {
  const p = pruvodce(VSTUP_T, CP, vsechnoKc);
  assert.equal(p.chyby, '');
  assert.equal(p.poznamky, '');
  assert.equal(p.v.realizace.reduce((a, r) => a + r.prijemKc, 0), 73000);
  assert.equal(p.dan, 0);
});

test('R-49: simulace prodeje po stejné opravě: 22 950 Kč, ne 0 Kč (vstup U)', () => {
  assert.match(pruvodce(VSTUP_U, CP).chyby, /opravdu v měně USD/);
  // zisk Apple 200 000 − 48 000 = 152 000 a ČEZ 11 000 − 10 000 = 1 000; 15 % z 153 000 = 22 950
  const s = simulace({ aktivum: 'AAPL', druh: CP, mnozstvi: 10, cenaZaKus: 20000, datum: '2026-12-25' }, pruvodce(VSTUP_U, CP, vsechnoKc));
  assert.match(s, /22 950 Kč orientační daň z tohoto prodeje/);
});

test('R-49: dva sloupce „Currency“, většina obchodů v korunách a vybraný ten špatný', () => {
  const text = radkySouboru(`${HLAVICKA_T},Currency`, ...VSTUP_T.trim().split('\n').slice(1).map((r) => `${r},CZK`));
  const spatny = pruvodce(text, CP, (m, t) => zmenSloupec(t, m, 'mena', 'Currency'));
  assert.match(spatny.chyby, /opravdu v měně USD/);
  assert.match(spatny.html, /Na stejném řádku je i CZK \(sloupec „Currency \(2\)“\)/);
  const spravny = pruvodce(text, CP, (m, t) => zmenSloupec(t, m, 'mena', 'Currency (2)'));
  assert.equal(spravny.chyby, '');
  assert.equal(spravny.dan, 0);
});

test('R-49: víc měn, u kterých částka nevychází, je v otázce vyjmenovaných', () => {
  const p = pruvodce(radkySouboru(HLAVICKA_T, ...NAKUPY_U, '2025-04-01,Buy,SAP,2,100,EUR,5000'), CP);
  assert.match(p.chyby, /v měně USD, EUR/);
  assert.match(p.html, /opravdu v měnách USD a EUR\?/);
});

test('R-49: když to v každé měně vychází, průvodce se neptá', () => {
  for (const text of [VSTUP_U.replace('48000', '2000'), radkySouboru(HLAVICKA_T, ...NAKUPY_U.filter((r) => !r.includes('USD')))]) {
    const p = pruvodce(text, CP);
    assert.equal(p.chyby, '');
    assert.equal(p.poznamky, '');
  }
});

test('R-49: jediný nesedící řádek uvnitř jedné měny průvodce neschová (od R-55 se na něj ptá)', () => {
  const p = pruvodce(radkySouboru(HLAVICKA_T, ...NAKUPY_U.filter((r) => !r.includes('USD')), '2025-02-01,Buy,CEZ,1,1000,CZK,10000'), CP);
  assert.match(p.chyby, /Částka ve sloupci „Total“ na řádku 5 nevychází jako množství × cena/);
});

test('R-49: dividenda otázku na měnu nevyvolá, její částka se do daně z prodeje nepočítá', () => {
  const p = pruvodce(radkySouboru(HLAVICKA_T, ...NAKUPY_U.filter((r) => !r.includes('USD')), '2025-05-01,Dividend,AAPL,10,0.25,USD,60'), CP);
  assert.equal(p.chyby, '');
});

/* ---------- R-50: zrušený, ale zčásti provedený pokyn ---------- */

const zcasti = (sloupec) => radkySouboru(`Date,Type,Asset,Quantity,${sloupec},Total,Currency,Status`, '2025-02-01,BUY,BTC,1,1,1000000,CZK,FILLED', '2026-02-01,SELL,BTC,1,0.4,800000,CZK,CANCELED');

test('R-50: provedené množství se pozná i pod jiným názvem a na zrušený pokyn se průvodce zeptá', () => {
  for (const sloupec of ['Cum Filled Qty', 'Dealt Qty', 'Skutečně provedeno', 'cumExecQty', 'Cum Qty', 'Matched Qty', 'Filled']) {
    const p = pruvodce(zcasti(sloupec), KRYPTO);
    assert.equal(p.m.sloupce.mnozstvi, sloupec, sloupec);
    assert.match(p.chyby, /„CANCELED“/, sloupec);
    // příjem 800 000 za 0,4 BTC, náklad 0,4 × 1 000 000 → zisk 400 000, daň 60 000
    assert.equal(pruvodce(zcasti(sloupec), KRYPTO, (m) => { m.stavy.CANCELED = 'pocitat'; }).dan, 60000, sloupec);
  }
});

test('R-50: číslo v jakémkoli sloupci o provedení stačí, aby se zrušený pokyn nevynechal bez otázky', () => {
  for (const sloupec of ['Dealt Amount', 'Executed Value', 'Filled %', 'Avg Executed Price']) {
    const p = pruvodce(zcasti(sloupec), KRYPTO);
    assert.equal(p.m.sloupce.mnozstvi, 'Quantity', sloupec);
    assert.equal(p.m.stavy.CANCELED, null, sloupec);
    assert.match(p.chyby, /„CANCELED“/, sloupec);
  }
});

test('R-50: zrušený pokyn, ze kterého se neprovedlo nic, se vynechá bez otázky', () => {
  for (const sloupec of ['Cum Filled Qty', 'Dealt Qty', 'Dealt Amount']) {
    const p = pruvodce(zcasti(sloupec).replace(',0.4,', ',0,'), KRYPTO);
    assert.equal(p.chyby, '', sloupec);
    assert.equal(p.v.vynechane.length, 1, sloupec);
  }
});

test('R-50: průběžný součet u jednotlivých provedení se za množství nebere', () => {
  // tři provedení jednoho pokynu po 1, 2 a 1 kusu; průběžný součet je 1, 3 a 4
  const p = pruvodce(radkySouboru('Date,Type,Asset,Quantity,Cum Qty,Total,Currency', '2025-02-01,BUY,BTC,1,1,100,CZK', '2025-02-01,BUY,BTC,2,3,200,CZK', '2025-02-01,BUY,BTC,1,4,100,CZK'), KRYPTO);
  assert.equal(p.m.sloupce.mnozstvi, 'Quantity');
  assert.equal(p.v.transakce.reduce((a, t) => a + t.mnozstvi, 0), 4);
});

test('R-50: ručně vybrané množství celého pokynu se nezapočítá, když se provedla jen část', () => {
  const p = pruvodce(zcasti('Dealt Qty'), KRYPTO, (m, t) => { zmenSloupec(t, m, 'mnozstvi', 'Quantity'); m.stavy.CANCELED = 'pocitat'; });
  assert.match(p.v.nerozpoznane.map((x) => x.duvod).join(' '), /Ve sloupci „Dealt Qty“ je „0\.4“, takže se z množství „1“ provedla jen část/);
  assert.equal(p.v.realizace.length, 0);
});

test('R-49 a R-50: dolarový pokyn provedený z půlky s částkou za celý pokyn se ani po potvrzení měny nezapočítá dvakrát', () => {
  const text = radkySouboru('Date,Type,Symbol,Quantity,Filled,Price,Currency,Total', '2025-01-05,Buy,CEZ,10,10,1000,CZK,10000', '2025-01-06,Buy,KB,10,10,800,CZK,8000', '2025-01-10,Buy,AAPL,10,5,200,USD,2000');
  const p = pruvodce(text, CP, (m, t) => { m.menaPotvrzena = otazkaNaMenu(t, m).klic; });
  assert.equal(p.chyby, '');
  assert.deepEqual(p.v.transakce.map((t) => t.aktivum), ['CEZ', 'KB']);
  assert.match(p.v.nerozpoznane[0].duvod, /Částka je nejspíš za celý pokyn, ne za provedenou část/);
});

test('R-50: procento provedení ani cena provedení nejsou množství', () => {
  assert.deepEqual(['Filled %', 'Filled Percent', 'Filled Price', 'Executed At', 'Traded Amount'].filter(jeProvedene), []);
  assert.deepEqual(['Filled', 'Executed Qty', 'Dealt Qty', 'cumExecQty', 'Skutečně provedeno'].filter((n) => !jeProvedene(n)), []);
});

/* ---------- R-45: vlastní sloupec „proběhlo / neproběhlo“ a další názvy typů ---------- */

const seSloupcem = (nazev, ano, ne) => radkySouboru(`Date,Type,Asset,Quantity,Total,Currency,${nazev}`, `2025-02-01,BUY,BTC,1,1000000,CZK,${ano}`, `2026-02-01,SELL,BTC,1,2000000,CZK,${ne}`);
const ANO_NE = [['Provedeno', 'Ano', 'Ne'], ['isCanceled', 'false', 'true'], ['Success', 'true', 'false'], ['Refunded', 'No', 'Yes'], ['Result', 'Success', 'Error'],
  ['Výsledek', 'Proběhl', 'Neproběhl'], ['Completed', 'Yes', 'No'], ['Not executed', 'No', 'Yes'], ['Result', 'OK', 'Timeout']];

test('R-45: neprovedený prodej se pozná i z vlastního sloupce „Provedeno“, „isCanceled“ nebo „Success“', () => {
  for (const [nazev, ano, ne] of ANO_NE) {
    const p = pruvodce(seSloupcem(nazev, ano, ne), KRYPTO);
    assert.equal(p.m.sloupce.stav, nazev, nazev);
    assert.deepEqual([p.m.stavy[ano], p.m.stavy[ne]], ['pocitat', 'nepocitat'], nazev);
    assert.match(p.poznamky, /se 1 řádek neprovedl\. Nezapočítáme ho/, nazev);
    assert.equal(p.dan, 0, nazev);
  }
});

test('R-45: totéž platí pro soubor podle vzorové šablony', () => {
  for (const [nazev, ano, ne] of ANO_NE) {
    const text = radkySouboru(`${H};${nazev}`, `2025-02-01;nakup;krypto;BTC;1;1000000;CZK;;;;;A;;${ano}`, `2026-02-01;prodej;krypto;BTC;1;2000000;CZK;;;;;A;;${ne}`);
    const { v, dan } = spocti(['sablona.csv', text]);
    assert.equal(v.vynechane.length, 1, nazev);
    assert.equal(dan, 0, nazev);
  }
});

test('R-45: „Obchod neproběhl“ v poznámce řádek nezapočítá a řekne proč', () => {
  for (const text of ['Obchod neproběhl', 'Nákup se nepovedl', 'Order timed out']) {
    const p = pruvodce(seSloupcem('Poznámka', 'v pořádku', text), KRYPTO);
    assert.equal(p.dan, 0, text);
    assert.match(p.v.nerozpoznane.map((x) => x.duvod).join(' '), /obchod nejspíš neprovedl/, text);
  }
});

test('R-45: „Provedeno“ jako množství, datum nebo samé Ano další otázku nepřidá', () => {
  for (const [ano, ne] of [['1', '1'], ['2025-02-01', '2026-02-01'], ['Ano', 'Ano']]) {
    const p = pruvodce(seSloupcem('Provedeno', ano, ne), KRYPTO);
    assert.equal(p.chyby, '', ano);
    assert.equal(p.dan, 150000, ano);
  }
  assert.equal(pruvodce(seSloupcem('Provedeno', '1', '0'), KRYPTO).dan, 0);
});

test('R-45: nepovedený nákup podle typu se nepočítá sám, běžné názvy se poznají dál', () => {
  for (const typ of ['Nepovedený nákup', 'Nákup neproběhl', 'Neuskutečněný nákup', 'Buy denied', 'Buy timeout', 'Buy (open)']) assert.equal(navrhniTyp(typ), null, typ);
  for (const typ of ['Buy', 'Market Buy', 'Nákup', 'Net buy', 'Netto nákup', 'Nejlepší nákup', 'New buy', 'NEXO buy', 'NEAR buy', 'Buy to open']) assert.equal(navrhniTyp(typ), 'nakup', typ);
  // nákup z roku 2022 se nepovedl, bez něj je prodej do tří let: zisk 1 000 000, daň 150 000
  const text = radkySouboru('Date,Type,Asset,Quantity,Total,Currency', '2022-02-01,Nepovedený nákup,BTC,1,500000,CZK', '2025-02-01,Nákup,BTC,1,1000000,CZK', '2026-02-01,Prodej,BTC,1,2000000,CZK');
  assert.match(pruvodce(text, KRYPTO).chyby, /Urči, co znamená: „Nepovedený nákup“/);
  assert.equal(pruvodce(text, KRYPTO, (m) => { m.typy['Nepovedený nákup'] = 'preskocit'; }).dan, 150000);
});

test('R-45: průvodce vždy připomene zkontrolovat zrušené a nepovedené pokyny', () => {
  for (const text of [VSTUP_T, seSloupcem('Provedeno', 'Ano', 'Ne'), radkySouboru('A,B,C', '1,2,3')]) {
    assert.match(pruvodce(text, KRYPTO).html, /Zkontroluj, že v souboru nejsou zrušené nebo nepovedené pokyny\./);
  }
});

/* ---------- R-35: v simulaci s čekajícím souborem není nic konečné ---------- */

test('R-35: dokud soubor čeká, simulace neuvádí nejvyšší daň a úsporu označí „zatím“', () => {
  const nakup = radkySouboru(H, '2024-06-01;nakup;krypto;BTC;1;1000000;CZK;;;;;A;');
  const ceka = radkySouboru('Kdy;Co;Mince;Kolik;Utrzeno', '2026-02-01;Prodej;BTC;0,05;100000');
  const vstup = { aktivum: 'BTC', druh: KRYPTO, mnozstvi: 0.5, cenaZaKus: 2000000, datum: '2026-12-25' };
  const cekajici = simulace(vstup, spocti(['nakupy.csv', nakup], ['prodeje.csv', ceka]));
  assert.doesNotMatch(cekajici, /nejvýš/);
  assert.match(cekajici, /Počítáme základní sazbou 15/);
  // příjem 1 000 000, náklad 500 000 → daň 75 000; po třech letech 0, úspora 75 000
  assert.match(cekajici, /zatím 0 Kč zatím 75 000 Kč/);
  const hotova = simulace(vstup, spocti(['nakupy.csv', nakup]));
  assert.match(hotova, /byla by daň nejvýš 115 000 Kč/);
  assert.doesNotMatch(hotova, /zatím/);
});
