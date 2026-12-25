// Refixační kalkulačka – klientský modul. Čte formulář, počítá přes vystup.js a přepisuje výsledky,
// které už vykreslil build. Pravidla bere z <script id="pravidla">, sazby z <script id="data-sazby">.
// Nic neukládá ani neodesílá, soubor .ics vzniká v prohlížeči.
import * as v from './vystup.js';
import { sazbyScenaru, sazbaProFixaci, jeDatum } from './calc.js';
import { vytvorIcs } from './kalendar.js';
import { downloadICS } from '../prijimacky/ics.js';
import { datum } from '../../js/format.js';

const pravidla = JSON.parse(document.getElementById('pravidla').textContent);
const sazby = JSON.parse(document.getElementById('data-sazby').textContent);
const koren = document.querySelector('[data-refixacni]');

const $ = (sel, od = document) => od.querySelector(sel);
const $$ = (sel, od = document) => [...od.querySelectorAll(sel)];
const text = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
const vstupy = Object.fromEntries(Object.entries(v.POLE).map(([k, p]) => [k, $(`#${p.id}`)]));
const konecEl = $('#rk-konec');
const fixaceEl = $('#rk-fixace');
const sdelenoEl = $('#rk-sdeleno');
const fixaceVstupy = Object.fromEntries(pravidla.fixace.porovnaniLet.map((r) => [r, $(`#${v.poleFixace(r).id}`)]));

/** Dnešní datum podle hodin zařízení (ne UTC). */
function dnesniDatum() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function nastavChybu(el, zprava) {
  const chyba = $(`#${el.id}-chyba`);
  el.closest('.field')?.classList.toggle('is-error', Boolean(zprava));
  if (zprava) el.setAttribute('aria-invalid', 'true');
  else el.removeAttribute('aria-invalid');
  if (chyba) {
    chyba.hidden = !zprava;
    text($('.error-text', chyba), zprava || '');
  }
}

/* ---------- co uživatel přepsal ručně ---------- */

let zustatekRucne = false;
const sazbyRucne = new Set();

function predvyplnSazby() {
  const s = sazbyScenaru(Number(fixaceEl.value), sazby);
  for (const { id } of v.SCENARE) if (!sazbyRucne.has(id)) vstupy[id].value = v.doPole(s[id]);
}
const predvyplnenaFixace = (r) => v.doPole(sazbaProFixaci(Number(r), sazby));

/* ---------- výpočet ---------- */

let casovac = null;
function prepocitej() {
  const dnes = dnesniDatum();
  text($('[data-dnes]'), datum(dnes));
  const texty = Object.fromEntries(Object.entries(vstupy).map(([k, el]) => [k, el.value]));
  texty.konecFixace = konecEl.value;
  texty.fixaceLet = fixaceEl.value;
  for (const [r, el] of Object.entries(fixaceVstupy)) texty[`fix-${r}`] = el.value;

  const { vstup, chyby, chybyFixaci, konec } = v.zkontroluj(texty, { dnes, zustatekRucne }, pravidla);
  for (const el of [...Object.values(vstupy), konecEl]) nastavChybu(el, chyby[el.id]);
  for (const el of Object.values(fixaceVstupy)) nastavChybu(el, chybyFixaci[el.id]);

  // Vymazané pole znamená „dopočítat“. Dokud je v něm kurzor, číslo nevracíme, aby šlo napsat jiné.
  if (!zustatekRucne && document.activeElement !== vstupy.zustatekKonec) {
    vstupy.zustatekKonec.value = konec ? v.doPole(Math.round(konec.zustatek)) : '';
  }
  text($('[data-konec]'), konec ? v.konecText(konec, vstup.konecFixace) : 'Zůstatek dopočítáme, až bude zadání úplné.');
  $('[data-vratit-zustatek]').hidden = !zustatekRucne;
  $('[data-vratit-sazby]').hidden = sazbyRucne.size === 0;
  $('[data-vratit-fixace]').hidden = Object.entries(fixaceVstupy).every(([r, el]) => el.value === predvyplnenaFixace(r));

  prepocitejTerminy(dnes);

  const pocet = Object.keys(chyby).length;
  const hlaska = $('[data-neplatne]');
  text(hlaska, pocet ? v.hlaskaChyb(pocet) : '');
  hlaska.hidden = !pocet;
  $('#vysledek').hidden = Boolean(pocet);
  for (const el of $$('[data-vysledky]')) el.hidden = Boolean(pocet);
  clearTimeout(casovac);
  if (pocet) {
    $('[data-kontrola]').hidden = true;
    text($('[data-lista-cislo]'), '–');
    text($('[data-lista-popis]'), 'Oprav zadání');
    return;
  }

  const r = v.vystup(vstup, { pravidla });
  const karta = $('#vysledek');
  text($('.result-kicker', karta), r.vysledek.kicker);
  text($('[data-vysledek-cislo]', karta), r.vysledek.cislo);
  text($('[data-vysledek-popis]', karta), r.vysledek.popis);
  text($('[data-vysledek-vysvetleni]', karta), r.vysledek.vysvetleni);
  $$('.stats > li', karta).forEach((li, i) => {
    text($('b', li), r.vysledek.statistiky[i].hodnota);
    text($('span', li), r.vysledek.statistiky[i].popis);
  });
  casovac = setTimeout(() => text($('[data-oznameni]', karta), `${r.vysledek.nadpis}: ${r.vysledek.cislo}, ${r.vysledek.popis}.`), 800);

  $('[data-tabulka-scenaru]').innerHTML = r.tabulkaScenaru;
  text($('[data-mimoradna-uvod]'), r.mimoradna.uvod);
  $('[data-tabulka-mimoradna]').innerHTML = r.mimoradna.tabulka;
  for (const f of r.fixace) {
    const radek = $(`[data-fixace="${f.roky}"]`);
    for (const k of ['splatka', 'uroky', 'zustatek', 'poznamka']) text($(`[data-bunka="${k}"]`, radek), f[k]);
    $('[data-bunka="poznamka"]', radek).hidden = !f.poznamka;
  }
  const kontrola = $('[data-kontrola]');
  text(kontrola, r.kontrola);
  kontrola.hidden = !r.kontrola;
  kontrola.classList.toggle('rk-nesedi', !r.kontrolaSedi);
  text($('[data-lista-cislo]'), r.lista.cislo);
  text($('[data-lista-popis]'), r.lista.popis);
  for (const [k, t] of Object.entries(v.shrnuti(vstup))) text($(`#rk-krok-${k} .step-sum`), t);
}

/* ---------- termíny a kalendář ---------- */

let udalosti = [];
function prepocitejTerminy(dnes) {
  const konec = konecEl.value;
  const platny = jeDatum(konec) && konec >= dnes;
  const sdeleno = platny ? v.zkontrolujSdeleni(sdelenoEl.value, konec, pravidla) : { hodnota: null };
  nastavChybu(sdelenoEl, sdeleno.chyba);
  const tlacitko = $('[data-ics]');
  const ok = platny && !sdeleno.chyba;
  $('[data-terminy-seznam]').hidden = !ok;
  const poznamky = $('[data-terminy-poznamky]');
  text($('[data-terminy-konec]'), platny ? datum(konec) : '(vyplň datum ve formuláři)');
  if (!ok) {
    udalosti = [];
    poznamky.hidden = true;
    tlacitko.hidden = true;
    return;
  }
  const t = v.popisTerminu(konec, sdeleno.hodnota, pravidla, dnes);
  $('[data-terminy-seznam]').innerHTML = v.terminyHtml(t, koren.dataset.sprite);
  poznamky.replaceChildren(...t.poznamky.map((p) => Object.assign(document.createElement('li'), { textContent: p })));
  poznamky.hidden = !t.poznamky.length;
  udalosti = v.udalosti(t);
  tlacitko.hidden = !udalosti.length;
}

$('[data-ics]').addEventListener('click', () => {
  downloadICS(vytvorIcs(udalosti, pravidla.kalendar), 'terminy-konec-fixace.ics');
  text($('[data-ics-stav]'), `Soubor terminy-konec-fixace.ics je stažený (počet termínů: ${udalosti.length}). Otevři ho a kalendář nabídne přidání.`);
});

/* ---------- události ---------- */

vstupy.zustatekKonec.addEventListener('input', () => { zustatekRucne = vstupy.zustatekKonec.value.trim() !== ''; });
vstupy.zustatekKonec.addEventListener('blur', () => { if (!zustatekRucne) setTimeout(prepocitej); });
for (const { id } of v.SCENARE) vstupy[id].addEventListener('input', () => sazbyRucne.add(id));
fixaceEl.addEventListener('change', predvyplnSazby);

$('#form-refixacni').addEventListener('submit', (e) => e.preventDefault());
koren.addEventListener('input', prepocitej);
koren.addEventListener('change', prepocitej);

const vratit = (sel, fn, kam) => $(sel).addEventListener('click', () => { fn(); prepocitej(); kam().focus(); });
vratit('[data-vratit-zustatek]', () => { zustatekRucne = false; }, () => vstupy.zustatekKonec);
vratit('[data-vratit-sazby]', () => { sazbyRucne.clear(); predvyplnSazby(); }, () => vstupy.nizsi);
vratit('[data-vratit-fixace]', () => { for (const [r, el] of Object.entries(fixaceVstupy)) el.value = predvyplnenaFixace(r); }, () => Object.values(fixaceVstupy)[0]);

/* ---------- start ---------- */

// Prohlížeč mohl po návratu na stránku obnovit dřívější hodnoty polí. Co se liší od předvyplněných, je ruční.
if (vstupy.zustatekKonec.value !== vstupy.zustatekKonec.defaultValue) zustatekRucne = vstupy.zustatekKonec.value.trim() !== '';
{
  const s = sazbyScenaru(Number(fixaceEl.value), sazby);
  for (const { id } of v.SCENARE) if (vstupy[id].value !== v.doPole(s[id])) sazbyRucne.add(id);
}
if (konecEl.value === konecEl.defaultValue) konecEl.value = v.budouciKonec(konecEl.value, dnesniDatum());
prepocitej();
