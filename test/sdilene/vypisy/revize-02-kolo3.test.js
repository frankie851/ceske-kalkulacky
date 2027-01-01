// Nálezy z kola 3 revize kroku 02 (docs/revize/02-revize.md, R-33 až R-40). Každý test nese ID nálezu a začíná
// vstupem z revize, na kterém nástroj dřív počítal špatně. Data jsou vymyšlená, očekávané částky spočítané ručně.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, pripravMapovani, chybyMapovani, poznamkyMapovani, otazkaNaMenu, otazkaNaPoplatek, navrhniTyp, zmenSloupec } from '../../../src/js/vypisy/formaty.js';
import { navrhniStav } from '../../../src/js/vypisy/navrh-sloupcu.js';
import { prectiMenu, dilciMena } from '../../../src/js/vypisy/transakce.js';
import { nactiTabulku } from '../../../src/js/vypisy/csv.js';
import { vychoziStav, spocitej } from '../../../src/js/vypisy/jadro.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { mapovaniHtml, kontrolaHtml } from '../../../src/js/vypisy/vystup-import.js';
import { vetaCeka, listaCeka, varovaniCeka } from '../../../src/js/vypisy/html.js';
import { sestavData } from '../../../tools/vypisy/aktualizuj-kurzy.mjs';
import { H, DANE, VYPISY, kurzy, cti, potvrdOtazkuVzdy } from './pomocnik.mjs';

const KRYPTO = 'kryptoaktivum';
const CP = 'cenny-papir';
const radkySouboru = (...r) => `${r.join('\n')}\n`;

/** Načte soubory [název, text, mapování] a spočítá rok 2026. */
function spocti(...soubory) {
  const s = vychoziStav();
  for (const [nazev, text, mapovani] of soubory) s.soubory.push({ nazev, vysledek: nactiSoubor({ nazev, text }, { mapovani }) });
  const v = spocitej(s, { kurzy, vypisy: VYPISY });
  return { v, stav: s, dan: vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }).vysledek.orientacniDan };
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
const obchody = (v) => v.transakce.map((t) => [t.typ, t.mnozstvi, t.protihodnota, t.mena]);
const duvody = (seznam) => seznam.map((x) => `${x.radek}: ${x.duvod}`).join(' | ');

/* ---------- R-33: zrušený pokyn není obchod ---------- */

const VSTUP_J = radkySouboru('Date,Asset,Type,Quantity,Total,Currency,Status', '2025-02-01,BTC,BUY,1,1000000,CZK,FILLED', '2026-02-01,BTC,SELL,1,2000000,CZK,CANCELED');

test('R-33: zrušený prodej se nezapočítá a je vidět mezi vynechanými (vstup J)', () => {
  const p = pruvodce(VSTUP_J, KRYPTO);
  assert.equal(p.m.sloupce.stav, 'Status');
  assert.deepEqual(p.m.stavy, { FILLED: 'pocitat', CANCELED: 'nepocitat' });
  assert.equal(p.chyby, '');
  assert.match(p.poznamky, /1 řádek neprovedl/);
  assert.match(p.html, /Co znamenají hodnoty ve sloupci „Status“/);
  // nic se neprodalo → daň 0 Kč (dřív (2 000 000 − 1 000 000) × 15 % = 150 000 Kč)
  assert.equal(p.dan, 0);
  assert.deepEqual(obchody(p.v), [['nakup', 1, 1000000, 'CZK']]);
  assert.match(duvody(p.v.vynechane), /^3: Stav „CANCELED“: obchod se neprovedl\.$/);
});

test('R-33: zrušený nákup z roku 2022 se nevezme jako nejstarší nákup', () => {
  const p = pruvodce(radkySouboru('Datum;Aktivum;Typ;Množství;Celkem;Měna;Stav', '01.01.2022;BTC;Nákup;1;100000;CZK;Zrušeno', '01.02.2025;BTC;Nákup;1;1000000;CZK;Provedeno', '01.02.2026;BTC;Prodej;1;2000000;CZK;Provedeno'), KRYPTO);
  assert.equal(p.chyby, '');
  // nákup 1. 2. 2025, držení rok: (2 000 000 − 1 000 000) × 15 % = 150 000 Kč (dřív 0 Kč, protože „nákup“ 2022 prošel časovým testem)
  assert.equal(p.dan, 150000);
});

test('R-33: stav, ze kterého nejde poznat provedení, se nehádá: průvodce se zeptá a bez odpovědi řádek nepočítá', () => {
  const text = VSTUP_J.replace('CANCELED', 'Partially filled') + '2026-03-01,BTC,SELL,1,2000000,CZK,\n';
  const p = pruvodce(text, KRYPTO);
  assert.match(p.chyby, /Urči, jestli se obchod provedl, když je ve sloupci „Status“: „Partially filled“, prázdné pole\./);
  assert.match(p.html, /data-map-stav="Partially filled"/);
  assert.match(p.html, /Prázdné pole znamená/);
  assert.equal(p.v.nerozpoznane.length, 2);
  const s = pruvodce(text, KRYPTO, (m) => { m.stavy['Partially filled'] = 'pocitat'; m.stavy[''] = 'nepocitat'; });
  assert.equal(s.chyby, '');
  assert.equal(s.dan, 150000);
  assert.match(duvody(s.v.vynechane), /4: Stav není vyplněný a podle tvého nastavení/);
});

test('R-33: co znamenají různé zápisy stavu', () => {
  for (const x of ['CANCELED', 'Cancelled', 'Order cancelled', 'Canceled by user', 'Cancelled order', 'REJECTED', 'Expired', 'Zrušeno', 'Zrušený', 'Zrušeno uživatelem', 'Zamítnuto', 'Storno', 'Neprovedeno']) assert.equal(navrhniStav(x), 'nepocitat', x);
  for (const x of ['FILLED', 'Completed', 'Complete', 'Executed', 'Done', 'Fully filled', 'Provedeno', 'Vyřízeno', 'Dokončeno', 'Hotovo']) assert.equal(navrhniStav(x), 'pocitat', x);
  for (const x of ['PARTIALLY_FILLED', 'Pending', 'Open', 'New', 'Closed', 'Confirmed', 'Částečně provedeno', 'Čeká', '']) assert.equal(navrhniStav(x), null, x || 'prázdné');
  assert.deepEqual(['true', 'false', 'Ano', 'Ne'].map((x) => navrhniStav(x, 'Zrušeno')), ['nepocitat', 'pocitat', 'nepocitat', 'pocitat']);
});

test('R-33: zrušení v jinak nazvaném sloupci nebo v poznámce se taky nezapočítá', () => {
  const jinak = pruvodce(VSTUP_J.replace('Status', 'Result').replace('CANCELED', 'Rejected'), KRYPTO);
  assert.deepEqual([jinak.m.sloupce.stav, jinak.dan], ['Result', 0]);
  const poznamka = pruvodce(VSTUP_J.replace('Status', 'Notes').replace('FILLED', 'DCA'), KRYPTO);
  assert.deepEqual([poznamka.m.sloupce.stav, poznamka.dan], [null, 0]);
  assert.match(duvody(poznamka.v.nerozpoznane), /^3: Ve sloupci „Notes“ je „CANCELED“, takže se obchod nejspíš neprovedl/);
});

test('R-33: platí i pro vzorovou šablonu se sloupcem navíc; nejasný stav ji pošle do průvodce', () => {
  const sablona = (stav) => radkySouboru(`${H};Status`, '2025-02-01;nakup;krypto;BTC;1;1000000;CZK;;;;;A;;Filled', `2026-02-01;prodej;krypto;BTC;1;2000000;CZK;;;;;A;;${stav}`);
  const { v, dan } = spocti(['s.csv', sablona('Cancelled')]);
  assert.equal(dan, 0);
  assert.match(duvody(v.vynechane), /^3: Stav „Cancelled“/);
  const nejasna = nactiSoubor({ nazev: 's.csv', text: sablona('Pending') });
  assert.equal(nejasna.stav, 'mapovani');
  assert.match(mapovaniHtml({ nazev: 's.csv', ...nejasna }, 0), /Šablonu jsme poznali, ale nevíme, které obchody se opravdu provedly/);
  // šablona s poznámkou „zrušeno“ (bez sloupce se stavem) průvodce nepotřebuje, řádek je mezi nerozpoznanými
  const pozn = spocti(['s.csv', radkySouboru(H, '2025-02-01;nakup;krypto;BTC;1;1000000;CZK;;;;;A;DCA', '2026-02-01;prodej;krypto;BTC;1;2000000;CZK;;;;;A;zrušeno')]);
  assert.deepEqual([pozn.dan, pozn.v.transakce.length, pozn.v.nerozpoznane.length], [0, 1, 1]);
  // čistá šablona se nemění
  assert.equal(nactiSoubor({ nazev: 's.csv', text: cti('src/js/vypisy/vzory/sablona.csv') }).stav, 'hotovo');
});

test('R-33: místo objednaného množství se bere provedené; nula = pokyn se neprovedl', () => {
  const text = radkySouboru('Date,Asset,Type,Amount,Filled,Price,Total,Currency', '2025-02-01,BTC,BUY,1,1,1000000,1000000,CZK', '2026-02-01,BTC,SELL,1,0,2000000,2000000,CZK', '2026-03-01,BTC,SELL,1,0.5,2000000,2000000,CZK');
  const p = pruvodce(text, KRYPTO);
  assert.equal(p.m.sloupce.mnozstvi, 'Filled');
  assert.match(duvody(p.v.vynechane), /^3: Ve sloupci „Filled“ je nula: pokyn se neprovedl/);
  // provedla se půlka, ale částka 2 000 000 je za celý pokyn: řádek se nezapočítá s dvojnásobnou cenou
  assert.match(duvody(p.v.nerozpoznane), /^4: .*Částka je nejspíš za celý pokyn/);
  // Amount jsou tu objednané kusy, ne peníze, i když v souboru „Total“ není
  const bezTotal = pruvodce(radkySouboru('Date,Asset,Type,Amount,Filled,Price,Currency', '2025-02-01,BTC,BUY,1,1,1000000,CZK', '2026-02-01,BTC,SELL,1,0.5,2000000,CZK'), KRYPTO);
  assert.deepEqual([bezTotal.m.sloupce.mnozstvi, bezTotal.m.sloupce.protihodnota], ['Filled', null]);
  assert.deepEqual(obchody(bezTotal.v), [['nakup', 1, 1000000, 'CZK'], ['prodej', 0.5, 1000000, 'CZK']]);
});

test('R-33: zrušený pokyn, který se zčásti provedl, nezmizí: průvodce se zeptá', () => {
  const text = radkySouboru('Date,Asset,Side,Filled,Total,Currency,Status', '2025-02-01,BTC,BUY,1,1000000,CZK,FILLED', '2026-02-01,BTC,SELL,0,0,CZK,CANCELED', '2026-03-01,BTC,SELL,0.5,1000000,CZK,CANCELED');
  const p = pruvodce(text, KRYPTO);
  assert.equal(p.m.stavy.CANCELED, null);
  assert.match(p.chyby, /„CANCELED“/);
  const s = pruvodce(text, KRYPTO, (m) => { m.stavy.CANCELED = 'pocitat'; });
  // prodáno 0,5 za 1 000 000, nákup 0,5 × 1 000 000 = 500 000 → zisk 500 000 × 15 % = 75 000 Kč
  assert.equal(s.dan, 75000);
  assert.equal(s.v.vynechane.length, 1, 'pokyn s nulou je mezi vynechanými');
});

test('R-33: řádek s kódem Ca ve výpisu Interactive Brokers se nepočítá a je vidět', () => {
  const vzor = cti('src/js/vypisy/vzory/ibkr-activity.csv');
  const hlava = 'Statement,Header,Field Name,Field Value\nTrades,Header,DataDiscriminator,Asset Category,Currency,Symbol,Date/Time,Quantity,T. Price,C. Price,Proceeds,Comm/Fee,Basis,Realized P/L,MTM P/L,Code\n';
  const radek = (kod) => `Trades,Data,Order,Stocks,USD,AAPL,"2026-06-10, 10:00:00",-10,300,300,3000,-1,0,0,0,${kod}\n`;
  const v = nactiSoubor({ nazev: 'i.csv', text: hlava + radek('Ca') + radek('C;Ca') + radek('C') });
  assert.equal(v.transakce.length, 1);
  assert.match(duvody(v.nerozpoznane), /3: Ve sloupci Code je „Ca“.*4: Ve sloupci Code je „Ca“/);
  assert.equal(nactiSoubor({ nazev: 'i.csv', text: vzor }).nerozpoznane.filter((x) => /„Ca“/.test(x.duvod)).length, 0);
});

/* ---------- R-34: odkoupení je prodej ---------- */

test('R-34: odkoupení podílových listů je prodej (vstup K)', () => {
  const p = pruvodce(radkySouboru('Datum;Typ;Aktivum;Množství;Celkem;Měna', '10.01.2025;Nákup;FOND1;1000;1000000;CZK', '10.06.2026;Odkoupení;FOND1;1000;2000000;CZK'), CP);
  assert.deepEqual(p.m.typy, { Nákup: 'nakup', Odkoupení: 'prodej' });
  assert.equal(p.chyby, '');
  // (2 000 000 − 1 000 000) × 15 % = 150 000 Kč (dřív 0 Kč a dvojnásobek držených kusů)
  assert.equal(p.dan, 150000);
  assert.equal(p.v.loty.reduce((a, l) => a + l.zbyva, 0), 0);
  // vzorová šablona se načte bez průvodce, takže tam musí být typ správně hned
  const sablona = spocti(['s.csv', radkySouboru(H, '2025-01-10;nákup;akcie;FOND1;1000;1000000;CZK;;;;;A;', '2026-06-10;Zpětné odkoupení;akcie;FOND1;1000;2000000;CZK;;;;;A;')]);
  assert.equal(sablona.dan, 150000);
});

test('R-34: storno, zpětný odkup a krytí nakrátko se nehádají', () => {
  const ocekavane = { Odkoupení: 'prodej', 'Zpětné odkoupení': 'prodej', Odkoupeno: 'prodej', Odkup: 'prodej', Zakoupeno: 'nakup', Dokoupení: 'nakup', Koupě: 'nakup', 'Market buy': 'nakup', MARKET_SELL: 'prodej', 'Limit sell': 'prodej' };
  for (const [text, typ] of Object.entries(ocekavane)) assert.equal(navrhniTyp(text), typ, text);
  for (const text of ['Cancel Buy', 'Nákup - storno', 'Zrušený prodej', 'Buy (reversed)', 'Buyback', 'Buy back', 'Buy to cover', 'Short sell', 'Vykoupení', 'Neprodáno', 'Buy/Sell', 'Simple Earn Flexible Redemption']) assert.equal(navrhniTyp(text), null, text);
  const p = pruvodce(radkySouboru('Date,Type,Asset,Quantity,Total,Currency', '2025-02-01,Buy,BTC,1,1000000,CZK', '2025-02-02,Cancel Buy,BTC,1,1000000,CZK'), KRYPTO);
  assert.match(p.chyby, /Urči, co znamená: „Cancel Buy“/);
  assert.equal(p.v.transakce.length, 1);
});

/* ---------- R-35: soubor, který čeká v průvodci ---------- */

test('R-35: dokud soubor čeká na určení sloupců, stránka netvrdí, že je všechno přečtené (vstup L)', () => {
  const { v, stav } = spocti(['nakupy.csv', radkySouboru(H, '2025-02-01;nakup;krypto;BTC;1;1000000;CZK;;;;;A;')], ['prodeje.csv', radkySouboru('Kdy;Co;Mince;Kolik;Utrzeno', '2026-02-01;Prodej;BTC;1;2000000')]);
  const html = kontrolaHtml(v, stav, { vypisy: VYPISY });
  assert.doesNotMatch(html, /Všechny řádky se podařilo přečíst/);
  assert.match(html, /Soubor ještě není načtený/);
  assert.match(html, /prodeje\.csv/);
  assert.equal(vetaCeka(v), 'Výsledek je bez souboru „prodeje.csv“: čeká na určení sloupců v kroku 1.');
  assert.equal(listaCeka(v), 'Bez 1 souboru: ');
  assert.match(varovaniCeka(v), /class="vy-varovani"/);
  // jen čekající soubor: ani tady nesmí být „Až nahraješ výpis“
  const jen = spocti(['prodeje.csv', radkySouboru('Kdy;Co;Mince;Kolik;Utrzeno', '2026-02-01;Prodej;BTC;1;2000000')]);
  assert.match(kontrolaHtml(jen.v, jen.stav, { vypisy: VYPISY }), /Soubor ještě není načtený/);
  // bez čekajícího souboru zůstává potvrzení, že je přečtené všechno
  const hotovo = spocti(['nakupy.csv', radkySouboru(H, '2025-02-01;nakup;krypto;BTC;1;1000000;CZK;;;;;A;')]);
  assert.match(kontrolaHtml(hotovo.v, hotovo.stav, { vypisy: VYPISY }), /Všechny řádky se podařilo přečíst/);
  assert.deepEqual([vetaCeka(hotovo.v), listaCeka(hotovo.v), varovaniCeka(hotovo.v)], ['', '', '']);
});

/* ---------- R-36: měna patří k částce, ne k ceně za kus ---------- */

const VSTUP_M = radkySouboru('Date,Type,Symbol,Quantity,Price,Price Currency,Total,Total Currency', '2025-01-10,Buy,AAPL,10,200,USD,48000,CZK', '2026-06-10,Sell,AAPL,10,300,USD,62000,CZK');

test('R-36: částka dostane svou měnu, ne měnu ceny za kus (vstup M)', () => {
  const p = pruvodce(VSTUP_M, CP);
  assert.equal(p.m.sloupce.mena, 'Total Currency');
  assert.equal(p.chyby, '');
  // prodej za 62 000 Kč je pod limitem 100 000 Kč → daň 0 Kč (dřív 62 000 USD a daň 19 705 Kč)
  assert.deepEqual(obchody(p.v), [['nakup', 10, 48000, 'CZK'], ['prodej', 10, 62000, 'CZK']]);
  assert.equal(p.dan, 0);
  // „Currency (Total)“ jako v Trading 212
  assert.equal(pruvodce(VSTUP_M.replace('Price Currency', 'Currency (Price)').replace('Total Currency', 'Currency (Total)'), CP).m.sloupce.mena, 'Currency (Total)');
});

test('R-36: když z názvu nejde poznat, která měna patří k částce, průvodce se zeptá', () => {
  for (const [a, b] of [['Price Currency', 'Currency'], ['Currency', 'Currency']]) {
    const p = pruvodce(VSTUP_M.replace('Price Currency', a).replace('Total Currency', b), CP);
    assert.equal(p.m.sloupce.mena, null);
    assert.match(p.chyby, /víc sloupců s měnou: .* ten, ve kterém je měna částky „Total“/);
    assert.equal(p.v.transakce.length, 0);
  }
  // dva sloupce se stejným názvem jdou v průvodci rozlišit a vybrat; koruny u ceny v dolarech už není potřeba potvrzovat (R-61)
  const dva = pruvodce(VSTUP_M.replace('Price Currency', 'Currency').replace('Total Currency', 'Currency'), CP, (m) => { m.sloupce.mena = 'Currency (2)'; });
  assert.deepEqual([dva.chyby, dva.dan], ['', 0]);
  assert.deepEqual(nactiTabulku('a,b,a,a (2),a,,\n1,2,3,4,5,6,7\n').hlavicka, ['a', 'b', 'a (3)', 'a (2)', 'a (4)', '', '']);
  // stejné měny v obou sloupcích otázku nepotřebují
  assert.equal(pruvodce(VSTUP_M.replace(/USD/g, 'CZK').replace('Total Currency', 'Currency'), CP).m.sloupce.mena, 'Currency');
});

test('R-36: měna ve sloupci bez názvu vedle částky se přiřadí k té částce', () => {
  const text = radkySouboru('Datum,Typ,Produkt,Počet,Cena,,Celkem,,Poplatky,', '2025-01-15,Nákup,ETF,10,100,EUR,25000,CZK,2,EUR', '2026-06-10,Prodej,ETF,10,600,EUR,150000,CZK,2,EUR');
  // poplatek je v jiné měně než částka, takže se průvodce ptá, jestli je v ní započítaný (R-98)
  const p = pruvodce(text, CP, (m) => { m.sloupce.aktivum = 'Produkt'; m.poplatekVCastce = 'ne'; });
  assert.deepEqual(p.tabulka.hlavicka, ['Datum', 'Typ', 'Produkt', 'Počet', 'Cena', 'Cena – měna', 'Celkem', 'Celkem – měna', 'Poplatky', 'Poplatky – měna']);
  assert.deepEqual([p.m.sloupce.mena, p.m.sloupce.menaPoplatku, p.chyby], ['Celkem – měna', 'Poplatky – měna', '']);
  assert.deepEqual(p.v.transakce.map((t) => [t.protihodnota, t.mena, t.poplatek, t.menaPoplatku]), [[25000, 'CZK', 2, 'EUR'], [150000, 'CZK', 2, 'EUR']]);
});

test('R-36: jediná měna, ale množství × cena nevychází jako částka: průvodce chce měnu potvrdit', () => {
  const text = VSTUP_M.replace('Total Currency', 'X').replace(/,CZK$/gm, ',');
  const p = pruvodce(text, CP);
  assert.equal(p.m.sloupce.mena, 'Price Currency');
  assert.match(p.chyby, /„Total“ nevychází jako množství × cena\. .* v měně USD/);
  assert.match(p.html, /Na řádku 2 je 10 × 200 = 2\s000, ale částka je 48\s000/);
  const potvrzeno = pruvodce(text, CP, (m, t) => { m.menaPotvrzena = otazkaNaMenu(t, m).klic; });
  assert.equal(potvrzeno.chyby, '');
  // potvrzení platí jen pro měnu, na kterou se průvodce ptal
  const zmena = pruvodce(text, CP, (m, t) => { m.menaPotvrzena = otazkaNaMenu(t, m).klic; m.sloupce.mena = null; m.pevne.mena = 'EUR'; });
  assert.match(zmena.chyby, /v měně EUR/);
  // poplatek v částce a zaokrouhlená cena otázku nevyvolají
  assert.equal(pruvodce(radkySouboru('Date,Type,Symbol,Quantity,Price,Total,Currency,Fee', '2025-01-10,Buy,A,3,33.33,109.99,USD,10', '2026-06-10,Sell,A,3,40.01,110.03,USD,10'), CP, (m) => { m.poplatekVCastce = 'ano'; }).chyby, '');
});

test('R-36: změna sloupce s částkou znovu navrhne měnu, ruční výběr měny se nepřepíše', () => {
  const { tabulka, navrh: m } = pripravMapovani(VSTUP_M);
  zmenSloupec(tabulka, m, 'protihodnota', '');
  assert.equal(m.sloupce.mena, 'Price Currency', 'bez částky se počítá z ceny za kus');
  zmenSloupec(tabulka, m, 'protihodnota', 'Total');
  assert.equal(m.sloupce.mena, 'Total Currency');
  zmenSloupec(tabulka, m, 'mena', 'Price Currency');
  zmenSloupec(tabulka, m, 'protihodnota', 'Total');
  assert.equal(m.sloupce.mena, 'Price Currency');
});

/* ---------- R-37: pence nejsou libry ---------- */

test('R-37: částky v pencích (GBp) se dělí stem', () => {
  const text = (mena) => radkySouboru('Date,Type,Symbol,Quantity,Price,Currency', `2025-01-10,Buy,VOD,1000,70,${mena}`, `2026-06-10,Sell,VOD,1000,80,${mena}`);
  for (const mena of ['GBp', 'GBX']) {
    const p = pruvodce(text(mena), CP);
    assert.equal(p.chyby, '');
    assert.match(p.poznamky, new RegExp(`„${mena}“ je setina měny GBP`));
    // 1 000 × 80 p = 800 GBP, asi 22 tisíc Kč, pod limitem 100 000 Kč → daň 0 Kč (dřív příjem 2 244 720 Kč a daň 21 950 Kč)
    assert.deepEqual(obchody(p.v), [['nakup', 1000, 700, 'GBP'], ['prodej', 1000, 800, 'GBP']]);
    assert.equal(p.dan, 0);
  }
  assert.deepEqual(obchody(pruvodce(text('GBP'), CP).v)[1], ['prodej', 1000, 80000, 'GBP'], 'libry se nedělí');
  assert.deepEqual([prectiMenu('GBp'), prectiMenu('GBP'), dilciMena('GBP'), dilciMena('gbp')], [null, 'GBP', null, null]);
});

test('R-37: poplatek bez vlastní měny u částky v pencích se nehádá; poplatek v librách se nemíchá s pencemi', () => {
  const text = radkySouboru('Date,Type,Symbol,Quantity,Price,Currency,Fee', '2025-01-10,Buy,VOD,1000,70,GBp,5', '2026-06-10,Sell,VOD,1000,80,GBp,5');
  const p = pruvodce(text, CP);
  assert.match(p.chyby, /Vyber, v jaké měně je poplatek/);
  assert.equal(p.v.nerozpoznane.length, 2);
  const s = pruvodce(text, CP, (m) => { m.pevne.menaPoplatku = 'GBP'; });
  assert.equal(s.chyby, '');
  assert.deepEqual(s.v.transakce.map((t) => [t.protihodnota, t.poplatek, t.menaPoplatku]), [[700, 5, 'GBP'], [800, 5, 'GBP']]);
  const vPencich = pruvodce(text, CP, (m) => { m.pevne.menaPoplatku = 'GBp'; });
  assert.deepEqual([vPencich.chyby, vPencich.v.transakce[0].poplatek, vPencich.v.transakce[0].menaPoplatku], ['', 0.05, 'GBP']);
  // v šabloně taky
  const { v } = spocti(['s.csv', radkySouboru(H, '2026-01-10;nakup;akcie;VOD;1000;70000;GBp;;;;;A;')]);
  assert.deepEqual(obchody(v), [['nakup', 1000, 700, 'GBP']]);
});

/* ---------- R-38: poplatek za směnu měny ---------- */

const VSTUP_N = radkySouboru('Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Total,Currency (Total),Currency conversion fee,Currency (Currency conversion fee)',
  'Market buy,2025-01-10 14:30:00,US0378331005,AAPL,Apple,10,200.00,USD,50000.00,CZK,75.00,CZK', 'Market sell,2026-06-10 15:30:00,US0378331005,AAPL,Apple,10,600.00,USD,99900.00,CZK,200.00,CZK');

test('R-38: „Currency conversion fee“ je poplatek a průvodce se na něj zeptá (vstup N)', () => {
  const p = pruvodce(VSTUP_N, CP);
  assert.deepEqual([p.m.sloupce.poplatek, p.m.sloupce.menaPoplatku, p.m.sloupce.mena], ['Currency conversion fee', 'Currency (Currency conversion fee)', 'Currency (Total)']);
  assert.match(p.chyby, /Vyber, jestli je poplatek už započítaný ve sloupci „Total“/);
  const s = pruvodce(VSTUP_N, CP, (m) => { m.poplatekVCastce = 'ano'; });
  assert.equal(s.chyby, '');
  // prodej před poplatkem 99 900 + 200 = 100 100 Kč, nad limitem; nákup 50 000 včetně poplatku
  // 100 100 − 200 − 50 000 = 49 900 Kč zisk × 15 % = 7 485 Kč (dřív 0 Kč)
  assert.equal(s.dan, 7485);
});

test('R-38: měna poplatku patří k vybranému poplatku; na další poplatky se průvodce zeptá (od R-87 je umí sečíst)', () => {
  const text = VSTUP_N.replace(',Currency conversion fee,', ',Transaction fee,Currency (Transaction fee),Currency conversion fee,').replace('CZK,75.00', 'CZK,1.00,CZK,75.00').replace('CZK,200.00', 'CZK,2.00,CZK,200.00');
  const p = pruvodce(text, CP);
  assert.deepEqual([p.m.sloupce.poplatek, p.m.sloupce.menaPoplatku], ['Transaction fee', 'Currency (Transaction fee)']);
  assert.match(chybyMapovani(p.m, p.tabulka).join(' '), /Poplatky jsou i ve sloupci „Currency conversion fee“\. Vyber u pole Poplatek, jestli je máme sečíst/);
  zmenSloupec(p.tabulka, p.m, 'poplatek', 'Currency conversion fee');
  assert.equal(p.m.sloupce.menaPoplatku, 'Currency (Currency conversion fee)');
  assert.ok(otazkaNaPoplatek(p.tabulka, p.m));
  assert.equal(pruvodce(radkySouboru('Datum;Typ;Aktivum;Počet;Celkem;Měna;Poplatek za konverzi měny', '10.01.2026;Nákup;A;1;100;CZK;5'), CP).m.sloupce.poplatek, 'Poplatek za konverzi měny');
});

/* ---------- R-39: Amount jako částka ---------- */

test('R-39: počet kusů se bere z „Shares“, „Amount“ je částka', () => {
  const text = radkySouboru('Date,Type,Symbol,Shares,Price,Amount,Currency', '2025-01-10,Buy,VWCE,10,100,1000,EUR', '2026-06-10,Sell,VWCE,10,600,6000,EUR');
  const p = pruvodce(text, CP);
  assert.deepEqual([p.m.sloupce.mnozstvi, p.m.sloupce.protihodnota], ['Shares', 'Amount']);
  assert.deepEqual(obchody(p.v), [['nakup', 10, 1000, 'EUR'], ['prodej', 10, 6000, 'EUR']]);
  for (const nazev of ['Units', 'Počet', 'Quantity']) assert.equal(pruvodce(text.replace('Shares', nazev), CP).m.sloupce.mnozstvi, nazev);
});

test('R-39: když názvy nestačí, rozhodne množství × cena = částka', () => {
  const text = (a, b) => radkySouboru(`Date,Type,Symbol,${a},Price,${b},Currency`, '2025-01-10,Buy,BTC,2,100,200,EUR', '2026-06-10,Sell,BTC,2,600,1200,EUR');
  for (const [kusy, penize] of [['Amount', 'Volume'], ['Volume', 'Amount'], ['Objem', 'Částka'], ['Částka', 'Objem']]) {
    const { m } = pruvodce(text(kusy, penize), KRYPTO);
    assert.deepEqual([m.sloupce.mnozstvi, m.sloupce.protihodnota], [kusy, penize]);
  }
});

/* ---------- R-40: kurz z dřívějšího dne ---------- */

test('R-40: když přiložené kurzy končí dřív, než byl obchod, stránka to řekne', () => {
  const dalsi = (n) => new Date(Date.parse(`${kurzy.do}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  // za týden po konci kurzů je aspoň jeden pracovní den vždycky
  const s = vychoziStav();
  const text = radkySouboru(H, `${kurzy.do};nakup;akcie;AAPL;1;100;USD;;;;;A;`, `${dalsi(7)};nakup;akcie;MSFT;1;100;USD;;;;;A;`, `${dalsi(7)};nakup;akcie;CEZ;1;100;CZK;;;;;A;`);
  s.soubory.push({ nazev: 's.csv', vysledek: nactiSoubor({ nazev: 's.csv', text }, { dnesek: dalsi(30) }) });
  const v = spocitej(s, { kurzy, vypisy: VYPISY });
  assert.deepEqual(v.problemy.starsiKurz.map((t) => t.aktivum), ['MSFT']);
  const html = kontrolaHtml(v, s, { vypisy: VYPISY });
  assert.match(html, /Kurz z dřívějšího dne/);
  assert.match(html, /Kurzy ČNB na webu končí dnem/);
  assert.doesNotMatch(html, /Všechny řádky se podařilo přečíst/);
  // s jednotným kurzem se denní kurzy nepoužívají
  assert.equal(spocitej({ ...s, nastaveni: { ...s.nastaveni, zpusobKurzu: 'jednotny' } }, { kurzy, vypisy: VYPISY }).problemy.starsiKurz.length, 0);
});

test('R-40: začátkem ledna se doplní konec prosince, i když nový rok ještě žádný kurz nemá', () => {
  const hlava = 'Datum|1 EUR|100 JPY|1 USD\n';
  const rok = (r, ...dny) => hlava + dny.map((d) => `${d}.${r}|25,100|15,000|21,500\n`).join('');
  const texty = { 2025: rok(2025, '30.12', '31.12'), 2026: rok(2026, '30.12', '31.12') };
  for (const novy of ['', hlava, rok(2026, '30.12', '31.12')]) {
    const d = sestavData({ ...texty, 2027: novy }, '2027-01-01');
    assert.deepEqual([d.od, d.do, Object.keys(d.roky)], ['2025-01-01', '2026-12-31', ['2025', '2026']]);
  }
  const d = sestavData({ ...texty, 2027: rok(2027, '04.01') }, '2027-01-04');
  assert.deepEqual([d.do, d.roky[2027].EUR, d.roky[2027].JPY], ['2027-01-04', [25.1], [0.15]]);
  // prázdný nebo cizí soubor uprostřed řady je chyba, nic se nezapíše
  assert.throws(() => sestavData({ ...texty, 2025: hlava }, ''), /neobsahuje žádné kurzy/);
  assert.throws(() => sestavData({ ...texty, 2025: texty[2026] }, ''), /dny jiného roku/);
});
