// Nálezy kola 8 (docs/revize/02-revize.md): R-79 měna poplatku, R-87 víc sloupců s poplatky, R-80 číslo pokynu není datum,
// R-75 další názvy částky, R-81 nepoužitá „Hodnota“ v náhledu, R-82 měna v názvu částky a sloupec „Datum obchodu“.
// Data jsou vymyšlená, částky spočítané ručně. Kurzy ČNB: USD 13. 1. 2025 = 24,735 a 16. 3. 2026 = 21,284.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  nactiSoubor, pripravMapovani, chybyMapovani, poznamkyMapovani, otazkaNaMenuPoplatku, odpovezMenuPoplatku, otazkaNaVicePoplatku, otazkaNaMenuDalsich,
  otazkaNaPozice, otazkaNaMenuCastky, otazkaNaPoplatek, nepouziteSloupce, zmenSloupec,
} from '../../../src/js/vypisy/formaty.js';
import { vychoziStav, spocitej } from '../../../src/js/vypisy/jadro.js';
import { novaTransakce } from '../../../src/js/vypisy/transakce.js';
import { ocenTransakce } from '../../../src/js/vypisy/oceneni.js';
import { sestavLoty } from '../../../src/js/vypisy/loty.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { mapovaniHtml } from '../../../src/js/vypisy/vystup-import.js';
import { DANE, VYPISY, kurzy, potvrdOtazkuVzdy } from './pomocnik.mjs';

const CP = 'cenny-papir';
const KRYPTO = 'kryptoaktivum';
const radky = (...r) => `${r.join('\n')}\n`;
const holy = (html) => html.replace(/<[^>]+>/g, ' ').replace(/[\s\u00a0]+/g, ' ').replace(/ ([,.:)])/g, '$1');

/** Průvodce: návrh s vybraným druhem a úpravou; měnu částky odklikne jen tam, kde se ptá vždy. */
function pruvodce(text, uprav = () => {}, druh = CP) {
  const { tabulka, navrh: m, uvod } = pripravMapovani(text);
  m.pevne.druh = druh;
  uprav(m, tabulka);
  potvrdOtazkuVzdy(m, tabulka);
  const vysledek = nactiSoubor({ nazev: 'x.csv', text }, { mapovani: m });
  const stav = vychoziStav();
  stav.soubory.push({ nazev: 'x.csv', vysledek });
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  const html = mapovaniHtml({ nazev: 'x.csv', tabulka, navrh: m, uvod }, 0);
  return {
    m, tabulka, v, vysledek, html, chyby: chybyMapovani(m, tabulka).join(' '), poznamky: poznamkyMapovani(m, tabulka).join(' '),
    nahled: html.includes('vy-precteno') ? holy(html.slice(html.indexOf('<div class="vy-precteno"'))) : null,
    dan: Math.round(vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }).vysledek.orientacniDan),
  };
}
const poplatky = (p) => p.vysledek.transakce.map((t) => [t.poplatek, t.menaPoplatku, ...(t.dalsiPoplatky ?? []).flatMap((x) => [x.poplatek, x.menaPoplatku])]);

/* ---------- R-79: poplatek, u kterého měna není ---------- */

const DEGIRO = 'Datum,Čas,Produkt,ISIN,Referenční burza,Venue,Počet,Cena,,Hodnota v domácí měně,,Hodnota CZK,Směnný kurz,Poplatek AutoFX,Transakční a/nebo poplatky třetích stran CZK,Celkem CZK,ID objednávky,';
const D_NAKUP = '13-01-2025,15:00,APPLE INC,US0378331005,NDQ,XNAS,100,200.00,USD,-20000.00,USD,-482740.00,0.0414,-1206.85,-100.00,-484046.85,,a1';
const D_PRODEJ = '16-03-2026,15:00,APPLE INC,US0378331005,NDQ,XNAS,-100,300.00,USD,30000.00,USD,622110.00,0.0482,-1555.28,-100.00,620454.72,,a2';
const zeZnamenka = (m) => { m.typZeZnamenka = 'mnozstvi'; };

test('R-79: AutoFX u Degira je v korunách a sečte se s druhým poplatkem (daň 21 129 Kč)', () => {
  const p = pruvodce(radky(DEGIRO, D_NAKUP, D_PRODEJ), zeZnamenka);
  // 30 000 × 21,284 − 1 655,28 − (20 000 × 24,735 + 1 306,85) = 140 857,87; × 15 % = 21 128,68
  assert.deepEqual([p.chyby, p.dan], ['', 21129]);
  assert.deepEqual(poplatky(p), [[1306.85, 'CZK'], [1655.28, 'CZK']]);
  assert.match(p.poznamky, /„Poplatek AutoFX“ bereme v CZK: „Celkem CZK“ se od „Hodnota CZK“ liší přesně o poplatky/);
  assert.match(p.nahled, /Poplatky: celkem 2 962,13 CZK/);
  assert.doesNotMatch(p.nahled.split('Sloupce, které jsme nepoužili')[1], /poplat[ek]+y? (AutoFX|třetích)/i);
});

test('R-79: druhý vstup z kola 8 (daň 2 015 Kč) a anglická podoba exportu v eurech', () => {
  const druhy = pruvodce(radky(DEGIRO, D_NAKUP, '16-03-2026,15:00,APPLE INC,US0378331005,NDQ,XNAS,-100,240.00,USD,24000.00,USD,510816.00,0.0470,-1277.04,-100.00,509438.96,,a2'), zeZnamenka);
  // 24 000 × 21,284 − 1 377,04 − (494 700 + 1 306,85) = 13 432,11; × 15 % = 2 014,82
  assert.deepEqual([druhy.chyby, druhy.dan], ['', 2015]);
  const eur = pruvodce(radky('Date,Time,Product,ISIN,Reference exchange,Venue,Quantity,Price,,Local value,,Value EUR,Exchange rate,AutoFX Fee,Transaction and/or third party fees EUR,Total EUR,Order ID,',
    '13-01-2025,15:00,APPLE INC,US0378331005,NDQ,XNAS,100,200.00,USD,-20000.00,USD,-19500.00,1.0256,-48.75,-2.00,-19550.75,,a1',
    '16-03-2026,15:00,APPLE INC,US0378331005,NDQ,XNAS,-100,300.00,USD,30000.00,USD,26000.00,1.1538,-65.00,-2.00,25933.00,,a2'), zeZnamenka);
  assert.deepEqual([eur.chyby, poplatky(eur)], ['', [[50.75, 'EUR'], [67, 'EUR']]]);
});

test('R-79: když součet nevychází, průvodce se na měnu poplatku zeptá a obě odpovědi platí', () => {
  // Druhý poplatek v součtu chybí: „Celkem“ se od „Hodnoty“ liší o něco jiného než o oba poplatky.
  const text = radky(DEGIRO, D_NAKUP.replace('-484046.85', '-483946.85'), D_PRODEJ.replace('620454.72', '620554.72'));
  const secti = (m) => { zeZnamenka(m); m.sectiPoplatky = 'ano'; };
  const p = pruvodce(text, secti);
  assert.match(p.chyby, /Nejde poznat, jestli je poplatek v měně CZK, nebo USD/);
  assert.match(holy(p.html), /Na řádku 2 je poplatek -1206\.85 a obchod je v USD, ale v názvu sloupce „Hodnota CZK“ je CZK/);
  const odpovez = (jak) => (m, t) => { secti(m); odpovezMenuPoplatku(t, m, jak); };
  assert.deepEqual([pruvodce(text, odpovez('sloupec')).chyby, poplatky(pruvodce(text, odpovez('sloupec')))[0]], ['', [1306.85, 'CZK']]);
  assert.deepEqual([pruvodce(text, odpovez('jinak')).chyby, poplatky(pruvodce(text, odpovez('jinak')))[0]], ['', [1206.85, 'USD', 100, 'CZK']]);
});

test('R-79: na měnu se průvodce zeptá, i když je sporný až druhý sloupec bez měny', () => {
  const text = radky('Date,Type,Symbol,Quantity,Price,Currency,Fee,Exchange fee,Hodnota CZK', '2025-01-13,Buy,CEZ,100,900,CZK,50,0,90000', '2026-03-16,Buy,AAPL,100,300,USD,0,212.84,638520');
  const p = pruvodce(text);
  assert.deepEqual(otazkaNaMenuPoplatku(p.tabulka, p.m)?.sloupce, ['Fee', 'Exchange fee']);
  assert.match(holy(p.html), /V jaké měně je poplatek ve sloupcích „Fee“ a „Exchange fee“\?/);
  const po = pruvodce(text, (m, t) => odpovezMenuPoplatku(t, m, 'sloupec'));
  assert.deepEqual([po.chyby, poplatky(po)], ['', [[50, 'CZK'], [212.84, 'CZK']]]);
});

test('R-79: poplatek bez měny vede k otázce i u názvu se dvěma měnami; bez jiné měny v souboru se průvodce neptá', () => {
  const druhOtazky = (hlavicka, radek) => { const { tabulka, navrh: m } = pripravMapovani(radky(hlavicka, radek)); m.pevne.druh = CP; return otazkaNaMenuPoplatku(tabulka, m)?.druh ?? null; };
  assert.equal(druhOtazky('Date,Type,Symbol,Quantity,Price,Currency,Fee USD/CZK', '2025-01-13,Buy,AAPL,100,200,USD,500'), 'ucet');
  assert.equal(druhOtazky('Date,Type,Symbol,Quantity,Price,Currency,Fee,Hodnota CZK', '2025-01-13,Buy,AAPL,100,200,USD,500,494700'), 'ucet');
  for (const [hlavicka, radek] of [
    ['Date,Type,Symbol,Quantity,Price,Currency,Fee', '2025-01-13,Buy,AAPL,100,200,USD,5'],
    ['Date,Type,Symbol,Quantity,Price (USD),Total (USD),Fee', '2025-01-13,Buy,AAPL,100,200,20000,5'],
    ['Date,Type,Symbol,Quantity,Price,Currency,Fee,Hodnota CZK', '2025-01-13,Buy,AAPL,100,200,USD,0,494700'], // nulový poplatek
    ['Date,Type,Symbol,Quantity,Price,Currency,Fee,Kurz CZK', '2025-01-13,Buy,AAPL,100,200,USD,5,24.735'], // kurz měnu poplatku neříká
    ['Date,Type,Symbol,Quantity,Price,Currency,Fee (CZK),Hodnota CZK', '2025-01-13,Buy,AAPL,100,200,USD,500,494700'],
  ]) assert.equal(druhOtazky(hlavicka, radek), null, hlavicka);
});

test('zkratka v závorce, která říká druh poplatku, není neznámá mince', () => {
  const p = pruvodce(radky('Date,Type,Symbol,Quantity,Price,Currency,Commission,Fee (SEC)', '2025-01-13,Buy,AAPL,100,200,USD,5,0', '2026-03-16,Sell,AAPL,100,300,USD,5,0.83'), (m) => { m.sectiPoplatky = 'ano'; });
  assert.deepEqual([p.chyby, poplatky(p)], ['', [[5, 'USD'], [5.83, 'USD']]]);
});

/* ---------- R-87: víc sloupců s poplatky ---------- */

test('R-87: poplatky ve víc měnách se sečtou, každý svým kurzem (Fio)', () => {
  const p = pruvodce(radky('Datum obchodu;Směr;Symbol;Cena;Počet;Měna;Objem v CZK;Poplatky v CZK;Objem v USD;Poplatky v USD',
    '13.1.2025;Nákup;AAPL;200;100;USD;;;-20000;10', '16.3.2026;Prodej;AAPL;300;100;USD;;;30000;10',
    '13.1.2025;Nákup;CEZ;900;10;CZK;-9000;50;;', '16.3.2026;Prodej;CEZ;1200;10;CZK;12000;60;;'));
  // AAPL: 30 000 × 21,284 − 212,84 − (494 700 + 247,35) = 143 359,81; ČEZ: 12 000 − 60 − 9 050 = 2 890; × 15 % = 21 937,47
  assert.deepEqual([p.chyby, p.dan], ['', 21937]);
  assert.deepEqual(poplatky(p), [[10, 'USD'], [10, 'USD'], [50, 'CZK'], [60, 'CZK']]);
  assert.equal(p.m.sloupce.datum, 'Datum obchodu');
  assert.match(holy(p.html), /Na žádném řádku není vyplněný víc než jeden/);
});

test('R-87: tentýž poplatek ve dvou měnách se nesečte sám, průvodce se zeptá', () => {
  const text = radky('Date,Type,Symbol,Quantity,Price,Currency,Fee (USD),Fee (CZK)', '2025-01-13,Buy,AAPL,100,200,USD,10,247.35', '2026-03-16,Sell,AAPL,100,300,USD,10,212.84');
  const p = pruvodce(text);
  assert.match(p.chyby, /Poplatky jsou i ve sloupci „Fee \(CZK\)“\. Vyber u pole Poplatek, jestli je máme sečíst/);
  assert.match(holy(p.html), /Na řádku 2 je „Fee \(USD\)“ 10 a „Fee \(CZK\)“ 247\.35\. Když je to tentýž poplatek ve dvou měnách/);
  assert.equal(p.nahled, null);
  const ne = pruvodce(text, (m) => { m.sectiPoplatky = 'ne'; });
  // 638 520 − 212,84 − (494 700 + 247,35) = 143 359,81; × 15 % = 21 503,97
  assert.deepEqual([ne.chyby, ne.dan, poplatky(ne)], ['', 21504, [[10, 'USD'], [10, 'USD']]]);
  assert.match(ne.nahled, /Sloupce, které jsme nepoužili: „Fee \(CZK\)“/);
  const ano = pruvodce(text, (m) => { m.sectiPoplatky = 'ano'; });
  // totéž, ale poplatky dvakrát: 143 359,81 − 460,19 = 142 899,62; × 15 % = 21 434,94
  assert.deepEqual([ano.chyby, ano.dan, poplatky(ano)[0]], ['', 21435, [10, 'USD', 247.35, 'CZK']]);
  assert.match(ano.nahled, /poplatky 10 USD a 247,35 CZK/);
});

test('R-87: poplatek započítaný v částce se odečítá ze všech sloupců', () => {
  const text = radky('Date,Type,Symbol,Quantity,Price,Total,Currency,Commission,Exchange fee', '2025-01-13,Buy,CEZ,100,900,90075,CZK,50,25', '2026-03-16,Sell,CEZ,100,1200,119925,CZK,50,25');
  const p = pruvodce(text, (m) => { m.sectiPoplatky = 'ano'; });
  assert.equal(otazkaNaPoplatek(p.tabulka, p.m).poplatek, 75);
  const ano = pruvodce(text, (m) => { m.sectiPoplatky = 'ano'; m.poplatekVCastce = 'ano'; });
  assert.deepEqual(ano.vysledek.transakce.map((t) => [t.protihodnota, t.poplatek]), [[90000, 75], [120000, 75]]);
  assert.equal(ano.dan, 4478); // (120 000 − 75 − 90 075) × 15 % = 4 477,50
});

test('R-87: další poplatek bez měny u poplatku s měnou: otázka; nečitelné číslo řádek nezahodí potichu', () => {
  const text = (n) => radky('Date,Type,Symbol,Quantity,Price,Currency,Fee (CZK),Exchange fee', `2025-01-13,Buy,AAPL,100,200,USD,100,${n}`, '2026-03-16,Sell,AAPL,100,300,USD,100,5');
  const secti = (m) => { m.sectiPoplatky = 'ano'; };
  const p = pruvodce(text(5), secti);
  assert.match(p.chyby, /poplatek ve sloupci „Exchange fee“ v měně CZK, nebo USD/);
  assert.equal(otazkaNaMenuDalsich(p.tabulka, p.m).priklad, 'CZK');
  assert.doesNotMatch(holy(p.html), /bereme stejnou jako u obchodu/, 'dokud se na měnu ptáme, netvrdíme ji');
  const [obchod, ucet] = ['obchod', 'CZK'].map((menaDalsich) => pruvodce(text(5), (m) => { secti(m); m.menaDalsich = menaDalsich; }));
  assert.deepEqual([obchod.chyby, poplatky(obchod)[0], ucet.chyby, poplatky(ucet)[0]], ['', [100, 'CZK', 5, 'USD'], '', [105, 'CZK']]);
  const vadne = pruvodce(text('pět'), (m) => { secti(m); m.menaDalsich = 'obchod'; });
  assert.match(vadne.vysledek.nerozpoznane[0].duvod, /Poplatek „pět“ ve sloupci „Exchange fee“ se nepodařilo přečíst/);
});

test('R-87: jiný vybraný poplatek zapomene odpověď na sčítání; bez poplatku se nic nesčítá', () => {
  const { tabulka, navrh: m } = pripravMapovani(radky('Date,Type,Symbol,Quantity,Price,Currency,Fee (USD),Fee (CZK)', '2025-01-13,Buy,AAPL,100,200,USD,10,247.35'));
  m.sectiPoplatky = 'ano';
  zmenSloupec(tabulka, m, 'poplatek', 'Fee (CZK)');
  assert.deepEqual([m.sectiPoplatky, m.pevne.menaPoplatku, otazkaNaVicePoplatku(tabulka, m).zvoleno], [null, 'CZK', null]);
  zmenSloupec(tabulka, m, 'poplatek', '');
  assert.equal(otazkaNaVicePoplatku(tabulka, m), null);
});

test('R-87: poplatek v minci a druhý v běžné měně: mince ubudou a koruny jdou do nákladů', () => {
  const t = (x) => novaTransakce({ druh: KRYPTO, platforma: 'P', aktivum: 'BTC', mnozstvi: 1, mena: 'CZK', ...x }).tx;
  const nakup = t({ id: 'n', typ: 'nakup', datum: '2025-01-13', protihodnota: 1000, poplatek: 0.01, menaPoplatku: 'BTC', dalsiPoplatky: [{ poplatek: 20, menaPoplatku: 'CZK' }, { poplatek: 5, menaPoplatku: 'CZK' }, { poplatek: 0, menaPoplatku: 'EUR' }] });
  assert.deepEqual([nakup.poplatek, nakup.menaPoplatku, nakup.dalsiPoplatky], [0.01, 'BTC', [{ poplatek: 25, menaPoplatku: 'CZK' }]]);
  const prodej = t({ id: 'p', typ: 'prodej', datum: '2026-03-16', mnozstvi: 0.5, protihodnota: 900, dalsiPoplatky: [{ poplatek: 7, menaPoplatku: 'CZK' }] });
  assert.deepEqual([prodej.poplatek, prodej.menaPoplatku, prodej.dalsiPoplatky], [7, 'CZK', undefined]);
  const { loty, realizace } = sestavLoty(ocenTransakce([nakup, prodej], { kurzy, zpusobKurzu: 'denni' }));
  assert.deepEqual([loty[0].mnozstvi, loty[0].cenaKc ?? loty[0].nakladyKc, realizace[0].vydajeProdejeKc], [0.99, 1025, 7]);
});

test('R-87: u poplatku bez měny i u opačného znaménka průvodce řekne, co s nimi udělá', () => {
  const text = (a, b) => radky('Date,Type,Symbol,Quantity,Price,Currency,Commission,Exchange fee', `2025-01-13,Buy,AAPL,100,200,USD,-5,${a}`, `2026-03-16,Sell,AAPL,100,300,USD,-5,${b}`);
  const stejne = holy(pruvodce(text(-1, -1)).html);
  assert.match(stejne, /U „Exchange fee“ měna v souboru není, bereme stejnou jako u obchodu/);
  assert.doesNotMatch(stejne, /opačné znaménko/);
  assert.match(holy(pruvodce(text(-1, 0.4)).html), /Na řádku 3 je „Commission“ -5 a „Exchange fee“ 0\.4\..*Jeden z nich má opačné znaménko/);
});

/* ---------- R-80, R-75, R-81, R-82 ---------- */

test('R-80: dlouhé číslo pokynu nebo účtu není datum, čas zapsaný číslem v pojmenovaném sloupci ano', () => {
  const otazka = (nazev, a, b) => { const { tabulka, navrh: m } = pripravMapovani(radky(`Date,Type,Symbol,Quantity,Price,Currency,${nazev}`, `2025-01-13,Buy,AAPL,100,200,USD,${a}`, `2026-03-16,Buy,AAPL,100,300,USD,${b}`)); return otazkaNaPozice(tabulka, m); };
  for (const nazev of ['Order ID', 'Position ID', 'User_ID', 'Číslo účtu']) for (const [a, b] of [['4829471532', '4829471533'], ['1736765000123', '1736765000124']]) assert.equal(otazka(nazev, a, b), null, `${nazev} ${a}`);
  assert.deepEqual(otazka('Settled time', '1786765000', '1796765000')?.sloupce, ['Date', 'Settled time']);
  assert.deepEqual(otazka('Do', '2026-01-13', '2027-03-16')?.sloupce, ['Date', 'Do']);
});

test('R-75: průvodce se zeptá i u „Hodnota“, „Cena celkem“ a dalších názvů částky', () => {
  for (const nazev of ['Hodnota', 'Cena celkem', 'Celková cena', 'Total price', 'Market value', 'Sum', 'Debit', 'Consideration']) {
    const text = radky(`Datum;Typ;Symbol;Počet;Cena;${nazev};Měna`, '13.1.2025;Nákup;AAPL;100;200;482740;CZK', '16.3.2026;Prodej;AAPL;100;300;622110;CZK');
    const p = pruvodce(text);
    const o = otazkaNaMenuCastky(p.tabulka, p.m);
    assert.deepEqual([o?.jinaCastka, o?.vedle], [true, nazev], nazev);
    // Po výběru sloupce s částkou: (622 110 − 482 740) × 15 % = 20 905,50
    const po = pruvodce(text, (m, t) => zmenSloupec(t, m, 'protihodnota', nazev));
    assert.equal(po.dan, 20906, nazev);
  }
});

test('R-75: částka, která s množstvím × cena souhlasí, ani jednotková cena otázku nevyvolá', () => {
  for (const [nazev, a, b] of [['Cena celkem', 20000, 30000], ['Hodnota', 20000, 30000], ['Average price', 180, 180], ['Limit price', 1, 1]]) {
    const { tabulka, navrh: m } = pripravMapovani(radky(`Datum;Typ;Symbol;Počet;Cena;${nazev};Měna`, `13.1.2025;Nákup;CEZ;100;200;${a};CZK`, `16.3.2026;Prodej;CEZ;100;300;${b};CZK`));
    assert.equal(otazkaNaMenuCastky(tabulka, m), null, nazev);
  }
});

test('R-81: „Hodnota“, kterou nástroj použije jen u směn, je bez směn mezi nepoužitými', () => {
  const p = pruvodce(radky('Datum;Typ;Symbol;Počet;Cena;Hodnota;Měna', '13.1.2025;Nákup;CEZ;100;200;20000;CZK', '16.3.2026;Prodej;CEZ;100;300;30000;CZK'));
  assert.equal(p.m.sloupce.hodnota, 'Hodnota');
  assert.match(p.nahled, /Sloupce, které jsme nepoužili: „Hodnota“ \(20000\)/);
  assert.deepEqual(nepouziteSloupce(p.tabulka, p.m, { smeny: true }), []);
  const smena = pruvodce(radky('Datum;Typ;Aktivum;Množství;Protihodnota;Měna;Hodnota v Kč', '13.1.2025;Směna;BTC;1;20;ETH;2000000'), undefined, KRYPTO);
  assert.doesNotMatch(smena.nahled, /nepoužili/);
});

test('R-82: otázka na měnu částky řekne, že název sloupce má jinou měnu', () => {
  const p = pruvodce(radky('Date,Type,Symbol,Quantity,Total (CZK),Price currency', '2025-01-13,Buy,AAPL,100,482740,USD', '2026-03-16,Sell,AAPL,100,622110,USD'));
  assert.match(holy(p.html), /Sloupec „Total \(CZK\)“ má v názvu CZK\. Když platí název, vyber u pole Měna protihodnoty „V souboru není“ a pod tím CZK/);
  const rada = pruvodce(radky('Date,Type,Symbol,Quantity,Total (CZK),Price currency', '2025-01-13,Buy,AAPL,100,482740,USD', '2026-03-16,Sell,AAPL,100,622110,USD'), (m, t) => { zmenSloupec(t, m, 'mena', ''); m.pevne.mena = 'CZK'; });
  assert.deepEqual([rada.chyby, rada.dan], ['', 20906]);
  const stejna = pruvodce(radky('Date,Type,Symbol,Quantity,Total (USD),Price currency', '2025-01-13,Buy,AAPL,100,20000,USD', '2026-03-16,Sell,AAPL,100,30000,USD'));
  assert.doesNotMatch(holy(stejna.html), /má v názvu/);
});
