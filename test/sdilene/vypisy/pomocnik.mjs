// Pomůcky testů společného základu (DAC8 zrcadlo a Hlídač časového testu).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import data from '../../../src/js/vypisy/kurzy-data.js';
import { nactiSoubor, otazkaNaMenu, potvrzeniMeny } from '../../../src/js/vypisy/formaty.js';
import { vychoziStav, spocitej, pripravKurzy } from '../../../src/js/vypisy/jadro.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';

export const KOREN = fileURLToPath(new URL('../../../', import.meta.url));
export const cti = (cesta) => readFileSync(KOREN + cesta, 'utf8');
export const DANE = JSON.parse(cti('src/nastroje/zdanim-to/rules.json'));
export const VYPISY = JSON.parse(cti('src/js/vypisy/pravidla.json'));
export const KURZY_DATA = data;
export const kurzy = pripravKurzy(data, DANE, VYPISY);

/** Hlavička vzorové šablony. */
export const H = 'datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;poplatek;mena_poplatku;hodnota;mena_hodnoty;platforma;poznamka';

/** Soubor ve vzorové šabloně z řádků (bez hlavičky). */
export const soubor = (radky, nazev = 'vypis.csv') => ({ nazev, vysledek: nactiSoubor({ nazev, text: `${H}\n${radky.join('\n')}\n` }) });

/** Stav z řádků šablony + volitelné úpravy (nastaveni, rucni, rozhodnuti, povahy, rucniOceneni). */
export function stavZ(radky, upravy = {}) {
  const s = vychoziStav();
  s.soubory.push(soubor(radky));
  const { nastaveni, ...ostatni } = upravy;
  Object.assign(s, ostatni);
  Object.assign(s.nastaveni, nastaveni || {});
  return s;
}

/** Celý výpočet: stav → loty a kusy prodejů → vyhodnocení roku pravidly Zdaním to?. */
export function vypocet(radky, rok, upravy) {
  const v = spocitej(stavZ(radky, upravy), { kurzy, vypisy: VYPISY });
  return { v, rokVysledek: vyhodnotRok(v.realizace, rok, DANE, { emt: v.emt }) };
}

/** Porovnání čísel s tolerancí (částky v Kč na haléře, množství na 1e-9). */
export const bliz = (a, b, tol = 0.005) => Math.abs(a - b) <= tol;

/**
 * Pravidlo „otázka vždy“: u cizí měny ve sloupci, který podle názvu k částce nepatří, se měna částky potvrzuje
 * pokaždé (potvrzeniMeny). Starší testy zkoušejí otázky podložené čísly ze souboru (otazkaNaMenu); aby dál zkoušely
 * totéž, tohle obecné potvrzení za ně odklikne pomocník. Kde test píše „průvodce se neptá“, znamená to od teď
 * „neptá se na nic dalšího“. Otázku podloženou čísly pomocník nepotvrzuje nikdy. Samotné pravidlo hlídá
 * revize-02-otazka-vzdy.test.js.
 */
export function potvrdOtazkuVzdy(mapovani, tabulka) {
  if (otazkaNaMenu(tabulka, mapovani)) return;
  const vzdy = potvrzeniMeny(tabulka, mapovani);
  if (vzdy) mapovani.menaPotvrzena = vzdy.klic;
}
