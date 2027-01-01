// Společný výpočet DAC8 zrcadla a Hlídače časového testu (čistý ES modul bez DOM).
// Ze stavu (nahrané soubory, ruční doplnění a rozhodnutí uživatele) udělá jedním průchodem
// transakce, jejich ocenění v Kč, návrh převodů mezi vlastními účty a loty.
// Stejnou funkci volá stránka v prohlížeči, ukázka spočítaná při buildu i testy.
import { novaTransakce, seradTransakce, poplatkyTransakce, jeFiat } from './transakce.js';
import { ocenTransakce } from './oceneni.js';
import { navrhniPrevody, rozdelPrevody } from './prevody.js';
import { sestavLoty, METODY } from './loty.js';
import { vytvorKurzy, tabulkaJednotnych, JEDNOTEK_KURZU } from './kurzy.js';
import { rokDne } from './dan.js';
import { dnes } from './hodnoty.js';

/** Prázdný stav. Všechno je jen v paměti stránky. */
export function vychoziStav() {
  return {
    soubory: [],        // [{ nazev, vysledek }] – vysledek z nactiSoubor (formaty.js)
    rucni: [],          // ručně doplněné nákupy [{ id, datum, druh, aktivum, mnozstvi, cenaKc }]
    rozhodnuti: {},     // převody mezi účty: { klíč dvojice: 'potvrzeno' | 'zruseno' }
    povahy: {},         // výběry bez dvojice: { id transakce: 'vlastni' | 'pryc' }
    rucniOceneni: {},   // doplněná hodnota obchodu v Kč: { id transakce: číslo }
    nastaveni: { metoda: 'fifo', zpusobKurzu: 'denni', stablecoinyParita: false, stablecoinyEmt: true },
  };
}

/** Kurzy pro výpočet: denní z přiložených dat ČNB, jednotné z pravidel Zdaním to? (úřední, jinak dopočtené). */
export function pripravKurzy(data, dane, vypisy) {
  const { kurzy: jednotne, puvod } = tabulkaJednotnych(data, dane?.kurzy?.jednotny, { desetinnaMista: dane?.kurzy?.jednotnyVypocet?.desetinnaMista });
  return Object.assign(vytvorKurzy(data, jednotne, { maxStariDni: vypisy?.kurzy?.maxStariDni }), { puvodJednotneho: puvod, nactene: Boolean(data) });
}

/** Ručně doplněný nákup jako jednotný záznam. */
function rucniNakup(n) {
  return novaTransakce({
    id: n.id, typ: 'nakup', datum: n.datum, druh: n.druh, aktivum: n.aktivum, mnozstvi: n.mnozstvi,
    protihodnota: n.cenaKc, mena: 'CZK', platforma: 'Doplněno ručně', rucni: true,
  });
}

/** Zkontroluje ručně zadaný nákup. Vrací pole textů chyb (prázdné = v pořádku). */
export function zkontrolujRucniNakup(n, dnesek = dnes()) {
  const chyby = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(n?.datum ?? '')) chyby.push('Doplň datum nákupu.');
  else if (n.datum > dnesek) chyby.push('Datum nákupu nemůže být v budoucnosti.');
  if (!String(n?.aktivum ?? '').trim()) chyby.push('Doplň, co se kupovalo (například BTC).');
  if (Number.isNaN(n?.mnozstvi)) chyby.push('Množství jde přečíst víc způsoby, nebo to není číslo. Desetinná místa piš s čárkou (1,25), tisíce bez tečky (1250).');
  else if (!(n?.mnozstvi > 0)) chyby.push('Množství musí být kladné číslo.');
  if (n?.cenaKc == null || !(n.cenaKc >= 0)) chyby.push('Doplň, kolik nákup stál v korunách.');
  return chyby;
}

/** Měny stablecoinů { USDT: 'USD', … }, když je uživatel oceňuje 1 : 1. Bez téhle volby prázdné. */
export const paritaStablecoinu = (nastaveni, vypisy) => (nastaveni?.stablecoinyParita ? Object.fromEntries(Object.entries(vypisy.stablecoiny.tokeny).map(([kod, t]) => [kod, t.mena])) : {});

/**
 * Běžné měny kromě koruny, které transakce potřebují přepočítat (kvůli nim se načítají kurzy a ukazuje volba kurzu).
 * @param {Record<string,string>} [parita] – paritaStablecoinu: stablecoin oceněný 1 : 1 potřebuje kurz své měny
 */
export function ciziMeny(transakce, parita = {}) {
  const meny = new Set();
  const pridej = (m) => { const mena = m && !jeFiat(m) ? parita[m] : m; if (mena && mena !== 'CZK') meny.add(mena); };
  for (const t of transakce) {
    pridej(t.mena); pridej(t.menaHodnoty);
    for (const p of poplatkyTransakce(t)) pridej(p.menaPoplatku);
    if (t.typ === 'smena' && !jeFiat(t.aktivum)) pridej(t.aktivum);
  }
  return meny;
}

/**
 * Jednotné kurzy použité měn, které nejsou z pokynu finanční správy, ale dopočítal je nástroj (viz tabulkaJednotnych).
 * @returns {Array<{ rok: number, meny: Array<{ mena: string, jednotek: number, kurz: number }> }>} roky vzestupně, jen ty,
 *   které jsou v datech; kurz je za `jednotek` měny, jak ho uvádí ČNB (100 JPY)
 */
export function dopocteneJednotne(transakce, kurzy, parita = {}) {
  const roky = new Map();
  for (const t of transakce) {
    const rok = rokDne(t.datum);
    for (const mena of ciziMeny([t], parita)) if (kurzy?.puvodJednotneho?.[rok]?.[mena] === 'odvozeno') roky.set(rok, (roky.get(rok) ?? new Set()).add(mena));
  }
  return [...roky].sort(([a], [b]) => a - b).map(([rok, meny]) => ({ rok, meny: [...meny].sort().map((mena) => { const jednotek = JEDNOTEK_KURZU[mena] ?? 1; return { mena, jednotek, kurz: kurzy.jednotny(mena, rok) * jednotek }; }) }));
}

/** Je po dni `od` až do dne `do_` včetně aspoň jeden pracovní den (pondělí až pátek)? */
function maPracovniDen(od, do_) {
  const ms = (iso) => Date.parse(`${iso}T00:00:00Z`);
  for (let d = ms(od) + 86400000; d <= ms(do_); d += 86400000) if (new Date(d).getUTCDay() % 6 !== 0) return true;
  return false;
}

/**
 * @param {object} stav – viz vychoziStav
 * @param {{ kurzy?: object, vypisy: object }} prostredi – kurzy z pripravKurzy (null = jen koruny),
 *   vypisy = src/js/vypisy/pravidla.json
 */
export function spocitej(stav, { kurzy, vypisy }) {
  const n = { ...vychoziStav().nastaveni, ...(stav.nastaveni || {}) };
  if (!METODY.includes(n.metoda)) n.metoda = 'fifo';
  const transakce = []; const nerozpoznane = []; const vynechane = []; const soubory = [];
  for (const s of stav.soubory || []) {
    const v = s.vysledek;
    if (!v || v.stav !== 'hotovo') { soubory.push({ nazev: s.nazev, cekaNaMapovani: true, ...(v?.pozice && { nejdeNacist: v.pozice.vTextu ? 'v-textu' : 'pozice' }) }); continue; }
    transakce.push(...v.transakce);
    for (const x of v.nerozpoznane) nerozpoznane.push({ ...x, soubor: s.nazev });
    for (const x of v.vynechane) vynechane.push({ ...x, soubor: s.nazev });
    soubory.push({
      nazev: s.nazev, format: v.format, radku: v.radku, transakci: v.transakce.length,
      nerozpoznano: v.nerozpoznane.length, vynechano: v.vynechane.reduce((a, x) => a + (x.pocet ?? 1), 0),
    });
  }
  for (const r of stav.rucni || []) {
    const v = rucniNakup(r);
    if (v.ok) transakce.push(v.tx);
  }
  const serazene = seradTransakce(transakce);
  const tokeny = vypisy.stablecoiny.tokeny;
  const stablecoiny = Object.fromEntries(Object.entries(tokeny).map(([kod, t]) => [kod, t.mena]));
  const pouziteKurzy = kurzy ?? vytvorKurzy(null, {});
  const ocenene = ocenTransakce(serazene, {
    kurzy: pouziteKurzy, zpusobKurzu: n.zpusobKurzu, stablecoiny, stablecoinyParita: n.stablecoinyParita, rucniOceneni: stav.rucniOceneni || {},
  });
  const navrhy = navrhniPrevody(serazene, vypisy.prevody);
  const prevody = rozdelPrevody(navrhy, stav.rozhodnuti || {});
  const vysledekLotu = sestavLoty(ocenene, { metoda: n.metoda, prevody: prevody.platne, povahy: stav.povahy || {} });
  const emt = new Set(n.stablecoinyEmt ? Object.entries(tokeny).filter(([, t]) => t.emt).map(([kod]) => kod) : []);

  const vParu = new Set(prevody.platne.flatMap((p) => [p.vyber, p.vklad]));
  const krypto = (t) => t.druh === 'kryptoaktivum' && !jeFiat(t.aktivum);
  const obchody = ocenene.filter((t) => t.typ === 'nakup' || t.typ === 'prodej' || t.typ === 'smena');
  const stablecoinVeHre = (t) => Boolean(tokeny[t.mena] || tokeny[t.aktivum]);
  const problemy = {
    chybiOceneni: obchody.filter((t) => t.bezOceneni === 'chybi-oceneni'),
    chybiKurz: obchody.filter((t) => t.bezOceneni === 'chybi-kurz'),
    chybiNakup: vysledekLotu.realizace.filter((k) => k.problem === 'chybi-nakup'),
    chybiCena: vysledekLotu.realizace.filter((k) => k.problem === 'chybi-cena-nakupu'),
    vyberyBezParu: ocenene.filter((t) => (t.typ === 'vyber' || t.typ === 'prevod-ven') && krypto(t) && !vParu.has(t.id)),
    vkladyBezParu: ocenene.filter((t) => t.typ === 'vklad' && krypto(t) && !vParu.has(t.id)),
  };
  // Obchody po posledním dni přiložených kurzů, mezi kterými byl aspoň jeden pracovní den: ČNB už nejspíš vyhlásila
  // novější kurz, jen ho web ještě nemá. (Přes víkend platí páteční kurz, tam se nic nemění.)
  problemy.starsiKurz = pouziteKurzy.do ? obchody.filter((t) => t.oceneni?.den && t.datum > pouziteKurzy.do && maPracovniDen(pouziteKurzy.do, t.datum)) : [];

  // Stejná transakce ve víc souborech: nejspíš tentýž výpis dvakrát nebo překrývající se výpisy.
  // Nic se nemaže (dva stejné obchody ve stejnou vteřinu existovat mohou), jen se na to upozorní.
  const podleKlice = new Map();
  for (const t of serazene) {
    if (t.rucni) continue;
    const klic = [t.cas, t.typ, t.druh, t.aktivum, t.mnozstvi, t.protihodnota ?? '', t.mena ?? ''].join('|');
    if (!podleKlice.has(klic)) podleKlice.set(klic, []);
    podleKlice.get(klic).push(t);
  }
  problemy.duplicity = [...podleKlice.values()]
    .map((skupina) => ({ transakce: skupina[0], pocet: skupina.length, soubory: [...new Set(skupina.map((t) => t.soubor))] }))
    .filter((d) => d.soubory.length > 1);

  // Kolik řádků bez ocenění by šlo ocenit přes stablecoin 1 : 1 (nabídka pro uživatele)
  problemy.lzeStablecoinem = n.stablecoinyParita ? 0 : problemy.chybiOceneni.filter(stablecoinVeHre).length;

  return {
    nastaveni: n, soubory, transakce: serazene, ocenene, nerozpoznane, vynechane,
    navrhy, prevody, ...vysledekLotu, emt, problemy,
    ciziMeny: ciziMeny(serazene, paritaStablecoinu(n, vypisy)), kurzyNactene: Boolean(pouziteKurzy.nactene), kurzyDo: pouziteKurzy.do ?? null,
    prazdne: serazene.length === 0,
  };
}
