// Čtení čísel a dat z výpisů burz a brokerů (čistý ES modul bez DOM).
// Výpisy píšou čísla anglicky (1,234.56) i česky (1 234,56) a časy v UTC i v místním čase.
// Výsledkem je vždy číslo a datum + čas v českém čase (Europe/Prague), protože rok prodeje
// i den nákupu se pro daň posuzují podle českého kalendáře.

const MEZERY = /[\s\u00a0\u202f\u2009']/g;

/**
 * Číslo z buňky výpisu.
 * @param {unknown} text
 * @param {{ desetinna?: '.'|','|'auto' }} [volby] desetinna – desetinný oddělovač; 'auto' ho odhadne:
 *   jsou-li v čísle tečka i čárka, desetinná je ta poslední; jediná tečka nebo čárka je desetinná;
 *   opakovaný stejný znak odděluje tisíce.
 * @returns {number|null} číslo; null pro prázdnou buňku; NaN pro nečitelný zápis
 */
export function prectiCislo(text, { desetinna = 'auto' } = {}) {
  let t = String(text ?? '').replace(MEZERY, '');
  if (t === '' || t === '-' || t === '–' || t === '—') return null;
  let znamenko = 1;
  const zavorky = /^\((.*)\)$/.exec(t);
  if (zavorky) { znamenko = -1; t = zavorky[1]; }
  // měna nebo jednotka před číslem a za ním ($12.5, 12,5 Kč, 0.5 BTC, −3)
  t = t.replace(/^[^\d+\-−.,]+/, '').replace(/−/g, '-');
  const veda = /^(.*\d)(e[+-]?\d+)$/i.exec(t);
  const exponent = veda ? veda[2] : '';
  if (veda) t = veda[1];
  else t = t.replace(/[^\d.,]+$/, '');
  if (t[0] === '-' || t[0] === '+') { if (t[0] === '-') znamenko *= -1; t = t.slice(1); }
  if (!/^[\d.,]+$/.test(t) || !/\d/.test(t)) return NaN;
  let des = desetinna;
  if (des !== '.' && des !== ',') {
    const tecka = t.lastIndexOf('.');
    const carka = t.lastIndexOf(',');
    if (tecka >= 0 && carka >= 0) des = tecka > carka ? '.' : ',';
    else if (carka >= 0) des = t.indexOf(',') === carka ? ',' : '.';
    else des = t.indexOf('.') === tecka ? '.' : ',';
  }
  const cista = des === ',' ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  if ((cista.match(/\./g) || []).length > 1) return NaN;
  const n = Number(cista + exponent);
  return Number.isFinite(n) ? znamenko * n : NaN;
}

/** Odhad desetinného oddělovače ze sloupce hodnot ('.', ',' nebo null, když to nejde poznat). */
export function odhadniDesetinnou(hodnoty) {
  let tecka = 0; let carka = 0;
  for (const h of hodnoty) {
    const t = String(h ?? '').replace(MEZERY, '');
    const posT = t.lastIndexOf('.');
    const posC = t.lastIndexOf(',');
    if (posT >= 0 && posC >= 0) { if (posT > posC) tecka += 3; else carka += 3; continue; }
    // jediný oddělovač, za kterým nejsou přesně tři číslice, je desetinný
    const m = /^[^\d]*\d+([.,])(\d+)\D*$/.exec(t);
    if (m && m[2].length !== 3) { if (m[1] === '.') tecka++; else carka++; }
  }
  if (tecka === carka) return null;
  return tecka > carka ? '.' : ',';
}

/* ---------- Data a časy ---------- */

const dva = (n) => String(n).padStart(2, '0');
const platneDatum = (r, m, d) => {
  const dt = new Date(Date.UTC(r, m - 1, d));
  return dt.getUTCFullYear() === r && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

let formatovacPrahy = null;
/** Okamžik (ms od 1970 UTC) → složky českého času. */
export function doCeskehoCasu(ms) {
  if (!formatovacPrahy) {
    formatovacPrahy = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Prague', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
  }
  const c = Object.fromEntries(formatovacPrahy.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return { r: Number(c.year), m: Number(c.month), d: Number(c.day), h: Number(c.hour), min: Number(c.minute), s: Number(c.second) };
}

const MESICE = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

const ZONA = '\\s*(Z|UTC|GMT|[+-]\\d{2}:?\\d{2})?';
const CAS = '(?:[ T,]+(\\d{1,2}):(\\d{2})(?::(\\d{2})(?:[.,]\\d+)?)?\\s*(AM|PM)?)?';
const RE_ISO = new RegExp(`^(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})${CAS}${ZONA}$`, 'i');
const RE_DEN_PRVNI = new RegExp(`^(\\d{1,2})\\s?([./-])\\s?(\\d{1,2})\\s?[./-]\\s?(\\d{4})${CAS}${ZONA}$`, 'i');
const RE_MESIC_SLOVEM = new RegExp(`^([A-Za-z]{3})[a-z]*\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})${CAS}${ZONA}$`, 'i');
const RE_DEN_MESIC_SLOVEM = new RegExp(`^(\\d{1,2})\\.?\\s+([A-Za-z]{3})[a-z]*\\.?,?\\s+(\\d{4})${CAS}${ZONA}$`, 'i');

function posunZony(z) {
  if (!z) return null;
  if (/^(Z|UTC|GMT)$/i.test(z)) return 0;
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(z);
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

function hodina(h, ampm) {
  let x = Number(h ?? 0);
  if (ampm) {
    const pm = /pm/i.test(ampm);
    if (x === 12) x = pm ? 12 : 0; else if (pm) x += 12;
  }
  return x;
}

/** Odhad pořadí dne a měsíce ve sloupci dat se zápisem 1/2/2024: 'dmy', 'mdy', nebo null (nejde poznat). */
export function odhadniPoradiData(hodnoty) {
  let dmy = 0; let mdy = 0;
  for (const h of hodnoty) {
    const m = RE_DEN_PRVNI.exec(String(h ?? '').trim());
    if (!m) continue;
    if (m[2] === '.') dmy++;
    if (Number(m[1]) > 12) dmy++;
    if (Number(m[3]) > 12) mdy++;
  }
  if (dmy === mdy) return null;
  return dmy > mdy ? 'dmy' : 'mdy';
}

/**
 * Datum a čas z buňky výpisu, převedené na český čas.
 * @param {unknown} text
 * @param {{ poradi?: 'dmy'|'mdy'|'auto', zona?: 'mistni'|'utc' }} [volby]
 *   poradi – pořadí u zápisu 1/2/2024 ('auto': tečka = den první; jinak den první, pokud to číslo dovolí)
 *   zona   – jak chápat čas bez uvedené zóny: 'mistni' = už je v českém čase, 'utc' = je v UTC
 * @returns {{ datum: string, cas: string, maCas: boolean }|null} datum RRRR-MM-DD, cas RRRR-MM-DDTHH:MM:SS; null = nečitelné
 */
export function prectiCas(text, { poradi = 'auto', zona = 'mistni' } = {}) {
  const t = String(text ?? '').trim();
  if (t === '') return null;
  let r; let m; let d; let h = 0; let min = 0; let s = 0; let posun = null; let maCas = false;
  let x;
  if (/^\d{10}$/.test(t) || /^\d{13}$/.test(t)) {
    const ms = t.length === 10 ? Number(t) * 1000 : Number(t);
    const c = doCeskehoCasu(ms);
    return { datum: `${c.r}-${dva(c.m)}-${dva(c.d)}`, cas: `${c.r}-${dva(c.m)}-${dva(c.d)}T${dva(c.h)}:${dva(c.min)}:${dva(c.s)}`, maCas: true };
  }
  if ((x = RE_ISO.exec(t))) {
    [r, m, d] = [Number(x[1]), Number(x[2]), Number(x[3])];
    maCas = x[4] != null; h = hodina(x[4], x[7]); min = Number(x[5] ?? 0); s = Number(x[6] ?? 0); posun = posunZony(x[8]);
  } else if ((x = RE_DEN_PRVNI.exec(t))) {
    const a = Number(x[1]); const b = Number(x[3]);
    let denPrvni = poradi !== 'mdy';
    if (poradi === 'auto' && x[2] !== '.' && a <= 12 && b > 12) denPrvni = false;
    [d, m] = denPrvni ? [a, b] : [b, a];
    r = Number(x[4]);
    maCas = x[5] != null; h = hodina(x[5], x[8]); min = Number(x[6] ?? 0); s = Number(x[7] ?? 0); posun = posunZony(x[9]);
  } else if ((x = RE_MESIC_SLOVEM.exec(t)) && MESICE[x[1].toLowerCase()]) {
    [m, d, r] = [MESICE[x[1].toLowerCase()], Number(x[2]), Number(x[3])];
    maCas = x[4] != null; h = hodina(x[4], x[7]); min = Number(x[5] ?? 0); s = Number(x[6] ?? 0); posun = posunZony(x[8]);
  } else if ((x = RE_DEN_MESIC_SLOVEM.exec(t)) && MESICE[x[2].toLowerCase()]) {
    [d, m, r] = [Number(x[1]), MESICE[x[2].toLowerCase()], Number(x[3])];
    maCas = x[4] != null; h = hodina(x[4], x[7]); min = Number(x[5] ?? 0); s = Number(x[6] ?? 0); posun = posunZony(x[8]);
  } else return null;
  if (!platneDatum(r, m, d) || h > 23 || min > 59 || s > 59) return null;
  if (posun == null && zona === 'utc' && maCas) posun = 0;
  if (posun != null && maCas) {
    const c = doCeskehoCasu(Date.UTC(r, m - 1, d, h, min, s) - posun * 60000);
    [r, m, d, h, min, s] = [c.r, c.m, c.d, c.h, c.min, c.s];
  }
  const datum = `${r}-${dva(m)}-${dva(d)}`;
  return { datum, cas: `${datum}T${dva(h)}:${dva(min)}:${dva(s)}`, maCas };
}

/** Dnešní datum v českém čase (RRRR-MM-DD). Parametr pro testy. */
export function dnes(ted = Date.now()) {
  const c = doCeskehoCasu(ted);
  return `${c.r}-${dva(c.m)}-${dva(c.d)}`;
}

/** Počet dní mezi dvěma daty RRRR-MM-DD (do − od). */
export function dniMezi(od, do_) {
  const ms = (iso) => { const [r, m, d] = iso.split('-').map(Number); return Date.UTC(r, m - 1, d); };
  return Math.round((ms(do_) - ms(od)) / 86400000);
}
