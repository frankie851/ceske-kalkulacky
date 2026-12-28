// Čtení CSV v prohlížeči (čistý ES modul bez DOM, běží i v Node).
// Soubor se nikam neposílá: funkce dostanou text a vrátí tabulku.
//
// - oddělovač: čárka, středník, tabulátor nebo svislítko (pozná se sám, jde vnutit),
// - uvozovky podle RFC 4180 („"“ uvnitř pole se zdvojuje, pole může obsahovat konec řádku),
// - konce řádků CRLF i LF, BOM na začátku se zahodí,
// - každý řádek si nese číslo řádku v souboru, aby šel uživateli ukázat.

export const ODDELOVACE = [',', ';', '\t', '|'];

/** Odstraní BOM a sjednotí konce řádků. */
function ocisti(text) {
  let t = String(text ?? '');
  if (t.charCodeAt(0) === 0xfeff) t = t.slice(1);
  return t;
}

/**
 * Rozdělí text na řádky a buňky.
 * @returns {Array<{ cislo: number, bunky: string[] }>} cislo = číslo řádku v souboru (od 1)
 */
export function rozdelCsv(text, oddelovac = ',') {
  const t = ocisti(text);
  const radky = [];
  let bunky = [];
  let pole = '';
  let vUvozovkach = false;
  let bylaUvozovka = false; // pole začalo uvozovkou (po jejím konci se další znaky berou doslova)
  let radek = 1;
  let zacatek = 1;
  const konecPole = () => { bunky.push(pole); pole = ''; bylaUvozovka = false; };
  const konecRadku = () => {
    konecPole();
    radky.push({ cislo: zacatek, bunky });
    bunky = [];
  };
  for (let i = 0; i < t.length; i++) {
    const z = t[i];
    if (vUvozovkach) {
      if (z === '"') {
        if (t[i + 1] === '"') { pole += '"'; i++; } else vUvozovkach = false;
      } else {
        if (z === '\n') radek++;
        pole += z;
      }
      continue;
    }
    if (z === '"' && pole === '' && !bylaUvozovka) { vUvozovkach = true; bylaUvozovka = true; continue; }
    if (z === oddelovac) { konecPole(); continue; }
    if (z === '\r') {
      if (t[i + 1] === '\n') i++;
      konecRadku(); radek++; zacatek = radek; continue;
    }
    if (z === '\n') { konecRadku(); radek++; zacatek = radek; continue; }
    pole += z;
  }
  if (pole !== '' || bunky.length || bylaUvozovka) konecRadku();
  return radky;
}

const jePrazdny = (r) => r.bunky.every((b) => b.trim() === '');

/**
 * Odhadne oddělovač: ten, který dá na prvních řádcích nejvíc sloupců a zároveň stejný počet
 * na většině řádků. Když nic nevyjde, čárka.
 */
export function detekujOddelovac(text) {
  const t = ocisti(text);
  const vzorek = t.split(/\r?\n/).filter((r) => r.trim() !== '').slice(0, 30).join('\n');
  let nej = { oddelovac: ',', skore: 0 };
  for (const o of ODDELOVACE) {
    const radky = rozdelCsv(vzorek, o).filter((r) => !jePrazdny(r));
    if (!radky.length) continue;
    const pocty = radky.map((r) => r.bunky.length);
    const cetnost = new Map();
    for (const p of pocty) cetnost.set(p, (cetnost.get(p) || 0) + 1);
    // nejčastější počet sloupců (aspoň 2) a kolik řádků ho má
    let sloupcu = 0; let shod = 0;
    for (const [p, n] of cetnost) if (p >= 2 && (n > shod || (n === shod && p > sloupcu))) { sloupcu = p; shod = n; }
    const skore = sloupcu >= 2 ? shod * 1000 + sloupcu : 0;
    if (skore > nej.skore) nej = { oddelovac: o, skore };
  }
  return nej.oddelovac;
}

/**
 * Načte CSV jako tabulku s hlavičkou.
 * @param {string} text
 * @param {{ oddelovac?: string, hlavicka?: number|((bunky: string[]) => boolean) }} [volby]
 *   hlavicka – pořadí řádku s hlavičkou mezi neprázdnými řádky (od 0), nebo funkce, která hlavičku pozná
 *              (pro exporty s úvodními řádky). Výchozí: první neprázdný řádek.
 * @returns {{ oddelovac: string, hlavicka: string[], hlavickaRadek: number|null, radky: Array<{cislo:number, bunky:string[]}>, pred: Array<{cislo:number, bunky:string[]}> }}
 *   radky – datové řádky pod hlavičkou (prázdné řádky vynechané); pred – řádky nad hlavičkou
 */
export function nactiTabulku(text, { oddelovac, hlavicka = 0 } = {}) {
  const o = oddelovac || detekujOddelovac(text);
  const vse = rozdelCsv(text, o).filter((r) => !jePrazdny(r));
  let index = -1;
  if (typeof hlavicka === 'function') index = vse.findIndex((r) => hlavicka(r.bunky.map((b) => b.trim())));
  else if (hlavicka < vse.length) index = hlavicka;
  if (index < 0) return { oddelovac: o, hlavicka: [], hlavickaRadek: null, radky: [], pred: vse };
  return {
    oddelovac: o,
    hlavicka: jedinecneNazvy(vse[index].bunky.map((b) => b.trim())),
    hlavickaRadek: vse[index].cislo,
    radky: vse.slice(index + 1),
    pred: vse.slice(0, index),
  };
}

/** Dva sloupce se stejným názvem (Price, Currency, Total, Currency) by nešly rozlišit: druhý dostane „Currency (2)“. */
function jedinecneNazvy(nazvy) {
  const pouzite = new Set(nazvy);
  const videne = new Set();
  return nazvy.map((n) => {
    if (n === '' || !videne.has(n)) { videne.add(n); return n; }
    let i = 2;
    while (pouzite.has(`${n} (${i})`)) i++;
    pouzite.add(`${n} (${i})`);
    return `${n} (${i})`;
  });
}

/** Řádek tabulky jako objekt { názevSloupce: hodnota } (hodnoty oříznuté). */
export function radekJakoObjekt(hlavicka, bunky) {
  const o = {};
  hlavicka.forEach((h, i) => { if (h !== '' && !(h in o)) o[h] = (bunky[i] ?? '').trim(); });
  return o;
}

/** Zapíše tabulku jako CSV (pro vzorovou šablonu a testy). Pole s oddělovačem, uvozovkou nebo koncem řádku obalí. */
export function zapisCsv(radky, oddelovac = ';') {
  const pole = (h) => {
    const s = String(h ?? '');
    return s.includes(oddelovac) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return radky.map((r) => r.map(pole).join(oddelovac)).join('\n') + '\n';
}

/**
 * Převede bajty souboru na text. UTF-8 (i s BOM); když soubor není platné UTF-8,
 * zkusí Windows-1250 (starší české exporty z Excelu).
 * @param {ArrayBuffer|Uint8Array} bajty
 * @returns {{ text: string, kodovani: string }}
 */
export function dekodujSoubor(bajty) {
  const data = bajty instanceof Uint8Array ? bajty : new Uint8Array(bajty);
  if (data[0] === 0xff && data[1] === 0xfe) return { text: new TextDecoder('utf-16le').decode(data), kodovani: 'UTF-16' };
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(data), kodovani: 'UTF-8' };
  } catch {
    return { text: new TextDecoder('windows-1250').decode(data), kodovani: 'Windows-1250' };
  }
}
