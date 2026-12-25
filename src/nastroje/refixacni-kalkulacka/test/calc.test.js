// Refixační kalkulačka – výpočet. Očekávané hodnoty jsou rozepsané ručně nebo spočítané nezávisle
// (splátka z vlastní simulace po měsících, ne ze stejného vzorce).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spocitej, kRefixaci, dobaSplaceni, sazbyScenaru, sazbaProFixaci, posunMesice, splatekDoKonce, jeDatum } from '../calc.js';
import { amortizationSchedule, annuityPayment } from '../../bydlometr/js/mortgage.js';

const cti = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const pravidla = cti('../rules.json');
const sazby = cti('../sazby.json');

const blizko = (a, b, tol, co = '') => assert.ok(Math.abs(a - b) <= tol, `${co} očekáváno ${b} ± ${tol}, je ${a}`);

/** Zadání s rozumnými výchozími hodnotami. Dnes = konec fixace, když se neřekne jinak (žádné splátky mezi tím). */
const zadani = (z) => ({
  zustatek: 1_200_000, sazba: 0, zbyvaMesicu: 120, dnes: '2027-01-01', konecFixace: '2027-01-01', fixaceLet: 5,
  zustatekKonec: null, soucasnaSplatka: null, mimoradna: 0, sazbyFixaci: { 1: 0, 3: 0, 5: 0, 7: 0, 10: 0 }, ...z,
  sazby: { nizsi: 0, stredni: 0, vyssi: 0, ...z.sazby },
});
const scenar = (v, id) => v.scenare.find((s) => s.id === id);

/**
 * Nezávislá anuita: půlením intervalu hledá splátku, při které simulace po měsících
 * (zůstatek + úrok − splátka) skončí na nule. Nepoužívá vzorec anuity.
 */
function anuitaSimulaci(zustatek, sazba, mesicu) {
  let [lo, hi] = [0, zustatek * (1 + sazba / 1200)];
  for (let i = 0; i < 200; i++) {
    const s = (lo + hi) / 2;
    let b = zustatek;
    for (let m = 0; m < mesicu; m++) b += (b * sazba) / 1200 - s;
    if (b > 0) lo = s; else hi = s;
  }
  return (lo + hi) / 2;
}

describe('ručně rozepsané příklady', () => {
  test('1. nulová sazba dnes i potom: 1 200 000 / 120 = 10 000 Kč, rozdíl 0', () => {
    const v = spocitej(zadani({}), pravidla);
    assert.equal(v.dnesni, 10_000);
    assert.equal(scenar(v, 'stredni').splatka, 10_000);
    assert.equal(scenar(v, 'stredni').rozdilMesic, 0);
  });

  test('2. 1 200 000 Kč, 12 % ročně (1 % měsíčně), 2 měsíce: a = 1 200 000 × 0,01 × 1,0201 / 0,0201 = 609 014,93 Kč', () => {
    // 1. měsíc: úrok 12 000, úmor 597 014,93, zbyde 602 985,07
    // 2. měsíc: úrok 6 029,85, úmor 602 985,07, zbyde 0
    const v = spocitej(zadani({ zbyvaMesicu: 2, sazby: { stredni: 12 } }), pravidla);
    assert.equal(scenar(v, 'stredni').splatka, 609_015);
  });

  test('3. velmi krátká doba, 1 měsíc a 6 %: 100 000 + úrok 500 = 100 500 Kč', () => {
    const v = spocitej(zadani({ zustatek: 100_000, zbyvaMesicu: 1, sazby: { stredni: 6 } }), pravidla);
    assert.equal(scenar(v, 'stredni').splatka, 100_500);
    // Dnešní splátka při 0 % je 100 000, rozdíl 500 Kč. Splátka je jen jedna, proto i za rok a za fixaci 500 Kč.
    assert.equal(scenar(v, 'stredni').rozdilRok, 500);
    assert.equal(scenar(v, 'stredni').rozdilFixace, 500);
  });

  test('4. zůstatek ke konci fixace bez úroku: 1 200 000 − 12 × 10 000 = 1 080 000 Kč, zbývá 108 měsíců', () => {
    const k = kRefixaci(zadani({ konecFixace: '2028-01-01' }));
    assert.deepEqual(k, { splatek: 12, zustatek: 1_080_000, zbyvaMesicu: 108 });
  });

  test('5. zůstatek ke konci fixace s úrokem: 100 000 Kč, 12 %, 3 měsíce, po 1. splátce 66 997,79 Kč', () => {
    // a = 100 000 × 0,01 × 1,030301 / 0,030301 = 34 002,21; úrok 1 000, úmor 33 002,21
    const k = kRefixaci(zadani({ zustatek: 100_000, sazba: 12, zbyvaMesicu: 3, konecFixace: '2027-02-01' }));
    blizko(k.zustatek, 66_997.79, 0.005);
    assert.equal(k.zbyvaMesicu, 2);
  });

  test('6. rozdíly: dnes 10 000 Kč, nově 13 322 Kč → +3 322 měsíčně, +39 864 za rok, +199 320 za 5 let', () => {
    // 6 %, 120 měsíců: 1,005^120 = 1,8193967; a = 1 200 000 × 0,005 × 1,8193967 / 0,8193967 = 13 322,46
    const v = spocitej(zadani({ sazby: { stredni: 6 } }), pravidla);
    const s = scenar(v, 'stredni');
    assert.deepEqual([s.splatka, s.rozdilMesic, s.rozdilRok, s.rozdilFixace], [13_322, 3_322, 39_864, 199_320]);
  });

  test('7. mimořádná splátka rovná celému zůstatku: nová splátka 0, úvěr končí', () => {
    const v = spocitej(zadani({ mimoradna: 1_200_000, sazby: { stredni: 6 } }), pravidla);
    const m = v.mimoradna.find((x) => x.id === 'stredni');
    assert.equal(v.poSplatce, 0);
    assert.deepEqual([m.bez, m.s, m.pokles, m.dobaMesicu, m.zkraceniMesicu], [13_322, 0, 13_322, 0, 120]);
  });

  test('8. mimořádná splátka 300 000 Kč při 0 %: splátka 10 000 → 7 500, nebo 120 → 90 měsíců', () => {
    const m = spocitej(zadani({ mimoradna: 300_000 }), pravidla).mimoradna[1];
    assert.deepEqual([m.s, m.pokles, m.dobaMesicu, m.zkraceniMesicu], [7_500, 2_500, 90, 30]);
  });

  test('9. mimořádná splátka s úrokem 12 %: z 300 000 zbyde 100 000, splátka 102 006,63 → 1 měsíc místo 3', () => {
    // a(300 000; 1 %; 3) = 3 × 34 002,21 = 102 006,63; dluh po měsíci 100 000 + 1 000 = 101 000 < 102 006,63
    const m = spocitej(zadani({ zustatek: 300_000, zbyvaMesicu: 3, mimoradna: 200_000, sazby: { stredni: 12 } }), pravidla).mimoradna[1];
    assert.deepEqual([m.bez, m.s, m.dobaMesicu, m.zkraceniMesicu], [102_007, 34_002, 1, 2]);
  });

  test('10. porovnání fixací bez úroku: po 3 letech zbyde 1 200 000 − 36 × 10 000 = 840 000 Kč, úroky 0', () => {
    const f = spocitej(zadani({}), pravidla).fixace.find((x) => x.roky === 3);
    assert.deepEqual([f.splatka, f.uroky, f.zustatek, f.doplaceno], [10_000, 0, 840_000, false]);
  });

  test('11. úroky za fixaci: 1 200 000 Kč, 6 %, 120 měsíců, 1 rok → úroky 69 543 Kč, zůstatek 1 109 673 Kč', () => {
    // Zůstatek po 12: 1 200 000 × 1,0616778 − 13 322,46 × 12,3355624 = 1 274 013,4 − 164 340,0 = 1 109 673,3
    // Úroky = 12 × 13 322,46 − (1 200 000 − 1 109 673,3) = 159 869,5 − 90 326,7 = 69 542,8
    const f = spocitej(zadani({ sazbyFixaci: { 1: 6, 3: 0, 5: 0, 7: 0, 10: 0 } }), pravidla).fixace[0];
    blizko(f.zustatek, 1_109_673, 1);
    blizko(f.uroky, 69_543, 1);
  });

  test('12. fixace delší než zbývající doba: úroky jen do doplacení, zůstatek 0', () => {
    // 2 měsíce při 12 %: úroky 12 000 + 6 029,85 = 18 029,85
    const f = spocitej(zadani({ zbyvaMesicu: 2, sazbyFixaci: { 1: 0, 3: 0, 5: 12, 7: 0, 10: 0 } }), pravidla).fixace.find((x) => x.roky === 5);
    assert.deepEqual([f.uroky, f.zustatek, f.mesicu, f.doplaceno], [18_030, 0, 2, true]);
  });

  test('13. ručně přepsaný zůstatek ke konci fixace má přednost: 960 000 / 120 = 8 000 Kč', () => {
    const v = spocitej(zadani({ zustatekKonec: 960_000 }), pravidla);
    assert.equal(scenar(v, 'stredni').splatka, 8_000);
    assert.equal(v.dnesni, 10_000);
    assert.equal(v.konec.dopocteno, 1_200_000);
  });

  test('14. kontrola splátky: 10 050 Kč sedí (do 1 %), 11 000 Kč nesedí', () => {
    assert.equal(spocitej(zadani({ soucasnaSplatka: 10_050 }), pravidla).kontrola.sedi, true);
    const k = spocitej(zadani({ soucasnaSplatka: 11_000 }), pravidla).kontrola;
    assert.deepEqual([k.sedi, k.rozdil], [false, 1_000]);
  });

  test('15. chybějící sazba fixace vyřadí jen svůj řádek', () => {
    const f = spocitej(zadani({ sazbyFixaci: { 1: null, 3: 0, 5: 0, 7: 0, 10: 0 } }), pravidla).fixace;
    assert.equal(f[0].sazba, null);
    assert.equal(f[1].splatka, 10_000);
  });
});

describe('nezávislá anuita a splátkový plán', () => {
  const pripady = [[2_500_000, 5.23, 264], [3_200_000, 4.59, 360], [850_000, 0.5, 37], [1_999_999, 9.99, 5], [1_200_000, 0, 120], [500_000, 6, 1]];

  for (const [z, s, n] of pripady) {
    test(`splátka ${z} Kč, ${s} %, ${n} měsíců = simulace po měsících`, () => {
      const v = spocitej(zadani({ zustatek: z, zbyvaMesicu: n, sazby: { stredni: s } }), pravidla);
      assert.equal(scenar(v, 'stredni').splatka, Math.round(anuitaSimulaci(z, s, n)));
    });

    test(`splátkový plán ${z} Kč, ${s} %, ${n} měsíců: úrok + úmor = splátka, na konci nula`, () => {
      const splatka = anuitaSimulaci(z, s, n);
      const plan = amortizationSchedule(z, s, n);
      assert.equal(plan.length, n);
      let zustatek = z;
      for (const r of plan) {
        blizko(r.interest, (zustatek * s) / 1200, 0.001, `úrok v měsíci ${r.month}`);
        blizko(r.interest + r.principal, splatka, 0.01, `splátka v měsíci ${r.month}`);
        zustatek -= r.principal;
        blizko(r.balance, zustatek, 0.001, `zůstatek v měsíci ${r.month}`);
      }
      assert.equal(plan.at(-1).balance, 0);
    });
  }

  test('reprezentativní příklad KB: 3 200 000 Kč, 30 let, 4,59 % → 16 385,50 Kč', () => {
    blizko(anuitaSimulaci(3_200_000, 4.59, 360), 16_385.50, 0.005);
  });

  test('plán přes konec fixace navazuje: zůstatek z plánu dnešní sazby = zůstatek pro novou splátku a ten se splatí na nulu', () => {
    const z = zadani({ zustatek: 2_500_000, sazba: 1.99, zbyvaMesicu: 264, konecFixace: '2027-12-01', sazby: { stredni: 5.23 } });
    const v = spocitej(z, pravidla);
    const stary = amortizationSchedule(2_500_000, 1.99, 264);
    assert.equal(v.konec.splatek, 11);
    blizko(v.konec.zustatek, stary[10].balance, 0.001);
    const novy = amortizationSchedule(v.konec.zustatek, 5.23, v.konec.zbyvaMesicu);
    assert.equal(stary.slice(0, 11).length + novy.length, 264);
    assert.equal(novy.at(-1).balance, 0);
    // Úroky a zůstatek v porovnání fixací = součet z plánu
    const f = spocitej({ ...z, sazbyFixaci: { ...z.sazbyFixaci, 5: 5.23 } }, pravidla).fixace.find((x) => x.roky === 5);
    blizko(f.uroky, novy.slice(0, 60).reduce((a, r) => a + r.interest, 0), 0.51);
    blizko(f.zustatek, novy[59].balance, 0.51);
  });

  test('doba splácení: stejná splátka bez mimořádné splátky = původní doba', () => {
    for (const [z, s, n] of pripady) assert.equal(dobaSplaceni(z, s, annuityPayment(z, s, n)), n);
    assert.equal(dobaSplaceni(100_000, 12, 1_000), null, 'splátka jen na úrok nikdy nesplatí');
  });
});

describe('sazby a data', () => {
  test('sazba podle délky fixace bere skupinu ČNB', () => {
    const s = (n) => sazbaProFixaci(n, { skupiny: [{ doLet: 1, sazba: 1 }, { doLet: 3, sazba: 3 }, { doLet: 5, sazba: 5 }, { doLet: 10, sazba: 10 }] });
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 10].map(s), [1, 3, 3, 5, 5, 10, 10, 10]);
    assert.throws(() => s(11), RangeError);
  });

  test('scénáře: průměr ± rozpětí z dat, nejníž 0 %', () => {
    const data = (sazba) => ({ rozpetiBodu: 1, skupiny: [{ doLet: 5, sazba }] });
    assert.deepEqual(sazbyScenaru(5, data(5.23)), { nizsi: 4.23, stredni: 5.23, vyssi: 6.23 });
    assert.equal(sazbyScenaru(5, data(0.4)).nizsi, 0);
  });

  test('datový soubor: úplný zdroj, data a sazby pro všechny nabízené délky', () => {
    for (const d of [sazby.kDni, sazby.overeno]) assert.ok(jeDatum(d));
    assert.ok(sazby.kDni <= sazby.overeno);
    assert.match(sazby.zdroj.url, /^https:\/\/www\.cnb\.cz\//);
    for (const n of [...pravidla.fixace.nabidkaLet, ...pravidla.fixace.porovnaniLet]) assert.ok(sazbaProFixaci(n, sazby) > 0);
  });

  test('posun o měsíce drží den, jinak poslední den měsíce', () => {
    assert.equal(posunMesice('2027-11-30', -3), '2027-08-30');
    assert.equal(posunMesice('2027-01-15', -3), '2026-10-15');
    assert.equal(posunMesice('2027-10-31', 12), '2028-10-31');
    assert.equal(posunMesice('2027-12-31', 2), '2028-02-29');
  });

  test('počet splátek do konce fixace se zaokrouhluje na celé měsíce', () => {
    assert.equal(splatekDoKonce('2027-01-01', '2027-01-01'), 0);
    assert.equal(splatekDoKonce('2026-12-25', '2027-06-30'), 6);
    assert.equal(splatekDoKonce('2026-12-25', '2027-06-20'), 6);
    assert.equal(splatekDoKonce('2026-12-25', '2027-06-05'), 5);
  });

  test('jeDatum odmítne neexistující den', () => {
    assert.ok(jeDatum('2028-02-29'));
    for (const d of ['2027-02-29', '2027-13-01', '', undefined, '1. 1. 2027', '0027-01-01']) assert.ok(!jeDatum(d), String(d));
  });
});
