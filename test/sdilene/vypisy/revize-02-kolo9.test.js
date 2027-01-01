// Nálezy R-65 až R-71 ze závěrečné nezávislé kontroly (docs/revize/02-revize.md). Data jsou vymyšlená, částky
// spočítané ručně. Kurzy ČNB použité ve výpočtech: EUR 6. 1. 2025 = 25,16, 3. 2. 2025 = 25,245 a 2. 3. 2026 = 24,275;
// USD 6. 1. 2025 = 24,137 a 2. 3. 2026 = 20,737.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, pripravMapovani, chybyMapovani, poznamkyMapovani, otazkaNaMenu, zmenSloupec } from '../../../src/js/vypisy/formaty.js';
import { prectiCislo } from '../../../src/js/vypisy/hodnoty.js';
import { jednotkaCisla, souhlasiJednotka, aktivumZMnozstvi } from '../../../src/js/vypisy/jednotky.js';
import { uzavrenePozice } from '../../../src/js/vypisy/uzavrene-pozice.js';
import { nactiTabulku } from '../../../src/js/vypisy/csv.js';
import { vychoziStav, spocitej } from '../../../src/js/vypisy/jadro.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { mapovaniHtml, kontrolaHtml, souboryHtml } from '../../../src/js/vypisy/vystup-import.js';
import { vetaCeka, listaCeka, varovaniCeka } from '../../../src/js/vypisy/html.js';
import { limityHtml, simulaceHtml, vysledekHlidace } from '../../../src/nastroje/hlidac-casoveho-testu/vystup.js';
import { vystupB, hlavaZrcadla } from '../../../src/nastroje/dac8-zrcadlo/vystup.js';
import { DANE, VYPISY, cti, kurzy, stavZ, vypocet } from './pomocnik.mjs';

const CP = 'cenny-papir';
const KRYPTO = 'kryptoaktivum';
const radky = (...r) => `${r.join('\n')}\n`;
const holy = (html) => html.replace(/<[^>]+>/g, ' ').replace(/[\s\u00a0]+/g, ' ');
const json = (cesta) => JSON.parse(cti(cesta));
const dac8 = json('src/_data/zmeny2027.json').find((z) => z.id === 'dac8');

/** Průvodce: návrh s vybraným druhem a úpravou, texty, které brání načtení, a výsledek. */
function pruvodce(text, uprav = () => {}, druh = CP) {
  const { tabulka, navrh: m, uvod, pozice } = pripravMapovani(text);
  m.pevne.druh = druh;
  uprav(m, tabulka);
  const vysledek = nactiSoubor({ nazev: 'x.csv', text }, { mapovani: m });
  const stav = vychoziStav();
  stav.soubory.push({ nazev: 'x.csv', vysledek });
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  return {
    m, tabulka, v, stav, vysledek, pozice, chyby: chybyMapovani(m, tabulka).join(' '), otazka: otazkaNaMenu(tabulka, m),
    poznamky: poznamkyMapovani(m, tabulka).join(' '),
    html: mapovaniHtml({ nazev: 'x.csv', tabulka, navrh: m, uvod }, 0),
    dan: Math.round(vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }).vysledek.orientacniDan),
  };
}
const sloupec = (...dvojice) => (m, t) => { for (let i = 0; i < dvojice.length; i += 2) zmenSloupec(t, m, dvojice[i], dvojice[i + 1]); };
const jednaMena = (kod) => (m, t) => { zmenSloupec(t, m, 'mena', ''); m.pevne.mena = kod; };
const spolu = (...upravy) => (m, t) => { for (const u of upravy) u(m, t); };
const pozicni = (text) => uzavrenePozice(nactiTabulku(text));

/* ---------- R-65: nákup i prodej na jednom řádku ---------- */

const XTB = radky('Position;Symbol;Type;Volume;Open time;Open price;Close time;Close price;Purchase value;Sale value;Commission;Gross P/L',
  '900001;AAPL.US;BUY;10;16.01.2025 16:00:00;200;13.03.2026 16:00:00;300;48274;62211;0;13937',
  '900002;CEZ.CZ;BUY;100;16.01.2025 10:00:00;900;13.03.2026 10:00:00;1500;90000;150000;0;60000');

test('R-65: soubor s nákupem i prodejem na jednom řádku průvodce nepustí a řekne proč', () => {
  const p = pruvodce(XTB, spolu(sloupec('datum', 'Open time', 'protihodnota', 'Purchase value'), jednaMena('CZK')));
  assert.match(p.chyby, /^Na jednom řádku je nákup i prodej \(sloupce „Open time“, „Close time“, „Open price“, „Close price“\)/);
  const text = holy(p.html);
  assert.match(text, /Tenhle soubor nástroj neumí načíst: x\.csv/);
  assert.match(text, /Stáhni od brokera seznam jednotlivých obchodů/);
  assert.match(text, /Je na každém řádku opravdu jen jeden obchod\?/);
  assert.doesNotMatch(p.html, /pouzit-mapovani|data-map-sloupec/, 'formulář ani tlačítko tam nejsou');
  assert.match(p.html, /<th scope="col">Close price<\/th>/, 'náhled souboru zůstal');
  // Pojistka v převodu: kdyby se mapování použilo stejně, řádky nezmizí.
  assert.deepEqual([p.vysledek.transakce.length, p.vysledek.nerozpoznane.length], [0, 2]);
});

test('R-65: soubor, který načíst nejde, je tak popsaný v seznamu souborů, v kontrole i ve výsledku', () => {
  const stav = stavZ(['2025-01-10;nakup;akcie;CEZ;10;10000;CZK;;;;;Broker;']);
  stav.soubory.push({ nazev: 'xtb.csv', vysledek: pripravMapovani(XTB), text: XTB });
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  assert.match(souboryHtml(v), /Není načtený: na jednom řádku je nákup i prodej/);
  assert.match(holy(kontrolaHtml(v, stav, { vypisy: VYPISY })), /„xtb\.csv“: na jednom řádku je nákup i prodej, takový soubor nástroj neumí/);
  assert.equal(vetaCeka(v), 'Výsledek je bez souboru „xtb.csv“: nástroj ho neumí načíst, v kroku 1 je proč.');
});

test('R-65: poznají se různé názvy sloupců s otevřením a uzavřením', () => {
  for (const [nazev, text] of Object.entries({
    eToro: radky('Position ID,Action,Amount,Units,Open Date,Close Date,Leverage,Profit,Open Rate,Close Rate', '1,Buy Apple,1000,5,01/02/2025 10:00:00,02/03/2026 10:00:00,1,100,200,220'),
    'realizované zisky': radky('Date acquired,Date sold,Symbol,Quantity,Cost basis,Amount,Realised PnL', '2025-01-02,2026-03-02,AAPL,10,2000,3000,1000'),
    'nákup a prodej česky': radky('Titul;Počet kusů;Datum nákupu;Nákupní cena;Datum prodeje;Prodejní cena', 'CEZ;10;5.1.2025;900;2.3.2026;1200'),
    'otevření a uzavření česky': radky('Instrument;Čas otevření;Otevírací cena;Čas uzavření;Uzavírací cena;Objem', 'CEZ;5.1.2025 10:00;900;2.3.2026 10:00;1200;10'),
    'jen hodnota nákupu a prodeje': radky('Symbol,Quantity,Purchase value,Sale value,Date', 'AAPL,10,2000,3000,2026-03-02'),
    'datum prodeje a nákupní náklady': radky('Asset,Quantity,Date sold,Cost basis,Proceeds', 'BTC,1,2026-03-02,100,200'),
    'vstup a výstup': radky('Symbol,Qty,Entry time,Entry price,Exit time,Exit price', 'AAPL,10,2025-01-02,200,2026-03-02,300'),
  })) assert.ok(pozicni(text), nazev);
});

test('R-65: běžné výpisy s podobnými názvy sloupců se nezamknou', () => {
  for (const [nazev, text] of Object.entries({
    'otevřené pozice': radky('Symbol;Type;Volume;Open time;Open price;Market price;Purchase value', 'AAPL.US;BUY;10;16.01.2025 16:00:00;200;300;48274'),
    'uzavření je u všech prázdné': radky('Symbol;Type;Volume;Open time;Open price;Close time;Close price', 'AAPL.US;BUY;10;16.01.2025 16:00:00;200;;'),
    'čas zadání a dokončení pokynu': radky('Order ID,Open time,Close time,Type,Pair,Price,Vol,Cost', '1,2026-03-02 10:00:00,2026-03-02 10:01:00,buy,BTC/EUR,50000,0.1,5000'),
    'závěrečná cena a pořizovací náklady': radky('Symbol,TradeDate,Buy/Sell,Quantity,TradePrice,Proceeds,ClosePrice,CostBasis,Open/CloseIndicator', 'AAPL,2026-03-02,SELL,10,200,2000,201,1500,C'),
    'denní ceny z burzy': radky('Date,Type,Symbol,Quantity,Total,Open price,High,Low,Close price', '2026-03-02,Buy,AAPL,10,2000,199,202,198,201'),
    'nákupní cena jen u prodeje': radky('Date,Type,Symbol,Quantity,Purchase price,Sale price', '2025-03-02,Buy,AAPL,10,200,', '2026-03-02,Sell,AAPL,10,200,300'),
    'dvě strany směny': radky('Date,Buy amount,Buy currency,Sell amount,Sell currency', '2026-03-02,1,BTC,50000,EUR'),
  })) assert.equal(pozicni(text), null, nazev);
});

/* ---------- R-66: mince u čísla ---------- */

const BINANCE = radky('Date(UTC),Pair,Side,Price,Executed,Amount,Fee',
  '2025-02-03 10:00:00,SHIBEUR,BUY,0.000015,20000000SHIB,300.00EUR,20000SHIB',
  '2026-03-02 10:00:00,SHIBEUR,SELL,0.000275,19980000SHIB,5494.50EUR,5.49EUR');

test('R-66: poplatek v nakoupené minci sníží množství, nepočítá se v eurech (daň 18 851 Kč)', () => {
  // Příjem 5 494,50 × 24,275 = 133 378,99; poplatek 5,49 × 24,275 = 133,27; náklady 300 × 25,245 = 7 573,50;
  // zisk 125 672,22 × 15 % = 18 851 Kč.
  const rucne = pruvodce(BINANCE, spolu(sloupec('aktivum', 'Pair', 'mnozstvi', 'Executed', 'protihodnota', 'Amount', 'poplatek', 'Fee'), jednaMena('EUR'), (m) => { m.poplatekVCastce = 'ne'; }), KRYPTO);
  assert.deepEqual([rucne.chyby, rucne.dan], ['', 18851]);
  // Bez jediné změny sloupců: pár, měny i minci u poplatku průvodce navrhne sám.
  const sam = pruvodce(BINANCE, (m) => { m.poplatekVCastce = 'ne'; }, KRYPTO);
  assert.deepEqual([sam.chyby, sam.poznamky, sam.dan], ['', '', 18851]);
  assert.deepEqual(sam.vysledek.transakce.map((t) => [t.aktivum, t.mnozstvi, t.mena, t.poplatek, t.menaPoplatku]), [['SHIB', 20000000, 'EUR', 20000, 'SHIB'], ['SHIB', 19980000, 'EUR', 5.49, 'EUR']]);
});

test('R-66: pár s jinou mincí u množství se nepočítá a je řečeno proč', () => {
  const p = pruvodce(BINANCE.replace('19980000SHIB', '19980000PEPE'), (m) => { m.sloupce.aktivum = 'Pair'; m.poplatekVCastce = 'ne'; }, KRYPTO);
  assert.match(p.poznamky, /Na řádku 3 je u množství napsané „PEPE“, ale aktivum je „SHIBEUR“/);
  assert.match(p.vysledek.nerozpoznane[0].duvod, /U množství je napsané „PEPE“/);
  assert.equal(p.vysledek.transakce.length, 1);
});

test('R-66: množství v penězích se nevezme jako počet kusů', () => {
  assert.deepEqual(aktivumZMnozstvi('BTC', '300.00EUR', KRYPTO).rozpor, { text: 'EUR', kod: 'EUR' });
  assert.deepEqual(aktivumZMnozstvi('AAPL', '$300', CP).rozpor, { text: '$', kod: 'USD' });
  for (const [aktivum, mnozstvi, druh, spravne] of [['SHIBEUR', '10SHIB', KRYPTO, 'SHIB'], ['BTC/USDT', '0.5 BTC', KRYPTO, 'BTC'], ['XBT', '0.5BTC', KRYPTO, 'XBT'], ['Bitcoin', '0.5BTC', KRYPTO, 'BTC'],
    ['EUR', '300 EUR', KRYPTO, 'EUR'], ['AAPL', '10 ks', CP, 'AAPL'], ['AAPL', '10 shares', CP, 'AAPL'], ['BTC', '0.5 bitcoin', KRYPTO, 'BTC'], ['BTC', '0.5', KRYPTO, 'BTC']]) {
    assert.deepEqual(aktivumZMnozstvi(aktivum, mnozstvi, druh), { aktivum: spravne, rozpor: null }, `${aktivum} ${mnozstvi}`);
  }
});

/* ---------- R-67: měna u čísla ---------- */

const SYMBOLY = radky('Symbol,Type,Quantity,Price,Value,Fees,Date',
  'BTC,Buy,0.5,"€40,000.00","€20,000.00",€0.00,"Jan 6, 2025, 10:00:00 AM"', 'ETH,Buy,2,"$3,000.00","$6,000.00",$0.00,"Jan 6, 2025, 11:00:00 AM"',
  'BTC,Sell,0.5,"€60,000.00","€30,000.00",€0.00,"Mar 2, 2026, 10:00:00 AM"', 'ETH,Sell,2,"$4,000.00","$8,000.00",$0.00,"Mar 2, 2026, 11:00:00 AM"');

test('R-67: eura i dolary jen jako symbol u částky se přečtou samy (vstup A, 36 919 Kč)', () => {
  // (30 000 × 24,275 − 20 000 × 25,16) + (8 000 × 20,737 − 6 000 × 24,137) = 225 050 + 21 074 = 246 124; × 15 % = 36 919 Kč.
  const p = pruvodce(SYMBOLY, () => {}, KRYPTO);
  assert.deepEqual([p.m.sloupce.mena, p.chyby, p.dan], ['Value (měna u čísla)', '', 36919]);
  assert.match(p.html, /<option value="Value \(měna u čísla\)" selected>Value \(měna u čísla\) – EUR, USD<\/option>/);
  // Sloupce, které průvodce doplnil, nejsou v náhledu souboru ani v textu nerozpoznaných řádků.
  assert.doesNotMatch(p.html, /<th scope="col">[^<]*měna u čísla/);
  assert.equal((p.html.match(/<option value="Fees \(měna u čísla\)"/g) ?? []).length, 1, 'měna poplatku je v nabídce jen u poplatku');
});

test('R-67: jedna měna pro celý soubor, i když jsou u částek dvě: průvodce se zeptá a bez potvrzení řádky nezapočítá', () => {
  const p = pruvodce(SYMBOLY, jednaMena('EUR'), KRYPTO);
  assert.match(p.chyby, /Na řádcích 3, 5 je ve sloupci „Value“ napsané „\$6,000\.00“, ale zvolená měna je EUR/);
  assert.match(holy(p.html), /U částky je napsané „\$“\. Je přesto v měně EUR\?.*vyber u pole Měna protihodnoty sloupec „Value \(měna u čísla\)“/);
  assert.equal(p.vysledek.transakce.length, 2);
  assert.match(p.vysledek.nerozpoznane[0].duvod, /je napsané „\$6,000\.00“, ale podle nastavení je to v měně EUR/);
  assert.equal(p.vysledek.nerozpoznane[0].text.split(' | ').length, 7, 'v textu řádku je jen to, co je v souboru');
  // Když to uživatel potvrdí, platí jeho volba.
  const potvrzeno = pruvodce(SYMBOLY, spolu(jednaMena('EUR'), (m, t) => { m.menaPotvrzena = otazkaNaMenu(t, m).klic; }), KRYPTO);
  assert.deepEqual([potvrzeno.chyby, potvrzeno.vysledek.transakce.length], ['', 4]);
});

const V_KC = radky('Datum,Typ,Kryptoměna,Množství,Měna,Celkem', '6.1.2025,Nákup,ETH,2,EUR,150 600 Kč', '2.3.2026,Prodej,ETH,2,EUR,170 100 Kč');

test('R-67: sloupec Měna říká EUR, ale u částky je Kč: průvodce se zeptá, co platí (vstup B, 2 925 Kč)', () => {
  const p = pruvodce(V_KC, () => {}, KRYPTO);
  assert.equal(p.m.sloupce.mena, null);
  assert.match(p.chyby, /víc sloupců s měnou: „Měna“, „Celkem \(měna u čísla\)“.*měna napsaná v buňce přímo za číslem nebo před ním/);
  // (170 100 − 150 600) × 15 % = 2 925 Kč.
  const kc = pruvodce(V_KC, sloupec('mena', 'Celkem (měna u čísla)'), KRYPTO);
  assert.deepEqual([kc.chyby, kc.dan], ['', 2925]);
  assert.match(pruvodce(V_KC, sloupec('mena', 'Měna'), KRYPTO).chyby, /napsané „150 600 Kč“, ale zvolená měna je EUR/);
});

test('R-67: když měna u čísla souhlasí se sloupcem Měna, průvodce se na nic neptá', () => {
  const p = pruvodce(V_KC.replaceAll('EUR', 'CZK'), () => {}, KRYPTO);
  assert.deepEqual([p.m.sloupce.mena, p.otazka, p.chyby, p.dan], ['Měna', null, '', 2925]);
  // „$“ může být i kanadský dolar.
  const cad = pruvodce(radky('Date,Type,Symbol,Quantity,Currency,Total', '2025-01-06,Buy,RY,10,CAD,"$1,000.00"', '2026-03-02,Sell,RY,10,CAD,"$1,500.00"'));
  assert.deepEqual([cad.m.sloupce.mena, cad.chyby], ['Currency', '']);
});

test('R-67: měna, u které nejde poznat, která to je, se nehádá', () => {
  const kr = radky('Date,Type,Symbol,Quantity,Total,Fee', '2025-01-06,Buy,VOLV,10,1 000 kr,5 kr', '2026-03-02,Sell,VOLV,10,1 500 kr,5 kr');
  assert.match(pruvodce(kr).chyby, /Vyber sloupec s měnou protihodnoty, nebo jednu měnu/);
  const sek = pruvodce(kr, jednaMena('SEK'));
  assert.deepEqual([sek.vysledek.transakce.map((t) => [t.mena, t.menaPoplatku]), sek.vysledek.nerozpoznane], [[['SEK', 'SEK'], ['SEK', 'SEK']], []]);
  // Poplatek v „kr“ u obchodu v eurech: měnu poplatku musí říct uživatel.
  const eur = pruvodce(kr.replace(/(1 .00) kr/g, '$1 €'));
  assert.match(eur.chyby, /ve sloupci „Fee“ napsané „5 kr“/);
  assert.match(eur.vysledek.nerozpoznane[0].duvod, /„5 kr“ a nejde poznat, která měna to je/);
});

test('R-67: platí i pro vzorovou šablonu: jiná měna u čísla řádek nezapočítá', () => {
  const { v } = vypocet(['2025-01-06;nakup;krypto;ETH;2;150 600 Kč;EUR;;;;;Burza;', '2025-01-07;nakup;krypto;ETH;2;150 600 Kč;CZK;;;;;Burza;'], 2026);
  assert.deepEqual([v.transakce.length, v.nerozpoznane.length], [1, 1]);
  assert.match(v.nerozpoznane[0].duvod, /Ve sloupci „protihodnota“ je napsané „150 600 Kč“, ale podle nastavení je to v měně EUR/);
});

test('R-66 a R-67: co je a co není měna u čísla', () => {
  const kod = (t) => jednotkaCisla(t)?.kod;
  for (const [text, mena] of [['€40,000.00', 'EUR'], ['150 600 Kč', 'CZK'], ['1 500,- Kč', 'CZK'], ['20000SHIB', 'SHIB'], ['5.49EUR', 'EUR'], ['-$12.50', 'USD'], ['US$12.50', 'USD'], ['C$5', 'CAD'], ['12 USD per share', 'USD'], ['12.50 USD/share', 'USD'],
    ['250p', 'GBp'], ['£2.50', 'GBP'], ['100 zł', 'PLN'], ['10 korun', 'CZK'], ['100 1INCH', '1INCH'], ['Ξ1.5', 'ETH'], ['100 kr', null], ['¥500', null], ['5 dolarů', null]]) assert.equal(kod(text), mena, text);
  for (const text of ['10', '1E-05', '10 ks', '10 shares', '12,5 %', '-5', '', 'EUR']) assert.equal(jednotkaCisla(text), null, text);
  assert.ok(souhlasiJednotka(jednotkaCisla('$5'), 'HKD') && souhlasiJednotka(jednotkaCisla('5 kr'), 'NOK') && souhlasiJednotka(jednotkaCisla('5p'), 'GBX'));
  assert.ok(!souhlasiJednotka(jednotkaCisla('US$5'), 'HKD') && !souhlasiJednotka(jednotkaCisla('5p'), 'GBP') && !souhlasiJednotka(jednotkaCisla('$5'), 'EUR'));
  // Násobky a zkratky mincí, které začínají číslicí, se nehádají.
  for (const text of ['1.5K', '2 mil. Kč', '12 tis.', '1001INCH', '1001000SATS']) assert.ok(Number.isNaN(prectiCislo(text)), text);
  assert.deepEqual(['100 1INCH', '-$12.50', '5 Kč'].map((t) => prectiCislo(t)), [100, -12.5, 5]);
});

/* ---------- R-68: štěpení ---------- */

const STEPENI = radky('Date,Type,Symbol,Quantity,Price,Currency,Total', '2024-01-10,Buy,NVDA,100,500,USD,50000', '2024-06-10,Stock split,NVDA,900,,USD,0', '2026-03-02,Sell,NVDA,100,180,USD,18000');

test('R-68: u štěpení není „na daň nemá vliv“ a po načtení je u výsledku varování', () => {
  const p = pruvodce(STEPENI);
  const volba = /data-map-typ="Stock split">(.*?)<\/div>/s.exec(p.html)[1];
  assert.match(volba, /<option value="preskocit" selected>Nepočítat \(nástroj to neumí\)<\/option>/);
  assert.equal((volba.match(/<option/g) ?? []).length, 1, 'jiná volba by byla vždycky špatně');
  assert.match(holy(volba), /Pozor, na daň to vliv má/);
  assert.doesNotMatch(volba, /nemá vliv/);
  const [radek] = p.vysledek.nerozpoznane;
  assert.match(radek.duvod, /Štěpení akcií nástroj nepočítá.*vynásob ho poměrem štěpení/);
  assert.deepEqual([p.vysledek.vynechane.length, radek.korporatni], [0, true], 'nepatří mezi řádky bez vlivu na výsledek');
  assert.match(varovaniCeka(p.v), /Ve výpisu je štěpení, spojení nebo jiná změna počtu kusů.*nesedí počet kusů, nákupní cena ani daň/);
});

test('R-68: ani výslovné „přeskočit“ štěpení neschová, u fúze platí totéž', () => {
  for (const typ of ['Split', 'Reverse split', 'STOCK_SPLIT', 'Štěpení akcií', 'Merger', 'Spin-off', 'Fúze', 'Corporate action']) {
    const p = pruvodce(STEPENI.replace('Stock split', typ), (m) => { m.typy[typ] = 'preskocit'; });
    assert.deepEqual([p.vysledek.vynechane.length, p.vysledek.nerozpoznane[0]?.korporatni], [0, true], typ);
    assert.match(p.html, /Nepočítat \(nástroj to neumí\)/, typ);
  }
  // Ostatní typy se přeskočit dají dál.
  const vklad = pruvodce(STEPENI.replace('Stock split', 'Deposit'), (m) => { m.typy.Deposit = 'preskocit'; });
  assert.deepEqual([vklad.vysledek.vynechane.length, vklad.vysledek.nerozpoznane.length, varovaniCeka(vklad.v)], [1, 0, '']);
  assert.match(vklad.html, /Přeskočit \(na daň nemá vliv\)/);
});

test('R-68: o štěpení se píše už u nahrávání v Hlídači', () => {
  assert.match(cti('src/nastroje/hlidac-casoveho-testu/index.njk'), /akcie: true/);
  assert.match(cti('src/_includes/komponenty/vypisy.njk'), /Štěpily se tvoje akcie od nákupu\?/);
});

/* ---------- R-69: nepřečtené řádky u výsledku ---------- */

const hlidac = (v, stav) => ({ v, stav, dane: DANE, vypisy: VYPISY, pravidla: json('src/nastroje/hlidac-casoveho-testu/rules.json'), dnes: '2026-12-15', zdanimTo: '../' });
const zrcadlo = (v) => ({ v, dane: DANE, vypisy: VYPISY, pravidla: json('src/nastroje/dac8-zrcadlo/rules.json'), stavZakona: dac8, zdanimTo: '../' });
const NEPRECTENY = radky('Date,Type,Symbol,Quantity,Price,Currency,Total', '2025-01-10,Buy,XYZ,60,1000,CZK,60000', '2026-03-02,Sell,XYZ,9,10000,CZK,90000', '2.III.2026,Sell,XYZ,50,10000,CZK,500000');

test('R-69: Hlídač s nepřečteným řádkem netvrdí, kolik z limitu zbývá, a řekne, že řádek chybí', () => {
  const { v, stav } = pruvodce(NEPRECTENY);
  assert.equal(vetaCeka(v), 'Výsledek je bez 1\u00a0řádku, kterému nástroj nerozumí. Zkontroluj ho v kroku 2.');
  assert.equal(listaCeka(v), 'Bez 1\u00a0řádku: ');
  const ctx = hlidac(v, stav);
  assert.match(holy(limityHtml(ctx)), /Výsledek je bez 1 řádku.*Podle přečtených řádků letos prodáno za 90 000 Kč z limitu 100 000 Kč\. Do limitu zbývá nejvýš 10 000 Kč/);
  assert.match(vysledekHlidace(ctx).vysvetleni, /^Výsledek je bez 1/);
  assert.match(vysledekHlidace(ctx).lista.popis, /^Bez 1/);
  const simulace = holy(simulaceHtml({ aktivum: 'XYZ', druh: CP, mnozstvi: 0.5, cenaZaKus: 10000, datum: '2026-12-15' }, ctx));
  assert.match(simulace, /zatím 0 Kč.*protože některé řádky nástroj nepřečetl/);
  assert.match(simulace, /Podle přečtených řádků se do limitu vejdeš\. S dalšími letošními prodeji/);
  assert.doesNotMatch(simulace, /proto je prodej osvobozený celý|načtené všechny soubory/);
});

test('R-69: DAC8 zrcadlo s nepřečteným řádkem netvrdí „Vejdeš se“ ani „neprodával(a)“', () => {
  const p = pruvodce(NEPRECTENY, () => {}, KRYPTO);
  const text = holy(vystupB(zrcadlo(p.v), 2026));
  assert.match(text, /Zatím nejde určit, jestli se vejdeš do ročního limitu 100 000 Kč Podle přečtených řádků jsou příjmy .* 90 000 Kč\. Některé řádky ale nástroj nepřečetl/);
  assert.doesNotMatch(text, /Vejdeš se do ročního limitu/);
  assert.match(hlavaZrcadla(zrcadlo(p.v), 2026).vysvetleni, /^Výsledek je bez 1/);
  const bezProdeje = pruvodce(NEPRECTENY.replace('2026-03-02,Sell,XYZ,9,10000,CZK,90000', '2026-03-02,Buy,XYZ,9,10000,CZK,90000'), () => {}, KRYPTO);
  assert.match(holy(vystupB(zrcadlo(bezProdeje.v), 2026)), /Podle přečtených řádků jsi v roce 2026 krypto neprodával\(a\).*může mezi nimi být prodej/);
});

test('R-69: nepřečtený řádek z výpisu akcií výsledek o kryptu nezpochybní a naopak', () => {
  const akcie = pruvodce(NEPRECTENY);
  const stav = stavZ(['2026-01-10;nakup;krypto;BTC;1;10000;CZK;;;;;Burza;', '2026-02-10;prodej;krypto;BTC;1;20000;CZK;;;;;Burza;']);
  stav.soubory.push(...akcie.stav.soubory);
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  const text = holy(vystupB(zrcadlo(v), 2026));
  assert.match(text, /Vejdeš se do ročního limitu 100 000 Kč/);
  assert.doesNotMatch(text, /nerozumí/);
  const limity = holy(limityHtml(hlidac(v, stav)));
  assert.match(limity, /Kryptoaktiva Letos prodáno za 20 000 Kč z limitu 100 000 Kč\. Do limitu zbývá 80 000 Kč/);
  assert.match(limity, /Podle přečtených řádků letos prodáno za 90 000 Kč/);
});

test('R-69: bez nepřečtených řádků se texty nemění', () => {
  const p = pruvodce(NEPRECTENY.replace('2.III.2026', '2026-03-03').replace('50,10000,CZK,500000', '1,5000,CZK,5000'));
  assert.deepEqual([vetaCeka(p.v), listaCeka(p.v), varovaniCeka(p.v)], ['', '', '']);
  assert.match(holy(limityHtml(hlidac(p.v, p.stav))), /Letos prodáno za 95 000 Kč z limitu 100 000 Kč\. Do limitu zbývá 5 000 Kč/);
});

test('R-69: poplatek za vedení účtu bez titulu výsledek nezpochybní, poplatek v kryptoměně ano', () => {
  const soubor = (radek) => radky('Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency', '2025-01-06,AAPL,BUY - MARKET,10,USD 200,USD 2000,USD', radek, '2026-03-02,AAPL,SELL - MARKET,10,USD 300,USD 3000,USD');
  const ucet = pruvodce(soubor('2026-01-03,,CUSTODY FEE,,,-USD 0.50,USD'));
  assert.deepEqual([ucet.chyby, ucet.vysledek.nerozpoznane, varovaniCeka(ucet.v)], ['', [], '']);
  assert.match(ucet.vysledek.vynechane[0].duvod, /Poplatek v penězích bez akcie nebo kryptoměny/);
  assert.match(pruvodce(soubor('2026-01-03,,DIVIDEND,,,USD 2.21,USD')).vysledek.vynechane[0].duvod, /Dividendy řeší kalkulačka/);
  // Bez měny, s počtem kusů, v kryptoměně nebo u prodeje řádek zůstává mezi nerozpoznanými.
  for (const r of ['2026-01-03,,CUSTODY FEE,,,5,', '2026-01-03,,CUSTODY FEE,2,,USD 5,USD', '2026-01-03,,CUSTODY FEE,,,0.01 BTC,BTC', '2026-01-03,,SELL - MARKET,,,USD 5,USD']) {
    const p = pruvodce(soubor(r), () => {}, KRYPTO);
    assert.deepEqual([p.vysledek.vynechane.length, p.vysledek.nerozpoznane.length], [0, 1], r);
  }
});

/* ---------- R-70: přesně na limitu ---------- */

test('R-70: prodej přesně za 100 000 Kč rozdělený mezi víc nákupů se do limitu vejde', () => {
  for (const druh of ['akcie', 'krypto']) {
    for (const n of [1, 3, 6, 7, 9, 11, 13]) {
      const nakupy = Array.from({ length: n }, (_, i) => `2025-01-${String(i + 10)};nakup;${druh};XYZ;1;5000;CZK;;;;;A;`);
      const prodej = (castka) => vypocet([...nakupy, `2026-03-02;prodej;${druh};XYZ;${n};${castka};CZK;;;;;A;`], 2026).rokVysledek.vysledek;
      const presne = prodej('100000');
      const klic = druh === 'krypto' ? KRYPTO : CP;
      assert.deepEqual([presne.uhrny[klic].uhrnProTest, presne.uhrny[klic].splneno, presne.orientacniDan], [100000, true, 0], `${druh}, ${n} nákupů`);
      // O haléř víc už je přes limit: daň ze zisku 100 000,01 − n × 5 000.
      const pres = prodej('100000,01');
      assert.deepEqual([pres.uhrny[klic].splneno, pres.orientacniDan], [false, Math.round((100000 - n * 5000) * 0.15)], `${druh}, ${n} nákupů, haléř přes`);
    }
  }
});

/* ---------- R-71: rada u otázky bez ceny za kus ---------- */

test('R-71: rada u otázky bez ceny za kus říká i to, kdy zvolit „Ano, je“', () => {
  const p = pruvodce(radky('Date,Type,Symbol,Quantity,Total,Currency', '2025-01-06,Buy,AAPL,10,2000,USD', '2025-01-06,Buy,CEZ,10,10000,CZK', '2026-03-02,Sell,AAPL,10,3000,USD', '2026-03-02,Sell,CEZ,10,50000,CZK'));
  assert.ok(p.otazka.bezCeny);
  assert.match(holy(p.html), /Když je částka opravdu v měnách USD a CZK, zvol „Ano, je“\. Když je u všech řádků v jedné jiné měně/);
});
