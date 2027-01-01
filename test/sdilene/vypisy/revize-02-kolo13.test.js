// Nálezy kola 10 (docs/revize/02-revize.md): R-97 prázdná částka a poplatek v jiné měně, R-98 otázka i na poplatek jen v jiné
// měně, R-100 chybějící kurz poplatku a věta o dopočteném jednotném kurzu.
// Data jsou vymyšlená, částky spočítané ručně. Kurzy ČNB 16. 3. 2026: EUR 24,435 a GBP 28,28, 13. 1. 2025: GBP 29,982.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, pripravMapovani, chybyMapovani, otazkaNaPoplatek } from '../../../src/js/vypisy/formaty.js';
import { vychoziStav, spocitej, pripravKurzy, dopocteneJednotne } from '../../../src/js/vypisy/jadro.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { mapovaniHtml, kontrolaHtml, poznamkaJednotnych } from '../../../src/js/vypisy/vystup-import.js';
import { souhrnDac8 } from '../../../src/nastroje/dac8-zrcadlo/dac8.js';
import KURZY_DATA from '../../../src/js/vypisy/kurzy-data.js';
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
const ANO = { poplatekVCastce: 'ano' };
const prodano = (p) => p.v.ocenene.filter((t) => t.typ === 'prodej').map((t) => t.hodnotaKc);

/* ---------- R-97: prázdná částka se dopočítá z ceny, poplatek v ní není ---------- */

const PRAZDNA = radky('Date,Type,Asset,Amount,Price,Currency,Total,Fee,Fee currency', '2026-01-13,Buy,BTC,1,50000,CZK,50100,100,CZK', '2026-03-16,Sell,BTC,1,99500,CZK,,40,EUR');

test('R-97: k částce dopočítané z ceny se poplatek v jiné měně nepřičte, daň je 0 Kč', () => {
  const p = pruvodce(PRAZDNA, ANO, KRYPTO);
  assert.deepEqual([p.chyby, prodano(p), p.dan], ['', [99500], 0]);
  // nákup se z vyplněné částky dál očistí: 50 100 − 100
  assert.equal(p.v.ocenene[0].hodnotaKc, 50000);
});

test('R-97: s vyplněnou částkou se na stejném řádku poplatek oddělí', () => {
  const p = pruvodce(PRAZDNA.replace('CZK,,40', 'CZK,98522.6,40'), ANO, KRYPTO);
  // 98 522,60 + 40 × 24,435 = 99 500
  assert.deepEqual([p.chyby, prodano(p), p.dan], ['', [99500], 0]);
});

/* ---------- R-98: poplatek jen v jiné měně, než je částka ---------- */

const JEN_EUR = radky('Date,Type,Asset,Amount,Total,Currency,Fee,Fee currency', '2026-01-13,Buy,BTC,1,50000,CZK,,', '2026-03-16,Sell,BTC,1,99500,CZK,40,EUR');

test('R-98: na poplatek jen v jiné měně se průvodce zeptá a podle odpovědi vyjde 7 425 Kč, nebo 0 Kč', () => {
  const bez = pruvodce(JEN_EUR, {}, KRYPTO);
  assert.equal(bez.chyby, 'Vyber, jestli je poplatek už započítaný ve sloupci „Total“.');
  const text = holy(bez.html);
  assert.match(text, /řádek 3 \(prodej\): částka 99 500 CZK, poplatek 40 EUR\. Když je 99 500 CZK to, co zbylo po stržení poplatku, zvol Ano\. Když ho strhli až z téhle částky nebo z jiného účtu, zvol Ne\./);
  assert.match(text, /Když zvolíš Ano, poplatek v EUR od částky oddělíme kurzem ČNB\./);
  const ano = pruvodce(JEN_EUR, ANO, KRYPTO);
  // 99 500 + 40 × 24,435 = 100 477,40 > 100 000; (100 477,40 − 50 000 − 977,40) × 15 % = 7 425
  assert.deepEqual([ano.chyby, prodano(ano), ano.dan], ['', [100477.4], 7425]);
  const ne = pruvodce(JEN_EUR, { poplatekVCastce: 'ne' }, KRYPTO);
  assert.deepEqual([ne.chyby, prodano(ne), ne.dan], ['', [99500], 0]);
  // stejná částka i v DAC8 zrcadle
  const uhrn = (p) => JSON.stringify(souhrnDac8(p.v.ocenene, 2026, {}));
  assert.match(uhrn(ano), /100477\.4/);
  assert.match(uhrn(ne), /99500/);
});

test('R-98: příklad u nákupu mluví o zaplacené částce a poplatek ve stejné měně má jako příklad přednost', () => {
  const nakup = pruvodce(radky('Date,Type,Asset,Amount,Total,Currency,Fee,Fee currency', '2026-01-13,Buy,BTC,1,50000,CZK,40,EUR'), {}, KRYPTO);
  assert.match(holy(nakup.html), /řádek 2 \(nákup\): částka 50 000 CZK, poplatek 40 EUR\. Když je poplatek součástí těch 50 000 CZK, zvol Ano\. Když jsi ho zaplatil\(a\) k nim navíc, zvol Ne\./);
  const { m, tabulka } = pruvodce(PRAZDNA.replace('CZK,,40', 'CZK,98523,40'), {}, KRYPTO);
  const o = otazkaNaPoplatek(tabulka, m);
  assert.deepEqual([o.radek, o.poplatek, o.menaPoplatku, o.jineMeny], [2, 100, undefined, { vCastce: ['EUR'], zvlast: [] }]);
});

test('R-98: částka v pencích a poplatek v librách: průvodce se zeptá a poplatek se oddělí', () => {
  const t = radky('Date,Type,Symbol,Quantity,Price,Total,Currency,Fee,Fee currency', '2025-01-13,Buy,VOD,10000,70,700500,GBX,5,GBP', '2026-03-16,Sell,VOD,10000,300,2999500,GBX,5,GBP');
  const bez = pruvodce(t);
  assert.match(bez.chyby, /už započítaný ve sloupci „Total“/);
  assert.match(holy(bez.html), /částka 2 999 500 GBX, poplatek 5 GBP/);
  const p = pruvodce(t, ANO);
  // 7 005 − 5 = 7 000 a 29 995 + 5 = 30 000 liber
  assert.deepEqual([p.chyby, p.vysledek.transakce.map((x) => x.protihodnota)], ['', [7000, 30000]]);
  // (30 000 × 28,28 − 7 000 × 29,982 − 5 × 29,982 − 5 × 28,28) × 15 % = 95 735,20
  assert.equal(p.dan, 95735);
});

test('R-98: poplatek v minci a naše šablona otázku dál nevyvolají', () => {
  assert.equal(pruvodce(JEN_EUR.replace('40,EUR', '0.01,BNB'), {}, KRYPTO).chyby, '');
  const sablona = radky('datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;poplatek;mena_poplatku;platforma', '2026-01-13;nakup;krypto;BTC;1;50000;CZK;;;X', '2026-03-16;prodej;krypto;BTC;1;99500;CZK;40;EUR;X');
  const v = nactiSoubor({ nazev: 'x.csv', text: sablona });
  assert.deepEqual(v.transakce.map((t) => [t.protihodnota, t.poplatekVCastce]), [[50000, undefined], [99500, undefined]]);
});

/* ---------- R-100: poplatek z částky nejde oddělit bez kurzu ---------- */

test('R-100: když chybí kurz poplatku započítaného v částce, obchod čeká na doplnění a stránka řekne proč', () => {
  const p = pruvodce(JEN_EUR.replaceAll('EUR', 'HKD'), ANO, KRYPTO);
  assert.deepEqual([p.chyby, p.v.problemy.chybiKurz.map((t) => [t.typ, t.menaBezKurzu])], ['', [['prodej', 'HKD']]]);
  assert.match(holy(kontrolaHtml(p.v, p.stav, { vypisy: VYPISY, zdanimTo: '/' })), /Chybí kurz: pro měnu HKD a tento den kurz nemáme/);
  // zaplacený zvlášť: hodnota obchodu je známá
  assert.deepEqual(prodano(pruvodce(JEN_EUR.replaceAll('EUR', 'HKD'), { poplatekVCastce: 'ne' }, KRYPTO)), [99500]);
});

/* ---------- Jednotný kurz, který není z pokynu ---------- */

test('dopočtený jednotný kurz: věta vyjmenuje jen roky a měny z dat, které nejsou z pokynu finanční správy', () => {
  const dane = { kurzy: { jednotny: { 2025: { USD: 21.84 }, 2026: null }, jednotnyVypocet: { desetinnaMista: 2 } } };
  const k = pripravKurzy({ ...KURZY_DATA, do: '2026-12-31' }, dane, VYPISY);
  const t = (datum, mena, dalsi = {}) => ({ datum, mena, ...dalsi });
  const roky = dopocteneJednotne([t('2026-03-16', 'USD'), t('2025-01-13', 'USD'), t('2024-05-02', 'CZK', { poplatek: 1, menaPoplatku: 'EUR' }), t('2026-05-02', 'CZK'), t('2027-01-05', 'USD')], k);
  // průměr kurzů ČNB z posledních dnů měsíců: USD 2026 = 21,3344, EUR 2024 = 25,16
  assert.deepEqual(roky, [{ rok: 2024, meny: [{ mena: 'EUR', jednotek: 1, kurz: 25.16 }] }, { rok: 2026, meny: [{ mena: 'USD', jednotek: 1, kurz: 21.33 }] }]);
  assert.match(poznamkaJednotnych(roky), /pro roky 2024 \(1 EUR = 25,16 Kč\) a 2026 \(1 USD = 21,33 Kč\) jsme dopočítali podle zákona .* Úřední kurz z pokynu finanční správy tu nemáme/);
  assert.match(poznamkaJednotnych(roky.slice(1)), /pro rok 2026 \(1 USD = 21,33 Kč\) jsme/);
  assert.equal(poznamkaJednotnych(dopocteneJednotne([t('2025-01-13', 'USD'), t('2026-01-13', 'CZK')], k)), '');
});
