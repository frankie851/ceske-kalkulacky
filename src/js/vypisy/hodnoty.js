// Čtení čísel a dat z výpisů burz a brokerů (čistý ES modul bez DOM).
// Výpisy píšou čísla anglicky (1,234.56) i česky (1 234,56) a časy v UTC i v místním čase.
// Výsledkem je vždy číslo a datum + čas v českém čase (Europe/Prague), protože rok prodeje
// i den nákupu se pro daň posuzují podle českého kalendáře.

import { sPameti } from './transakce.js';

const MEZERY = /[\s\u00a0\u202f\u2009']/g;

// Tisíce smí oddělovat jen trojice číslic a číslo nesmí začínat nulou: „1,234,567“ ano, „0,0125“ ne.
const TISICE = { '.': /^[1-9]\d{0,2}(\.\d{3})+$/, ',': /^[1-9]\d{0,2}(,\d{3})+$/ };

/** Přečte zápis bez znaménka a měny s danou desetinnou značkou; NaN, když takové číslo být nemůže. */
function ctiSeZnackou(t, des) {
  const tisicova = des === ',' ? '.' : ',';
  const casti = t.split(des);
  if (casti.length > 2) return NaN;
  const [cela, zlomek = ''] = casti;
  if (!/^\d*$/.test(zlomek) || !(/^\d*$/.test(cela) || TISICE[tisicova].test(cela))) return NaN;
  return Number(`${cela.split(tisicova).join('') || '0'}.${zlomek || '0'}`);
}

// Mince, jejichž zkratka začíná číslicí. S mezerou („100 1INCH“) je číslo jasné. Bez ní („1001INCH“) to může být
// 1 001 INCH i 100 1INCH, a proto se to nehádá.
export const MINCE_S_CISLICI = /\s(1INCH|1000SATS|1000CAT|1000CHEEMS|1CAT|1MBABYDOGE)$/i;
const MINCE_NEJASNA = /\d(INCH|SATS|CAT|CHEEMS|MBABYDOGE)$/i;
// „1,5K“, „2 mil. Kč“, „12 tis.“: tisíce a miliony psané písmenem nečteme, bez násobku by to bylo tisíckrát míň.
const NASOBEK = /\d(k|m|mil|mio|mln|mld|bn|tis)(kč|czk|eur|usd|gbp|[€$£])?$/i;

/**
 * Číslo z buňky výpisu.
 * @param {unknown} text
 * @param {{ desetinna?: '.'|','|'auto' }} [volby] desetinna – desetinná značka souboru. Rozhoduje jen
 *   u čísel, která jdou přečíst dvěma způsoby („45,000“). „0,0125“ nebo „500000,50“ mají jediné možné
 *   čtení, a to platí bez ohledu na volbu: druhá značka se nikdy nemaže jen proto, že je „ta druhá“.
 *   'auto': jsou-li v čísle tečka i čárka, desetinná je ta poslední; jediná tečka nebo čárka je
 *   desetinná; opakovaný stejný znak odděluje tisíce.
 * @returns {number|null} číslo; null pro prázdnou buňku; NaN pro nečitelný zápis
 */
export function prectiCislo(text, { desetinna = 'auto' } = {}) {
  return (CTENI[desetinna] ?? CTENI.auto)(text);
}
const CTENI = Object.fromEntries(['auto', '.', ','].map((desetinna) => [desetinna, sPameti((text) => cisloZTextu(text.trim(), desetinna))]));

function cisloZTextu(cely, desetinna) {
  if (MINCE_NEJASNA.test(cely) && !MINCE_S_CISLICI.test(cely)) return NaN;
  let t = cely.replace(MINCE_S_CISLICI, '').replace(MEZERY, '');
  if (t === '' || t === '-' || t === '–' || t === '—') return null;
  let znamenko = 1;
  const zavorky = /^\((.*)\)$/.exec(t);
  if (zavorky) { znamenko = -1; t = zavorky[1]; }
  // „12.V“ nebo „XII.34“: z čísla udělal tabulkový program datum. Původní číslo už poznat nejde.
  if (/[.,]\p{L}|\p{L}[.,]\d/u.test(t) || NASOBEK.test(t)) return NaN;
  // měna nebo jednotka před číslem a za ním ($12.5, 12,5 Kč, 0.5 BTC, −3)
  t = t.replace(/^[^\d+\-−.,]+/, '').replace(/−/g, '-');
  const veda = /^(.*\d)(e[+-]?\d+)$/i.exec(t);
  const exponent = veda ? Number(veda[2].slice(1)) : 0;
  if (veda) t = veda[1];
  else t = t.replace(/[^\d.,]+$/, '');
  if (t[0] === '-' || t[0] === '+') { if (t[0] === '-') znamenko *= -1; t = t.slice(1).replace(/^[^\d+\-.,]+/, ''); } // i „-$12.50“
  if (!/^[\d.,]+$/.test(t) || !/\d/.test(t)) return NaN;
  let des = desetinna;
  // Ve vědeckém zápisu (1,234E-05) je jediná značka vždy desetinná.
  if (veda && /^\d*[.,]\d+$/.test(t)) des = t.includes(',') ? ',' : '.';
  if (des !== '.' && des !== ',') {
    const tecka = t.lastIndexOf('.');
    const carka = t.lastIndexOf(',');
    if (tecka >= 0 && carka >= 0) des = tecka > carka ? '.' : ',';
    else if (carka >= 0) des = t.indexOf(',') === carka ? ',' : '.';
    else des = t.indexOf('.') === tecka ? '.' : ',';
  }
  let n = ctiSeZnackou(t, des);
  if (Number.isNaN(n)) n = ctiSeZnackou(t, des === ',' ? '.' : ',');
  if (exponent) n = Number(`${n}e${exponent}`);
  return Number.isFinite(n) ? znamenko * n : NaN;
}

// Jeden oddělovač a za ním přesně tři číslice: „45,000“ je čtyřicet pět, nebo čtyřicet pět tisíc?
// (Číslo začínající nulou, např. 0,001, je vždy desetinné.)
const DVOJZNACNE = /^[^\d]*[1-9]\d{0,2}[.,]\d{3}\D*$/;

/** Jde zápis přečíst dvěma způsoby, podle toho, která značka je desetinná? */
export const jeDvojznacneCislo = (text) => DVOJZNACNE.test(String(text ?? '').replace(MEZERY, ''));

/**
 * Počet kusů napsaný do pole na stránce. Česky je desetinná čárka, ale kusy lidé kopírují i s tečkou (1.25).
 * „1.250“ může být 1,25 i 1 250, proto se nehádá a vrátí NaN (částky v korunách čte ../cislo-vstup.js).
 * @returns {number|null} null pro prázdné pole, NaN pro nečitelný nebo dvojznačný zápis
 */
export function prectiKusy(text) {
  const t = String(text ?? '');
  return t.includes('.') && jeDvojznacneCislo(t) ? NaN : prectiCislo(t);
}

/**
 * Desetinná značka podle čísel, která mají jen jedno možné čtení.
 * @returns {'.'|','|null} null = nejde poznat, nebo jsou v hodnotách obě (jedno číslo s tečkou, jiné s čárkou)
 */
export function odhadniDesetinnou(hodnoty) {
  let tecka = false; let carka = false;
  for (const h of hodnoty) {
    const t = String(h ?? '').replace(MEZERY, '');
    const posT = t.lastIndexOf('.');
    const posC = t.lastIndexOf(',');
    let des = null;
    if (posT >= 0 && posC >= 0) des = posT > posC ? '.' : ',';
    else if (/^\D*\d{1,3}(?:([.,])\d{3})(?:\1\d{3})+\D*$/.test(t)) des = posT >= 0 ? ',' : '.'; // 1,234,567
    else if (/^[^\d.,]*\d*[.,]\d+(\D*|e[+-]?\d+)$/i.test(t) && !DVOJZNACNE.test(t)) des = posT >= 0 ? '.' : ',';
    if (des === '.') tecka = true; else if (des === ',') carka = true;
  }
  if (tecka === carka) return null;
  return tecka ? '.' : ',';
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
