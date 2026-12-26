// Nálezy z druhého kola revize kroku 02 (docs/revize/02-revize.md, R-25 až R-29). Každý test nese ID nálezu
// a používá vstup z revize (F až I), na kterém nástroj počítal špatně. Data jsou vymyšlená.
// Nálezy opravily souběžně dvě session. Tohle jsou testy té druhé, další jsou v revize-02.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, chybyMapovani, poznamkyMapovani, pripravMapovani, rozporSmeru, otazkaNaPoplatek } from '../../../src/js/vypisy/formaty.js';
import { prectiMenu } from '../../../src/js/vypisy/transakce.js';
import { vychoziStav, spocitej } from '../../../src/js/vypisy/jadro.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { mapovaniHtml } from '../../../src/js/vypisy/vystup-import.js';
import { souhrnDac8 } from '../../../src/nastroje/dac8-zrcadlo/dac8.js';
import { H, DANE, VYPISY, kurzy } from './pomocnik.mjs';

/** Načte jeden soubor (s potvrzeným mapováním, když je) a spočítá rok 2026. */
function spocti(text, mapovani) {
  const s = vychoziStav();
  const vysledek = nactiSoubor({ nazev: 'vypis.csv', text }, { mapovani });
  s.soubory.push({ nazev: 'vypis.csv', vysledek });
  const v = spocitej(s, { kurzy, vypisy: VYPISY });
  return { vysledek, v, r: vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }) };
}
/** Návrh mapování s úpravami, jak by je udělal uživatel v průvodci. */
function navrh(text, upravy = {}) {
  const p = pripravMapovani(text);
  const { sloupce, pevne, typy, ...ostatni } = upravy;
  Object.assign(p.navrh.sloupce, sloupce);
  Object.assign(p.navrh.pevne, pevne);
  if (typy) p.navrh.typy = typy;
  Object.assign(p.navrh, ostatni);
  return p;
}

/* ---------- R-25: směr obchodu v jiném sloupci ---------- */

// Vstup F: sloupec „Type“ má druh pokynu (MARKET), nákup od prodeje odlišuje sloupec „Side“.
// Nákup 1 BTC za 1 000 000 Kč (1. 2. 2025), prodej za 2 000 000 Kč (1. 2. 2026): držba rok, příjem nad limitem,
// zisk 2 000 000 − 1 000 000 = 1 000 000 Kč, daň 15 % = 150 000 Kč.
const F = `Date,Pair,Asset,Type,Side,Quantity,Total,Currency,Status
2025-02-01 10:00:00,BTC/CZK,BTC,MARKET,BUY,1,1000000,CZK,FILLED
2026-02-01 10:00:00,BTC/CZK,BTC,MARKET,SELL,1,2000000,CZK,FILLED
`;

test('R-25: průvodce navrhne jako typ sloupec „Side“, protože jeho hodnotám rozumí, a daň vyjde 150 000 Kč', () => {
  const p = navrh(F, { pevne: { druh: 'kryptoaktivum' } });
  assert.equal(p.navrh.sloupce.typ, 'Side');
  assert.deepEqual(p.navrh.typy, { BUY: 'nakup', SELL: 'prodej' });
  assert.deepEqual(chybyMapovani(p.navrh, p.tabulka), []);
  const { v, r } = spocti(F, p.navrh);
  assert.deepEqual(v.transakce.map((t) => [t.typ, t.mnozstvi, t.protihodnota]), [['nakup', 1, 1000000], ['prodej', 1, 2000000]]);
  assert.equal(r.vysledek.zdanitelnyRozdil, 1000000);
  assert.equal(r.vysledek.orientacniDan, 150000);
});

test('R-25: když člověk přesto vybere „Type“ a MARKET označí za nákup, průvodce ho nepustí a řekne proč', () => {
  const p = navrh(F, { sloupce: { typ: 'Type' }, typy: { MARKET: 'nakup' }, pevne: { druh: 'kryptoaktivum' } });
  assert.deepEqual(rozporSmeru(p.tabulka, p.navrh), { sloupec: 'Side', pocet: 1 });
  const chyby = chybyMapovani(p.navrh, p.tabulka).join(' ');
  assert.match(chyby, /Ve sloupci „Side“ je u 1 řádku jiný směr obchodu \(nákup, nebo prodej\) než podle sloupce „Type“/);
  assert.match(chyby, /vyber ho nahoře jako Typ transakce/);
  assert.match(mapovaniHtml({ nazev: 'f.csv', ...p }, 0), /data-akce="pouzit-mapovani" data-i="0" disabled/);
  // Pojistka i mimo průvodce: prodej se nenačte jako nákup, skončí mezi nerozpoznanými s vysvětlením.
  const { vysledek, v } = spocti(F, p.navrh);
  assert.deepEqual(v.transakce.map((t) => t.typ), ['nakup']);
  assert.deepEqual(vysledek.nerozpoznane.map((x) => x.radek), [3]);
  assert.match(vysledek.nerozpoznane[0].duvod, /Podle sloupce „Type“ je to nákup, podle sloupce „Side“ prodej/);
});

test('R-25: sloupec se směrem, který se zvoleným typem souhlasí, ničemu nevadí', () => {
  const text = 'Date,Asset,Type,Side,Quantity,Total,Currency\n2025-02-01,BTC,Buy,BUY,1,1000000,CZK\n2026-02-01,BTC,Sell,SELL,1,2000000,CZK\n';
  const p = navrh(text, { pevne: { druh: 'kryptoaktivum' } });
  assert.equal(rozporSmeru(p.tabulka, p.navrh), null);
  assert.deepEqual(chybyMapovani(p.navrh, p.tabulka), []);
  assert.equal(spocti(text, p.navrh).r.vysledek.orientacniDan, 150000);
});

/* ---------- R-26: výpis bez sloupce s typem ---------- */

// Vstup G: nákup a prodej se liší jen znaménkem u počtu kusů. Některé sloupce s měnou nemají název.
// Nákup 10 ks 15. 1. 2025 za 25 000 Kč + poplatek 50 Kč, prodej 10 ks 10. 6. 2026 za 150 000 Kč, poplatek 50 Kč.
// Cenné papíry, držba pod 3 roky, příjem 150 000 Kč nad limitem: zisk 150 000 − 50 − 25 050 = 124 900 Kč,
// daň 15 % = 18 735 Kč.
const G = `Datum,Čas,Produkt,ISIN,Reference,Venue,Počet,Cena,,Hodnota v domácí měně,,Hodnota,,Směnný kurz,Transakční a/nebo poplatky třetích stran,,Celkem,,ID objednávky
15-01-2025,10:30,VANGUARD FTSE ALL-WORLD UCITS ETF,IE00BK5BQT80,XET,XETA,10,100.00,EUR,-25000.00,CZK,-1000.00,EUR,25.0,-50.00,CZK,-25050.00,CZK,abc
10-06-2026,15:45,VANGUARD FTSE ALL-WORLD UCITS ETF,IE00BK5BQT80,XET,XETA,-10,600.00,EUR,150000.00,CZK,6000.00,EUR,25.0,-50.00,CZK,149950.00,CZK,def
`;
const G_SLOUPCE = { protihodnota: 'Hodnota v domácí měně', cenaZaKus: null, hodnota: null, poplatek: 'Transakční a/nebo poplatky třetích stran' };

test('R-26: bez sloupce typu průvodce nabídne „plus je nákup, minus prodej“ a výpis jde načíst', () => {
  const p = navrh(G, { sloupce: G_SLOUPCE, pevne: { druh: 'cenny-papir', mena: 'CZK' }, poplatekVCastce: 'ne' });
  assert.equal(p.navrh.sloupce.typ, null);
  // Volba se nepředvybírá: sloupec s typem se může jen jmenovat nezvykle. Průvodce poradí, člověk zvolí.
  assert.equal(p.navrh.typZeZnamenka, null);
  assert.match(chybyMapovani(p.navrh, p.tabulka).join(' '), /Když ve výpisu není, zvol tam, že se nákup a prodej pozná podle znaménka/);
  p.navrh.typZeZnamenka = 'mnozstvi';
  assert.deepEqual(chybyMapovani(p.navrh, p.tabulka), []);
  const html = mapovaniHtml({ nazev: 'g.csv', ...p }, 0);
  assert.match(html, /<option value=" znamenko-mnozstvi" selected>Není, podle znaménka množství<\/option>/);
  const { v, r } = spocti(G, p.navrh);
  assert.deepEqual(v.transakce.map((t) => [t.datum, t.typ, t.druh, t.mnozstvi, t.protihodnota, t.poplatek]),
    [['2025-01-15', 'nakup', 'cenny-papir', 10, 25000, 50], ['2026-06-10', 'prodej', 'cenny-papir', 10, 150000, 50]]);
  assert.equal(r.vysledek.zdanitelnyRozdil, 124900);
  assert.equal(r.vysledek.orientacniDan, 18735);
});

test('R-26: řádek s nulovým množstvím se při čtení podle znaménka nepočítá a je vidět', () => {
  const nula = `${G}11-06-2026,15:45,VANGUARD,IE00BK5BQT80,XET,XETA,0,600.00,EUR,0.00,CZK,0.00,EUR,25.0,0.00,CZK,0.00,CZK,ghi\n`;
  const q = navrh(nula, { sloupce: G_SLOUPCE, pevne: { druh: 'cenny-papir', mena: 'CZK' }, poplatekVCastce: 'ne', typZeZnamenka: 'mnozstvi' });
  const { vysledek } = spocti(nula, q.navrh);
  assert.equal(vysledek.transakce.length, 2);
  assert.match(vysledek.nerozpoznane[0].duvod, /pozná podle znaménka, ale tady číslo chybí nebo je nulové/);
});

test('R-26: když jsou všechna množství kladná, průvodce chce potvrdit, že jsou v souboru jen nákupy', () => {
  const text = 'Datum,Produkt,Počet,Celkem\n15-01-2025,VWCE,10,25000\n15-02-2025,VWCE,5,13000\n';
  const p = navrh(text, { typZeZnamenka: 'mnozstvi', sloupce: { aktivum: 'Produkt' }, pevne: { druh: 'cenny-papir', mena: 'CZK' } });
  assert.match(chybyMapovani(p.navrh, p.tabulka).join(' '), /není žádné minus, takže by v souboru byly jen nákupy a žádný prodej/);
  assert.match(mapovaniHtml({ nazev: 'g.csv', ...p }, 0), /Jsou v souboru opravdu jen nákupy\?/);
  p.navrh.typPotvrzen = 'Počet';
  assert.deepEqual(chybyMapovani(p.navrh, p.tabulka), []);
  assert.deepEqual(spocti(text, p.navrh).v.transakce.map((t) => t.typ), ['nakup', 'nakup']);
});

/* ---------- R-27: poplatek započítaný v částce ---------- */

// Vstup H: prodej 1 ETH za 100 400 Kč, poplatek 500 Kč, ve sloupci „Celkem“ je už 99 900 Kč. Nákup za 50 000 Kč.
// Správně: hrubý příjem 100 400 Kč je nad limitem 100 000 Kč, zisk 100 400 − 500 − 50 000 = 49 900 Kč,
// daň 15 % = 7 485 Kč. Kdyby se 99 900 Kč vzalo jako příjem, vešel by se do limitu a daň by byla 0 Kč.
const HH = `Datum;Typ;Aktivum;Mnozstvi;Celkem;Mena;Poplatek
2025-01-10;BUY;ETH;1;50000;CZK;0
2026-03-10;SELL;ETH;1;99900;CZK;500
`;

test('R-27: průvodce se zeptá, jestli je poplatek v částce už započítaný, a bez odpovědi nepustí dál', () => {
  const p = navrh(HH, { pevne: { druh: 'kryptoaktivum' } });
  assert.ok(otazkaNaPoplatek(p.tabulka, p.navrh));
  assert.match(chybyMapovani(p.navrh, p.tabulka).join(' '), /jestli je poplatek už započítaný ve sloupci „Celkem“/);
  assert.match(mapovaniHtml({ nazev: 'h.csv', ...p }, 0), /data-map-volba="poplatekVCastce"/);
});

test('R-27: odpověď „ano, částka je po poplatku“ vrátí příjem na 100 400 Kč a daň vyjde 7 485 Kč', () => {
  const p = navrh(HH, { pevne: { druh: 'kryptoaktivum' }, poplatekVCastce: 'ano' });
  assert.deepEqual(chybyMapovani(p.navrh, p.tabulka), []);
  const { v, r } = spocti(HH, p.navrh);
  assert.equal(v.transakce[1].protihodnota, 100400);
  assert.equal(r.vysledek.uhrny.kryptoaktivum.uhrnProTest, 100400);
  assert.equal(r.vysledek.zdanitelnyRozdil, 49900);
  assert.equal(r.vysledek.orientacniDan, 7485);
});

test('R-27: odpověď „ne, částka je před poplatkem“ nechá 99 900 Kč, to se do limitu vejde', () => {
  const p = navrh(HH, { pevne: { druh: 'kryptoaktivum' }, poplatekVCastce: 'ne' });
  const { v, r } = spocti(HH, p.navrh);
  assert.equal(v.transakce[1].protihodnota, 99900);
  assert.equal(r.vysledek.orientacniDan, 0);
});

test('R-27: u nákupu se částka po poplatku o poplatek sníží, aby se do ceny nepočítal dvakrát', () => {
  // Nákup: zaplaceno celkem 50 300 Kč, z toho poplatek 300 Kč → cena 50 000 + poplatek 300 = 50 300 Kč.
  // Prodej: přišlo 199 000 Kč po poplatku 1 000 Kč → hrubý příjem 200 000 Kč. Zisk 200 000 − 1 000 − 50 300 = 148 700 Kč.
  const text = 'Datum;Typ;Aktivum;Mnozstvi;Celkem;Mena;Poplatek\n2025-01-10;BUY;ETH;1;50300;CZK;300\n2026-03-10;SELL;ETH;1;199000;CZK;1000\n';
  const p = navrh(text, { pevne: { druh: 'kryptoaktivum' }, poplatekVCastce: 'ano' });
  const { v, r } = spocti(text, p.navrh);
  assert.deepEqual(v.transakce.map((t) => t.protihodnota), [50000, 200000]);
  assert.equal(r.vysledek.zdanitelnyRozdil, 148700);
});

test('R-27: bez poplatků ve výpisu a ve vzorové šabloně se průvodce neptá', () => {
  const bez = navrh(HH.replace('99900;CZK;500', '99900;CZK;0'), { pevne: { druh: 'kryptoaktivum' } });
  assert.equal(otazkaNaPoplatek(bez.tabulka, bez.navrh), null);
  // Šablona bez sloupce s druhem jde do průvodce, ale protihodnota je v ní podle návodu před poplatkem.
  const sablona = nactiSoubor({ nazev: 's.csv', text: 'datum;typ;aktivum;mnozstvi;protihodnota;mena;poplatek\n2026-03-10;prodej;ETH;1;99900;CZK;500\n' });
  assert.equal(sablona.stav, 'mapovani');
  assert.equal(otazkaNaPoplatek(sablona.tabulka, sablona.navrh), null);
});

/* ---------- R-28: burzovní produkt na krypto je cenný papír ---------- */

// Vstup I: produkt „Crypto ETP“ prodaný za 90 000 Kč a ETH prodané za 80 000 Kč. Každý druh má vlastní limit
// 100 000 Kč, oba se do něj vejdou → daň 0 Kč. (Dřív se sečetly na 170 000 Kč a vyšla daň 7 500 Kč.)
const I = `${H}
2025-01-01;nakup;Crypto ETP;BTCE;10;70000;CZK;;;;;XTB;
2026-02-01;prodej;Crypto ETP;BTCE;10;90000;CZK;;;;;XTB;
2025-01-01;nakup;krypto;ETH;1;50000;CZK;;;;;A;
2026-02-01;prodej;krypto;ETH;1;80000;CZK;;;;;A;
`;

test('R-28: „Crypto ETP“ je cenný papír s vlastním limitem a do DAC8 zrcadla nepatří', () => {
  const { v, r } = spocti(I);
  assert.deepEqual([...new Set(v.transakce.map((t) => `${t.aktivum} ${t.druh}`))].sort(), ['BTCE cenny-papir', 'ETH kryptoaktivum']);
  assert.equal(r.vysledek.uhrny['cenny-papir'].uhrnProTest, 90000);
  assert.equal(r.vysledek.uhrny.kryptoaktivum.uhrnProTest, 80000);
  assert.equal(r.vysledek.orientacniDan, 0);
  const s = souhrnDac8(v.transakce, { rok: 2026 });
  assert.doesNotMatch(JSON.stringify(s), /BTCE/);
});

test('R-28: ETN je také cenný papír; „ETC“ a deriváty se neodhadují a zůstávají mezi nerozpoznanými', () => {
  const radek = (druh) => nactiSoubor({ nazev: 'd.csv', text: `${H}\n2025-01-01;nakup;${druh};XYZ;1;1000;CZK;;;;;B;\n` });
  for (const druh of ['Bitcoin ETN', 'ETP', 'Exchange Traded Product']) assert.equal(radek(druh).transakce[0]?.druh, 'cenny-papir', druh);
  for (const druh of ['krypto', 'Cryptocurrency', 'token']) assert.equal(radek(druh).transakce[0]?.druh, 'kryptoaktivum', druh);
  // „Crypto ETC“ se dřív vzalo jako krypto. ETC je buď burzovní produkt, nebo Ethereum Classic: řádek se ukáže s vysvětlením.
  for (const druh of ['Crypto ETC', 'ETC', 'Crypto CFD']) {
    const v = radek(druh);
    assert.equal(v.transakce.length, 0, druh);
    assert.match(v.nerozpoznane[0].duvod, /Neznámý druh/, druh);
  }
});

/* ---------- R-29: měna pro celý soubor napsaná slovem ---------- */

test('R-29: „korun“ a „euro“ jsou CZK a EUR; nesmysl průvodce odmítne, krypto jako měnu ohlásí', () => {
  assert.deepEqual(['korun', 'Kč', 'czk', 'euro', 'EUR', '$'].map(prectiMenu), ['CZK', 'CZK', 'CZK', 'EUR', 'EUR', 'USD']);
  assert.equal(prectiMenu('koruny slovenské'), null);
  assert.equal(prectiMenu('usdt'), 'USDT');
  const text = 'Datum;Typ;Aktivum;Mnozstvi;Celkem\n2025-01-10;BUY;ETH;1;50000\n';
  // „korun“: dřív z toho byla „směna 50 000 KORUN za 1 ETH“ bez ocenění, teď nákup za 50 000 Kč
  const korun = navrh(text, { pevne: { druh: 'kryptoaktivum', mena: 'korun' } });
  assert.deepEqual(chybyMapovani(korun.navrh, korun.tabulka), []);
  assert.deepEqual(poznamkyMapovani(korun.navrh), []);
  const t = spocti(text, korun.navrh).v.transakce[0];
  assert.deepEqual([t.typ, t.protihodnota, t.mena], ['nakup', 50000, 'CZK']);
  const nesmysl = navrh(text, { pevne: { druh: 'kryptoaktivum', mena: 'koruny slovenské' } });
  assert.match(chybyMapovani(nesmysl.navrh, nesmysl.tabulka).join(' '), /Měnu „koruny slovenské“ neznáme\. Vyber ji ze seznamu/);
  const krypto = navrh(text, { pevne: { druh: 'kryptoaktivum', mena: 'usdt' } });
  assert.match(poznamkyMapovani(krypto.navrh).join(' '), /„USDT“ bereme jako kryptoaktivum, ne jako běžnou měnu/);
});
