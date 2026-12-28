// Nálezy ze třetího kola revize kroku 02 (docs/revize/02-revize.md, R-33 až R-40). Každý test nese ID nálezu
// a používá vstup z revize (J až N), na kterém nástroj počítal špatně. Data jsou vymyšlená.
// Očekávané výsledky jsou spočítané ručně a postup je u každého vstupu v komentáři.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, chybyMapovani, poznamkyMapovani, pripravMapovani, navrhniTyp, navrhniStav, otazkaNaPoplatek } from '../../../src/js/vypisy/formaty.js';
import { novaTransakce, jePence } from '../../../src/js/vypisy/transakce.js';
import { vychoziStav, spocitej, pripravKurzy } from '../../../src/js/vypisy/jadro.js';
import { vytvorKurzy, muzeBytNovejsiKurz } from '../../../src/js/vypisy/kurzy.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { kontrolaHtml, mapovaniHtml, bezSouboruText } from '../../../src/js/vypisy/vystup-import.js';
import { hlavaZrcadla, vystupA } from '../../../src/nastroje/dac8-zrcadlo/vystup.js';
import { vysledekHlidace, limityHtml } from '../../../src/nastroje/hlidac-casoveho-testu/vystup.js';
import { H, DANE, VYPISY, kurzy, cti } from './pomocnik.mjs';

const DAC8 = JSON.parse(cti('src/nastroje/dac8-zrcadlo/rules.json'));
const HLIDAC = JSON.parse(cti('src/nastroje/hlidac-casoveho-testu/rules.json'));

/** Stav stránky z několika souborů: [název, text, potvrzené mapování | undefined]. */
function stavZe(souboru) {
  const s = vychoziStav();
  for (const [nazev, text, mapovani] of souboru) s.soubory.push({ nazev, vysledek: nactiSoubor({ nazev, text }, { mapovani }) });
  return s;
}
/** Načte jeden soubor (s potvrzeným mapováním, když je) a spočítá rok 2026. */
function spocti(text, mapovani, prostredi = { kurzy, vypisy: VYPISY }) {
  const s = stavZe([['vypis.csv', text, mapovani]]);
  const v = spocitej(s, prostredi);
  return { s, vysledek: s.soubory[0].vysledek, v, r: vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }) };
}
/** Návrh mapování s úpravami, jak by je udělal uživatel v průvodci. */
function navrh(text, upravy = {}) {
  const p = pripravMapovani(text);
  const { sloupce, pevne, typy, stavy, ...ostatni } = upravy;
  Object.assign(p.navrh.sloupce, sloupce);
  Object.assign(p.navrh.pevne, pevne);
  if (typy) p.navrh.typy = typy;
  if (stavy) Object.assign(p.navrh.stavy, stavy);
  Object.assign(p.navrh, ostatni);
  return p;
}
const obchody = (v) => v.transakce.map((t) => [t.typ, t.mnozstvi, t.protihodnota, t.mena]);

/* ---------- R-33: zrušený pokyn není obchod ---------- */

// Vstup J: nákup 1 BTC za 1 000 000 Kč se provedl, prodej za 2 000 000 Kč je ve výpisu jako zrušený pokyn.
// Nic se neprodalo: žádný příjem, daň 0 Kč. Před opravou vyšel zisk 1 000 000 Kč a daň 150 000 Kč.
const J = `Date,Asset,Type,Quantity,Total,Currency,Status
2025-02-01,BTC,BUY,1,1000000,CZK,FILLED
2026-02-01,BTC,SELL,1,2000000,CZK,CANCELED
`;

test('R-33: vstup J: zrušený prodej se nepočítá, daň je 0 Kč a řádek je mezi vynechanými', () => {
  const p = navrh(J, { pevne: { druh: 'kryptoaktivum' } });
  assert.equal(p.navrh.sloupce.stav, 'Status');
  assert.deepEqual(p.navrh.stavy, { FILLED: 'plati', CANCELED: 'neplati' });
  assert.deepEqual(chybyMapovani(p.navrh, p.tabulka), []);
  assert.match(poznamkyMapovani(p.navrh, p.tabulka).join(' '), /Řádky se stavem „CANCELED“ nepočítáme/);
  const { vysledek, v, r, s } = spocti(J, p.navrh);
  assert.deepEqual(obchody(v), [['nakup', 1, 1000000, 'CZK']]);
  assert.deepEqual(vysledek.vynechane.map((x) => [x.radek, x.duvod]), [[3, 'Stav „CANCELED“: pokyn se neprovedl, proto ho nepočítáme.']]);
  assert.equal(vysledek.radku, 2, 'žádný řádek nezmizel: 1 transakce + 1 vynechaný');
  assert.equal(r.vysledek.orientacniDan, 0);
  assert.equal(v.realizace.length, 0);
  assert.equal(hlavaZrcadla(ctx(s, v), 2026).nadpis, 'Za rok 2026 a pozdější tu nic k hlášení není');
});

test('R-33: totéž s českým stavem „Zrušeno“ a „Provedeno“', () => {
  const text = J.replace('FILLED', 'Provedeno').replace('CANCELED', 'Zrušeno');
  const p = navrh(text, { pevne: { druh: 'kryptoaktivum' } });
  assert.deepEqual(p.navrh.stavy, { Provedeno: 'plati', 'Zrušeno': 'neplati' });
  assert.equal(spocti(text, p.navrh).r.vysledek.orientacniDan, 0);
});

// Opačný případ: zrušený nákup z roku 2022 by se vzal jako nejstarší a skutečný prodej by vyšel po časovém testu
// (0 Kč). Správně se prodává kus koupený 1. 2. 2025: držba rok, zisk 2 000 000 − 1 000 000 = 1 000 000 Kč, daň 150 000 Kč.
test('R-33: zrušený starý nákup neudělá z prodeje osvobozený prodej (daň 150 000 Kč, ne 0 Kč)', () => {
  const text = `Date,Asset,Type,Quantity,Total,Currency,Status
2022-01-10,BTC,BUY,1,500000,CZK,CANCELED
2025-02-01,BTC,BUY,1,1000000,CZK,FILLED
2026-02-01,BTC,SELL,1,2000000,CZK,FILLED
`;
  const p = navrh(text, { pevne: { druh: 'kryptoaktivum' } });
  const { v, r } = spocti(text, p.navrh);
  assert.deepEqual(obchody(v), [['nakup', 1, 1000000, 'CZK'], ['prodej', 1, 2000000, 'CZK']]);
  assert.equal(r.vysledek.zdanitelnyRozdil, 1000000);
  assert.equal(r.vysledek.orientacniDan, 150000);
});

test('R-33: stav pokynu se pozná i ve sloupci s neznámým názvem a slova se čtou podle významu', () => {
  const p = navrh(J.replace('Status', 'Vyřízení'), { pevne: { druh: 'kryptoaktivum' } });
  assert.equal(p.navrh.sloupce.stav, 'Vyřízení');
  const stavy = Object.fromEntries(['FILLED', 'Filled', 'Executed', 'Completed', 'closed', 'Provedeno', 'Dokončeno', 'Vyřízeno',
    'CANCELED', 'Cancelled', 'Zrušeno', 'Rejected', 'Expired', 'Odmítnuto', 'Pending', 'open', 'Čeká', 'Storno',
    'Partially Filled', 'Částečně provedeno', 'xyz'].map((h) => [h, navrhniStav(h)]));
  assert.deepEqual(stavy, {
    FILLED: 'plati', Filled: 'plati', Executed: 'plati', Completed: 'plati', closed: 'plati', Provedeno: 'plati', 'Dokončeno': 'plati', 'Vyřízeno': 'plati',
    CANCELED: 'neplati', Cancelled: 'neplati', 'Zrušeno': 'neplati', Rejected: 'neplati', Expired: 'neplati', 'Odmítnuto': 'neplati', Pending: 'neplati', open: 'neplati', 'Čeká': 'neplati', Storno: 'neplati',
    'Partially Filled': null, 'Částečně provedeno': null, xyz: null,
  });
});

// Výpis má zadané množství („Amount“) i provedené („Filled“). Počítá se s provedeným. Částečně provedený pokyn
// nástroj sám nerozhodne: 0,5 BTC z 1 BTC se prodalo za 1 000 000 Kč, nákupní cena poloviny je 500 000 Kč,
// zisk 500 000 Kč, daň 15 % = 75 000 Kč.
test('R-33: provedené množství má přednost před zadaným; na částečně provedený pokyn se průvodce zeptá', () => {
  const text = `Date,Coin,Side,Amount,Filled,Total,Status
2025-02-01,BTC,BUY,1,1,1000000,Filled
2026-02-01,BTC,SELL,1,0,0,Canceled
2026-03-01,BTC,SELL,1,0.5,1000000,Partially Filled
`;
  const p = navrh(text, { pevne: { druh: 'kryptoaktivum', mena: 'CZK' } });
  assert.equal(p.navrh.sloupce.mnozstvi, 'Filled');
  assert.match(chybyMapovani(p.navrh, p.tabulka).join(' '), /Urči, jestli se mají počítat řádky se stavem „Partially Filled“\./);
  assert.match(mapovaniHtml({ nazev: 'f.csv', ...p }, 0), /data-akce="pouzit-mapovani" data-i="0" disabled/);
  // Bez odpovědi se řádek nesmí započítat ani zmizet
  assert.deepEqual(spocti(text, p.navrh).vysledek.nerozpoznane.map((x) => x.duvod), ['U stavu „Partially Filled“ nevíme, jestli se pokyn provedl.']);
  p.navrh.stavy['Partially Filled'] = 'plati';
  assert.deepEqual(chybyMapovani(p.navrh, p.tabulka), []);
  const { v, r } = spocti(text, p.navrh);
  assert.deepEqual(obchody(v), [['nakup', 1, 1000000, 'CZK'], ['prodej', 0.5, 1000000, 'CZK']]);
  assert.equal(r.vysledek.zdanitelnyRozdil, 500000);
  assert.equal(r.vysledek.orientacniDan, 75000);
});

test('R-33: vzorová šablona s přidaným sloupcem „Status“: zrušený řádek se nepočítá, nejasný stav pošle soubor do průvodce', () => {
  const sablona = (stav) => `${H};Status\n2025-02-01;nakup;krypto;BTC;1;1000000;CZK;;;;;A;;Provedeno\n2026-02-01;prodej;krypto;BTC;1;2000000;CZK;;;;;A;;${stav}\n`;
  const zruseny = nactiSoubor({ nazev: 's.csv', text: sablona('Zrušeno') });
  assert.equal(zruseny.stav, 'hotovo');
  assert.deepEqual(zruseny.transakce.map((t) => t.typ), ['nakup']);
  assert.equal(zruseny.vynechane.length, 1);
  assert.equal(nactiSoubor({ nazev: 's.csv', text: sablona('Částečně') }).stav, 'mapovani');
});

/* ---------- R-34: odkoupení je prodej ---------- */

// Vstup K: nákup 1 000 podílových listů za 1 000 000 Kč (10. 1. 2025), odkoupení fondem za 2 000 000 Kč (10. 6. 2026).
// Držba rok a půl, příjem nad limitem 100 000 Kč: zisk 1 000 000 Kč, daň 15 % = 150 000 Kč. Před opravou 0 Kč.
const K = `Datum;Typ;Aktivum;Množství;Celkem;Měna
10.01.2025;Nákup;FOND1;1000;1000000;CZK
10.06.2026;Odkoupení;FOND1;1000;2000000;CZK
`;

test('R-34: vstup K: „Odkoupení“ je prodej, daň 150 000 Kč', () => {
  const p = navrh(K, { pevne: { druh: 'cenny-papir' } });
  assert.deepEqual(p.navrh.typy, { 'Nákup': 'nakup', 'Odkoupení': 'prodej' });
  assert.deepEqual(chybyMapovani(p.navrh, p.tabulka), []);
  const { v, r } = spocti(K, p.navrh);
  assert.deepEqual(obchody(v), [['nakup', 1000, 1000000, 'CZK'], ['prodej', 1000, 2000000, 'CZK']]);
  assert.equal(r.vysledek.zdanitelnyRozdil, 1000000);
  assert.equal(r.vysledek.orientacniDan, 150000);
});

test('R-34: slova pro odkup jsou prodej; storno a zrušení se neodhadují', () => {
  for (const h of ['Odkoupení', 'Zpětné odkoupení', 'Odkoupeno', 'Odkup', 'Zpětný odkup', 'Buyback', 'Buy back', 'Redemption']) assert.equal(navrhniTyp(h), 'prodej', h);
  for (const h of ['Cancel Buy', 'Nákup - storno', 'Storno prodeje', 'Zrušení nákupu', 'Sell cancelled', 'Refund', 'Oprava nákupu']) assert.equal(navrhniTyp(h), null, h);
  for (const [h, typ] of [['Nákup', 'nakup'], ['Koupě', 'nakup'], ['Buy', 'nakup'], ['Market buy', 'nakup'], ['Prodej', 'prodej'], ['Sell', 'prodej'], ['Limit sell', 'prodej']]) assert.equal(navrhniTyp(h), typ, h);
});

test('R-34: soubor ve vzorové šabloně se slovem „Odkoupení“ se načte jako prodej; „Nákup - storno“ se nenačte jako nákup', () => {
  const s = (typ) => nactiSoubor({ nazev: 's.csv', text: `${H}\n2025-01-10;Nákup;cenný papír;FOND1;1000;1000000;CZK;;;;;A;\n2026-06-10;${typ};cenný papír;FOND1;1000;2000000;CZK;;;;;A;\n` });
  assert.deepEqual(s('Odkoupení').transakce.map((t) => t.typ), ['nakup', 'prodej']);
  const storno = s('Nákup - storno');
  assert.deepEqual(storno.transakce.map((t) => t.typ), ['nakup']);
  assert.deepEqual(storno.nerozpoznane.map((x) => x.duvod), ['Neznámý typ „Nákup - storno“.']);
  // v průvodci se na takové slovo zeptá
  const p = navrh(K.replace('Odkoupení', 'Cancel Buy'), { pevne: { druh: 'cenny-papir' } });
  assert.match(chybyMapovani(p.navrh, p.tabulka).join(' '), /Urči, co znamená: „Cancel Buy“\./);
});

/* ---------- R-35: soubor, který čeká na určení sloupců ---------- */

// Vstup L: první soubor (šablona) se načte hned, druhý má neznámé sloupce a čeká v průvodci. Prodej za
// 2 000 000 Kč je v tom druhém, takže výsledek bez něj není „vše přečteno“ ani „nic k hlášení“.
const L1 = `${H}\n2025-02-01;nakup;krypto;BTC;1;1000000;CZK;;;;;A;\n`;
const L2 = 'Kdy;Co;Mince;Kolik;Utrzeno\n2026-02-01;Prodej;BTC;1;2000000\n';
const ctx = (s, v) => ({ v, stav: s, dane: DANE, vypisy: VYPISY, pravidla: DAC8, stavZakona: { stav: 'navrh', prvniObdobi: 2026 }, ukazka: false, dnes: '2026-12-25', zdanimTo: '../zdanim-to/' });

test('R-35: vstup L: dokud druhý soubor čeká, stránka netvrdí, že je všechno přečtené', () => {
  const s = stavZe([['a.csv', L1], ['b.csv', L2]]);
  assert.equal(s.soubory[1].vysledek.stav, 'mapovani');
  const v = spocitej(s, { kurzy, vypisy: VYPISY });
  const kontrola = kontrolaHtml(v, s, { vypisy: VYPISY });
  assert.doesNotMatch(kontrola, /Všechny řádky se podařilo přečíst/);
  assert.match(kontrola, /Neúplné\..*Výsledek je zatím bez souboru „b\.csv“\. Ještě není načtený/);
  assert.equal(bezSouboruText(v), 'Výsledek je zatím bez souboru „b.csv“. Ještě není načtený: nejdřív urči, co je který sloupec.');
});

test('R-35: DAC8 zrcadlo i Hlídač to řeknou u výsledku a ve spodní liště', () => {
  const s = stavZe([['a.csv', L1], ['b.csv', L2]]);
  const v = spocitej(s, { kurzy, vypisy: VYPISY });
  const zrcadlo = hlavaZrcadla(ctx(s, v), 2026);
  assert.equal(zrcadlo.nadpis, 'Výsledek ještě není úplný');
  assert.match(zrcadlo.vysvetleni, /^Výsledek je zatím bez souboru „b\.csv“/);
  assert.equal(zrcadlo.lista.popis, 'Neúplné: soubor čeká');
  assert.match(vystupA(ctx(s, v), 2026), /Výsledek je zatím bez souboru „b\.csv“/);
  const hlidac = vysledekHlidace({ ...ctx(s, v), pravidla: HLIDAC });
  assert.match(hlidac.vysvetleni, /^Výsledek je zatím bez souboru „b\.csv“/);
  assert.equal(hlidac.lista.popis, 'Neúplné: soubor čeká');
  assert.match(limityHtml({ ...ctx(s, v), pravidla: HLIDAC }), /Výsledek je zatím bez souboru „b\.csv“[\s\S]*nenašli žádný prodej/);
});

test('R-35: když nic nečeká, zelená hláška zůstává; po potvrzení sloupců se prodej započítá', () => {
  const jen = stavZe([['a.csv', L1]]);
  const v1 = spocitej(jen, { kurzy, vypisy: VYPISY });
  assert.match(kontrolaHtml(v1, jen, { vypisy: VYPISY }), /Všechny řádky se podařilo přečíst/);
  assert.equal(bezSouboruText(v1), '');
  assert.notEqual(hlavaZrcadla(ctx(jen, v1), 2026).lista.popis, 'Neúplné: soubor čeká');
  // Druhý soubor po potvrzení: prodej 1 BTC za 2 000 000 Kč, zisk 1 000 000 Kč, daň 150 000 Kč
  const p = navrh(L2, { sloupce: { datum: 'Kdy', typ: 'Co', aktivum: 'Mince', mnozstvi: 'Kolik', protihodnota: 'Utrzeno' }, typy: { Prodej: 'prodej' }, pevne: { druh: 'kryptoaktivum', mena: 'CZK' }, typPotvrzen: 'Co' });
  assert.deepEqual(chybyMapovani(p.navrh, p.tabulka), []);
  const oba = stavZe([['a.csv', L1], ['b.csv', L2, p.navrh]]);
  const v2 = spocitej(oba, { kurzy, vypisy: VYPISY });
  assert.equal(vyhodnotRok(v2.realizace, 2026, DANE, { emt: v2.emt }).vysledek.orientacniDan, 150000);
  assert.equal(hlavaZrcadla(ctx(oba, v2), 2026).lista.popis, 'úřad uvidí za rok 2026');
});

/* ---------- R-36: měna celkové částky ---------- */

// Vstup M: cena za kus je v dolarech, celková částka v korunách. Nákup 10 akcií za 48 000 Kč, prodej za 62 000 Kč.
// Příjem 62 000 Kč je pod limitem 100 000 Kč: daň 0 Kč. Před opravou se částky vzaly jako dolary a vyšlo 19 705 Kč.
const M = `Date,Type,Symbol,Quantity,Price,Price Currency,Total,Total Currency
2025-01-10,Buy,AAPL,10,200,USD,48000,CZK
2026-06-10,Sell,AAPL,10,300,USD,62000,CZK
`;

test('R-36: vstup M: k celkové částce patří „Total Currency“, příjem 62 000 Kč a daň 0 Kč', () => {
  const p = navrh(M, { pevne: { druh: 'cenny-papir' } });
  assert.equal(p.navrh.sloupce.protihodnota, 'Total');
  assert.equal(p.navrh.sloupce.mena, 'Total Currency');
  assert.deepEqual(chybyMapovani(p.navrh, p.tabulka), []);
  const { v, r } = spocti(M, p.navrh);
  assert.deepEqual(obchody(v), [['nakup', 10, 48000, 'CZK'], ['prodej', 10, 62000, 'CZK']]);
  assert.equal(v.ocenene.find((t) => t.typ === 'prodej').hodnotaKc, 62000);
  assert.equal(r.vysledek.orientacniDan, 0);
});

test('R-36: různé zápisy měny k částce; když to z názvů nejde poznat, průvodce nic nepředvybere a zeptá se', () => {
  const mena = (hlavicka, radek) => navrh(`${hlavicka}\n${radek}\n`).navrh.sloupce.mena;
  assert.equal(mena('Date,Type,Symbol,Quantity,Price,Currency (Price),Total,Currency (Total)', '2025-01-10,Buy,AAPL,10,200,USD,48000,CZK'), 'Currency (Total)');
  assert.equal(mena('Datum;Typ;Aktivum;Množství;Cena;Měna ceny;Celkem;Měna celkem', '10.01.2025;Nákup;AAPL;10;200;USD;48000;CZK'), 'Měna celkem');
  assert.equal(mena('Date,Type,Symbol,Quantity,Total,Currency', '2025-01-10,Buy,AAPL,10,48000,CZK'), 'Currency');
  assert.equal(mena('Date,Type,Symbol,Quantity,Price,Price Currency', '2025-01-10,Buy,AAPL,10,200,USD'), 'Price Currency');
  assert.equal(mena('Date,Type,Symbol,Quantity,Price,Price Currency,Total,Currency', '2025-01-10,Buy,AAPL,10,200,USD,48000,CZK'), 'Currency');
  // Celková částka, ale měna jen u ceny: jestli je částka ve stejné měně, nevíme
  const p1 = navrh('Date,Type,Symbol,Quantity,Price,Price Currency,Total\n2025-01-10,Buy,AAPL,10,200,USD,48000\n', { pevne: { druh: 'cenny-papir' } });
  assert.equal(p1.navrh.sloupce.mena, null);
  assert.match(chybyMapovani(p1.navrh, p1.tabulka).join(' '), /Vyber sloupec s měnou protihodnoty, nebo jednu měnu pro celý soubor\./);
  // Dvě měny, ani jedna se nejmenuje po částce
  const p2 = navrh('Date,Type,Symbol,Quantity,Total,Currency,Settlement Currency\n2025-01-10,Buy,AAPL,10,48000,CZK,USD\n', { pevne: { druh: 'cenny-papir' } });
  assert.equal(p2.navrh.sloupce.mena, null);
  assert.match(chybyMapovani(p2.navrh, p2.tabulka).join(' '), /Ve výpisu je víc sloupců s měnou \(„Currency“, „Settlement Currency“\)\. Vyber ten, který patří k částce ve sloupci „Total“\./);
});

/* ---------- R-38: poplatek za směnu měny ---------- */

// Vstup N: „Total“ je částka po poplatku. Nákup 50 000 Kč včetně poplatku 75 Kč, prodej 99 900 Kč po stržení 200 Kč.
// Příjem před poplatkem 99 900 + 200 = 100 100 Kč je nad limitem. Výdaje: 50 000 (nákup s poplatkem) + 200 = 50 200 Kč.
// Zisk 100 100 − 50 200 = 49 900 Kč, daň 15 % = 7 485 Kč. Před opravou se poplatek nenašel a vyšlo 0 Kč.
const N = `Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Total,Currency (Total),Currency conversion fee,Currency (Currency conversion fee)
Market buy,2025-01-10 14:30:00,US0378331005,AAPL,Apple,10,200.00,USD,50000.00,CZK,75.00,CZK
Market sell,2026-06-10 15:30:00,US0378331005,AAPL,Apple,10,600.00,USD,99900.00,CZK,200.00,CZK
`;

test('R-38: vstup N: „Currency conversion fee“ je poplatek, „Currency (Currency conversion fee)“ jeho měna', () => {
  const p = navrh(N, { pevne: { druh: 'cenny-papir' } });
  assert.equal(p.navrh.sloupce.poplatek, 'Currency conversion fee');
  assert.equal(p.navrh.sloupce.menaPoplatku, 'Currency (Currency conversion fee)');
  assert.equal(p.navrh.sloupce.mena, 'Currency (Total)');
  // Otázka, jestli je poplatek v částce, teď padne a bez odpovědi průvodce nepustí
  assert.deepEqual(otazkaNaPoplatek(p.tabulka, p.navrh), { sloupec: 'Total', radek: 3, typ: 'prodej', castka: 99900, poplatek: 200 });
  assert.match(chybyMapovani(p.navrh, p.tabulka).join(' '), /Vyber, jestli je poplatek už započítaný ve sloupci „Total“\./);
  p.navrh.poplatekVCastce = 'ano';
  assert.deepEqual(chybyMapovani(p.navrh, p.tabulka), []);
  const { v, r } = spocti(N, p.navrh);
  assert.deepEqual(v.transakce.map((t) => [t.typ, t.protihodnota, t.poplatek]), [['nakup', 49925, 75], ['prodej', 100100, 200]]);
  assert.equal(r.vysledek.zdanitelnyRozdil, 49900);
  assert.equal(r.vysledek.orientacniDan, 7485);
});

test('R-38: sloupec s měnou poplatku se za poplatek nevezme ani v prázdném souboru; na další sloupce s poplatkem průvodce upozorní', () => {
  const prazdny = navrh(`${N.split('\n')[0]}\n`);
  assert.equal(prazdny.navrh.sloupce.poplatek, 'Currency conversion fee');
  assert.equal(prazdny.navrh.sloupce.menaPoplatku, 'Currency (Currency conversion fee)');
  assert.equal(navrh('Date,Type,Symbol,Quantity,Total,Currency,Fee currency\n2025-01-10,Buy,AAPL,10,48000,CZK,CZK\n').navrh.sloupce.poplatek, null);
  const dva = navrh('Date,Type,Symbol,Quantity,Total,Currency,Fee,Stamp duty fee\n2025-01-10,Buy,AAPL,10,48000,CZK,10,25\n', { pevne: { druh: 'cenny-papir' } });
  assert.equal(dva.navrh.sloupce.poplatek, 'Fee');
  assert.match(poznamkyMapovani(dva.navrh, dva.tabulka).join(' '), /Ve výpisu je víc sloupců s poplatkem\. Počítáme jen se sloupcem „Fee“\. Sloupec „Stamp duty fee“ do výpočtu nevstupuje/);
});

/* ---------- R-37: britské pence ---------- */

// Nákup 1 000 akcií po 70 pencích = 70 000 pencí = 700 liber, prodej po 80 pencích = 800 liber. Příjem 800 liber je
// při kurzu kolem 28 Kč asi 22 000 Kč, pod limitem: daň 0 Kč. Před opravou se pence vzaly jako libry (stokrát víc).
const PENCE = (mena) => `Date,Type,Symbol,Quantity,Price,Currency
2025-01-10,Buy,VOD,1000,70,${mena}
2026-06-10,Sell,VOD,1000,80,${mena}
`;

test('R-37: „GBp“ a „GBX“ jsou pence: částka se dělí stem a daň je 0 Kč', () => {
  for (const mena of ['GBp', 'GBX']) {
    const p = navrh(PENCE(mena), { pevne: { druh: 'cenny-papir' } });
    const { v, r, s } = spocti(PENCE(mena), p.navrh);
    assert.deepEqual(obchody(v), [['nakup', 1000, 700, 'GBP'], ['prodej', 1000, 800, 'GBP']], mena);
    const prodej = v.ocenene.find((t) => t.typ === 'prodej');
    assert.ok(prodej.hodnotaKc > 15000 && prodej.hodnotaKc < 35000, `příjem v korunách ${prodej.hodnotaKc}`);
    assert.equal(prodej.hodnotaKc, 800 * kurzy.denni('GBP', '2026-06-10').kurz);
    assert.equal(r.vysledek.orientacniDan, 0);
    assert.match(kontrolaHtml(v, s, { vypisy: VYPISY }), /Částky v pencích[\s\S]*100 pencí je 1 libra/);
  }
});

test('R-37: „GBP“ i „gbp“ zůstávají libry; poplatek bez vlastní měny je v pencích taky', () => {
  for (const mena of ['GBP', 'gbp']) {
    const p = navrh(PENCE(mena), { pevne: { druh: 'cenny-papir' } });
    assert.deepEqual(obchody(spocti(PENCE(mena), p.navrh).v), [['nakup', 1000, 70000, 'GBP'], ['prodej', 1000, 80000, 'GBP']], mena);
  }
  assert.equal(jePence('GBp'), true);
  assert.equal(jePence('GBP'), false);
  const tx = novaTransakce({ typ: 'prodej', datum: '2026-06-10', druh: 'cenny-papir', aktivum: 'VOD', mnozstvi: 1000, protihodnota: 80000, mena: 'GBp', poplatek: 150 }).tx;
  assert.deepEqual([tx.protihodnota, tx.mena, tx.poplatek, tx.menaPoplatku, tx.zPenci], [800, 'GBP', 1.5, 'GBP', true]);
  // U krypta se pence nepoužívají a „GBX“ je kód mince: nic se neodhaduje
  const krypto = { typ: 'prodej', datum: '2026-06-10', druh: 'kryptoaktivum', aktivum: 'BTC', mnozstvi: 1, protihodnota: 80000 };
  assert.match(novaTransakce({ ...krypto, mena: 'GBp' }).duvod, /Měna „GBp“ jsou britské pence/);
  assert.deepEqual([novaTransakce({ ...krypto, mena: 'GBX' }).tx.mena, novaTransakce({ ...krypto, mena: 'GBX' }).tx.zPenci], ['GBX', false]);
});

/* ---------- R-39: kusy mají přednost před „Amount“ ---------- */

// Nákup 10 akcií po 100 EUR (Amount 1000), prodej po 600 EUR (Amount 6000). Množství je 10, ne 1 000.
test('R-39: „Shares“ je množství a „Amount“ částka', () => {
  const text = 'Date,Type,Symbol,Shares,Price,Amount,Currency\n2025-01-10,Buy,SAP,10,100,1000,EUR\n2026-06-10,Sell,SAP,10,600,6000,EUR\n';
  const p = navrh(text, { pevne: { druh: 'cenny-papir' } });
  assert.equal(p.navrh.sloupce.mnozstvi, 'Shares');
  assert.equal(p.navrh.sloupce.protihodnota, 'Amount');
  assert.deepEqual(chybyMapovani(p.navrh, p.tabulka), []);
  assert.deepEqual(obchody(spocti(text, p.navrh).v), [['nakup', 10, 1000, 'EUR'], ['prodej', 10, 6000, 'EUR']]);
  const cesky = navrh('Datum;Typ;Aktivum;Počet kusů;Částka;Měna\n10.01.2025;Nákup;SAP;10;1000;EUR\n').navrh.sloupce;
  assert.deepEqual([cesky.mnozstvi, cesky.protihodnota], ['Počet kusů', 'Částka']);
  // Výpis z kryptoburzy, kde je „Amount“ jediné množství, se čte jako dřív
  const krypto = navrh('Date,Type,Coin,Amount,Total,Currency\n2025-01-10,Buy,BTC,0.5,500000,CZK\n').navrh.sloupce;
  assert.deepEqual([krypto.mnozstvi, krypto.protihodnota], ['Amount', 'Total']);
});

/* ---------- R-40: obchod po konci přiložených kurzů ---------- */

// Tabulka kurzů končí ve středu 23. 12. 2026. Čtvrtek až sobota jsou svátky, neděle víkend: kurz z 23. 12. pro ně
// opravdu platí. V pondělí 28. 12. už ČNB vyhlásila nový kurz, který v tabulce není.
const KRATKE = { zdroj: 'test', stazeno: '2026-12-23', od: '2026-12-01', do: '2026-12-23', meny: ['USD'], roky: { 2026: { dny: '12221223', USD: [20.5, 20.6] } } };
// Totéž s koncem ve čtvrtek 10. 12. 2026 (obchod v testu nesmí být po dnešku, jinak je to překlep v datu).
const KRATSI = { ...KRATKE, do: '2026-12-10', roky: { 2026: { dny: '12091210', USD: [20.5, 20.6] } } };

test('R-40: kurz po konci tabulky je označený jako přibližný, jen když mezitím byl pracovní den', () => {
  const k = vytvorKurzy(KRATKE, {}, { maxStariDni: 10 });
  assert.deepEqual(k.denni('USD', '2026-12-23'), { kurz: 20.6, den: '2026-12-23' });
  for (const den of ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']) assert.deepEqual(k.denni('USD', den), { kurz: 20.6, den: '2026-12-23' }, den);
  for (const den of ['2026-12-28', '2026-12-29', '2026-12-31', '2027-01-02']) assert.deepEqual(k.denni('USD', den), { kurz: 20.6, den: '2026-12-23', zaKoncemDat: true }, den);
  assert.equal(k.denni('USD', '2027-01-04'), null, 'víc než deset dní po konci tabulky kurz není');
  assert.equal(k.prepocet(100, 'USD', '2026-12-29').zaKoncemDat, true);
  assert.equal('zaKoncemDat' in k.prepocet(100, 'USD', '2026-12-22'), false);
  assert.equal(muzeBytNovejsiKurz('2026-12-18', '2026-12-20'), false, 'pátek → neděle');
  assert.equal(muzeBytNovejsiKurz('2026-12-18', '2026-12-21'), true, 'pátek → pondělí');
});

test('R-40: stránka na přibližný kurz upozorní a vypíše, kterých obchodů se týká', () => {
  // Nákup ve středu 9. 12. (kurz je v tabulce), prodej v pondělí 14. 12. (tabulka končí čtvrtkem 10. 12.)
  const text = `${H}\n2026-12-09;nakup;cenný papír;AAPL;1;100;USD;;;;;A;\n2026-12-14;prodej;cenný papír;AAPL;1;120;USD;;;;;A;\n`;
  const prostredi = { kurzy: pripravKurzy(KRATSI, DANE, VYPISY), vypisy: VYPISY };
  const { v, s } = spocti(text, undefined, prostredi);
  assert.deepEqual(v.problemy.staryKurz.map((t) => [t.typ, t.datum, t.hodnotaKc]), [['prodej', '2026-12-14', 120 * 20.6]]);
  const kontrola = kontrolaHtml(v, s, { vypisy: VYPISY });
  assert.match(kontrola, /Přibližný kurz/);
  assert.match(kontrola, /Kurzy ČNB přiložené k webu končí dnem 10\.\s12\.\s2026/);
  assert.match(kontrola, /Skutečný kurz pro den obchodu se může lišit/);
  // Obchody v době, kterou tabulka pokrývá, upozornění nemají
  const stare = spocti(`${H}\n2026-12-09;nakup;cenný papír;AAPL;1;100;USD;;;;;A;\n`, undefined, prostredi);
  assert.equal(stare.v.problemy.staryKurz.length, 0);
  assert.doesNotMatch(kontrolaHtml(stare.v, stare.s, { vypisy: VYPISY }), /Přibližný kurz/);
});

/* ---------- Navíc: zrušený obchod ve výpisu Interactive Brokers ---------- */

// Revize to uvádí mezi věcmi, které nešly zkontrolovat: řádek s kódem „Ca“ (zrušený obchod) se počítal jako prodej.
// Nákup 10 akcií, „prodej“ 10 akcií s kódem Ca a opravený nákup s kódem Co: počítá se jen první nákup, zbylé dva
// řádky jsou vidět mezi nerozpoznanými.
test('R-33 navíc: Interactive Brokers: obchod s kódem „Ca“ nebo „Co“ se nepočítá naslepo a je vidět mezi nerozpoznanými', () => {
  const text = `Statement,Header,Field Name,Field Value
Statement,Data,Title,Activity Statement
Trades,Header,DataDiscriminator,Asset Category,Currency,Symbol,Date/Time,Quantity,T. Price,C. Price,Proceeds,Comm/Fee,Basis,Realized P/L,MTM P/L,Code
Trades,Data,Order,Stocks,USD,AAPL,"2025-01-15, 10:30:00",10,185.50,186.00,-1855.00,-1.00,1856.00,0,5.00,O
Trades,Data,Order,Stocks,USD,AAPL,"2026-06-10, 15:45:12",-10,300.00,299.50,3000.00,-1.00,-1856.00,1143.00,2.00,C;Ca
Trades,Data,Order,Stocks,USD,AAPL,"2026-06-11, 15:45:12",5,290.00,299.50,-1450.00,-1.00,1451.00,0,2.00,O;Co
`;
  const v = nactiSoubor({ nazev: 'ibkr.csv', text });
  assert.equal(v.format.id, 'ibkr-activity');
  assert.deepEqual(v.transakce.map((t) => [t.typ, t.mnozstvi]), [['nakup', 10]]);
  assert.deepEqual(v.nerozpoznane.map((x) => [x.radek, x.duvod.slice(0, 24)]), [[5, 'Obchod má kód „Ca“, což '], [6, 'Obchod má kód „Co“, což ']]);
  // Kód „C“ (uzavírací obchod) ani „P“ (částečné provedení) nic nemění: vzorový výpis se čte jako dřív
  const vzor = nactiSoubor({ nazev: 'vzor.csv', text: cti('src/js/vypisy/vzory/ibkr-activity.csv') });
  assert.equal(vzor.nerozpoznane.filter((x) => /kód/.test(x.duvod)).length, 0);
});
