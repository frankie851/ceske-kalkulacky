// Co se mi mění v roce 2027 – klientský modul průvodce: jedna otázka na obrazovku, pak výsledek.
// Výběr a štítky jsou ve vyber.js, HTML výsledku ve vystup.js. Nic se neukládá ani neodesílá.
import { esc } from '../../js/graf.js';
import { dnesIso, doplnujiciOtazky, vyberZmeny } from './vyber.js';
import { ikona, vysledekHtml } from './vystup.js';

const koren = document.getElementById('zmeny');
const app = document.getElementById('zmeny-app');
const pravidla = JSON.parse(document.getElementById('pravidla').textContent);
const odkazy = JSON.parse(koren.dataset.odkazy);
const { sprite } = koren.dataset;

const SKUPINY = {
  id: 'skupiny', typ: 'checkbox', kratce: 'Kdo jsi', nadpis: 'Co o tobě platí?',
  napoveda: 'Zaškrtni všechno, co sedí. Může toho být víc najednou.',
  moznosti: pravidla.skupiny.map((s) => ({ hodnota: s.id, text: s.nazev })),
  chyba: 'Zaškrtni aspoň jednu možnost.',
};

let odpovedi = { skupiny: [] };
let krok = 0;

const kroky = () => [SKUPINY, ...doplnujiciOtazky(odpovedi.skupiny, pravidla)];

function krokovac(seznam) {
  // Dokud není zvolená skupina, počet otázek se neví, proto první krok neslibuje „1 z 1“.
  const label = krok === 0
    ? '<span>Krok 1</span><span class="muted">Podle odpovědi přidáme nejvýš tři krátké otázky</span>'
    : `<span>Krok ${krok + 1} z ${seznam.length} · ${esc(seznam[krok].kratce)}</span>${seznam[krok + 1] ? `<span class="muted">Další: ${esc(seznam[krok + 1].kratce)}</span>` : ''}`;
  const body = krok === 0 ? '' : `<ol class="bar-steps" aria-label="Kroky průvodce">${seznam.map((o, i) => {
    const stav = i < krok ? ' class="done"' : i === krok ? ' class="current" aria-current="step"' : '';
    return `<li${stav}><span class="sr-only">${i + 1}. ${esc(o.kratce)}${i < krok ? ' – hotovo' : i === krok ? ' – právě tady' : ''}</span></li>`;
  }).join('')}</ol>`;
  return `<div class="bar-progress"><p class="bar-label">${label}</p>${body}</div>`;
}

function vykresliKrok({ fokus = true, chyba = '' } = {}) {
  const seznam = kroky();
  const o = seznam[krok];
  const typ = o.typ ?? 'radio';
  const zvolene = [].concat(odpovedi[o.id] ?? []);
  app.innerHTML = `${krokovac(seznam)}
<form class="quiz zmeny-krok" novalidate>
  <fieldset aria-describedby="krok-napoveda${chyba ? ' krok-chyba' : ''}">
    <legend><h2 class="quiz-q" id="krok-nadpis" tabindex="-1">${esc(o.nadpis)}</h2></legend>
    <p class="hint" id="krok-napoveda">${esc(o.napoveda)}</p>
    ${chyba ? `<p class="error-msg" id="krok-chyba">${ikona('ikona-vystraha', sprite)}<span><span class="sr-only">Chyba: </span>${esc(chyba)}</span></p>` : ''}
    <ul class="options">${o.moznosti.map((m, i) => `<li class="opt"><input type="${typ}" id="volba-${i}" name="volba" value="${esc(m.hodnota)}"${zvolene.includes(m.hodnota) ? ' checked' : ''}><label for="volba-${i}"><span class="box">${ikona('ikona-zaskrtnuti', sprite)}</span>${esc(m.text)}</label></li>`).join('')}</ul>
  </fieldset>
  <div class="quiz-actions">
    ${krok ? `<button type="button" class="btn btn-ghost" data-akce="zpet">${ikona('ikona-sipka-zpet', sprite)}Zpět</button>` : ''}
    <button type="submit" class="btn btn-primary">Pokračovat${ikona('ikona-sipka', sprite)}</button>
  </div>
</form>`;
  if (chyba) app.querySelector('input').focus();
  else if (fokus) app.querySelector('#krok-nadpis').focus();
}

function vykresliVysledek() {
  const zmeny = vyberZmeny(odpovedi, pravidla);
  app.innerHTML = `${vysledekHtml(zmeny, odpovedi, pravidla, { dnes: dnesIso(), sprite, odkazy })}
<div class="form-actions zmeny-akce">
  <button type="button" class="btn btn-primary" data-akce="tisk">Vytisknout nebo uložit jako PDF</button>
  <button type="button" class="btn btn-ghost" data-akce="upravit">Upravit odpovědi</button>
  <button type="button" class="btn btn-ghost" data-akce="znovu">Začít znovu</button>
</div>
<p class="hint">Pro PDF zvol v okně tisku místo tiskárny „Uložit jako PDF“.</p>`;
  app.querySelector('#vysledek-nadpis').focus();
}

app.addEventListener('submit', (e) => {
  e.preventDefault();
  const o = kroky()[krok];
  const hodnoty = new FormData(e.target).getAll('volba');
  if (!hodnoty.length) {
    vykresliKrok({ chyba: o.chyba ?? 'Vyber jednu možnost.' });
    return;
  }
  odpovedi[o.id] = o.typ === 'checkbox' ? hodnoty : hodnoty[0];
  krok += 1;
  if (krok < kroky().length) vykresliKrok();
  else vykresliVysledek();
});

app.addEventListener('click', (e) => {
  const akce = e.target.closest('[data-akce]')?.dataset.akce;
  if (akce === 'tisk') window.print();
  if (akce === 'zpet') { krok -= 1; vykresliKrok(); }
  if (akce === 'upravit') { krok = 0; vykresliKrok(); }
  if (akce === 'znovu') { odpovedi = { skupiny: [] }; krok = 0; vykresliKrok(); }
});

document.getElementById('zmeny-bez-js').remove();
vykresliKrok({ fokus: false });
