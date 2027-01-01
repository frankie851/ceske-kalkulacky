// Nálezy R-60 až R-63 z nezávislé kontroly oprav R-52 a R-53 (docs/revize/02-revize.md). Data jsou vymyšlená, částky
// spočítané ručně. Kurzy ČNB použité ve výpočtech: USD 6. 1. 2025 = 24,137 a 2. 3. 2026 = 20,737; GBP 31. 1. 2025
// (platí pro sobotu 1. 2.) = 30,095 a 10. 6. 2026 = 28,059.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, pripravMapovani, chybyMapovani, poznamkyMapovani, otazkaNaMenu, zmenSloupec } from '../../../src/js/vypisy/formaty.js';
import { vychoziStav, spocitej } from '../../../src/js/vypisy/jadro.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { mapovaniHtml } from '../../../src/js/vypisy/vystup-import.js';
import { DANE, VYPISY, kurzy, potvrdOtazkuVzdy } from './pomocnik.mjs';

const CP = 'cenny-papir';
const KRYPTO = 'kryptoaktivum';
const ZACATEK = 'Date,Type,Symbol,Quantity';
const radkySouboru = (...r) => `${r.join('\n')}\n`;
const holy = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

/** Průvodce: návrh s vybraným druhem a úpravou, texty, které brání načtení, poznámky a výsledek. */
function pruvodce(text, uprav = () => {}, druh = CP) {
  const { tabulka, navrh: m, uvod } = pripravMapovani(text);
  m.pevne.druh = druh;
  uprav(m, tabulka);
  potvrdOtazkuVzdy(m, tabulka); // obecné potvrzení u cizí měny, viz pomocnik.mjs
  const stav = vychoziStav();
  stav.soubory.push({ nazev: 'x.csv', vysledek: nactiSoubor({ nazev: 'x.csv', text }, { mapovani: m }) });
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  return {
    m, tabulka, v, chyby: chybyMapovani(m, tabulka).join(' '), otazka: otazkaNaMenu(tabulka, m),
    poznamky: poznamkyMapovani(m, tabulka).join(' '),
    html: holy(mapovaniHtml({ nazev: 'x.csv', tabulka, navrh: m, uvod }, 0)),
    dan: Math.round(vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }).vysledek.orientacniDan),
  };
}
const vKc = (m, t) => { zmenSloupec(t, m, 'mena', ''); m.pevne.mena = 'CZK'; };
const sloupecMeny = (nazev) => (m, t) => zmenSloupec(t, m, 'mena', nazev);
const ano = (uprav = () => {}) => (m, t) => { uprav(m, t); m.menaPotvrzena = otazkaNaMenu(t, m).klic; };

/* Dva obchody ČEZ v korunách a dva MSFT v dolarech, částka v měně ceny.
   Správně (25 000 × 20,737 − 20 000 × 24,137 + 50 000 − 10 000) × 15 % = 11 353 Kč. */
const sNavic = (nazev, hodnoty) => radkySouboru(`${ZACATEK},Currency,Total,${nazev}`,
  ...['2025-01-05,Buy,CEZ,10,CZK,10000', '2025-01-06,Buy,MSFT,100,USD,20000', '2026-03-02,Sell,CEZ,10,CZK,50000', '2026-03-02,Sell,MSFT,100,USD,25000'].map((r, i) => `${r},${hodnoty[i]}`));
const KURZY_MENY = [1, 24.137, 1, 20.737];
const V_KORUNACH = [1000, 4827.4, 5000, 5184.25];

/* Totéž, ale obchody AAPL mají měnu USD a částku i cenu přepočtenou na koruny.
   Správně (50 000 − 10 000 + 70 000 − 48 000) × 15 % = 9 300 Kč. */
const PREPOCTENE = (nazev, navic = ['', ['', '', '', '']]) => radkySouboru(`${ZACATEK},${nazev},Currency,Total${navic[0]}`,
  ...['2025-01-05,Buy,CEZ,10,1000,CZK,10000', '2025-01-10,Buy,AAPL,10,4800,USD,48000', '2026-03-05,Sell,CEZ,10,5000,CZK,50000', '2026-06-10,Sell,AAPL,10,7000,USD,70000'].map((r, i) => r + navic[1][i]));

/* ---------- R-60: sloupec, který cenou za kus není ---------- */

test('R-60: kurz měny se nebere jako cena za kus, otázka neukazuje nesmyslný součin (vstup R1)', () => {
  // Názvy, které na seznamu výjimek nejsou. Bez ceny za kus se průvodce zeptá, jestli částka patří k měnám ve sloupci.
  for (const nazev of ['Rate', 'Kurz', 'Kurz přepočtu', 'Přepočítací kurz', 'Kurs', 'Kurz USD/CZK', 'USDCZK']) {
    const p = pruvodce(sNavic(nazev, KURZY_MENY), (m, t) => zmenSloupec(t, m, 'cenaZaKus', ''));
    assert.deepEqual([p.otazka.bezCeny?.meny, p.otazka.radek], [['CZK', 'USD'], undefined], nazev);
    assert.doesNotMatch(p.html, /10 × 1 = 10/, nazev);
    const potvrzene = pruvodce(sNavic(nazev, KURZY_MENY), ano((m, t) => zmenSloupec(t, m, 'cenaZaKus', '')));
    assert.deepEqual([potvrzene.chyby, potvrzene.dan], ['', 11353], nazev);
  }
});

test('R-60: cena z jiného dne nebo změna ceny nic nepotvrzuje ani nevyvrací', () => {
  for (const [nazev, hodnoty] of [['Last price', [700, 510, 2100, 90]], ['Price change', [3, -1.2, 12, 0.4]], ['Previous price', [1700, 88, 2900, 610]]]) {
    const p = pruvodce(sNavic(nazev, hodnoty));
    assert.deepEqual([p.otazka.bezCeny?.meny, p.otazka.radek], [['CZK', 'USD'], undefined], nazev);
    // vedle skutečné ceny pod neobvyklým názvem se kvůli takovému sloupci průvodce nezeptá vůbec
    const sCenou = sNavic('Fill price', [1000, 200, 5000, 250]).split('\n').map((r, i) => (r ? `${r},${i ? hodnoty[i - 1] : nazev}` : r)).join('\n');
    assert.deepEqual([pruvodce(sCenou).chyby, pruvodce(sCenou).dan], ['', 11353], nazev);
  }
});

test('R-60: cena přepočtená na koruny a částka v dolarech: bez otázky a bez špatné rady (vstup R4)', () => {
  for (const nazev of ['Price in CZK', 'Cena v Kč', 'Price (CZK)', 'price_czk', 'Cena v korunách']) {
    const p = pruvodce(sNavic(nazev, V_KORUNACH));
    assert.deepEqual([p.chyby, p.dan], ['', 11353], nazev);
    // kdo přesto vybere koruny pro celý soubor, dostane otázku (dřív vyšlo 0 Kč bez upozornění)
    const czk = pruvodce(sNavic(nazev, V_KORUNACH), vKc);
    assert.match(czk.chyby, /na řádcích 3, 5 nevychází jako množství × cena\..*v měně CZK/, nazev);
  }
});

test('R-60: na koruny navádí jen tam, kde se částka liší správným směrem', () => {
  // cena je v korunách, ale název to neříká: částka 20 000 je menší než 100 × 4 827,4, v korunách tedy být nemůže
  const p = pruvodce(sNavic('Price', V_KORUNACH));
  assert.match(p.chyby, /nevychází jako množství × cena\..*v měně USD/);
  assert.doesNotMatch(p.html, /nejspíš CZK/);
  assert.match(p.html, /Když je v jiné měně jen cena za kus a částka je opravdu v měně USD, vyber „Ano, je“/);
  assert.equal(pruvodce(sNavic('Price', V_KORUNACH), ano()).dan, 11353);
});

test('R-60: cena i částka v korunách, ale u obchodu měna USD: průvodce se zeptá (dřív 50 863 Kč bez otázky)', () => {
  for (const nazev of ['Price in CZK', 'Cena v Kč']) {
    const p = pruvodce(PREPOCTENE(nazev));
    assert.match(p.chyby, /vypadá, že není v měně USD/, nazev);
    assert.match(p.html, /Cena je podle názvu sloupce „.*“ v CZK, takže v CZK je nejspíš i částka\. Vyber u pole Měna protihodnoty „V souboru není“ a pod tím CZK/);
    assert.deepEqual([pruvodce(PREPOCTENE(nazev), vKc).chyby, pruvodce(PREPOCTENE(nazev), vKc).dan], ['', 9300], nazev);
  }
  // i když je v souboru vedle ní cena v dolarech: jeden sedící sloupec nestačí
  const obe = PREPOCTENE('Price in CZK', [',Fill price', [',1000', ',200', ',5000', ',300']]);
  assert.notEqual(pruvodce(obe).chyby, '');
  assert.deepEqual([pruvodce(obe, vKc).chyby, pruvodce(obe, vKc).dan], ['', 9300]);
});

test('R-60: nákupní cena u prodejů otázku nevyvolá, násobek odpovídající kurzu ano', () => {
  const s = (prodejMsft) => sNavic('Purchase price', [1000, 200, 1000, 200]).replace('MSFT,100,USD,25000', `MSFT,100,USD,${prodejMsft}`);
  assert.deepEqual([pruvodce(s(25000)).chyby, pruvodce(s(25000)).dan], ['', 11353]);
  assert.match(pruvodce(s(25000)).poznamky, /Na řádku 4 nevychází množství × „Purchase price“/);
  assert.match(pruvodce(s(520000)).chyby, /na řádku 5 nevychází jako množství × cena\..*v měně USD/);
});

/* ---------- R-61: dva sloupce s měnou ---------- */

const VSTUP_P1 = (druhy) => radkySouboru(`${ZACATEK},Price,Currency,Total,${druhy}`,
  '2025-01-05,Buy,CEZ,10,1000,CZK,10000,CZK', '2025-01-06,Buy,MSFT,100,200,USD,20000,CZK', '2026-03-02,Sell,CEZ,10,5000,CZK,50000,CZK', '2026-03-02,Sell,MSFT,100,250,USD,25000,CZK');

test('R-61: u dvou sloupců s měnou průvodce netvrdí, co neví, a neposílá tam a zpět (vstup P1)', () => {
  for (const [vybrany, druhy, mena, jina] of [['Currency', 'Payment currency', 'USD', 'CZK'], ['Payment currency', 'Currency', 'CZK', 'USD']]) {
    const p = pruvodce(VSTUP_P1('Payment currency'), sloupecMeny(vybrany));
    assert.match(p.chyby, new RegExp(`dvě měny \\(${mena} a ${jina}\\)`));
    assert.match(p.html, /Částka je tedy ve stejné měně jako cena za kus/);
    assert.match(p.html, new RegExp(`Když v ${mena}, vyber „Ano, je“\\. Když v ${jina}, vyber u pole Měna protihodnoty sloupec „${druhy}“`));
    assert.doesNotMatch(p.html, /nejspíš není/);
  }
  const p = pruvodce(VSTUP_P1('Payment currency'), ano(sloupecMeny('Currency')));
  assert.deepEqual([p.chyby, p.dan], ['', 11353]);
});

test('R-61: když je druhý sloupec podle názvu měna ceny, není se na co ptát', () => {
  const text = VSTUP_P1('Payment currency').replace(',Currency,', ',Price currency,');
  const p = pruvodce(text, sloupecMeny('Price currency'));
  assert.deepEqual([p.chyby, p.dan], ['', 11353]);
});

test('R-61: měnu vypořádání průvodce nevybírá sám, když se liší od měny obchodu (dřív 0 Kč bez otázky)', () => {
  for (const nazev of ['Settlement currency', 'Měna vypořádání']) {
    const p = pruvodce(VSTUP_P1(nazev));
    assert.equal(p.m.sloupce.mena, null, nazev);
    assert.match(p.chyby, /víc sloupců s měnou/, nazev);
  }
  // „Net currency“ patří podle názvu k jiné částce. Vybere se, ale rozpor s cenou průvodce ukáže.
  assert.match(pruvodce(VSTUP_P1('Net currency')).chyby, /dvě měny \(CZK a USD\)/);
  // částka opravdu v korunách: 48 000 a 70 000 Kč za AAPL, cena v dolarech; po výběru sloupce už nic nepotvrzuje
  const vKorunach = radkySouboru(`${ZACATEK},Price,Currency,Total,Settlement currency`,
    '2025-01-05,Buy,CEZ,10,1000,CZK,10000,CZK', '2025-01-10,Buy,AAPL,10,200,USD,48000,CZK', '2026-03-05,Sell,CEZ,10,5000,CZK,50000,CZK', '2026-06-10,Sell,AAPL,10,300,USD,70000,CZK');
  const p = pruvodce(vKorunach, sloupecMeny('Settlement currency'));
  assert.deepEqual([p.chyby, p.dan], ['', 9300]);
});

test('R-61: po radě „celý soubor v korunách“ se průvodce neptá znovu, ani když je cizích obchodů většina', () => {
  const text = radkySouboru(`${ZACATEK},Price,Currency,Total`,
    '2025-01-05,Buy,CEZ,10,1000,CZK,10000', '2025-01-10,Buy,AAPL,10,200,USD,48000', '2025-01-11,Buy,KO,10,60,USD,14500', '2026-06-10,Sell,AAPL,10,300,USD,70000');
  assert.match(pruvodce(text).chyby, /v měně USD/);
  assert.equal(pruvodce(text, vKc).chyby, '');
});

/* ---------- R-62: pence u ceny, kterou průvodce nepřiřadil ---------- */

// Správně (10 000 × 28,059 − 8 000 × 30,095 + 40 000) × 15 % = 11 975 Kč.
const VSTUP_PC = (nazev, mena = 'GBX') => radkySouboru(`${ZACATEK},${nazev},Currency,Total`,
  '2025-01-05,Buy,CEZ,10,1000,CZK,10000', `2025-02-01,Buy,VOD,10000,80,${mena},8000`, '2026-03-05,Sell,CEZ,10,5000,CZK,50000', `2026-06-10,Sell,VOD,10000,100,${mena},10000`);

test('R-62: částka v librách a cena v pencích se spočítá správně i s neobvyklým názvem ceny (vstup PC)', () => {
  for (const nazev of ['Price (GBX)', 'Price (pence)', 'Avg price', 'Kurs', 'Fill price']) {
    const p = pruvodce(VSTUP_PC(nazev));
    assert.equal(p.m.sloupce.cenaZaKus, null, nazev);
    assert.deepEqual([p.chyby, p.dan], ['', 11975], nazev);
    assert.match(p.poznamky, /částka už je v GBP, tu nedělíme/, nazev);
    // částka opravdu v pencích se stem dělí dál
    const vPencich = pruvodce(VSTUP_PC(nazev).replace(',8000\n', ',800000\n').replace('GBX,10000\n', 'GBX,1000000\n'));
    assert.deepEqual([vPencich.chyby, vPencich.dan], ['', 11975], nazev);
    // stejný výsledek, když uživatel cenu vybere ručně
    assert.equal(pruvodce(VSTUP_PC(nazev), (m, t) => zmenSloupec(t, m, 'cenaZaKus', nazev)).dan, 11975, nazev);
  }
});

test('R-62: měna GBP a cena „Price (GBX)“: částka v librách se nezpochybňuje a chybějící se dopočítá z pencí', () => {
  assert.deepEqual([pruvodce(VSTUP_PC('Price (GBX)', 'GBP')).chyby, pruvodce(VSTUP_PC('Price (GBX)', 'GBP')).dan], ['', 11975]);
  const bezCastky = VSTUP_PC('Price (GBX)', 'GBP').replace('GBP,8000', 'GBP,');
  const p = pruvodce(bezCastky, (m, t) => zmenSloupec(t, m, 'cenaZaKus', 'Price (GBX)'));
  assert.equal(p.v.transakce.find((t) => t.aktivum === 'VOD' && t.typ === 'nakup').protihodnota, 8000);
});

test('R-62: sloupec, který cenou být nemusí, o pencích rozhodne jen při přesné shodě', () => {
  // „Last price“ se k částce blíží jen náhodou: 10 000 × 130 ÷ 100 = 13 000, částka je 8 000
  const p = pruvodce(VSTUP_PC('Last price').replace(',80,GBX', ',130,GBX').replace(',100,GBX', ',55,GBX'));
  assert.notEqual(p.chyby, '');
});

/* ---------- Náhodné soubory se známým výsledkem ---------- */

test('R-60 až R-62: když průvodce nezamkne, je každá částka ve správné měně, nebo na řádek upozorní; správný soubor s cenou kvůli dalšímu sloupci nezamkne', () => {
  // Vlastní generátor s pevným začátkem, aby test dával pokaždé stejné soubory.
  let stav = 60616263;
  const nahoda = () => { stav = (stav * 1664525 + 1013904223) % 4294967296; return stav / 4294967296; };
  const z = (pole) => pole[Math.floor(nahoda() * pole.length)];
  const nahore = (n) => Math.round(n * 100) / 100;
  const KURZ = { CZK: [1, 1], USD: [20.5, 24.5], EUR: [24, 25.5], PLN: [5.6, 6], GBX: [27.5, 30.5] };
  const pocty = { souboru: 0, zamceno: 0, odemceno: 0, upozorneni: 0, spravneSCenou: 0, spravneZamceno: 0 };
  for (let k = 0; k < 1500; k++) {
    const scenar = z(['cena', 'cena', 'koruny', 'napul']); // částka v měně ceny, celá v korunách z účtu, nebo napůl
    const nazevCeny = z(['', 'Price', 'Fill price', 'Avg price', 'Kurs', 'Px', 'Price in CZK', 'Cena v Kč']);
    const navic = z(['', 'FX rate', 'Rate', 'Kurz USD/CZK', 'Last price', 'Open price', 'Price change', 'Price in CZK']);
    const druhaMena = z(['', '', 'Payment currency', 'Settlement currency']);
    const meny = z([['CZK', 'USD'], ['CZK', 'USD', 'EUR'], ['USD'], ['CZK', 'PLN'], ['CZK', 'GBX']]);
    if (navic === nazevCeny || (nazevCeny === 'Cena v Kč' && navic === 'Price in CZK')) continue;
    const pocet = 2 + Math.floor(nahoda() * 8);
    const radky = []; const pravda = [];
    for (let i = 0; i < pocet; i++) {
      const mena = meny[i] ?? z(meny);
      const setin = mena === 'GBX' ? 100 : 1;
      const kurz = Math.round((KURZ[mena][0] + nahoda() * (KURZ[mena][1] - KURZ[mena][0])) * 1000) / 1000;
      const kusu = z([2, 5, 10, 25, 100, 0.5]);
      const cena = nahore((5 + nahoda() * 900) * (setin > 1 ? 3 : 1));
      const vCizi = nahore((kusu * cena) / setin);
      const zUctu = mena !== 'CZK' && (scenar === 'koruny' || (scenar === 'napul' && nahoda() < 0.5));
      const castka = zUctu ? nahore(vCizi * kurz) : vCizi;
      const vKorunach = nahore((cena * kurz) / setin);
      const jine = { 'FX rate': kurz, Rate: kurz, 'Kurz USD/CZK': 22.5, 'Last price': nahore(cena * (0.4 + nahoda() * 2)), 'Open price': nahore(cena * (0.97 + nahoda() * 0.06)), 'Price change': nahore((nahoda() - 0.5) * cena * 0.1), 'Price in CZK': vKorunach };
      const skutecna = zUctu ? 'CZK' : setin > 1 ? 'GBP' : mena;
      radky.push([`2025-0${1 + (i % 9)}-1${i % 9}`, z(['Buy', 'Sell']), `A${i}`, kusu, ...(nazevCeny ? [/CZK|Kč/.test(nazevCeny) ? vKorunach : cena] : []), mena, castka, ...(druhaMena ? [skutecna] : []), ...(navic ? [jine[navic]] : [])].join(','));
      pravda.push({ castka, mena: skutecna });
    }
    const text = `${[ZACATEK, ...(nazevCeny ? [nazevCeny] : []), 'Currency', 'Total', ...(druhaMena ? [druhaMena] : []), ...(navic ? [navic] : [])].join(',')}\n${radky.join('\n')}\n`;
    const { tabulka, navrh: m } = pripravMapovani(text);
    m.pevne.druh = CP;
    potvrdOtazkuVzdy(m, tabulka); // obecné potvrzení u cizí měny; zamčení níž je tedy jen to podložené čísly
    pocty.souboru++;
    const zamceno = chybyMapovani(m, tabulka).length > 0;
    const maCenu = nazevCeny && !druhaMena && scenar === 'cena' && !(meny.includes('PLN') && /CZK|Kč/.test(nazevCeny)) && !(meny.includes('GBX') && /CZK|Kč/.test(nazevCeny + navic));
    if (maCenu) { pocty.spravneSCenou++; if (zamceno) pocty.spravneZamceno++; }
    if (zamceno) { pocty.zamceno++; continue; }
    pocty.odemceno++;
    const v = nactiSoubor({ nazev: 'x.csv', text }, { mapovani: m });
    assert.equal(v.transakce.length + v.nerozpoznane.length, pocet, text);
    for (const t of v.transakce) {
      const p = pravda[t.radky[0] - 2];
      const spravne = Math.abs(t.protihodnota - p.castka) < 0.011 && t.mena === p.mena;
      // jediný nesedící řádek u ceny s neobvyklým názvem načtení nezamkne, průvodce ho ale vypíše číslem
      if (!spravne && new RegExp(`Na řádku ${t.radky[0]} nevychází`).test(poznamkyMapovani(m, tabulka).join(' '))) { pocty.upozorneni++; continue; }
      assert.ok(spravne, `bez otázky špatná měna na řádku ${t.radky[0]}:\n${text}`);
    }
  }
  assert.ok(pocty.zamceno > 300 && pocty.odemceno > 300 && pocty.spravneSCenou > 100, JSON.stringify(pocty));
  assert.ok(pocty.upozorneni < 10, JSON.stringify(pocty));
  assert.equal(pocty.spravneZamceno, 0, JSON.stringify(pocty));
});

test('krypto s jedinou měnou: kurz měny vedle částky otázku nevyvolá, cena, ze které částka nevychází, ano', () => {
  const text = (nazev, a, b) => radkySouboru(`${ZACATEK},Currency,Total,${nazev}`, `2025-01-06,Buy,BTC,0.5,EUR,45000,${a}`, `2026-03-02,Sell,BTC,0.5,EUR,30000,${b}`);
  assert.equal(pruvodce(text('Rate', 25.1, 24.3), undefined, KRYPTO).chyby, '');
  assert.notEqual(pruvodce(text('Last price', 41000, 98000), undefined, KRYPTO).chyby, '');
});
