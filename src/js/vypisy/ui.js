// Společné ovládání DAC8 zrcadla a Hlídače časového testu v prohlížeči: nahrání souborů,
// průvodce mapováním sloupců, kontrola a doplnění, volby výpočtu.
// Soubory se čtou jen v prohlížeči (File API). Nic se nikam neposílá a nic se neukládá,
// dokud uživatel neklikne na „Uložit v tomto prohlížeči“ (src/js/uloziste.js).
import { dekodujSoubor } from './csv.js';
import { nactiSoubor, nactiZPruvodce, typySloupce, pripravMapovani, zmenSloupec, odpovezMenuPoplatku } from './formaty.js';
import { vychoziStav, spocitej, pripravKurzy, zkontrolujRucniNakup, ciziMeny, paritaStablecoinu, dopocteneJednotne } from './jadro.js';
import { souboryHtml, kontrolaHtml, mapovaniHtml, rozdilyVoleb, rozdilyHtml, poznamkaJednotnych, TYP_ZE_ZNAMENKA } from './vystup-import.js';
import { prectiKusy, dnes } from './hodnoty.js';
import { prectiCislo } from '../cislo-vstup.js';
import { datum } from '../format.js';
import { pocet, cekajiciSoubory, nenactitelneSoubory } from './html.js';
import { pripojUlozeni } from '../uloziste.js';

export const $ = (sel, koren = document) => koren.querySelector(sel);
export const $$ = (sel, koren = document) => [...koren.querySelectorAll(sel)];

/** Nastaví text / HTML, jen když se liší (po načtení je obsah stejný jako z buildu a nic neposkočí). */
export function nastavText(el, text) { if (el && el.textContent !== text) el.textContent = text; }
export function nastavHtml(el, html) { if (el && el.innerHTML !== html) el.innerHTML = html; }

const ctiJson = (id) => JSON.parse(document.getElementById(id).textContent);

/** Otisk obsahu souboru (délka a jednoduchý součet), aby šel poznat tentýž soubor nahraný podruhé. */
function otisk(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) >>> 0;
  return `${text.length}:${h}`;
}
const MAX_VELIKOST = 30 * 1024 * 1024;

/** Selektor, kterým jde po překreslení najít stejný ovládací prvek (kvůli fokusu). */
function selektor(el) {
  if (!el || el === document.body) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  const d = el.dataset;
  const casti = Object.keys(d).map((k) => `[data-${k.replace(/[A-Z]/g, (z) => `-${z.toLowerCase()}`)}="${CSS.escape(d[k])}"]`);
  return casti.length ? `${el.tagName.toLowerCase()}${casti.join('')}` : null;
}

/** Překreslí kontejner a zachová fokus i rozbalené části (details podle id). */
export function prekresli(kontejner, html) {
  if (!kontejner || kontejner.innerHTML === html) return;
  const aktivni = kontejner.contains(document.activeElement) ? selektor(document.activeElement) : null;
  const otevrene = new Map($$('details[id]', kontejner).map((d) => [d.id, d.open]));
  kontejner.innerHTML = html;
  for (const d of $$('details[id]', kontejner)) if (otevrene.has(d.id)) d.open = otevrene.get(d.id);
  if (aktivni) $(aktivni, kontejner)?.focus({ preventScroll: true });
}

/**
 * Spustí společnou část stránky.
 * @param {{ priZmene: (kontext: object) => void }} p – zavolá se po každém přepočtu. Kontext:
 *   { v, stav, dane, vypisy, kurzy, dnes, ukazka, zdanimTo, prostredi, ukazRozdily(rok, { druh }) }
 */
export function spustVypisy({ priZmene }) {
  const koren = $('[data-vy]');
  const dane = ctiJson('pravidla-dane');
  const vypisy = ctiJson('pravidla-vypisy');
  const ukazkova = ctiJson('vypisy-ukazka');
  const el = {
    vstup: $('[data-vy-vstup]', koren), drop: $('[data-vy-drop]', koren), oznameni: $('[data-vy-oznameni]', koren),
    soubory: $('[data-vy-soubory]', koren), mapovani: $('[data-vy-mapovani]', koren), kontrola: $('[data-vy-kontrola]', koren),
    rucni: $('[data-vy-rucni-form]', koren), rucniChyby: $('[data-vy-rucni-chyby]', koren),
  };

  let stav = vychoziStav();
  stav.nastaveni.metoda = dane.prodeje.prirazeni.vychozi;
  let ukazka = true;
  let kurzy = null;
  let kurzySelhaly = false;
  let posledni = null;

  const oznam = (text) => { el.oznameni.textContent = ''; if (text) requestAnimationFrame(() => { el.oznameni.textContent = text; }); };
  const prostredi = () => ({ kurzy, vypisy });

  function nactiUkazku() {
    stav = { ...vychoziStav(), nastaveni: stav.nastaveni };
    stav.soubory.push({ nazev: ukazkova.nazev, vysledek: nactiSoubor({ nazev: ukazkova.nazev, text: ukazkova.text }) });
    ukazka = true;
  }

  /** Kurzy ČNB jsou velký soubor, proto se načtou až ve chvíli, kdy je ve výpisech cizí měna nebo stablecoin oceněný 1 : 1. Je to soubor tohoto webu. */
  async function zajistiKurzy() {
    if (kurzy || kurzySelhaly) return;
    const transakce = stav.soubory.flatMap((s) => (s.vysledek?.stav === 'hotovo' ? s.vysledek.transakce : []));
    if (!ciziMeny(transakce, paritaStablecoinu(stav.nastaveni, vypisy)).size) return;
    try {
      const modul = await import('./kurzy-data.js');
      kurzy = pripravKurzy(modul.default, dane, vypisy);
    } catch {
      kurzySelhaly = true;
      oznam('Kurzy ČNB se nepodařilo načíst. Obchody v cizí měně jsou označené „chybí kurz“. Zkus stránku načíst znovu.');
    }
  }

  function nastavVolby(v) {
    const maStablecoin = v.transakce.some((t) => vypisy.stablecoiny.tokeny[t.aktivum] || vypisy.stablecoiny.tokeny[t.mena]);
    const viditelne = { metoda: true, zpusobKurzu: v.ciziMeny.size > 0, stablecoiny: maStablecoin };
    for (const [klic, ukazat] of Object.entries(viditelne)) {
      const blok = $(`[data-vy-volba="${klic}"]`, koren);
      if (blok && blok.hidden === ukazat) blok.hidden = !ukazat;
    }
    const n = v.nastaveni;
    const zaskrtni = (sel, ano) => { const i = $(sel, koren); if (i && i.checked !== ano) i.checked = ano; };
    zaskrtni(`#vy-metoda-${n.metoda}`, true);
    zaskrtni(`#vy-kurz-${n.zpusobKurzu}`, true);
    zaskrtni('[data-vy-emt]', n.stablecoinyEmt);
    zaskrtni('[data-vy-parita]', n.stablecoinyParita);
    nastavText($('[data-vy-kurzy-info]', koren), kurzy ? `Kurzy ČNB přiložené k webu sahají od ${datum(kurzy.od)} do ${datum(kurzy.do)}.${poznamkaJednotnych(dopocteneJednotne(v.transakce, kurzy, paritaStablecoinu(n, vypisy)))}` : '');
  }

  function prepocitej() {
    const v = spocitej(stav, prostredi());
    posledni = v;
    prekresli(el.soubory, souboryHtml(v, { ukazka }));
    prekresli(el.mapovani, stav.soubory.map((s, i) => (s.vysledek?.stav === 'mapovani' ? mapovaniHtml({ nazev: s.nazev, ...s.vysledek }, i) : '')).join(''));
    prekresli(el.kontrola, kontrolaHtml(v, stav, { vypisy, zdanimTo: ukazkova.zdanimTo }));
    nastavVolby(v);
    priZmene({
      v, stav, dane, vypisy, kurzy, ukazka, dnes: dnes(), zdanimTo: ukazkova.zdanimTo, prostredi: prostredi(),
      ukazRozdily(rok, volby) {
        const html = rozdilyHtml(rozdilyVoleb(stav, prostredi(), rok, dane, volby), rok);
        for (const p of $$('[data-vy-rozdil]', koren)) nastavHtml(p, html[p.dataset.vyRozdil] ?? '');
      },
    });
  }

  const zmen = async (uprava) => { uprava(); await zajistiKurzy(); prepocitej(); };

  /* ---------- Nahrání souborů ---------- */

  const jedinecnyNazev = (nazev) => {
    const pouzite = new Set(stav.soubory.map((s) => s.nazev));
    if (!pouzite.has(nazev)) return nazev;
    for (let i = 2; ; i++) { const n = `${nazev} (${i})`; if (!pouzite.has(n)) return n; }
  };

  async function nahraj(seznam) {
    const soubory = [...seznam];
    if (!soubory.length) return;
    const zpravy = [];
    const nove = [];
    for (const f of soubory) {
      if (f.size > MAX_VELIKOST) { zpravy.push(`${f.name}: soubor je větší než 30 MB, nenačetli jsme ho.`); continue; }
      const bajty = new Uint8Array(await f.arrayBuffer());
      // Sešit XLSX je zabalený archiv (začíná „PK“), starý XLS má vlastní hlavičku. Ani jeden nečteme.
      if ((bajty[0] === 0x50 && bajty[1] === 0x4b) || (bajty[0] === 0xd0 && bajty[1] === 0xcf) || /\.xlsx?$/i.test(f.name)) {
        zpravy.push(`${f.name}: tohle je sešit Excelu. Ulož ho jako CSV (postup je v nápovědě pod tlačítkem) a nahraj znovu.`);
        continue;
      }
      const { text } = dekodujSoubor(bajty);
      if (!text.trim()) { zpravy.push(`${f.name}: soubor je prázdný.`); continue; }
      nove.push({ nazev: f.name, text });
    }
    if (nove.length) {
      if (ukazka) { stav = { ...vychoziStav(), nastaveni: stav.nastaveni, rucni: stav.rucni }; ukazka = false; }
      for (const n of nove) {
        const stejny = stav.soubory.find((x) => x.otisk === otisk(n.text));
        if (stejny) { zpravy.push(`${n.nazev}: tenhle soubor už je nahraný jako ${stejny.nazev}, podruhé jsme ho nenačetli.`); continue; }
        const nazev = jedinecnyNazev(n.nazev);
        let vysledek;
        try { vysledek = nactiSoubor({ nazev, text: n.text }); } catch { zpravy.push(`${n.nazev}: soubor se nepodařilo přečíst jako CSV.`); continue; }
        // Text si necháváme jen u souboru, který čeká na určení sloupců (jinak už není potřeba).
        stav.soubory.push(vysledek.stav === 'mapovani' ? { nazev, vysledek, otisk: otisk(n.text), text: n.text } : { nazev, vysledek, otisk: otisk(n.text) });
      }
      await zajistiKurzy();
      prepocitej();
      const vsechny = cekajiciSoubory(posledni).length;
      const nejdou = nenactitelneSoubory(posledni).length;
      const duvody = new Set(posledni.soubory.map((s) => s.nejdeNacist).filter(Boolean));
      const ceka = vsechny - nejdou;
      const hotovo = stav.soubory.length - vsechny;
      if (nejdou) zpravy.unshift(`${pocet(nejdou, 'soubor nástroj neumí', 'soubory nástroj neumí', 'souborů nástroj neumí')} načíst, protože ${duvody.has('v-textu') ? `${nejdou === 1 ? 'má' : 'mají'} ${duvody.size > 1 ? 'na jednom řádku nákup i prodej nebo ' : ''}počet kusů jen v textu` : `${nejdou === 1 ? 'má' : 'mají'} na jednom řádku nákup i prodej`}. Níže je, co s tím.`);
      if (ceka) zpravy.unshift(`${pocet(ceka, 'soubor čeká', 'soubory čekají', 'souborů čeká')} na určení sloupců, zatím ${ceka === 1 ? 'není' : 'nejsou'} ve výsledku. Níže potvrď, co je který sloupec.`);
      if (hotovo) zpravy.unshift(`Načteno. Celkem ${pocet(hotovo, 'soubor', 'soubory', 'souborů')}, ${pocet(posledni.transakce.length, 'transakce', 'transakce', 'transakcí')}, ${pocet(posledni.nerozpoznane.length, 'nerozpoznaný řádek', 'nerozpoznané řádky', 'nerozpoznaných řádků')}.`);
    }
    oznam(zpravy.join(' '));
    el.vstup.value = '';
  }

  el.vstup.addEventListener('change', () => nahraj(el.vstup.files));
  for (const udalost of ['dragenter', 'dragover']) {
    el.drop.addEventListener(udalost, (e) => { e.preventDefault(); el.drop.classList.add('vy-nad'); });
  }
  for (const udalost of ['dragleave', 'drop']) {
    el.drop.addEventListener(udalost, (e) => { e.preventDefault(); el.drop.classList.remove('vy-nad'); });
  }
  el.drop.addEventListener('drop', (e) => nahraj(e.dataTransfer?.files ?? []));

  /* ---------- Kliknutí ---------- */

  koren.addEventListener('click', (e) => {
    const tl = e.target.closest('[data-akce]');
    if (!tl) return;
    const d = tl.dataset;
    switch (d.akce) {
      case 'odebrat-soubor':
        zmen(() => {
          stav.soubory.splice(Number(d.i), 1);
          if (!stav.soubory.length && !stav.rucni.length) nactiUkazku();
        });
        oznam('Soubor je odebraný.');
        break;
      case 'prevod':
        zmen(() => {
          if (stav.rozhodnuti[d.klic] === d.hodnota) delete stav.rozhodnuti[d.klic];
          else stav.rozhodnuti[d.klic] = d.hodnota;
        });
        break;
      case 'parita':
        zmen(() => { stav.nastaveni.stablecoinyParita = true; });
        break;
      case 'odebrat-nakup':
        zmen(() => { stav.rucni.splice(Number(d.i), 1); });
        break;
      case 'pouzit-mapovani': {
        const s = stav.soubory[Number(d.i)];
        if (!s || s.vysledek?.stav !== 'mapovani') break;
        zmen(() => {
          try {
            const hotovo = nactiZPruvodce({ nazev: s.nazev, tabulka: s.vysledek.tabulka }, s.vysledek.navrh); // totéž, co ukazuje náhled
            stav.soubory[Number(d.i)] = { nazev: s.nazev, vysledek: hotovo, otisk: s.otisk };
            oznam(`Soubor ${s.nazev} je načtený.`);
          } catch { oznam(`Soubor ${s.nazev} se s tímhle mapováním nepodařilo přečíst.`); }
        });
        break;
      }
      default:
    }
  });

  /* ---------- Změny polí ---------- */

  koren.addEventListener('change', (e) => {
    const t = e.target;
    const d = t.dataset;
    if (d.povaha) { zmen(() => { stav.povahy[d.povaha] = t.value; }); return; }
    if (d.oceneni) {
      const hodnota = prectiCislo(t.value);
      zmen(() => {
        if (hodnota != null && Number.isFinite(hodnota) && hodnota >= 0) stav.rucniOceneni[d.oceneni] = hodnota;
        else delete stav.rucniOceneni[d.oceneni];
      });
      return;
    }
    const sekce = t.closest('[data-map]');
    if (sekce) {
      const s = stav.soubory[Number(sekce.dataset.map)];
      const n = s?.vysledek?.navrh;
      if (!n) return;
      const nastavTyp = (sloupec) => {
        n.typZeZnamenka = TYP_ZE_ZNAMENKA[sloupec]?.pole ?? null;
        n.sloupce.typ = n.typZeZnamenka ? null : sloupec || null;
        n.typy = typySloupce(s.vysledek.tabulka, n.sloupce.typ);
        n.znamenka = {};
        n.typPotvrzen = null;
      };
      if ('mapHlavicka' in d) {
        // Jiný řádek s názvy = jiné sloupce i typy, návrh se proto dělá znovu.
        s.vysledek = pripravMapovani(s.text, Number(t.value));
      } else if (d.mapSloupec === 'typ') nastavTyp(t.value);
      else if (d.mapSloupec) {
        zmenSloupec(s.vysledek.tabulka, n, d.mapSloupec, t.value);
      } else if ('mapSmer' in d) {
        // Hodnota atributu je sloupec, na který se průvodce ptá: jeho volba je potvrzení, jiná volba ho mění.
        if (t.value && t.value !== d.mapSmer) nastavTyp(t.value);
        else n.typPotvrzen = t.value || null;
      } else if (d.mapPevne) {
        n.pevne[d.mapPevne] = t.value.trim() || null;
        n.rucne = { ...n.rucne, [d.mapPevne]: true }; // co si uživatel vybral, další změna sloupců nepřepíše
      }
      else if ('mapMenaPoplatku' in d) odpovezMenuPoplatku(s.vysledek.tabulka, n, t.value);
      else if (d.mapStav != null) (n.stavy ??= {})[d.mapStav] = t.value || null;
      else if (d.mapTyp != null) {
        n.typy[d.mapTyp] = t.value || null;
        if (n.znamenka) delete n.znamenka[d.mapTyp]; // jiný typ = jiná otázka na minus
        n.typPotvrzen = null;
      } else if (d.mapZnamenko != null) (n.znamenka ??= {})[d.mapZnamenko] = t.value || null;
      else if (d.mapVolba) n[d.mapVolba] = t.value;
      prepocitej();
      return;
    }
    if (t.name === 'vy-metoda') { zmen(() => { stav.nastaveni.metoda = t.value; }); return; }
    if (t.name === 'vy-kurz') { zmen(() => { stav.nastaveni.zpusobKurzu = t.value; }); return; }
    if ('vyEmt' in d) { zmen(() => { stav.nastaveni.stablecoinyEmt = t.checked; }); return; }
    if ('vyParita' in d) { zmen(() => { stav.nastaveni.stablecoinyParita = t.checked; }); }
  });

  /* ---------- Ruční nákup ---------- */

  el.rucni.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(el.rucni);
    const nakup = {
      id: `rucni#${Date.now()}`, datum: f.get('datum'), druh: f.get('druh'),
      aktivum: String(f.get('aktivum') ?? '').trim().toUpperCase(),
      mnozstvi: prectiKusy(f.get('mnozstvi')), cenaKc: prectiCislo(f.get('cenaKc')),
    };
    const chyby = zkontrolujRucniNakup(nakup);
    el.rucniChyby.hidden = chyby.length === 0;
    el.rucniChyby.replaceChildren(...chyby.map((c) => Object.assign(document.createElement('li'), { textContent: c })));
    if (chyby.length) return;
    zmen(() => {
      stav.rucni.push(nakup);
    });
    for (const pole of ['aktivum', 'datum', 'mnozstvi', 'cenaKc']) el.rucni.elements[pole].value = '';
    oznam(`Nákup ${nakup.aktivum} je přidaný.`);
  });

  /* ---------- Uložení (jen na kliknutí) ---------- */

  pripojUlozeni({
    id: 'vypisy',
    // Ukázková data se neukládají: uložil by se jen prázdný stav s tvým nastavením.
    ziskej: () => (ukazka ? { ...vychoziStav(), nastaveni: stav.nastaveni } : stav),
    obnov: (data) => {
      stav = { ...vychoziStav(), ...data, nastaveni: { ...vychoziStav().nastaveni, ...(data?.nastaveni || {}) } };
      ukazka = false;
      if (!stav.soubory.length && !stav.rucni.length) nactiUkazku();
      zajistiKurzy().then(prepocitej);
    },
  });

  nactiUkazku();
  prepocitej();
}
