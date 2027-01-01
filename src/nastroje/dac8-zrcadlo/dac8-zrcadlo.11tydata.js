// DAC8 zrcadlo – ukázka spočítaná při sestavení webu stejnými moduly jako v prohlížeči.
// Stránka bez JavaScriptu ukáže výsledek pro vymyšlená data ze src/js/vypisy/vzory/ukazka.csv.
// Stav zákona se bere z jediného místa: src/_data/zmeny2027.json (záznam dac8).
import fs from 'node:fs';
import { pripravUkazku } from '../../../tools/vypisy/ukazka.mjs';
import { rokyZrcadla, vystupA, vystupB, hlavaZrcadla } from './vystup.js';
import { rozdilyVoleb, rozdilyHtml } from '../../js/vypisy/vystup-import.js';
import { datum } from '../../js/format.js';
import { stavPravidla, datumUcinnosti } from '../../js/stav-pravidel.js';

const pravidla = JSON.parse(fs.readFileSync(new URL('./rules.json', import.meta.url), 'utf8'));
const u = pripravUkazku();
const z = u.stavZakona;
const ctx = { v: u.v, stav: u.stav, dane: u.dane, vypisy: u.vypisy, pravidla, stavZakona: z, dnes: u.dnes, ukazka: true, zdanimTo: u.spolecne.zdanimTo };
const { roky } = rokyZrcadla(ctx);
const rok = roky[0] ?? z.prvniObdobi;
const stav = (p) => { const x = stavPravidla(p); return { typ: x.typ, text: x.text }; };

// Pruh se stavem zákona: text podle stavu záznamu, žádné datum ani lhůta tu není natvrdo.
const TITULKY = {
  navrh: 'Český zákon o hlášení kryptoburz zatím neplatí',
  schvaleno: 'Český zákon o hlášení kryptoburz je vyhlášený',
  plati: 'Český zákon o hlášení kryptoburz platí',
};
const pruh = {
  typ: z.stav === 'navrh' ? 'navrh' : 'info',
  titulek: `${TITULKY[z.stav] ?? 'Stav zákona o hlášení kryptoburz'} (ověřeno k ${datum(z.overeno)})`,
  kratce: z.kratce,
  lhuta: `Počítá s tím, že burzy poprvé nahlásí rok ${z.prvniObdobi}, a to do ${datum(z.lhutaOznameni)}. ${z.stav === 'navrh' ? `Účinný má být ${z.ucinnost}` : `Účinný je od ${datum(datumUcinnosti(z))}`}.`,
  smernice: `${z.smernice.nazev} platí a státy ji mají používat od ${datum(z.smernice.pouzitiOd)}. ${z.financniSprava}`,
  zbyva: z.zbyva,
  zdroj: z.zdroj,
};

export default {
  patickaPoznamka: `Nejde o daňové poradenství. Stav zákona ověřen k ${datum(z.overeno)}.`,
  dz: {
    overeno: pravidla.meta.overeno,
    vy: u.spolecne,
    rozdily: rozdilyHtml(rozdilyVoleb(u.stav, u.prostredi, rok, u.dane, { druh: 'kryptoaktivum' }), rok),
    pruh,
    stavZakona: { stav: z.stav, prvniObdobi: z.prvniObdobi, overeno: z.overeno },
    roky: (roky.length ? roky : [rok]).map((r) => ({ hodnota: r, text: String(r), vybrano: r === rok })),
    hlava: hlavaZrcadla(ctx, rok),
    a: vystupA(ctx, rok),
    b: vystupB(ctx, rok),
    hlaseni: { ...pravidla.hlaseni, stitek: stav(pravidla.hlaseni) },
    rozdilyHlaseni: { ...pravidla.rozdily, stitek: stav(pravidla.rozdily) },
    nevidi: { ...pravidla.coUradNevidi, stitek: stav(pravidla.coUradNevidi) },
    sdeleni: { ...pravidla.sdeleniUzivateli, stitek: stav(pravidla.sdeleniUzivateli) },
    koho: { ...pravidla.kohoSeTyka, stitek: stav(pravidla.kohoSeTyka) },
    cennePapiry: { ...pravidla.cennePapiry, stitek: stav(pravidla.cennePapiry) },
    seznam: pravidla.kontrolniSeznam,
  },
};
