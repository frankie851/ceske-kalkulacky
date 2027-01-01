// Napojení lotů na pravidla kalkulačky Zdaním to? (čistý ES modul bez DOM).
// Pravidla osvobození (časový test, limit 100 000 Kč, limit 40 mil. Kč u krypta, zápočet ztrát)
// se tu NEPÍŠOU podruhé: každý kus prodeje se předá funkci osvobozeniProdeje ze Zdaním to?
// spolu s jejím rules.json. Tento modul jen překládá kusy prodeje na její vstup a zpět a hlídá,
// aby neúplné řádky (chybí nákup, chybí ocenění) nevstoupily do odhadu daně jako jistota.
import { osvobozeniProdeje, lhutaCasovehoTestu } from '../../nastroje/zdanim-to/prodeje.js';

export { lhutaCasovehoTestu };

const zaokrouhli = (n) => Math.round(n * 100) / 100;

/** Typ prodeje ve slovníku Zdaním to? (rules.prodeje.typy): cenny-papir | kryptoaktivum | emt. */
export function typProZdanimTo(kus, emt = new Set()) {
  if (kus.druh === 'cenny-papir') return 'cenny-papir';
  return emt.has(kus.aktivum) ? 'emt' : 'kryptoaktivum';
}

/** Rok z data RRRR-MM-DD. */
export const rokDne = (datum) => Number(String(datum).slice(0, 4));

/** Kolik obchodů bez ocenění by patřilo do ročního limitu, podle druhu (elektronický peněžní token do něj nevstupuje). */
function limitNejisty(mimoSoucty, rules, emt) {
  const podle = {};
  for (const k of mimoSoucty) {
    const typ = rules.prodeje.typy[typProZdanimTo(k, emt)];
    if (typ.hodnotovyTest === false) continue;
    (podle[typ.druh] ??= new Set()).add(k.txId);
  }
  return Object.fromEntries(Object.entries(podle).map(([druh, ids]) => [druh, ids.size]));
}

/**
 * Vyhodnotí kusy prodejů jednoho roku pravidly Zdaním to?.
 * @param {Array} realizace – kusy ze sestavLoty (loty.js)
 * @param {number} rok – zdaňovací období
 * @param {object} rules – rules.json kalkulačky Zdaním to?
 * @param {{ emt?: Set<string> }} [volby] emt – aktiva brána jako elektronický peněžní token
 * @returns {{ rok, vysledek, kusy, mimoSoucty, neuplne }}
 *   vysledek   – výstup osvobozeniProdeje (úhrny, zdanitelný rozdíl, orientační daň, upozornění)
 *   kusy       – kusy s příjmem; každý má `polozka` (řádek výsledku) a `zaver`:
 *                'osvobozeno-limit' | 'osvobozeno-cas' | 'castecne' | 'zdanitelne' | 'nelze-urcit'
 *   mimoSoucty – kusy bez ocenění příjmu (nejsou v žádném součtu)
 *   neuplne    – co ve výsledku chybí: { chybiNakup, chybiCena, chybiOceneni } = { pocet, prijemKc },
 *                danNeurcena = true, když kvůli tomu nejde určit část daně;
 *                limitNejisty = { druh: počet obchodů }, které do ročního limitu patří, ale jejich hodnotu neznáme:
 *                u toho druhu nejde říct, že se příjmy do limitu vejdou
 */
export function vyhodnotRok(realizace, rok, rules, { emt = new Set() } = {}) {
  const roku = realizace.filter((k) => rokDne(k.prodej) === rok);
  const mimoSoucty = roku.filter((k) => k.prijemKc == null);
  const vstup = roku.filter((k) => k.prijemKc != null);
  const prodeje = vstup.map((k) => {
    // Kus se tu nezaokrouhluje: šest kusů z prodeje za 100 000 Kč by dalo dohromady 100 000,02 Kč, tedy přes limit.
    // Zaokrouhlí se až součet za rok.
    const prijem = k.prijemKc;
    const typ = typProZdanimTo(k, emt);
    // Chybí nákup: datum nákupu neznáme, proto ho časový test osvobodit nesmí (nákup = den prodeje).
    // Chybí nákup nebo jeho cena: náklady neznáme, proto zisk ani ztrátu nepočítáme (rozdíl 0)
    // a kus níže označíme „nelze určit“. Příjem se do ročního úhrnu počítá vždy.
    if (k.problem === 'chybi-nakup') return { typ, nakup: k.prodej, prodej: k.prodej, prijem, naklady: prijem };
    if (k.problem === 'chybi-cena-nakupu') return { typ, nakup: k.nakup, prodej: k.prodej, prijem, naklady: prijem };
    return { typ, nakup: k.nakup, prodej: k.prodej, prijem, naklady: k.nakladyKc + (k.vydajeProdejeKc ?? 0) };
  });
  const vysledek = osvobozeniProdeje(prodeje, rok, rules);
  const neuplne = {
    chybiNakup: { pocet: 0, prijemKc: 0 },
    chybiCena: { pocet: 0, prijemKc: 0 },
    chybiOceneni: { pocet: new Set(mimoSoucty.map((k) => k.txId)).size },
    danNeurcena: false,
    limitNejisty: limitNejisty(mimoSoucty, rules, emt),
  };
  const kusy = vstup.map((k, i) => {
    const polozka = vysledek.polozky[i];
    let zaver;
    if (polozka.stav === 'hodnotovy') zaver = 'osvobozeno-limit';
    else if (polozka.stav === 'casovy') zaver = 'osvobozeno-cas';
    else if (polozka.stav === 'castecne') zaver = 'castecne';
    else if (polozka.stav === 'zdanitelne') zaver = 'zdanitelne';
    else zaver = 'nelze-urcit';
    // Do limitu se úhrn vejde jen podle toho, co známe. Kus po časovém testu je osvobozený tak jako tak.
    if (zaver === 'osvobozeno-limit' && neuplne.limitNejisty[polozka.druh]) zaver = polozka.casovySplnen && !k.bezNakupu ? 'osvobozeno-cas' : 'nelze-urcit';
    if (k.problem === 'chybi-nakup' || k.problem === 'chybi-cena-nakupu') {
      const kam = k.problem === 'chybi-nakup' ? neuplne.chybiNakup : neuplne.chybiCena;
      kam.pocet++;
      kam.prijemKc = zaokrouhli(kam.prijemKc + k.prijemKc);
      if (zaver === 'zdanitelne' || zaver === 'castecne' || zaver === 'nelze-urcit') { zaver = 'nelze-urcit'; neuplne.danNeurcena = true; }
    }
    return { ...k, typZT: prodeje[i].typ, polozka, zaver };
  });
  // Příjem bez ocenění není v úhrnu pro limit: úhrn může být ve skutečnosti vyšší.
  if (mimoSoucty.length) neuplne.danNeurcena = true;
  return { rok, vysledek, kusy, mimoSoucty, neuplne };
}

/** Roky, ve kterých jsou v datech prodeje (sestupně). */
export function rokyProdeju(realizace) {
  return [...new Set(realizace.map((k) => rokDne(k.prodej)))].sort((a, b) => b - a);
}

/**
 * Hranice vyšší sazby daně pro rok ze společných pravidel (rules.dane.sazba.vyssiSazba.hranice).
 * @returns {{ rok, castka, stav, poznamka }|null}
 */
export function hraniceVyssiSazby(rules, rok) {
  const h = rules?.dane?.sazba?.vyssiSazba?.hranice?.[String(rok)];
  return h ? { rok, ...h } : null;
}
