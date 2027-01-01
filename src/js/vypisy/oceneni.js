// Ocenění transakcí v korunách (čistý ES modul bez DOM).
// Hodnoty se nedopočítávají z cizích služeb: bere se jen to, co je ve výpisu (protihodnota
// v běžné měně, případně hodnota směny uvedená burzou), přepočtené kurzem ČNB. Kde hodnota
// chybí (typicky směna krypto za krypto), řádek dostane důvod „chybi-oceneni“ a čeká, až ji
// uživatel doplní. Volitelně lze stablecoiny navázané na jednu měnu ocenit 1 : 1 k této měně –
// je to volba uživatele, ne úřední kurz.
import { jeFiat, poplatkyVJineMene } from './transakce.js';

const jeCislo = (n) => typeof n === 'number' && Number.isFinite(n);

/**
 * @param {Array} transakce – jednotné záznamy (transakce.js)
 * @param {object} p
 * @param {object} p.kurzy – vytvorKurzy(...)
 * @param {'denni'|'jednotny'} [p.zpusobKurzu]
 * @param {Record<string,string>} [p.stablecoiny] – { USDT: 'USD', … } (pravidla nástroje)
 * @param {boolean} [p.stablecoinyParita] – ocenit stablecoiny 1 : 1 k jejich měně
 * @param {Record<string,number>} [p.rucniOceneni] – { idTransakce: hodnota v Kč } doplněná uživatelem
 * @returns {Array} kopie záznamů doplněné o:
 *   hodnotaKc      hodnota obchodu v Kč (bez poplatku), nebo null. Když je v protihodnotě započítaný i poplatek
 *                  v jiné měně (t.poplatekVCastce), oddělí se tady kurzem ČNB, a to i od protihodnoty.
 *   poplatekKc     poplatek v Kč (0, když žádný není; null, když ho nejde ocenit); totéž u každého z dalsiPoplatky
 *   bezOceneni     null | 'chybi-oceneni' | 'chybi-kurz'
 *   oceneni        { zdroj: 'vypis'|'stablecoin'|'rucne', mena, kurz, den, zpusob } | null
 */
export function ocenTransakce(transakce, { kurzy, zpusobKurzu = 'denni', stablecoiny = {}, stablecoinyParita = false, rucniOceneni = {} } = {}) {
  /** Částka v měně nebo ve stablecoinu → Kč. */
  const naKc = (castka, mena, datum) => {
    if (!jeCislo(castka) || !mena) return { duvod: 'chybi-oceneni' };
    if (jeFiat(mena)) {
      const p = kurzy.prepocet(castka, mena, datum, zpusobKurzu);
      return p ? { kc: p.kc, oceneni: { zdroj: 'vypis', mena, kurz: p.kurz, den: p.den, zpusob: p.zpusob } } : { duvod: 'chybi-kurz', mena };
    }
    const vazba = stablecoiny[mena];
    if (stablecoinyParita && vazba) {
      const p = kurzy.prepocet(castka, vazba, datum, zpusobKurzu);
      return p ? { kc: p.kc, oceneni: { zdroj: 'stablecoin', mena: vazba, token: mena, kurz: p.kurz, den: p.den, zpusob: p.zpusob } } : { duvod: 'chybi-kurz', mena: vazba };
    }
    return { duvod: 'chybi-oceneni' };
  };

  return transakce.map((t) => {
    const o = { ...t, hodnotaKc: null, poplatekKc: 0, bezOceneni: null, oceneni: null, menaBezKurzu: null };
    // Poplatek
    if (t.poplatek != null) {
      const p = naKc(t.poplatek, t.menaPoplatku, t.datum);
      o.poplatekKc = p.kc ?? null;
    }
    if (t.dalsiPoplatky) o.dalsiPoplatky = t.dalsiPoplatky.map((p) => ({ ...p, poplatekKc: naKc(p.poplatek, p.menaPoplatku, t.datum).kc ?? null }));
    const obchod = t.typ === 'nakup' || t.typ === 'prodej' || t.typ === 'smena';
    if (!obchod) return o;
    if (jeCislo(rucniOceneni[t.id])) {
      o.hodnotaKc = rucniOceneni[t.id];
      o.oceneni = { zdroj: 'rucne', mena: 'CZK', kurz: 1, den: null, zpusob: null };
      return o;
    }
    let v;
    if (t.typ === 'smena') {
      // 1) hodnota v běžné měně uvedená ve výpisu, 2) stablecoin na jedné ze stran (volba uživatele)
      v = jeCislo(t.hodnota) && t.menaHodnoty ? naKc(t.hodnota, t.menaHodnoty, t.datum) : { duvod: 'chybi-oceneni' };
      if (v.kc == null && v.duvod !== 'chybi-kurz' && stablecoinyParita) {
        if (stablecoiny[t.mena]) v = naKc(t.protihodnota, t.mena, t.datum);
        else if (stablecoiny[t.aktivum]) v = naKc(t.mnozstvi, t.aktivum, t.datum);
      }
    } else {
      v = naKc(t.protihodnota, t.mena, t.datum);
    }
    if (v.kc != null && t.poplatekVCastce) {
      // U prodeje poplatek z částky strhli, u nákupu je v ní navíc. Bez kurzu se oddělit nedá, a tak neznáme ani hodnotu obchodu.
      const poplatky = poplatkyVJineMene(o);
      const bezKurzu = poplatky.find((p) => p.poplatekKc == null);
      const vCastce = poplatky.reduce((soucet, p) => soucet + (p.poplatekKc ?? 0), 0);
      const kc = v.kc + (t.typ === 'nakup' ? -vCastce : vCastce);
      if (bezKurzu) v = { duvod: 'chybi-kurz', mena: bezKurzu.menaPoplatku };
      else {
        if (kc > 0 && v.kc > 0) o.protihodnota = Math.round(t.protihodnota * (kc / v.kc) * 1e6) / 1e6; // DAC8 zrcadlo sčítá i částky v původní měně
        v = kc > 0 ? { ...v, kc } : { duvod: 'chybi-oceneni' };
      }
    }
    if (v.kc != null) { o.hodnotaKc = v.kc; o.oceneni = v.oceneni; } else { o.bezOceneni = v.duvod; o.menaBezKurzu = v.mena ?? null; }
    return o;
  });
}

/** Poslední známá cena aktiva daného druhu v Kč za kus z oceněných nákupů a prodejů (pro předvyplnění simulace). */
export function posledniCena(ocenene, aktivum, druh = 'kryptoaktivum') {
  let nej = null;
  for (const t of ocenene) {
    if (t.hodnotaKc == null || t.druh !== druh) continue;
    let cena = null;
    if ((t.typ === 'nakup' || t.typ === 'prodej' || t.typ === 'smena') && t.aktivum === aktivum && t.mnozstvi > 0) cena = t.hodnotaKc / t.mnozstvi;
    else if (t.typ === 'smena' && t.mena === aktivum && t.protihodnota > 0) cena = t.hodnotaKc / t.protihodnota;
    if (cena != null && (!nej || t.cas >= nej.cas)) nej = { cena, datum: t.datum, cas: t.cas, platforma: t.platforma };
  }
  return nej;
}
