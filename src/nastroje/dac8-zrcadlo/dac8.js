// DAC8 zrcadlo – roční souhrny, jaké o uživateli pošle burza finanční správě (čisté funkce, bez DOM).
// Výčet údajů je v rules.json (hlaseni.kategorie) podle návrhu § 15zf odst. 1 písm. h) zákona
// č. 164/2013 Sb. (sněmovní tisk 98). Burza hlásí jen roční úhrny za každý druh kryptoaktiva,
// ne jednotlivé obchody. Tady se jen sčítá: žádná částka se nedopočítává z cizích zdrojů.
import { jeFiat } from '../../js/vypisy/transakce.js';

/** Kategorie souhrnu (klíče odpovídají rules.hlaseni.kategorie[].id). */
export const KATEGORIE = Object.freeze(['nakupFiat', 'prodejFiat', 'nakupSmena', 'prodejSmena', 'prevodDovnitr', 'prevodVen']);

const prazdna = () => ({ pocet: 0, jednotky: 0, hodnotaKc: 0, bezHodnoty: 0, seStablecoinem: 0, meny: {} });
const prazdneAktivum = (aktivum) => Object.fromEntries([['aktivum', aktivum], ...KATEGORIE.map((k) => [k, prazdna()])]);

function pricti(bunka, { jednotky, hodnotaKc, mena, castka, stablecoin = false }) {
  bunka.pocet += 1;
  bunka.jednotky += jednotky;
  if (stablecoin) bunka.seStablecoinem += 1;
  if (hodnotaKc == null) bunka.bezHodnoty += 1; else bunka.hodnotaKc += hodnotaKc;
  if (mena && castka != null) bunka.meny[mena] = (bunka.meny[mena] || 0) + castka;
}

/**
 * @param {Array} ocenene – oceněné transakce (jadro.js → spocitej().ocenene)
 * @param {{ stablecoiny?: Set<string> }} [volby] stablecoiny – tokeny, které burza může brát jako elektronické peníze
 * @returns {{ roky: Array<{ rok, platformy: Array<{ platforma, aktiva: Array, soucet: object }>, soucet: object }>,
 *            mimo: { cennePapiry: number, bezneMeny: number, poplatky: number, dividendy: number }, zapocteno: number }}
 *   Každá buňka: { pocet, jednotky, hodnotaKc, bezHodnoty, seStablecoinem, meny }.
 *   hodnotaKc – součet hodnot, které známe; bezHodnoty – kolik transakcí hodnotu nemá (není v součtu);
 *   seStablecoinem – u směn: kolik z nich mělo na druhé straně stablecoin (může se hlásit jako obchod za měnu);
 *   meny – částky v měně, ve které se platilo (burza hlásí v ní, ne v korunách).
 */
export function souhrnDac8(ocenene, { stablecoiny = new Set() } = {}) {
  const strom = new Map(); // rok → platforma → aktivum → kategorie
  const mimo = { cennePapiry: 0, bezneMeny: 0, poplatky: 0, dividendy: 0 };
  let zapocteno = 0;
  const bunka = (rok, platforma, aktivum, kategorie) => {
    if (!strom.has(rok)) strom.set(rok, new Map());
    const p = strom.get(rok);
    if (!p.has(platforma)) p.set(platforma, new Map());
    const a = p.get(platforma);
    if (!a.has(aktivum)) a.set(aktivum, prazdneAktivum(aktivum));
    return a.get(aktivum)[kategorie];
  };
  for (const t of ocenene) {
    if (t.druh !== 'kryptoaktivum') { mimo.cennePapiry += 1; continue; }
    if (t.typ === 'dividenda') { mimo.dividendy += 1; continue; }
    if (jeFiat(t.aktivum)) { mimo.bezneMeny += 1; continue; }
    if (t.typ === 'poplatek') { mimo.poplatky += 1; continue; }
    const rok = Number(t.datum.slice(0, 4));
    const b = (aktivum, kategorie) => bunka(rok, t.platforma, aktivum, kategorie);
    zapocteno += 1;
    switch (t.typ) {
      case 'nakup':
        pricti(b(t.aktivum, 'nakupFiat'), { jednotky: t.mnozstvi, hodnotaKc: t.hodnotaKc, mena: t.mena, castka: t.protihodnota });
        break;
      case 'prodej':
        pricti(b(t.aktivum, 'prodejFiat'), { jednotky: t.mnozstvi, hodnotaKc: t.hodnotaKc, mena: t.mena, castka: t.protihodnota });
        break;
      case 'smena':
        // Směna krypto za krypto se vykáže u obou aktiv: u odevzdaného jako prodej, u získaného jako nabytí.
        pricti(b(t.aktivum, 'prodejSmena'), { jednotky: t.mnozstvi, hodnotaKc: t.hodnotaKc, stablecoin: stablecoiny.has(t.mena) });
        pricti(b(t.mena, 'nakupSmena'), { jednotky: t.protihodnota, hodnotaKc: t.hodnotaKc, stablecoin: stablecoiny.has(t.aktivum) });
        break;
      case 'vklad':
      case 'odmena':
        pricti(b(t.aktivum, 'prevodDovnitr'), { jednotky: t.mnozstvi, hodnotaKc: null });
        break;
      case 'vyber':
      case 'prevod-ven':
        pricti(b(t.aktivum, 'prevodVen'), { jednotky: t.mnozstvi, hodnotaKc: null });
        break;
      default:
        zapocteno -= 1;
    }
  }
  const secti = (radky) => {
    const s = Object.fromEntries(KATEGORIE.map((k) => [k, { pocet: 0, hodnotaKc: 0, bezHodnoty: 0 }]));
    for (const r of radky) for (const k of KATEGORIE) { s[k].pocet += r[k].pocet; s[k].hodnotaKc += r[k].hodnotaKc; s[k].bezHodnoty += r[k].bezHodnoty; }
    return s;
  };
  const roky = [...strom.keys()].sort((a, b) => b - a).map((rok) => {
    const platformy = [...strom.get(rok).keys()].sort((a, b) => a.localeCompare(b, 'cs')).map((platforma) => {
      const aktiva = [...strom.get(rok).get(platforma).values()].sort((a, b) => a.aktivum.localeCompare(b.aktivum));
      return { platforma, aktiva, soucet: secti(aktiva) };
    });
    return { rok, platformy, soucet: secti(platformy.map((p) => p.soucet)) };
  });
  return { roky, mimo, zapocteno };
}

/** Jen roky, za které se podle stavu zákona hlásí (první oznamované období a pozdější). */
export function hlaseneRoky(souhrn, prvniObdobi) {
  return souhrn.roky.filter((r) => r.rok >= prvniObdobi);
}

/**
 * Co z ročního souhrnu plyne pro uživatele (podklad pro Výstup B). Jen fakta ze souhrnu a z vyhodnocení
 * prodejů pravidly Zdaním to? (dan.js → vyhodnotRok), žádné nové daňové pravidlo.
 * @param {object} rokSouhrnu – položka souhrnDac8().roky
 * @param {object|null} vyhodnoceni – vyhodnotRok(...) za týž rok, nebo null
 */
export function dopady(rokSouhrnu, vyhodnoceni) {
  const s = rokSouhrnu.soucet;
  const u = vyhodnoceni?.vysledek?.uhrny?.kryptoaktivum ?? null;
  return {
    rok: rokSouhrnu.rok,
    prodejeKc: s.prodejFiat.hodnotaKc,
    prodejuPocet: s.prodejFiat.pocet,
    smenyKc: s.prodejSmena.hodnotaKc,
    smenPocet: s.prodejSmena.pocet,
    smenBezHodnoty: s.prodejSmena.bezHodnoty,
    prodejuBezHodnoty: s.prodejFiat.bezHodnoty,
    prevoduVen: s.prevodVen.pocet,
    prevoduDovnitr: s.prevodDovnitr.pocet,
    nakupuPocet: s.nakupFiat.pocet + s.nakupSmena.pocet,
    limit: u ? { limit: u.limit, uhrn: u.uhrnProTest, splneno: u.splneno, mimoTest: u.mimoTest } : null,
    orientacniDan: vyhodnoceni ? vyhodnoceni.vysledek.orientacniDan : null,
    zdanitelnyRozdil: vyhodnoceni ? vyhodnoceni.vysledek.zdanitelnyRozdil : null,
    // Obchody, které do limitu patří, ale jejich hodnotu neznáme: „vejdeš se“ se pak tvrdit nesmí.
    limitNejisty: vyhodnoceni?.neuplne?.limitNejisty?.kryptoaktivum ?? 0,
    neuplne: vyhodnoceni?.neuplne ?? null,
  };
}
