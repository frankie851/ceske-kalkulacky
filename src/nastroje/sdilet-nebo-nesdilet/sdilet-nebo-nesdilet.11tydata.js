// Sdílet, nebo nesdílet? – ukázkový výsledek spočítaný při buildu stejnými moduly jako v prohlížeči.
import fs from 'node:fs';
import { rokDuchodovehoVeku } from './vypocet.js';
import { modelSdileni, vysledekHtml, napovedaOdchodu, zmenyLista, zdrojVeta } from './vystup.js';

const pravidla = JSON.parse(fs.readFileSync(new URL('./rules.json', import.meta.url), 'utf8'));
const v = pravidla.vychozi;

/** Výchozí zadání: rok odchodu se předvyplní podle důchodového věku. */
function vychoziZadani() {
  const osoba = (o) => ({ ...o, rokPriznani: rokDuchodovehoVeku(o.rokNarozeni, o.sloupec, pravidla).rok });
  return { rezim: v.rezim, a: osoba(v.a), b: osoba(v.b), rokSnatku: v.rokSnatku, rokKonce: v.rokKonce };
}

const zadani = vychoziZadani();
const model = modelSdileni(zadani, pravidla);
const sloupce = (vybrany) => pravidla.duchodovyVek.sloupce.map((s) => ({ hodnota: s.id, text: s.text, vybrano: s.id === vybrany }));

export default {
  sdilet: {
    zadani,
    z: pravidla.parametryRoku[pravidla.zakladniRok],
    rok: pravidla.zakladniRok,
    sloupce: { a: sloupce(zadani.a.sloupec), b: sloupce(zadani.b.sloupec) },
    napoveda: { a: napovedaOdchodu(zadani.a.rokNarozeni, zadani.a.sloupec, pravidla).text, b: napovedaOdchodu(zadani.b.rokNarozeni, zadani.b.sloupec, pravidla).text },
    pravidlaSdileni: pravidla.sdileni.pravidla.map((p) => ({ ...p, zdrojVeta: zdrojVeta(p.zdroj) })),
    zmeny: zmenyLista(model),
    vysledek: (sprite) => vysledekHtml(model, pravidla, { sprite, ukazka: true }),
  },
};
