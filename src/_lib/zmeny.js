// Stav zákona, který se ještě projednává, je na jediném místě: src/_data/zmeny2027.json.
// Průvodce Co se mi mění v roce 2027 má u takové změny v rules.json jen "stavZ": "<id záznamu>".
// Stav, datum účinnosti, poznámka, zdroj a nástroj se doplní při sestavení webu.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { datum } from '../js/format.js';
import { datumUcinnosti } from '../js/stav-pravidel.js';

const SOUBOR = fileURLToPath(new URL('../_data/zmeny2027.json', import.meta.url));
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Stav změny podle záznamu ze zmeny2027.json: { stavPredpisu, ucinnost, poznamka, zdroj, nastroj }. */
export function stavZeZaznamu(z) {
  const spolecne = { poznamka: `${z.kratce} Ověřeno k ${datum(z.overeno)}.`, zdroj: { nazev: z.zdroj.nazev, url: z.zdroj.url }, nastroj: z.nastroj ?? null };
  if (z.stav === 'navrh') return { stavPredpisu: 'v-procesu', ucinnost: null, ...spolecne };
  const od = datumUcinnosti(z);
  if (!['schvaleno', 'plati'].includes(z.stav) || !ISO.test(od ?? '')) {
    throw new Error(`zmeny2027.json, záznam ${z.id}: u vyhlášeného zákona musí být stav "schvaleno" nebo "plati" a datum účinnosti v poli platnostOd (RRRR-MM-DD).`);
  }
  return { stavPredpisu: 'vyhlaseno', ucinnost: od, ...spolecne };
}

/** Pravidla nástroje se stavem zákona doplněným ze společného záznamu; bez pole "stavZ" je nechá být. */
export function doplnStavZakona(pravidla, zaznamy = null) {
  if (!Array.isArray(pravidla.zmeny) || !pravidla.zmeny.some((z) => z.stavZ)) return pravidla;
  const seznam = zaznamy ?? JSON.parse(fs.readFileSync(SOUBOR, 'utf8'));
  return {
    ...pravidla,
    zmeny: pravidla.zmeny.map(({ stavZ, ...z }) => {
      if (!stavZ) return z;
      const zaznam = seznam.find((x) => x.id === stavZ);
      if (!zaznam) throw new Error(`rules.json, změna ${z.id}: v zmeny2027.json chybí záznam ${stavZ}.`);
      return { ...z, ...stavZeZaznamu(zaznam) };
    }),
  };
}
