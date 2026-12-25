// Refixační kalkulačka – ukázkový výsledek spočítaný při buildu stejným modulem jako v prohlížeči.
// Deterministické: „dnešek“ je při buildu meta.overeno, v prohlížeči skutečné datum.
import fs from 'node:fs';
import * as v from './vystup.js';

const cti = (soubor) => JSON.parse(fs.readFileSync(new URL(soubor, import.meta.url), 'utf8'));
const pravidla = cti('./rules.json');
const sazby = cti('./sazby.json');
const data = { pravidla, sazby };

const dnes = pravidla.meta.overeno;
const texty = v.vychoziTexty(data);
const { vstup, chyby, chybyFixaci, konec } = v.zkontroluj(texty, { dnes, zustatekRucne: false }, pravidla);
if (Object.keys({ ...chyby, ...chybyFixaci }).length) throw new Error(`Refixační kalkulačka: ukázkové zadání má chyby ${JSON.stringify({ ...chyby, ...chybyFixaci })}`);
texty.zustatekKonec = v.doPole(Math.round(konec.zustatek));

const pole = (klic) => {
  const p = v.POLE[klic];
  return { id: p.id, label: p.label, hodnota: texty[klic], jednotka: p.jednotka, inputmode: p.inputmode || 'numeric', napoveda: p.napoveda, chybaMisto: true };
};
const vystup = v.vystup(vstup, data);
const terminy = v.popisTerminu(vstup.konecFixace, null, pravidla, dnes);

export default {
  refixacni: {
    ...vystup,
    surove: undefined,
    dnes,
    sazby,
    pole: Object.fromEntries(Object.keys(v.POLE).map((k) => [k, pole(k)])),
    delky: pravidla.fixace.nabidkaLet.map((n) => ({ hodnota: n, text: v.roky(n), vybrano: n === vstup.fixaceLet })),
    konecFixace: vstup.konecFixace,
    konecText: v.konecText(konec, vstup.konecFixace),
    shrnuti: v.shrnuti(vstup),
    fixace: vystup.fixace.map((f) => ({ ...f, id: v.poleFixace(f.roky).id, label: v.poleFixace(f.roky).label, sazba: texty[`fix-${f.roky}`] })),
    terminy: { ...terminy },
    // Do stránky jde z datového souboru sazeb jen to, co prohlížeč potřebuje
    sazbyKlient: { skupiny: sazby.skupiny.map(({ doLet, sazba }) => ({ doLet, sazba })), rozpetiBodu: sazby.rozpetiBodu },
  },
};
