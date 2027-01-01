// Sdílet, nebo nesdílet? – testy výpočtu s ručně rozepsaným postupem.
//
// Společný základ ručních příkladů (parametry roku 2027, nařízení vlády č. 177/2026 Sb.):
//   osoba narozená 2003, důchod přiznaný 2027 → rozhodné období 2022–2026 = 365+365+366+365+365 = 1 826 dnů
//   koeficienty nárůstu = 48 900 × 1,0565 / VVZ roku = 51 662,85 / VVZ, na 4 desetinná místa:
//     2022: 51 662,85 / 40 638 = 1,2713   2023: / 43 682 = 1,1827   2024: / 46 278 = 1,1164
//     2025: / 48 900 = 1,0565             2026 (rok před přiznáním): 1
//   osobní vyměřovací základ (OVZ) = úhrn přepočtených výdělků × 30,4167 / dny, nahoru na koruny
//   výpočtový základ = 98 % do 22 732 Kč + 26 % z části do 206 652 Kč, nahoru na koruny
//   procentní výměra = výpočtový základ × roky pojištění × 1,49 %, nahoru, nejméně 5 170 Kč
//   důchod = základní výměra 5 170 Kč + procentní výměra
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  duchod, sdilej, spocitej, koeficient, parametryPriznani, rokDuchodovehoVeku, duchodovyVek, pozustaly,
  rychlaRada, doplnRadu, vzorDopoctu, vstupRychly, vstupPresny, sdileneObdobi, zacatekObdobi, stropVymerovacihoZakladu, nahoru, dnuVRoce,
} from '../vypocet.js';

const pravidla = JSON.parse(fs.readFileSync(new URL('../rules.json', import.meta.url), 'utf8'));
const rada = (obj, vyloucene = {}) => Object.entries(obj).map(([rok, vz]) => ({ rok: Number(rok), vz, vyloucene: vyloucene[rok] ?? 0 }));
const osoba = (vz, { let: letPojisteni = 40, vyloucene = {}, rokNarozeni = 2003, rokPriznani = 2027 } = {}) => ({ rada: rada(vz, vyloucene), rokNarozeni, rokPriznani, letPojisteni });
const par = (a, b, rokSnatku = 2024, rokKonce = null) => spocitej({ a, b, rokSnatku, rokKonce }, pravidla);

test('parametry: koeficienty nárůstu, zápočet a sazba podle roku přiznání', () => {
  assert.deepEqual([2022, 2023, 2024, 2025, 2026, 2030].map((r) => koeficient(r, pravidla)), [1.2713, 1.1827, 1.1164, 1.0565, 1, 1]);
  assert.equal(koeficient(1986, pravidla), 17.4301); // 51 662,85 / 2 964 = 17,43011…
  const p27 = parametryPriznani(2027, pravidla);
  assert.deepEqual([p27.zapocet1, p27.sazba, p27.hranice1, p27.hranice2, p27.zakladniVymera, p27.castkyPotvrzene], [98, 1.49, 22732, 206652, 5170, true]);
  const p31 = parametryPriznani(2031, pravidla);
  assert.deepEqual([p31.zapocet1, p31.sazba, p31.castkyPotvrzene], [94, 1.47, false]);
  const p40 = parametryPriznani(2040, pravidla);
  assert.deepEqual([p40.zapocet1, p40.sazba], [90, 1.45]);
  // redukční hranice sedí se zákonným vzorcem: 44 % a 400 % průměrné mzdy, nahoru
  const z = pravidla.parametryRoku[2027];
  assert.equal(nahoru(z.vvz * z.prepocitaciKoeficient), z.prumernaMzda);
  assert.equal(nahoru(z.prumernaMzda * 0.44), z.redukcniHranice1);
  assert.equal(nahoru(z.prumernaMzda * 4), z.redukcniHranice2);
});

test('1. oba manželé pod první redukční hranicí: součet důchodů se skoro nemění', () => {
  // A: 600 000 Kč v 2025 i 2026. Úhrn = 600 000 × 1,0565 + 600 000 = 633 900 + 600 000 = 1 233 900
  //    OVZ = 1 233 900 × 30,4167 / 1 826 = 20 553,6 → 20 554; základ = 98 % = 20 142,9 → 20 143
  //    procentní = 20 143 × 40 × 1,49 % = 12 005,2 → 12 006; důchod 17 176
  // B: 400 000 + 400 000. Úhrn 422 600 + 400 000 = 822 600; OVZ 13 703; základ 13 429; procentní 8 004; důchod 13 174
  // Sdílí se 2025 i 2026 (sňatek 2024): každý 500 000 + 500 000. Úhrn 528 250 + 500 000 = 1 028 250
  //    OVZ 17 129; základ 16 787; procentní 10 006; důchod 15 176
  const v = par(osoba({ 2025: 600000, 2026: 600000 }), osoba({ 2025: 400000, 2026: 400000 }));
  assert.deepEqual([v.bez.a.uhrn, v.bez.a.ovz, v.bez.a.vypoctovyZaklad, v.bez.a.procentni, v.bez.a.celkem], [1233900, 20554, 20143, 12006, 17176]);
  assert.deepEqual([v.bez.b.uhrn, v.bez.b.ovz, v.bez.b.vypoctovyZaklad, v.bez.b.procentni, v.bez.b.celkem], [822600, 13703, 13429, 8004, 13174]);
  assert.deepEqual([v.se.a.ovz, v.se.a.celkem, v.se.b.ovz, v.se.b.celkem], [17129, 15176, 17129, 15176]);
  assert.deepEqual([v.rozdil.a, v.rozdil.b, v.domacnost.mesic, v.domacnost.rok], [-2000, 2002, 2, 24]);
  assert.equal(v.bez.a.pasmo, 'prvni');
});

test('2. jeden nad první hranicí, druhý pod ní: domácnost sdílením získá', () => {
  // A: 1 200 000 + 1 200 000. Úhrn 1 267 800 + 1 200 000 = 2 467 800; OVZ 41 108
  //    základ = 22 732 × 0,98 + (41 108 − 22 732) × 0,26 = 22 277,36 + 4 777,76 = 27 055,12 → 27 056
  //    procentní = 27 056 × 0,596 = 16 125,4 → 16 126; důchod 21 296
  // B: 300 000 + 300 000. Úhrn 616 950; OVZ 10 277; základ 10 071,5 → 10 072; procentní 6 003; důchod 11 173
  // Se sdílením každý 750 000 + 750 000. Úhrn 1 542 375; OVZ 25 693
  //    základ = 22 277,36 + 2 961 × 0,26 = 23 047,2 → 23 048; procentní 13 737; důchod 18 907
  const v = par(osoba({ 2025: 1200000, 2026: 1200000 }), osoba({ 2025: 300000, 2026: 300000 }));
  assert.deepEqual([v.bez.a.ovz, v.bez.a.vypoctovyZaklad, v.bez.a.celkem, v.bez.a.pasmo], [41108, 27056, 21296, 'druhe']);
  assert.deepEqual([v.bez.b.ovz, v.bez.b.vypoctovyZaklad, v.bez.b.celkem, v.bez.b.pasmo], [10277, 10072, 11173, 'prvni']);
  assert.deepEqual([v.se.a.ovz, v.se.a.vypoctovyZaklad, v.se.a.celkem, v.se.b.celkem], [25693, 23048, 18907, 18907]);
  assert.deepEqual([v.rozdil.a, v.rozdil.b, v.domacnost.mesic], [-2389, 7734, 5345]);
});

test('3. jeden nad druhou redukční hranicí a různý počet dnů: sdílí se jen dny toho, kdo jich má méně', () => {
  // A: v roce 2026 výdělek 2 350 416 Kč (strop roku) za 165 dnů, 200 dnů vyloučených; roky 2022–2025 celé vyloučené.
  //    Dny = 1 826 − (365+365+366+365+200) = 165; OVZ = 2 350 416 × 30,4167 / 165 = 433 284,5 → 433 285 (nad 206 652)
  //    základ = 22 277,36 + (206 652 − 22 732) × 0,26 = 22 277,36 + 47 819,2 = 70 096,56 → 70 097; procentní 41 778; důchod 46 948
  // B: 2026 výdělek 300 000 za 365 dnů. OVZ = 300 000 × 30,4167 / 1 826 = 4 997,3 → 4 998; procentní 2 920 → minimum 5 170; důchod 10 340
  // Sdílení 2026: dny = min(165, 365) = 165; denní A = 14 244,95, denní B = 821,92, sdílený denní = 7 533,43
  //    A: 2 350 416 + 165 × (7 533,43 − 14 244,95) = 1 243 016,22; B: 300 000 + 165 × (7 533,43 − 821,92) = 1 407 399,78
  //    A se: OVZ = 1 243 017 × 30,4167 / 165 = 229 143 (pořád nad druhou hranicí) → důchod se nemění, 46 948
  //    B se: úhrn 1 407 400; OVZ 23 444; základ 22 277,36 + 712 × 0,26 = 22 462,5 → 22 463; procentní 13 388; důchod 18 558
  const vylouceneA = { 2022: 365, 2023: 365, 2024: 366, 2025: 365, 2026: 200 };
  const a = osoba({ 2022: 0, 2023: 0, 2024: 0, 2025: 0, 2026: 2350416 }, { vyloucene: vylouceneA });
  const v = par(a, osoba({ 2026: 300000 }));
  assert.deepEqual([v.bez.a.ovz, v.bez.a.pasmo, v.bez.a.vypoctovyZaklad, v.bez.a.celkem], [433285, 'nad', 70097, 46948]);
  assert.deepEqual([v.bez.b.ovz, v.bez.b.minimum, v.bez.b.celkem], [4998, true, 10340]);
  const rok = v.sdileni.roky.find((r) => r.rok === 2026);
  assert.equal(rok.dny, 165);
  assert.ok(Math.abs(rok.poA - 1243016.219) < 0.001 && Math.abs(rok.poB - 1407399.781) < 0.001);
  assert.deepEqual([v.se.a.ovz, v.se.a.celkem, v.se.b.ovz, v.se.b.vypoctovyZaklad, v.se.b.celkem], [229143, 46948, 23444, 22463, 18558]);
  assert.deepEqual([v.rozdil.a, v.rozdil.b], [0, 8218]);
});

test('4. stejné výdělky: rozdíl 0', () => {
  const v = par(osoba({ 2025: 600000, 2026: 600000 }), osoba({ 2025: 600000, 2026: 600000 }));
  assert.deepEqual([v.rozdil.a, v.rozdil.b, v.domacnost.mesic, v.bez.a.celkem, v.se.a.celkem], [0, 0, 0, 17176, 17176]);
  assert.equal(v.sdileni.pocetSdilenych, 2);
});

test('5. různě dlouhá doba pojištění: stejný výpočtový základ, jiný důchod', () => {
  // Výdělky jako v příkladu 2, ale A má 45 let pojištění a B 30 let.
  // A bez: 27 056 × 45 × 1,49 % = 18 141,05 → 18 142; důchod 23 312.  A se: 23 048 × 0,6705 = 15 453,7 → 15 454; důchod 20 624
  // B bez: 10 072 × 30 × 1,49 % = 4 502,2 → 4 503, pod minimem → 5 170; důchod 10 340.  B se: 23 048 × 0,447 = 10 302,5 → 10 303; důchod 15 473
  const v = par(osoba({ 2025: 1200000, 2026: 1200000 }, { let: 45 }), osoba({ 2025: 300000, 2026: 300000 }, { let: 30 }));
  assert.deepEqual([v.bez.a.celkem, v.se.a.celkem, v.bez.b.celkem, v.se.b.celkem], [23312, 20624, 10340, 15473]);
  assert.equal(v.se.a.vypoctovyZaklad, v.se.b.vypoctovyZaklad);
  assert.deepEqual([v.rozdil.a, v.rozdil.b, v.domacnost.mesic], [-2688, 5133, 2445]);
});

test('6. manželství trvající 5 let ze 40: sdílí se jen těch 5 let', () => {
  // Oba narození 1968, důchod 2027 → rozhodné období 1987–2026 (40 let). Sňatek 2021 → sdílí se 2022–2026.
  // A vydělává každý rok 12 × VVZ roku (2026: 620 000), B polovinu.
  // Za sdílený rok přejde od A k B čtvrtina výdělku A. Úhrn A klesne o součet přepočtených přesunů:
  //   2022: 487 656 → 365 742 (× 1,2713: 619 958 → 464 968, −154 990)   2023: 524 184 → 393 138 (× 1,1827: 619 953 → 464 965, −154 988)
  //   2024: 555 336 → 416 502 (× 1,1164: −154 995)   2025: 586 800 → 440 100 (× 1,0565: −154 989)   2026: 620 000 → 465 000 (−155 000)
  //   celkem −774 962; u B přibude stejná částka až na zaokrouhlení přepočtených výdělků nahoru
  const vvz = pravidla.vvz.roky;
  const vz = (podil) => Object.fromEntries(Array.from({ length: 40 }, (_, i) => 1987 + i).map((r) => [r, Math.round(podil * (r <= 2025 ? 12 * vvz[r] : 620000))]));
  const a = osoba(vz(1), { rokNarozeni: 1968 });
  const b = osoba(vz(0.5), { rokNarozeni: 1968 });
  const v = par(a, b, 2021);
  assert.deepEqual(v.sdileni.obdobi, { od: 2022, do: 2026 });
  assert.equal(v.sdileni.pocetSdilenych, 5);
  assert.deepEqual([v.bez.a.obdobi.od, v.bez.a.obdobi.do], [1987, 2026]);
  assert.equal(v.bez.a.uhrn - v.se.a.uhrn, 774962);
  assert.ok(Math.abs((v.se.b.uhrn - v.bez.b.uhrn) - 774962) <= 5);
  // roky před sňatkem a rok sňatku zůstávají každému jeho
  assert.equal(v.sdileni.rady.a.find((r) => r.rok === 2021).vz, a.rada.find((r) => r.rok === 2021).vz);
  assert.ok(v.rozdil.a < 0 && v.rozdil.b > 0);
  // sdílení pěti let pohne důchody mnohem méně než sdílení všech čtyřiceti
  const cele = par(a, b, 1986);
  assert.ok(Math.abs(cele.rozdil.a) > 5 * Math.abs(v.rozdil.a));
});

test('7. sňatek uprostřed roku: rok sňatku se nesdílí, začíná se až dalším rokem', () => {
  // Sňatek v červnu 2025 → sdílí se jen rok 2026 (§ 18a odst. 4). A: 600 000 + 600 000, B: 200 000 + 200 000.
  // Po sdílení 2026: oba 400 000. A: úhrn 633 900 + 400 000 = 1 033 900; OVZ 17 223; základ 16 879; procentní 10 060; důchod 15 230
  // B bez: úhrn 411 300; OVZ 6 852; procentní 4 003 → minimum; důchod 10 340
  // B se: úhrn 211 300 + 400 000 = 611 300; OVZ 10 183; základ 9 980; procentní 5 949; důchod 11 119
  const v = par(osoba({ 2025: 600000, 2026: 600000 }), osoba({ 2025: 200000, 2026: 200000 }), 2025);
  assert.deepEqual(v.sdileni.obdobi, { od: 2026, do: 2026 });
  assert.deepEqual([v.bez.a.celkem, v.se.a.ovz, v.se.a.celkem], [17176, 17223, 15230]);
  assert.deepEqual([v.bez.b.celkem, v.se.b.ovz, v.se.b.celkem], [10340, 10183, 11119]);
  // stejní lidé se sňatkem 2026: nesdílí se nic
  const pozde = par(osoba({ 2025: 600000, 2026: 600000 }), osoba({ 2025: 200000, 2026: 200000 }), 2026);
  assert.equal(pozde.sdileni.pocetSdilenych, 0);
  assert.deepEqual([pozde.rozdil.a, pozde.rozdil.b], [0, 0]);
});

test('8.–10. osobní vyměřovací základ přesně na první redukční hranici, korunu pod ní a korunu nad ní', () => {
  // Jediný výdělek v roce 2026 (koeficient 1): OVZ = VZ × 30,4167 / 1 826, nahoru.
  //   1 364 600 → 22 730,9 → 22 731 (korunu pod): základ 22 731 × 0,98 = 22 276,38 → 22 277
  //   1 364 650 → 22 731,8 → 22 732 (přesně):     základ 22 732 × 0,98 = 22 277,36 → 22 278
  //   1 364 700 → 22 732,6 → 22 733 (korunu nad): základ 22 277,36 + 1 × 0,26 = 22 277,62 → 22 278
  const d = (vz) => duchod(osoba({ 2026: vz }), pravidla);
  assert.deepEqual([d(1364600).ovz, d(1364600).vypoctovyZaklad, d(1364600).pasmo], [22731, 22277, 'prvni']);
  assert.deepEqual([d(1364650).ovz, d(1364650).vypoctovyZaklad, d(1364650).pasmo], [22732, 22278, 'prvni']);
  assert.deepEqual([d(1364700).ovz, d(1364700).vypoctovyZaklad, d(1364700).pasmo], [22733, 22278, 'druhe']);
  // 22 277 × 0,596 = 13 277,1 → 13 278; 22 278 × 0,596 = 13 277,7 → 13 278
  assert.deepEqual([d(1364600).celkem, d(1364650).celkem, d(1364700).celkem], [18448, 18448, 18448]);
});

test('11. různý počet dnů s výdělkem: vyloučené doby zkrátí sdílenou část roku', () => {
  // 2026: A 730 000 Kč za 365 dnů (2 000 Kč denně), B 100 000 Kč za 100 dnů (265 dnů vyloučených, 1 000 Kč denně).
  // Sdílí se 100 dnů, sdílený denní základ 1 500: A 730 000 − 100 × 500 = 680 000; B 100 000 + 100 × 500 = 150 000
  // A bez: OVZ 730 000 × 30,4167 / 1 826 = 12 160,0 → 12 161; základ 11 918; procentní 7 104; důchod 12 274
  // A se: OVZ 11 328; základ 11 102; procentní 6 617; důchod 11 787
  // B: dny 1 826 − 265 = 1 561; OVZ bez 1 949, se 2 923; procentní pod minimem → důchod 10 340 v obou případech
  const v = par(osoba({ 2026: 730000 }), osoba({ 2026: 100000 }, { vyloucene: { 2026: 265 } }));
  const rok = v.sdileni.roky.find((r) => r.rok === 2026);
  assert.deepEqual([rok.dny, Math.round(rok.poA), Math.round(rok.poB)], [100, 680000, 150000]);
  assert.deepEqual([v.bez.a.ovz, v.bez.a.celkem, v.se.a.ovz, v.se.a.celkem], [12161, 12274, 11328, 11787]);
  assert.deepEqual([v.bez.b.ovz, v.se.b.ovz, v.bez.b.celkem, v.se.b.celkem], [1949, 2923, 10340, 10340]);
  assert.deepEqual([v.rozdil.a, v.rozdil.b], [-487, 0]);
});

test('12. rok, kdy jeden z manželů nemá žádný výdělek, se nesdílí', () => {
  const a = osoba({ 2025: 600000, 2026: 600000 });
  const b = osoba({ 2025: 0, 2026: 200000 }, { vyloucene: { 2025: 365 } });
  const v = par(a, b);
  assert.deepEqual(v.sdileni.roky.map((r) => [r.rok, r.sdili]), [[2025, false], [2026, true]]);
  assert.equal(v.sdileni.pocetNesdilenych, 1);
  assert.equal(v.sdileni.rady.a.find((r) => r.rok === 2025).vz, 600000);
  assert.equal(v.sdileni.rady.a.find((r) => r.rok === 2026).vz, 400000);
});

test('13. nejnižší procentní výměra', () => {
  // 100 000 Kč v roce 2026, 35 let: OVZ 1 666; základ 1 633; procentní 1 633 × 35 × 1,49 % = 851,6 → 852 → minimum 5 170
  const d = duchod(osoba({ 2026: 100000 }, { let: 35 }), pravidla);
  assert.deepEqual([d.ovz, d.vypoctovyZaklad, d.procentniZVydelku, d.procentni, d.minimum, d.celkem], [1666, 1633, 852, 5170, true, 10340]);
});

test('14. konec manželství ukončí sdílení rokem před ním, rozdělené roky zůstanou', () => {
  const a = osoba({ 2024: 600000, 2025: 600000, 2026: 600000 });
  const b = osoba({ 2024: 200000, 2025: 200000, 2026: 200000 });
  const trva = par(a, b, 2023);
  const rozvod = par(a, b, 2023, 2026);
  assert.deepEqual(trva.sdileni.obdobi, { od: 2024, do: 2026 });
  assert.deepEqual(rozvod.sdileni.obdobi, { od: 2024, do: 2025 });
  assert.deepEqual(rozvod.sdileni.rady.a.filter((r) => r.rok >= 2024).map((r) => r.vz), [400000, 400000, 600000]);
  assert.ok(Math.abs(rozvod.rozdil.a) < Math.abs(trva.rozdil.a));
});

test('15. první přiznaný důchod ukončí sdílení: poslední sdílený rok je rok před ním', () => {
  // A odchází 2027, B až 2030 (narozen 2006 kvůli krátkému období). Sdílí se jen do roku 2026.
  assert.deepEqual(sdileneObdobi({ rokSnatku: 2023, rokKonce: null, rokPriznaniA: 2027, rokPriznaniB: 2030 }), { od: 2024, do: 2026 });
  const a = osoba({ 2025: 600000, 2026: 600000 });
  const b = osoba({ 2025: 200000, 2026: 200000, 2027: 200000, 2028: 200000, 2029: 200000 }, { rokPriznani: 2030 });
  const v = par(a, b, 2023);
  assert.deepEqual(v.sdileni.rady.b.map((r) => Math.round(r.vz)), [400000, 400000, 200000, 200000, 200000]);
  assert.deepEqual([v.bez.b.parametry.zapocet1, v.bez.b.parametry.sazba, v.bez.b.obdobi.do], [95, 1.475, 2029]);
});

test('16. strop výdělku za rok (maximální vyměřovací základ)', () => {
  // 3 000 000 Kč v roce 2025 se započte jen do stropu 2 234 736 Kč: × 1,0565 = 2 360 998,6 → 2 360 999
  // OVZ 39 329; základ 22 277,36 + 16 597 × 0,26 = 26 592,6 → 26 593; procentní 15 850; důchod 21 020
  assert.equal(stropVymerovacihoZakladu(2025, pravidla), 2234736);
  assert.equal(stropVymerovacihoZakladu(2040, pravidla), 2479824);
  assert.equal(stropVymerovacihoZakladu(2000, pravidla), Infinity);
  const d = duchod(osoba({ 2025: 3000000 }), pravidla);
  assert.deepEqual([d.uhrn, d.ovz, d.vypoctovyZaklad, d.celkem], [2360999, 39329, 26593, 21020]);
});

test('17. důchod přiznaný po roce 2034: zápočet 90 % a 1,45 % za rok, částky z roku 2027', () => {
  // Narození 2011, důchod 2035 → rozhodné období 2030–2034 = 365+365+366+365+365 = 1 826 dnů, koeficienty 1 (roky po roce 2025).
  // Výdělky 1 200 000 Kč v letech 2033 a 2034: úhrn 2 400 000; OVZ = 2 400 000 × 30,4167 / 1 826 = 39 978,1 → 39 979
  // základ = 22 732 × 0,90 + (39 979 − 22 732) × 0,26 = 20 458,8 + 4 484,22 = 24 943,02 → 24 944
  // procentní = 24 944 × 40 × 1,45 % = 14 467,52 → 14 468; důchod = 14 468 + 5 170 = 19 638
  const d = duchod({ rada: rada({ 2033: 1200000, 2034: 1200000 }), rokNarozeni: 2011, rokPriznani: 2035, letPojisteni: 40 }, pravidla);
  assert.deepEqual([d.obdobi.od, d.obdobi.do, d.obdobi.dny], [2030, 2034, 1826]);
  assert.deepEqual([d.uhrn, d.ovz, d.vypoctovyZaklad, d.procentni, d.zakladni, d.celkem], [2400000, 39979, 24944, 14468, 5170, 19638]);
  // Mezirok 2031 (zápočet 94 %, 1,47 %): narození 2007 → období 2026–2030 = 1 826 dnů, výdělky 2029 a 2030, OVZ 39 979
  // základ = 22 732 × 0,94 + 17 247 × 0,26 = 21 368,08 + 4 484,22 = 25 852,3 → 25 853
  // procentní = 25 853 × 40 × 1,47 % = 15 201,56 → 15 202; důchod 20 372
  const d31 = duchod({ rada: rada({ 2029: 1200000, 2030: 1200000 }), rokNarozeni: 2007, rokPriznani: 2031, letPojisteni: 40 }, pravidla);
  assert.deepEqual([d31.obdobi.dny, d31.ovz, d31.vypoctovyZaklad, d31.procentni, d31.celkem], [1826, 39979, 25853, 15202, 20372]);
  // Stejné výdělky při přiznání v roce 2027 (příklad 2): důchod 21 296. Pozdější rok přiznání dává méně.
  const d27 = duchod(osoba({ 2025: 1200000, 2026: 1200000 }), pravidla);
  assert.equal(d27.celkem, 21296);
  assert.ok(d.celkem < d31.celkem && d31.celkem < d27.celkem);
});

test('18. příjem pozůstalého: vyšší důchod celý a z nižšího polovina procentní výměry', () => {
  // Důchody z příkladu 2 bez sdílení: A 21 296 (procentní 16 126), B 11 173 (procentní 6 003).
  // Přežije B: vdovská procentní = 16 126 / 2 = 8 063, vdovský důchod 13 233 > vlastní 11 173 → 13 233 + 6 003 / 2 (3 001,5 → 3 002) = 16 235
  // Přežije A: vdovecká procentní = 6 003 / 2 = 3 001,5 → 3 002; vlastní 21 296 je vyšší → 21 296 + 3 002 / 2 = 22 797
  const v = par(osoba({ 2025: 1200000, 2026: 1200000 }), osoba({ 2025: 300000, 2026: 300000 }));
  assert.deepEqual([v.pozustali.b.bez.vdovsky, v.pozustali.b.bez.vlastniVyssi, v.pozustali.b.bez.celkem], [13233, false, 16235]);
  assert.deepEqual([v.pozustali.a.bez.vdovskaProcentni, v.pozustali.a.bez.vlastniVyssi, v.pozustali.a.bez.celkem], [3002, true, 22797]);
  // se sdílením mají oba 18 907 (procentní 13 737): vdovská 6 869, vlastní vyšší → 18 907 + 3 435 = 22 342
  assert.deepEqual([v.pozustali.a.se.celkem, v.pozustali.b.se.celkem], [22342, 22342]);
  // nejnižší procentní výměra vdovského důchodu 2 585 Kč
  assert.equal(pozustaly({ celkem: 10340, procentni: 5170 }, { celkem: 10340, procentni: 5170 }, pravidla).vdovskaProcentni, 2585);
});

test('součet výdělků obou manželů je za sdílené roky před rozdělením i po něm stejný', () => {
  const vvz = pravidla.vvz.roky;
  const roky = Array.from({ length: 35 }, (_, i) => 1992 + i);
  const a = rada(Object.fromEntries(roky.map((r) => [r, Math.round(17.3 * (vvz[r] ?? 51663)) + r])), { 2001: 40, 2015: 200, 2020: 366 });
  const b = rada(Object.fromEntries(roky.map((r) => [r, r % 7 === 0 ? 0 : Math.round(6.1 * (vvz[r] ?? 51663))])), { 1998: 365, 2005: 365, 2010: 17, 2015: 90 });
  const s = sdilej(a, b, { rokSnatku: 1995, rokKonce: null, rokPriznaniA: 2027, rokPriznaniB: 2029 }, pravidla);
  const sdilene = s.roky.filter((r) => r.sdili);
  assert.ok(sdilene.length >= 20 && s.roky.some((r) => !r.sdili));
  for (const r of sdilene) assert.ok(Math.abs((r.poA + r.poB) - (r.vzA + r.vzB)) < 1e-6, `rok ${r.rok}`);
  const soucet = (x, od, d) => x.filter((r) => r.rok >= od && r.rok <= d).reduce((n, r) => n + Math.min(r.vz, stropVymerovacihoZakladu(r.rok, pravidla)), 0);
  assert.ok(Math.abs((soucet(s.a, 1996, 2026) + soucet(s.b, 1996, 2026)) - (soucet(a, 1996, 2026) + soucet(b, 1996, 2026))) < 1e-4);
  // mimo sdílené období se nemění nic
  for (const rok of [1992, 1995]) assert.equal(s.a.find((r) => r.rok === rok).vz, a.find((r) => r.rok === rok).vz);
  // rok s 366 vyloučenými dny (žádný den s výdělkem) se nesdílí
  assert.equal(s.roky.find((r) => r.rok === 2020).sdili, false);
});

test('rychlý odhad a přesný výpočet dávají pro stejnou řadu výdělků stejný výsledek', () => {
  const rychle = { a: { rokNarozeni: 1970, rokPriznani: 2035, rokOd: 1989, mzda: 62000 }, b: { rokNarozeni: 1972, rokPriznani: 2038, rokOd: 1991, mzda: 34000 }, rokSnatku: 1996, rokKonce: null };
  const vr = vstupRychly(rychle, pravidla);
  const zadane = (o) => rychlaRada(o, pravidla).map((r) => ({ rok: r.rok, vz: r.vz, vyloucene: null }));
  const vp = vstupPresny({
    a: { rokNarozeni: 1970, rokPriznani: 2035, letPojisteni: 46, zadane: zadane(rychle.a) },
    b: { rokNarozeni: 1972, rokPriznani: 2038, letPojisteni: 47, zadane: zadane(rychle.b) },
    rokSnatku: 1996, rokKonce: null,
  }, pravidla);
  const x = spocitej(vr, pravidla);
  const y = spocitej(vp, pravidla);
  for (const k of ['a', 'b']) {
    assert.deepEqual([y.bez[k].ovz, y.bez[k].celkem, y.se[k].ovz, y.se[k].celkem], [x.bez[k].ovz, x.bez[k].celkem, x.se[k].ovz, x.se[k].celkem]);
  }
  assert.deepEqual(y.domacnost, x.domacnost);
  assert.deepEqual([x.bez.a.celkem, x.se.a.celkem, x.bez.b.celkem, x.se.b.celkem], [25620, 23615, 21106, 23110]);
});

test('rychlý odhad: stejný podíl průměrné mzdy v každém roce', () => {
  // mzda rovná průměrné mzdě 51 663 Kč → každý rok 12 × úroveň mezd roku; přepočtený výdělek ≈ 12 × 51 663
  const r = rychlaRada({ mzda: 51663, rokOd: 2020, rokPriznani: 2029 }, pravidla);
  assert.deepEqual(r.map((x) => x.rok), [2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028]);
  assert.equal(r.find((x) => x.rok === 2022).vz, 12 * 40638);
  assert.equal(r.find((x) => x.rok === 2027).vz, 12 * 51663);
  // roky před rokem 1986 do řady nepatří (nejsou v rozhodném období)
  assert.equal(rychlaRada({ mzda: 40000, rokOd: 1975, rokPriznani: 2027 }, pravidla)[0].rok, 1986);
});

test('přesný výpočet: roky po posledním zadaném se doplní stejným podílem průměrné mzdy', () => {
  // poslední zadaný rok 2024: 555 336 Kč = 12 × VVZ 2024 (46 278) → podíl 1 → 2025: 12 × 48 900, od 2026: 12 × 51 663
  const r = doplnRadu([{ rok: 2022, vz: 300000, vyloucene: null }, { rok: 2023, vz: null, vyloucene: 365 }, { rok: 2024, vz: 555336, vyloucene: null }, { rok: 2025, vz: null, vyloucene: null }], 2028, pravidla);
  assert.deepEqual(r.map((x) => [x.rok, x.vz, x.vyloucene]), [[2022, 300000, 0], [2023, 0, 365], [2024, 555336, 0], [2025, 586800, 0], [2026, 619956, 0], [2027, 619956, 0]]);
  assert.deepEqual(r.map((x) => Boolean(x.dopocteno)), [false, false, false, true, true, true]);
  assert.deepEqual(doplnRadu([{ rok: 2022, vz: null, vyloucene: null }], 2028, pravidla), []);
});

test('přesný výpočet: poslední zadaný rok s vyloučenými dny nestáhne dopočtené výdělky (revize R-08)', () => {
  // 2022–2024: 480 000 Kč ročně. 2025: 360 000 Kč a 91 vyloučených dnů (nemoc), výdělek tedy patří k 274 dnům, většině roku.
  // Na celý rok: 360 000 × 365 / 274 = 479 562,04 Kč → 479 562,04 / 48 900 = 9,806995 ročních násobků průměrné mzdy
  // 2026 a 2027: 9,806995 × 51 663 = 506 658,8 → 506 659 Kč. (Bez přepočtu na celý rok: 360 000 / 48 900 × 51 663 = 380 341 Kč.)
  const zadane = [2022, 2023, 2024].map((rok) => ({ rok, vz: 480000, vyloucene: null }));
  const r = doplnRadu([...zadane, { rok: 2025, vz: 360000, vyloucene: 91 }], 2028, pravidla);
  assert.deepEqual(r.slice(3).map((x) => [x.rok, x.vz, x.vyloucene, Boolean(x.dopocteno)]), [[2025, 360000, 91, false], [2026, 506659, 0, true], [2027, 506659, 0, true]]);
  assert.deepEqual(vzorDopoctu([...zadane, { rok: 2025, vz: 360000, vyloucene: 91 }], pravidla), { rok: 2025, rocniPodil: (360000 * 365) / 274 / 48900, mesicne: 42222 });
  // celý rok vyloučený a bez výdělku, jiný rok v zadání není: žádný vzor, nic se nedělí nulou
  assert.deepEqual(doplnRadu([{ rok: 2025, vz: 0, vyloucene: 365 }], 2027, pravidla).map((x) => x.vz), [0, 0]);
  assert.equal(vzorDopoctu([{ rok: 2025, vz: 0, vyloucene: 365 }], pravidla), null);
});

test('přesný výpočet: rok, kde je většina dnů vyloučená, není vzorem pro dopočet (revize kolo 2, R-08 c)', () => {
  // 2023: 480 000 Kč. 2024: odměna 60 000 Kč a 350 vyloučených dnů z 366, výdělek patří k 16 dnům.
  // Přepočet roku 2024 na celý rok by dal 60 000 × 366 / 16 = 1 372 500 Kč, tedy přes 114 000 Kč měsíčně. To je nesmysl.
  // Vzorem je proto rok 2023: 480 000 / 43 682 = 10,988508 → 2025: × 48 900 = 537 338 Kč, od 2026: × 51 663 = 567 699 Kč.
  const zadane = [{ rok: 2023, vz: 480000, vyloucene: null }, { rok: 2024, vz: 60000, vyloucene: 350 }];
  const r = doplnRadu(zadane, 2028, pravidla);
  assert.deepEqual(r.map((x) => [x.rok, x.vz, x.vyloucene]), [[2023, 480000, 0], [2024, 60000, 350], [2025, 537338, 0], [2026, 567699, 0], [2027, 567699, 0]]);
  assert.deepEqual(vzorDopoctu(zadane, pravidla), { rok: 2023, rocniPodil: 480000 / 43682, mesicne: 47308 });
  // přesně polovina roku není většina: 2025 má 365 dnů, 183 vyloučených nechá 182 dnů → vzorem zůstává 2023; se 182 vyloučenými (183 dnů) už je vzorem 2025
  assert.equal(vzorDopoctu([...zadane, { rok: 2025, vz: 200000, vyloucene: 183 }], pravidla).rok, 2023);
  assert.equal(vzorDopoctu([...zadane, { rok: 2025, vz: 200000, vyloucene: 182 }], pravidla).rok, 2025);
  // žádný rok s výdělkem nemá většinu dnů bez vyloučených: bere se poslední rok s výdělkem bez přepočtu na celý rok
  assert.deepEqual(vzorDopoctu([{ rok: 2024, vz: 60000, vyloucene: 350 }], pravidla), { rok: 2024, rocniPodil: 60000 / 46278, mesicne: 5582 });
});

test('přesný výpočet: rodičovská v posledních zadaných letech nestáhne dopočet na nulu (revize kolo 2, R-08 a)', () => {
  // 2021 a 2022: 480 000 Kč. 2023–2025: výdělek 0 a celý rok vyloučený. Roky od 2026 jsou prázdné a má je dopočítat nástroj.
  // Před opravou byl vzorem rok 2025 s nulou → nula až do důchodu. Vzorem je rok 2022: 480 000 / 40 638 × 51 663 = 610 222,9 → 610 223 Kč.
  const zadane = [{ rok: 2021, vz: 480000, vyloucene: null }, { rok: 2022, vz: 480000, vyloucene: null }, { rok: 2023, vz: 0, vyloucene: 365 }, { rok: 2024, vz: 0, vyloucene: 366 }, { rok: 2025, vz: 0, vyloucene: 365 }];
  const r = doplnRadu(zadane, 2029, pravidla);
  assert.deepEqual(r.slice(2).map((x) => [x.rok, x.vz, x.vyloucene, Boolean(x.dopocteno)]), [[2023, 0, 365, false], [2024, 0, 366, false], [2025, 0, 365, false], [2026, 610223, 0, true], [2027, 610223, 0, true], [2028, 610223, 0, true]]);
});

test('přesný výpočet: prázdný rok s vyloučenými dny dostane výdělek jen za zbylé dny (revize kolo 2, R-08 b)', () => {
  // 2022: 480 000 Kč. 2023–2025 prázdné a celé vyloučené, 2026 prázdný se 100 vyloučenými dny, 2027 prázdný.
  // Před opravou dostal i celý vyloučený rok plný dopočtený výdělek. Teď: celý rok vyloučený = 0 Kč,
  // 2026: 610 222,94 × 265 / 365 = 443 038,6 → 443 039 Kč, 2027: 610 223 Kč.
  const zadane = [{ rok: 2022, vz: 480000, vyloucene: null }, { rok: 2023, vz: null, vyloucene: 365 }, { rok: 2024, vz: null, vyloucene: 366 }, { rok: 2025, vz: null, vyloucene: 365 }, { rok: 2026, vz: null, vyloucene: 100 }];
  const r = doplnRadu(zadane, 2028, pravidla);
  assert.deepEqual(r.map((x) => [x.rok, x.vz, x.vyloucene]), [[2022, 480000, 0], [2023, 0, 365], [2024, 0, 366], [2025, 0, 365], [2026, 443039, 100], [2027, 610223, 0]]);
});

test('přesný výpočet: příklad z revize (kolo 2, R-08) dá stejný důchod, ať jsou roky po rodičovské vyplněné, nebo prázdné', () => {
  // První 1983, od 2003, 70 000 Kč, odchod 2050. Druhý 1985, od 2007, 40 000 Kč, odchod 2052, rodičovská 2023–2025. Sňatek 2015.
  // Kontrolor: s vyplněnými budoucími roky vyjde druhému 20 993 → 22 745 Kč a prvnímu −1 715 Kč. Totéž musí vyjít s prázdnými.
  const A = { rokNarozeni: 1983, rokOd: 2003, mzda: 70000, rokPriznani: 2050, letPojisteni: 47 };
  const B = { rokNarozeni: 1985, rokOd: 2007, mzda: 40000, rokPriznani: 2052, letPojisteni: 45 };
  const tab = (o) => rychlaRada(o, pravidla).map((r) => ({ rok: r.rok, vz: r.vz, vyloucene: null }));
  const vysledek = (zadaneB) => {
    const v = spocitej(vstupPresny({ a: { ...A, zadane: tab(A) }, b: { ...B, zadane: zadaneB }, rokSnatku: 2015, rokKonce: null }, pravidla), pravidla);
    return [v.bez.b.celkem, v.se.b.celkem, v.rozdil.a];
  };
  const rodicovska = tab(B).map((r) => (r.rok >= 2023 && r.rok <= 2025 ? { ...r, vz: 0, vyloucene: dnuVRoce(r.rok) } : r));
  assert.deepEqual(vysledek(rodicovska), [20993, 22745, -1715]);
  // a) roky od 2026 prázdné (před opravou 13 517 → 14 887 Kč)
  assert.deepEqual(vysledek(rodicovska.map((r) => (r.rok >= 2026 ? { ...r, vz: null } : r))), [20993, 22745, -1715]);
  // b) prázdné i roky 2023–2025, vyloučené dny zůstaly (před opravou 21 445 → 23 197 Kč)
  assert.deepEqual(vysledek(rodicovska.map((r) => (r.rok >= 2023 ? { ...r, vz: null } : r))), [20993, 22745, -1715]);
  // c) 2023: 480 000 Kč, 2024: 60 000 Kč a 350 vyloučených dnů, dál prázdné. Před opravou 29 585 → 27 401 Kč a první +2 236 Kč:
  // směr sdílení se otočil. Teď první sdílením dál ztrácí a druhý získává.
  const c = vysledek(tab(B).map((r) => (r.rok === 2023 ? { ...r, vz: 480000 } : r.rok === 2024 ? { ...r, vz: 60000, vyloucene: 350 } : r.rok > 2024 ? { ...r, vz: null } : r)));
  assert.deepEqual(c, [21764, 23201, -1471]);
});

test('důchodový věk podle § 32 a přílohy č. 1', () => {
  assert.equal(duchodovyVek(1965, 'muz', pravidla), 65 * 12);
  assert.equal(duchodovyVek(1965, 'zena2', pravidla), 64 * 12 + 8);
  assert.equal(duchodovyVek(1965, 'zena5', pravidla), 61 * 12 + 8);
  assert.equal(duchodovyVek(1972, 'zena0', pravidla), 65 * 12 + 7);
  assert.equal(duchodovyVek(1973, 'zena5', pravidla), 65 * 12 + 8);
  assert.equal(duchodovyVek(1974, 'muz', pravidla), 65 * 12 + 9); // 65 let 8 měsíců + 1 měsíc
  assert.equal(duchodovyVek(1988, 'zena3', pravidla), 65 * 12 + 8 + 15); // 66 let 11 měsíců
  assert.equal(duchodovyVek(1989, 'muz', pravidla), 67 * 12);
  assert.equal(duchodovyVek(2000, 'zena1', pravidla), 67 * 12);
  assert.deepEqual(rokDuchodovehoVeku(1970, 'muz', pravidla), { mesicu: 785, let: 65, mesice: 5, rokOd: 2035, rokDo: 2036, rok: 2035 });
  assert.equal(rokDuchodovehoVeku(1972, 'zena2', pravidla).rok, 2038);
  assert.equal(rokDuchodovehoVeku(1965, 'muz', pravidla).rokDo, 2030);
  assert.equal(Object.keys(pravidla.duchodovyVek.tabulkaMesicu).length, 38);
});

test('rozhodné období a dny', () => {
  assert.equal(zacatekObdobi(1962, pravidla), 1986);
  assert.equal(zacatekObdobi(1970, pravidla), 1989);
  assert.deepEqual([dnuVRoce(2024), dnuVRoce(2025), dnuVRoce(2000), dnuVRoce(2100)], [366, 365, 366, 365]);
  const d = duchod(osoba({ 2026: 100000 }), pravidla);
  assert.deepEqual([d.obdobi.od, d.obdobi.do, d.obdobi.dny], [2022, 2026, 1826]);
});
