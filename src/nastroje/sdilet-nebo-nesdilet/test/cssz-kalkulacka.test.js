// Srovnání důchodu bez sdílení s úřední Důchodovou kalkulačkou ČSSZ (soubor pro Excel
// Duchodova_kalkulacka_261021.xls, uložený 10. 11. 2026, https://www.cssz.gov.cz/web/cz/duchodova-kalkulacka).
// Očekávané hodnoty jsou opsané z listu „Důchodová a věková kalkulačka“ (L58–L60) a z listu
// „Základní varianta – podrobnosti“ (W8 úhrn, W14 osobní vyměřovací základ, W16 výpočtový základ)
// po zadání stejných vstupů 1. 1. 2027. Datum přiznání je vždy v roce 2027 těsně po dosažení
// důchodového věku (bez přesluhování). Postup srovnání je popsaný v docs/zpravy/32-zprava.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { duchod, dnuVRoce } from '../vypocet.js';

const pravidla = JSON.parse(fs.readFileSync(new URL('../rules.json', import.meta.url), 'utf8'));
const vvz = pravidla.vvz.roky;
const rada = (f) => Array.from({ length: 41 }, (_, i) => 1986 + i).map((rok) => ({ rok, vyloucene: 0, ...f(rok) }));

const PRIPADY = [
  { nazev: 'průměrný výdělek 1986–2026 (12 × všeobecný vyměřovací základ, 2026: 600 000 Kč), 44 let', rokNarozeni: 1962, let: 44,
    rada: rada((r) => ({ vz: r <= 2025 ? 12 * vvz[r] : 600000 })),
    cssz: { uhrn: 25398253, ovz: 51589, vypoctovy: 29781, procentni: 19525, zakladni: 5170, celkem: 24695 } },
  { nazev: '40 % průměru, 3 × 120 vyloučených dnů, 38 let', rokNarozeni: 1962, let: 38,
    rada: rada((r) => ({ vz: r <= 2025 ? Math.round(4.8 * vvz[r]) : 250000, vyloucene: [1995, 2003, 2010].includes(r) ? 120 : 0 })),
    cssz: { uhrn: 10169328, ovz: 21165, vypoctovy: 20742, procentni: 11745, zakladni: 5170, celkem: 16915 } },
  { nazev: 'pětinásobek průměru (nad stropem výdělku i nad druhou redukční hranicí), 45 let', rokNarozeni: 1962, let: 45,
    rada: rada((r) => ({ vz: r <= 2025 ? 60 * vvz[r] : 3200000 })),
    // Výpočtový základ: ČSSZ 70 098, my 70 097. Kalkulačka zaokrouhluje nahoru už 98 % z první hranice
    // (22 277,36 → 22 278) a pak ještě součet; zákon (§ 16 odst. 8) zaokrouhluje jen výsledný výpočtový základ.
    cssz: { uhrn: 114600441, ovz: 232773, vypoctovy: 70098, procentni: 47001, zakladni: 5170, celkem: 52171 }, rozdilVypoctovy: 1 },
  { nazev: 'žena 1963, 3 roky bez výdělku celé vyloučené, 36 let', rokNarozeni: 1963, let: 36,
    rada: rada((r) => ([1990, 1991, 1992].includes(r) ? { vz: 0, vyloucene: dnuVRoce(r) } : { vz: r <= 2025 ? Math.round(9 * vvz[r]) : 420000 })),
    cssz: { uhrn: 17623793, ovz: 38624, vypoctovy: 26410, procentni: 14167, zakladni: 5170, celkem: 19337 } },
  { nazev: 'výdělek těsně pod první redukční hranicí, 40 let', rokNarozeni: 1962, let: 40,
    rada: rada((r) => ({ vz: r <= 2025 ? Math.round(5.28 * vvz[r]) : 272784 })),
    cssz: { uhrn: 11184032, ovz: 22717, vypoctovy: 22263, procentni: 13269, zakladni: 5170, celkem: 18439 } },
];

for (const p of PRIPADY) {
  test(`ČSSZ kalkulačka: ${p.nazev}`, () => {
    const d = duchod({ rada: p.rada, rokNarozeni: p.rokNarozeni, rokPriznani: 2027, letPojisteni: p.let }, pravidla);
    assert.equal(d.uhrn, p.cssz.uhrn);
    assert.equal(d.ovz, p.cssz.ovz);
    assert.equal(p.cssz.vypoctovy - d.vypoctovyZaklad, p.rozdilVypoctovy ?? 0);
    assert.equal(d.procentni, p.cssz.procentni);
    assert.equal(d.zakladni, p.cssz.zakladni);
    assert.equal(d.celkem, p.cssz.celkem);
  });
}

test('řada všeobecných vyměřovacích základů: 40 let bez mezer, poslední rok sedí s nařízením vlády', () => {
  const roky = Object.keys(vvz).map(Number);
  assert.deepEqual([roky[0], roky.at(-1), roky.length], [1986, 2025, 40]);
  assert.equal(vvz[2025], pravidla.parametryRoku[2027].vvz);
  for (let i = 1; i < roky.length; i += 1) assert.ok(vvz[roky[i]] >= vvz[roky[i - 1]], `rok ${roky[i]}`); // § 17 odst. 2: nesmí klesnout
});

// Křížová kontrola se zveřejněnými modelovými příklady (Banky.cz, 7. 12. 2026, „Sdílení výdělků manželů pro
// důchod od 2027“, https://www.banky.cz/clanky/sdileni-vydelku-manzelu-pro-duchod-od-2027-komu-se-vyplati/).
// Není to primární zdroj, slouží jen jako vodítko. Článek uvádí dnešní hrubé mzdy, 40 let pojištění u obou,
// délku manželství a důchod přiznaný v roce 2027. Za osobní vyměřovací základ bere přímo průměr mezd.
// My jdeme přes roční výdělky a dny (30,4167 × 12 / 365,25 = 0,99932) a koeficienty na 4 desetinná místa,
// proto vychází důchody o 3 až 12 Kč nižší (nejvýš o 0,04 %).
test('modelové příklady Banky.cz vycházejí s odchylkou do 12 Kč', async () => {
  const { spocitej, urovenMezd } = await import('../vypocet.js');
  const pm = pravidla.parametryRoku[2027].prumernaMzda;
  const roky = (mzda) => Array.from({ length: 40 }, (_, i) => 1987 + i).map((rok) => ({ rok, vyloucene: 0, vz: Math.round(12 * mzda(rok) * urovenMezd(rok, pravidla) / pm) }));
  const par = (mzdaA, mzdaB, letManzelstvi) => {
    const osoba = (mzda) => ({ rada: roky(mzda), rokNarozeni: 1968, rokPriznani: 2027, letPojisteni: 40 }); // období 1987–2026 = 40 let
    const v = spocitej({ a: osoba(mzdaA), b: osoba(mzdaB), rokSnatku: 2026 - letManzelstvi, rokKonce: null }, pravidla);
    assert.equal(v.sdileni.pocetSdilenych, letManzelstvi);
    return [v.bez.a.celkem, v.bez.b.celkem, v.se.a.celkem, v.se.b.celkem];
  };
  const PRIKLADY = [
    // Petr 60 000; Jana 45 000 před svatbou a 25 000 potom; 25 let manželství
    [par(() => 60000, (r) => (r <= 2001 ? 45000 : 25000), 25), [24223, 19961, 22528, 21656]],
    // Martin 120 000; Eva 30 000; 30 let manželství
    [par(() => 120000, () => 30000, 30), [33520, 19574, 28291, 24804]],
    // Pavel 50 000; Lenka 35 000 (10 let před svatbou) a 15 000 (30 let)
    [par(() => 50000, (r) => (r <= 1996 ? 35000 : 15000), 30), [22673, 16852, 20639, 20058]],
  ];
  for (const [nase, banky] of PRIKLADY) {
    nase.forEach((castka, i) => assert.ok(banky[i] - castka >= 0 && banky[i] - castka <= 12, `${castka} × ${banky[i]}`));
  }
  assert.deepEqual(PRIKLADY.map(([n]) => n), [[24217, 19958, 22523, 21652], [33508, 19571, 28282, 24797], [22668, 16845, 20636, 20055]]);
});
