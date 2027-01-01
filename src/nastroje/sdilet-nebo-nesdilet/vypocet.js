// Sdílet, nebo nesdílet? – čistý výpočet bez přístupu ke stránce.
// Všechny částky, sazby a hranice přicházejí v parametru `pravidla` (rules.json). Postup podle
// zákona č. 155/1995 Sb. ve znění od 1. 1. 2027: § 15 až 18 (výpočet z výdělků), § 18a (sdílení),
// § 33 a 34 (výše důchodu), § 51 a 59 (pozůstalí). Podrobně v docs/zdroje/32-zdroje.md.

/** Zaokrouhlení na celé koruny nahoru (§ 16 odst. 8, § 54 odst. 3) bez chyb plovoucí čárky. */
export const nahoru = (x) => Math.ceil(Math.round(x * 1e6) / 1e6);
const na4 = (x) => Math.round(x * 1e4) / 1e4;

export const dnuVRoce = (rok) => ((rok % 4 === 0 && rok % 100 !== 0) || rok % 400 === 0 ? 366 : 365);

/** Poslední vyhlášené parametry (redukční hranice, průměrná mzda, základní výměra). */
export function zaklad(pravidla) {
  return pravidla.parametryRoku[pravidla.zakladniRok];
}

/** Hodnota podle roku přiznání: zákon ji stanoví dopředu po letech a „poté“ natrvalo. */
function podleRoku(tabulka, rok) {
  return tabulka.roky[rok] ?? tabulka.pote;
}

/**
 * Parametry pro důchod přiznaný v daném roce. Procento zápočtu a sazbu za rok pojištění bere
 * z roku přiznání (zákon je zná dopředu), částky v korunách z posledního vyhlášeného roku.
 */
export function parametryPriznani(rokPriznani, pravidla) {
  const z = zaklad(pravidla);
  const v = pravidla.vypocet;
  return {
    rokPriznani,
    zapocet1: podleRoku(v.zapocetPrvniPasmo, rokPriznani),
    zapocet2: v.zapocetDruhePasmo,
    sazba: podleRoku(v.sazbaZaRok, rokPriznani),
    hranice1: z.redukcniHranice1,
    hranice2: z.redukcniHranice2,
    zakladniVymera: z.zakladniVymera,
    nejnizsiProcentni: z.nejnizsiProcentniStarobni,
    castkyPotvrzene: rokPriznani === pravidla.zakladniRok,
  };
}

/**
 * Úroveň mezd v roce: všeobecný vyměřovací základ, pokud je vyhlášený. Pro pozdější roky
 * průměrná mzda podle § 15 odst. 5 z posledního vyhlášeného roku („dnešní ceny“).
 */
export function urovenMezd(rok, pravidla) {
  const z = zaklad(pravidla);
  if (rok <= z.rokVvz) return pravidla.vvz.roky[rok] ?? null;
  return z.prumernaMzda;
}

/**
 * Koeficient nárůstu všeobecného vyměřovacího základu (§ 17 odst. 1): čtyři desetinná místa,
 * nejméně 1. Pro roky po posledním vyhlášeném základu je 1 (výdělky jsou v dnešních cenách).
 */
export function koeficient(rok, pravidla) {
  const z = zaklad(pravidla);
  if (rok > z.rokVvz) return 1;
  const vvz = pravidla.vvz.roky[rok];
  if (!vvz) return 1;
  return Math.max(1, na4((z.vvz * z.prepocitaciKoeficient) / vvz));
}

/** Nejvyšší výdělek, který se za rok započítá (§ 16 odst. 2). Před rokem 2008 strop nebyl. */
export function stropVymerovacihoZakladu(rok, pravidla) {
  const roky = pravidla.maximalniVymerovaciZaklad.roky;
  if (roky[rok]) return roky[rok];
  const posledni = Math.max(...Object.keys(roky).map(Number));
  return rok > posledni ? roky[posledni] : Infinity;
}

/** Důchodový věk v měsících (§ 32 a příloha č. 1). */
export function duchodovyVek(rokNarozeni, sloupec, pravidla) {
  const d = pravidla.duchodovyVek;
  if (rokNarozeni <= d.tabulkaDoRoku) {
    const radek = d.tabulkaMesicu[rokNarozeni];
    if (!radek) return null;
    const i = Math.max(0, d.sloupce.findIndex((s) => s.id === sloupec));
    return radek[i];
  }
  if (rokNarozeni <= d.prechod.doRoku) return d.prechod.zakladMesicu + d.prechod.mesicZaRok * (rokNarozeni - d.prechod.odecistRok);
  return d.pote.mesicu;
}

/**
 * Rok dosažení důchodového věku. Známe jen rok narození, takže vrací rozpětí (narozeni v lednu
 * až v prosinci) a jako odhad rok pro narození uprostřed roku.
 */
export function rokDuchodovehoVeku(rokNarozeni, sloupec, pravidla) {
  const mesicu = duchodovyVek(rokNarozeni, sloupec, pravidla);
  if (mesicu === null) return null;
  const let_ = Math.floor(mesicu / 12);
  const zbytek = mesicu % 12;
  const rokOd = rokNarozeni + let_;
  const rokDo = rokNarozeni + let_ + (zbytek > 0 ? 1 : 0);
  return { mesicu, let: let_, mesice: zbytek, rokOd, rokDo, rok: zbytek >= 6 ? rokDo : rokOd };
}

/** První rok rozhodného období (§ 18 odst. 1 a 4). */
export function zacatekObdobi(rokNarozeni, pravidla) {
  const v = pravidla.vypocet;
  return Math.max(v.prvniRokObdobi, rokNarozeni + v.vekZacatkuObdobi + 1);
}

/**
 * Rychlý odhad: stejný podíl průměrné mzdy v každém roce kariéry.
 * @returns {{rok:number, vz:number, vyloucene:number}[]} roční vyměřovací základy od rokOd do roku před odchodem
 */
export function rychlaRada({ mzda, rokOd, rokPriznani }, pravidla) {
  const podil = mzda / zaklad(pravidla).prumernaMzda;
  const rada = [];
  for (let rok = rokOd; rok < rokPriznani; rok += 1) {
    const uroven = urovenMezd(rok, pravidla);
    if (uroven === null) continue; // před rokem 1986 řadu nemáme a do výpočtu stejně nevstupuje
    rada.push({ rok, vz: Math.round(podil * 12 * uroven), vyloucene: 0 });
  }
  return rada;
}

/**
 * Rok, podle kterého se dopočítávají roky po posledním zadaném: poslední rok s výdělkem, ve kterém
 * většina dnů není vyloučená. Rok rodičovské nebo dlouhé nemoci se jako vzor nehodí: nulový výdělek
 * by stáhl dopočet na nulu a pár dnů s výdělkem by po přepočtu na celý rok dalo nesmyslně vysokou mzdu.
 * Výdělek vzoru se přepočítá na celý rok podle dnů bez vyloučených dob.
 * Když takový rok v zadání není, vezme se poslední rok s výdělkem tak, jak je, bez přepočtu.
 * @param {{rok:number, vz:number|null, vyloucene:number|null}[]} zadane
 * @returns {{rok:number, rocniPodil:number, mesicne:number}|null} rocniPodil = roční výdělek v násobcích měsíční průměrné mzdy
 */
export function vzorDopoctu(zadane, pravidla) {
  const sVydelkem = zadane.filter((r) => r.vz > 0);
  const bezVyloucenych = (r) => dnuVRoce(r.rok) - Math.min(dnuVRoce(r.rok), r.vyloucene ?? 0);
  const vetsinaRoku = sVydelkem.filter((r) => bezVyloucenych(r) > dnuVRoce(r.rok) * pravidla.limity.dopocetMinPodilRoku);
  const posledni = (roky) => roky.reduce((x, r) => (r.rok > x.rok ? r : x));
  if (!sVydelkem.length) return null;
  const vzor = posledni(vetsinaRoku.length ? vetsinaRoku : sVydelkem);
  const celorocne = vetsinaRoku.length ? (vzor.vz * dnuVRoce(vzor.rok)) / bezVyloucenych(vzor) : vzor.vz;
  const rocniPodil = celorocne / urovenMezd(vzor.rok, pravidla);
  return { rok: vzor.rok, rocniPodil, mesicne: Math.round((rocniPodil * zaklad(pravidla).prumernaMzda) / 12) };
}

/**
 * Přesný výpočet: doplní roky po posledním zadaném roce stejným podílem průměrné mzdy, jaký má
 * rok vybraný ve vzorDopoctu(). Má-li dopočítávaný rok zadané vyloučené dny, dostane výdělek jen
 * za zbylé dny (celý rok vyloučený = žádný výdělek).
 * Prázdný rok před posledním zadaným rokem znamená rok bez výdělku.
 * @param {{rok:number, vz:number|null, vyloucene:number|null}[]} zadane
 */
export function doplnRadu(zadane, rokPriznani, pravidla) {
  const podle = new Map(zadane.map((r) => [r.rok, r]));
  const sVydelkem = zadane.filter((r) => r.vz !== null && r.vz !== undefined).map((r) => r.rok);
  if (!sVydelkem.length) return [];
  const prvni = Math.min(...zadane.map((r) => r.rok));
  const posledni = Math.max(...sVydelkem);
  const rocniPodil = vzorDopoctu(zadane, pravidla)?.rocniPodil ?? 0;
  const rada = [];
  for (let rok = prvni; rok < rokPriznani; rok += 1) {
    const r = podle.get(rok);
    if (rok <= posledni) { rada.push({ rok, vz: r?.vz ?? 0, vyloucene: r?.vyloucene ?? 0 }); continue; }
    const dny = dnuVRoce(rok);
    const vyloucene = Math.min(dny, r?.vyloucene ?? 0);
    rada.push({ rok, vz: Math.round(rocniPodil * urovenMezd(rok, pravidla) * ((dny - vyloucene) / dny)), vyloucene: r?.vyloucene ?? 0, dopocteno: true });
  }
  return rada;
}

/** Roky, za které se podle § 18a odst. 4 sdílí: od roku po sňatku do roku před prvním důchodem nebo koncem manželství. */
export function sdileneObdobi({ rokSnatku, rokKonce, rokPriznaniA, rokPriznaniB }) {
  const od = rokSnatku + 1;
  const konec = Math.min(rokPriznaniA, rokPriznaniB, rokKonce ?? Infinity);
  return { od, do: konec - 1 };
}

/**
 * Rozdělí výdělky manželů podle § 18a. Vrací nové řady a přehled po letech.
 * Součet výdělků obou manželů se v žádném roce nemění.
 */
export function sdilej(radaA, radaB, manzelstvi, pravidla) {
  const obdobi = sdileneObdobi(manzelstvi);
  const mapaA = new Map(radaA.map((r) => [r.rok, r]));
  const mapaB = new Map(radaB.map((r) => [r.rok, r]));
  const novaA = new Map(radaA.map((r) => [r.rok, { ...r }]));
  const novaB = new Map(radaB.map((r) => [r.rok, { ...r }]));
  const roky = [];
  for (let rok = obdobi.od; rok <= obdobi.do; rok += 1) {
    const a = mapaA.get(rok);
    const b = mapaB.get(rok);
    const vzA = Math.min(a?.vz ?? 0, stropVymerovacihoZakladu(rok, pravidla));
    const vzB = Math.min(b?.vz ?? 0, stropVymerovacihoZakladu(rok, pravidla));
    const dnyA = dnuVRoce(rok) - (a?.vyloucene ?? 0);
    const dnyB = dnuVRoce(rok) - (b?.vyloucene ?? 0);
    if (!(vzA > 0 && vzB > 0 && dnyA > 0 && dnyB > 0)) {
      roky.push({ rok, sdili: false, vzA, vzB });
      continue;
    }
    const dny = Math.min(dnyA, dnyB);
    const denniA = vzA / dnyA;
    const denniB = vzB / dnyB;
    const sdilenyDenni = (denniA + denniB) * pravidla.sdileni.dnyPodil;
    const poA = vzA + dny * (sdilenyDenni - denniA);
    const poB = vzB + dny * (sdilenyDenni - denniB);
    novaA.set(rok, { ...a, vz: poA });
    novaB.set(rok, { ...b, vz: poB });
    roky.push({ rok, sdili: true, dny, vzA, vzB, poA, poB });
  }
  const serad = (m) => [...m.values()].sort((x, y) => x.rok - y.rok);
  return { a: serad(novaA), b: serad(novaB), obdobi, roky };
}

/**
 * Starobní důchod z řady ročních výdělků.
 * @param {{rada:{rok:number,vz:number,vyloucene?:number}[], rokNarozeni:number, rokPriznani:number, letPojisteni:number}} osoba
 */
export function duchod({ rada, rokNarozeni, rokPriznani, letPojisteni }, pravidla) {
  const p = parametryPriznani(rokPriznani, pravidla);
  const v = pravidla.vypocet;
  const od = zacatekObdobi(rokNarozeni, pravidla);
  const podle = new Map(rada.map((r) => [r.rok, r]));
  let uhrn = 0;
  let dny = 0;
  let vyloucene = 0;
  for (let rok = od; rok < rokPriznani; rok += 1) {
    const r = podle.get(rok);
    const celkem = dnuVRoce(rok);
    dny += celkem;
    vyloucene += Math.min(celkem, Math.max(0, r?.vyloucene ?? 0));
    const vz = Math.min(r?.vz ?? 0, stropVymerovacihoZakladu(rok, pravidla));
    if (vz > 0) uhrn += nahoru(vz * koeficient(rok, pravidla));
  }
  const delitel = dny - vyloucene;
  const ovz = delitel > 0 ? nahoru((uhrn * v.koeficientMesic) / delitel) : 0;
  const doPrvni = Math.min(ovz, p.hranice1);
  const doDruhe = Math.max(0, Math.min(ovz, p.hranice2) - p.hranice1);
  const vypoctovyZaklad = nahoru((doPrvni * p.zapocet1 + doDruhe * p.zapocet2) / 100);
  const procentniZVydelku = nahoru((vypoctovyZaklad * letPojisteni * p.sazba) / 100);
  const procentni = Math.max(procentniZVydelku, p.nejnizsiProcentni);
  const pasmo = ovz <= p.hranice1 ? 'prvni' : ovz <= p.hranice2 ? 'druhe' : 'nad';
  return {
    parametry: p,
    obdobi: { od, do: rokPriznani - 1, dny, vyloucene },
    uhrn, ovz, vypoctovyZaklad, pasmo,
    letPojisteni,
    procentniZVydelku,
    procentni,
    minimum: procentni > procentniZVydelku,
    zakladni: p.zakladniVymera,
    celkem: p.zakladniVymera + procentni,
  };
}

/**
 * Příjem pozůstalého, když oba už starobní důchod pobírali (§ 51 odst. 2, § 59 odst. 1):
 * vyšší z obou důchodů celý a z nižšího polovina procentní výměry.
 */
export function pozustaly(vlastni, zemrely, pravidla) {
  const z = zaklad(pravidla);
  const vdovskaProcentni = Math.max(nahoru((zemrely.procentni * pravidla.pozustali.podilProcentniVymery) / 100), z.nejnizsiProcentniVdovsky);
  const vdovsky = z.zakladniVymera + vdovskaProcentni;
  const podil = pravidla.pozustali.soubehPodil / 100;
  const vlastniVyssi = vlastni.celkem >= vdovsky;
  const celkem = vlastniVyssi ? vlastni.celkem + nahoru(vdovskaProcentni * podil) : vdovsky + nahoru(vlastni.procentni * podil);
  return { vdovsky, vdovskaProcentni, vlastniVyssi, celkem };
}

/**
 * Celý výpočet pro oba manžele. Rychlý odhad i přesný výpočet sem posílají stejnou strukturu.
 * @param {{a:object, b:object, rokSnatku:number, rokKonce:number|null}} vstup
 *   a, b: { rada, rokNarozeni, rokPriznani, letPojisteni }
 */
export function spocitej(vstup, pravidla) {
  const { a, b } = vstup;
  const manzelstvi = { rokSnatku: vstup.rokSnatku, rokKonce: vstup.rokKonce ?? null, rokPriznaniA: a.rokPriznani, rokPriznaniB: b.rokPriznani };
  const s = sdilej(a.rada, b.rada, manzelstvi, pravidla);
  const bez = { a: duchod(a, pravidla), b: duchod(b, pravidla) };
  const se = { a: duchod({ ...a, rada: s.a }, pravidla), b: duchod({ ...b, rada: s.b }, pravidla) };
  const rozdil = { a: se.a.celkem - bez.a.celkem, b: se.b.celkem - bez.b.celkem };
  const mesic = rozdil.a + rozdil.b;
  const sdilene = s.roky.filter((r) => r.sdili);
  return {
    vstup,
    bez, se, rozdil,
    domacnost: { bez: bez.a.celkem + bez.b.celkem, se: se.a.celkem + se.b.celkem, mesic, rok: mesic * 12 },
    sdileni: {
      obdobi: s.obdobi,
      roky: s.roky,
      pocetSdilenych: sdilene.length,
      pocetNesdilenych: s.roky.length - sdilene.length,
      presunA: sdilene.reduce((x, r) => x + (r.poA - r.vzA), 0),
      rady: { a: s.a, b: s.b },
    },
    pozustali: {
      // klíč = kdo přežije
      a: { bez: pozustaly(bez.a, bez.b, pravidla), se: pozustaly(se.a, se.b, pravidla) },
      b: { bez: pozustaly(bez.b, bez.a, pravidla), se: pozustaly(se.b, se.a, pravidla) },
    },
  };
}

/** Vstup rychlého odhadu → společná struktura. Doba pojištění = roky od začátku práce do odchodu. */
export function vstupRychly({ a, b, rokSnatku, rokKonce }, pravidla) {
  const osoba = (o) => ({
    rokNarozeni: o.rokNarozeni,
    rokPriznani: o.rokPriznani,
    letPojisteni: Math.max(0, o.rokPriznani - o.rokOd),
    rada: rychlaRada(o, pravidla),
  });
  return { a: osoba(a), b: osoba(b), rokSnatku, rokKonce: rokKonce ?? null };
}

/** Vstup přesného výpočtu → společná struktura. */
export function vstupPresny({ a, b, rokSnatku, rokKonce }, pravidla) {
  const osoba = (o) => ({
    rokNarozeni: o.rokNarozeni,
    rokPriznani: o.rokPriznani,
    letPojisteni: o.letPojisteni,
    rada: doplnRadu(o.zadane, o.rokPriznani, pravidla),
  });
  return { a: osoba(a), b: osoba(b), rokSnatku, rokKonce: rokKonce ?? null };
}
