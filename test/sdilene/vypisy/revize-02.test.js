// Nálezy z revize kroku 02 (docs/revize/02-revize.md). Každý test nese ID nálezu a používá vstup z revize,
// na kterém nástroj dřív počítal špatně. Data jsou vymyšlená.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, chybyMapovani, pripravMapovani, otazkyNaZnamenko, otazkaNaSmer, otazkaNaPoplatek, typySloupce, POLE } from '../../../src/js/vypisy/formaty.js';
import { prectiCislo, odhadniDesetinnou } from '../../../src/js/vypisy/hodnoty.js';
import { vychoziStav, spocitej, zkontrolujRucniNakup } from '../../../src/js/vypisy/jadro.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { rozdilyVoleb, rozdilyHtml, mapovaniHtml, kontrolaHtml } from '../../../src/js/vypisy/vystup-import.js';
import { H, DANE, VYPISY, kurzy, vypocet, cti } from './pomocnik.mjs';

/** Načte soubory { název: text } a spočítá rok 2026. mapovani: { název: potvrzené mapování }. */
function nahraj(soubory, { mapovani = {}, rok = 2026 } = {}) {
  const s = vychoziStav();
  for (const [nazev, text] of Object.entries(soubory)) s.soubory.push({ nazev, vysledek: nactiSoubor({ nazev, text }, { mapovani: mapovani[nazev] }) });
  const v = spocitej(s, { kurzy, vypisy: VYPISY });
  return { v, r: vyhodnotRok(v.realizace, rok, DANE, { emt: v.emt }), stav: s };
}
const sablona = (...radky) => `${H}\n${radky.join('\n')}\n`;
const duvody = (v) => v.nerozpoznane.map((x) => x.duvod).join(' | ');

/* ---------- R-01: desetinná čárka ---------- */

const KRAKEN_EXCEL = `txid;refid;time;type;subtype;aclass;asset;wallet;amount;fee;balance
L2;R2;10.01.2024 9:15;spend;;currency;EUR;spot / main;-500;7,5;492,5
L3;R2;10.01.2024 9:15;receive;;currency;BTC;spot / main;0,0125;0;0,0125
L4;R3;02.03.2026 17:40;trade;tradespot;currency;BTC;spot / main;-0,005;0;0,0075
L5;R3;02.03.2026 17:40;trade;tradespot;currency;EUR;spot / main;400,25;1,04;891,46
`;

test('R-01: Kraken uložený z českého Excelu dá stejný výsledek jako původní soubor s tečkami', () => {
  const excel = nahraj({ 'ledgers.csv': KRAKEN_EXCEL });
  const puvodni = nahraj({ 'ledgers.csv': KRAKEN_EXCEL.replace(/(\d),(\d)/g, '$1.$2') });
  for (const { v, r } of [excel, puvodni]) {
    assert.deepEqual(v.transakce.map((t) => [t.typ, t.aktivum, t.mnozstvi, t.protihodnota, t.mena]), [['nakup', 'BTC', 0.0125, 500, 'EUR'], ['prodej', 'BTC', 0.005, 400.25, 'EUR']]);
    // 400,25 EUR × 24,275 Kč (ČNB 2. 3. 2026) = 9 716 Kč, pod limitem 100 000 Kč → daň 0 Kč (dřív 145 278 Kč)
    assert.equal(Math.round(r.vysledek.uhrny.kryptoaktivum.uhrnProTest), 9716);
    assert.equal(r.vysledek.orientacniDan, 0);
  }
});

test('R-01: Kraken s tečkami i čárkami najednou: dvojznačné číslo se nehádá, řádky jsou mezi nerozpoznanými', () => {
  const text = `txid;refid;time;type;subtype;aclass;asset;wallet;amount;fee;balance
L1;R1;2026-01-10 09:15:00;trade;;currency;EUR;spot / main;-1.250;0;0
L2;R1;2026-01-10 09:15:00;trade;;currency;BTC;spot / main;0,0125;0;0,0125
`;
  const v = nactiSoubor({ nazev: 'k.csv', text });
  assert.equal(v.transakce.length, 0);
  assert.equal(v.nerozpoznane.length, 2, 'žádný řádek nezmizí');
});

test('R-01: šablona s tečkou v množství a čárkou v částce (0.5 a 500000,50)', () => {
  const v = nactiSoubor({ nazev: 's.csv', text: sablona('2026-01-05;nakup;krypto;BTC;0.5;500000,50;CZK;;;;;A;') });
  // dřív 50 000 050 Kč
  assert.deepEqual([v.transakce[0].mnozstvi, v.transakce[0].protihodnota], [0.5, 500000.5]);
});

test('R-01: druhá značka smí být jen oddělovač trojic, jinak se nikdy nemaže', () => {
  const ocekavane = [
    ['0,0125', '.', 0.0125], ['400,25', '.', 400.25], ['-0,005', '.', -0.005], ['7.5', ',', 7.5], ['500000,50', '.', 500000.5],
    ['1,234', '.', 1234], ['1,234', ',', 1.234], ['1,234,567.89', '.', 1234567.89], ['1.234.567,89', ',', 1234567.89],
    ['1 234,56', 'auto', 1234.56], ['1,5E-05', '.', 0.000015], ['1,234E-05', '.', 0.00001234], ['12,5 Kč', '.', 12.5],
  ];
  for (const [text, desetinna, cislo] of ocekavane) assert.equal(prectiCislo(text, { desetinna }), cislo, `${text} (${desetinna})`);
  // nesmyslné seskupení a číslo, ze kterého Excel udělal datum (1.12 → „1.XII“), není číslo
  for (const text of ['1,23,4', '12,34.567,8', '1.XII', '12.V', 'XII.34']) assert.ok(Number.isNaN(prectiCislo(text)), text);
  // v souboru jsou jasné důkazy pro obě značky → neodhaduje se jedna pro všechno
  assert.equal(odhadniDesetinnou(['0.5', '500000,50']), null);
  assert.equal(odhadniDesetinnou(['0,125', '45.000']), ',');
});

/* ---------- R-02: znaménko minus ---------- */

const TRADE = 'date,type,asset,quantity,total,currency\n2025-02-01,Trade,BTC,1,1000000,CZK\n2026-02-01,Trade,BTC,-1,2000000,CZK\n';

test('R-02: jeden typ „Trade“ a prodej jen se znaménkem minus: průvodce se zeptá a prodej se spočítá', () => {
  const p = nactiSoubor({ nazev: 't.csv', text: TRADE });
  assert.equal(p.stav, 'mapovani');
  const m = { ...p.navrh, typy: { Trade: 'nakup' }, pevne: { ...p.navrh.pevne, druh: 'kryptoaktivum' } };
  assert.deepEqual(otazkyNaZnamenko(p.tabulka, m), [{ text: 'Trade', typ: 'nakup', zdroj: 'mnozstvi' }]);
  assert.match(chybyMapovani(m, p.tabulka).join(' '), /Řádky „Trade“ mají plus i minus\. Vyber, co znamená minus/);
  assert.match(mapovaniHtml({ nazev: 't.csv', ...p, navrh: m }, 0), /Co u „Trade“ znamená minus u množství[\s\S]*Prodej, plus je nákup/);
  // odpověď „minus je prodej“: zisk 2 000 000 − 1 000 000 = 1 000 000 Kč, daň 150 000 Kč (dřív 0 Kč)
  const smer = { ...m, znamenka: { Trade: 'smer' } };
  assert.deepEqual(chybyMapovani(smer, p.tabulka), []);
  const a = nahraj({ 't.csv': TRADE }, { mapovani: { 't.csv': smer } });
  assert.deepEqual(a.v.transakce.map((t) => t.typ), ['nakup', 'prodej']);
  assert.equal(a.r.vysledek.orientacniDan, 150000);
  // odpověď „minus je storno“ i chybějící odpověď: řádek se nezapočítá, ale je vidět
  for (const znamenka of [{ Trade: 'storno' }, {}, undefined]) {
    const b = nahraj({ 't.csv': TRADE }, { mapovani: { 't.csv': { ...m, znamenka } } });
    assert.equal(b.v.transakce.length, 1);
    assert.match(duvody(b.v), /záporným množstvím/);
  }
});

test('R-02: směr obchodu jen podle znaménka částky (minus = zaplaceno, plus = přijato)', () => {
  const text = 'date,type,asset,quantity,total,currency\n2025-02-01,Trade,BTC,1,-1000000,CZK\n2026-02-01,Trade,BTC,1,2000000,CZK\n';
  const p = nactiSoubor({ nazev: 't.csv', text });
  const m = { ...p.navrh, typy: { Trade: 'nakup' }, pevne: { ...p.navrh.pevne, druh: 'kryptoaktivum' } };
  assert.equal(otazkyNaZnamenko(p.tabulka, m)[0].zdroj, 'protihodnota');
  assert.equal(chybyMapovani(m, p.tabulka).length, 1);
  const { r } = nahraj({ 't.csv': text }, { mapovani: { 't.csv': { ...m, znamenka: { Trade: 'smer' } } } });
  assert.equal(r.vysledek.orientacniDan, 150000);
});

test('R-02: storno ve vzorové šabloně se nezapočítá jako další nákup ani prodej', () => {
  const { v } = nahraj({ 's.csv': sablona(
    '2025-02-01;nakup;krypto;BTC;1;1000000;CZK;;;;;A;', '2025-03-01;nakup;krypto;BTC;-1;1000000;CZK;;;;;A;storno',
    '2025-04-01;prodej;krypto;BTC;0,1;200000;CZK;;;;;A;', '2025-04-02;prodej;krypto;BTC;0,1;200000;CZK;;;;;A;', '2025-04-03;prodej;krypto;BTC;-0,1;200000;CZK;;;;;A;storno') });
  assert.deepEqual(v.transakce.map((t) => [t.typ, t.mnozstvi]), [['nakup', 1], ['prodej', 0.1], ['prodej', 0.1]]);
  assert.deepEqual(v.nerozpoznane.map((x) => x.radek), [3, 6]);
  assert.match(duvody(v), /nejspíš storno nebo oprava/);
});

test('R-02: výpis, který prodeje a výběry píše vždy s minusem, funguje dál bez otázky', () => {
  const text = 'date,type,asset,quantity,total,currency\n2025-02-01,Buy,BTC,1,-1000000,CZK\n2026-02-01,Sell,BTC,-0.5,1000000,CZK\n2026-02-02,Withdrawal,BTC,-0.1,,\n';
  const p = nactiSoubor({ nazev: 't.csv', text });
  const m = { ...p.navrh, pevne: { ...p.navrh.pevne, druh: 'kryptoaktivum' } };
  assert.deepEqual(chybyMapovani(m, p.tabulka), []);
  const { v } = nahraj({ 't.csv': text }, { mapovani: { 't.csv': m } });
  assert.deepEqual(v.transakce.map((t) => [t.typ, t.mnozstvi]), [['nakup', 1], ['prodej', 0.5], ['vyber', 0.1]]);
  assert.equal(v.nerozpoznane.length, 0);
});

/* ---------- R-03: stejná zkratka u krypta a akcie ---------- */

const KRYPTO_DASH = `"txid","refid","time","type","subtype","aclass","asset","wallet","amount","fee","balance"
"a","r1","2020-01-10 09:15:30","trade","","currency","EUR","spot","-500","0","0"
"b","r1","2020-01-10 09:15:30","trade","","currency","DASH","spot","10","0","10"
`;
const AKCIE_DASH = `Statement,Header,Field Name,Field Value
Trades,Header,DataDiscriminator,Asset Category,Currency,Symbol,Date/Time,Quantity,T. Price,C. Price,Proceeds,Comm/Fee,Basis,Realized P/L,MTM P/L,Code
Trades,Data,Order,Stocks,USD,DASH,"2026-01-15, 10:30:00",10,100,100,-1000,-1,1001,0,0,O
Trades,Data,Order,Stocks,USD,DASH,"2026-06-10, 15:45:12",-10,600,600,6000,-1,-1001,0,0,C
`;

test('R-03: prodej akcie si nebere nákup krypta se stejnou zkratkou', () => {
  const jenAkcie = nahraj({ 'ibkr.csv': AKCIE_DASH });
  const oboje = nahraj({ 'ledgers.csv': KRYPTO_DASH, 'ibkr.csv': AKCIE_DASH });
  assert.equal(jenAkcie.r.vysledek.orientacniDan, 15730);
  assert.equal(oboje.r.vysledek.orientacniDan, 15730, 'krypto DASH na daň z akcií DASH nemá vliv (dřív 0 Kč)');
  assert.deepEqual(oboje.r.kusy.map((k) => [k.druh, k.nakup, k.zaver]), [['cenny-papir', '2026-01-15', 'zdanitelne']]);
  // krypto zůstalo celé
  assert.deepEqual(oboje.v.loty.filter((l) => l.zbyva > 0).map((l) => [l.druh, l.aktivum, l.zbyva]), [['kryptoaktivum', 'DASH', 10]]);
});

test('R-03: průměrná cena, směna a poplatek v kryptu berou jen ze zásoby krypta', () => {
  const { v } = vypocet([
    '2025-01-01;nakup;cenný papír;DASH;10;100000;CZK;;;;;Broker;', '2025-01-02;nakup;krypto;DASH;10;1000;CZK;;;;;Burza;',
    '2025-01-03;nakup;krypto;DASH;10;3000;CZK;;;;;Burza;', '2025-01-04;nakup;krypto;BTC;1;1000000;CZK;1;DASH;;;Burza;',
    '2025-01-05;smena;krypto;BTC;0,1;5;DASH;;;100000;CZK;Burza;', '2026-01-06;prodej;cenný papír;DASH;5;200000;CZK;;;;;Broker;',
  ], 2026, { nastaveni: { metoda: 'prumer' } });
  const drzeno = (druh) => v.loty.filter((l) => l.druh === druh && l.aktivum === 'DASH').reduce((a, l) => a + l.zbyva, 0);
  assert.equal(drzeno('cenny-papir'), 5);
  assert.equal(drzeno('kryptoaktivum'), 24); // 10 + 10 − 1 (poplatek) + 5 (směna)
  // akcie: průměrná cena 10 000 Kč za kus, krypto ji nesmí stáhnout dolů
  assert.equal(v.realizace.find((k) => k.druh === 'cenny-papir').nakladyKc, 50000);
});

test('R-03: akcie se zkratkou, která je zároveň kódem měny (HKD), se nezahodí jako peníze', () => {
  const { v, rokVysledek } = vypocet(['2025-01-01;nakup;cenný papír;HKD;10;50000;CZK;;;;;Broker;', '2026-01-06;prodej;cenný papír;HKD;10;150000;CZK;;;;;Broker;'], 2026);
  assert.deepEqual(v.transakce.map((t) => t.aktivum), ['HKD', 'HKD']);
  assert.equal(rokVysledek.vysledek.orientacniDan, 15000);
});

test('R-03: stejný obchod s akcií a s kryptem se stejnou zkratkou není duplicita', () => {
  const radek = (druh) => sablona(`2026-01-05;nakup;${druh};DASH;1;1000;CZK;;;;;A;`);
  assert.equal(nahraj({ 'a.csv': radek('krypto'), 'b.csv': radek('cenný papír') }).v.problemy.duplicity.length, 0);
});

/* ---------- R-04: neznámý druh ---------- */

test('R-04: dluhopis se nebere jako krypto a neubírá z limitu krypta', () => {
  const { v, r } = nahraj({ 'd.csv': sablona(
    '2025-01-01;nakup;dluhopis;STATNI30;10;70000;CZK;;;;;Banka;', '2025-01-01;nakup;krypto;ETH;1;50000;CZK;;;;;A;',
    '2026-02-01;prodej;dluhopis;STATNI30;10;80000;CZK;;;;;Banka;', '2026-02-01;prodej;krypto;ETH;1;80000;CZK;;;;;A;') });
  assert.deepEqual(v.transakce.map((t) => t.aktivum), ['ETH', 'ETH']);
  assert.equal(r.vysledek.orientacniDan, 0); // dřív 6 000 Kč
  assert.deepEqual(v.nerozpoznane.map((x) => x.radek), [2, 4]);
  assert.match(duvody(v), /Neznámý druh „dluhopis“/);
});

test('R-04: druhy, které nástroj zná, nezná, a prázdné pole', () => {
  const druhRadku = (druh) => {
    const v = nactiSoubor({ nazev: 'd.csv', text: sablona(`2026-01-05;nakup;${druh};XYZ;1;1000;CZK;;;;;A;`) });
    return v.transakce[0]?.druh ?? null;
  };
  for (const d of ['cenný papír', 'CP', 'akcie', 'ETF', 'podílový list', 'Stock', 'fond']) assert.equal(druhRadku(d), 'cenny-papir', d);
  for (const d of ['krypto', 'Cryptocurrency', 'token']) assert.equal(druhRadku(d), 'kryptoaktivum', d);
  for (const d of ['dluhopis', 'bond', 'ETC', 'Stock Option', 'crypto future', 'CFD', '']) assert.equal(druhRadku(d), null, d || '(prázdné)');
});

test('R-04: soubor bez sloupce s druhem: průvodce nic nepředvolí a u kódů ISIN napoví cenné papíry', () => {
  const text = 'Action,Time,ISIN,Ticker,No. of shares,Total,Currency\nMarket buy,2025-01-05 10:00:00,IE00BK5BQT80,VWCE,10,1000,EUR\n';
  const p = nactiSoubor({ nazev: 't212.csv', text });
  assert.equal(p.navrh.pevne.druh, null);
  assert.match(chybyMapovani(p.navrh, p.tabulka).join(' '), /Vyber, jestli jsou v souboru kryptoaktiva, nebo cenné papíry/);
  const html = mapovaniHtml({ nazev: 't212.csv', ...p }, 0);
  assert.match(html, /<option value="" selected>Vyber druh pro celý soubor/);
  assert.match(html, /V souboru jsou kódy ISIN\. Ty mívají akcie a ETF/);
  // vzorová šablona, ze které někdo smazal sloupec druh, jde také přes průvodce
  const bezDruhu = nactiSoubor({ nazev: 's.csv', text: 'datum;typ;aktivum;mnozstvi;protihodnota;mena\n2026-01-05;nakup;VWCE;1;3000;CZK\n' });
  assert.equal(bezDruhu.stav, 'mapovani');
  assert.match(mapovaniHtml({ nazev: 's.csv', ...bezDruhu }, 0), /chybí v ní sloupec s druhem/);
});

/* ---------- R-05: neoceněná směna a limit ---------- */

test('R-05: směna bez hodnoty: „vejde se do limitu“ se netvrdí, dokud hodnotu neznáme', () => {
  const radky = ['2025-01-01;nakup;krypto;BTC;2;3000000;CZK;;;;;A;', '2026-02-01;prodej;krypto;BTC;0,02;44000;CZK;;;;;A;', '2026-03-01;smena;krypto;BTC;1;20;ETH;;;;;A;'];
  const { v, rokVysledek: r } = vypocet(radky, 2026);
  assert.deepEqual(r.neuplne.limitNejisty, { kryptoaktivum: 1 });
  assert.deepEqual(r.kusy.map((k) => k.zaver), ['nelze-urcit']);
  // po doplnění hodnoty 50 000 Kč je úhrn 94 000 Kč a limit platí
  const id = v.problemy.chybiOceneni[0].id;
  const s = vypocet(radky, 2026, { rucniOceneni: { [id]: 50000 } }).rokVysledek;
  assert.deepEqual([s.neuplne.limitNejisty, s.vysledek.uhrny.kryptoaktivum.uhrnProTest, s.kusy.map((k) => k.zaver)], [{}, 94000, ['osvobozeno-limit', 'osvobozeno-limit']]);
});

test('R-05: nejistý limit krypta se netýká akcií ani kusů po časovém testu', () => {
  const { rokVysledek: r } = vypocet([
    '2020-01-01;nakup;krypto;BTC;1;200000;CZK;;;;;A;', '2025-01-01;nakup;cenný papír;VWCE;1;3000;CZK;;;;;B;', '2025-01-01;nakup;krypto;ETH;1;50000;CZK;;;;;A;',
    '2026-02-01;prodej;krypto;BTC;0,01;20000;CZK;;;;;A;', '2026-02-01;prodej;cenný papír;VWCE;1;4000;CZK;;;;;B;', '2026-03-01;smena;krypto;ETH;1;0,02;BTC;;;;;A;',
  ], 2026);
  assert.deepEqual(r.kusy.map((k) => [k.aktivum, k.zaver]), [['BTC', 'osvobozeno-cas'], ['VWCE', 'osvobozeno-limit']]);
});

/* ---------- R-06: pro která kryptoaktiva osvobození platí ---------- */

test('R-06: výhrada k osvobození krypta je ve společných pravidlech s citací a stavem „nejasné“', () => {
  const r = DANE.prodeje.krypto.rozsahOsvobozeni;
  assert.equal(r.stav, 'nejasne');
  assert.match(r.text, /MiCA/);
  assert.match(r.zdroj.url, /Krypto-29_4_2026\.pdf$/);
  assert.match(r.zdroj.citace, /pouze na taková kryptoaktiva, která odpovídají tomuto regulatornímu a účelovému rámci/);
});

/* ---------- R-08: úvodní řádky nad hlavičkou ---------- */

const S_UVODEM = 'Výpis transakcí;;;;;\nÚčet: 12345;;;;;\n\nDatum;Typ;Aktivum;Množství;Celkem;Měna\n2025-02-01;Nákup;BTC;1;1000000;CZK\n2026-02-01;Prodej;BTC;0,5;800000;CZK\n';

test('R-08: řádek s názvy sloupců se najde i pod úvodním textem a jde změnit', () => {
  const p = nactiSoubor({ nazev: 'u.csv', text: S_UVODEM });
  assert.equal(p.stav, 'mapovani');
  assert.equal(p.navrh.hlavickaRadek, 2, 'třetí neprázdný řádek');
  assert.deepEqual([p.navrh.sloupce.datum, p.navrh.sloupce.mnozstvi], ['Datum', 'Množství']);
  assert.match(mapovaniHtml({ nazev: 'u.csv', ...p }, 0), /Řádek s názvy sloupců[\s\S]*Řádek 4: Datum/);
  const m = { ...p.navrh, pevne: { ...p.navrh.pevne, druh: 'kryptoaktivum' } };
  const { v } = nahraj({ 'u.csv': S_UVODEM }, { mapovani: { 'u.csv': m } });
  assert.deepEqual(v.transakce.map((t) => [t.typ, t.mnozstvi, t.radky]), [['nakup', 1, [5]], ['prodej', 0.5, [6]]]);
  // úvodní řádky nezmizí, jsou mezi vynechanými
  assert.deepEqual(v.vynechane.map((x) => [x.radek, x.duvod]), [[1, 'Řádek nad názvy sloupců.'], [2, 'Řádek nad názvy sloupců.']]);
  // ruční volba jiného řádku
  assert.deepEqual(pripravMapovani(S_UVODEM, 0).tabulka.hlavicka[0], 'Výpis transakcí');
});

/* ---------- R-10: jedna daň na stránce ---------- */

test('R-10: porovnání voleb umí počítat jen krypto a řekne, z čeho daň je', () => {
  const { stav } = nahraj({ 's.csv': sablona(
    '2025-01-01;nakup;krypto;BTC;1;100000;CZK;;;;;A;', '2025-01-01;nakup;akcie;VWCE;10;100000;CZK;;;;;B;',
    '2026-02-01;prodej;krypto;BTC;1;200000;CZK;;;;;A;', '2026-02-01;prodej;akcie;VWCE;10;300000;CZK;;;;;B;') });
  const p = { kurzy, vypisy: VYPISY };
  const vse = rozdilyVoleb(stav, p, 2026, DANE);
  const krypto = rozdilyVoleb(stav, p, 2026, DANE, { druh: 'kryptoaktivum' });
  assert.equal(vse[0].dan, 45000);
  assert.equal(krypto[0].dan, 15000);
  assert.match(rozdilyHtml(vse, 2026).metoda, /Počítáno z krypta i cenných papírů\.$/);
  assert.match(rozdilyHtml(krypto, 2026).metoda, /Počítáno jen z krypta\.$/);
});

/* ---------- R-11: převod akcií mezi brokery ---------- */

test('R-11: část Transfers z Interactive Brokers je mezi nerozpoznanými s radou, ne mezi přehledy', () => {
  const text = `${AKCIE_DASH}Transfers,Header,Asset Category,Currency,Symbol,Date,Type,Direction,Xfer Company,Xfer Account,Qty,Xfer Price,Market Value,Realized P/L,Cash Amount,Code
Transfers,Data,Stocks,USD,AAPL,2026-02-03,ACATS,In,Jiný broker,U999,5,--,1000,0,0,
Transfers,Data,Total,,,,,,,,,,1000,0,0,
`;
  const { v } = nahraj({ 'ibkr.csv': text });
  assert.equal(v.nerozpoznane.length, 1);
  assert.match(v.nerozpoznane[0].text, /AAPL/);
  assert.match(duvody(v), /nahraj výpis původního brokera, nebo nákup doplň ručně/);
  assert.ok(v.vynechane.some((x) => /Součtový řádek/.test(x.duvod)));
});

/* ---------- R-16: budoucí datum ---------- */

test('R-16: datum v budoucnosti je mezi nerozpoznanými, dnešek ještě ne', () => {
  const text = sablona('2026-12-25;nakup;krypto;BTC;1;1000;CZK;;;;;A;', '2026-12-26;nakup;krypto;BTC;1;1000;CZK;;;;;A;', '2099-01-01;nakup;krypto;BTC;1;1000;CZK;;;;;A;');
  const v = nactiSoubor({ nazev: 'b.csv', text }, { dnesek: '2026-12-25' });
  assert.deepEqual(v.transakce.map((t) => t.datum), ['2026-12-25']);
  assert.deepEqual(v.nerozpoznane.map((x) => x.radek), [3, 4]);
  assert.match(v.nerozpoznane[1].duvod, /Datum 1\.\s1\.\s2099 je v budoucnosti/);
  const nakup = { aktivum: 'BTC', mnozstvi: 1, cenaKc: 1, datum: '2026-12-26' };
  assert.deepEqual(zkontrolujRucniNakup(nakup, '2026-12-25'), ['Datum nákupu nemůže být v budoucnosti.']);
  assert.deepEqual(zkontrolujRucniNakup(nakup, '2026-12-26'), []);
});

/* ---------- R-17: znak # v názvu souboru ---------- */

test('R-17: stejné transakce ve dvou souborech se poznají i se znakem # v názvu', () => {
  const text = sablona('2025-01-01;nakup;krypto;BTC;1;100000;CZK;;;;;A;', '2026-02-01;prodej;krypto;BTC;1;150000;CZK;;;;;A;');
  const { v } = nahraj({ 'vypis #1.csv': text, 'vypis #2.csv': text });
  assert.equal(v.problemy.duplicity.length, 2);
  assert.deepEqual(v.problemy.duplicity[0].soubory, ['vypis #1.csv', 'vypis #2.csv']);
});

/* ---------- R-18: dva tokeny se stejnou zkratkou ---------- */

test('R-18: oba nástroje říkají, že dva tokeny se stejnou zkratkou nerozliší', () => {
  for (const nastroj of ['dac8-zrcadlo', 'hlidac-casoveho-testu']) {
    const pravidla = JSON.parse(cti(`src/nastroje/${nastroj}/rules.json`));
    assert.ok(pravidla.meta.neovereno.some((x) => /Dva různé tokeny se stejnou zkratkou/.test(x)), nastroj);
  }
});

/* ---------- R-21: Kraken „transfer“ ---------- */

test('R-21: Kraken „transfer“: eura se vynechají, u krypta se řekne, že původ neznáme', () => {
  const text = `"txid","refid","time","type","subtype","aclass","asset","wallet","amount","fee","balance"
"a","r1","2026-01-10 09:15:30","transfer","","currency","EUR","spot","5000","0","5000"
"b","r2","2026-01-11 09:15:30","transfer","","currency","BTC","spot","1","0","1"
"c","r3","2026-01-12 09:15:30","transfer","spottostaking","currency","BTC","spot","-1","0","0"
`;
  const v = nactiSoubor({ nazev: 'k.csv', text });
  assert.equal(v.transakce.length, 0, 'žádná „odměna 5 000 EUR“');
  assert.deepEqual(v.vynechane.map((x) => x.radek), [2, 4]);
  assert.deepEqual(v.nerozpoznane.map((x) => x.radek), [3]);
  assert.match(v.nerozpoznane[0].duvod, /airdrop, nákup přes přepážku OTC nebo přesun z futures/);
});

/* ---------- R-22 a R-23: našlo se při opravách ---------- */

test('R-22: počet kusů v poli: „1.250“ jde číst dvěma způsoby, prázdná cena se nepřijme', async () => {
  const { prectiKusy } = await import('../../../src/js/vypisy/hodnoty.js');
  assert.deepEqual(['1,25', '1.25', '0.001', '1 250', ''].map(prectiKusy), [1.25, 1.25, 0.001, 1250, null]);
  assert.ok(Number.isNaN(prectiKusy('1.250')));
  const nakup = { aktivum: 'BTC', datum: '2025-01-01', mnozstvi: 1, cenaKc: 1 };
  assert.match(zkontrolujRucniNakup({ ...nakup, mnozstvi: NaN }).join(' '), /jde přečíst víc způsoby/);
  assert.match(zkontrolujRucniNakup({ ...nakup, cenaKc: null }).join(' '), /kolik nákup stál/);
});

test('R-23: převod akcií mezi účty je v kontrole vidět, i když se do zásoby nepřičítá', () => {
  const { v, stav } = nahraj({ 's.csv': sablona('2026-01-05;vklad;akcie;VWCE;5;;;;;;;Broker;') });
  assert.equal(v.loty.length, 0);
  assert.match(kontrolaHtml(v, stav, { vypisy: VYPISY }), /1\u00a0převod akcií nebo ETF mezi účty\. Převod není prodej\. Příchozí kusy ale nepřičítáme/);
});

/* ================= Kolo 2 ================= */

/** Připraví průvodce pro soubor a vrátí funkci, která použije mapování s úpravami. */
function pruvodce(text, uprava = {}) {
  const p = pripravMapovani(text);
  const m = { ...p.navrh, ...uprava, sloupce: { ...p.navrh.sloupce, ...uprava.sloupce }, pevne: { ...p.navrh.pevne, ...uprava.pevne } };
  if (uprava.sloupce && 'typ' in uprava.sloupce && !uprava.typy) m.typy = typySloupce(p.tabulka, m.sloupce.typ);
  return { ...p, m, chyby: chybyMapovani(m, p.tabulka).join(' '), spocti: () => nahraj({ 'x.csv': text }, { mapovani: { 'x.csv': m } }) };
}
const KRYPTO = { pevne: { druh: 'kryptoaktivum' } };

/* ---------- R-25: směr obchodu v jiném sloupci ---------- */

// Vstup F z revize
const VSTUP_F = `Date,Pair,Asset,Type,Side,Quantity,Total,Currency,Status
2025-02-01 10:00:00,BTC/CZK,BTC,MARKET,BUY,1,1000000,CZK,FILLED
2026-02-01 10:00:00,BTC/CZK,BTC,MARKET,SELL,1,2000000,CZK,FILLED
`;

test('R-25: jako typ se navrhne sloupec, kde je nákup a prodej, ne druh pokynu', () => {
  const p = pruvodce(VSTUP_F, KRYPTO);
  assert.equal(p.m.sloupce.typ, 'Side');
  assert.deepEqual(p.m.typy, { BUY: 'nakup', SELL: 'prodej' });
  assert.equal(p.chyby, '');
  const { r } = p.spocti();
  // 2 000 000 − 1 000 000 = 1 000 000 Kč zisk, 15 % = 150 000 Kč (dřív 0 Kč)
  assert.deepEqual([r.vysledek.uhrny.kryptoaktivum.uhrnProTest, r.vysledek.orientacniDan], [2000000, 150000]);
});

test('R-25: kdo ručně zvolí sloupec bez nákupu a prodeje, bez výslovné volby ho nepotvrdí', () => {
  const typ = { ...KRYPTO, sloupce: { typ: 'Type' } };
  assert.match(pruvodce(VSTUP_F, typ).chyby, /Urči, co znamená: „MARKET“.*Ve sloupci „Type“ není napsané, jestli jde o nákup, nebo prodej\. Ve sloupci „Side“ ano/);
  const p = pruvodce(VSTUP_F, { ...typ, typy: { MARKET: 'nakup' } });
  assert.match(p.chyby, /^Ve sloupci „Side“ je u 1 řádku jiný směr obchodu/);
  assert.deepEqual(otazkaNaSmer(p.tabulka, p.m).jine, [{ sloupec: 'Side', hodnoty: ['BUY', 'SELL'] }]);
  const html = mapovaniHtml({ nazev: 'f.csv', tabulka: p.tabulka, navrh: p.m }, 0);
  assert.match(html, /Který sloupec říká, jestli jde o nákup, nebo prodej\?/);
  assert.match(html, /<option value="Side">„Side“ \(BUY, SELL\)<\/option>/);
  assert.match(html, /data-akce="pouzit-mapovani" data-i="0" disabled/);
  assert.equal(pruvodce(VSTUP_F, { ...typ, typy: { MARKET: 'nakup' }, typPotvrzen: 'Type' }).chyby, '');
  // prázdný sloupec typu směr také neříká
  assert.match(pruvodce(VSTUP_F.replaceAll('MARKET', ''), typ).chyby, /^Ve sloupci „Type“ není napsané/);
  // potvrzení platí jen pro ten sloupec, u kterého zaznělo
  assert.match(pruvodce(VSTUP_F, { ...typ, typy: { MARKET: 'nakup' }, typPotvrzen: 'Status' }).chyby, /^Ve sloupci „Side“/);
});

test('R-25: když si dva sloupce ve směru odporují, průvodce se zeptá, i když je v obou slovo pro nákup', () => {
  const rozpor = VSTUP_F.replaceAll('MARKET', 'Market buy');
  const p = pruvodce(rozpor, KRYPTO);
  assert.equal(p.m.sloupce.typ, 'Type');
  assert.match(p.chyby, /^Ve sloupci „Side“ je u 1 řádku jiný směr obchodu .* než podle sloupce „Type“/);
  // bez potvrzení se sporný řádek nenačte, po výslovném potvrzení platí zvolený sloupec
  assert.deepEqual([p.spocti().v.transakce.length, p.spocti().v.nerozpoznane.length], [1, 1]);
  const potvrzeno = pruvodce(rozpor, { ...KRYPTO, typPotvrzen: 'Type' });
  assert.equal(potvrzeno.chyby, '');
  assert.equal(potvrzeno.spocti().v.transakce.length, 2);
});

test('R-25: směr zapsaný písmeny B a S nástroj nehádá, ale samé nákupy bez potvrzení nepustí', () => {
  const pismena = VSTUP_F.replace(',BUY,', ',B,').replace(',SELL,', ',S,');
  assert.match(pruvodce(pismena, { ...KRYPTO, typy: { MARKET: 'nakup' } }).chyby, /by v souboru byly jen nákupy a žádný prodej/);
  const spravne = pruvodce(pismena, { ...KRYPTO, sloupce: { typ: 'Side' }, typy: { B: 'nakup', S: 'prodej' } });
  assert.equal(spravne.chyby, '');
  assert.equal(spravne.spocti().r.vysledek.orientacniDan, 150000);
});

test('R-25: sloupec se směrem se pozná i podle obsahu, název „Best Buy“ ho nesplete', () => {
  const jinyNazev = VSTUP_F.replace('Side', 'B/S strana');
  assert.equal(pruvodce(jinyNazev).m.sloupce.typ, 'B/S strana');
  const cesky = 'Datum;Druh pokynu;Smer obchodu;Aktivum;Mnozstvi;Celkem;Mena\n2025-02-01;Limitní;Koupit;BTC;1;1000;CZK\n2026-02-01;Limitní;Prodat;BTC;1;2000;CZK\n';
  assert.deepEqual(pruvodce(cesky).m.typy, { Koupit: 'nakup', Prodat: 'prodej' });
  const akcie = 'Date,Type,Symbol,Quantity,Total,Currency\n2025-02-01,Trade,Best Buy,1,1000,USD\n2025-02-02,Trade,Best Buy,2,2000,USD\n';
  assert.equal(pruvodce(akcie).m.sloupce.typ, 'Type');
  // ani ve výpisu, kde sloupec s typem vůbec není
  const bezTypu = pruvodce('Datum,Produkt,ISIN,Pocet,Celkem\n2025-02-01,BEST BUY CO,US0865161014,1,-1000\n2026-02-02,BEST BUY CO,US0865161014,-1,2000\n', { typZeZnamenka: 'mnozstvi', pevne: { druh: 'cenny-papir', mena: 'USD' } });
  assert.equal(bezTypu.m.sloupce.typ, null);
  assert.equal(bezTypu.chyby, '');
});

test('R-25: když směr určil jen uživatel a prodej by nebyl žádný, průvodce chce potvrzení', () => {
  const bezSmeru = VSTUP_F.replace('Side,', '').replace('BUY,', '').replace('SELL,', '');
  const p = pruvodce(bezSmeru, { ...KRYPTO, typy: { MARKET: 'nakup' } });
  assert.match(p.chyby, /^Podle sloupce „Type“ by v souboru byly jen nákupy a žádný prodej\. Potvrď to/);
  assert.match(mapovaniHtml({ nazev: 'f.csv', tabulka: p.tabulka, navrh: p.m }, 0), /Jsou v souboru opravdu jen nákupy\?/);
  assert.equal(pruvodce(bezSmeru, { ...KRYPTO, typy: { MARKET: 'nakup' }, typPotvrzen: 'Type' }).chyby, '');
  // vlastní zkratky N a P, které uživatel rozlišil sám, a soubor se slovem BUY se na nic neptají
  const zkratky = VSTUP_F.replace('Side,', '').replace('MARKET,BUY', 'N').replace('MARKET,SELL', 'P');
  assert.equal(pruvodce(zkratky, { ...KRYPTO, typy: { N: 'nakup', P: 'prodej' } }).chyby, '');
  assert.equal(pruvodce(VSTUP_F.split('\n').slice(0, 2).join('\n'), KRYPTO).chyby, '');
});

/* ---------- R-26: výpis bez sloupce s typem ---------- */

// Vstup G z revize (rozložení podle paměti, ne podle oficiální dokumentace brokera)
const VSTUP_G = `Datum,Čas,Produkt,ISIN,Reference,Venue,Počet,Cena,,Hodnota v domácí měně,,Hodnota,,Směnný kurz,Transakční a/nebo poplatky třetích stran,,Celkem,,ID objednávky
15-01-2025,10:30,VANGUARD FTSE ALL-WORLD UCITS ETF,IE00BK5BQT80,XET,XETA,10,100.00,EUR,-25000.00,CZK,-1000.00,EUR,25.0,-50.00,CZK,-25050.00,CZK,abc
10-06-2026,15:45,VANGUARD FTSE ALL-WORLD UCITS ETF,IE00BK5BQT80,XET,XETA,-10,600.00,EUR,150000.00,CZK,6000.00,EUR,25.0,-50.00,CZK,149950.00,CZK,def
`;
const CP_CZK = { pevne: { druh: 'cenny-papir', mena: 'CZK' } };

test('R-26: průvodce poradí, co s výpisem bez sloupce typu, a nákup s prodejem pozná podle znaménka', () => {
  assert.match(pruvodce(VSTUP_G, CP_CZK).chyby, /Vyber sloupec pro: Typ transakce\. Když ve výpisu není, zvol tam, že se nákup a prodej pozná podle znaménka/);
  for (const typZeZnamenka of ['mnozstvi', 'protihodnota']) {
    const p = pruvodce(VSTUP_G, { ...CP_CZK, typZeZnamenka, poplatekVCastce: 'ano' });
    assert.equal(p.m.sloupce.poplatek, 'Transakční a/nebo poplatky třetích stran');
    assert.equal(p.chyby, '');
    const { v, r } = p.spocti();
    assert.deepEqual(v.transakce.map((t) => [t.typ, t.mnozstvi, t.protihodnota, t.poplatek]), [['nakup', 10, 25000, 50], ['prodej', 10, 150000, 50]]);
    // 150 000 je nad limitem; 150 000 − 25 000 − 50 − 50 = 124 900 Kč zisk, 15 % = 18 735 Kč
    assert.equal(r.vysledek.orientacniDan, 18735);
  }
  // bez poplatku ve výpočtu vyjde totéž i ze sloupce „Hodnota v domácí měně“, když se poplatek platil navíc
  const navic = pruvodce(VSTUP_G, { ...CP_CZK, typZeZnamenka: 'mnozstvi', poplatekVCastce: 'ne', sloupce: { protihodnota: 'Hodnota v domácí měně' } });
  assert.equal(navic.spocti().r.vysledek.orientacniDan, 18735);
});

test('R-26: bez jediného minus průvodce neodhaduje a řádky s rozporem nebo nulou nezmizí', () => {
  const samePlus = VSTUP_G.replace('XETA,-10', 'XETA,10');
  const plus = { ...CP_CZK, typZeZnamenka: 'mnozstvi', poplatekVCastce: 'ano' };
  assert.match(pruvodce(samePlus, plus).chyby, /^Ve sloupci „Počet“ není žádné minus, takže by v souboru byly jen nákupy a žádný prodej\. Potvrď to, zkus znaménko částky/);
  assert.equal(pruvodce(samePlus, { ...plus, typZeZnamenka: 'protihodnota' }).chyby, '', 'částka minus má, podle ní to jde');
  const rozpor = `${VSTUP_G}11-06-2026,15:45,X,IE00BK5BQT80,XET,XETA,-1,1.00,EUR,-1.00,CZK,1.00,EUR,25.0,0,CZK,-1.00,CZK,ghi\n12-06-2026,15:45,X,IE00BK5BQT80,XET,XETA,0,1.00,EUR,0,CZK,1.00,EUR,25.0,0,CZK,5.00,CZK,jkl\n`;
  const { v } = pruvodce(rozpor, { ...CP_CZK, typZeZnamenka: 'mnozstvi', poplatekVCastce: 'ano' }).spocti();
  assert.deepEqual([v.transakce.length, v.nerozpoznane.length], [2, 2]);
  assert.match(duvody(v), /stejné znaménko.*číslo chybí nebo je nulové/);
  // když sloupec se slovy BUY a SELL v souboru je, znaménko se místo něj použít nedá
  assert.match(pruvodce(VSTUP_F, { ...KRYPTO, sloupce: { typ: null }, typZeZnamenka: 'mnozstvi' }).chyby, /je ve sloupci „Side“ napsaný slovem/);
});

/* ---------- R-27: poplatek započítaný v částce ---------- */

// Vstup H z revize: prodej za 100 400 Kč, poplatek 500 Kč, ve sloupci „Celkem“ 99 900 Kč
const VSTUP_H = `Datum;Typ;Aktivum;Mnozstvi;Celkem;Mena;Poplatek
2025-01-10;BUY;ETH;1;50000;CZK;0
2026-03-10;SELL;ETH;1;99900;CZK;500
`;

test('R-27: průvodce se zeptá, jestli je poplatek v částce, a podle odpovědi počítá hrubý příjem', () => {
  assert.match(POLE.protihodnota.nazev, /částka před odečtením poplatku/);
  const p = pruvodce(VSTUP_H, KRYPTO);
  assert.match(p.chyby, /^Vyber, jestli je poplatek už započítaný ve sloupci „Celkem“\.$/);
  assert.match(mapovaniHtml({ nazev: 'h.csv', tabulka: p.tabulka, navrh: p.m }, 0).replace(/\u00a0/g, ' '),
    /řádek 3 \(prodej\): částka 99 900, poplatek 500\. Když ti přišlo 99 900, zvol Ano\. Když ti přišlo 99 400, zvol Ne\./);
  const ano = pruvodce(VSTUP_H, { ...KRYPTO, poplatekVCastce: 'ano' });
  assert.equal(ano.chyby, '');
  // hrubý příjem 99 900 + 500 = 100 400 Kč (nad limitem), zisk 100 400 − 50 000 − 500 = 49 900 Kč, daň 7 485 Kč (dřív 0 Kč)
  const r = ano.spocti().r.vysledek;
  assert.deepEqual([r.uhrny.kryptoaktivum.uhrnProTest, r.orientacniDan], [100400, 7485]);
  assert.equal(pruvodce(VSTUP_H, { ...KRYPTO, poplatekVCastce: 'ne' }).spocti().r.vysledek.uhrny.kryptoaktivum.uhrnProTest, 99900);
});

test('R-27: u nákupu se poplatek z částky odečte, u směny přičte, poplatek v minci se platí zvlášť', () => {
  const nacti = (radky, uprava = {}) => pruvodce(`Datum;Typ;Aktivum;Mnozstvi;Celkem;Mena;Poplatek;Mena poplatku\n${radky}\n`, { ...KRYPTO, poplatekVCastce: 'ano', ...uprava }).spocti().v;
  const jedna = (radek) => { const t = nacti(radek).transakce[0]; return [t.typ, t.protihodnota, t.mena, t.poplatek]; };
  assert.deepEqual(jedna('2026-01-10;BUY;ETH;1;50100;CZK;100;CZK'), ['nakup', 50000, 'CZK', 100]);
  assert.deepEqual(jedna('2026-01-10;SELL;ETH;1;0.3;USDT;0.1;USDT'), ['smena', 0.4, 'USDT', 0.1]);
  const jina = nacti('2026-01-10;SELL;ETH;1;50000;CZK;0.001;BNB');
  // R-89: řádek se kvůli tomu neodmítne, prodej by jinak ve výsledku chyběl
  assert.deepEqual([jina.transakce.length, jina.nerozpoznane.length], [1, 0]);
  assert.deepEqual([jina.transakce[0].protihodnota, jina.transakce[0].poplatek, jina.transakce[0].menaPoplatku], [50000, 0.001, 'BNB']);
  assert.match(duvody(nacti('2026-01-10;BUY;ETH;1;50;CZK;100;CZK')), /Poplatek je stejný nebo větší než částka/);
});

test('R-27: příklad u otázky na poplatek respektuje, co znamená minus', () => {
  const p = (znamenka) => {
    const x = pruvodce('Datum;Typ;Aktivum;Mnozstvi;Celkem;Mena;Poplatek\n2025-01-10;Trade;ETH;1;50000;CZK;100\n2026-03-10;Trade;ETH;-1;99900;CZK;500\n', { ...KRYPTO, typy: { Trade: 'nakup' }, znamenka });
    return otazkaNaPoplatek(x.tabulka, x.m);
  };
  assert.deepEqual([p({}).typ, p({}).radek], [null, 2], 'bez odpovědi na minus se nic netvrdí');
  assert.deepEqual([p({ Trade: 'smer' }).typ, p({ Trade: 'smer' }).radek], ['prodej', 3]);
});

test('R-27: na poplatek se průvodce neptá, když není proč', () => {
  const otazka = (text) => { const p = pruvodce(text, KRYPTO); return otazkaNaPoplatek(p.tabulka, p.m); };
  assert.equal(otazka(VSTUP_H.replace('99900;CZK;500', '99900;CZK;0')), null, 'poplatky jsou nulové');
  assert.equal(otazka(VSTUP_H.replace('Poplatek', 'Poplatek;Mena poplatku').replace('99900;CZK;500', '99900;CZK;0,001;BNB')), null, 'poplatek je v jiné měně, takže v částce být nemůže');
  // vzorová šablona má význam daný (před poplatkem), i když projde průvodcem kvůli chybějícímu druhu
  assert.equal(otazka(VSTUP_H.replace('Celkem', 'Protihodnota')), null);
});

test('R-27: sloupec s poplatkem se pozná i podle delšího názvu, „včetně poplatků“ poplatek není', () => {
  const navrh = (nazev) => pruvodce(VSTUP_H.replace('Poplatek', nazev)).m.sloupce.poplatek;
  assert.equal(navrh('Transaction and/or third party fees'), 'Transaction and/or third party fees');
  for (const nazev of ['Celkem včetně poplatků', 'Total (incl. fees)', 'Net amount after fee', 'Fee rate', 'Typ poplatku']) assert.equal(navrh(nazev), null, nazev);
});

/* ---------- R-28: burzovní produkty na krypto ---------- */

// Vstup I z revize
const VSTUP_I = sablona(
  '2025-01-01;nakup;Crypto ETP;BTCE;10;70000;CZK;;;;;XTB;', '2026-02-01;prodej;Crypto ETP;BTCE;10;90000;CZK;;;;;XTB;',
  '2025-01-01;nakup;krypto;ETH;1;50000;CZK;;;;;A;', '2026-02-01;prodej;krypto;ETH;1;80000;CZK;;;;;A;',
);

test('R-28: Crypto ETP je cenný papír s vlastním limitem, ne kryptoaktivum', () => {
  const { v, r } = nahraj({ 'i.csv': VSTUP_I });
  assert.deepEqual(v.transakce.filter((t) => t.aktivum === 'BTCE').map((t) => t.druh), ['cenny-papir', 'cenny-papir']);
  // 90 000 a 80 000 Kč jsou každé pod vlastním limitem 100 000 Kč → daň 0 Kč (dřív 7 500 Kč)
  assert.deepEqual([r.vysledek.uhrny['cenny-papir'].uhrnProTest, r.vysledek.uhrny.kryptoaktivum.uhrnProTest, r.vysledek.orientacniDan], [90000, 80000, 0]);
});

test('R-28: co může být krypto i cenný papír, se nehádá', () => {
  const druhRadku = (druh) => nactiSoubor({ nazev: 'd.csv', text: sablona(`2026-01-05;nakup;${druh};XYZ;1;1000;CZK;;;;;A;`) }).transakce[0]?.druh ?? null;
  for (const d of ['Crypto ETP', 'Crypto ETN', 'ETP', 'ETNs', 'Crypto ETF', 'Exchange Traded Product']) assert.equal(druhRadku(d), 'cenny-papir', d);
  for (const d of ['krypto', 'Kryptoaktivum', 'kryptoměna', 'Crypto asset', 'Digital currency (crypto)', 'Stablecoin', 'Bitcoin']) assert.equal(druhRadku(d), 'kryptoaktivum', d);
  for (const d of ['Crypto ETC', 'Crypto trust', 'Crypto tracker', 'Tokenized stock', 'Crypto certificate']) assert.equal(druhRadku(d), null, d);
});

/* ---------- R-29: měna napsaná slovem ---------- */

test('R-29: jedna měna pro celý soubor se vybírá ze seznamu a neznámá neprojde', () => {
  const bezMeny = VSTUP_H.replace(';Mena', '').replace(/;CZK/g, '');
  const p = pruvodce(bezMeny, { ...KRYPTO, poplatekVCastce: 'ano' });
  const html = mapovaniHtml({ nazev: 'h.csv', tabulka: p.tabulka, navrh: p.m }, 0);
  assert.match(html, /<select id="vy-map-0-pevne-mena" data-map-pevne="mena"/);
  assert.match(html, /<option value="CZK">CZK – česká koruna<\/option>/);
  const mena = (kod) => pruvodce(bezMeny, { poplatekVCastce: 'ano', pevne: { druh: 'kryptoaktivum', mena: kod } });
  assert.match(mena('dolar').chyby, /Měnu „dolar“ neznáme\. Vyber ji ze seznamu/);
  assert.equal(mena('CZK').chyby, '');
  assert.equal(mena('CZK').spocti().r.vysledek.orientacniDan, 7485);
});

test('R-29: „korun“ a „euro“ ve sloupci s měnou jsou běžné měny, nejasná měna je mezi nerozpoznanými', () => {
  const s = (mena) => nactiSoubor({ nazev: 's.csv', text: sablona(`2026-01-05;nakup;krypto;ETH;1;50000;${mena};;;;;A;`) });
  for (const [slovo, kod] of [['korun', 'CZK'], ['Kč', 'CZK'], ['Koruna česká', 'CZK'], ['Euro', 'EUR'], ['eura', 'EUR'], ['€', 'EUR']]) {
    assert.deepEqual(s(slovo).transakce.map((t) => [t.typ, t.mena]), [['nakup', kod]], slovo);
  }
  for (const slovo of ['dolar', 'dolarů', 'libra', 'franky', 'zł']) {
    assert.equal(s(slovo).transakce.length, 0, slovo);
    assert.match(s(slovo).nerozpoznane[0].duvod, /neznáme\. Napiš ji zkratkou, například CZK, EUR nebo USD/);
  }
  // krypto za krypto dál funguje, i když se token jmenuje jako slovo nebo nemá název latinkou
  for (const kod of ['USDT', 'EURA', 'LIBRA', '币安人生']) assert.deepEqual(s(kod).transakce.map((t) => [t.typ, t.aktivum]), [['smena', kod]], kod);
});
