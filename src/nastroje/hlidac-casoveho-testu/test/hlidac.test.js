// Hlídač časového testu: přehled nákupů, časová osa a simulace prodeje (ručně rozepsaná očekávání).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spocitej } from '../../../js/vypisy/jadro.js';
import { prehledLotu, casovaOsa, rocniLimity, simulujProdej, volneKusy } from '../hlidac.js';
import { stavZ, kurzy, VYPISY, DANE, bliz } from '../../../../test/sdilene/vypisy/pomocnik.mjs';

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
