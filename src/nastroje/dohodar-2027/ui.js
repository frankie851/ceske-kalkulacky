// Dohodář 2027 – klientský modul: přečte formulář, zavolá výpočet a překreslí výsledek.
// Výpočet je ve vypocet.js, texty a HTML ve vystup.js. Nic se neukládá ani neodesílá.
import { prectiCislo } from '../../js/cislo-vstup.js';
import { kc } from '../../js/format.js';
import { modelDohody, vysledekHtml, oznameni, ikona } from './vystup.js';

const $ = (sel) => document.querySelector(sel);
const pravidla = JSON.parse($('#pravidla').textContent);
const sprite = $('#dohodar').dataset.sprite;
const form = $('#dohodar-formular');

function chybaOdmeny(n) {
  if (n === null) return 'Zadej hrubou odměnu za měsíc.';
  if (!Number.isInteger(n) || n < 1) return 'Zadej celé číslo bez haléřů, třeba 12 500.';
  if (n > pravidla.maxOdmena) return `Kalkulačka počítá odměny do ${kc(pravidla.maxOdmena)} měsíčně.`;
  return '';
}

function ukazChybu(zprava) {
  const pole = $('#odmena');
  const el = $('#odmena-chyba');
  pole.closest('.field').classList.toggle('is-error', Boolean(zprava));
  if (zprava) pole.setAttribute('aria-invalid', 'true');
  else pole.removeAttribute('aria-invalid');
  el.hidden = !zprava;
  el.querySelector('.error-text').textContent = zprava;
}

/** Chybné zadání: výsledek zůstane, ale řekne, pro jakou odměnu platí. Správné zadání ho celý překreslí. */
let platnaOdmena = pravidla.vychozi.odmena;
function oznacStaryVysledek() {
  clearTimeout(casovac);
  $('[data-lista-cislo]').textContent = '–';
  if ($('[data-stary]')) return;
  $('#vysledek').insertAdjacentHTML('afterbegin', `<p class="note" data-stary>${ikona('ikona-info', sprite)}<span>Tohle platí pro odměnu ${kc(platnaOdmena)}. Oprav částku a výsledek se přepočítá.</span></p>`);
}

let casovac = null;
function prepocitej() {
  const fd = new FormData(form);
  const ano = (nazev) => fd.get(nazev) === 'ano';
  const odmena = prectiCislo(fd.get('odmena'), { zaporne: false });
  const student = ano('student');
  const pojisteni = fd.get('pojisteni');
  const jinaPrace = !student && pojisteni === 'jinde'; // jiná práce = jiné příjmy, neptáme se dvakrát
  $('[data-pojisteni]').hidden = student; // za studenty platí stát, otázka by nic nezměnila
  $('[data-jine]').hidden = jinaPrace;
  const zprava = chybaOdmeny(odmena);
  ukazChybu(zprava);
  if (zprava) { oznacStaryVysledek(); return; }
  const model = modelDohody({
    typ: fd.get('typ'), odmena, student,
    prohlaseni: ano('prohlaseni'),
    pojisteni,
    mesice: Number(fd.get('mesice')),
    jine: jinaPrace || ano('jine'),
  }, pravidla);
  $('#dohodar-vysledek').innerHTML = vysledekHtml(model, pravidla, { sprite });
  platnaOdmena = odmena;
  $('[data-lista-cislo]').textContent = kc(model.mesic.cista);
  clearTimeout(casovac);
  casovac = setTimeout(() => { $('[data-oznameni]').textContent = oznameni(model); }, 800);
}

form.addEventListener('input', prepocitej);
form.addEventListener('change', prepocitej);
form.addEventListener('submit', (e) => { e.preventDefault(); prepocitej(); $('#vysledek').scrollIntoView(); });
prepocitej(); // prohlížeč mohl po návratu na stránku obnovit dřívější hodnoty polí
