// Nálezy kola 9 (docs/revize/02-revize.md): R-89 poplatky ve víc měnách započítané v částce, R-90 pence a druhý poplatek,
// R-91 mince patří jen svému poplatku, R-92 rok v Hlídači po Novém roce.
// Data jsou vymyšlená, částky spočítané ručně. Kurzy ČNB: 13. 1. 2025 USD 24,735 a GBP 29,982, 16. 3. 2026 USD 21,284 a GBP 28,28.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, pripravMapovani, chybyMapovani, otazkaNaMenuPoplatku, otazkaNaMenuDalsich, otazkaNaPoplatek, zmenSloupec } from '../../../src/js/vypisy/formaty.js';
import { vychoziStav, spocitej } from '../../../src/js/vypisy/jadro.js';
import { ocenTransakce } from '../../../src/js/vypisy/oceneni.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { mapovaniHtml } from '../../../src/js/vypisy/vystup-import.js';
import { souhrnDac8 } from '../../../src/nastroje/dac8-zrcadlo/dac8.js';
import { rokyPrehledu } from '../../../src/nastroje/hlidac-casoveho-testu/hlidac.js';
import { limityHtml } from '../../../src/nastroje/hlidac-casoveho-testu/vystup.js';
import { DANE, VYPISY, kurzy, potvrdOtazkuVzdy } from './pomocnik.mjs';

const CP = 'cenny-papir';
const KRYPTO = 'kryptoaktivum';
const radky = (...r) => `${r.join('\n')}\n`;
const holy = (html) => html.replace(/<[^>]+>/g, ' ').replace(/[\s\u00a0]+/g, ' ').replace(/ ([,.:)])/g, '$1');

function pruvodce(text, uprav = {}, druh = CP) {
  const { tabulka, navrh: m, uvod } = pripravMapovani(text);
  m.pevne.druh = druh;
  if (typeof uprav === 'function') uprav(m, tabulka); else Object.assign(m, uprav);
  potvrdOtazkuVzdy(m, tabulka);
  const vysledek = nactiSoubor({ nazev: 'x.csv', text }, { mapovani: m });
  const stav = vychoziStav();
  stav.soubory.push({ nazev: 'x.csv', vysledek });
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  return {
    m, tabulka, v, stav, vysledek, html: mapovaniHtml({ nazev: 'x.csv', tabulka, navrh: m, uvod }, 0), chyby: chybyMapovani(m, tabulka).join(' '),
    dan: Math.round(vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }).vysledek.orientacniDan),
    drzeno: Object.fromEntries(v.loty.filter((l) => l.zbyva > 0).map((l) => [l.aktivum, Math.round(l.zbyva * 1e6) / 1e6])),
  };
}
const poplatky = (p) => p.vysledek.transakce.map((t) => [t.poplatek, t.menaPoplatku, ...(t.dalsiPoplatky ?? []).flatMap((x) => [x.poplatek, x.menaPoplatku])]);
const ANO_ANO = { sectiPoplatky: 'ano', poplatekVCastce: 'ano' };

/* ---------- R-89: poplatky ve víc měnách a „poplatek je už v částce“ ---------- */

const TRADING = radky(
  'Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Exchange rate,Result,Currency (Result),Total,Currency (Total),Withholding tax,Currency (Withholding tax),Currency conversion fee,Currency (Currency conversion fee),Finra fee,Currency (Finra fee)',
  'Market buy,2025-01-13 15:00:00,US0378331005,AAPL,Apple,100,200,USD,0.0404,,,495743,CZK,,,743,CZK,,',
  'Market sell,2026-03-16 15:00:00,US0378331005,AAPL,Apple,100,300,USD,0.047,140000,CZK,637343,CZK,,,957,CZK,0.17,USD',
);

test('R-89: dolarový poplatek vedle korunového: prodej se neodmítne a daň vyjde 21 240 Kč', () => {
  const p = pruvodce(TRADING, ANO_ANO);
  // (637 343 + 957 + 3,62) − (495 000 + 743) − (957 + 3,62) = 141 600; × 15 %
  assert.deepEqual([p.chyby, p.vysledek.nerozpoznane, p.dan], ['', [], 21240]);
  assert.deepEqual(poplatky(p), [[743, 'CZK'], [957, 'CZK', 0.17, 'USD']]);
  const prodej = p.v.ocenene.find((t) => t.typ === 'prodej');
  assert.equal(Math.round(prodej.hodnotaKc * 100) / 100, 638303.62);
  assert.match(holy(p.html), /Odpověď platí i pro poplatek v USD, ten od částky oddělíme kurzem ČNB\./);
});

test('R-89: poplatek v BNB vedle korunového se platí zvlášť, korunový se od částky oddělí (149 325 Kč)', () => {
  const p = pruvodce(radky('Date,Type,Asset,Amount,Total,Currency,Fee,Fee BNB', '2025-01-13,Buy,BTC,1,1001500,CZK,1500,0.01', '2026-03-16,Sell,BTC,1,1997000,CZK,3000,0.02'), ANO_ANO, KRYPTO);
  // 2 000 000 − 3 000 − (1 000 000 + 1 500) = 995 500; × 15 %
  assert.deepEqual([p.chyby, p.vysledek.nerozpoznane.length, p.dan], ['', 0, 149325]);
  assert.deepEqual(p.vysledek.transakce.map((t) => t.protihodnota), [1000000, 2000000]);
  assert.deepEqual(poplatky(p), [[1500, 'CZK', 0.01, 'BNB'], [3000, 'CZK', 0.02, 'BNB']]);
  assert.match(holy(p.html), /Poplatek v BNB bereme vždycky jako zaplacený zvlášť\./);
  assert.doesNotMatch(holy(p.html), /oddělíme kurzem ČNB/);
});

test('R-89: u jediné měny poplatku se v nápovědě nic o jiných měnách nepíše', () => {
  const p = pruvodce(radky('Date,Type,Symbol,Quantity,Price,Currency,Total,Fee', '2025-01-13,Buy,AAPL,100,200,USD,20005,5', '2026-03-16,Sell,AAPL,100,300,USD,29995,5'), { poplatekVCastce: 'ano' });
  assert.deepEqual(otazkaNaPoplatek(p.tabulka, p.m).jineMeny, { vCastce: [], zvlast: [] });
  assert.doesNotMatch(holy(p.html), /oddělíme kurzem|zaplacený zvlášť/);
});

test('R-89: hrubý příjem rozhoduje o limitu: 99 900 Kč po poplatcích je přes 100 000 Kč', () => {
  const t = radky('Date,Type,Asset,Amount,Total,Currency,Fee,Service fee USD', '2025-01-13,Buy,BTC,1,50347.35,CZK,100,10', '2026-03-16,Sell,BTC,1,99900,CZK,50,10');
  const ano = pruvodce(t, ANO_ANO, KRYPTO);
  // nákup 50 347,35 − 100 − 247,35 = 50 000; prodej 99 900 + 50 + 212,84 = 100 162,84; zisk 99 900 − 50 347,35 = 49 552,65
  assert.deepEqual(ano.v.ocenene.map((x) => Math.round(x.hodnotaKc * 100) / 100), [50000, 100162.84]);
  assert.equal(ano.dan, 7433);
  // „Ne“: limit se nepřekročí (99 900 Kč), prodej je osvobozený
  assert.equal(pruvodce(t, { sectiPoplatky: 'ano', poplatekVCastce: 'ne' }, KRYPTO).dan, 0);
  // DAC8 zrcadlo sčítá stejnou částku v původní měně i v korunách
  const bunka = souhrnDac8(ano.v.ocenene).roky.find((r) => r.rok === 2026).platformy[0].aktiva[0].prodejFiat;
  assert.deepEqual([bunka.meny.CZK, Math.round(bunka.hodnotaKc * 100) / 100], [100162.84, 100162.84]);
});

test('R-89, R-100: obchod, u kterého chybí kurz poplatku z částky, čeká na doplnění, a poplatek vyšší než nákup nedá zápornou cenu', () => {
  const t = (typ, protihodnota) => ({ id: '1', typ, druh: CP, datum: '2026-03-16', aktivum: 'A', mnozstvi: 1, protihodnota, mena: 'CZK', poplatek: 10, menaPoplatku: 'USD', poplatekVCastce: true });
  const bezKurzu = { prepocet: (n, m) => (m === 'CZK' ? { kc: n, kurz: 1 } : null) };
  const [a] = ocenTransakce([t('prodej', 1000)], { kurzy: bezKurzu });
  assert.deepEqual([a.hodnotaKc, a.poplatekKc, a.bezOceneni, a.menaBezKurzu], [null, null, 'chybi-kurz', 'USD']);
  const [b] = ocenTransakce([t('nakup', 100)], { kurzy });
  assert.deepEqual([b.hodnotaKc, b.bezOceneni], [null, 'chybi-oceneni']);
  // bez příznaku se částka nemění
  const [c] = ocenTransakce([{ ...t('prodej', 1000), poplatekVCastce: undefined }], { kurzy });
  assert.deepEqual([c.hodnotaKc, c.protihodnota], [1000, 1000]);
});

/* ---------- R-90: pence a druhý poplatek bez měny ---------- */

const PENCE = radky('Date,Type,Symbol,Quantity,Price,Currency,Fee (GBP),Exchange fee', '2025-01-13,Buy,VOD,10000,70,GBX,5,2', '2026-03-16,Sell,VOD,10000,300,GBX,5,2');

test('R-90: u ceny v pencích se průvodce zeptá na měnu druhého poplatku a obě odpovědi fungují', () => {
  const bez = pruvodce(PENCE, { sectiPoplatky: 'ano' });
  assert.equal(bez.chyby, 'Nejde poznat, jestli je poplatek ve sloupci „Exchange fee“ v měně GBP, nebo GBX. Vyber to u pole Poplatek.');
  assert.deepEqual(otazkaNaMenuDalsich(bez.tabulka, bez.m).moznosti, ['GBP', 'obchod']);
  assert.match(holy(bez.html), /obchod je v GBX, což je setina měny GBP\. U poplatku měna v souboru není\./);
  // libry: 848 400 − 7 × 28,28 − 7 007 × 29,982 = 638 118,17; × 15 % = 95 717,72
  const libry = pruvodce(PENCE, { sectiPoplatky: 'ano', menaDalsich: 'GBP' });
  assert.deepEqual([libry.chyby, libry.dan, poplatky(libry)], ['', 95718, [[7, 'GBP'], [7, 'GBP']]]);
  // pence: poplatek je 5,02 GBP; 848 400 − 141,97 − 210 024,51 = 638 233,52; × 15 % = 95 735,03
  const pence = pruvodce(PENCE, { sectiPoplatky: 'ano', menaDalsich: 'obchod' });
  assert.deepEqual([pence.chyby, pence.dan, poplatky(pence)], ['', 95735, [[5.02, 'GBP'], [5.02, 'GBP']]]);
  assert.equal(pruvodce(PENCE, { sectiPoplatky: 'ne' }).dan, 95735);
});

/* ---------- R-91: mince patří jen svému poplatku ---------- */

const BNB = (hlavicka, nakup, prodej) => radky(`Date,Type,Asset,Amount,Total,Currency,${hlavicka}`, `2025-01-01,Buy,BNB,100,1000000,CZK${','.repeat(hlavicka.split(',').length)}`, `2025-02-01,Buy,BTC,1,1000000,CZK,${nakup}`, `2026-03-01,Sell,BTC,1,2000000,CZK,${prodej}`);

test('R-91: „Fee Coin“ patří k „Fee“, na měnu „Service fee“ se průvodce zeptá (drženo 99,97 BNB)', () => {
  for (const nazev of ['Fee Coin', 'Fee Asset', 'FeeCoin', 'Fee token', 'Fee ccy']) {
    const t = BNB(`Fee,${nazev},Service fee`, '0.01,BNB,', '0.02,BNB,50');
    const bez = pruvodce(t, { sectiPoplatky: 'ano', poplatekVCastce: 'ne' }, KRYPTO);
    assert.match(bez.chyby, /jestli je poplatek ve sloupci „Service fee“ v měně BNB, nebo CZK/, nazev);
    assert.match(holy(bez.html), new RegExp(`Stejně jako „Fee“, podle sloupce „${nazev}“`));
    const p = pruvodce(t, { sectiPoplatky: 'ano', poplatekVCastce: 'ne', menaDalsich: 'obchod' }, KRYPTO);
    // (2 000 000 − 50 − 1 000 000) × 15 % = 149 992,50
    assert.deepEqual([p.chyby, p.dan, p.drzeno], ['', 149993, { BNB: 99.97 }], nazev);
  }
});

test('R-91: odpověď „stejně jako Fee“ bere měnu řádek po řádku z jeho sloupce', () => {
  const t = BNB('Fee,Fee Coin,Service fee', '0.01,BNB,5', '30,CZK,50');
  const p = pruvodce(t, { sectiPoplatky: 'ano', poplatekVCastce: 'ne', menaDalsich: 'poplatek' }, KRYPTO);
  assert.deepEqual([p.chyby, poplatky(p)], ['', [[null, null], [5.01, 'BNB'], [80, 'CZK']]]);
});

test('R-91: každý poplatek dostane svou vlastní minci, i když se česky skloňuje a pořadí sloupců je jiné', () => {
  for (const [hlavicka, nakup] of [
    ['Poplatek,Mince poplatku,Síťový poplatek,Mince síťového poplatku', '0.01,BNB,50,CZK'],
    ['Síťový poplatek,Poplatek,Mince poplatku,Mince síťového poplatku', '50,0.01,BNB,CZK'],
    ['Service fee,Fee,Fee Coin,Service fee coin', '50,0.01,BNB,CZK'],
    ['Commission,Commission Asset,Service fee,Service Fee Currency', '0.01,BNB,50,CZK'],
  ]) {
    const p = pruvodce(BNB(hlavicka, nakup, nakup), { sectiPoplatky: 'ano', poplatekVCastce: 'ne' }, KRYPTO);
    assert.deepEqual([p.chyby, p.drzeno], ['', { BNB: 99.98 }], hlavicka);
    assert.deepEqual(new Set(poplatky(p)[2]), new Set([0.01, 'BNB', 50, 'CZK']), hlavicka);
  }
});

test('R-91: přesný název má přednost před podobným („Transfer fee“ a „Transaction fee“)', () => {
  const t = BNB('Transfer fee,Transaction fee,Transaction fee coin,Transfer fee coin', '50,0.01,BNB,CZK', '50,0.01,BNB,CZK');
  const p = pruvodce(t, { sectiPoplatky: 'ano', poplatekVCastce: 'ne' }, KRYPTO);
  assert.deepEqual([p.chyby, p.drzeno, new Set(poplatky(p)[2])], ['', { BNB: 99.98 }, new Set([0.01, 'BNB', 50, 'CZK'])]);
});

test('R-91: na měnu druhého poplatku se průvodce zeptá i u obchodu za stablecoin', () => {
  const t = radky('Date,Type,Asset,Amount,Total,Currency,Fee,Fee Coin,Service fee', '2025-02-01,Buy,BTC,1,100000,USDT,0.01,BNB,3', '2026-03-01,Sell,BTC,1,110000,USDT,0.02,BNB,4');
  const bez = pruvodce(t, { sectiPoplatky: 'ano' }, KRYPTO);
  assert.match(bez.chyby, /„Service fee“ v měně BNB, nebo USDT/);
  const p = pruvodce(t, { sectiPoplatky: 'ano', menaDalsich: 'obchod', poplatekVCastce: 'ano' }, KRYPTO);
  // nákup za USDT je směna USDT za BTC; u prodeje se USDT poplatek připočte zpátky k částce
  assert.deepEqual([p.chyby, p.vysledek.nerozpoznane.length, poplatky(p)], ['', 0, [[0.01, 'BNB', 3, 'USDT'], [0.02, 'BNB', 4, 'USDT']]]);
  assert.deepEqual(p.vysledek.transakce.map((x) => [x.typ, x.aktivum, x.mnozstvi, x.mena, x.protihodnota]), [['smena', 'USDT', 99997, 'BTC', 1], ['smena', 'BTC', 1, 'USDT', 110004]]);
});

test('R-91: vybraný poplatek bez měny nedostane minci druhého poplatku a cizí sloupec se mu ani nenabídne', () => {
  const t = BNB('Service fee,Commission,Service fee coin', '0.004,20,BNB', '0.009,30,BNB');
  const { tabulka, navrh: m } = pripravMapovani(t);
  m.pevne.druh = KRYPTO;
  m.sectiPoplatky = 'ano';
  zmenSloupec(tabulka, m, 'poplatek', 'Commission');
  m.sectiPoplatky = 'ano';
  assert.equal(m.sloupce.menaPoplatku, null);
  const o = otazkaNaMenuPoplatku(tabulka, m);
  assert.deepEqual([o.druh, o.priklad, o.mena, o.sloupce], ['ucet', 'BNB', 'CZK', ['Commission']]);
});

test('R-91: jeden poplatek s obecným sloupcem mince se čte jako dřív, bez nové otázky', () => {
  for (const nazev of ['Fee Coin', 'Mince poplatku', 'Commission Asset', 'Měna poplatku', 'Fee currency']) {
    const p = pruvodce(BNB(`Commission,${nazev}`, '0.01,BNB', '0.02,BNB'), {}, KRYPTO);
    assert.deepEqual([p.chyby, p.drzeno, otazkaNaMenuDalsich(p.tabulka, p.m)], ['', { BNB: 99.97 }, null], nazev);
  }
});

/* ---------- R-92: Hlídač po Novém roce ---------- */

const SABLONA = 'datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;poplatek;mena_poplatku;platforma';
const MSFT = ['2025-01-13;nakup;cenny papir;MSFT;100;500000;CZK;;;X', '2026-03-16;prodej;cenny papir;MSFT;100;640000;CZK;;;X'];
function hlidac(dnes, ...r) {
  // dnesek: řádky „z budoucnosti“ by se jinak podle skutečného dneška odmítly už při čtení
  const vysledek = nactiSoubor({ nazev: 'x.csv', text: radky(SABLONA, ...r) }, { dnesek: '2029-01-01' });
  const stav = vychoziStav();
  stav.soubory.push({ nazev: 'x.csv', vysledek });
  return { v: spocitej(stav, { kurzy, vypisy: VYPISY }), stav, dane: DANE, vypisy: VYPISY, dnes, ukazka: false, zdanimTo: '#' };
}

test('R-92: v lednu 2027 Hlídač ukáže rok 2026 i s daní 21 000 Kč a řekne proč', () => {
  const ctx = hlidac('2027-01-05', ...MSFT);
  assert.deepEqual(rokyPrehledu(ctx.v.realizace, ctx.dnes, DANE), { letos: 2027, prvni: 2026, roky: [2027, 2026], vychozi: 2026, sProdejem: [2026], starsi: [] });
  const t = holy(limityHtml(ctx));
  assert.match(t, /Letos \(2027\) jsme v datech žádný prodej nenašli, proto ukazujeme rok 2026\. Letošní limit uvidíš, když vybereš 2027\./);
  assert.match(t, /V roce 2026 prodáno za 640 000 Kč\. Limit 100 000 Kč je překročený/);
  assert.match(t, /Orientační daň z prodejů za rok 2026: 21 000 Kč(?! \()/);
  assert.doesNotMatch(t, /zbývá/);
  // letošek jde vybrat a upozorní na loňské prodeje
  const letos = holy(limityHtml(ctx, 2027));
  assert.match(letos, /Prodeje máš i v roce 2026\. Uvidíš je, když výš změníš rok\./);
  assert.match(letos, /Letos jsme v nahraných datech nenašli žádný prodej\. Celý limit 100 000 Kč je volný/);
  assert.doesNotMatch(letos, /Orientační daň/);
});

test('R-92: s letošním prodejem je výchozí letošek, budoucí rok se nenabízí a starší se přizná', () => {
  const ctx = hlidac('2027-02-01', '2023-01-02;nakup;cenny papir;AAPL;10;1000;CZK;;;X', '2024-01-02;prodej;cenny papir;AAPL;5;900;CZK;;;X', '2025-01-02;prodej;cenny papir;AAPL;5;900;CZK;;;X', ...MSFT,
    '2026-12-01;nakup;krypto;BTC;1;100000;CZK;;;X', '2027-01-20;prodej;krypto;BTC;0.5;60000;CZK;;;X', '2028-01-20;prodej;krypto;BTC;0.1;60000;CZK;;;X');
  const r = rokyPrehledu(ctx.v.realizace, ctx.dnes, DANE);
  assert.deepEqual([r.roky, r.vychozi, r.starsi], [[2027, 2026], 2027, [2025, 2024]]);
  const t = holy(limityHtml(ctx));
  assert.match(t, /Letos prodáno za 60 000 Kč z limitu 100 000 Kč\. Do limitu zbývá 40 000 Kč/);
  assert.match(t, /Prodeje máš i v roce 2026/);
  assert.match(t, /Prodeje z let 2024 a 2025 tu nepočítáme, známe jen pravidla platná od roku 2026\./);
});

test('R-92: v roce 2026 se nic nemění: jediný rok a stejné věty', () => {
  const ctx = hlidac('2026-12-25', ...MSFT);
  assert.deepEqual(rokyPrehledu(ctx.v.realizace, ctx.dnes, DANE).roky, [2026]);
  const t = holy(limityHtml(ctx));
  assert.match(t, /Letos prodáno za 640 000 Kč\. Limit 100 000 Kč je překročený/);
  assert.match(t, /Orientační daň z prodejů za rok 2026: 21 000 Kč/);
  assert.doesNotMatch(t, /Prodeje máš i|proto ukazujeme|nepočítáme, známe/);
});

test('R-92: za minulý rok se neúplná data poznají: prodej bez hodnoty a prodej bez nákupu', () => {
  const smena = hlidac('2027-01-05', '2025-02-01;nakup;krypto;BTC;1;1000000;CZK;;;X', '2026-02-01;smena;krypto;BTC;0.1;2;ETH;;;X');
  const t = holy(limityHtml(smena));
  assert.match(t, /Zatím nejde určit, jestli ses v roce 2026 do limitu 100 000 Kč vešel\(a\)\. Prodáno za 0 Kč, ale 1 prodej nemá ve výpisu hodnotu\./);
  assert.match(t, /Některé prodeje z roku 2026 nemají ocenění/);
  assert.match(t, /za rok 2026: 0 Kč \(neúplné, v datech něco chybí\)/);
  assert.match(holy(limityHtml(hlidac('2027-01-05', MSFT[1]))), /za rok 2026: 0 Kč \(neúplné/);
  const vLimitu = holy(limityHtml(hlidac('2027-01-05', MSFT[0], '2026-03-16;prodej;cenny papir;MSFT;10;64000;CZK;;;X')));
  assert.match(vLimitu, /V roce 2026 prodáno za 64 000 Kč z limitu 100 000 Kč\. Limit není překročený\./);
  assert.match(vLimitu, /za rok 2026: 0 Kč(?! \()/);
});
