// Dohodář 2027 – ukázkový výsledek spočítaný při buildu stejným modulem jako v prohlížeči.
import fs from 'node:fs';
import { doplnParametry } from '../../_lib/parametry.js';
import { modelDohody, vysledekHtml } from './vystup.js';
import { kc } from '../../js/format.js';

const pravidla = doplnParametry(JSON.parse(fs.readFileSync(new URL('./rules.json', import.meta.url), 'utf8')));
const p = pravidla.parametry.roky[pravidla.rok];
const model = modelDohody(pravidla.vychozi, pravidla);

export default {
  dohodar: {
    vychozi: pravidla.vychozi,
    p,
    hodiny: pravidla.hodiny,
    mesice: Array.from({ length: 12 }, (_, i) => ({ hodnota: 12 - i, text: String(12 - i), vybrano: 12 - i === pravidla.vychozi.mesice })),
    cista: kc(model.mesic.cista),
    vysledek: (sprite) => vysledekHtml(model, pravidla, { sprite, ukazka: true }),
  },
};
