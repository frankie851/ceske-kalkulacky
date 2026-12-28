// Společné parametry daní a pojistného podle roku (src/_data/parametry.json).
// Nástroj si o ně řekne v rules.json: "parametry": ["2026", "2027"]. Při buildu se seznam roků
// nahradí samotnými hodnotami, takže je stránka dostane vložené spolu s ostatními pravidly.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const SOUBOR = fileURLToPath(new URL('../_data/parametry.json', import.meta.url));

/** Vrátí { overeno, roky: { '2027': { dppHranice: 12500, … } } } jen pro zadané roky. */
export function nactiParametry(roky) {
  const data = JSON.parse(fs.readFileSync(SOUBOR, 'utf8'));
  const vysledek = { overeno: data.meta.overeno, roky: {} };
  for (const rok of roky) {
    const sada = data.roky[rok];
    if (!sada) throw new Error(`parametry.json: chybí rok ${rok}.`);
    vysledek.roky[rok] = Object.fromEntries(Object.entries(sada).map(([k, p]) => [k, p.hodnota]));
  }
  return vysledek;
}

/** Pravidla nástroje (rules.json) s doplněnými parametry; bez pole "parametry" je nechá být. */
export function doplnParametry(pravidla) {
  return Array.isArray(pravidla.parametry)
    ? { ...pravidla, parametry: nactiParametry(pravidla.parametry) }
    : pravidla;
}
