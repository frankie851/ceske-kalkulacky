// Přepočet cizích měn na koruny (čistý ES modul bez DOM).
// Kurzy se za běhu odnikud nestahují: denní kurzy ČNB jsou přiložené v kurzy-data.js,
// jednotné kurzy (pokyny GFŘ) ve společných pravidlech se Zdaním to? (rules.kurzy.jednotny).
//
// Denní kurz: kurz devizového trhu ČNB vyhlášený pro daný den. ČNB vyhlašuje kurzy v pracovní dny
// a kurz platí i pro následující dny pracovního klidu, proto se pro sobotu, neděli a svátek
// bere poslední dříve vyhlášený kurz.

const DOMACI = 'CZK';

// Státní svátky s pevným datem (MMDD). Velký pátek a Velikonoční pondělí tu nejsou: jejich datum se rok od roku
// mění a bez nich jen občas zbytečně upozorníme, že kurz může být starší.
const SVATKY = new Set(['0101', '0501', '0508', '0705', '0706', '0928', '1028', '1117', '1224', '1225', '1226']);
const DEN_MS = 86400000;
const naMs = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

/**
 * Je mezi posledním dnem tabulky a hledaným dnem aspoň jeden den, kdy ČNB kurzy vyhlašuje? Pak nejspíš existuje
 * novější kurz, který v tabulce není, a kurz z posledního dne je jen přibližný. Samý víkend a svátek = kurz platí.
 */
export function muzeBytNovejsiKurz(posledni, datum) {
  for (let t = naMs(posledni) + DEN_MS; t <= naMs(datum); t += DEN_MS) {
    const d = new Date(t);
    const mmdd = String(d.getUTCMonth() + 1).padStart(2, '0') + String(d.getUTCDate()).padStart(2, '0');
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6 && !SVATKY.has(mmdd)) return true;
  }
  return false;
}

const rokDne = (datum) => Number(datum.slice(0, 4));
const denRoku = (datum) => datum.slice(5, 7) + datum.slice(8, 10);

/**
 * @param {object} data – obsah kurzy-data.js ({ od, do, meny, roky: { RRRR: { dny, USD: [...] } } })
 * @param {object} [jednotne] – { RRRR: { USD: 21.84, … } | null } (rules.kurzy.jednotny)
 * @param {{ maxStariDni?: number }} [volby] maxStariDni – o kolik dní smí být tabulka kurzů starší než hledaný den
 */
export function vytvorKurzy(data, jednotne = {}, { maxStariDni } = {}) {
  const indexy = new Map(); // rok → Map(MMDD → pořadí)
  const indexRoku = (rok) => {
    if (!indexy.has(rok)) {
      const r = data?.roky?.[rok];
      const mapa = new Map();
      if (r) for (let i = 0; i * 4 < r.dny.length; i++) mapa.set(r.dny.slice(i * 4, i * 4 + 4), i);
      indexy.set(rok, mapa);
    }
    return indexy.get(rok);
  };
  const stari = maxStariDni ?? 10;

  /**
   * Poslední vyhlášený kurz ke dni (včetně).
   * @returns {{ kurz: number, den: string, zaKoncemDat?: true }|null} zaKoncemDat = den je za koncem tabulky
   *   a mezitím byl pracovní den, takže ČNB nejspíš vyhlásila novější kurz, který tu není
   */
  function denni(mena, datum) {
    if (mena === DOMACI) return { kurz: 1, den: datum };
    if (!data || !data.meny.includes(mena) || !/^\d{4}-\d{2}-\d{2}$/.test(datum)) return null;
    if (datum < data.od) return null;
    // hledaný den je za koncem tabulky: krátký přesah (svátky) dovolíme, delší ne – kurzy by byly zastaralé
    if (datum > data.do && (naMs(datum) - naMs(data.do)) / DEN_MS > stari) return null;
    const zaKoncem = datum > data.do && muzeBytNovejsiKurz(data.do, datum);
    let rok = rokDne(datum);
    let mez = denRoku(datum);
    for (let krok = 0; krok < 2; krok++, rok--, mez = '9999') {
      const r = data.roky[rok];
      if (!r) continue;
      const pocet = r.dny.length / 4;
      // binární hledání posledního dne ≤ mez
      let lo = 0; let hi = pocet - 1; let nalez = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (r.dny.slice(mid * 4, mid * 4 + 4) <= mez) { nalez = mid; lo = mid + 1; } else hi = mid - 1;
      }
      for (let i = nalez; i >= 0; i--) {
        const kurz = r[mena]?.[i];
        if (kurz != null) {
          const d = r.dny.slice(i * 4, i * 4 + 4);
          return { kurz, den: `${rok}-${d.slice(0, 2)}-${d.slice(2)}`, ...(zaKoncem ? { zaKoncemDat: true } : {}) };
        }
      }
    }
    return null;
  }

  /** Jednotný kurz za rok (pokyn GFŘ), nebo null, když pro rok a měnu není. */
  function jednotny(mena, rok) {
    if (mena === DOMACI) return 1;
    const k = jednotne?.[String(rok)]?.[mena];
    return typeof k === 'number' ? k : null;
  }

  /**
   * Přepočet částky na koruny.
   * @param {'denni'|'jednotny'} zpusob
   * @returns {{ kc: number, kurz: number, den: string|null, zpusob: string, zaKoncemDat?: true }|null} null = kurz není
   */
  function prepocet(castka, mena, datum, zpusob = 'denni') {
    if (typeof castka !== 'number' || !Number.isFinite(castka) || !mena || !datum) return null;
    if (mena === DOMACI) return { kc: castka, kurz: 1, den: null, zpusob };
    if (zpusob === 'jednotny') {
      const k = jednotny(mena, rokDne(datum));
      return k == null ? null : { kc: castka * k, kurz: k, den: null, zpusob };
    }
    const d = denni(mena, datum);
    return d ? { kc: castka * d.kurz, kurz: d.kurz, den: d.den, zpusob: 'denni', ...(d.zaKoncemDat ? { zaKoncemDat: true } : {}) } : null;
  }

  /** Je pro měnu a rok jednotný kurz k dispozici? */
  const maJednotny = (mena, rok) => jednotny(mena, rok) != null;

  return { denni, jednotny, prepocet, maJednotny, meny: [DOMACI, ...(data?.meny || [])], od: data?.od ?? null, do: data?.do ?? null };
}

/** Indexy roku pro testy a nástroje: pole dní roku jako RRRR-MM-DD. */
export function dnyRoku(data, rok) {
  const r = data?.roky?.[rok];
  if (!r) return [];
  const dny = [];
  for (let i = 0; i * 4 < r.dny.length; i++) dny.push(`${rok}-${r.dny.slice(i * 4, i * 4 + 2)}-${r.dny.slice(i * 4 + 2, i * 4 + 4)}`);
  return dny;
}

/**
 * Jednotný kurz dopočtený ze zákonného vzorce (§ 38 odst. 7 ZDP): průměr kurzů ČNB pro poslední den
 * každého kalendářního měsíce roku. Slouží jen ke kontrole tabulky jednotných kurzů v testech;
 * úřední hodnotu vyhlašuje GFŘ pokynem.
 */
export function jednotnyZeVzorce(kurzy, mena, rok) {
  const hodnoty = [];
  for (let m = 1; m <= 12; m++) {
    const posledni = new Date(Date.UTC(rok, m, 0)).getUTCDate();
    const den = `${rok}-${String(m).padStart(2, '0')}-${String(posledni).padStart(2, '0')}`;
    const k = kurzy.denni(mena, den);
    if (!k || k.den.slice(0, 7) !== den.slice(0, 7)) return null;
    hodnoty.push(k.kurz);
  }
  return hodnoty.reduce((a, b) => a + b, 0) / hodnoty.length;
}

/**
 * Tabulka jednotných kurzů pro všechny roky a měny v přiložených datech.
 * Úřední hodnoty (pokyny GFŘ ve společných pravidlech) mají přednost; kde chybí, dopočítá se kurz
 * ze zákonného vzorce a zaokrouhlí se. Rok, pro který data nesahají do 31. 12., se nedopočítává.
 * @param {object} data – kurzy-data.js
 * @param {object} uredni – rules.kurzy.jednotny ({ RRRR: { USD: … } | null })
 * @param {{ desetinnaMista?: number }} [volby]
 * @returns {{ kurzy: Record<string, Record<string, number>>, puvod: Record<string, Record<string, 'uredni'|'odvozeno'>> }}
 */
export function tabulkaJednotnych(data, uredni = {}, { desetinnaMista = 2 } = {}) {
  const kurzy = {}; const puvod = {};
  const zapis = (rok, mena, hodnota, odkud) => {
    (kurzy[rok] ??= {})[mena] = hodnota;
    (puvod[rok] ??= {})[mena] = odkud;
  };
  for (const [rok, meny] of Object.entries(uredni || {})) {
    for (const [mena, hodnota] of Object.entries(meny || {})) if (typeof hodnota === 'number') zapis(rok, mena, hodnota, 'uredni');
  }
  if (data) {
    const denni = vytvorKurzy(data, {}, { maxStariDni: 0 });
    const rad = 10 ** desetinnaMista;
    for (const rok of Object.keys(data.roky)) {
      if (`${rok}-12-31` > data.do || `${rok}-01-31` < data.od) continue;
      for (const mena of data.meny) {
        if (kurzy[rok]?.[mena] != null) continue;
        const k = jednotnyZeVzorce(denni, mena, Number(rok));
        if (k != null) zapis(rok, mena, Math.round(k * rad) / rad, 'odvozeno');
      }
    }
  }
  return { kurzy, puvod };
}
