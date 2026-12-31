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
/** Krátce, proč soubor nejde načíst (nejdeNacist ze spocitej). */
export const procNejde = (kod) => (kod === 'v-textu' ? 'počet kusů je jen v textu' : 'na jednom řádku je nákup i prodej');
/** Z nich ty, které nástroj neumí (viz procNejde). */
export const nenactitelneSoubory = (v) => (v.soubory ?? []).filter((s) => s.nejdeNacist).map((s) => s.nazev);
const vyjmenuj = (nazvy) => nazvy.map((n) => `„${n}“`).join(', ');

/** Totéž, ale jen s nepřečtenými řádky, které můžou patřit k danému druhu. Řádek z výpisu akcií se krypta netýká. */
export const proDruh = (v, druh) => ({ ...v, nerozpoznane: (v.nerozpoznane ?? []).filter((x) => !x.druh || x.druh === druh) });
/** Kolik řádků z načtených souborů nástroj nepřečetl. Ve výsledku nejsou, a může mezi nimi být i prodej. */
export const neprectenych = (v) => (v.nerozpoznane ?? []).length;
/** Je mezi nepřečtenými řádky štěpení nebo jiná akce, po které nesedí počty kusů? */
const jeKorporatni = (v) => (v.nerozpoznane ?? []).some((x) => x.korporatni);
const VETA_STEPENI = 'Ve výpisu je štěpení, spojení nebo jiná změna počtu kusů. Nástroj ji nepočítá, takže u toho titulu nesedí počet kusů, nákupní cena ani daň.';

/**
 * Co ve výsledku chybí. Dokud něco chybí, nesmí nástroj tvrdit „vejdeš se do limitu“.
 * @returns {null | { soubory: boolean, radky: boolean, zeCeho: string }} zeCeho = z čeho výsledek je („podle …“)
 */
export function chybiVeVysledku(v) {
  const [soubory, radky] = [cekajiciSoubory(v).length > 0, neprectenych(v) > 0];
  return soubory || radky ? { soubory, radky, zeCeho: soubory ? 'načtených souborů' : 'přečtených řádků' } : null;
}

const bezSouboru = (n, proc) => (n.length ? `Výsledek je bez ${tvar(n.length, 'souboru', 'souborů', 'souborů')} ${vyjmenuj(n)}: ${proc}.` : '');
function vetaSouboru(v) {
  const nejdou = nenactitelneSoubory(v);
  const cekaji = cekajiciSoubory(v).filter((n) => !nejdou.includes(n));
  return [bezSouboru(cekaji, `${tvar(cekaji.length, 'čeká', 'čekají', 'čekají')} na určení sloupců v kroku 1`), bezSouboru(nejdou, `nástroj ${nejdou.length === 1 ? 'ho' : 'je'} neumí načíst, v kroku 1 je proč`)].filter(Boolean).join(' ');
}
const vetaRadku = (n) => (n ? `Výsledek je bez ${pocet(n, 'řádku', 'řádků', 'řádků')}, ${tvar(n, 'kterému', 'kterým', 'kterým')} nástroj nerozumí. Zkontroluj ${tvar(n, 'ho', 'je', 'je')} v kroku 2.` : '');

/** Věta do výsledku, když nějaký soubor ještě není načtený nebo se některé řádky nepřečetly, jinak ''. Bez HTML. */
export const vetaCeka = (v) => [vetaSouboru(v), vetaRadku(neprectenych(v)), jeKorporatni(v) ? VETA_STEPENI : ''].filter(Boolean).join(' ');
/** Totéž krátce na začátek spodní lišty: „Bez 1 souboru: “ nebo „Bez 2 řádků: “, jinak ''. */
export function listaCeka(v) {
  const [soubory, radky] = [cekajiciSoubory(v).length, neprectenych(v)];
  return soubory ? `Bez ${soubory} ${tvar(soubory, 'souboru', 'souborů', 'souborů')}: ` : radky ? `Bez ${pocet(radky, 'řádku', 'řádků', 'řádků')}: ` : '';
}
/** Totéž jako výrazné upozornění (HTML), jinak ''. */
export function varovaniCeka(v) {
  const soubory = cekajiciSoubory(v);
  const radky = neprectenych(v);
  return [
    soubory.length && `<strong>${esc(vetaSouboru(v))}</strong> Dokud ${soubory.length === 1 ? 'ho' : 'je'} nenačteš, nemusí závěry sedět.`,
    radky && `<strong>${esc(vetaRadku(radky))}</strong> Když je mezi nimi nákup nebo prodej, závěry nesedí.`,
    jeKorporatni(v) && `<strong>${esc(VETA_STEPENI)}</strong> Podrobnosti jsou v kroku 2.`,
  ].filter(Boolean).map((t) => `<p class="vy-varovani">${t}</p>`).join('');
}

/** Seznam zpráv (ul.vy-seznam). Položky jsou hotové HTML. */
export const seznam = (polozky, trida = 'vy-seznam') => (polozky.length ? `<ul class="${trida}">${polozky.map((p) => `<li>${p}</li>`).join('')}</ul>` : '');
