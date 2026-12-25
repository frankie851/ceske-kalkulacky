// Nálezy z revize kroku 02 (docs/revize/02-revize.md). Každý test nese ID nálezu a používá vstup z revize,
// na kterém nástroj dřív počítal špatně. Data jsou vymyšlená.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, chybyMapovani, pripravMapovani, otazkyNaZnamenko } from '../../../src/js/vypisy/formaty.js';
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
