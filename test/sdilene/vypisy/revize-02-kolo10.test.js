// Nálezy kola 7 (docs/revize/02-revize.md): R-73 až R-78, zbytky R-59, R-65, R-66, R-69 a drobnosti R-46, R-47, R-48,
// R-51, R-58, R-72. K tomu náhled, jak průvodce soubor přečetl. Data jsou vymyšlená, částky spočítané ručně.
// Kurzy ČNB použité ve výpočtech: USD 6. 1. 2025 = 24,137 a 2. 3. 2026 = 20,737; USD 13. 1. 2025 = 24,735 a
// 16. 3. 2026 = 21,284; EUR 3. 2. 2025 = 25,245 a 2. 3. 2026 = 24,275.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  nactiSoubor, nactiZPruvodce, pripravMapovani, chybyMapovani, otazkaNaMenuCastky, otazkaNaMenuPoplatku, odpovezMenuPoplatku,
  otazkaNaPozice, otazkaNaKusy, nepouziteSloupce, zmenSloupec,
} from '../../../src/js/vypisy/formaty.js';
import { vychoziStav, spocitej } from '../../../src/js/vypisy/jadro.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { mapovaniHtml, kontrolaHtml, souboryHtml, rozdilyVoleb, rozdilyHtml } from '../../../src/js/vypisy/vystup-import.js';
import { DANE, VYPISY, kurzy, potvrdOtazkuVzdy } from './pomocnik.mjs';

const CP = 'cenny-papir';
const KRYPTO = 'kryptoaktivum';
const radky = (...r) => `${r.join('\n')}\n`;
const holy = (html) => html.replace(/<[^>]+>/g, ' ').replace(/[\s\u00a0]+/g, ' ').replace(/ ([,.:)])/g, '$1');

/** Průvodce: návrh s vybraným druhem a úpravou, texty, které brání načtení, náhled a výsledek roku 2026. */
function pruvodce(text, druh = CP, uprav = () => {}) {
  const { tabulka, navrh: m, uvod, pozice } = pripravMapovani(text);
  m.pevne.druh = druh;
  uprav(m, tabulka);
  const vysledek = nactiSoubor({ nazev: 'x.csv', text }, { mapovani: m });
  const stav = vychoziStav();
  stav.soubory.push({ nazev: 'x.csv', vysledek });
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  const html = mapovaniHtml({ nazev: 'x.csv', tabulka, navrh: m, uvod }, 0);
  return {
    m, tabulka, v, vysledek, pozice, html, chyby: chybyMapovani(m, tabulka).join(' '),
    nahled: html.includes('vy-precteno') ? holy(html.slice(html.indexOf('<div class="vy-precteno"'))) : null,
    dan: Math.round(vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }).vysledek.orientacniDan),
  };
}
const spolu = (...upravy) => (m, t) => { for (const u of upravy) u(m, t); };
const anoJe = (m, t) => potvrdOtazkuVzdy(m, t);
const zvlast = (m) => { m.poplatekVCastce = 'ne'; };
const obchody = (p) => p.vysledek.transakce.map((t) => [t.typ, t.mnozstvi, t.protihodnota, t.mena, t.poplatek, t.menaPoplatku]);

/* ---------- R-73: měna napsaná v názvu sloupce ---------- */

test('R-73: poplatek ve sloupci „Poplatek (CZK)“ je v korunách, i když jsou obchody v dolarech (daň 20 756 Kč)', () => {
  const p = pruvodce(radky('Datum;Typ;Symbol;Počet;Cena;Měna;Poplatek (CZK)', '6.1.2025;Nákup;AAPL;100;200;USD;500', '2.3.2026;Prodej;AAPL;100;300;USD;500'), CP, anoJe);
  // 30 000 × 20,737 − 500 − (20 000 × 24,137 + 500) = 138 370; × 15 % = 20 755,50
  assert.deepEqual([p.chyby, p.dan], ['', 20756]);
  assert.equal(p.m.pevne.menaPoplatku, 'CZK');
  assert.match(p.html, /<option value="CZK" selected>/, 'v průvodci je měna poplatku vidět');
});

test('R-73: nový export Degiro s měnou v názvech sloupců (daň 21 543 Kč)', () => {
  const p = pruvodce(radky('Datum,Čas,Produkt,ISIN,Referenční burza,Venue,Počet,Cena,,Hodnota v domácí měně,,Hodnota CZK,Směnný kurz,Poplatek AutoFX,Transakční a/nebo poplatky třetích stran CZK,Celkem CZK,ID objednávky,',
    '13-01-2025,15:00,APPLE INC,US0378331005,NDQ,XNAS,100,200.00,USD,-20000.00,USD,-482740.00,0.0414,0.00,-100.00,-482840.00,,a1',
    '16-03-2026,15:00,APPLE INC,US0378331005,NDQ,XNAS,-100,300.00,USD,30000.00,USD,622110.00,0.0482,0.00,-100.00,622010.00,,a2'), CP, spolu((m) => { m.typZeZnamenka = 'mnozstvi'; }, zvlast, anoJe));
  // 30 000 × 21,284 − 100 − (20 000 × 24,735 + 100) = 143 620; × 15 % = 21 543
  assert.deepEqual([p.chyby, p.dan], ['', 21543]);
});

test('R-73: měna v názvu platí i pro jiné zápisy, sloupec s více měnami nic neurčuje a ruční volba má přednost', () => {
  const s = (nazev, uprav) => pruvodce(radky(`Date,Type,Asset,Quantity,Total,Currency,${nazev}`, '2025-01-06,Buy,ETH,10,1000,CZK,1', '2026-03-02,Sell,ETH,10,2000,CZK,1'), KRYPTO, spolu(zvlast, uprav ?? (() => {})));
  for (const [nazev, mena] of [['Fee (EUR)', 'EUR'], ['Fee EUR', 'EUR'], ['Fee [€]', 'EUR'], ['EUR fee', 'EUR'], ['Fee_USD', 'USD'], ['Fee ($)', 'USD'], ['Poplatek v Kč', 'CZK'], ['Fee BNB', 'BNB'], ['Fee ETH', 'ETH'], ['Fee (PEPE)', 'PEPE'], ['Provize (EUR)', 'EUR'], ['Poplatky celkem v Kč', 'CZK'], ['Total fees (USD)', 'USD']]) {
    const p = s(nazev);
    assert.deepEqual([p.chyby, obchody(p)[0][5]], ['', mena], nazev);
  }
  assert.equal(s('Fee').m.pevne.menaPoplatku, null);
  assert.equal(s('Fee EUR/CZK').m.pevne.menaPoplatku, null);
  // Kdo měnu vybere sám, tomu ji změna jiného sloupce nepřepíše. Přednastavená zmizí i se sloupcem, ze kterého je.
  const rucne = s('Fee (EUR)', (m, t) => { m.pevne.menaPoplatku = 'USD'; m.rucne = { menaPoplatku: true }; zmenSloupec(t, m, 'poznamka', ''); });
  assert.equal(rucne.m.pevne.menaPoplatku, 'USD');
  assert.equal(s('Fee (EUR)', (m, t) => zmenSloupec(t, m, 'poplatek', '')).m.pevne.menaPoplatku, null);
});

test('R-73: název poplatku a sloupec s jeho měnou si odporují: průvodce se zeptá a obě odpovědi vedou k výsledku', () => {
  const text = radky('Datum,Typ,Symbol,Počet,Celkem,Měna,Poplatek (CZK),Měna poplatku', '2025-01-06,Nákup,CEZ,10,100000,CZK,10,USD', '2026-03-02,Prodej,CEZ,10,200000,CZK,10,USD');
  const p = pruvodce(text, CP, zvlast);
  assert.match(p.chyby, /Nejde poznat, jestli je poplatek v měně USD, nebo CZK/);
  assert.match(holy(p.html), /Je měna poplatku ve sloupci „Měna poplatku“\?/);
  const jinak = pruvodce(text, CP, spolu(zvlast, (m, t) => odpovezMenuPoplatku(t, m, 'jinak')));
  assert.deepEqual([jinak.chyby, obchody(jinak)[0][5]], ['', 'CZK']);
  const sloupec = pruvodce(text, CP, spolu(zvlast, (m, t) => odpovezMenuPoplatku(t, m, 'sloupec')));
  assert.deepEqual([sloupec.chyby, obchody(sloupec)[0][5]], ['', 'USD']);
});

test('R-73: „Price USD“, „Total (CZK)“ a „Hodnota CZK“ se poznají jako částka i s měnou', () => {
  const s = (nazev, a, b) => pruvodce(radky(`Date,Type,Symbol,Quantity,${nazev}`, `2025-01-06,Buy,MSFT,100,${a}`, `2026-03-02,Sell,MSFT,100,${b}`));
  for (const nazev of ['Price USD', 'Price (USD)', 'Cena [USD]', 'Cena v USD']) {
    const p = s(nazev, 200, 300);
    assert.deepEqual([p.chyby, obchody(p)[1].slice(2, 4), p.dan], ['', [30000, 'USD'], 20906], nazev);
  }
  for (const nazev of ['Total (CZK)', 'Hodnota CZK', 'Amount CZK', 'Celkem v Kč']) {
    const p = s(nazev, 400000, 600000);
    assert.deepEqual([p.chyby, obchody(p)[1].slice(2, 4), p.dan], ['', [600000, 'CZK'], 30000], nazev);
  }
});

test('R-73: „Celkem (USD)“ vedle sloupce Měna s korunami: průvodce se zeptá, i když je ve sloupci CZK', () => {
  const p = pruvodce(radky('Datum,Typ,Symbol,Počet,Celkem (USD),Měna', '2025-01-06,Nákup,CEZ,10,10000,CZK', '2026-03-02,Prodej,CEZ,10,20000,CZK'));
  assert.match(p.chyby, /Potvrď u pole Měna protihodnoty/);
  assert.match(holy(p.html), /má ale v názvu USD/);
});

/* ---------- R-66 zbytek: mince u poplatku ---------- */

test('R-66: mince poplatku ve sloupci „Commission Asset“ se pozná sama (daň 18 851 Kč)', () => {
  const p = pruvodce(radky('Date,Asset,Side,Quantity,Total,Currency,Commission,Commission Asset', '2025-02-03 10:00:00,SHIB,BUY,20000000,300.00,EUR,20000,SHIB', '2026-03-02 10:00:00,SHIB,SELL,19980000,5494.50,EUR,5.49,EUR'), KRYPTO, spolu(zvlast, anoJe));
  assert.deepEqual([p.chyby, p.dan], ['', 18851]);
});

test('R-66: mince ve sloupci „Coin“ nebo ve sloupci bez názvu hned za poplatkem: průvodce se zeptá, nehádá', () => {
  for (const [nazev, mince] of [['Coin', 'BNB'], ['Asset (2)', 'SHIB'], ['', 'SHIB']]) {
    const text = radky(`Date,Side,Asset,Quantity,Total,Currency,Fee,${nazev}`, `2025-01-06,Buy,ETH,1,30000,CZK,0.01,${mince}`, `2026-03-02,Sell,ETH,1,40000,CZK,0.01,${mince}`);
    const p = pruvodce(text, KRYPTO, zvlast);
    assert.equal(p.m.sloupce.aktivum, 'Asset', nazev);
    assert.match(p.chyby, new RegExp(`Nejde poznat, jestli je poplatek v měně ${mince}, nebo CZK`), nazev);
    const ano = pruvodce(text, KRYPTO, spolu(zvlast, (m, t) => odpovezMenuPoplatku(t, m, 'sloupec')));
    assert.deepEqual([ano.chyby, obchody(ano)[0][5]], ['', mince], nazev);
    const ne = pruvodce(text, KRYPTO, spolu(zvlast, (m, t) => odpovezMenuPoplatku(t, m, 'jinak')));
    assert.deepEqual([ne.chyby, obchody(ne)[0][5]], ['', 'CZK'], nazev);
  }
  // Známá měna ve sloupci bez názvu hned za poplatkem je jasná.
  const bnb = pruvodce(radky('Date,Side,Asset,Quantity,Total,Currency,Fee,', '2025-01-06,Buy,ETH,1,30000,CZK,0.01,BNB'), KRYPTO, zvlast);
  assert.deepEqual([bnb.chyby, bnb.m.sloupce.menaPoplatku], ['', 'Fee – měna']);
});

test('R-66: sloupec za poplatkem, který s ním nesouvisí, otázku nevyvolá', () => {
  for (const [nazev, h] of [['Exchange', 'NYSE'], ['Note', 'DCA'], ['Total Currency', 'EUR'], ['Status', 'FILLED']]) {
    const { tabulka, navrh: m } = pripravMapovani(radky(`Date,Side,Symbol,Quantity,Total,Currency,Fee,${nazev}`, `2025-01-06,Buy,CEZ,1,30000,CZK,10,${h}`));
    m.pevne.druh = CP;
    // „Total Currency“ k poplatku nepatří, ale v souboru jsou pak dvě měny a poplatek žádnou nemá: průvodce se ptá, která to je (R-79).
    assert.equal(otazkaNaMenuPoplatku(tabulka, m)?.druh, nazev === 'Total Currency' ? 'ucet' : undefined, nazev);
  }
});

/* ---------- R-65 zbytek a R-78: nákup i prodej na jednom řádku ---------- */

test('R-65: další názvy sloupců s nákupem a prodejem na jednom řádku soubor zamknou', () => {
  const zamceno = {
    'datum koupě a prodeje': radky('Titul;Typ;Počet;Datum koupě;Cena koupě;Datum prodeje;Cena prodeje;Měna', 'CEZ;Nákup;100;6.1.2025;900;2.3.2026;1500;CZK'),
    'datum nabytí a zcizení': radky('Titul;Počet;Datum nabytí;Pořizovací cena;Datum zcizení;Cena při zcizení', 'CEZ;100;6.1.2025;900;2.3.2026;1500'),
    'začátek a konec': radky('Instrument;Počet;Začátek;Cena na začátku;Konec;Cena na konci', 'CEZ;100;6.1.2025;900;2.3.2026;1500'),
    'MetaTrader 5 se stejnými názvy': radky('Time,Position,Symbol,Type,Volume,Price,S / L,T / P,Time,Price,Commission,Swap,Profit', '2025.01.06 10:00:00,1,CEZ,buy,100,900,,,2026.03.02 10:00:00,1500,0,0,60000'),
  };
  for (const [nazev, text] of Object.entries(zamceno)) {
    const p = pruvodce(text);
    assert.ok(p.pozice, nazev);
    assert.match(p.chyby, /^Na jednom řádku je nákup i prodej/, nazev);
    assert.doesNotMatch(p.html, /pouzit-mapovani/, nazev);
  }
});

test('R-65: druhé datum daleko od prvního: průvodce se zeptá, jestli je na řádku jen jeden obchod', () => {
  const text = radky('Symbol,Typ,Počet,Celkem,Měna,Datum,Datum 2', 'CEZ,Nákup,10,10000,CZK,2025-01-06,2026-03-02', 'KB,Nákup,10,10000,CZK,2025-01-06,2026-04-02');
  const p = pruvodce(text);
  assert.equal(p.pozice, null);
  assert.match(p.chyby, /ve sloupci „Datum“ „2025-01-06“ a ve sloupci „Datum 2“ „2026-03-02“\. Není to nákup a prodej na jednom řádku\?/);
  assert.match(p.html, /data-map-volba="jedenObchod"/);
  const ano = pruvodce(text, CP, (m, t) => { m.jedenObchod = otazkaNaPozice(t, m).klic; });
  assert.deepEqual([ano.chyby, ano.vysledek.transakce.length], ['', 2]);
  // Vypořádání za dva dny je běžné, na to se neptá.
  const { tabulka, navrh } = pripravMapovani(text.replace('2026-03-02', '2025-01-08').replace('2026-04-02', '2025-01-08'));
  assert.equal(otazkaNaPozice(tabulka, navrh), null);
});

test('R-78: kurz nákup a kurz prodej z banky soubor nezamknou, průvodce se jen zeptá', () => {
  const text = radky('Datum,Typ,Symbol,Počet,Celkem,Měna,Kurz nákup,Kurz prodej', '2025-01-06,Nákup,CEZ,10,10000,CZK,24.1,24.9', '2026-03-02,Prodej,CEZ,10,20000,CZK,20.5,21.1');
  const p = pruvodce(text);
  assert.equal(p.pozice, null);
  assert.match(p.chyby, /„Kurz nákup“ „24\.1“ a ve sloupci „Kurz prodej“ „24\.9“/);
  assert.equal(pruvodce(text, CP, (m, t) => { m.jedenObchod = otazkaNaPozice(t, m).klic; }).chyby, '');
});

/* ---------- R-76: počet kusů jen v textu nebo peníze místo kusů ---------- */

const XTB = radky('ID;Type;Time;Comment;Symbol;Amount', '1;Stocks/ETF purchase;06.01.2025 10:00:00;OPEN BUY 100 @ 900.00;CEZ.CZ;-90000', '2;Stocks/ETF sale;02.03.2026 10:00:00;CLOSE BUY 100 @ 1500.00;CEZ.CZ;150000');

test('R-76: počet kusů jen v komentáři: soubor se nenačte a stránka řekne, co s tím', () => {
  const p = pruvodce(XTB);
  assert.match(p.chyby, /^Počet kusů je v souboru jen v textu \(sloupec „Comment“, například „OPEN BUY 100 @ 900\.00“\)/);
  assert.match(holy(p.html), /Nebo do souboru doplň sloupec „Počet kusů“ s číslem z textu/);
  const stav = vychoziStav();
  stav.soubory.push({ nazev: 'xtb.csv', text: XTB, vysledek: pripravMapovani(XTB) });
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  assert.match(souboryHtml(v), /Není načtený: počet kusů je jen v textu/);
  assert.match(holy(kontrolaHtml(v, stav, { vypisy: VYPISY })), /„xtb\.csv“: počet kusů je jen v textu, takový soubor nástroj neumí/);
});

test('R-76: rada z obrazovky funguje: s doplněným sloupcem „Počet kusů“ se soubor načte (daň 9 000 Kč)', () => {
  const doplneno = XTB.split('\n').filter(Boolean).map((r, i) => `${r};${i ? 100 : 'Počet kusů'}`).join('\n');
  const p = pruvodce(doplneno, CP, (m, t) => { zmenSloupec(t, m, 'mena', ''); m.pevne.mena = 'CZK'; });
  assert.deepEqual([p.chyby, p.dan], ['', 9000]); // (150 000 − 90 000) × 15 %
});

test('R-76: „Amount“ u akcií bez ceny a bez částky: jsou to kusy, nebo peníze? Průvodce se zeptá', () => {
  const text = radky('Date,Type,Symbol,Amount', '2025-01-06,Buy,CEZ,90000', '2026-03-02,Sell,CEZ,150000');
  const p = pruvodce(text);
  assert.match(p.chyby, /Ve sloupci „Amount“ můžou být peníze, ne počet kusů/);
  assert.match(p.html, /data-map-volba="kusyPotvrzeny"/);
  assert.equal(pruvodce(text, CP, (m, t) => { m.kusyPotvrzeny = otazkaNaKusy(t, m).sloupec; }).chyby, '');
  assert.equal(pruvodce(text, KRYPTO).chyby, '', 'u krypta je „Amount“ běžně množství');
});

/* ---------- R-74, R-72: pohyby peněz bez titulu ---------- */

test('R-74: vklad, výběr a úrok v penězích se vynechají s vysvětlením, výsledek kvůli nim není neúplný', () => {
  const p = pruvodce(radky('Datum,Typ,Symbol,Počet,Celkem,Měna', '2025-01-03,Vklad,,,50000,CZK', '2025-01-06,Nákup,CEZ,10,100000,CZK', '2025-02-06,Interest,,,10,CZK',
    '2025-03-06,Custody fee,CEZ,10,10,CZK', '2026-03-02,Prodej,CEZ,10,200000,CZK', '2026-03-05,Withdrawal,,,20000,CZK', '2026-03-06,CASH TOP-UP,,,20000,CZK'));
  assert.deepEqual([p.chyby, p.vysledek.nerozpoznane, p.dan], ['', [], 15000]);
  assert.deepEqual(p.vysledek.vynechane.map((x) => x.duvod.split('.')[0]), ['Vklad peněz na účet', 'Úrok nebo odměna v penězích bez názvu titulu', 'Poplatek u cenného papíru', 'Výběr peněz z účtu', 'Vklad peněz na účet']);
  // R-72: poplatek u titulu s počtem kusů neubírá akcie, prodej 10 kusů má všechny nákupy.
  assert.deepEqual(p.vysledek.transakce.map((t) => [t.typ, t.mnozstvi]), [['nakup', 10], ['prodej', 10]]);
});

test('R-74: u krypta odměna bez názvu mince nezmizí mezi vynechanými: mohla by to být mince', () => {
  const p = pruvodce(radky('Datum,Typ,Asset,Počet,Celkem,Měna', '2025-01-03,Interest,,,50000,CZK', '2025-01-06,Nákup,BTC,1,100000,CZK'), KRYPTO);
  assert.deepEqual([p.vysledek.nerozpoznane.length, p.vysledek.vynechane.length], [1, 0]);
});

/* ---------- R-75: jiná částka vedle množství × cena ---------- */

const JINA_CASTKA = radky('Date,Type,Symbol,Quantity,Price,Amount,Currency', '2025-01-06,Buy,MSFT,100,200,482740,CZK', '2026-03-02,Sell,MSFT,100,300,622110,CZK');

test('R-75: nepoužitý sloupec s částkou říká něco násobně jiného než množství × cena: průvodce se zeptá (správně 20 906 Kč)', () => {
  const p = pruvodce(JINA_CASTKA);
  assert.match(p.chyby, /ve sloupci „Amount“ něco jiného než množství × cena/);
  assert.match(holy(p.html), /100 × 200 = 20 000, ale ve sloupci „Amount“ je 482 740/);
  const castka = pruvodce(JINA_CASTKA, CP, spolu((m, t) => zmenSloupec(t, m, 'protihodnota', 'Amount'), (m, t) => { m.menaPotvrzena = otazkaNaMenuCastky(t, m)?.klic ?? null; }));
  assert.deepEqual([castka.chyby, castka.dan], ['', 20906]); // (622 110 − 482 740) × 15 %
  const ano = pruvodce(JINA_CASTKA, CP, (m, t) => { m.menaPotvrzena = otazkaNaMenuCastky(t, m).klic; });
  assert.equal(ano.chyby, '', 'i „Ano, je“ vede k načtení');
});

test('R-75: zeptá se i u jedné měny vybrané pro celý soubor; na částku ve stejné měně nebo s vlastní měnou se neptá', () => {
  const bezMeny = JINA_CASTKA.replace(/,CZK/g, '').replace(',Currency', '');
  assert.match(pruvodce(bezMeny, CP, (m) => { m.pevne.mena = 'CZK'; }).chyby, /něco jiného než množství × cena/);
  assert.doesNotMatch(pruvodce(JINA_CASTKA.replace('482740', '20000').replace('622110', '30000'), CP).chyby, /něco jiného/);
  assert.doesNotMatch(pruvodce(JINA_CASTKA.replace('Currency', 'Price currency').replace(/CZK/g, 'USD'), CP, anoJe).chyby, /něco jiného/);
});

/* ---------- R-59 zbytek, R-77, R-48, R-58, R-51, R-47 ---------- */

test('R-59: měna jiné částky („Value currency“) se u cizí měny potvrzuje, měna celku ne', () => {
  const s = (mena) => pruvodce(radky(`Date,Type,Symbol,Quantity,Total,${mena}`, '2025-01-06,Buy,MSFT,100,20000,USD', '2026-03-02,Sell,MSFT,100,30000,USD')).chyby;
  assert.match(s('Value currency'), /Potvrď u pole Měna protihodnoty/);
  assert.equal(s('Total currency'), '');
  assert.equal(s('Měna celkem'), '');
});

test('R-77: řádky z Krakenu, které se nepřečetly, patří ke kryptu', () => {
  const v = nactiSoubor({ nazev: 'ledgers.csv', text: radky('"txid","refid","time","type","subtype","aclass","asset","amount","fee","balance"', '"L1","R1","2025-02-03 10:00:00","trade","","currency","XXBT","1.0","0","1.0"') });
  assert.equal(v.format.id, 'kraken-ledger');
  assert.ok(v.nerozpoznane.length > 0 && v.nerozpoznane.every((x) => x.druh === KRYPTO));
});

test('R-48, R-58: typy obchodů: Netflix je nákup, „close buy“ a „unstake“ se nehádá', () => {
  const p = pruvodce(radky('Date,Type,Symbol,Quantity,Total,Currency', ...['OPEN BUY', 'Buy - NETFLIX', 'CLOSE BUY', 'Close sell', 'Unstake', 'Nákup neproveden', 'Nákup se neuskutečnil', 'Return of capital', 'Returns'].map((t) => `2025-01-06,${t},CEZ,10,1000,CZK`)));
  assert.deepEqual(p.m.typy, {
    'OPEN BUY': 'nakup', 'Buy - NETFLIX': 'nakup', 'CLOSE BUY': null, 'Close sell': null, Unstake: null, 'Nákup neproveden': null, 'Nákup se neuskutečnil': null, 'Return of capital': null, Returns: null,
  });
  assert.match(p.chyby, /Urči, co znamená: „CLOSE BUY“/);
});

test('R-51: „Cancelable“ a „Never“ nejsou zrušené pokyny', () => {
  const p = pruvodce(radky('Date,Type,Symbol,Quantity,Total,Currency,Cancelled at', '2025-01-06,Buy,CEZ,10,100000,CZK,never', '2026-03-02,Sell,CEZ,10,200000,CZK,0000-00-00'));
  assert.deepEqual([p.vysledek.transakce.length, p.dan], [2, 15000]);
  const q = pruvodce(radky('Date,Type,Symbol,Quantity,Total,Currency,Cancelable', '2025-01-06,Buy,CEZ,10,100000,CZK,yes', '2026-03-02,Sell,CEZ,10,200000,CZK,yes'));
  assert.deepEqual([q.chyby, q.vysledek.transakce.length], ['', 2]);
});

/* ---------- R-69 zbytek ---------- */

test('R-69: srovnání voleb netvrdí konečnou daň, když se některé řádky nepřečetly', () => {
  const s = (navic) => {
    const text = radky('Datum;Typ;Symbol;Počet;Celkem;Měna', '6.1.2025;Nákup;CEZ;10;100000;CZK', '6.2.2025;Nákup;CEZ;10;150000;CZK', '2.3.2026;Prodej;CEZ;10;200000;CZK', ...navic);
    const stav = vychoziStav();
    stav.soubory.push({ nazev: 'x.csv', vysledek: pruvodce(text).vysledek });
    return holy(rozdilyHtml(rozdilyVoleb(stav, { kurzy, vypisy: VYPISY }, 2026, DANE), 2026).metoda);
  };
  assert.doesNotMatch(s([]), /neúplné/);
  assert.match(s(['3.3.2026;Prodej;CEZ;;50000;CZK']), /neúplné/);
});

/* ---------- Náhled: jak jsme soubor přečetli ---------- */

const NAHLED = radky('Datum;Typ;Symbol;Počet;Cena;Měna;Poplatek (CZK);Poradce', '13.01.2025;Nákup;AAPL;100;200;USD;500;Eva', '14.02.2025;Nákup;MSFT;1;400;EUR;0;Eva', '16.03.2026;Prodej;AAPL;40;300;USD;500;Eva', '17.03.2026;Vklad;;;;USD;;Eva', '18.03.2026;Prodej;;5;300;USD;0;Eva');

test('náhled: ukáže počty, součty podle měn, poplatky, období, příklady a co nástroj nepoužil', () => {
  const { nahled } = pruvodce(NAHLED, CP, anoJe);
  for (const cast of ['Zkontroluj, jak jsme soubor přečetli', '2 nákupy celkem za 20 000 USD, 400 EUR', '1 prodej celkem za 12 000 USD', 'Poplatky: celkem 1 000 CZK', 'Období: 13. 1. 2025 až 16. 3. 2026', 'Co se obchodovalo: AAPL, MSFT',
    'nákup 100 AAPL 13. 1. 2025 za 20 000 USD (200 USD za kus), poplatek 500 CZK', 'prodej 40 AAPL 16. 3. 2026 za 12 000 USD (300 USD za kus), poplatek 500 CZK',
    'Sloupce, které jsme nepoužili: „Poradce“ (Eva)', '1 řádek nepřečteme, ve výsledku nebude. Například řádek 6:', 'Schválně vynecháme 1 řádek. Například: Vklad peněz na účet']) assert.ok(nahled.includes(cast), `${cast}\n---\n${nahled}`);
});

test('náhled: neukáže se, dokud průvodci něco chybí, a místo něj je vysvětlení', () => {
  const p = pruvodce(NAHLED);
  assert.notEqual(p.chyby, '');
  assert.equal(p.nahled, null);
  assert.match(holy(p.html), /Až to vyplníš, ukážeme ti tady, jak jsme soubor přečetli/);
});

test('náhled: upozorní, když chybí prodeje, nákupy nebo částky, a prázdný výsledek nevydává za hotový', () => {
  const s = (...r) => pruvodce(radky('Datum;Typ;Symbol;Počet;Celkem;Měna;Skladem', ...r)).nahled;
  assert.match(s('6.1.2025;Nákup;CEZ;10;1000;CZK;5'), /0 prodejů.*V souboru jsme nenašli žádný prodej.*Sloupce, které jsme nepoužili: „Skladem“ \(5\)/);
  assert.match(s('6.1.2025;Prodej;CEZ;10;1000;CZK;5'), /V souboru jsme nenašli žádný nákup/);
  assert.match(s('6.1.2025;Vklad;;;1000;CZK;5'), /Nepřečetli jsme žádný obchod/);
  assert.match(pruvodce(radky('Datum;Typ;Symbol;Počet', '6.1.2025;Nákup;CEZ;10', '7.1.2026;Prodej;CEZ;10')).nahled, /U 2 obchodů jsme nenašli částku/);
});

test('náhled: co je v náhledu, to se po potvrzení načte; změna sloupce náhled přepočítá', () => {
  const { tabulka, navrh: m } = pripravMapovani(NAHLED);
  m.pevne.druh = CP;
  potvrdOtazkuVzdy(m, tabulka);
  const prvni = nactiZPruvodce({ nazev: 'x.csv', tabulka }, m);
  assert.equal(nactiZPruvodce({ nazev: 'x.csv', tabulka }, m), prvni, 'podruhé se nic nepočítá znovu');
  assert.deepEqual(prvni, nactiSoubor({ nazev: 'x.csv', text: NAHLED }, { mapovani: m }), 'výsledek je stejný jako při čtení z textu');
  const kopie = JSON.stringify(prvni);
  zmenSloupec(tabulka, m, 'poplatek', '');
  assert.equal(nactiZPruvodce({ nazev: 'x.csv', tabulka }, m).transakce[0].poplatek ?? null, null);
  assert.equal(JSON.stringify(prvni), kopie, 'starší výsledek se nezměnil');
});

test('náhled: text ze souboru se do stránky vkládá bezpečně', () => {
  const p = pruvodce(radky('Datum;Typ;Symbol;Počet;Celkem;Měna;<b>Extra</b>', '6.1.2025;Nákup;"<img src=x onerror=alert(1)>";10;1000;CZK;"<script>x</script>"', '6.1.2026;Prodej;CEZ;10;1000;CZK;a'));
  assert.ok(p.nahled);
  assert.doesNotMatch(p.html, /<img|<script|<b>Extra/);
});

test('náhled: nepoužité sloupce jsou jen ty, ve kterých něco je', () => {
  const { tabulka, navrh: m } = pripravMapovani(radky('Datum;Typ;Symbol;Počet;Celkem;Měna;Prázdný;Slovo;Číslo', '6.1.2025;Nákup;CEZ;10;1000;CZK;;ano;7'));
  assert.deepEqual(nepouziteSloupce(tabulka, m), [{ nazev: 'Číslo', priklad: '7' }, { nazev: 'Slovo', priklad: 'ano' }]);
});
