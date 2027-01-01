// Nálezy kola 11 (docs/revize/02-revize.md): R-105 zaokrouhlení jednotného kurzu jenu a forintu, R-106 kurzy ČNB pro stablecoiny
// oceněné 1 : 1, R-107 doplnění obchodu s poplatkem bez kurzu, R-108 nákup s poplatkem bez kurzu.
// Data jsou vymyšlená, částky spočítané ručně. Kurz ČNB 16. 3. 2026: USD 21,284, EUR 24,435. Pro HKD a SGD web kurz nemá.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, pripravMapovani } from '../../../src/js/vypisy/formaty.js';
import { vychoziStav, spocitej, pripravKurzy, ciziMeny, paritaStablecoinu, dopocteneJednotne } from '../../../src/js/vypisy/jadro.js';
import { ocenTransakce } from '../../../src/js/vypisy/oceneni.js';
import { vytvorKurzy, tabulkaJednotnych, jednotnyZeVzorce } from '../../../src/js/vypisy/kurzy.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { kontrolaHtml, poznamkaJednotnych } from '../../../src/js/vypisy/vystup-import.js';
import { souhrnDac8 } from '../../../src/nastroje/dac8-zrcadlo/dac8.js';
import KURZY_DATA from '../../../src/js/vypisy/kurzy-data.js';
import { DANE, VYPISY, kurzy, potvrdOtazkuVzdy } from './pomocnik.mjs';

const radky = (...r) => `${r.join('\n')}\n`;
const holy = (html) => html.replace(/<[^>]+>/g, ' ').replace(/[\s\u00a0]+/g, ' ').replace(/ ([,.:)])/g, '$1');
const SABLONA = 'datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;platforma';
const OBECNY = 'Date,Type,Asset,Amount,Total,Currency,Fee,Fee currency';

/** Spočítá soubor. mapovani = odpověď na otázku, jestli je poplatek v částce; rucne = { typ obchodu: doplněná hodnota }. */
function spocti(text, { nastaveni = {}, poplatek = null, rucne = {} } = {}) {
  let volby;
  if (poplatek) {
    const { tabulka, navrh: m } = pripravMapovani(text);
    m.pevne.druh = 'kryptoaktivum';
    m.poplatekVCastce = poplatek;
    potvrdOtazkuVzdy(m, tabulka);
    volby = { mapovani: m };
  }
  const vysledek = nactiSoubor({ nazev: 'x.csv', text }, volby);
  assert.equal(vysledek.stav, 'hotovo');
  const stav = vychoziStav();
  Object.assign(stav.nastaveni, nastaveni);
  stav.soubory.push({ nazev: 'x.csv', vysledek });
  for (const [typ, kc] of Object.entries(rucne)) stav.rucniOceneni[vysledek.transakce.find((t) => t.typ === typ).id] = kc;
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  const rok = vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt });
  return { v, stav, dan: Math.round(rok.vysledek.orientacniDan), neurcita: rok.neuplne.danNeurcena, html: holy(kontrolaHtml(v, stav, { vypisy: VYPISY, zdanimTo: '/' })) };
}

/* ---------- R-105: jen a forint se uvádějí za 100 jednotek ---------- */

test('R-105: dopočtený jednotný kurz jenu a forintu je zaokrouhlený za 100 jednotek, ostatní měny za jednu', () => {
  const { kurzy: tab } = tabulkaJednotnych({ ...KURZY_DATA, do: '2026-12-31' }, {});
  // pokyn GFŘ-D-66 za rok 2024: 100 JPY = 15,35, 100 HUF = 6,34, ostatní měny za jednu jednotku
  assert.deepEqual(tab[2024], { USD: 23.28, EUR: 25.16, GBP: 29.78, CHF: 26.4, PLN: 5.85, CAD: 16.96, AUD: 15.31, JPY: 0.1535, SEK: 2.2, NOK: 2.16, DKK: 3.37, HUF: 0.0634 });
  assert.deepEqual([tab[2025].JPY, tab[2025].HUF], [0.1459, 0.0622]);
  // u žádné měny a roku zaokrouhlení nezmění hodnotu obchodu o víc než čtvrt procenta (u forintu to bývalo až 6,5 %)
  const denni = vytvorKurzy(KURZY_DATA);
  for (const [rok, meny] of Object.entries(tab)) for (const [mena, kurz] of Object.entries(meny)) {
    const presne = jednotnyZeVzorce(denni, mena, Number(rok));
    assert.ok(Math.abs(kurz - presne) / presne < 0.0025, `${mena} ${rok}: ${kurz} místo ${presne}`);
  }
});

test('R-105: daň z akcií v jenech a forintech jednotným kurzem', () => {
  const jednotny = { nastaveni: { zpusobKurzu: 'jednotny' } };
  const jeny = radky(SABLONA, '2025-03-03;nakup;cenny papir;SONY;1000;3000000;JPY;IBKR', '2026-03-16;prodej;cenny papir;SONY;1000;4000000;JPY;IBKR');
  // (4 000 000 × 0,1344 − 3 000 000 × 0,1459) × 15 % = (537 600 − 437 700) × 15 %
  assert.equal(spocti(jeny, jednotny).dan, 14985);
  const forinty = radky(SABLONA, '2025-03-03;nakup;cenny papir;OTP;100;2000000;HUF;X', '2026-03-16;prodej;cenny papir;OTP;100;2500000;HUF;X');
  // (2 500 000 × 0,0662 − 2 000 000 × 0,0622) × 15 % = (165 500 − 124 400) × 15 %
  assert.equal(spocti(forinty, jednotny).dan, 6165);
});

test('R-105: věta o dopočteném kurzu uvádí jen a forint za 100 jednotek', () => {
  const k = pripravKurzy({ ...KURZY_DATA, do: '2026-12-31' }, { kurzy: { jednotny: {} } }, VYPISY);
  const t = (mena) => ({ datum: '2026-03-16', typ: 'prodej', mena });
  assert.match(poznamkaJednotnych(dopocteneJednotne([t('JPY'), t('HUF'), t('USD')], k)), /pro rok 2026 \(100 HUF = 6,62 Kč, 100 JPY = 13,44 Kč, 1 USD = 21,33 Kč\) jsme dopočítali/);
});

/* ---------- R-106: stablecoin oceněný 1 : 1 potřebuje kurz své měny ---------- */

const USDC = radky(SABLONA, '2025-01-13;nakup;krypto;BTC;1;500000;CZK;X', '2026-03-16;smena;krypto;BTC;1;99000;USDC;X');

test('R-106: u výpisu jen v korunách a stablecoinech se po zapnutí ocenění 1 : 1 pozná, že je potřeba kurz dolaru', () => {
  const bez = spocti(USDC);
  assert.deepEqual([[...bez.v.ciziMeny], bez.v.problemy.lzeStablecoinem], [[], 1]);
  const s = spocti(USDC, { nastaveni: { stablecoinyParita: true } });
  assert.deepEqual([...s.v.ciziMeny], ['USD']);
  // (99 000 × 21,284 − 500 000) × 15 % = 241 067,40
  assert.equal(s.dan, 241067);
  // opačný směr (stablecoin odevzdaný), poplatek ve stablecoinu, a co kurz nepotřebuje: převod a nákup stablecoinu za koruny
  const meny = (...t) => [...ciziMeny(t, paritaStablecoinu({ stablecoinyParita: true }, VYPISY))];
  assert.deepEqual(meny({ typ: 'smena', aktivum: 'USDT', mena: 'BTC' }), ['USD']);
  assert.deepEqual(meny({ typ: 'nakup', aktivum: 'BTC', mena: 'CZK', poplatek: 1, menaPoplatku: 'USDT' }), ['USD']);
  assert.deepEqual(meny({ typ: 'nakup', aktivum: 'USDT', mena: 'CZK' }, { typ: 'vyber', aktivum: 'USDT', mena: null }, { typ: 'smena', aktivum: 'BTC', mena: 'ETH' }), []);
  assert.deepEqual(paritaStablecoinu({ stablecoinyParita: false }, VYPISY), {});
});

test('R-106, R-109: věta o dopočteném kurzu zmíní i dolar, kterým se oceňují stablecoiny', () => {
  const k = pripravKurzy({ ...KURZY_DATA, do: '2026-12-31' }, { kurzy: { jednotny: {} } }, VYPISY);
  const t = [{ datum: '2026-03-16', typ: 'smena', aktivum: 'BTC', mena: 'USDC' }];
  assert.deepEqual(dopocteneJednotne(t, k, paritaStablecoinu({ stablecoinyParita: true }, VYPISY)), [{ rok: 2026, meny: [{ mena: 'USD', jednotek: 1, kurz: 21.33 }] }]);
  assert.deepEqual(dopocteneJednotne(t, k), []);
});

/* ---------- R-107: prodej s poplatkem, na jehož měnu není kurz ---------- */

const PRODEJ_HKD = radky(OBECNY, '2026-01-13,Buy,BTC,1,50000,CZK,,', '2026-03-16,Sell,BTC,1,99600,CZK,300,HKD');

test('R-107: u prodeje stránka řekne, že se doplňuje částka před poplatkem, a rozdíl bere jako poplatek', () => {
  const bez = spocti(PRODEJ_HKD, { poplatek: 'ano' });
  assert.match(bez.html, /Chybí kurz: pro měnu HKD a tento den kurz nemáme\. Z částky ve výpisu už je odečtený poplatek 300 HKD\. Doplň částku před odečtením, tedy víc než 99 600 Kč\. Rozdíl započítáme jako poplatek do výdajů\./);
  assert.doesNotMatch(bez.html, /ve výpisu není|výpis neříká, jakou/);
  // 300 HKD je asi 800 Kč: příjem 100 400 Kč je nad limitem, zisk 100 400 − 800 − 50 000 = 49 600 Kč
  const s = spocti(PRODEJ_HKD, { poplatek: 'ano', rucne: { prodej: 100400 } });
  const prodej = s.v.ocenene[1];
  assert.deepEqual([prodej.hodnotaKc, prodej.poplatekKc, prodej.bezOceneni, prodej.doplnenoMalo, s.dan], [100400, 800, null, false, 7440]);
  assert.match(s.html, /Doplň částku před odečtením, tedy víc než 99 600 Kč/, 'návod zůstane i u doplněné hodnoty');
  // zrcadlo sčítá stejnou částku v původní měně i v korunách
  const bunka = souhrnDac8(s.v.ocenene).roky.find((r) => r.rok === 2026).platformy[0].aktiva[0].prodejFiat;
  assert.deepEqual([bunka.meny.CZK, bunka.hodnotaKc], [100400, 100400]);
});

test('R-107: opsaná částka po poplatku se nevezme, obchod dál čeká a stránka řekne proč', () => {
  const s = spocti(PRODEJ_HKD, { poplatek: 'ano', rucne: { prodej: 99600 } });
  const prodej = s.v.ocenene[1];
  assert.deepEqual([prodej.hodnotaKc, prodej.bezOceneni, prodej.doplnenoMalo, s.neurcita], [null, 'chybi-kurz', true, true]);
  assert.match(s.html, /Doplněná částka je moc nízká, obchod zatím nepočítáme\./);
  // napsaná hodnota v poli zůstane, aby bylo vidět, co opravit
  assert.match(kontrolaHtml(s.v, s.stav, { vypisy: VYPISY, zdanimTo: '/' }), /data-oceneni="[^"]+" value="99 600"/);
});

test('R-107: dva poplatky v částce, kurz chybí jen u jednoho: známý se odečte a na druhý zbude rozdíl', () => {
  const t = { id: 'a', typ: 'prodej', druh: 'kryptoaktivum', datum: '2026-03-16', cas: '2026-03-16T00:00:00', aktivum: 'BTC', mnozstvi: 1, protihodnota: 99600, mena: 'CZK', poplatek: 10, menaPoplatku: 'USD', dalsiPoplatky: [{ poplatek: 300, menaPoplatku: 'HKD' }], poplatekVCastce: true };
  const kulate = (x) => [x.hodnotaKc, x.poplatekKc, x.dalsiPoplatky[0].poplatekKc, x.doplnitNad].map((n) => (n == null ? n : Math.round(n * 100) / 100));
  // 10 USD = 212,84 Kč; 99 600 + 212,84 + 800 = 100 612,84
  assert.deepEqual(kulate(ocenTransakce([t], { kurzy, rucniOceneni: { a: 100612.84 } })[0]), [100612.84, 212.84, 800, 99812.84]);
  assert.deepEqual(kulate(ocenTransakce([t], { kurzy })[0]), [null, 212.84, null, 99812.84]);
});

test('R-107: když chybí i kurz částky, doplňuje se u prodeje před poplatkem a u nákupu i s ním', () => {
  const text = radky(OBECNY, '2026-01-13,Buy,BTC,1,18000,HKD,40,EUR', '2026-03-16,Sell,BTC,1,45000,HKD,40,EUR');
  const bez = spocti(text, { poplatek: 'ano' });
  assert.match(bez.html, /V částce z výpisu už je poplatek 40 EUR\. Doplň celou částku v korunách i s ním\./);
  assert.match(bez.html, /Z částky ve výpisu už je odečtený poplatek 40 EUR\. Doplň částku v korunách před odečtením\./);
  assert.doesNotMatch(bez.html, /do výdajů nezapočítáme/);
  // nákup 50 000 Kč celkem i s poplatkem; prodej 120 000 Kč před poplatkem 40 × 24,435 = 977,40 Kč
  const s = spocti(text, { poplatek: 'ano', rucne: { nakup: 50000, prodej: 120000 } });
  assert.equal(Math.round(s.v.loty[0].cenaKc * 100) / 100, 50000);
  // v polích zůstane to, co uživatel napsal, ne částka po oddělení poplatku
  const pole = [...kontrolaHtml(s.v, s.stav, { vypisy: VYPISY, zdanimTo: '/' }).matchAll(/data-oceneni="[^"]+" value="([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(pole, ['50 000', '120 000']);
  assert.equal(s.dan, Math.round((120000 - 977.4 - 50000) * 0.15));
  assert.match(spocti(text.replaceAll('EUR', 'SGD'), { poplatek: 'ano' }).html, /před odečtením\. Poplatek bez kurzu do výdajů nezapočítáme\./);
});

/* ---------- R-108: nákup s poplatkem, na jehož měnu není kurz ---------- */

test('R-108: u nákupu je celá zaplacená částka nákupní cena, i když kurz poplatku chybí', () => {
  const s = spocti(radky(OBECNY, '2026-01-13,Buy,BTC,1,50000,CZK,300,HKD', '2026-03-16,Sell,BTC,1,150000,CZK,,'), { poplatek: 'ano' });
  // (150 000 − 50 000) × 15 %
  assert.deepEqual([s.v.loty[0].cenaKc, s.dan, s.neurcita, s.v.problemy.chybiKurz.length], [50000, 15000, false, 0]);
  // dva poplatky: známý se oddělí a v lotu zase přičte, cena zůstane stejná
  const t = { id: 'a', typ: 'nakup', druh: 'kryptoaktivum', datum: '2026-03-16', cas: '2026-03-16T00:00:00', aktivum: 'BTC', mnozstvi: 1, protihodnota: 50000, mena: 'CZK', poplatek: 300, menaPoplatku: 'HKD', dalsiPoplatky: [{ poplatek: 10, menaPoplatku: 'USD' }], poplatekVCastce: true };
  const [o] = ocenTransakce([t], { kurzy });
  assert.deepEqual([Math.round(o.hodnotaKc * 100) / 100, o.bezOceneni], [49787.16, null]);
});

test('R-108: u prodeje kusů z nákupu bez kurzu stránka netvrdí, že přišly jako odměna nebo směnou', () => {
  const s = spocti(radky(SABLONA, '2026-01-13;nakup;krypto;BTC;1;18000;HKD;X', '2026-03-16;prodej;krypto;BTC;1;150000;CZK;X'));
  assert.match(s.html, /přišly jako odměna, nebo neznáme hodnotu nákupu či směny, kterou přišly\. .* Chybějící hodnotu doplň výš v části „Chybí ocenění“\./);
});
