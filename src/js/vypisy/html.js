// Pomůcky pro skládání HTML výsledků (čistý ES modul bez DOM). Stejné funkce používá build
// (ukázka bez JavaScriptu) i prohlížeč, aby stránka po načtení neposkočila.
import { cislo, datum } from '../format.js';
import { stitekHtml, jeStav } from '../stav-pravidel.js';

/** Escapování textu do HTML. */
export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[z]);

/** Počet jednotek aktiva: až 8 desetinných míst bez koncových nul (0,0302; 1,5; 20). */
export function mnozstvi(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '–';
  const zaokrouhlene = Math.round(n * 1e8) / 1e8;
  let des = 0;
  while (des < 8 && Math.round(zaokrouhlene * 10 ** des) / 10 ** des !== zaokrouhlene) des++;
  return cislo(zaokrouhlene, des);
}

/** Množství s kódem aktiva: „0,0302 BTC“ (pevná mezera). */
export const kusy = (n, aktivum) => `${mnozstvi(n)}\u00a0${esc(aktivum)}`;

/**
 * Jména aktiv do textů a nabídek. Akcie a kryptoaktivum můžou mít stejnou zkratku (DASH), pak se druh připíše.
 * @param {Array<{ aktivum: string, druh: string }>} polozky – vše, co se ukazuje pohromadě
 * @returns {(aktivum: string, druh: string) => string} text bez HTML
 */
export function jmenaAktiv(polozky) {
  const druhy = new Map();
  for (const p of polozky) druhy.set(p.aktivum, (druhy.get(p.aktivum) ?? new Set()).add(p.druh));
  return (aktivum, druh) => (druhy.get(aktivum)?.size > 1 ? `${aktivum} (${druh === 'cenny-papir' ? 'cenný papír' : 'krypto'})` : aktivum);
}

/** Štítek stavu pravidla (Platí / Nejasné / Návrh…); neznámý stav = neověřeno. */
export const stitek = (stav, text) => stitekHtml(jeStav(stav) ? stav : 'neovereno', { trida: 'vy-stav', ...(text ? { text } : {}) });

/** Datum a čas záznamu česky: „15. 9. 2025“ nebo „15. 9. 2025 9:30“. */
export function denCas(t) {
  const cas = String(t.cas ?? '').slice(11, 16);
  return cas && cas !== '00:00' ? `${datum(t.datum)}\u00a0${cas.replace(/^0/, '')}` : datum(t.datum);
}

/** Skloňování podle počtu: tvar(1, 'řádek', 'řádky', 'řádků'). */
export const tvar = (n, jeden, dva, pet) => (n === 1 ? jeden : n >= 2 && n <= 4 ? dva : pet);
export const pocet = (n, jeden, dva, pet) => `${cislo(n)}\u00a0${tvar(n, jeden, dva, pet)}`;

/**
 * Tabulka se stejnými třídami jako makro tabulka (komponenty/vysledky.njk).
 * @param {{ caption, sloupce: string[], radky: string[][], vpravo?: number[], stack?: boolean, trida?: string }} p
 *   buňky jsou hotové HTML (texty escapuj předem); první buňka je záhlaví řádku
 */
export function tabulka({ caption, sloupce, radky, vpravo = [], stack = true, trida = '' }) {
  const r = (i) => (vpravo.includes(i) ? ' class="r"' : '');
  const hlava = sloupce.map((s, i) => `<th scope="col"${r(i)}>${esc(s)}</th>`).join('');
  const telo = radky.map((radek) => `<tr>${radek.map((b, i) => (i === 0
    ? `<th scope="row">${b}</th>`
    : `<td${r(i)}${stack ? ` data-label="${esc(sloupce[i])}"` : ''}>${b}</td>`)).join('')}</tr>`).join('');
  return `<div class="table-wrap${trida ? ` ${trida}` : ''}" role="region" aria-label="Tabulka: ${esc(caption)}" tabindex="0">`
    + `<table${stack ? ' class="stack-table"' : ''}><caption>${esc(caption)}</caption><thead><tr>${hlava}</tr></thead><tbody>${telo}</tbody></table></div>`;
}

/** Soubory, které čekají na určení sloupců v průvodci: v žádném výsledku nejsou. */
export const cekajiciSoubory = (v) => (v.soubory ?? []).filter((s) => s.cekaNaMapovani).map((s) => s.nazev);
const vyjmenuj = (nazvy) => nazvy.map((n) => `„${n}“`).join(', ');

/** Věta do výsledku, když nějaký soubor ještě není načtený, jinak ''. Bez HTML. */
export function vetaCeka(v) {
  const n = cekajiciSoubory(v);
  return n.length ? `Výsledek je bez ${tvar(n.length, 'souboru', 'souborů', 'souborů')} ${vyjmenuj(n)}: ${tvar(n.length, 'čeká', 'čekají', 'čekají')} na určení sloupců v kroku 1.` : '';
}
/** Totéž krátce na začátek spodní lišty: „Bez 1 souboru: “, jinak ''. */
export const listaCeka = (v) => { const n = cekajiciSoubory(v).length; return n ? `Bez ${n} ${tvar(n, 'souboru', 'souborů', 'souborů')}: ` : ''; };
/** Totéž jako výrazné upozornění (HTML), jinak ''. */
export const varovaniCeka = (v) => (vetaCeka(v) ? `<p class="vy-varovani"><strong>${esc(vetaCeka(v))}</strong> Dokud ${cekajiciSoubory(v).length === 1 ? 'ho' : 'je'} nenačteš, nemusí závěry sedět.</p>` : '');

/** Seznam zpráv (ul.vy-seznam). Položky jsou hotové HTML. */
export const seznam = (polozky, trida = 'vy-seznam') => (polozky.length ? `<ul class="${trida}">${polozky.map((p) => `<li>${p}</li>`).join('')}</ul>` : '');
