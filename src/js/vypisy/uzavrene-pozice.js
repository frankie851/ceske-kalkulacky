// Výpis uzavřených pozic: nákup i prodej jednoho obchodu jsou na jednom řádku (čistý ES modul bez DOM).
// Průvodce čte z řádku jeden obchod. U takového souboru by načetl jen nákupy a všechny prodeje by zmizely,
// proto ho nástroj nenačte a řekne proč.
import { prectiCislo, prectiCas } from './hodnoty.js';

const klic = (t) => String(t ?? '').replace(/([a-z])([A-Z])/g, '$1 $2').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Dvě dvojice názvů: otevření a uzavření pozice, nákup a prodej.
const STRANY = [
  { dvojice: 'pozice', zacatek: /\b(open(ed|ing)?|entry|otevren\w*|otevrel\w*|otevirac\w*|vstup\w*)\b/, konec: /\b(clos(e|ed|ing)|exit|uzavren\w*|uzavrel\w*|uzavirac\w*|zavren\w*|zavirac\w*|vystup\w*)\b/ },
  { dvojice: 'obchod', zacatek: /\b(buy|bought|purchased?|acquired|acquisition|nakup\w*|nakoup\w*|porizen\w*|porizovac\w*|cost basis)\b/, konec: /\b(sell|sold|sale|selling|disposed|disposal|prodej\w*|proda[nl]\w*)\b/ },
];
// Poplatky, počty kusů a čísla pokynů o ceně ani dni druhé strany obchodu nic neříkají.
const JINE = /\b(fees?|commissions?|poplat\w*|qty|quantity|amount|volume|shares|units|mnozstvi|pocet|kus\w*|objem|castka|currency|men[ay]|ccy|id|order|cislo|indicator|reason|duvod|type|typ|tax|dan)\b/;
const CENA = /\b(price|rate|value|cen[ayu]|kurz\w*|hodnot\w*|cost|basis|px|proceeds|vynos)\b/;
// „Buy amount“ a „Sell amount“ bývají dvě strany jedné směny. Tady je naopak jasné, že jde o cenu nákupu a cenu prodeje.
const CASTKA_OBCHODU = /^(castka nakupu|castka prodeje|(purchase|sale) amount)$/;

const vyplnene = (text) => { const t = String(text ?? '').trim(); return t !== '' && !/^([-–—]+|n\/?a|null|none)$/i.test(t); };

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
  const ceny = (trh ? null : dvojice('cena', 'pozice', !dny)) ?? dvojice('cena', 'obchod', !dny);
  const nalez = [dny, ceny].filter(Boolean).flat();
  return nalez.length ? { sloupce: [...new Set(nalez)] } : null;
}

/** Proč soubor nenačteme (bez HTML). */
export function duvodPozic({ sloupce }) {
  return `Na jednom řádku je nákup i prodej (sloupce ${sloupce.map((s) => `„${s}“`).join(', ')}). Bývá to přehled uzavřených pozic. Takové rozložení nástroj neumí: načetl by jen nákupy a prodeje by ve výsledku chyběly.`;
}
