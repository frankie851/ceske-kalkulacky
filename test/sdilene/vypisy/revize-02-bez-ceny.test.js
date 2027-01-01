// Pojistka k nálezu R-52 (její doporučení „pro jistotu“) a k nálezu R-59 z kontroly oprav R-52 a R-53
// (docs/revize/02-revize.md): když v souboru není cena za kus, podle které by šla měna částky ověřit, průvodce
// se zeptá. Data jsou vymyšlená, očekávané daně spočítané ručně.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, pripravMapovani, chybyMapovani, otazkaNaMenu, zmenSloupec } from '../../../src/js/vypisy/formaty.js';
import { vychoziStav, spocitej } from '../../../src/js/vypisy/jadro.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { mapovaniHtml } from '../../../src/js/vypisy/vystup-import.js';
import { DANE, VYPISY, kurzy, potvrdOtazkuVzdy } from './pomocnik.mjs';

const radkySouboru = (...r) => `${r.join('\n')}\n`;
const holy = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

/** Průvodce: návrh s druhem pro celý soubor a úpravou, co brání načtení, a výsledek. */
function pruvodce(text, uprav = () => {}, druh = 'cenny-papir') {
  const { tabulka, navrh: m, uvod } = pripravMapovani(text);
  if (!m.sloupce.druh) m.pevne.druh = druh;
  uprav(m, tabulka);
  potvrdOtazkuVzdy(m, tabulka); // obecné potvrzení u cizí měny, viz pomocnik.mjs
  const vysledek = nactiSoubor({ nazev: 'x.csv', text }, { mapovani: m });
  const stav = vychoziStav();
  stav.soubory.push({ nazev: 'x.csv', vysledek });
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  return {
    m, tabulka, v, vysledek, chyby: chybyMapovani(m, tabulka).join(' '), otazka: otazkaNaMenu(tabulka, m),
    html: holy(mapovaniHtml({ nazev: 'x.csv', tabulka, navrh: m, uvod }, 0)),
    dan: Math.round(vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }).vysledek.orientacniDan),
  };
}
/** Odpověď „Ano, je“ na otázku na měnu. */
const anoJe = (m, t) => { m.menaPotvrzena = otazkaNaMenu(t, m).klic; };
/** Rada z otázky: u měny „V souboru není“ a pod tím koruny. */
const vKorunach = (m, t) => { zmenSloupec(t, m, 'mena', ''); m.pevne.mena = 'CZK'; };

// Cena je v dolarech, částka v korunách z účtu. Správně: (50 000 − 10 000) + (70 000 − 48 000) = 62 000 Kč zisku,
// příjmy 120 000 Kč jsou nad limitem 100 000 Kč, daň 62 000 × 15 % = 9 300 Kč. S částkou čtenou jako dolary 50 863 Kč.
const sCenou = (nazev) => radkySouboru(`Date,Type,Symbol,Quantity,${nazev},Currency,Total`,
  '2025-01-05,Buy,CEZ,10,1000,CZK,10000', '2025-01-10,Buy,AAPL,10,200,USD,48000', '2026-03-05,Sell,CEZ,10,5000,CZK,50000', '2026-06-10,Sell,AAPL,10,300,USD,70000');
const BEZ_CENY = radkySouboru('Date,Type,Symbol,Quantity,Currency,Total',
  '2025-01-05,Buy,CEZ,10,CZK,10000', '2025-01-10,Buy,AAPL,10,USD,48000', '2026-03-05,Sell,CEZ,10,CZK,50000', '2026-06-10,Sell,AAPL,10,USD,70000');

test('R-52: víc měn a žádná cena za kus: ověřit to nejde, průvodce se zeptá', () => {
  const p = pruvodce(BEZ_CENY);
  assert.deepEqual(p.otazka.bezCeny, { sloupec: 'Currency', meny: ['CZK', 'USD'] });
  assert.match(p.chyby, /Ve sloupci „Currency“ je víc měn \(CZK, USD\) a v souboru není cena za kus/);
  assert.match(p.html, /Je částka ve sloupci „Total“ opravdu v měnách CZK a USD\?/);
  assert.match(p.html, /V souboru jsme nenašli cenu za kus.*částku celkem v měně účtu.*vyber u pole Měna protihodnoty „V souboru není“ a pod tím tu měnu/);
  // obě odpovědi tlačítko odemknou a každá dá jiný výsledek: s korunami 9 300 Kč, s „Ano, je“ jako dolary
  const ano = pruvodce(BEZ_CENY, anoJe);
  assert.deepEqual([ano.chyby, ano.dan], ['', 50863]);
  const koruny = pruvodce(BEZ_CENY, vKorunach);
  assert.deepEqual([koruny.chyby, koruny.dan], ['', 9300]);
});

test('R-59: cena s názvem, který nástroj nebere („Price excl. fees“, „Hodnota za kus“), už neprojde bez otázky (vstup W)', () => {
  for (const nazev of ['Price excl. fees', 'Price (excl. fee)', 'Cena bez poplatku', 'Hodnota za kus', 'Value per share', 'Unit value', 'Share value', 'Jednotková hodnota',
    'Hodnota podílu', 'Amount per share', 'Price at time of trade', 'Close price', 'Market price', 'Limit price', 'Price in currency', 'Price (local currency)', 'Cena (měna)', 'Trade value per unit']) {
    const p = pruvodce(sCenou(nazev));
    assert.notEqual(p.chyby, '', nazev);
    const poRade = pruvodce(sCenou(nazev), vKorunach);
    assert.deepEqual([poRade.chyby, poRade.dan], ['', 9300], nazev);
  }
});

test('R-59: krypto se dvěma měnami a cenou „Cena bez poplatku“ (vstup K)', () => {
  // Částka je v korunách. Správně (170 100 − 150 600 + 25 000 − 20 000) × 15 % = 3 675 Kč.
  const K = radkySouboru('Datum,Typ,Kryptoměna,Množství,Cena bez poplatku,Měna,Celkem', '2025-01-06,Nákup,ETH,2,3000,EUR,150600', '2025-01-07,Nákup,ADA,1000,20,CZK,20000',
    '2025-01-08,Nákup,SOL,10,4000,CZK,40000', '2026-03-02,Prodej,ETH,2,3500,EUR,170100', '2026-03-03,Prodej,ADA,1000,25,CZK,25000');
  assert.match(pruvodce(K, () => {}, 'kryptoaktivum').chyby, /Ve sloupci „Měna“ je víc měn \(EUR, CZK\) a v souboru není cena za kus/);
  const koruny = pruvodce(K, vKorunach, 'kryptoaktivum');
  assert.deepEqual([koruny.chyby, koruny.dan], ['', 3675]);
});

test('R-52: jediná cizí měna bez ceny za kus: u cenných papírů se průvodce zeptá, u krypta ne', () => {
  // účet v korunách, akcie v dolarech, žádná cena: částka 48 000 může být v dolarech i v korunách
  const text = radkySouboru('Date,Type,Symbol,Quantity,Currency,Total', '2025-01-10,Buy,AAPL,10,USD,48000', '2026-06-10,Sell,AAPL,10,USD,70000');
  const p = pruvodce(text);
  assert.match(p.chyby, /Ve sloupci „Currency“ je měna USD a v souboru není cena za kus/);
  assert.match(p.html, /Je částka ve sloupci „Total“ opravdu v měně USD\?/);
  // v korunách: příjem 70 000 Kč je pod limitem 100 000 Kč, daň 0 Kč
  const koruny = pruvodce(text, vKorunach);
  assert.deepEqual([koruny.chyby, koruny.dan], ['', 0]);
  assert.equal(pruvodce(text.replace(/AAPL/g, 'BTC'), () => {}, 'kryptoaktivum').chyby, '');
});

test('otázka bez ceny nepadne tam, kde není co ověřovat nebo kde to ověřit jde', () => {
  // jen koruny
  assert.equal(pruvodce(BEZ_CENY.replace(/USD/g, 'CZK')).otazka, null);
  // měna podle názvu patří přímo k částce
  assert.equal(pruvodce(BEZ_CENY.replace('Currency', 'Total Currency')).otazka, null);
  // dividenda v jiné měně není obchod
  assert.equal(pruvodce(radkySouboru('Date,Type,Symbol,Quantity,Currency,Total', '2025-01-05,Buy,CEZ,10,CZK,10000', '2026-03-05,Sell,CEZ,10,CZK,50000', '2025-05-01,Dividend,AAPL,10,USD,60')).otazka, null);
  // směna krypta za krypto: ve sloupci s měnou není běžná měna
  assert.equal(pruvodce(radkySouboru('Date,Type,Symbol,Quantity,Currency,Total', '2025-01-05,Buy,ETH,10,BTC,0.5', '2025-02-05,Buy,ETH,10,USDT,30000'), () => {}, 'kryptoaktivum').otazka, null);
  // cena za kus je přiřazená a částka v měně ceny vychází
  assert.equal(pruvodce(sCenou('Price').replace(',48000', ',2000').replace(',70000', ',3000')).otazka, null);
  // cena jen ke kontrole („Kurs“) ověří obě měny
  assert.equal(pruvodce(sCenou('Kurs').replace(',48000', ',2000').replace(',70000', ',3000')).otazka, null);
  // jedna měna pro celý soubor je výslovná volba uživatele
  assert.equal(pruvodce(BEZ_CENY, vKorunach).otazka, null);
  // vzorová šablona: sloupec „mena“ je měna částky z definice, načte se rovnou
  const sablona = 'datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;poplatek;mena_poplatku;hodnota;mena_hodnoty;platforma;poznamka\n'
    + '2025-02-01;nakup;cp;AAPL;1;100;USD;;;;;A;\n2025-02-01;nakup;cp;CEZ;1;1000;CZK;;;;;A;\n';
  const v = nactiSoubor({ nazev: 's.csv', text: sablona });
  assert.deepEqual([v.stav, v.transakce.map((t) => t.mena)], ['hotovo', ['USD', 'CZK']]);
});

test('odpověď na otázku s příkladem neplatí pro otázku bez ceny a naopak', () => {
  const sPrikladem = pruvodce(sCenou('Price')).otazka;
  const bezCeny = pruvodce(BEZ_CENY).otazka;
  assert.equal(sPrikladem.bezCeny, undefined);
  assert.notEqual(sPrikladem.klic, bezCeny.klic);
});

test('náhodné soubory bez použitelné ceny za kus: když průvodce nezamkne, je každá částka ve správné měně', () => {
  // Vlastní generátor s pevným začátkem, aby test dával pokaždé stejné soubory.
  let stav = 20261231;
  const nahoda = () => { stav = (stav * 1664525 + 1013904223) % 4294967296; return stav / 4294967296; };
  const z = (pole) => pole[Math.floor(nahoda() * pole.length)];
  const KURZ = { CZK: 1, USD: 22, EUR: 25 };
  const pocty = { souboru: 0, zamceno: 0, odemceno: 0 };
  for (let k = 0; k < 1200; k++) {
    // částka v měně ceny (poplatek nebo zaokrouhlení do 2 %), celá v korunách z účtu, nebo napůl
    const scenar = z(['cena', 'cena', 'koruny', 'napul']);
    // bez sloupce s cenou, nebo s cenou pod názvem, který nástroj nebere
    const nazevCeny = z(['', '', 'Hodnota za kus', 'Price excl. fees']);
    const meny = z([['CZK'], ['USD'], ['CZK', 'USD'], ['CZK', 'USD', 'EUR'], ['USD', 'EUR'], ['CZK', 'CZK', 'CZK', 'USD']]);
    const pocet = 2 + Math.floor(nahoda() * 9);
    const radky = []; const pravda = [];
    for (let i = 0; i < pocet; i++) {
      const mena = z(meny);
      const kusu = z([1, 2, 5, 10, 25, 100, 0.5]);
      const cena = Math.round((5 + nahoda() * 900) * 100) / 100;
      const vKorunachZUctu = scenar === 'koruny' || (scenar === 'napul' && nahoda() < 0.5);
      const odchylka = scenar === 'cena' ? 1 + (nahoda() - 0.5) * 0.04 : 1;
      const castka = Math.round(kusu * cena * odchylka * (vKorunachZUctu ? KURZ[mena] : 1) * 100) / 100;
      radky.push(`2025-0${1 + (i % 9)}-1${i % 9},${z(['Buy', 'Sell'])},A${i},${kusu},${nazevCeny ? `${cena},` : ''}${mena},${castka}`);
      pravda.push({ castka, mena: vKorunachZUctu ? 'CZK' : mena });
    }
    const text = `Date,Type,Symbol,Quantity,${nazevCeny ? `${nazevCeny},` : ''}Currency,Total\n${radky.join('\n')}\n`;
    const { tabulka, navrh: m } = pripravMapovani(text);
    m.pevne.druh = 'cenny-papir';
    pocty.souboru++;
    if (chybyMapovani(m, tabulka).length) { pocty.zamceno++; continue; }
    pocty.odemceno++;
    const v = nactiSoubor({ nazev: 'x.csv', text }, { mapovani: m });
    assert.equal(v.transakce.length + v.nerozpoznane.length, pocet, text);
    for (const t of v.transakce) {
      const p = pravda[t.radky[0] - 2];
      assert.ok(Math.abs(t.protihodnota - p.castka) < 0.005 && t.mena === p.mena, `bez otázky špatná měna na řádku ${t.radky[0]}:\n${text}`);
    }
  }
  // test musí zkoušet obě větve: soubory jen v korunách se neptají, ostatní ano
  assert.ok(pocty.zamceno > 600 && pocty.odemceno > 100, JSON.stringify(pocty));
});
