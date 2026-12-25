// Dohodář 2027 – kontrolní příklady spočítané ručně podle zákonů (rozpis je u každého příkladu).
// Zdroje pravidel a hodnot: docs/zdroje/01-zdroje.md.
//
// Postup ručního výpočtu:
//   sociální zaměstnanec = 7,1 % z odměny, na celé koruny nahoru       (§ 7 odst. 1 a 3 zák. 589/1992 Sb.)
//   zdravotní zaměstnanec = třetina z 13,5 %, tj. 4,5 %, nahoru         (§ 2 zák. 592/1992 Sb., § 9 odst. 2 zák. 48/1997 Sb.)
//   záloha = odměna zaokrouhlená na sta nahoru × 15 %, mínus slevy      (§ 38h zák. 586/1992 Sb.)
//   dohoda pod hranicí bez prohlášení: 2027 odměna × 15 %, nahoru       (§ 6 odst. 4 a 18 – záloha)
//                                      2026 odměna × 15 %, dolů         (§ 36 odst. 3 – srážková daň)
//   měsíční slevy: poplatník 30 840 / 12 = 2 570 Kč, student 4 020 / 12 = 335 Kč (jen 2027)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { nactiParametry } from '../../../_lib/parametry.js';
import { spocitejMesic, spocitejRok, kousekNadHranici, podil } from '../vypocet.js';

const { roky } = nactiParametry(['2026', '2027']);
const P26 = roky['2026'];
const P27 = roky['2027'];

const vstup = (typ, odmena, dalsi = {}) => ({ typ, odmena, prohlaseni: false, student: false, pojisteni: 'jinde', mesice: 12, ...dalsi });

/** Porovná jen uvedené položky. */
function zkontroluj(v, p, cekam) {
  const m = spocitejMesic(v, p);
  for (const [k, h] of Object.entries(cekam)) assert.equal(m[k], h, `${k}: ${m[k]} místo ${h}`);
  // Kontrola součtu: odměna = čistá + pojistné + daň
  assert.equal(m.cista + m.pojistne + m.dan, v.odmena);
}

describe('rok 2027', () => {
  const priklady = [
    ['1. DPP 12 499 Kč (těsně pod hranicí), bez prohlášení', vstup('dpp', 12499),
      // bez pojistného; 12 499 × 15 % = 1 874,85 → 1 875; čistá 12 499 − 1 875
      { plati: false, socialni: 0, zdravotni: 0, dan: 1875, cista: 10624, naklad: 12499 }],
    ['2. DPP 12 500 Kč (přesně na hranici), bez prohlášení', vstup('dpp', 12500),
      // soc 887,5 → 888; zdr 562,5 → 563; záloha 12 500 × 15 % = 1 875; čistá 12 500 − 888 − 563 − 1 875
      // firma: soc 24,8 % = 3 100; zdr celkem 1 687,5 → 1 688, z toho firma 1 688 − 563 = 1 125
      { plati: true, socialni: 888, zdravotni: 563, dan: 1875, cista: 9174, firmaSocialni: 3100, firmaZdravotni: 1125, naklad: 16725 }],
    ['3. DPP 12 501 Kč (těsně nad hranicí), bez prohlášení', vstup('dpp', 12501),
      // soc 887,571 → 888; zdr 562,545 → 563; základ 12 600 × 15 % = 1 890; čistá 12 501 − 3 341
      { plati: true, socialni: 888, zdravotni: 563, zaklad: 12600, dan: 1890, cista: 9160 }],
    ['4. DPP 12 499 Kč, s prohlášením', vstup('dpp', 12499, { prohlaseni: true }),
      // základ 12 500 × 15 % = 1 875; sleva 2 570 → daň 0; nic se nestrhne
      { dan: 0, danPred: 1875, slevaPoplatnik: 2570, cista: 12499, naklad: 12499 }],
    ['5. DPP 12 500 Kč, s prohlášením', vstup('dpp', 12500, { prohlaseni: true }),
      // 12 500 − 888 − 563 − 0
      { dan: 0, cista: 11049, naklad: 16725 }],
    ['6. DPP 12 500 Kč, s prohlášením, bez jiného zdravotního pojištění', vstup('dpp', 12500, { prohlaseni: true, pojisteni: 'nikdo' }),
      // doplatek do minima: (24 900 − 12 500) × 13,5 % = 1 674; čistá 11 049 − 1 674
      { doplatek: 1674, cista: 9375, vlastniZdravotni: 0, zbude: 9375 }],
    ['7. DPP 12 499 Kč, s prohlášením, bez jiného zdravotního pojištění', vstup('dpp', 12499, { prohlaseni: true, pojisteni: 'nikdo' }),
      // pojištění si platí sám člověk: 24 900 × 13,5 % = 3 361,5 → 3 362; zbude 12 499 − 3 362
      { cista: 12499, vlastniZdravotni: 3362, zbude: 9137 }],
    ['8. DPP 25 000 Kč, student s prohlášením', vstup('dpp', 25000, { prohlaseni: true, student: true, pojisteni: 'nikdo' }),
      // soc 1 775; zdr 1 125; 25 000 × 15 % = 3 750 − 2 570 − 335 = 845; čistá 25 000 − 3 745
      // za studenta platí stát → žádný doplatek; firma: 6 200 + (3 375 − 1 125) = 8 450
      { socialni: 1775, zdravotni: 1125, doplatek: 0, dan: 845, cista: 21255, naklad: 33450 }],
    ['9. DPČ 4 999 Kč (těsně pod hranicí), bez prohlášení', vstup('dpc', 4999),
      // 749,85 → 750
      { plati: false, dan: 750, cista: 4249 }],
    ['10. DPČ 5 000 Kč (přesně na hranici), bez prohlášení', vstup('dpc', 5000),
      // soc 355; zdr 225; záloha 750; firma: 1 240 + (675 − 225) = 1 690
      { plati: true, socialni: 355, zdravotni: 225, dan: 750, cista: 3670, naklad: 6690 }],
    ['11. DPČ 5 001 Kč (těsně nad hranicí), bez prohlášení', vstup('dpc', 5001),
      // soc 355,071 → 356; zdr 225,045 → 226; základ 5 100 × 15 % = 765; 5 001 − 1 347
      { socialni: 356, zdravotni: 226, dan: 765, cista: 3654 }],
    ['12. DPP 12 500 Kč, pracující starobní důchodce, bez prohlášení', vstup('dpp', 12500, { pojisteni: 'duchodce' }),
      // sleva 6,5 % = 812,5 → 813; soc 888 − 813 = 75; zdr 563; záloha 1 875; 12 500 − 2 513
      { slevaDuchodce: 813, socialni: 75, zdravotni: 563, dan: 1875, cista: 9987 }],
    ['13. DPČ 160 000 Kč, s prohlášením (zvýšená sazba)', vstup('dpc', 160000, { prohlaseni: true }),
      // hranice 3 × 51 663 = 154 989; 154 989 × 15 % = 23 248,35; 5 011 × 23 % = 1 152,53; součet 24 400,88 → 24 401
      // − 2 570 = 21 831; soc 11 360; zdr 7 200; čistá 160 000 − 40 391
      { danPred: 24401, dan: 21831, socialni: 11360, zdravotni: 7200, cista: 119609 }],
    ['14. DPP 12 500 Kč, s prohlášením, zdravotní platí stát', vstup('dpp', 12500, { prohlaseni: true, pojisteni: 'stat' }),
      // za pojištěnce státu se do minimální mzdy nedoplácí: 12 500 − 888 − 563 − 0
      { doplatek: 0, socialni: 888, zdravotni: 563, dan: 0, cista: 11049 }],
    ['15. DPČ 154 900 Kč, s prohlášením (základ ještě celý v sazbě 15 %)', vstup('dpc', 154900, { prohlaseni: true }),
      // 154 900 × 15 % = 23 235 − 2 570 = 20 665; soc 10 997,9 → 10 998; zdr 6 970,5 → 6 971; 154 900 − 38 634
      { zaklad: 154900, danPred: 23235, dan: 20665, cista: 116266 }],
    ['16. DPČ 154 989 Kč, s prohlášením (hranice sazby 23 %, základ se zaokrouhlí nad ni)', vstup('dpc', 154989, { prohlaseni: true }),
      // základ 155 000: 154 989 × 15 % = 23 248,35; 11 × 23 % = 2,53; součet 23 250,88 → 23 251 − 2 570 = 20 681
      // soc 11 004,219 → 11 005; zdr 6 974,505 → 6 975; 154 989 − 38 661
      { zaklad: 155000, danPred: 23251, dan: 20681, cista: 116328 }],
    ['17. DPČ 154 990 Kč, s prohlášením (nad hranicí sazby 23 %)', vstup('dpc', 154990, { prohlaseni: true }),
      // stejný základ 155 000 i pojistné; 154 990 − 38 661
      { zaklad: 155000, dan: 20681, cista: 116329 }],
    ['18. DPP 12 499 Kč, řádný starobní důchod, bez prohlášení (pod hranicí není z čeho slevit)', vstup('dpp', 12499, { pojisteni: 'duchodce' }),
      // bez pojistného; záloha 1 875
      { slevaDuchodce: 0, socialni: 0, vlastniZdravotni: 0, dan: 1875, cista: 10624 }],
    ['19. DPP 13 000 Kč, řádný starobní důchod, bez prohlášení', vstup('dpp', 13000, { pojisteni: 'duchodce' }),
      // soc 923 − sleva 845 = 78; zdr 585; záloha 1 950; 13 000 − 2 613
      { slevaDuchodce: 845, socialni: 78, zdravotni: 585, dan: 1950, cista: 10387 }],
    ['20. DPP 13 000 Kč, invalidní nebo předčasný důchod, bez prohlášení (bez slevy)', vstup('dpp', 13000, { pojisteni: 'jiny-duchod' }),
      // soc 923; zdr 585; záloha 1 950; 13 000 − 3 458
      { slevaDuchodce: 0, socialni: 923, zdravotni: 585, doplatek: 0, dan: 1950, cista: 9542 }],
    ['21. DPP 12 499 Kč, invalidní nebo předčasný důchod (zdravotní platí stát)', vstup('dpp', 12499, { pojisteni: 'jiny-duchod' }),
      { vlastniZdravotni: 0, dan: 1875, cista: 10624 }],
  ];
  for (const [nazev, v, cekam] of priklady) test(nazev, () => zkontroluj(v, P27, cekam));
});

describe('rok 2026', () => {
  const priklady = [
    ['1. DPP 11 999 Kč (těsně pod hranicí), bez prohlášení', vstup('dpp', 11999),
      // srážková daň 1 799,85 → dolů 1 799
      { plati: false, druhDane: 'srazka', dan: 1799, cista: 10200 }],
    ['2. DPP 12 000 Kč (přesně na hranici), bez prohlášení', vstup('dpp', 12000),
      // soc 852; zdr 540; záloha 1 800; firma: 2 976 + (1 620 − 540) = 4 056
      { plati: true, druhDane: 'zaloha', socialni: 852, zdravotni: 540, dan: 1800, cista: 8808, naklad: 16056 }],
    ['3. DPP 12 001 Kč (těsně nad hranicí), bez prohlášení', vstup('dpp', 12001),
      // soc 852,071 → 853; zdr 540,045 → 541; základ 12 100 × 15 % = 1 815; 12 001 − 3 209
      { socialni: 853, zdravotni: 541, dan: 1815, cista: 8792 }],
    ['4. DPP 12 000 Kč, s prohlášením', vstup('dpp', 12000, { prohlaseni: true }),
      // 1 800 − 2 570 → 0; 12 000 − 852 − 540
      { dan: 0, cista: 10608 }],
    ['5. DPČ 4 499 Kč (těsně pod hranicí), bez prohlášení', vstup('dpc', 4499),
      // 674,85 → dolů 674
      { dan: 674, cista: 3825 }],
    ['6. DPČ 4 500 Kč (přesně na hranici), bez prohlášení', vstup('dpc', 4500),
      // soc 319,5 → 320; zdr 202,5 → 203; záloha 675
      { socialni: 320, zdravotni: 203, dan: 675, cista: 3302 }],
    ['7. DPP 25 000 Kč, student s prohlášením (sleva na studenta v roce 2026 není)', vstup('dpp', 25000, { prohlaseni: true, student: true }),
      // 3 750 − 2 570 = 1 180; 25 000 − 1 775 − 1 125 − 1 180
      { slevaStudent: 0, dan: 1180, cista: 20920 }],
    ['8. DPP 12 000 Kč, s prohlášením, bez jiného zdravotního pojištění', vstup('dpp', 12000, { prohlaseni: true, pojisteni: 'nikdo' }),
      // doplatek (22 400 − 12 000) × 13,5 % = 1 404; 10 608 − 1 404
      { doplatek: 1404, cista: 9204 }],
    ['9. DPP 12 000 Kč, řádný starobní důchod, bez prohlášení', vstup('dpp', 12000, { pojisteni: 'duchodce' }),
      // soc 852 − 6,5 % (780) = 72; zdr 540; záloha 1 800; 12 000 − 2 412
      { slevaDuchodce: 780, socialni: 72, zdravotni: 540, dan: 1800, cista: 9588 }],
  ];
  for (const [nazev, v, cekam] of priklady) test(nazev, () => zkontroluj(v, P26, cekam));
});

describe('roční daň a přeplatek 2027 (bez jiných příjmů)', () => {
  test('DPP 12 499 Kč celý rok bez prohlášení → vrátí se celá záloha', () => {
    // příjem 149 988 → základ 149 900 × 15 % = 22 485 < sleva 30 840 → daň 0; zaplaceno 12 × 1 875 = 22 500
    const r = spocitejRok(vstup('dpp', 12499), P27);
    assert.deepEqual([r.prijem, r.zaklad, r.danPred, r.dan, r.zaplaceno, r.preplatek], [149988, 149900, 22485, 0, 22500, 22500]);
  });
  test('student, DPP 25 000 Kč, 3 měsíce s prohlášením', () => {
    // 75 000 × 15 % = 11 250 < 30 840 + 4 020 → 0; zaplaceno 3 × 845 = 2 535
    const r = spocitejRok(vstup('dpp', 25000, { student: true, prohlaseni: true, mesice: 3 }), P27);
    assert.deepEqual([r.slevy, r.dan, r.zaplaceno, r.preplatek], [34860, 0, 2535, 2535]);
  });
  test('DPČ 25 000 Kč celý rok s prohlášením → zálohy sedí, nic se nevrací', () => {
    // 300 000 × 15 % = 45 000 − 30 840 = 14 160; zaplaceno 12 × (3 750 − 2 570) = 14 160
    const r = spocitejRok(vstup('dpc', 25000, { prohlaseni: true }), P27);
    assert.deepEqual([r.dan, r.zaplaceno, r.preplatek], [14160, 14160, 0]);
  });
  test('DPČ 25 000 Kč celý rok bez prohlášení → vrátí se sleva na poplatníka', () => {
    // zaplaceno 12 × 3 750 = 45 000; daň 14 160; rozdíl 30 840
    assert.equal(spocitejRok(vstup('dpc', 25000), P27).preplatek, 30840);
  });
  test('rok 2026: DPP 12 000 Kč celý rok bez prohlášení → vrátí se celá záloha', () => {
    // 144 000 × 15 % = 21 600 < sleva 30 840 → daň 0; zaplaceno 12 × 1 800 = 21 600
    const r = spocitejRok(vstup('dpp', 12000), P26);
    assert.deepEqual([r.danPred, r.dan, r.zaplaceno, r.preplatek], [21600, 0, 21600, 21600]);
  });
  test('zálohy nikdy nejsou nižší než roční daň', () => {
    for (let odmena = 500; odmena <= 200000; odmena += 777) {
      for (const mesice of [1, 7, 12]) {
        for (const prohlaseni of [true, false]) {
          for (const p of [P26, P27]) {
            const r = spocitejRok(vstup('dpc', odmena, { mesice, prohlaseni }), p);
            // srážková daň 2026 se zaokrouhluje dolů, proto smí chybět nejvýš koruna měsíčně
            assert.ok(r.preplatek >= -12, `${odmena} Kč × ${mesice}: ${r.preplatek}`);
          }
        }
      }
    }
  });
});

describe('kousek nad hranicí', () => {
  test('DPP 12 500 Kč, pojištění jinde: stačí o 1 Kč méně a zbude o 1 450 Kč víc', () => {
    // 10 624 − 9 174
    const k = kousekNadHranici(vstup('dpp', 12500), P27, 500);
    assert.deepEqual([k.oKolik, k.stacilo, k.rozdil], [1, 12499, 1450]);
  });
  test('DPP 13 000 Kč (přesně o 500 Kč nad hranicí) ještě upozorní, 13 001 už ne, 12 499 také ne', () => {
    // 13 000: soc 923, zdr 585, záloha 1 950 → 9 542; 10 624 − 9 542 = 1 082
    const k = kousekNadHranici(vstup('dpp', 13000), P27, 500);
    assert.deepEqual([k.oKolik, k.rozdil], [501, 1082]);
    assert.equal(kousekNadHranici(vstup('dpp', 13001), P27, 500), null);
    assert.equal(kousekNadHranici(vstup('dpp', 12499), P27, 500), null);
  });
  test('kdo nemá jiné zdravotní pojištění, tomu by nižší odměna uškodila', () => {
    // 9 137 − 9 375 = −238
    assert.equal(kousekNadHranici(vstup('dpp', 12500, { prohlaseni: true, pojisteni: 'nikdo' }), P27, 500).rozdil, -238);
  });
});

test('podil: zaokrouhlení bez desetinných chyb', () => {
  assert.equal(podil(1000, 7.1), 71);
  assert.equal(podil(3000, 7.1), 213);
  assert.equal(podil(12500, 7.1), 888);
  assert.equal(podil(11999, 15, 'dolu'), 1799);
});
