// Hlídač časového testu: přehled nákupů, časová osa a simulace prodeje (ručně rozepsaná očekávání).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spocitej } from '../../../js/vypisy/jadro.js';
import { prehledLotu, casovaOsa, rocniLimity, simulujProdej, volneKusy } from '../hlidac.js';
import { vysledekHlidace, limityHtml, simulaceHtml, moznostiSimulace } from '../vystup.js';
import { stavZ, kurzy, VYPISY, DANE, bliz, cti } from '../../../../test/sdilene/vypisy/pomocnik.mjs';

const DNES = '2026-12-25';
// Nákup A: 10. 3. 2023, 0,05 BTC za 25 000 Kč (500 000 Kč za kus), osvobozeno od 11. 3. 2026.
// Nákup B: 20. 6. 2024, 0,04 BTC za 60 000 Kč (1 500 000 Kč za kus), osvobozeno od 21. 6. 2027.
const PORTFOLIO = ['2023-03-10;nakup;krypto;BTC;0,05;25000;CZK;;;;;Burza;', '2024-06-20;nakup;krypto;BTC;0,04;60000;CZK;;;;;Burza;'];

function kontext(radky, upravy) {
  const v = spocitej(stavZ(radky, upravy), { kurzy, vypisy: VYPISY });
  return { v, k: { ocenene: v.ocenene, prevody: v.prevody.platne, povahy: {}, metoda: v.nastaveni.metoda, dane: DANE, emt: v.emt } };
}

test('přehled nákupů: datum osvobození je den po třetím výročí a počet dní do něj', () => {
  const { v } = kontext(PORTFOLIO);
  const p = prehledLotu(v.loty, DNES, DANE);
  assert.deepEqual(p.map((l) => [l.datum, l.osvobozenoOd, l.osvobozeno, l.dniDoOsvobozeni]), [
    ['2023-03-10', '2026-03-11', true, 0],
    // od 25. 12. 2026 do 21. 6. 2027: 6 dní prosince + 31 + 28 + 31 + 30 + 31 + 21 = 178 dní
    ['2024-06-20', '2027-06-21', false, 178],
  ]);
  assert.equal(volneKusy(p, 'BTC'), 0.05);
});

test('nákup 29. 2. přestupného roku: lhůta končí 28. 2., osvobozeno od 1. 3.', () => {
  const { v } = kontext(['2024-02-29;nakup;krypto;BTC;0,01;10000;CZK;;;;;Burza;']);
  assert.equal(prehledLotu(v.loty, DNES, DANE)[0].osvobozenoOd, '2027-03-01');
});

test('časová osa: kolik kusů je volných teď a kdy přibudou další', () => {
  const { v } = kontext([...PORTFOLIO, '2024-06-20;nakup;krypto;BTC;0,01;15000;CZK;;;;;Jiná burza;', '2025-01-10;nakup;cenný papír;VWCE;3;9000;CZK;;;;;Broker;']);
  const osa = casovaOsa(prehledLotu(v.loty, DNES, DANE));
  assert.deepEqual(osa.map((a) => a.aktivum), ['BTC', 'VWCE']);
  const btc = osa[0];
  assert.ok(bliz(btc.celkem, 0.1, 1e-9) && bliz(btc.volne, 0.05, 1e-9));
  // dva nákupy ze stejného dne se na ose sečtou: 0,04 + 0,01 = 0,05 BTC dne 21. 6. 2027
  assert.equal(btc.kroky.length, 1);
  assert.ok(btc.kroky[0].datum === '2027-06-21' && bliz(btc.kroky[0].mnozstvi, 0.05, 1e-9) && bliz(btc.kroky[0].kumulativne, 0.1, 1e-9));
  assert.deepEqual(osa[1].kroky.map((k) => k.datum), ['2028-01-11']);
});

test('simulace: prodej přes dva nákupy – starší osvobozený, novější zdaněný; počkáním daň zmizí', () => {
  // Prodej 0,07 BTC po 2 000 000 Kč = 140 000 Kč (nad limitem 100 000 Kč).
  // 0,05 BTC z nákupu A: příjem 100 000, po časovém testu → osvobozeno.
  // 0,02 BTC z nákupu B: příjem 40 000, náklady 0,02 × 1 500 000 = 30 000, zisk 10 000 → daň 1 500 Kč.
  const { k } = kontext(PORTFOLIO);
  const s = simulujProdej({ aktivum: 'BTC', druh: 'kryptoaktivum', mnozstvi: 0.07, cenaZaKus: 2000000, datum: DNES }, k);
  assert.ok(bliz(s.prijemKc, 140000));
  assert.deepEqual(s.kusy.map((x) => [x.nakup, Math.round(x.mnozstvi * 100) / 100, Math.round(x.prijemKc), Math.round(x.nakladyKc), x.zaver]), [
    ['2023-03-10', 0.05, 100000, 25000, 'osvobozeno-cas'],
    ['2024-06-20', 0.02, 40000, 30000, 'zdanitelne'],
  ]);
  assert.equal(s.danNavic, 1500);
  assert.equal(s.zdanitelnyZiskNavic, 10000);
  // Když se počká do 21. 6. 2027, je osvobozený i druhý kus: daň 0, úspora 1 500 Kč. Je to už jiný rok.
  assert.deepEqual(s.cekani.map((c) => [c.datum, c.dni, c.danNavic, c.usetris, c.jinyRok]), [['2027-06-21', 178, 0, 1500, true]]);
  // Věta o vyšší sazbě: kdyby zisk spadl celý do sazby 23 %, daň by byla nejvýš 2 300 Kč. Hranice pro rok 2026.
  assert.equal(s.vyssiSazba.danNejvys, 2300);
  assert.equal(s.vyssiSazba.hranice.castka, 1762812);
  assert.equal(s.neurcite, false);
});

test('simulace: prodej jen osvobozených kusů pod limitem nestojí nic', () => {
  // 0,04 BTC po 2 000 000 = 80 000 Kč, vše z nákupu A (po časovém testu) a navíc pod limitem
  const { k } = kontext(PORTFOLIO);
  const s = simulujProdej({ aktivum: 'BTC', druh: 'kryptoaktivum', mnozstvi: 0.04, cenaZaKus: 2000000, datum: DNES }, k);
  assert.equal(s.danNavic, 0);
  assert.deepEqual(s.cekani, []);
  assert.deepEqual(s.kusy.map((x) => x.zaver), ['osvobozeno-limit']);
});

test('simulace: prodej může překročit roční limit a zdanit i dřívější letošní prodej', () => {
  // 10. 2. 2026 prodáno 0,02 BTC za 44 000 Kč z nákupu A (tehdy ještě před osvobozením 11. 3. 2026).
  // Bez dalšího prodeje: úhrn 44 000 Kč ≤ 100 000 Kč → osvobozeno limitem, daň 0.
  // Simulace dnes: 0,03 BTC po 2 000 000 = 60 000 Kč, kusy z nákupu A po časovém testu.
  // Úhrn podle opatrného výkladu (počítají se i prodeje po časovém testu) = 104 000 Kč > limit,
  // takže únorový prodej přestane být osvobozený: zisk 44 000 − 0,02 × 500 000 = 34 000 → daň 5 100 Kč.
  const { k } = kontext([...PORTFOLIO, '2026-02-10;prodej;krypto;BTC;0,02;44000;CZK;;;;;Burza;']);
  const s = simulujProdej({ aktivum: 'BTC', druh: 'kryptoaktivum', mnozstvi: 0.03, cenaZaKus: 2000000, datum: DNES }, k);
  assert.equal(s.danBez, 0);
  assert.equal(s.danNavic, 5100);
  assert.deepEqual(s.limitPadl, ['kryptoaktivum']);
  assert.deepEqual(s.kusy.map((x) => x.zaver), ['osvobozeno-cas']);
});

test('simulace: prodej víc kusů, než kolik je nakoupeno – zbytek je „chybí nákup“ a daň není jistá', () => {
  const { k } = kontext(PORTFOLIO);
  const s = simulujProdej({ aktivum: 'BTC', druh: 'kryptoaktivum', mnozstvi: 0.1, cenaZaKus: 2000000, datum: DNES }, k);
  assert.ok(bliz(s.chybiNakup, 0.01, 1e-9));
  assert.equal(s.neurcite, true);
  assert.equal(s.kusy.at(-1).zaver, 'nelze-urcit');
});

test('simulace: neúplné zadání nic nepočítá', () => {
  const { k } = kontext(PORTFOLIO);
  assert.equal(simulujProdej({ aktivum: 'BTC', druh: 'kryptoaktivum', mnozstvi: 0, cenaZaKus: 1, datum: DNES }, k), null);
  assert.equal(simulujProdej({ aktivum: 'BTC', druh: 'kryptoaktivum', mnozstvi: 1, cenaZaKus: 1, datum: '' }, k), null);
});

test('roční limit: vyčerpaná část a zbytek, cenné papíry a krypto zvlášť', () => {
  const { v } = kontext([...PORTFOLIO, '2026-02-10;prodej;krypto;BTC;0,02;44000;CZK;;;;;Burza;']);
  const l = rocniLimity(v.realizace, 2026, DANE, { emt: v.emt });
  const krypto = l.find((x) => x.druh === 'kryptoaktivum');
  assert.deepEqual([krypto.limit, krypto.uhrn, krypto.zbyva, krypto.splneno], [100000, 44000, 56000, true]);
  assert.deepEqual([l.find((x) => x.druh === 'cenny-papir').uhrn, l.find((x) => x.druh === 'cenny-papir').zbyva], [0, 100000]);
});

test('hranice vyšší sazby je ve společných pravidlech se Zdaním to? pro roky 2026 a 2027', () => {
  const h = DANE.dane.sazba.vyssiSazba;
  // 36 × 48 967 = 1 762 812; 36 × 51 663 = 1 859 868
  assert.equal(h.nasobek * h.hranice['2026'].prumernaMzda, h.hranice['2026'].castka);
  assert.equal(h.nasobek * h.hranice['2027'].prumernaMzda, h.hranice['2027'].castka);
  assert.equal(h.hranice['2026'].castka, 1762812);
  assert.equal(h.hranice['2027'].castka, 1859868);
  // průměrná mzda = všeobecný vyměřovací základ × koeficient, zaokrouhleno na koruny nahoru
  assert.equal(Math.ceil(46278 * 1.0581), 48967);
  assert.equal(Math.ceil(48900 * 1.0565), 51663);
});

/* ---------- Nálezy z revize kroku 02 (docs/revize/02-revize.md) ---------- */

const pravidla = JSON.parse(cti('src/nastroje/hlidac-casoveho-testu/rules.json'));
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/[\s\u00a0]+/g, ' ');
/** Kontext stránky pro texty výsledků. */
function stranka(radky, upravy, dalsi = {}) {
  const stav = stavZ(radky, upravy);
  return { v: spocitej(stav, { kurzy, vypisy: VYPISY }), stav, dane: DANE, vypisy: VYPISY, pravidla, dnes: DNES, zdanimTo: '../zdanim-to/', ...dalsi };
}

test('R-03: akcie a krypto se stejnou zkratkou jsou v přehledu, na ose i v simulaci dvě různé položky', () => {
  const ctx = stranka(['2020-01-10;nakup;krypto;DASH;10;12000;CZK;;;;;Burza;', '2026-01-15;nakup;akcie;DASH;10;20000;CZK;;;;;Broker;']);
  const osa = casovaOsa(prehledLotu(ctx.v.loty, DNES, DANE));
  assert.deepEqual(osa.map((a) => [a.aktivum, a.druh, a.celkem, a.volne]).sort(), [['DASH', 'cenny-papir', 10, 0], ['DASH', 'kryptoaktivum', 10, 10]]);
  assert.equal(volneKusy(prehledLotu(ctx.v.loty, DNES, DANE), 'DASH', 'cenny-papir'), 0);
  assert.match(text(vysledekHlidace(ctx).detail), /DASH \(cenný papír\)[\s\S]*DASH \(krypto\)|DASH \(krypto\)[\s\S]*DASH \(cenný papír\)/);
  const moznosti = moznostiSimulace(ctx);
  assert.deepEqual(moznosti.map((m) => [m.nazev, m.drzeno, m.posledni.cena]), [['DASH (cenný papír)', 10, 2000], ['DASH (krypto)', 10, 1200]]);
  assert.equal(new Set(moznosti.map((m) => m.hodnota)).size, 2, 'v nabídce jdou vybrat obě');
  // prodej akcií za 200 000 Kč: zisk 180 000 Kč, daň 27 000 Kč; staré krypto ho neosvobodí
  const s = text(simulaceHtml({ aktivum: 'DASH', druh: 'cenny-papir', mnozstvi: 10, cenaZaKus: 20000, datum: DNES }, ctx));
  assert.match(s, /27 000 Kč orientační daň/);
  // bez kolize zůstává v nabídce čistá zkratka
  assert.deepEqual(moznostiSimulace(stranka(PORTFOLIO)).map((m) => [m.hodnota, m.nazev]), [['BTC', 'BTC']]);
});

const S_NEOCENENOU_SMENOU = ['2025-01-01;nakup;krypto;BTC;2;3000000;CZK;;;;;A;', '2026-02-01;prodej;krypto;BTC;0,02;44000;CZK;;;;;A;', '2026-03-01;smena;krypto;BTC;1;20;ETH;;;;;A;'];

test('R-05: roční limit s neoceněnou směnou: zbytek je „nejvýš“ a „vejdeš se“ se netvrdí', () => {
  const ctx = stranka(S_NEOCENENOU_SMENOU);
  const krypto = rocniLimity(ctx.v.realizace, 2026, DANE, { emt: ctx.v.emt }).find((l) => l.druh === 'kryptoaktivum');
  assert.deepEqual([krypto.uhrn, krypto.neoceneno], [44000, 1]);
  assert.match(text(limityHtml(ctx)), /Zatím nejde určit, jestli se do limitu 100 000 Kč vejdeš\. Prodáno za 44 000 Kč, ale 1 letošní prodej nemá ve výpisu hodnotu\. Do limitu zbývá nejvýš 56 000 Kč/);
  // cenných papírů se to netýká
  assert.match(text(limityHtml(ctx)), /Letos jsme v nahraných datech nenašli žádný prodej/);
  // jen neoceněná směna: netvrdí se „nenašli jsme žádný prodej“ u krypta
  const jen = text(limityHtml(stranka([S_NEOCENENOU_SMENOU[0], S_NEOCENENOU_SMENOU[2]])));
  assert.equal(jen.split('nenašli žádný prodej').length, 2);
  const s = text(simulaceHtml({ aktivum: 'BTC', druh: 'kryptoaktivum', mnozstvi: 0.01, cenaZaKus: 2000000, datum: DNES }, ctx));
  assert.match(s, /U 1 prodeje za tento rok ale neznáme hodnotu, proto zatím nejde určit, jestli se do limitu vejdeš/);
  assert.doesNotMatch(s, /Do limitu se vejdeš, proto je prodej osvobozený celý/);
});

test('R-06: přehled, limit i simulace krypta mají výhradu o nařízení MiCA, samotné akcie ne', () => {
  const ctx = stranka(PORTFOLIO);
  for (const html of [vysledekHlidace(ctx).detail, limityHtml(ctx), simulaceHtml({ aktivum: 'BTC', mnozstvi: 0.01, cenaZaKus: 2000000, datum: DNES }, ctx)]) {
    assert.match(html, /MiCA[\s\S]*Krypto-29_4_2026\.pdf/);
  }
  assert.doesNotMatch(vysledekHlidace(stranka(['2025-01-10;nakup;cenný papír;VWCE;3;9000;CZK;;;;;Broker;'])).detail, /MiCA/);
});

test('R-07: neúplná daň v simulaci je „zatím“, ne „nejméně“: doplněný nákup se ztrátou ji sníží', () => {
  const radky = ['2025-01-01;nakup;krypto;BTC;1;100000;CZK;;;;;A;', '2026-02-02;prodej;krypto;SOL;1;200000;CZK;;;;;A;'];
  const vstup = { aktivum: 'BTC', mnozstvi: 1, cenaZaKus: 300000, datum: DNES };
  const s = text(simulaceHtml(vstup, stranka(radky)));
  assert.match(s, /zatím 30 000 Kč orientační daň z tohoto prodeje\. Může vyjít víc i míň/);
  assert.doesNotMatch(s, /nejméně/);
  // zisk 200 000 − ztráta 50 000 (SOL koupený za 250 000, prodaný za 200 000) = 150 000 → daň 22 500 Kč
  const doplneno = { rucni: [{ id: 'r', datum: '2025-05-01', druh: 'kryptoaktivum', aktivum: 'SOL', mnozstvi: 1, cenaKc: 250000 }] };
  assert.match(text(simulaceHtml(vstup, stranka(radky, doplneno))), /22 500 Kč orientační daň/);
});

test('R-15: spodní lišta u ukázky říká, že je to ukázka', () => {
  // Slovo „ukázka“ je na začátku: lišta na šířce 375 px ořezává popisek zprava (kolo 2 revize).
  assert.match(vysledekHlidace(stranka(PORTFOLIO, {}, { ukazka: true })).lista.popis, /^ukázka: /);
  assert.doesNotMatch(vysledekHlidace(stranka(PORTFOLIO)).lista.popis, /ukázka/);
});
