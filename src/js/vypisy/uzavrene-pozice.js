// Výpis uzavřených pozic: nákup i prodej jednoho obchodu jsou na jednom řádku (čistý ES modul bez DOM).
// Průvodce čte z řádku jeden obchod. U takového souboru by načetl jen nákupy a všechny prodeje by zmizely,
// proto ho nástroj nenačte a řekne proč.
import { prectiCislo, prectiCas } from './hodnoty.js';

const klic = (t) => String(t ?? '').replace(/([a-z])([A-Z])/g, '$1 $2').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Dvě dvojice názvů: otevření a uzavření pozice, nákup a prodej.
const STRANY = [
  { dvojice: 'pozice', zacatek: /\b(open(ed|ing)?|entry|start(ed|ing)?|begin(ning)?|zacat\w*|zahajen\w*|otevren\w*|otevrel\w*|otevirac\w*|vstup\w*)\b/, konec: /\b(clos(e|ed|ing)|exit|end(ed|ing)?|finish(ed)?|konec|ukoncen\w*|uzavren\w*|uzavrel\w*|uzavirac\w*|zavren\w*|zavirac\w*|vystup\w*)\b/ },
  { dvojice: 'obchod', zacatek: /\b(buy|bought|purchased?|acquired|acquisition|nakup\w*|nakoup\w*|koup\w*|kupni|nabyt\w*|nabyvac\w*|porizen\w*|porizovac\w*|cost basis)\b/, konec: /\b(sell|sold|sale|selling|disposed|disposal|prodej\w*|proda[nl]\w*|zcizen\w*)\b/ },
];
// Poplatky, počty kusů a čísla pokynů o ceně ani dni druhé strany obchodu nic neříkají.
const JINE = /\b(fees?|commissions?|poplat\w*|qty|quantity|amount|volume|shares|units|mnozstvi|pocet|kus\w*|objem|castka|currency|men[ay]|ccy|id|order|cislo|indicator|reason|duvod|type|typ|tax|dan)\b/;
const CENA = /\b(price|rate|value|cen[ayu]|kurz\w*|hodnot\w*|cost|basis|px|proceeds|vynos)\b/;
// „Kurz nákup“ a „Kurz prodej“ můžou být ceny jednoho obchodu, ale i kurzy měn. Samy o sobě proto soubor nezamknou.
const JEN_KURZ = (k) => /\b(rate|kurz\w*)\b/.test(k) && !CENA.test(k.replace(/\b(rate|kurz\w*)\b/g, ' '));
// „Buy amount“ a „Sell amount“ bývají dvě strany jedné směny. Tady je naopak jasné, že jde o cenu nákupu a cenu prodeje.
const CASTKA_OBCHODU = /^(castka nakupu|castka prodeje|(purchase|sale) amount)$/;

const vyplnene = (text) => { const t = String(text ?? '').trim(); return t !== '' && !/^([-–—]+|n\/?a|null|none)$/i.test(t); };

/** Název bez pořadí, které dostal druhý sloupec se stejným názvem: „Time (2)“ → „Time“. */
const bezPoradi = (nazev) => String(nazev).replace(/ \(\d+\)$/, '');

/** Dva sloupce s časem a dva s cenou, které se jmenují stejně („Time, Price, Time, Price“): otevření a uzavření pozice. */
function stejnePojmenovane(hlavicka, radky, druh) {
  const dvojice = (co) => {
    for (const [i, nazev] of hlavicka.entries()) {
      const j = hlavicka.findIndex((n, k) => k > i && bezPoradi(n) === bezPoradi(nazev));
      if (j > 0 && druh(i) === co && druh(j) === co) return [i, j];
    }
    return null;
  };
  const [casy, ceny] = [dvojice('cas'), dvojice('cena')];
  if (!casy || !ceny) return null;
  const plne = radky.filter((r) => [...casy, ...ceny].every((i) => vyplnene(r.bunky[i]))).length;
  return plne * 2 >= radky.length && plne > 0 ? [...casy, ...ceny].map((i) => hlavicka[i]) : null;
}

/**
 * Je v souboru nákup i prodej na jednom řádku?
 * @param {{ hlavicka: string[], radky: Array<{ bunky: string[] }> }} tabulka
 * @returns {null | { sloupce: string[] }} sloupce = podle čeho se to pozná, vždy nákup a prodej za sebou
 */
export function uzavrenePozice({ hlavicka, radky }) {
  const klice = hlavicka.map(klic);
  // Denní ceny z burzy (Open, High, Low, Close) jsou ceny trhu, ne obchodu.
  const trh = klice.some((k) => /\bhigh\b/.test(k)) && klice.some((k) => /\blow\b/.test(k));
  const druh = (i) => {
    const castka = CASTKA_OBCHODU.test(klice[i]);
    if (!klice[i] || (JINE.test(klice[i]) && !castka)) return null;
    const hodnoty = radky.map((r) => r.bunky[i]).filter(vyplnene).slice(0, 50);
    if (!hodnoty.length) return null;
    if (hodnoty.filter((h) => prectiCas(h)).length * 2 > hodnoty.length) return 'cas';
    return (castka || CENA.test(klice[i])) && hodnoty.some((h) => prectiCislo(h)) ? 'cena' : null;
  };
  const sloupce = STRANY.flatMap(({ dvojice, zacatek, konec }) => hlavicka.flatMap((nazev, i) => {
    const strana = konec.test(klice[i]) ? (zacatek.test(klice[i]) ? null : 'konec') : zacatek.test(klice[i]) ? 'zacatek' : null;
    const co = strana && druh(i);
    return co ? [{ nazev, i, dvojice, strana, co }] : [];
  }));
  /** Dvojice sloupců vyplněných na jednom řádku. `vsude` = skoro na všech řádcích, jinak stačí jeden. */
  const par = (a, b, vsude = false) => {
    for (const x of sloupce.filter(a)) {
      for (const y of sloupce.filter(b)) {
        const oba = radky.filter((r) => vyplnene(r.bunky[x.i]) && vyplnene(r.bunky[y.i]) && prectiCislo(r.bunky[y.i]) !== 0).length;
        if (vsude ? oba >= 0.9 * radky.length : oba > 0) return [x.nazev, y.nazev];
      }
    }
    return null;
  };
  const strana = (co, kde, dvojice) => (s) => s.strana === kde && s.co === co && (!dvojice || s.dvojice === dvojice);
  const dvojice = (co, d, vsude) => par(strana(co, 'zacatek', d), strana(co, 'konec', d), vsude);
  // Čas zadání a dokončení pokynu (Open time, Close time) sám nestačí, musí tam být i cena jedné strany. Datum nákupu
  // vedle data prodeje stačí.
  const maCenu = sloupce.some((s) => s.co === 'cena' && !(trh && s.dvojice === 'pozice'));
  const dny = dvojice('cas', 'obchod') ?? (maCenu ? dvojice('cas') : null) ?? par(strana('cena', 'zacatek', 'obchod'), strana('cas', 'konec', 'obchod'));
  // Bez dat musí být obě ceny skoro všude: jinak to může být výpis, kde je u prodeje pro přehled i nákupní cena.
  const jenKurzy = (p) => !dny && p?.every((nazev) => JEN_KURZ(klic(nazev)));
  const ceny = [trh ? null : dvojice('cena', 'pozice', !dny), dvojice('cena', 'obchod', !dny)].find((p) => p && !jenKurzy(p)) ?? null;
  const nalez = [dny, ceny].filter(Boolean).flat();
  if (nalez.length) return { sloupce: [...new Set(nalez)] };
  const stejne = stejnePojmenovane(hlavicka, radky, druh);
  if (stejne) return { sloupce: stejne };
  // Není jisté, co to je: průvodce se zeptá (viz moznePozice).
  const kurzy = dvojice('cena', 'obchod', true);
  return kurzy ? { sloupce: kurzy, nejiste: true } : null;
}

/* ---------- Dvě data na řádku, která jsou od sebe daleko ---------- */

const VZDALENOST_DNI = 14; // vypořádání nebo dokončení pokynu bývá do pár dnů, prodej za týdny až roky
// Data, která o druhé straně obchodu nic neříkají.
const JINE_DATUM = /\b(expir\w*|exspir\w*|splatnost\w*|maturity|valid\w*|platnost\w*|gtd|updated?|modified|aktualiz\w*|upraven\w*|export\w*|generated|vystaven\w*|narozen\w*|birth|cancel\w*|zrus\w*|storn\w*)\b/;

// „1736150400“ může být čas, ale stejně tak číslo pokynu nebo účtu. Čas je to, jen když to říká název sloupce.
const NAZEV_DATA = /\b(date|datum|dat[ae]|time|cas|timestamp|unix|epoch|day|den|opened|closed|created|executed)\b/;
const JEN_CISLICE = /^\d+$/;

const dataTabulky = new WeakMap();
/** Sloupce s datem: { nazev, dny } – den od roku 1970 na každém řádku, null = na řádku datum není. Počítá se jednou. */
function sloupceSDatem(tabulka) {
  if (!dataTabulky.has(tabulka)) {
    const { hlavicka, radky } = tabulka;
    dataTabulky.set(tabulka, hlavicka.flatMap((nazev, i) => {
      if (!nazev || JINE_DATUM.test(klic(nazev))) return [];
      const vzorek = radky.map((r) => r.bunky[i]).filter(vyplnene).slice(0, 50);
      if (!vzorek.length || vzorek.filter((h) => prectiCas(h)).length * 2 <= vzorek.length) return [];
      return [{ nazev, cisloBezNazvu: vzorek.every((h) => JEN_CISLICE.test(h.trim())) && !NAZEV_DATA.test(klic(nazev)), dny: radky.map((r) => { const cas = prectiCas(r.bunky[i]); return cas ? Date.parse(`${cas.datum}T00:00:00Z`) / 864e5 : null; }) }];
    }));
  }
  return dataTabulky.get(tabulka);
}

/**
 * Může být na jednom řádku nákup i prodej, i když to z názvů sloupců nejde poznat? Podezřelé je druhé datum, které je
 * u většiny řádků o týdny jinde než datum obchodu („Od“ a „Do“), nebo dvojice „Kurz nákup“ a „Kurz prodej“.
 * @param {string|null} datum – sloupec, který průvodce bere jako datum obchodu
 * @param {object|null} pozice – výsledek uzavrenePozice pro stejnou tabulku
 * @returns {null | { sloupce: string[], radek: number, hodnoty: string[] }} sloupce, řádek a hodnoty = příklad ze souboru
 */
export function moznePozice(tabulka, datum, pozice) {
  const { hlavicka, radky } = tabulka;
  const priklad = (sloupce, r) => ({ sloupce, radek: r.cislo, hodnoty: sloupce.map((n) => String(r.bunky[hlavicka.indexOf(n)] ?? '').trim()) });
  const data = sloupceSDatem(tabulka);
  const hlavni = data.find((s) => s.nazev === datum);
  for (const s of hlavni ? data : []) {
    if (s === hlavni || s.cisloBezNazvu) continue;
    const obe = radky.map((_, r) => r).filter((r) => hlavni.dny[r] != null && s.dny[r] != null);
    const daleko = obe.filter((r) => Math.abs(hlavni.dny[r] - s.dny[r]) > VZDALENOST_DNI);
    if (daleko.length * 2 > obe.length) return priklad([datum, s.nazev], radky[daleko[0]]);
  }
  return pozice?.nejiste ? priklad(pozice.sloupce, radky.find((r) => pozice.sloupce.every((n) => vyplnene(r.bunky[hlavicka.indexOf(n)])))) : null;
}

/* ---------- Počet kusů schovaný v textu ---------- */

// „OPEN BUY 10 @ 200.00“, „CLOSE BUY 5/10 @ 300.00“, „Nákup 10 ks @ 200“: počet kusů je číslo před zavináčem.
const KUSY_V_TEXTU = /\b(?:buy|bought|sell|sold|nakup\w*|prodej\w*|purchase|sale)\b\D{0,12}(\d[\d.,]*)(?:\s*\/\s*\d[\d.,]*)?\s*(?:ks|pcs|shares)?\s*@\s*\d/i;
const bezDiakritiky = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/**
 * Je počet kusů jen v textu a ve vlastním sloupci chybí? Tak vypadá historie hotovostních operací u brokera: sloupec
 * s částkou by nástroj vzal jako počet kusů.
 * @returns {null | { sloupce: string[], vTextu: string }} vTextu = příklad ze souboru
 */
export function kusyVTextu({ hlavicka, radky }) {
  for (const [i, nazev] of hlavicka.entries()) {
    const nalezy = radky.flatMap((r) => { if (!String(r.bunky[i] ?? '').includes('@')) return []; const m = KUSY_V_TEXTU.exec(bezDiakritiky(r.bunky[i])); return m ? [{ r, kusy: prectiCislo(m[1]) }] : []; });
    if (!nalezy.length) continue;
    const maSloupec = hlavicka.some((_, j) => j !== i && nalezy.filter(({ r, kusy }) => Math.abs(prectiCislo(r.bunky[j]) ?? NaN) === kusy).length * 2 > nalezy.length);
    if (!maSloupec) return { sloupce: [nazev], vTextu: String(nalezy[0].r.bunky[i]).trim() };
  }
  return null;
}

/** Proč soubor nenačteme (bez HTML). */
export function duvodPozic({ sloupce, vTextu }) {
  if (vTextu) return `Počet kusů je v souboru jen v textu (sloupec „${sloupce[0]}“, například „${vTextu}“). Takové rozložení nástroj neumí: jako počet kusů by vzal částku. Bývá to historie hotovostních operací, třeba z XTB.`;
  return `Na jednom řádku je nákup i prodej (sloupce ${sloupce.map((s) => `„${s}“`).join(', ')}). Bývá to přehled uzavřených pozic. Takové rozložení nástroj neumí: načetl by jen nákupy a prodeje by ve výsledku chyběly.`;
}
