// Úvodní přehled nástrojů: hledání a filtr témat na místě.
// Bez JavaScriptu pole odešle dotaz na /hledat/ a filtry vedou na stránky kategorií. Tento modul z nich
// udělá přepínače, karty filtruje přímo na stránce a do hlášky (role="status") napíše, kolik jich odpovídá.
// Hledá stejná funkce jako na /hledat/ (js/hledani.js), dotaz se nikam neposílá.
import { hledej, jeTisen } from './hledani.js';

/** „1 nástroj“, „3 nástroje“, „16 nástrojů“ */
export function pocetNastroju(n) {
  return `${n} ${n === 1 ? 'nástroj' : n >= 2 && n <= 4 ? 'nástroje' : 'nástrojů'}`;
}

/**
 * Text hlášky nad kartami.
 * @param {{ pocet: number, celkem: number, dotaz?: string, tema?: string }} p  tema = název vybraného tématu
 */
export function hlaskaFiltru({ pocet, celkem, dotaz = '', tema = '' }) {
  if (!pocet) {
    return dotaz
      ? `Pro „${dotaz}“ jsme${tema ? ` v tématu ${tema}` : ''} nic nenašli. Zkus jiné slovo, třeba „penzijko“, „EET“ nebo „výpověď“${tema ? ', nebo téma Vše' : ''}.`
      : `V tématu ${tema} zatím žádný nástroj není.`;
  }
  if (dotaz) return `Hledání „${dotaz}“${tema ? ` v tématu ${tema}` : ''}: ${pocetNastroju(pocet)}.`;
  if (tema) return `${tema}: ${pocetNastroju(pocet)}.`;
  return `${pocetNastroju(celkem)} podle českých pravidel.`;
}

/** Skryje karty termínů, které už proběhly (stránka mohla být sestavena dřív). dnes = 'RRRR-MM-DD'. */
export function skryjProsleTerminy(koren, dnes) {
  if (!koren) return;
  const karty = [...koren.querySelectorAll('[data-termin]')];
  for (const k of karty) k.hidden = k.dataset.termin < dnes;
  koren.hidden = karty.every((k) => k.hidden);
}

function init() {
  const mrizka = document.querySelector('[data-prehled]');
  if (!mrizka) return;
  const hlaska = document.querySelector('[data-filtr-hlaska]');
  const formular = document.querySelector('[data-hledani]');
  const pole = formular?.querySelector('input[name="q"]');
  const filtry = [...document.querySelectorAll('[data-filtry] [data-filtr]')];
  const pomoc = document.getElementById('hledani-pomoc');
  const polozky = [...mrizka.children].map((li) => ({ li, karta: li.querySelector('[data-karta]') }));

  let index = [];
  let synonyma = [];
  try {
    index = JSON.parse(document.getElementById('hledani-index')?.textContent || '[]');
    synonyma = JSON.parse(document.getElementById('hledani-synonyma')?.textContent || '[]');
  } catch { /* bez indexu zůstane jen filtr témat */ }

  let tema = '';

  function prekresli() {
    const dotaz = (pole?.value || '').trim().slice(0, 100);
    const nalezene = dotaz ? new Set(hledej(dotaz, index, synonyma).map((v) => v.id)) : null;
    let pocet = 0;
    for (const { li, karta } of polozky) {
      const sedi = (!tema || karta.dataset.kategorie === tema) && (!nalezene || nalezene.has(karta.dataset.id));
      li.hidden = !sedi;
      if (sedi) pocet += 1;
    }
    const vybrany = filtry.find((f) => f.dataset.filtr === tema);
    if (hlaska) {
      hlaska.textContent = hlaskaFiltru({ pocet, celkem: polozky.length, dotaz, tema: tema ? vybrany?.textContent.trim() : '' });
    }
    if (pomoc) pomoc.hidden = !(dotaz && jeTisen(dotaz));
  }

  for (const f of filtry) {
    f.setAttribute('role', 'button');
    f.removeAttribute('aria-current');
    f.setAttribute('aria-pressed', String(f.dataset.filtr === tema));
    const vyber = (e) => {
      e.preventDefault();
      tema = f.dataset.filtr;
      for (const g of filtry) g.setAttribute('aria-pressed', String(g === f));
      prekresli();
    };
    f.addEventListener('click', vyber);
    f.addEventListener('keydown', (e) => { if (e.key === ' ') vyber(e); });
  }
  if (formular && pole) {
    formular.addEventListener('submit', (e) => { e.preventDefault(); prekresli(); });
    pole.addEventListener('input', prekresli);
    if (pole.value) prekresli();
  }

  const d = new Date();
  const dnes = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  skryjProsleTerminy(document.querySelector('[data-terminy]'), dnes);
}

if (typeof document !== 'undefined') init();
