// Hlídač časového testu – ovládání v prohlížeči. Společnou část (nahrání, kontrola, volby) řeší
// /js/vypisy/ui.js; tady se jen kreslí přehled nákupů, roční limit a simulace prodeje.
// Nic se neposílá ani neukládá.
import { spustVypisy, $, nastavText, nastavHtml, prekresli } from '../../js/vypisy/ui.js';
import { prectiKusy } from '../../js/vypisy/hodnoty.js';
import { prectiCislo } from '../../js/cislo-vstup.js';
import { rokDne } from '../../js/vypisy/dan.js';
import { vysledekHlidace, limityHtml, simulaceHtml, moznostiSimulace, napovedaCeny, doPole } from './vystup.js';

const pravidla = JSON.parse(document.getElementById('pravidla').textContent);
const form = $('[data-hc-sim-form]');
const pole = { aktivum: form.elements.aktivum, mnozstvi: form.elements.mnozstvi, cena: form.elements.cena, datum: form.elements.datum };
let kontext = null;
let upraveno = false; // uživatel už do simulace sáhl: jeho hodnoty se při přepočtu nepřepisují

function predvypln(moznost) {
  pole.mnozstvi.value = doPole(moznost.drzeno);
  pole.cena.value = moznost.posledni ? doPole(moznost.posledni.cena, 2) : '';
}

function kresliSimulaci() {
  const ctx = kontext;
  const moznosti = moznostiSimulace(ctx);
  // Nabídka aktiv podle toho, co se právě drží
  const zvolene = pole.aktivum.value;
  const seznam = moznosti.map((m) => m.hodnota);
  if (seznam.join('|') !== [...pole.aktivum.options].map((o) => o.value).join('|')) {
    pole.aktivum.replaceChildren(...moznosti.map((m) => Object.assign(document.createElement('option'), { value: m.hodnota, textContent: m.nazev })));
    if (seznam.includes(zvolene)) pole.aktivum.value = zvolene;
    else { upraveno = false; }
  }
  const moznost = moznosti.find((m) => m.hodnota === pole.aktivum.value);
  if (moznost && !upraveno) predvypln(moznost);
  if (!pole.datum.value || !upraveno) pole.datum.value = ctx.dnes;
  pole.datum.min = ctx.dnes;
  nastavText($('[data-hc-sim-cena-napoveda]'), napovedaCeny(moznost));
  nastavText($('[data-hc-sim-drzeno]'), moznost ? `Držíš ${doPole(moznost.drzeno)} ${moznost.aktivum}.` : '');
  const vstup = moznost ? { aktivum: moznost.aktivum, druh: moznost.druh, mnozstvi: prectiKusy(pole.mnozstvi.value), cenaZaKus: prectiCislo(pole.cena.value), datum: pole.datum.value } : null;
  prekresli($('[data-hc-sim]'), simulaceHtml(vstup, ctx));
}

form.addEventListener('input', (e) => {
  if (e.target === pole.aktivum) {
    const moznost = moznostiSimulace(kontext).find((m) => m.hodnota === pole.aktivum.value);
    if (moznost) predvypln(moznost);
  }
  upraveno = true;
  if (kontext) kresliSimulaci();
});
form.addEventListener('submit', (e) => e.preventDefault());

spustVypisy({
  priZmene(k) {
    kontext = { ...k, pravidla };
    const rok = rokDne(k.dnes);
    const t = vysledekHlidace(kontext);
    nastavText($('#vysledek-nadpis'), t.nadpis);
    nastavText($('[data-vysledek-cislo]'), t.cislo);
    nastavText($('[data-vysledek-popis]'), t.popis);
    nastavText($('[data-vysledek-vysvetleni]'), t.vysvetleni);
    nastavText($('[data-lista-cislo]'), t.lista.cislo);
    nastavText($('[data-lista-popis]'), t.lista.popis);
    prekresli($('[data-hc-detail]'), t.detail);
    nastavHtml($('[data-hc-limity]'), limityHtml(kontext));
    nastavText($('[data-hc-rok]'), String(rok));
    kresliSimulaci();
    k.ukazRozdily(rok);
  },
});
