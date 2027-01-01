// Sdílet, nebo nesdílet? – klientský modul: čte formulář, volá výpočet a překresluje výsledek.
// Výpočet je ve vypocet.js, kontrola zadání a HTML ve vystup.js. Nic se neukládá ani neodesílá.
import { prectiCislo } from '../../js/cislo-vstup.js';
import { cislo } from '../../js/format.js';
import { esc } from '../../js/graf.js';
import { rokDuchodovehoVeku, rychlaRada, doplnRadu, zacatekObdobi } from './vypocet.js';
import { modelSdileni, vysledekHtml, oznameni, napovedaOdchodu, ikona, zmenyLista, popisDopoctu, popisPuvodu, varovaniTabulky } from './vystup.js';

const $ = (sel, kde = document) => kde.querySelector(sel);
const $$ = (sel, kde = document) => [...kde.querySelectorAll(sel)];
const pravidla = JSON.parse($('#pravidla').textContent);
const koren = $('#sdilet');
const sprite = koren.dataset.sprite;
const form = $('#sdilet-formular');
const LIDE = ['a', 'b'];
const OZNACENI = { a: 'první z manželů', b: 'druhý z manželů' };

/**
 * Hodnoty tabulky výdělků po letech, klíč je rok: { vz, vyl, odhad }. Žije jen v paměti stránky.
 * odhad = výdělek do buňky napsalo předvyplnění z rychlého odhadu, ne člověk.
 */
const tabulky = { a: new Map(), b: new Map() };
/** Z čeho je tabulka předvyplněná: { mzda, rokOd, ukazka }. ukazka = mzda a začátek práce jsou výchozí čísla stránky, ne údaje člověka. */
const puvod = { a: null, b: null };
/** Doba pojištění je z předvyplnění a člověk ji nepřepsal. */
const dobaZOdhadu = { a: false, b: false };
/** Mzdu ani začátek práce v rychlém odhadu nikdo nezměnil: jsou to čísla ukázky. */
const jeUkazka = (kdo) => ['mzda', 'od'].every((pole) => cisloPole(`${pole}-${kdo}`) === prectiCislo($(`#${pole}-${kdo}`).defaultValue, { zaporne: false }));
/** Rok odchodu přepisujeme podle roku narození jen do chvíle, než ho uživatel změní sám. */
const odchodRucne = { a: false, b: false };
/** Tabulku přepisujeme rychlým odhadem při každém přepnutí, dokud do ní uživatel sám nezasáhne. */
const tabulkaRucne = { a: false, b: false };
/** Rychlý odhad, ze kterého je tabulka předvyplněná (mzda, začátek práce, rok odchodu). */
const tabulkaZ = { a: null, b: null };
const klicOdhadu = (kdo) => ['mzda', 'od', 'odchod'].map((pole) => $(`#${pole}-${kdo}`).value.trim()).join('|');

const cisloPole = (id) => prectiCislo($(`#${id}`).value, { zaporne: false });
const rezim = () => new FormData(form).get('rezim');
const nazev = (kdo) => $(`#jmeno-${kdo}`).value.trim() || OZNACENI[kdo];

function ukazChybu(id, zprava) {
  const el = $(`#${id}-chyba`);
  if (!el) return;
  const pole = $(`#${id}`);
  if (pole) {
    pole.closest('.field').classList.toggle('is-error', Boolean(zprava));
    if (zprava) pole.setAttribute('aria-invalid', 'true');
    else pole.removeAttribute('aria-invalid');
  }
  el.hidden = !zprava;
  $('.error-text', el).textContent = zprava || '';
}

/** Důchodový věk: nápověda, předvyplnění roku odchodu a výběr sloupce přílohy (jen kde na něm záleží). */
function obnovVek(kdo) {
  const rok = cisloPole(`narozeni-${kdo}`);
  const d = pravidla.duchodovyVek;
  const radek = Number.isInteger(rok) ? d.tabulkaMesicu[rok] : null;
  $(`[data-vek="${kdo}"]`).hidden = !(radek && new Set(radek).size > 1);
  const n = Number.isInteger(rok) ? napovedaOdchodu(rok, $(`#vek-${kdo}`).value, pravidla) : null;
  if (!n) return;
  $(`#odchod-${kdo}-napoveda`).textContent = n.text;
  if (!odchodRucne[kdo]) $(`#odchod-${kdo}`).value = String(Math.max(n.rok, pravidla.zakladniRok));
}

/** Roky, které tabulka ukazuje: od začátku rozhodného období do roku před odchodem. */
function rokyTabulky(kdo) {
  const narozeni = cisloPole(`narozeni-${kdo}`);
  const odchod = cisloPole(`odchod-${kdo}`);
  const L = pravidla.limity;
  if (!Number.isInteger(narozeni) || !Number.isInteger(odchod) || narozeni < L.rokNarozeniOd || narozeni > L.rokNarozeniDo || odchod > L.odchodDoRoku) return [];
  const roky = [];
  for (let rok = zacatekObdobi(narozeni, pravidla); rok < odchod; rok += 1) roky.push(rok);
  return roky;
}

/** Předvyplní tabulku rychlým odhadem (všechny roky výslovně, ať oba režimy dají stejný výsledek). */
function predvypln(kdo) {
  const mzda = cisloPole(`mzda-${kdo}`);
  const rokOd = cisloPole(`od-${kdo}`);
  const odchod = cisloPole(`odchod-${kdo}`);
  const narozeni = cisloPole(`narozeni-${kdo}`);
  tabulky[kdo].clear();
  tabulkaRucne[kdo] = false;
  tabulkaZ[kdo] = klicOdhadu(kdo);
  puvod[kdo] = null;
  if (dobaZOdhadu[kdo]) $(`#let-${kdo}`).value = ''; // stará předvyplněná doba k novému zadání nepatří
  dobaZOdhadu[kdo] = false;
  if (![mzda, rokOd, odchod, narozeni].every(Number.isInteger) || mzda < 1) return;
  // Začátek práce je v přesném výpočtu schovaný. Když k roku narození nesedí (rychlý odhad by ho odmítl), nepředvyplňujeme nic.
  if (rokOd < narozeni + pravidla.limity.vekPraceOd || rokOd >= odchod) return;
  puvod[kdo] = { mzda, rokOd, ukazka: jeUkazka(kdo) };
  for (const r of rychlaRada({ mzda, rokOd, rokPriznani: odchod }, pravidla)) tabulky[kdo].set(r.rok, { vz: String(r.vz), vyl: '', odhad: true });
  $(`#let-${kdo}`).value = String(odchod - rokOd);
  dobaZOdhadu[kdo] = true;
}

/**
 * Po prvním ručním zápisu výdělku zmizí z tabulky ukázka ze stránky a s ní i doba pojištění z ukázky.
 * Jinak by roky, které člověk nepřepsal, zůstaly s cizí mzdou a tvářily se jako jeho zadání. Roky po
 * posledním zadaném pak nástroj dopočítá z něj, jak slibuje text nad tabulkou.
 * Vlastní rychlý odhad se nemaže: jsou to údaje člověka a věta nad tabulkou říká, že tam zůstaly.
 * (Mazat jen pozdější roky odhadu nejde: po zápisu dalšího roku by prázdné roky mezi nimi znamenaly roky bez výdělku.)
 */
function uklidOdhad(kdo) {
  const m = tabulky[kdo];
  if (!puvod[kdo]?.ukazka || ![...m.values()].some((h) => !h.odhad && h.vz.trim() !== '')) return;
  for (const [rok, h] of [...m]) if (h.odhad) m.set(rok, { vz: '', vyl: h.vyl, odhad: false });
  if (dobaZOdhadu[kdo]) { $(`#let-${kdo}`).value = ''; dobaZOdhadu[kdo] = false; }
  // Tabulka se kvůli psaní nepřekresluje (pole by ztratilo kurzor), přepíšou se jen vyprázdněná pole.
  for (const input of $$(`[data-tabulka="${kdo}"] input[data-sloupec="vz"]`)) {
    const hodnota = m.get(Number(input.dataset.rok))?.vz ?? '';
    if (input !== document.activeElement && input.value !== hodnota) input.value = hodnota;
  }
}

/** Věta nad tabulkou: z čeho jsou předvyplněná čísla (ukázka, nebo vlastní rychlý odhad). */
function obnovPuvod(kdo) {
  const veta = $(`[data-tabulka="${kdo}"] [data-puvod]`);
  if (!veta) return;
  const bunky = [...tabulky[kdo].values()];
  const popis = puvod[kdo] ? popisPuvodu({
    ...puvod[kdo],
    zOdhadu: bunky.filter((h) => h.odhad).length,
    rucnich: bunky.filter((h) => !h.odhad && h.vz.trim() !== '').length,
    dobaZOdhadu: dobaZOdhadu[kdo],
  }) : '';
  veta.hidden = !popis;
  $('span', veta).textContent = popis;
}

function zadaneRoky(kdo) {
  return rokyTabulky(kdo).map((rok) => {
    const h = tabulky[kdo].get(rok) || { vz: '', vyl: '' };
    return { rok, vz: prectiCislo(h.vz, { zaporne: false }), vyloucene: prectiCislo(h.vyl, { zaporne: false }) };
  });
}

function vykresliTabulku(kdo) {
  const roky = rokyTabulky(kdo);
  const box = $(`[data-tabulka="${kdo}"]`);
  if (!roky.length) { box.innerHTML = ''; return; }
  const kdoText = esc(nazev(kdo));
  const radky = roky.map((rok) => {
    const h = tabulky[kdo].get(rok) || { vz: '', vyl: '' };
    return `<tr><th scope="row">${rok}</th>
<td><input class="sdilet-vz" type="text" inputmode="numeric" autocomplete="off" data-rok="${rok}" data-sloupec="vz" value="${esc(h.vz)}" aria-label="Vyměřovací základ za rok ${rok} v korunách, ${kdoText}"></td>
<td><input class="sdilet-dny" type="text" inputmode="numeric" autocomplete="off" data-rok="${rok}" data-sloupec="vyl" value="${esc(h.vyl)}" aria-label="Vyloučené dny v roce ${rok}, ${kdoText}"></td>
<td><button type="button" class="sdilet-dolu" data-dolu="${rok}" aria-label="Zkopírovat výdělek roku ${rok} do všech dalších let" title="Zkopírovat do dalších let">↓</button></td></tr>`;
  }).join('');
  // Ručně upravená tabulka se sama nepřepisuje. Když se mezitím změnil odhad, ze kterého vznikla, řekneme to.
  const zastarala = tabulkaRucne[kdo] && tabulkaZ[kdo] !== klicOdhadu(kdo)
    ? `<p class="note" data-zastarala>${ikona('ikona-info', sprite)}<span>Tabulka a doba pojištění patří k dřívějšímu zadání. Mzda, začátek práce nebo rok odchodu se od té doby změnily. Zkontroluj je, nebo je tlačítkem Vyplnit znovu odhadem přepiš novým odhadem.</span></p>`
    : '';
  box.innerHTML = `${zastarala}<p class="small muted">Do sloupce jde vložit celý sloupec čísel ze schránky: klikni do prvního roku a vlož. Prázdný rok před posledním vyplněným znamená rok bez výdělku. Roky po posledním vyplněném dopočítáme stejným podílem průměrné mzdy.</p>
<p class="note" data-puvod hidden>${ikona('ikona-info', sprite)}<span></span></p>
<p class="note" data-dopocet hidden>${ikona('ikona-info', sprite)}<span></span></p>
<p class="note" data-vylouceny hidden>${ikona('ikona-vystraha', sprite)}<span></span></p>
<div class="table-wrap" role="region" aria-label="Výdělky po letech, ${kdoText}" tabindex="0"><table>
<caption class="sr-only">Výdělky po letech, ${kdoText}</caption>
<thead><tr><th scope="col">Rok</th><th scope="col">Vyměřovací základ (Kč)</th><th scope="col">Vyloučené dny</th><th scope="col"><span class="sr-only">Zkopírovat dolů</span></th></tr></thead>
<tbody>${radky}</tbody></table></div>
<div class="sdilet-tabulka-akce"><button type="button" class="btn btn-ghost" data-odhad="${kdo}">Vyplnit znovu odhadem</button><button type="button" class="btn btn-ghost" data-vymazat="${kdo}">Vymazat tabulku</button></div>`;
  obnovDopoctene(kdo);
}

/** U prázdných let po posledním vyplněném ukáže dopočtenou hodnotu jako nápovědu v poli a nad tabulkou napíše, z čeho se dopočítává. */
function obnovDopoctene(kdo) {
  const odchod = cisloPole(`odchod-${kdo}`);
  // Nečitelné buňky sem nepatří, ty hlásí kontrola zadání.
  const zadane = zadaneRoky(kdo).filter((r) => !Number.isNaN(r.vz)).map((r) => ({ ...r, vyloucene: Number.isNaN(r.vyloucene) ? null : r.vyloucene }));
  const rada = Number.isInteger(odchod) ? doplnRadu(zadane, odchod, pravidla) : [];
  const dopoctene = new Map(rada.filter((r) => r.dopocteno).map((r) => [r.rok, r.vz]));
  for (const input of $$(`[data-tabulka="${kdo}"] input[data-sloupec="vz"]`)) {
    const rok = Number(input.dataset.rok);
    input.placeholder = dopoctene.has(rok) ? `≈ ${cislo(dopoctene.get(rok))}` : '';
  }
  const vety = {
    dopocet: Number.isInteger(odchod) ? popisDopoctu(zadane, odchod, pravidla) : '',
    vylouceny: varovaniTabulky(zadane),
  };
  for (const [klic, popis] of Object.entries(vety)) {
    const veta = $(`[data-tabulka="${kdo}"] [data-${klic}]`);
    if (!veta) continue;
    veta.hidden = !popis;
    $('span', veta).textContent = popis;
  }
  obnovPuvod(kdo);
}

function prectiZadani() {
  const presny = rezim() === 'presny';
  const osoba = (kdo) => {
    const o = {
      jmeno: $(`#jmeno-${kdo}`).value,
      rokNarozeni: cisloPole(`narozeni-${kdo}`),
      sloupec: $(`#vek-${kdo}`).value,
      rokPriznani: cisloPole(`odchod-${kdo}`),
    };
    if (presny) return { ...o, letPojisteni: cisloPole(`let-${kdo}`), zadane: zadaneRoky(kdo) };
    return { ...o, rokOd: cisloPole(`od-${kdo}`), mzda: cisloPole(`mzda-${kdo}`) };
  };
  return { rezim: presny ? 'presny' : 'rychly', a: osoba('a'), b: osoba('b'), rokSnatku: cisloPole('snatek'), rokKonce: cisloPole('konec') };
}

const POLE_S_CHYBOU = ['snatek', 'konec', ...LIDE.flatMap((k) => ['narozeni', 'odchod', 'od', 'mzda', 'let', 'tabulka'].map((p) => `${p}-${k}`))];

/** Chybné zadání: starý výsledek zůstane, ale řekne, že k novému zadání nepatří. */
function oznacStaryVysledek() {
  clearTimeout(casovac);
  $('[data-lista-cislo]').textContent = '–';
  if ($('[data-stary]')) return;
  $('#vysledek').insertAdjacentHTML('afterbegin', `<p class="note" data-stary>${ikona('ikona-info', sprite)}<span>Tenhle výsledek patří k předchozímu zadání. Oprav zvýrazněná pole a přepočítá se.</span></p>`);
}

let casovac = null;
function prepocitej() {
  const zadani = prectiZadani();
  const model = modelSdileni(zadani, pravidla);
  for (const id of POLE_S_CHYBOU) ukazChybu(id, model.chyby[id] || '');
  if (zadani.rezim === 'presny') LIDE.forEach(obnovDopoctene);
  if (!model.vysledek) { oznacStaryVysledek(); return; }
  $('#sdilet-vysledek').innerHTML = vysledekHtml(model, pravidla, { sprite });
  $('[data-tisk]').hidden = false;
  $('[data-lista-cislo]').textContent = zmenyLista(model);
  clearTimeout(casovac);
  casovac = setTimeout(() => { $('[data-oznameni]').textContent = oznameni(model, pravidla); }, 800);
}

/**
 * Přesný výpočet po změně roku narození nebo odchodu. Dokud člověk do tabulky ani do doby pojištění
 * nesáhl, předvyplní se obojí znovu: jinak by se tabulka prodloužila, ale doba pojištění zůstala stará
 * a stejné zadání by v obou režimech dalo jiný důchod. Po ručních úpravách se nic nepřepisuje
 * a nad tabulkou se ukáže upozornění.
 */
function obnovTabulku(kdo) {
  if (rezim() !== 'presny') return;
  if (!tabulkaRucne[kdo]) predvypln(kdo);
  vykresliTabulku(kdo);
}

function prepniRezim() {
  const presny = rezim() === 'presny';
  for (const el of $$('[data-jen-presny]')) el.hidden = !presny;
  for (const el of $$('[data-jen-rychly]')) el.hidden = presny;
  if (presny) {
    for (const kdo of LIDE) {
      if (!tabulkaRucne[kdo]) predvypln(kdo); // bez ručních úprav vždy čerstvý odhad, jinak by výsledek patřil ke staré mzdě
      vykresliTabulku(kdo);
    }
  }
}

/** Vložení sloupce čísel ze schránky: řádky jdou pod sebe od pole, do kterého se vkládá. */
function vlozSloupec(e, kdo) {
  const text = (e.clipboardData || window.clipboardData)?.getData('text') ?? '';
  const radky = text.replace(/\r/g, '').split('\n');
  while (radky.length && radky[radky.length - 1].trim() === '') radky.pop();
  if (radky.length < 2) return; // jedno číslo vloží prohlížeč sám
  e.preventDefault();
  const start = Number(e.target.dataset.rok);
  const sloupec = e.target.dataset.sloupec;
  const roky = rokyTabulky(kdo);
  radky.forEach((radek, i) => {
    const rok = start + i;
    if (!roky.includes(rok)) return;
    const bunky = radek.split('\t').map((b) => b.trim());
    const h = { vz: '', vyl: '', ...tabulky[kdo].get(rok) };
    h[sloupec] = bunky[0];
    if (sloupec === 'vz') h.odhad = false;
    if (sloupec === 'vz' && bunky.length > 1) h.vyl = bunky[1]; // dva sloupce vedle sebe: výdělek a vyloučené dny
    tabulky[kdo].set(rok, h);
  });
  tabulkaRucne[kdo] = true;
  uklidOdhad(kdo);
  vykresliTabulku(kdo);
  prepocitej();
}

for (const kdo of LIDE) {
  const box = $(`[data-tabulka="${kdo}"]`);
  box.addEventListener('input', (e) => {
    const { rok, sloupec } = e.target.dataset;
    if (!rok) return;
    const h = { vz: '', vyl: '', ...tabulky[kdo].get(Number(rok)) };
    h[sloupec] = e.target.value;
    if (sloupec === 'vz') h.odhad = false;
    tabulky[kdo].set(Number(rok), h);
    tabulkaRucne[kdo] = true;
    if (sloupec === 'vz') uklidOdhad(kdo);
  });
  box.addEventListener('paste', (e) => { if (e.target.dataset.rok) vlozSloupec(e, kdo); });
  box.addEventListener('click', (e) => {
    const tl = e.target.closest('button');
    if (!tl) return;
    if (tl.dataset.dolu) {
      const od = Number(tl.dataset.dolu);
      const vz = tabulky[kdo].get(od)?.vz ?? '';
      tabulky[kdo].set(od, { vz: '', vyl: '', ...tabulky[kdo].get(od), odhad: false });
      for (const rok of rokyTabulky(kdo)) if (rok > od) tabulky[kdo].set(rok, { vz: '', vyl: '', ...tabulky[kdo].get(rok), vz, odhad: false });
      tabulkaRucne[kdo] = true;
      uklidOdhad(kdo);
    } else if (tl.dataset.odhad) predvypln(kdo);
    else if (tl.dataset.vymazat) {
      if (puvod[kdo]?.ukazka && dobaZOdhadu[kdo]) { $(`#let-${kdo}`).value = ''; dobaZOdhadu[kdo] = false; } // s ukázkou mizí i její doba pojištění
      tabulky[kdo].clear(); puvod[kdo] = null; tabulkaRucne[kdo] = true; tabulkaZ[kdo] = klicOdhadu(kdo);
    }
    else return;
    vykresliTabulku(kdo);
    prepocitej();
    $(`[data-tabulka="${kdo}"] .table-wrap`)?.focus();
  });
  // Během psaní roku tabulku nemažeme: obnoví se, až je rok celý. Posluchače jsou před přepočtem formuláře níž.
  const poZmeneRoku = () => { if (rokyTabulky(kdo).length) obnovTabulku(kdo); };
  $(`#odchod-${kdo}`).addEventListener('input', () => { odchodRucne[kdo] = true; poZmeneRoku(); });
  $(`#let-${kdo}`).addEventListener('input', () => { tabulkaRucne[kdo] = true; dobaZOdhadu[kdo] = false; });
  for (const id of [`narozeni-${kdo}`, `vek-${kdo}`]) $(`#${id}`).addEventListener('input', () => { obnovVek(kdo); poZmeneRoku(); });
  for (const id of [`narozeni-${kdo}`, `vek-${kdo}`, `odchod-${kdo}`]) $(`#${id}`).addEventListener('change', () => obnovTabulku(kdo));
  $(`#jmeno-${kdo}`).addEventListener('change', () => { if (rezim() === 'presny') vykresliTabulku(kdo); });
}

for (const radio of $$('input[name="rezim"]')) radio.addEventListener('change', prepniRezim);
form.addEventListener('input', prepocitej);
form.addEventListener('change', prepocitej);
form.addEventListener('submit', (e) => { e.preventDefault(); prepocitej(); $('#vysledek').scrollIntoView(); });
koren.addEventListener('click', (e) => { if (e.target.closest('[data-tisk]')) window.print(); });
window.addEventListener('beforeprint', () => { for (const d of $$('.sdilet-postup')) d.open = true; });

// Prohlížeč mohl po návratu na stránku obnovit dřívější hodnoty polí: vezmeme je tak, jak jsou.
for (const kdo of LIDE) {
  const n = Number.isInteger(cisloPole(`narozeni-${kdo}`)) ? rokDuchodovehoVeku(cisloPole(`narozeni-${kdo}`), $(`#vek-${kdo}`).value, pravidla) : null;
  odchodRucne[kdo] = Boolean(n) && cisloPole(`odchod-${kdo}`) !== Math.max(n.rok, pravidla.zakladniRok);
  obnovVek(kdo);
}
$('.sdilet-akce').hidden = false;
prepniRezim();
prepocitej();

