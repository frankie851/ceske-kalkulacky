// Ukázka pro stránky DAC8 zrcadla a Hlídače časového testu spočítaná při sestavení webu.
// Používá stejné moduly jako prohlížeč, takže stránka bez JavaScriptu ukáže stejný výsledek,
// jaký se po načtení objeví s JavaScriptem (a nic neposkočí). Běží jen v Node (čte soubory).
import fs from 'node:fs';
import { nactiSoubor, FORMATY, SABLONA_HLAVICKA } from '../../src/js/vypisy/formaty.js';
import { vychoziStav, spocitej } from '../../src/js/vypisy/jadro.js';
import { souboryHtml, kontrolaHtml } from '../../src/js/vypisy/vystup-import.js';
import { dnes } from '../../src/js/vypisy/hodnoty.js';
import { TYPY } from '../../src/js/vypisy/transakce.js';

const cti = (cesta) => fs.readFileSync(new URL(cesta, import.meta.url), 'utf8');

export const UKAZKA_NAZEV = 'ukazka.csv';

export function pripravUkazku({ zdanimTo = '/penize/zdanim-to/' } = {}) {
  const dane = JSON.parse(cti('../../src/nastroje/zdanim-to/rules.json'));
  const vypisy = JSON.parse(cti('../../src/js/vypisy/pravidla.json'));
  const zmeny = JSON.parse(cti('../../src/_data/zmeny2027.json'));
  const csv = cti('../../src/js/vypisy/vzory/ukazka.csv');
  const stav = vychoziStav();
  stav.nastaveni.metoda = dane.prodeje.prirazeni.vychozi;
  stav.soubory.push({ nazev: UKAZKA_NAZEV, vysledek: nactiSoubor({ nazev: UKAZKA_NAZEV, text: csv }) });
  const prostredi = { kurzy: null, vypisy };
  const v = spocitej(stav, prostredi);
  // Do stránky jdou jen části pravidel Zdaním to?, které výpočet prodejů potřebuje (bez dividend).
  const { dividendy, ...daneProStranku } = dane;
  const p = dane.prodeje.prirazeni;
  return {
    dane, vypisy, csv, stav, prostredi, v, dnes: dnes(),
    stavZakona: zmeny.find((z) => z.id === 'dac8'),
    spolecne: {
      daneProStranku, vypisy, csv, zdanimTo,
      souboryHtml: souboryHtml(v, { ukazka: true }),
      kontrolaHtml: kontrolaHtml(v, stav, { vypisy, zdanimTo }),
      prirazeni: p,
      metody: Object.entries(p.metody).map(([hodnota, m]) => ({ hodnota, text: m.nazev, vybrano: hodnota === stav.nastaveni.metoda, popis: m.popis })),
      zpusoby: Object.entries(dane.kurzy.zpusoby).map(([hodnota, z]) => ({ hodnota, text: z.nazev, vybrano: hodnota === stav.nastaveni.zpusobKurzu })),
      kurzy: dane.kurzy,
      stablecoiny: vypisy.stablecoiny,
      tokeny: Object.keys(vypisy.stablecoiny.tokeny).filter((k) => vypisy.stablecoiny.tokeny[k].emt).join(', '),
      mimoRozsah: vypisy.mimoRozsah,
      formaty: FORMATY.filter((f) => f.platforma).map((f) => ({ nazev: f.nazev, overeno: f.overeno !== false, dokumentace: f.dokumentace ?? [], vzor: f.vzor })),
      sloupce: SABLONA_HLAVICKA.join(', '),
      typy: Object.values(TYPY).map((t) => t.nazev.toLowerCase()).join(', '),
      druhy: Object.entries(dane.prodeje.druhy).map(([hodnota, d]) => ({ hodnota, text: d.nazev })),
    },
  };
}
