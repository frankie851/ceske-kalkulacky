// Pravidlo „otázka vždy“ (rozhodnutí majitele z 31. 12. 2026, docs/revize/02-revize.md): když se měna částky bere ze
// sloupce, jehož název neříká, že k částce patří, a u obchodů je cizí měna, průvodce chce potvrzení pokaždé. Tady se
// na rozdíl od ostatních testů nic nepotvrzuje pomocníkem. Data jsou vymyšlená, částky spočítané ručně.
// Kurzy ČNB: USD 6. 1. 2025 = 24,137 a 2. 3. 2026 = 20,737.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, pripravMapovani, chybyMapovani, otazkaNaMenu, potvrzeniMeny, otazkaNaMenuCastky, zmenSloupec } from '../../../src/js/vypisy/formaty.js';
import { vychoziStav, spocitej } from '../../../src/js/vypisy/jadro.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { mapovaniHtml } from '../../../src/js/vypisy/vystup-import.js';
import { H, DANE, VYPISY, kurzy } from './pomocnik.mjs';

const CP = 'cenny-papir';
const KRYPTO = 'kryptoaktivum';
const radkySouboru = (...r) => `${r.join('\n')}\n`;
const holy = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

/** Průvodce bez jakéhokoli automatického potvrzení: jen druh a úprava. */
function pruvodce(text, druh, uprav = () => {}) {
  const { tabulka, navrh: m, uvod } = pripravMapovani(text);
  if (!m.sloupce.druh) m.pevne.druh = druh;
  uprav(m, tabulka);
  const stav = vychoziStav();
  stav.soubory.push({ nazev: 'x.csv', vysledek: nactiSoubor({ nazev: 'x.csv', text }, { mapovani: m }) });
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  return {
    m, tabulka, v, chyby: chybyMapovani(m, tabulka).join(' '), podlozena: otazkaNaMenu(tabulka, m), vzdy: potvrzeniMeny(tabulka, m),
    html: holy(mapovaniHtml({ nazev: 'x.csv', tabulka, navrh: m, uvod }, 0)),
    dan: Math.round(vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }).vysledek.orientacniDan),
  };
}
const anoJe = (m, t) => { m.menaPotvrzena = otazkaNaMenuCastky(t, m).klic; };
const jednaMena = (kod) => (m, t) => { zmenSloupec(t, m, 'mena', ''); m.pevne.mena = kod; };
const POTVRD = /Potvrď u pole Měna protihodnoty, že je částka ve sloupci „[^“]+“ opravdu v měně /;

/* ---------- Kde dřív vyšla špatná daň bez otázky ---------- */

// Krypto s jedinou cizí měnou a bez ceny za kus; částky jsou ve skutečnosti v korunách z účtu.
const KRYPTO_EUR = radkySouboru('Datum,Typ,Aktivum,Množství,Celkem,Měna', '2025-01-10,Nákup,ETH,2,150600,EUR', '2026-03-10,Prodej,ETH,2,170100,EUR');

test('otázka vždy: krypto s jedinou cizí měnou a bez ceny za kus už bez potvrzení neprojde', () => {
  const p = pruvodce(KRYPTO_EUR, KRYPTO);
  assert.equal(p.podlozena, null, 'čísla v souboru nic neříkají, ptá se až obecné pravidlo');
  assert.match(p.chyby, POTVRD);
  assert.match(p.chyby, /v měně EUR\. U výpisu s cizí měnou se ptáme vždy\./);
  assert.match(p.html, /Je částka ve sloupci „Celkem“ opravdu v měně EUR\?/);
  assert.match(p.html, /Na řádku 2 je částka 150 600 a sloupec „Měna“ u něj říká EUR\./);
  assert.match(p.html, /Když to sedí, vyber „Ano, je“\..*vyber u pole Měna protihodnoty „V souboru není“ a pod tím tu měnu/);
  // částky v korunách: (170 100 − 150 600) × 15 % = 2 925 Kč (s eury by vyšlo přes 50 000 Kč)
  const czk = pruvodce(KRYPTO_EUR, KRYPTO, jednaMena('CZK'));
  assert.deepEqual([czk.chyby, czk.dan], ['', 2925]);
});

test('otázka vždy: cena pod názvem, který se jako cena nebere, na výsledku nic nemění', () => {
  for (const nazev of ['Cena bez poplatku', 'Price excl. fees', 'Market price', 'Hodnota za kus', 'Value per share', 'Fill', 'Quote']) {
    const text = radkySouboru(`Datum,Typ,Aktivum,Množství,${nazev},Celkem,Měna`, '2025-01-10,Nákup,ETH,2,3000,150600,EUR', '2026-03-10,Prodej,ETH,2,3400,170100,EUR');
    assert.notEqual(pruvodce(text, KRYPTO).chyby, '', nazev);
    const czk = pruvodce(text, KRYPTO, jednaMena('CZK'));
    assert.deepEqual([czk.chyby, czk.dan], ['', 2925], nazev);
  }
});

/* ---------- Ptá se i tam, kde čísla sedí ---------- */

const V_DOLARECH = radkySouboru('Date,Type,Symbol,Quantity,Price,Currency,Total', '2025-01-06,Buy,MSFT,100,200,USD,20000', '2026-03-02,Sell,MSFT,100,250,USD,25000');

test('otázka vždy: i když množství × cena vychází, průvodce chce potvrzení a ukáže, že to vychází', () => {
  const p = pruvodce(V_DOLARECH, CP);
  assert.equal(p.podlozena, null);
  assert.match(p.chyby, POTVRD);
  assert.match(p.html, /Na řádku 2 je 100 × 200 = 20 000 a částka je 20 000, takže je nejspíš ve stejné měně jako cena za kus\./);
  // (25 000 × 20,737 − 20 000 × 24,137) × 15 % = 5 353 Kč
  const ano = pruvodce(V_DOLARECH, CP, anoJe);
  assert.deepEqual([ano.chyby, ano.dan], ['', 5353]);
});

test('otázka vždy: potvrzení platí jen pro sloupec, u kterého vzniklo, a nenahrazuje otázku podloženou čísly', () => {
  const dva = radkySouboru('Date,Type,Symbol,Quantity,Price,Currency,Total,Měna účtu', '2025-01-06,Buy,MSFT,100,200,USD,20000,EUR', '2026-03-02,Sell,MSFT,100,250,USD,25000,EUR');
  const p = pruvodce(dva, CP, (m, t) => { zmenSloupec(t, m, 'mena', 'Currency'); anoJe(m, t); zmenSloupec(t, m, 'mena', 'Měna účtu'); });
  assert.notEqual(p.chyby, '');
  // částka v korunách u dolarového obchodu: otázka s čísly ze souboru zůstává, i kdyby někdo potvrdil tu obecnou
  const smisene = radkySouboru('Date,Type,Symbol,Quantity,Price,Currency,Total', '2025-01-05,Buy,CEZ,10,1000,CZK,10000', '2025-01-10,Buy,AAPL,10,200,USD,48000');
  const s = pruvodce(smisene, CP, (m) => { m.menaPotvrzena = 'Total|Currency||vzdy'; });
  assert.match(s.chyby, /nevychází jako množství × cena/);
});

test('otázka vždy: sloupec říká koruny, ale jiný sloupec s měnou má u obchodu cizí měnu', () => {
  const text = radkySouboru('Date,Type,Symbol,Quantity,Total,Měna účtu,Currency', '2025-01-06,Buy,MSFT,100,20000,CZK,USD', '2026-03-02,Sell,MSFT,100,25000,CZK,USD');
  const p = pruvodce(text, CP, (m, t) => zmenSloupec(t, m, 'mena', 'Měna účtu'));
  assert.match(p.chyby, /opravdu v měně CZK/);
  assert.match(p.html, /Na stejném řádku je i USD \(sloupec „Currency“\)/);
});

test('otázka vždy: když soubor nemá částku celkem, ptá se na měnu ceny', () => {
  const p = pruvodce(radkySouboru('Date,Type,Symbol,Quantity,Price,Currency', '2025-01-06,Buy,MSFT,100,200,USD', '2026-03-02,Sell,MSFT,100,250,USD'), CP);
  assert.match(p.chyby, /že je cena ve sloupci „Price“ opravdu v měně USD/);
  assert.match(p.html, /Je cena ve sloupci „Price“ opravdu v měně USD\?/);
  assert.deepEqual(pruvodce(radkySouboru('Date,Type,Symbol,Quantity,Price,Currency', '2025-01-06,Buy,MSFT,100,200,USD', '2026-03-02,Sell,MSFT,100,250,USD'), CP, anoJe).dan, 5353);
});

/* ---------- Kde se neptá ---------- */

test('otázka vždy: neptá se u korun, u sloupce pojmenovaného podle částky, u jedné měny pro celý soubor a u směny krypta za krypto', () => {
  const bez = (text, druh, uprav) => { const p = pruvodce(text, druh, uprav); assert.deepEqual([p.vzdy, p.chyby], [null, ''], text); };
  bez(V_DOLARECH.replace(/USD/g, 'CZK'), CP);
  bez(V_DOLARECH.replace('Currency,Total', 'Total Currency,Total'), CP);
  bez(V_DOLARECH.replace('Price,Currency,Total', 'Price,Měna částky,Total').replace('Symbol', 'Ticker'), CP);
  bez(V_DOLARECH, CP, jednaMena('USD'));
  bez(radkySouboru('Date,Type,Asset,Quantity,Total,Currency', '2025-01-06,Buy,ETH,10,0.5,BTC', '2026-03-02,Sell,ETH,10,0.6,BTC'), KRYPTO);
  // dividenda v dolarech vedle korunových obchodů: částka dividendy se k dani z prodeje nepoužije
  bez(radkySouboru('Date,Type,Symbol,Quantity,Total,Currency', '2025-01-06,Buy,CEZ,10,10000,CZK', '2025-06-06,Dividend,MSFT,1,12,USD', '2026-03-02,Sell,CEZ,10,50000,CZK'), CP);
});

test('otázka vždy: vzorová šablona s dolary se načte rovnou, její sloupec „mena“ je měna částky z definice', () => {
  const v = nactiSoubor({ nazev: 's.csv', text: radkySouboru(H, '2025-01-06;nakup;cenny papir;MSFT;100;20000;USD;;;;;A;', '2026-03-02;prodej;cenny papir;MSFT;100;25000;USD;;;;;A;') });
  assert.deepEqual([v.stav, v.transakce.length, v.transakce[0].mena], ['hotovo', 2, 'USD']);
});

/* ---------- Náhodné soubory ---------- */

test('otázka vždy: 2 000 náhodných souborů: s cizí měnou v obecném sloupci nikdy bez potvrzení, bez ní nikdy kvůli pravidlu', () => {
  let stav = 20261231;
  const nahoda = () => { stav = (stav * 1664525 + 1013904223) % 4294967296; return stav / 4294967296; };
  const z = (pole) => pole[Math.floor(nahoda() * pole.length)];
  const pocty = { sCizi: 0, bezCizi: 0, podleCastky: 0 };
  for (let k = 0; k < 2000; k++) {
    const nazevMeny = z(['Currency', 'Měna', 'Ccy', 'Price currency', 'Total currency', 'Měna celkem']);
    const nazevCeny = z(['', 'Price', 'Cena', 'Market price', 'Kurs', 'Fill']);
    const druh = z([CP, KRYPTO]);
    const meny = z([['CZK'], ['USD'], ['EUR'], ['CZK', 'USD'], ['CZK', 'EUR', 'GBP'], ['CHF']]);
    const vKorunach = nahoda() < 0.5; // částka v korunách z účtu, nebo v měně ceny
    const radky = [];
    for (let i = 0, n = 2 + Math.floor(nahoda() * 6); i < n; i++) {
      const mena = meny[i] ?? z(meny);
      const kusu = z([1, 2, 5, 10, 0.5]);
      const cena = Math.round((5 + nahoda() * 900) * 100) / 100;
      const castka = Math.round(kusu * cena * (vKorunach && mena !== 'CZK' ? 20 + nahoda() * 10 : 1) * 100) / 100;
      radky.push([`2025-0${1 + (i % 9)}-1${i % 9}`, z(['Buy', 'Sell']), `A${i}`, kusu, ...(nazevCeny ? [cena] : []), castka, mena].join(','));
    }
    const text = `${['Date', 'Type', 'Symbol', 'Quantity', ...(nazevCeny ? [nazevCeny] : []), 'Total', nazevMeny].join(',')}\n${radky.join('\n')}\n`;
    const p = pruvodce(text, druh);
    const cizi = meny.some((m) => m !== 'CZK');
    const podleCastky = /total|celkem/i.test(nazevMeny);
    if (podleCastky) { pocty.podleCastky++; assert.equal(p.vzdy, null, text); continue; }
    if (cizi) { pocty.sCizi++; assert.notEqual(p.chyby, '', `cizí měna bez potvrzení:\n${text}`); } else { pocty.bezCizi++; assert.equal(p.vzdy, null, text); }
  }
  assert.ok(pocty.sCizi > 500 && pocty.bezCizi > 100 && pocty.podleCastky > 300, JSON.stringify(pocty));
});
