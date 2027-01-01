// Nálezy R-54 až R-57 z nezávislé kontroly opravy R-49 (docs/revize/02-revize.md). Data jsou vymyšlená, částky
// spočítané ručně. Kurzy ČNB použité ve výpočtech: USD 6. 1. 2025 = 24,137 a 2. 3. 2026 = 20,737.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, pripravMapovani, chybyMapovani, poznamkyMapovani, otazkaNaMenu, zmenSloupec } from '../../../src/js/vypisy/formaty.js';
import { vychoziStav, spocitej } from '../../../src/js/vypisy/jadro.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { mapovaniHtml } from '../../../src/js/vypisy/vystup-import.js';
import { DANE, VYPISY, kurzy, potvrdOtazkuVzdy } from './pomocnik.mjs';

const CP = 'cenny-papir';
const KRYPTO = 'kryptoaktivum';
const HLAVICKA = 'Date,Type,Symbol,Quantity,Price,Currency,Total';
const radkySouboru = (...r) => `${r.join('\n')}\n`;
const holy = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

/** Průvodce: návrh s vybraným druhem a úpravou, texty, které brání načtení, poznámky a výsledek. */
function pruvodce(text, { druh = CP, uprav = () => {} } = {}) {
  const { tabulka, navrh: m, uvod } = pripravMapovani(text);
  if (!m.sloupce.druh) m.pevne.druh = druh;
  uprav(m, tabulka);
  potvrdOtazkuVzdy(m, tabulka); // obecné potvrzení u cizí měny, viz pomocnik.mjs
  const stav = vychoziStav();
  stav.soubory.push({ nazev: 'x.csv', vysledek: nactiSoubor({ nazev: 'x.csv', text }, { mapovani: m }) });
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  return {
    m, tabulka, v, chyby: chybyMapovani(m, tabulka).join(' '), otazka: otazkaNaMenu(tabulka, m),
    poznamky: poznamkyMapovani(m, tabulka).join(' '),
    html: holy(mapovaniHtml({ nazev: 'x.csv', tabulka, navrh: m, uvod }, 0)),
    nerozpoznane: v.nerozpoznane.map((x) => `${x.radek}: ${x.duvod}`),
    dan: Math.round(vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }).vysledek.orientacniDan),
  };
}
const vKc = (m, t) => { zmenSloupec(t, m, 'mena', ''); m.pevne.mena = 'CZK'; };
const ano = (m, t) => { m.menaPotvrzena = otazkaNaMenu(t, m).klic; };

/* ---------- R-54: žádná zbytečná otázka ---------- */

const VSTUP_O = radkySouboru('Date,Type,Symbol,Asset Category,Quantity,Price,Currency,Total',
  '2025-01-06,Buy,AAPL,Stock,100,200,USD,20000', '2025-03-03,Buy,SAP C200,Stock Option,1,3.5,EUR,350', '2026-03-02,Sell,AAPL,Stock,100,250,USD,25000');

test('R-54: opce a dluhopis, které nástroj nepočítá, otázku na měnu nevyvolají (vstup O)', () => {
  for (const text of [VSTUP_O, VSTUP_O.replace('SAP C200,Stock Option,1,3.5,EUR,350', 'BUND 2030,Bond,1000,98.5,EUR,985')]) {
    const p = pruvodce(text);
    // (25 000 × 20,737 − 20 000 × 24,137) × 15 % = 5 353 Kč
    assert.deepEqual([p.chyby, p.dan], ['', 5353]);
    assert.match(p.nerozpoznane.join(), /^3: Neznámý druh/);
  }
});

const NAKUP_CEZ = '2025-01-05,Buy,CEZ,10,1000,CZK,10000';
const VSTUP_N = radkySouboru(HLAVICKA, NAKUP_CEZ, '2025-01-06,Buy,MSFT,100,200,USD,20000',
  '2025-02-03,Buy,KO,0.1,200,USD,21.50', '2025-03-03,Buy,KO,0.1,210,USD,22.50', '2025-04-03,Buy,KO,0.1,220,USD,23.50',
  '2026-03-02,Sell,CEZ,10,5000,CZK,50000', '2026-03-02,Sell,MSFT,100,250,USD,25000');

test('R-54: drobné nákupy s poplatkem vedle velkého přesného obchodu: bez otázky, jen poznámka (vstup N)', () => {
  const p = pruvodce(VSTUP_N);
  assert.deepEqual([p.chyby, p.dan], ['', 11353]);
  assert.match(p.poznamky, /Na řádcích 4, 5, 6 nevychází množství × cena.*Rozdíl je malý, nejspíš je to poplatek nebo zaokrouhlení/);
});

test('R-54: nákupy vycházejí výš a prodeje níž → poplatek v částce, ne jiná měna', () => {
  const p = pruvodce(radkySouboru(HLAVICKA, '2025-02-03,Buy,KO,0.1,200,USD,21.50', '2025-03-03,Buy,KO,0.1,210,USD,22.50', '2026-03-02,Sell,KO,0.1,220,USD,20.50'));
  assert.equal(p.chyby, '');
  assert.match(p.poznamky, /Rozdíl je malý/);
});

test('R-54: hrubě zaokrouhlená cena levné mince', () => {
  for (const cena of ['0.00001', '0,00001', '1E-05', '1e-5']) {
    const p = pruvodce(radkySouboru(HLAVICKA.replaceAll(',', ';'), `2025-02-03;Buy;PEPE;1000000;${cena};USD;12`, `2025-03-03;Buy;PEPE;2000000;${cena};USD;27`), { druh: KRYPTO });
    assert.equal(p.chyby, '', cena);
    assert.match(p.poznamky, /Rozdíl je malý/, cena);
  }
});

test('R-54: směna s cenou v BTC a hodnotou v dolarech', () => {
  const p = pruvodce(radkySouboru(HLAVICKA, '2025-02-03,Swap,ETH,1,0.03,USD,3000', '2025-03-03,Swap,ETH,2,0.025,USD,4400'), { druh: KRYPTO, uprav: (m) => { m.typy.Swap = 'smena'; } });
  assert.deepEqual([p.chyby, p.poznamky], ['', '']);
  // obráceně: cena v dolarech a protihodnota v BTC
  const vBtc = pruvodce(radkySouboru(HLAVICKA, '2025-02-01,Buy,ETH,2,3000,USD,6000', '2025-02-03,Swap,ETH,1,3000,BTC,0.03'), { druh: KRYPTO, uprav: (m) => { m.typy.Swap = 'smena'; } });
  assert.deepEqual([vBtc.chyby, vBtc.nerozpoznane, vBtc.v.transakce.at(-1).protihodnota, vBtc.v.transakce.at(-1).mena], ['', [], 0.03, 'BTC']);
  // směna, u které je v jiné měně jen částka (koruny místo dolarů), otázku vyvolá dál
  const kc = pruvodce(radkySouboru(HLAVICKA, '2025-02-03,Swap,ETH,1,3000,USD,72000'), { druh: KRYPTO, uprav: (m) => { m.typy.Swap = 'smena'; } });
  assert.match(kc.chyby, /v měně USD/);
});

test('R-54: podobná měna (euro místo dolaru) otázku vyvolá dál, i když se liší jen o pár procent', () => {
  const eura = [['Buy', 100, 200, 18400], ['Buy', 10, 60, 552], ['Sell', 100, 250, 21250]];
  const soubor = (obchody, mena = 'USD') => radkySouboru(HLAVICKA, ...obchody.map(([typ, ks, cena, celkem], i) => `202${typ === 'Buy' ? 5 : 6}-0${i + 1}-03,${typ},MSFT,${ks},${cena},${mena},${celkem}`));
  const nakupy = [['Buy', 100, 200, 21600], ['Buy', 10, 60, 648]]; // cena v eurech, částka v dolarech: samé nákupy a všechny výš
  for (const text of [soubor(eura), soubor(nakupy, 'EUR')]) {
    const p = pruvodce(text);
    assert.match(p.chyby, /nevychází jako množství × cena/);
    assert.match(p.html, /Rozdíl je malý.*ale taky jiná měna s podobným kurzem/);
  }
  // jeden drobný obchod, u kterého to v den parity vyšlo přesně, velké rozdíly u ostatních nevysvětlí
  assert.match(pruvodce(soubor([['Buy', 1, 10, 10], ...nakupy], 'EUR')).chyby, /v měně EUR/);
});

test('R-54: u stonásobného rozdílu otázka řekne, že to může být opce, dluhopis nebo cena v pencích', () => {
  const p = pruvodce(radkySouboru(HLAVICKA, '2025-01-06,Buy,AAPL,100,200,USD,20000', '2025-03-03,Buy,SAP C200,1,3.5,EUR,350'));
  assert.match(p.html, /Stokrát se částka liší i u opcí a dluhopisů \(ty nástroj nepočítá, smaž je ze souboru\)/);
  assert.doesNotMatch(pruvodce(radkySouboru(HLAVICKA, '2025-01-10,Buy,AAPL,10,200,USD,48000')).html, /Stokrát/);
});

/* ---------- R-55: i menšina řádků s násobným rozdílem ---------- */

const VSTUP_P = radkySouboru(HLAVICKA, NAKUP_CEZ, '2026-03-05,Sell,CEZ,10,5000,CZK,50000', '2025-01-10,Buy,MSFT,1,400,USD,400', '2025-02-10,Buy,KO,10,60,USD,600',
  '2025-01-10,Buy,AAPL,10,200,USD,48000', '2026-06-10,Sell,AAPL,10,300,USD,70000');

test('R-55: polovina dolarových řádků sedí a polovina se liší násobně → tlačítko je zamčené (vstup P)', () => {
  const p = pruvodce(VSTUP_P);
  assert.match(p.chyby, /Částka ve sloupci „Total“ na řádcích 6, 7 nevychází jako množství × cena\. .*v měně USD/);
  assert.match(p.html, /Je částka ve sloupci „Total“ na řádcích 6, 7 opravdu v měně USD\?/);
  assert.match(p.html, /Na řádku 6 je 10 × 200 = 2 000, ale částka je 48 000\. U většiny řádků v téže měně to vychází\. Jestli je tam částka v jiné měně nebo je v řádku překlep, oprav to v souboru/);
  assert.doesNotMatch(p.html, /nejspíš CZK/);
  // oprava v souboru podle rady: (50 000 − 10 000 + 70 000 − 48 000) × 15 % = 9 300 Kč
  const opraveny = pruvodce(VSTUP_P.replace('USD,48000', 'CZK,48000').replace('USD,70000', 'CZK,70000'), { uprav: ano });
  assert.deepEqual([opraveny.chyby, opraveny.dan], ['', 9300]);
});

test('R-55: jediný řádek z mnoha stačí a potvrzení „Ano, je“ soubor pustí', () => {
  const text = radkySouboru(HLAVICKA, ...Array.from({ length: 9 }, (_, i) => `2025-01-1${i},Buy,MSFT,1,40${i},USD,40${i}`), '2025-03-10,Buy,AAPL,10,200,USD,48000');
  assert.match(pruvodce(text).chyby, /na řádku 11 nevychází/);
  assert.equal(pruvodce(text, { uprav: ano }).chyby, '');
});

test('R-55: platí i pro cenu pod neobvyklým názvem; průměrnou nákupní cenu u prodejů průvodce jen vypíše', () => {
  assert.match(pruvodce(VSTUP_P.replace('Price', 'Kurs')).chyby, /na řádcích 6, 7 nevychází/);
  const nakupni = pruvodce(radkySouboru(HLAVICKA.replace('Price', 'Unit cost'), '2025-01-10,Buy,MSFT,1,400,USD,400', '2025-02-10,Buy,KO,10,60,USD,600', '2026-02-10,Sell,KO,10,60,USD,1500'));
  assert.equal(nakupni.chyby, '');
  assert.match(nakupni.poznamky, /Na řádku 4 nevychází množství × „Unit cost“ jako částka/);
});

test('R-55: rada „celý soubor v korunách“ druhou otázku nevyvolá, cizí měnu vysvětluje sloupec v souboru', () => {
  const p = pruvodce(radkySouboru(HLAVICKA, NAKUP_CEZ, '2025-01-10,Buy,AAPL,10,200,USD,48000', '2026-03-05,Sell,CEZ,10,5000,CZK,50000', '2026-06-10,Sell,AAPL,10,300,USD,70000'), { uprav: vKc });
  assert.deepEqual([p.chyby, p.poznamky, p.dan], ['', '', 9300]);
});

test('R-55: na řádky, které se stejně nezapočítají, se průvodce neptá', () => {
  // zčásti provedený pokyn s částkou za celý a pokyn zrušený v poznámce
  const zcasti = pruvodce(radkySouboru('Date,Type,Symbol,Quantity,Filled,Price,Currency,Total', '2025-01-05,Buy,CEZ,10,10,1000,CZK,10000', '2025-01-06,Buy,KB,10,10,800,CZK,8000', '2025-01-07,Buy,KB,10,4,800,CZK,8000'));
  assert.equal(zcasti.chyby, '');
  assert.match(zcasti.nerozpoznane.join(), /^4: .*Částka je nejspíš za celý pokyn/);
});

/* ---------- R-56: prázdná částka po volbě jedné měny ---------- */

const VSTUP_E = radkySouboru(HLAVICKA, NAKUP_CEZ, '2025-01-10,Buy,AAPL,10,200,USD,48000', '2025-01-10,Buy,MSFT,10,100,USD,', '2026-03-05,Sell,CEZ,10,5000,CZK,50000', '2026-06-10,Sell,MSFT,10,3000,USD,');

test('R-56: řádek bez částky s cenou v jiné měně se po volbě korun nespočítá jako koruny (vstup E)', () => {
  const p = pruvodce(VSTUP_E, { uprav: vKc });
  assert.deepEqual(p.nerozpoznane.map((x) => x.slice(0, 2)), ['4:', '6:']);
  assert.match(p.nerozpoznane[0], /Chybí částka a cena za kus je podle sloupce „Currency“ v USD, ne v CZK\. Doplň do souboru částku v CZK/);
  assert.match(p.poznamky, /Na řádcích 4, 6 chybí částka.*Ty řádky nezapočítáme/);
  assert.equal(p.v.transakce.some((t) => t.aktivum === 'MSFT'), false);
});

test('R-56: před volbou korun a po doplnění částky se počítá dál', () => {
  assert.equal(pruvodce(VSTUP_E, { uprav: ano }).nerozpoznane.length, 0);
  // MSFT: 24 000 a 620 000 Kč doplněné do souboru; (40 000 + 596 000) × 15 % = 95 400 Kč
  const doplneny = pruvodce(VSTUP_E.replace('100,USD,', '100,USD,24000').replace('3000,USD,', '3000,USD,620000'), { uprav: vKc });
  assert.deepEqual([doplneny.nerozpoznane.length, doplneny.dan], [0, 95400]);
});

test('R-56: totéž u výpisu s měnou částky a měnou ceny ve dvou sloupcích', () => {
  const p = pruvodce(radkySouboru('Date,Type,Symbol,Quantity,Price,Price Currency,Total,Total Currency', '2025-01-10,Buy,AAPL,10,200,USD,48000,CZK', '2025-01-10,Buy,MSFT,10,100,USD,,CZK'));
  assert.equal(p.m.sloupce.mena, 'Total Currency');
  assert.match(p.nerozpoznane.join(), /^3: Chybí částka a cena za kus je podle sloupce „Price Currency“ v USD, ne v CZK/);
});

test('R-56: výpis jen s cenou za kus a stejnou měnou se nemění; pence a libry se liší', () => {
  const jenCena = radkySouboru('Date,Type,Symbol,Quantity,Price,Currency', '2025-01-05,Buy,CEZ,10,1000,CZK', '2025-01-10,Buy,VOD,10,80,GBX');
  assert.equal(pruvodce(jenCena).nerozpoznane.length, 0);
  const libry = pruvodce(jenCena, { uprav: (m, t) => { zmenSloupec(t, m, 'mena', ''); m.pevne.mena = 'GBP'; } });
  assert.match(libry.nerozpoznane.join(' '), /3: Chybí částka a cena za kus je podle sloupce „Currency“ v GBX, ne v GBP/);
});

test('R-56: bez částky celkem platí měna ceny, i když je v souboru i jiná měna', () => {
  const p = pruvodce(radkySouboru('Date,Type,Symbol,Počet,Price,Price Currency,Amount,Currency', '2025-01-10,Buy,AAA,6,10,EUR,1500,CZK'), { uprav: (m, t) => { zmenSloupec(t, m, 'protihodnota', ''); zmenSloupec(t, m, 'mena', 'Price Currency'); } });
  assert.deepEqual([p.nerozpoznane, p.v.transakce[0].protihodnota, p.v.transakce[0].mena], [[], 60, 'EUR']);
});

/* ---------- R-57: provedené množství a částka v jiné měně než cena ---------- */

const HLAVICKA_F = 'Date,Type,Symbol,Filled,Price,Currency,Total';
const VSTUP_F = radkySouboru(HLAVICKA_F, NAKUP_CEZ, '2025-01-10,Buy,AAPL,10,200,USD,48000', '2026-03-05,Sell,CEZ,10,5000,CZK,50000', '2026-06-10,Sell,AAPL,10,300,USD,70000');

test('R-57: cizí obchody se po volbě korun započítají (vstup F)', () => {
  const p = pruvodce(VSTUP_F, { uprav: vKc });
  assert.deepEqual([p.chyby, p.nerozpoznane, p.dan], ['', [], 9300]);
});

test('R-57: totéž u výpisu, kde má částka vlastní sloupec s měnou', () => {
  const p = pruvodce(radkySouboru('Date,Type,Symbol,Filled,Price,Price Currency,Total,Total Currency', '2025-01-05,Buy,CEZ,10,1000,CZK,10000,CZK', '2025-01-10,Buy,AAPL,10,200,USD,48000,CZK',
    '2026-03-05,Sell,CEZ,10,5000,CZK,50000,CZK', '2026-06-10,Sell,AAPL,10,300,USD,70000,CZK'));
  assert.deepEqual([p.chyby, p.nerozpoznane, p.dan], ['', [], 9300]);
});

test('R-57: částka za celý pokyn se mezi cizími obchody pozná podle jiného násobku', () => {
  const p = pruvodce(`${VSTUP_F}2025-03-10,Buy,AAPL,5,200,USD,48000\n`, { uprav: vKc });
  assert.match(p.nerozpoznane.join(), /^6: .*Částka je nejspíš za celý pokyn, ne za provedenou část.*jako měnu protihodnoty tu, ve které je částka \(teď je vybraná CZK\)/);
});

test('R-57: zčásti provedený pokyn, u kterého není částku s čím porovnat, se nezapočítá', () => {
  const s = (...r) => pruvodce(radkySouboru('Date,Type,Symbol,Quantity,Filled,Price,Currency,Total', '2025-01-05,Buy,CEZ,10,10,1000,CZK,10000', ...r), { uprav: vKc });
  // jediný dolarový pokyn, provedený z půlky: nejde poznat, jestli je 48 000 za 5, nebo za 10 kusů
  assert.match(s('2025-01-10,Buy,AAPL,10,5,200,USD,48000').nerozpoznane.join(), /^3: /);
  // vedle celého pokynu už ano: 24 000 je za provedených 5 kusů, 48 000 za všech 10
  const vedle = s('2025-01-10,Buy,AAPL,10,10,200,USD,48000', '2025-01-10,Buy,AAPL,10,5,200,USD,24000', '2025-01-10,Buy,AAPL,10,5,200,USD,48000');
  assert.deepEqual(vedle.nerozpoznane.map((x) => x.slice(0, 2)), ['5:']);
});

test('R-57: jediný cizí obchod bez zadaného množství se započítá, ale průvodce řekne, že ho nejde ověřit', () => {
  for (const cena of ['Price', 'Kurs']) {
    const p = pruvodce(radkySouboru(HLAVICKA_F.replace('Price', cena), NAKUP_CEZ, '2025-01-07,Buy,KB,10,800,CZK,8000', '2025-01-10,Buy,AAPL,10,200,USD,48000'), { uprav: vKc });
    assert.deepEqual([p.chyby, p.nerozpoznane], ['', []], cena);
    assert.match(p.poznamky, /Na řádku 4 nejde ověřit, jestli je částka jen za provedené množství \(„Filled“\), nebo za celý pokyn/, cena);
  }
  // když soubor říká, že se provedl celý pokyn, není co ověřovat
  const cely = pruvodce(radkySouboru('Date,Type,Symbol,Quantity,Filled,Price,Currency,Total', '2025-01-05,Buy,CEZ,10,10,1000,CZK,10000', '2025-01-10,Buy,AAPL,10,10,200,USD,48000'), { uprav: vKc });
  assert.deepEqual([cely.chyby, cely.nerozpoznane, cely.poznamky], ['', [], '']);
});

test('R-57: celý provedený pokyn se kvůli ceně v jiné měně neodmítne, průvodce se zeptá', () => {
  // Currency je měna částky, cena v dolarech vlastní sloupec s měnou nemá
  const text = radkySouboru('Date,Type,Symbol,Quantity,Filled,Price,Currency,Total', '2025-01-05,Buy,CEZ,10,10,1000,CZK,10000', '2025-01-07,Buy,KB,10,10,800,CZK,8000', '2025-01-10,Buy,AAPL,10,10,200,CZK,48000');
  assert.match(pruvodce(text).chyby, /na řádku 4 nevychází/);
  const p = pruvodce(text, { uprav: ano });
  assert.deepEqual([p.chyby, p.nerozpoznane], ['', []]);
});

test('R-57: „Amount“ nebo „Volume“ s penězi se za zadané množství nevezme', () => {
  for (const sloupec of ['Amount', 'Volume']) {
    const radky = VSTUP_F.trim().split('\n').map((r, i) => `${r},${i ? r.split(',').at(-1) : sloupec}`);
    const p = pruvodce(radkySouboru(...radky), { uprav: (m, t) => { zmenSloupec(t, m, 'protihodnota', 'Total'); vKc(m, t); } });
    assert.deepEqual([p.m.sloupce.mnozstvi, p.chyby, p.nerozpoznane, p.dan], ['Filled', '', [], 9300], sloupec);
    // částka přímo ve sloupci „Amount“
    const jen = pruvodce(VSTUP_F.replace('Total', sloupec), { uprav: (m, t) => { zmenSloupec(t, m, 'protihodnota', sloupec); vKc(m, t); } });
    assert.deepEqual([jen.m.sloupce.mnozstvi, jen.chyby, jen.nerozpoznane, jen.dan], ['Filled', '', [], 9300], sloupec);
  }
});
