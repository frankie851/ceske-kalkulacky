// Co se mi mění v roce 2027 – data pro stránku bez JavaScriptu: všechny změny a ukázkový výsledek.
import fs from 'node:fs';
import { nactiNastroje } from '../../_lib/nastroje.js';
import { doplnStavZakona } from '../../_lib/zmeny.js';
import { dnesIso, vyberZmeny } from './vyber.js';
import { vysledekHtml } from './vystup.js';

const pravidla = doplnStavZakona(JSON.parse(fs.readFileSync(new URL('./rules.json', import.meta.url), 'utf8')));
const vse = { skupiny: pravidla.skupiny.map((s) => s.id) };
// Bez skriptu nejde odpovídat, proto se ukážou všechny změny bez ohledu na doplňující otázky.
const bezPodminek = { ...pravidla, zmeny: pravidla.zmeny.map(({ jenKdyz, ...z }) => z) };

export default {
  zmenyPruvodce: {
    pocet: pravidla.zmeny.length,
    /** Nástroje, na které změny odkazují: [{ id, nazev, url }]. Prefix adres doplní šablona filtrem sPrefixem. */
    odkazy: nactiNastroje()
      .flatMap((n) => [n, ...(n.zalozky ?? [])])
      .filter((n) => pravidla.zmeny.some((z) => z.nastroj === n.id))
      .map(({ id, nazev, url }) => ({ id, nazev, url })),
    ukazka: (sprite, odkazy) => vysledekHtml(vyberZmeny(vse, bezPodminek), vse, pravidla, { dnes: dnesIso(), sprite, odkazy, ukazka: true }),
  },
};
