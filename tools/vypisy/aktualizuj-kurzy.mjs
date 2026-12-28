#!/usr/bin/env node
// Stáhne denní kurzy devizového trhu ČNB a uloží je jako datový modul webu
// src/js/vypisy/kurzy-data.js. Web kurzy za běhu odjinud nestahuje.
//
// Použití:
//   node tools/vypisy/aktualizuj-kurzy.mjs                 # stáhne roky OD..letos z cnb.cz
//   node tools/vypisy/aktualizuj-kurzy.mjs --slozka <dir>  # vezme už stažené soubory <rok>.txt
//   node tools/vypisy/aktualizuj-kurzy.mjs --dry-run       # nic nezapisuje
//
// Zdroj: ČNB, kurzy devizového trhu, roční soubory
// https://www.cnb.cz/cs/financni-trhy/devizovy-trh/kurzy-devizoveho-trhu/kurzy-devizoveho-trhu/rok.txt?rok=RRRR
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export const ZDROJ = 'https://www.cnb.cz/cs/financni-trhy/devizovy-trh/kurzy-devizoveho-trhu/kurzy-devizoveho-trhu/rok.txt';
export const MENY = ['USD', 'EUR', 'GBP', 'CHF', 'PLN', 'CAD', 'AUD', 'JPY', 'SEK', 'NOK', 'DKK', 'HUF'];
export const OD = 2013;
const KOREN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CIL = path.join(KOREN, 'src/js/vypisy/kurzy-data.js');

/**
 * Roční soubor ČNB → { dny: 'MMDDMMDD…', USD: [..], EUR: [..] } (kurz v Kč za 1 jednotku měny).
 * Hlavička se může v průběhu roku změnit (přibude nebo ubude měna), proto se čte průběžně.
 */
export function zpracujRok(text, meny = MENY) {
  let hlavicka = null;
  const dny = [];
  const kurzy = Object.fromEntries(meny.map((m) => [m, []]));
  for (const radek of text.split(/\r?\n/)) {
    if (!radek.trim()) continue;
    const b = radek.split('|');
    if (b[0] === 'Datum') {
      hlavicka = b.slice(1).map((x) => { const [mnozstvi, kod] = x.trim().split(' '); return { mnozstvi: Number(mnozstvi), kod }; });
      continue;
    }
    const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(b[0]);
    if (!m || !hlavicka) throw new Error(`Nečekaný řádek: ${radek.slice(0, 40)}`);
    dny.push(m[2] + m[1]);
    for (const mena of meny) {
      const i = hlavicka.findIndex((x) => x.kod === mena);
      const hodnota = i < 0 ? NaN : Number(String(b[i + 1]).replace(',', '.')) / hlavicka[i].mnozstvi;
      kurzy[mena].push(Number.isFinite(hodnota) ? Math.round(hodnota * 1e6) / 1e6 : null);
    }
  }
  if (!dny.length) throw new Error('Soubor neobsahuje žádné kurzy.');
  return { dny: dny.join(''), ...kurzy };
}

/**
 * Roční texty { rok: text } → obsah kurzy-data.js. Začátkem ledna nový rok ještě žádný kurz nemá (soubor je prázdný
 * nebo opakuje starý rok): poslední rok se pak vynechá, jinak by se nedoplnil ani konec prosince.
 */
export function sestavData(texty, stazeno) {
  const roky = {};
  const seznam = Object.keys(texty).map(Number).sort((a, b) => a - b);
  for (const rok of seznam) {
    const radky = texty[rok].split(/\r?\n/).filter((r) => /^\d{2}\.\d{2}\.\d{4}\|/.test(r));
    if (rok === seznam.at(-1) && seznam.length > 1 && !radky.some((r) => r.slice(6, 10) === String(rok))) continue;
    if (radky.some((r) => r.slice(6, 10) !== String(rok))) throw new Error(`ČNB ${rok}: v souboru jsou dny jiného roku.`);
    roky[rok] = zpracujRok(texty[rok]);
  }
  const posledni = Object.keys(roky).map(Number).sort((a, b) => a - b).at(-1);
  const d = roky[posledni].dny;
  return { zdroj: ZDROJ, stazeno, od: `${seznam[0]}-01-01`, do: `${posledni}-${d.slice(-4, -2)}-${d.slice(-2)}`, meny: MENY, roky };
}

async function stahni(rok) {
  const res = await fetch(`${ZDROJ}?rok=${rok}`);
  if (!res.ok) throw new Error(`ČNB ${rok}: HTTP ${res.status}`);
  return res.text();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { slozka: { type: 'string' }, 'dry-run': { type: 'boolean' }, do: { type: 'string' } } });
  const posledniRok = Number(values.do) || new Date().getFullYear();
  const texty = {};
  for (let rok = OD; rok <= posledniRok; rok++) texty[rok] = values.slozka ? fs.readFileSync(path.join(values.slozka, `${rok}.txt`), 'utf8') : await stahni(rok);
  const data = sestavData(texty, new Date().toISOString().slice(0, 10));
  for (const [rok, r] of Object.entries(data.roky)) console.log(`${rok}: ${r.dny.length / 4} dní`);
  const stara = (await import(pathToFileURL(CIL).href).catch(() => null))?.default;
  const stejna = stara && JSON.stringify({ ...stara, stazeno: '' }) === JSON.stringify({ ...data, stazeno: '' });
  const modul = '// Denní kurzy devizového trhu ČNB (Kč za 1 jednotku měny). Generuje tools/vypisy/aktualizuj-kurzy.mjs,\n'
    + '// ručně neupravuj. Zdroj: Česká národní banka, kurzy devizového trhu (roční soubory).\n'
    + `export default JSON.parse(${JSON.stringify(JSON.stringify(data))});\n`;
  if (values['dry-run']) console.log(`Bez zápisu: ${modul.length} znaků, poslední den ${data.do}.`);
  else if (stejna) console.log(`Beze změny, poslední den ${data.do}.`);
  else { fs.writeFileSync(CIL, modul); console.log(`Zapsáno ${path.relative(KOREN, CIL)} (${modul.length} znaků, poslední den ${data.do}).`); }
}
