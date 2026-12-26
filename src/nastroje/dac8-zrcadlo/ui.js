// DAC8 zrcadlo – ovládání v prohlížeči. Společnou část (nahrání, kontrola, volby) řeší
// /js/vypisy/ui.js; tady se jen kreslí roční souhrn a závěry. Nic se neposílá ani neukládá.
import { spustVypisy, $, nastavText, prekresli } from '../../js/vypisy/ui.js';
import { rokyZrcadla, vystupA, vystupB, hlavaZrcadla } from './vystup.js';

const pravidla = JSON.parse(document.getElementById('pravidla').textContent);
const stavZakona = JSON.parse(document.getElementById('stav-zakona').textContent);
const vyber = $('[data-dz-rok]');
let kontext = null;

function kresli() {
  const ctx = kontext;
  const { roky } = rokyZrcadla(ctx);
  const nabidka = roky.length ? roky : [stavZakona.prvniObdobi];
  const zvoleny = Number(vyber.value);
  if (nabidka.join('|') !== [...vyber.options].map((o) => o.value).join('|')) {
    vyber.replaceChildren(...nabidka.map((r) => Object.assign(document.createElement('option'), { value: String(r), textContent: String(r) })));
    vyber.value = String(nabidka.includes(zvoleny) ? zvoleny : nabidka[0]);
  }
  const rok = Number(vyber.value);
  const h = hlavaZrcadla(ctx, rok);
  nastavText($('#vysledek-nadpis'), h.nadpis);
  nastavText($('[data-vysledek-cislo]'), h.cislo);
  nastavText($('[data-vysledek-popis]'), h.popis);
  nastavText($('[data-vysledek-vysvetleni]'), h.vysvetleni);
  nastavText($('[data-lista-cislo]'), h.lista.cislo);
  nastavText($('[data-lista-popis]'), h.lista.popis);
  prekresli($('[data-dz-a]'), vystupA(ctx, rok));
  prekresli($('[data-dz-b]'), vystupB(ctx, rok));
  // Zrcadlo je jen o kryptu: porovnání voleb počítá daň ze stejných prodejů jako závěry na stránce.
  ctx.ukazRozdily(rok, { druh: 'kryptoaktivum' });
}

vyber.addEventListener('change', () => { if (kontext) kresli(); });

spustVypisy({
  priZmene(k) {
    kontext = { ...k, pravidla, stavZakona };
    kresli();
  },
});
