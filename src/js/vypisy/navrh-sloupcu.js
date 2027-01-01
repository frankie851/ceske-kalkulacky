// Co znamenají sloupce cizího výpisu: stav pokynu, skutečně provedené množství, poplatek a měna částky
// (čistý ES modul bez DOM). Všechno jsou návrhy pro průvodce mapováním. Kde název ani obsah nestačí,
// vrací se null a průvodce se zeptá.
import { prectiCislo, odhadniDesetinnou } from './hodnoty.js';
import { dilciMena, sPameti } from './transakce.js';
import { jednotkaCisla, souhlasiJednotka, stejnaMena, jeProtimena, nazevMenyUCisla, sloupecCisel } from './jednotky.js';

/** Název sloupce nebo hodnota typu bez diakritiky, malými písmeny, jen písmena a číslice. */
export const klic = sPameti((t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());

/** Totéž pro název sloupce psaný dohromady: „isCanceled“, „orderStatus“. */
const klicNazvu = (t) => klic(String(t ?? '').replace(/([a-z])([A-Z])/g, '$1 $2'));

export const NEJVIC_HODNOT = 20; // sloupec s víc různými texty je popis, ne typ ani stav

/** Hodnoty jednoho sloupce řádek po řádku (oříznuté texty). */
const bunkySloupce = (radky, i) => radky.map((r) => String(r.bunky[i] ?? '').trim());
const ruzne = (hodnoty) => [...new Set(hodnoty.filter(Boolean))];

/**
 * Jsou v hodnotách čísla? Prázdný sloupec číselný není, pomlčka nic neříká, procenta nejsou počet ani částka.
 * @param {number} [podil] – jaká část hodnot musí jít přečíst (nečitelný zbytek se pak ukáže mezi nerozpoznanými)
 */
function jsouCisla(hodnoty, podil = 1) {
  const h = hodnoty.filter((x) => x && prectiCislo(x) !== null);
  return h.length > 0 && h.filter((x) => !Number.isNaN(prectiCislo(x)) && !x.includes('%')).length >= podil * h.length;
}

/** Čísla ze sloupce bez znaménka (nečitelná a prázdná = null). */
function cislaSloupce(radky, i) {
  const hodnoty = bunkySloupce(radky, i);
  const desetinna = odhadniDesetinnou(hodnoty) ?? 'auto';
  return hodnoty.map((h) => { const n = prectiCislo(h, { desetinna }); return n == null || Number.isNaN(n) ? null : Math.abs(n); });
}

/* ---------- Stav pokynu: proběhl obchod, nebo ne? ---------- */

const PREDMET = '(?:(?:user|system|auto|order|trade|pokyn|objednavka|obchod|nakup|prodej|transakce) )?(?:se )?';
const NEPROVEDENO = new RegExp(`^${PREDMET}(cancel(l?ed)?|cancell?ation|rejected|expired|failed|failure|error|declined|denied|void(ed)?|aborted|timeout|timed out|unfilled|unexecuted|unsuccessful|not (filled|executed|completed|settled)`
  + '|zrusen[oyai]?|storno|stornovan[oyai]?|zamitnut[oyai]?|odmitnut[oyai]?|expirovan[oyai]?|neproveden[oyai]?|neprovedl[aoiy]?|neprobehl[aoiy]?|neuskutecnen[oyai]?|neuskutecnil[aoiy]?|nepoveden[oyaie]?|nepovedl[aoiy]?|nedokoncen[oyai]?|nevyrizen[oyai]?|nerealizovan[oyai]?|neuspesn[eyoa]|selhal[oai]?|vyprsel[oai]?|propadl[oyai]?)'
  + '( by( \\w+)+| (uzivatelem|klientem|burzou|systemem|order|trade|pokyn|objednavka|obchod|transakce))?$');
const PROVEDENO = new RegExp(`^${PREDMET}((fully|completely|plne|uplne|zcela) )?(filled|executed|completed?|done|settled|success(ful|fully)?|succeeded|finished|traded|ok`
  + '|vyrizen[oyai]?|proveden[oyai]?|dokoncen[oyai]?|hotov[oyai]|uspesn[eyoa]|splnen[oyai]?|realizovan[oyai]?|zobchodovan[oyai]?|vyporadan[oyai]?)$');
// Slova, u kterých ani v poznámce nejde předpokládat, že obchod proběhl celý.
const PODEZRELE = /cancel|zrus|storn|reject|zamit|odmit|fail|selh|expir|vyprs|denied|timeout|timed out|pending|ceka|partial|castec|\bopen\b|otevren|\bne(prov|prob|pov|usk|dok|vyriz|usp|real)/;

// Poznámka, která tím začíná: „Cancelled at 10:33“, „Order was cancelled by user“, „Zrušeno klientem 1. 2.“.
const ZACATEK_ZRUSENO = new RegExp(`^${PREDMET}((was|has been|byl[ao]?) )?(cancell?ed|rejected|expired|failed|declined|aborted|timed out|zrusen[oyai]?|stornovan[oyai]?|storno|zamitnut[oyai]?|odmitnut[oyai]?|ne(proveden|provedl|probehl|uskutecnen|uskutecnil|poveden|povedl)[oyaie]?)\\b`);

const SLOUPEC_STAVU = /\b(status|state|stav)\b/;
const SLOUPEC_STORNA = /\b(storn\w*|(is)?cancel\w*|zrus\w*|reject\w*|zamitn\w*|odmitn\w*|neproved\w*|neprobeh\w*|neuspes\w*|unsuccessful|not (executed|completed|success\w*)|failed|failure|declined|voided|aborted|reversed|refunded|expired)\b/;
// „Cancel After“ nebo „Cancel policy“ je platnost pokynu, „Cancelable“ jeho možnost a „Cancellation fee“ poplatek. O tom, jestli se obchod provedl, nic neříkají.
const NENI_STORNO = /\b(after|until|policy|fees?|poplat\w*|cancell?abl\w*|refundabl\w*|zrusiteln\w*|stornovateln\w*)\b/;
const jeSloupecStorna = (k) => SLOUPEC_STORNA.test(k) && !NENI_STORNO.test(k);
// Opačný význam: „Provedeno = Ne“ nebo „Success = false“ znamená, že obchod neproběhl.
const SLOUPEC_PROVEDENI = /\b(success\w*|succeeded|executed|completed?|done|filled|settled|proveden\w*|provedl\w*|probeh\w*|dokoncen\w*|uspech|uspesn\w*|vyporadan\w*)\b/;
// „Cancelled Qty“ je množství: jednička v něm není „ano, zrušeno“, zbytek pokynu se mohl provést.
const MNOZSTVI_STORNA = /\b(qty|quantity|amount|volume|shares|units|mnozstvi|pocet|kus\w*|objem)\b/;
// „Stav účtu“ nebo „Stav po obchodu“ je zůstatek, ne stav pokynu.
const ZUSTATEK = /\b(uctu|konta|zasob\w*|majetku|portfolia|penezenky|balance|po|pred)\b/;

/**
 * Co říká hodnota ze sloupce se stavem pokynu.
 * @returns {'pocitat'|'nepocitat'|null} null = nejde poznat (Pending, Partially filled, Closed…)
 */
export function navrhniStav(hodnota, sloupec = '') {
  const k = klic(hodnota);
  const s = klicNazvu(sloupec);
  const storno = jeSloupecStorna(s);
  if (storno && MNOZSTVI_STORNA.test(s) && prectiCislo(hodnota)) return null;
  // Číslo ve sloupci „Provedeno“ nebo „Filled“ je množství, ne ano nebo ne.
  if (storno || (SLOUPEC_PROVEDENI.test(s) && !(jeProvedene(sloupec) && /^\d$/.test(k)))) {
    if (/^(ano|a|yes|y|true|1|x)$/.test(k)) return storno ? 'nepocitat' : 'pocitat';
    if (/^(ne|n|no|false|0)$/.test(k)) return storno ? 'pocitat' : 'nepocitat';
  }
  return NEPROVEDENO.test(k) ? 'nepocitat' : PROVEDENO.test(k) ? 'pocitat' : null;
}

/**
 * Pojistka pro sloupce, které průvodce jako stav nevybral: je v buňce napsané, že obchod neproběhl? Stačí, když
 * tak text začíná („Zrušeno 1. 2.“). Ve sloupci s názvem Status i kdekoli v textu.
 */
export const jeZruseno = (text, sloupec) => navrhniStav(text) === 'nepocitat' || ZACATEK_ZRUSENO.test(klic(text)) || (SLOUPEC_STAVU.test(klicNazvu(sloupec)) && PODEZRELE.test(klic(text)));

/* Sloupec jako „Canceled At“, „Cancel reason“ nebo „Cancelled Qty“ slovo o stavu nemá. Zrušení je poznat jen z toho,
   že je v něm něco vyplněné. Všechny vyplněné hodnoty mají proto jednu společnou odpověď. */

/** Klíč společné odpovědi. Mezera na začátku: hodnota ze souboru to být nemůže, buňky jsou oříznuté. */
export const STAV_VYPLNENO = ' vyplneno';
const jeNic = (text) => !text || /^([-–—]+|n\/?a|null|none|never|nikdy|zadn[ey]|žádn[ýáé]|0000-00-00.*)$/i.test(text) || prectiCislo(text) === 0;

/** Pod kterým klíčem je v `stavy` odpověď pro text z buňky. */
export const klicStavu = (text, stavy) => (Object.hasOwn(stavy, text) || !Object.hasOwn(stavy, STAV_VYPLNENO) ? text : jeNic(text) ? '' : STAV_VYPLNENO);

/** Hodnoty, které v takovém sloupci znamenají, že se s pokynem něco stalo; [] = sloupec o zrušení nic neříká. */
function vyplneneStorno(nazev, hodnoty) {
  if (!jeSloupecStorna(klicNazvu(nazev))) return SLOUPEC_PROVEDENI.test(klicNazvu(nazev)) ? hodnoty.filter((x) => navrhniStav(x, nazev) === 'nepocitat') : [];
  return hodnoty.filter((x) => !jeNic(x) && navrhniStav(x, nazev) !== 'pocitat');
}

/**
 * Sloupce s vyplněným zrušením. Zrušené množství nic nepřidá tam, kde je ve výpisu i provedené („Filled“).
 * @returns {Array<{ i: number, nazev: string, radky: number[] }>} radky = pořadí řádků, kde je vyplněný
 */
export function sloupceStorna(hlavicka, radky) {
  const provedene = najdiProvedene(hlavicka, radky) >= 0;
  return hlavicka.map((nazev, i) => {
    const bunky = bunkySloupce(radky, i);
    const vyplnene = new Set(vyplneneStorno(nazev, ruzne(bunky)));
    return { i, nazev, cisla: jsouCisla([...vyplnene]), radky: bunky.flatMap((b, r) => (vyplnene.has(b) ? [r] : [])) };
  }).filter((s) => s.radky.length && !sloupecCisel(s.nazev) && !(s.cisla && provedene)).map(({ cisla, ...s }) => s);
}

/**
 * Sloupec, který říká, jestli se obchod provedl: podle názvu (Status, Stav), nebo podle obsahu (někde je „Zrušeno“).
 * @param {Set<number>} pouzite – sloupce, které už mají jiný význam
 * @returns {number} pořadí sloupce, -1 = žádný
 */
export function najdiSloupecStavu(hlavicka, radky, pouzite = new Set()) {
  const volne = hlavicka.map((h, i) => ({ i, k: klicNazvu(h), h, hodnoty: ruzne(bunkySloupce(radky, i)) })).filter(({ i, k }) => k && !pouzite.has(i));
  const podleNazvu = volne.filter(({ k }) => SLOUPEC_STAVU.test(k) && !ZUSTATEK.test(k));
  if (!radky.length) return podleNazvu[0]?.i ?? -1;
  const mozne = volne.filter(({ hodnoty }) => hodnoty.length > 0 && hodnoty.length <= NEJVIC_HODNOT);
  const znamych = ({ hodnoty, h }) => hodnoty.filter((x) => navrhniStav(x, h)).length / hodnoty.length;
  const stavy = mozne.filter((s) => podleNazvu.some((p) => p.i === s.i) && (!jsouCisla(s.hodnoty) || s.hodnoty.every((x) => /^\d$/.test(x)))).sort((a, b) => znamych(b) - znamych(a));
  // „Provedeno: Ano, Ne“ i „Provedeno: Ano, nic“. Samé „Ano“ o ničem nerozhoduje, takový sloupec není potřeba.
  const provedeni = (s) => SLOUPEC_PROVEDENI.test(s.k) && znamych(s) === 1 && (s.hodnoty.some((x) => navrhniStav(x, s.h) === 'nepocitat') || bunkySloupce(radky, s.i).includes(''));
  return (stavy[0] ?? mozne.find((s) => jeSloupecStorna(s.k) && znamych(s) === 1) ?? mozne.find(({ hodnoty }) => hodnoty.some((x) => navrhniStav(x) === 'nepocitat'))
    ?? mozne.find(provedeni) ?? sloupceStorna(hlavicka, radky).find(({ i, nazev }) => !pouzite.has(i) && jeSloupecStorna(klicNazvu(nazev))))?.i ?? -1;
}

/**
 * Návrh, které hodnoty stavu se počítají: { hodnota: 'pocitat' | 'nepocitat' | null }. Klíč '' = prázdná buňka,
 * STAV_VYPLNENO = cokoli vyplněného ve sloupci jako „Canceled At“.
 * @param {string|null} sloupecMnozstvi – zrušený pokyn se mohl zčásti provést: když sloupec s provedeným množstvím
 *   (Filled) nebo jiný sloupec o provedení (Cum Filled Qty, Dealt Amount) u takového řádku není nulový, návrh se nedělá
 */
export function stavySloupce({ hlavicka, radky }, sloupec, sloupecMnozstvi = null) {
  const i = sloupec ? hlavicka.indexOf(sloupec) : -1;
  if (i < 0) return {};
  const bunky = bunkySloupce(radky, i);
  const k = klicNazvu(sloupec);
  const hodnoty = ruzne(bunky);
  const provedeno = jeProvedene(sloupecMnozstvi) ? cislaSloupce(radky, hlavicka.indexOf(sloupecMnozstvi)) : null;
  const casti = hlavicka.flatMap((h, j) => (j !== i && O_PROVEDENI.test(klicNazvu(h)) && !O_NEPROVEDENI.test(klicNazvu(h)) ? [cislaSloupce(radky, j)] : []));
  const necoSeProvedlo = radky.map((_, r) => casti.some((c) => c[r] > 0));
  const storno = vyplneneStorno(sloupec, hodnoty);
  const cisla = jsouCisla(storno);
  if (storno.some((h) => !navrhniStav(h, sloupec)) && !hodnoty.some((h) => navrhniStav(h) != null)) {
    // Datum, důvod nebo množství zrušení. Co to znamená, řekne uživatel jednou za celý sloupec.
    const zname = cisla ? [] : hodnoty.filter((h) => navrhniStav(h, sloupec));
    const zbytek = bunky.map((b) => !jeNic(b) && !zname.includes(b));
    const nicSeNeprovedlo = provedeno && zbytek.every((z, r) => !z || (provedeno[r] === 0 && !necoSeProvedlo[r]));
    return { ...Object.fromEntries(zname.map((h) => [h, navrhniStav(h, sloupec)])), [STAV_VYPLNENO]: nicSeNeprovedlo ? 'nepocitat' : null, ...(bunky.some(jeNic) && { '': 'pocitat' }) };
  }
  // Sloupec s jiným názvem, kde je mezi jinými texty i „zrušeno“: ostatní texty o stavu nic neříkají.
  const jeStav = SLOUPEC_STAVU.test(k) || jeSloupecStorna(k) || SLOUPEC_PROVEDENI.test(k) || hodnoty.some((h) => navrhniStav(h, sloupec) === 'pocitat');
  const stavy = {};
  for (const h of hodnoty) {
    const navrh = navrhniStav(h, sloupec);
    stavy[h] = navrh === 'nepocitat' && necoSeProvedlo.some((ano, r) => ano && bunky[r] === h) ? null
      : navrh ?? (jeStav || PODEZRELE.test(klic(h)) ? null : 'pocitat');
  }
  if (bunky.includes('')) stavy[''] = jeStav && Object.values(stavy).some((s) => s !== 'nepocitat') ? null : 'pocitat';
  return stavy;
}

/* ---------- Množství a částka ---------- */

const SLOVO_PROVEDENO = /^(filled|executed|exec|dealt|matched|traded|proveden[eo]|zobchodovan[eo])$/;
const SLOVO_NAVIC = /^(cum|cumulative|cumulated|accumulated|skutecne|skutecny|actual|actually)$/;
// Jakýkoli sloupec o provedené části pokynu, i částka nebo procento („Dealt Amount“, „Filled %“).
const O_PROVEDENI = /\b(filled|executed|exec|dealt|matched|traded|cum\w* (qty|quantity)|proveden\w*|zobchodovan\w*)\b/;
const O_NEPROVEDENI = /\b(not|remaining|leaves|zbyv\w*)\b/;
const SLOVO_MNOZSTVI = /^(qty|quantity|amount|size|volume|vol|shares|units|mnozstvi|pocet|kusu|ks|objem|base|asset|coin)$/;
/** Název sloupce se skutečně provedeným množstvím („Filled“, „Executed Qty“, „Cum Filled Qty“), ne cena nebo čas provedení. */
export function jeProvedene(nazev) {
  const slova = klicNazvu(nazev).split(' ');
  if (/%|\b(pct|percent|procent)/i.test(String(nazev))) return false;
  if (slova.some((s) => /^(dealt|matched|traded)$/.test(s)) && slova.some((s) => /^(amount|volume|vol)$/.test(s))) return false; // „Dealt Amount“ bývají peníze
  const provedeno = slova.some((s) => SLOVO_PROVEDENO.test(s)) || /\bcum\w* (qty|quantity)\b/.test(slova.join(' '));
  return provedeno && slova.every((s) => SLOVO_PROVEDENO.test(s) || SLOVO_MNOZSTVI.test(s) || SLOVO_NAVIC.test(s));
}

const PRUBEZNE = /\b(cum\w*|accumulated)\b/;
const ZADANE = /^(order|ordered|orig|original|objednan[eo]|zadan[eo])$/;

/**
 * Sloupec se skutečně provedeným množstvím, nebo -1. Pokyn a provedení se můžou lišit, počítá se provedení.
 * Průběžný součet („Cum Filled Qty“) platí jen tam, kde nikde není větší než množství pokynu. Jinak jsou v souboru
 * jednotlivá provedení téhož pokynu a součet by je počítal vícekrát.
 */
export function najdiProvedene(hlavicka, radky) {
  const mozne = hlavicka.flatMap((h, i) => (jeProvedene(h) && (!radky.length || jsouCisla(bunkySloupce(radky, i), 0.5)) ? [i] : []));
  const prubezne = (i) => PRUBEZNE.test(klicNazvu(hlavicka[i]));
  const zaPokyn = (i) => {
    const soucet = cislaSloupce(radky, i);
    return hlavicka.some((h, j) => {
      if (mozne.includes(j) || !klicNazvu(h).split(' ').every((s) => SLOVO_MNOZSTVI.test(s) || ZADANE.test(s))) return false;
      const dvojice = cislaSloupce(radky, j).map((n, r) => [soucet[r], n]).filter(([a, b]) => a != null && b != null);
      return dvojice.length > 0 && dvojice.every(([a, b]) => a <= b);
    });
  };
  return mozne.find((i) => !prubezne(i)) ?? mozne.find(zaPokyn) ?? -1;
}

/** Sloupce s počtem provedených kusů, u kterých název nepřipouští částku v penězích. */
export const sloupceProvedenychKusu = (hlavicka) => hlavicka.filter((h) => jeProvedene(h) && !/\b(amount|volume|vol|objem|size)\b/.test(klicNazvu(h)));

/**
 * Sloupce s množstvím celého pokynu („Quantity“, „Order Qty“) vedle sloupce s množstvím provedeným.
 * „Amount“ nebo „Volume“ můžou být i peníze. Platí jen tehdy, když se někde s provedeným množstvím shodují.
 * @returns {number[]} pořadí sloupců
 */
export function sloupceZadanehoMnozstvi(hlavicka, radky, sloupce) {
  const provedene = cislaSloupce(radky, hlavicka.indexOf(sloupce.mnozstvi));
  const pouzite = new Set(Object.values(sloupce));
  return hlavicka.flatMap((h, i) => {
    const slova = klicNazvu(h).split(' ');
    if (!h || pouzite.has(h) || jeProvedene(h) || !slova.every((s) => SLOVO_MNOZSTVI.test(s) || ZADANE.test(s))) return [];
    const jenKusy = slova.some((s) => /^(qty|quantity|shares|units|mnozstvi|pocet|kusu|ks)$/.test(s));
    return jenKusy || cislaSloupce(radky, i).some((n, r) => n > 0 && n === provedene[r]) ? [i] : [];
  });
}

export const TOLERANCE_SOUCINU = 0.05; // o kolik se smí množství × cena lišit od částky (zaokrouhlení, poplatek v částce)

/** Vychází u většiny řádků částka = množství × cena? null = není na čem to ověřit. */
function sediSoucin(castky, mnozstvi, ceny) {
  const radky = castky.map((c, i) => [c, mnozstvi[i] * ceny[i]]).filter(([c, s]) => c > 0 && s > 0);
  return radky.length ? radky.filter(([c, s]) => Math.abs(c - s) <= TOLERANCE_SOUCINU * c).length * 2 > radky.length : null;
}

// Názvy, které mohou znamenat počet kusů i částku v penězích.
const OBOJAKE = /^(amount|volume|vol|objem|castka|value|change)$/;

/** Je u každého čísla ve sloupci napsaná měna, za kterou se obchoduje, a u množství na stejném řádku jiná nebo žádná? */
function jeVPenezich(radky, i, iMnozstvi) {
  const jednotky = radky.filter((r) => prectiCislo(r.bunky[i])).map((r) => [i, iMnozstvi].map((j) => (j < 0 ? null : jednotkaCisla(r.bunky[j])?.kod)));
  return jednotky.length > 0 && jednotky.every(([kod, uMnozstvi]) => kod && jeProtimena(kod) && kod !== uMnozstvi);
}

/**
 * „Amount“ je někdy počet kusů a jindy částka v penězích. Když je v souboru cena za kus, rozhodne součin, jinak to,
 * jestli je u čísel napsaná měna.
 * @param {{ mnozstvi: number, protihodnota: number, cena: number }} i – pořadí navržených sloupců (-1 = není)
 * @returns {{ mnozstvi: number, protihodnota: number }}
 */
export function rozlisMnozstviACastku(hlavicka, radky, i, pouzite) {
  let { mnozstvi, protihodnota } = i;
  if (mnozstvi < 0 || !radky.length) return { mnozstvi, protihodnota };
  const cisla = new Map();
  const c = (j) => { if (!cisla.has(j)) cisla.set(j, cislaSloupce(radky, j)); return cisla.get(j); };
  const obojake = hlavicka.map((h, j) => j).filter((j) => j !== mnozstvi && OBOJAKE.test(klic(hlavicka[j])) && (j === protihodnota || !pouzite.has(j)) && jsouCisla(bunkySloupce(radky, j)));
  if (i.cena >= 0 && OBOJAKE.test(klic(hlavicka[mnozstvi]))) {
    const jiny = obojake.find((j) => sediSoucin(c(mnozstvi), c(j), c(i.cena)) && !sediSoucin(c(j), c(mnozstvi), c(i.cena)));
    if (jiny != null) return { mnozstvi: jiny, protihodnota: protihodnota < 0 || protihodnota === jiny ? mnozstvi : protihodnota };
  }
  if (protihodnota < 0) {
    const vPenezich = obojake.find((j) => jeVPenezich(radky, j, mnozstvi));
    // Bez ceny jen tam, kde množství nemůže být „provedeno z objednaného“ (Amount by pak byl objednaný počet kusů).
    const stejne = (j) => c(j).every((n, r) => n == null || n === c(mnozstvi)[r]);
    protihodnota = obojake.find((j) => (i.cena >= 0 ? sediSoucin(c(j), c(mnozstvi), c(i.cena)) : !jeProvedene(hlavicka[mnozstvi]) && !stejne(j))) ?? vPenezich ?? -1;
  }
  return { mnozstvi, protihodnota };
}

/* ---------- Cena za kus pod jiným názvem ---------- */

const NAZEV_CENY = /\b(price|cena|kurz|kurs|rate|preis|px|unit cost)\b|\b(per|za) (share|unit|coin|kus|ks|akcii|jednotku|minci)\b/;
// Kurz měny, poplatek, limitní nebo tržní cena a částka celkem cena za kus nejsou.
const NE_CENA = /\b(total|celk\w*|castk\w*|amount|value|hodnot\w*|fees?|poplat\w*|commission\w*|currency|men[auy]|ccy|exchange|fx|tax|vat|dph|dan|interest|urok\w*|smen\w*|devizo\w*|cnb|conversion|konverz\w*|stop|limit|trigger|target|market|current|aktualni|trzni|close|date|datum|time|cas)\b/;

// Podle názvu to může být cena, ale taky kurz měny, cena z jiného dne nebo nákupní cena u prodeje.
const NEJISTA_CENA = /\b(rate|kurz|kurs|last|posledni|open\w*|otevirac\w*|purchase|buy|nakupni|porizovaci|cost|change|zmena|prev\w*|predchozi|high|low|max\w*|min\w*|bid|ask|mid)\b/;

/** Název sám neříká, že je ve sloupci cena, za kterou se obchod provedl. Rozhodnou až čísla (viz cenyKeKontrole). */
export const jeNejistaCena = (nazev) => !NAZEV_CENY.test(klic(nazev)) || NEJISTA_CENA.test(klic(nazev));

/** „Rate“, „Kurz“ a podobně: cena za kus, nebo kurz měny. */
export const muzeBytKurz = (nazev) => /\b(rate|kurz|kurs)\b/.test(klic(nazev));

/**
 * Sloupce, ve kterých může být cena za kus, i když je průvodce nepřiřadil: nejdřív podle názvu, pak ty, kde množství ×
 * hodnota vychází aspoň u dvou řádků jako částka. Slouží jen ke kontrole měny částky (viz cenyKeKontrole).
 */
export function kandidatiCeny(hlavicka, radky, sloupce) {
  const pouzite = new Set(Object.values(sloupce));
  const [iMnozstvi, iCastka] = [sloupce.mnozstvi, sloupce.protihodnota].map((nazev) => hlavicka.indexOf(nazev));
  if (iMnozstvi < 0 || iCastka < 0) return [];
  const volne = hlavicka.map((nazev, i) => ({ nazev, i, k: klic(nazev) }))
    .filter(({ nazev, i, k }) => nazev && !pouzite.has(nazev) && !NE_CENA.test(k) && jsouCisla(bunkySloupce(radky, i), 0.5));
  const podleNazvu = volne.filter(({ k }) => NAZEV_CENY.test(k));
  const mnozstvi = cislaSloupce(radky, iMnozstvi);
  const castky = cislaSloupce(radky, iCastka);
  // Jeden kus nic nedokazuje: s ním se cena rovná jakékoli kopii částky.
  const podleCisel = volne.filter((s) => !podleNazvu.includes(s) && cislaSloupce(radky, s.i).filter((cena, r) => cena > 0 && castky[r] > 0 && Math.abs((mnozstvi[r] ?? 1) - 1) > TOLERANCE_SOUCINU
    && Math.abs(castky[r] - mnozstvi[r] * cena) <= TOLERANCE_SOUCINU * castky[r]).length >= 2);
  return [...podleNazvu, ...podleCisel].map(({ nazev }) => nazev);
}

/* ---------- Poplatek a jeho měna ---------- */

const POPLATEK = /\b(poplat\w+|fees?|commissions?|provize|brokerage)\b/;
const MENA = /\b(men[ay]|currency|ccy)\b/;
// „Currency conversion fee“ je poplatek za směnu měny, ne měna poplatku.
const bezSmenyMen = (k) => k
  .replace(/\b(currency|foreign|fx|mena|menova) (conversion|exchange|konverz\w*|prevod\w*)\b/g, ' ')
  .replace(/\b(conversion|konverz\w*|prevod\w*|smen\w*) (of )?(currency|men[ay]?)\b/g, ' ').replace(/ +/g, ' ').trim();
// „Celkem včetně poplatků“, „Měna poplatku“ nebo „Sazba poplatku“ poplatek nejsou.
const NE_POPLATEK = /\b(men[ay]|currency|ccy|coin|asset|mince|token|total|celkem|castka|amount|value|incl\w*|excl\w*|vcetne|bez|po|pred|net\w*|gross|after|before|rate|sazba|percent\w*|procent\w*|typ|type)\b/;

// „Poplatky celkem“ nebo „Total fees (CZK)“: součet poplatků. Bere se, jen když v souboru jiný poplatek není.
const SOUCET_POPLATKU = /^((total|celkem|celkove|celkovy) (fees?|commissions?|poplat\w+|provize)|(fees?|commissions?|poplat\w+|provize) (total|celkem))( v)?( [a-z]{2,3})?$/;

/** Sloupce, jejichž název říká, že je v nich poplatek (a obsah tomu neodporuje). */
export function sloupcePoplatku(hlavicka, radky) {
  const vyber = (jeTo) => hlavicka.map((h, i) => i).filter((i) => {
    const hodnoty = bunkySloupce(radky, i);
    return jeTo(bezSmenyMen(klic(hlavicka[i]))) && (!hodnoty.some(Boolean) || jsouCisla(hodnoty, 0.5));
  });
  const jednotlive = vyber((k) => POPLATEK.test(k) && !NE_POPLATEK.test(k));
  return jednotlive.length ? jednotlive : vyber((k) => SOUCET_POPLATKU.test(k));
}

/** Sloupec s poplatkem podle názvu: přednost má ten, ve kterém nejsou samé nuly. */
export function najdiPoplatek(hlavicka, radky, pouzite) {
  const mozne = sloupcePoplatku(hlavicka, radky).filter((i) => !pouzite.has(i));
  return mozne.find((i) => cislaSloupce(radky, i).some((n) => n > 0)) ?? mozne[0] ?? -1;
}

/**
 * Sloupec s měnou poplatku: nejdřív ten, který patří k vybranému poplatku, pak obvyklé názvy. Když je měna nebo mince
 * napsaná přímo u čísla („0.0001BTC“) a sloupec s měnou poplatku chybí nebo říká něco jiného, platí ta u čísla.
 * @param {string[]} synonyma – obvyklé názvy; null = jen sloupec, který podle názvu patří právě k tomuhle poplatku
 */
export function najdiMenuPoplatku(hlavicka, radky, poplatek, synonyma) {
  const uCisla = hlavicka.indexOf(nazevMenyUCisla(poplatek));
  const i = menaPoplatkuZeSloupcu(hlavicka, radky, poplatek, synonyma);
  return uCisla >= 0 && (i < 0 || !jednotkySouhlasi(radky, hlavicka.indexOf(poplatek), i)) ? uCisla : i;
}

// Mince poplatku pod jiným názvem: „Commission Asset“, „Mince poplatku“, „FeeCoin“, „feeCcy“.
const MINCE = /\b(men[ay]|currency|ccy|coin|asset|mince|token|unit|jednotka)\b/;
const MINCE_DOHROMADY = /\b(fees?|commissions?)(coin|ccy|cur|currency|asset|token|unit)\b/;
const jeKod = (text) => /^[A-Za-z][A-Za-z0-9]{0,11}$|^\d[A-Z][A-Z0-9]{0,10}$/.test(text);

/** Sloupec s poplatkem podle názvu (bez ohledu na to, co v něm je). */
export const jeNazevPoplatku = (nazev) => { const k = bezSmenyMen(klicNazvu(nazev)); return POPLATEK.test(k) && !NE_POPLATEK.test(k); };

/** Jsou ve sloupci samé zkratky velkými písmeny? Může to být i mince, kterou neznáme (SHIB, PEPE). */
export function jsouZkratky(radky, i) {
  const hodnoty = ruzne(bunkySloupce(radky, i));
  return hodnoty.length > 0 && hodnoty.length <= NEJVIC_HODNOT && hodnoty.every((h) => jeKod(h) && h === h.toUpperCase());
}

/** Název, který dostane sloupec bez názvu hned za poplatkem, když v něm jsou zkratky, které neznáme. */
export const BEZ_NAZVU = ' – sloupec bez názvu';

/** Jsou ve sloupci samé zkratky měn a mincí, a aspoň jednu z nich známe? */
export function jsouKodyMen(radky, i) {
  const hodnoty = ruzne(bunkySloupce(radky, i));
  return hodnoty.length > 0 && hodnoty.every((h) => dilciMena(h) || jeKod(h)) && hodnoty.some((h) => h === h.toUpperCase() && jeProtimena(h));
}

const MENA_NA_KRAJI = /^(?:men[ay]|currency|ccy|cur|coin|asset|mince|token|unit|jednotka) (.+)$|^(.+) (?:men[ay]|currency|ccy|cur|coin|asset|mince|token|unit|jednotka)$/;
const VYPLN = /^(of|za|the|pro|u|from|z)$/;
/** O kterém poplatku sloupec s měnou mluví: „Fee Coin“ → [fee], „Mince síťového poplatku“ → [sitoveho, poplatku]. Prázdné = o žádném. */
const slovaPoplatku = sPameti((nazev) => {
  const k = klicNazvu(nazev).replace(MINCE_DOHROMADY, '$1 $2');
  const zbytek = MENA_NA_KRAJI.exec(k)?.slice(1).find(Boolean) ?? '';
  return POPLATEK.test(zbytek) ? zbytek.split(' ').filter((s) => !VYPLN.test(s)) : [];
});
// „Síťový poplatek“ a „Mince síťového poplatku“: české názvy se skloňují, proto stačí shodný začátek slova.
const stejneSlovo = (a, b) => a.slice(0, 4) === b.slice(0, 4) || (Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a)));

/**
 * Mluví název sloupce s měnou nebo mincí právě o tomhle poplatku? „Fee Coin“ o „Fee“ ano, o „Service fee“ ne.
 * @returns {0|1|2} 2 = přesně ta slova, 1 = jen podobná (skloňování, ale třeba i „Transfer fee“ a „Transaction fee“), 0 = ne
 */
function shodaSPoplatkem(nazev, poplatek) {
  const slova = slovaPoplatku(nazev);
  const jeho = klicNazvu(poplatek).split(' ').filter((s) => !VYPLN.test(s));
  if (!slova.length || slova.length !== jeho.length) return 0;
  if (slova.every((s) => jeho.includes(s))) return 2;
  return slova.every((s) => jeho.some((x) => stejneSlovo(s, x))) && jeho.every((x) => slova.some((s) => stejneSlovo(s, x))) ? 1 : 0;
}

/** Mluví název sloupce o měně nebo minci nějakého poplatku („Fee Coin“, „Měna poplatku“)? */
export const jeMenaNejakehoPoplatku = (nazev) => slovaPoplatku(nazev).length > 0;

/** Patří sloupec s měnou podle názvu k jinému poplatku? „Currency (Commission)“ o sloupci „AutoFX Fee“ nic neříká. */
export function jeMenaJinehoPoplatku(hlavicka, nazev, poplatek) {
  const shoda = shodaSPoplatkem(nazev, poplatek);
  return hlavicka.some((h) => h && h !== poplatek && h !== nazev && POPLATEK.test(klicNazvu(h)) && shodaSPoplatkem(nazev, h) > shoda);
}

function menaPoplatkuZeSloupcu(hlavicka, radky, poplatek, synonyma) {
  const klice = hlavicka.map(klic);
  const text = (i) => i >= 0 && !sloupecCisel(hlavicka[i]) && !jsouCisla(bunkySloupce(radky, i)) && !jeMenaJinehoPoplatku(hlavicka, hlavicka[i], poplatek);
  const samyKod = (i) => ruzne(bunkySloupce(radky, i)).every((b) => dilciMena(b) || jeKod(b));
  const vlastni = (shoda) => hlavicka.findIndex((h, i) => h && shodaSPoplatkem(h, poplatek) === shoda && text(i) && (MENA.test(klice[i]) || samyKod(i)));
  for (const shoda of [2, 1]) { const i = vlastni(shoda); if (i >= 0) return i; }
  if (!synonyma) return -1;
  for (const syn of synonyma) { const i = klice.indexOf(syn); if (text(i)) return i; }
  const podleNazvu = klice.findIndex((k, i) => { const x = bezSmenyMen(k); return MENA.test(x) && POPLATEK.test(x) && text(i); });
  if (podleNazvu >= 0) return podleNazvu;
  return hlavicka.findIndex((h, i) => {
    const x = bezSmenyMen(klicNazvu(h));
    return ((MINCE.test(x) && POPLATEK.test(x)) || MINCE_DOHROMADY.test(x)) && text(i) && samyKod(i);
  });
}

// Názvy, které samy neříkají, k čemu měna nebo mince patří.
const OBECNA_MINCE = /^(coin|asset|mince|token|kryptomena)( \d+)?$/;
/**
 * Nepoužité sloupce, ve kterých může být měna nebo mince poplatku, i když to z názvu nejde poznat: sloupec hned za
 * poplatkem a sloupce jako „Coin“. Která to je, ví uživatel (viz otazkaNaMenuPoplatku).
 */
export function mozneMinceZaPoplatkem(hlavicka, radky, sloupce) {
  const pouzite = new Set(Object.values(sloupce));
  const p = hlavicka.indexOf(sloupce.poplatek);
  if (p < 0) return [];
  return hlavicka.flatMap((nazev, i) => {
    if (!nazev || i === p || pouzite.has(nazev) || sloupecCisel(nazev) || !(i === p + 1 || OBECNA_MINCE.test(klicNazvu(nazev)))) return [];
    // „Total Currency“ patří k částce a „Price currency“ k ceně, i když jsou hned za poplatkem. „Service fee coin“ patří k „Service fee“.
    const k = klicNazvu(nazev);
    return jeMenaJinehoPoplatku(hlavicka, nazev, sloupce.poplatek) || MENA_CASTKY.test(k) || MENA_CENY.test(k) || !(jsouKodyMen(radky, i) || ((OBECNA_MINCE.test(k) || nazev.endsWith(BEZ_NAZVU)) && jsouZkratky(radky, i))) ? [] : [{ i, nazev }];
  }).sort((a, b) => Number(b.i === p + 1) - Number(a.i === p + 1));
}

/* ---------- Jiná částka vedle množství × cena ---------- */

const NAZEV_CASTKY = /\b(sum|suma|soucet|debit|credit|consideration|settlement|payment|paid|platba|uhrada|cash ?flow|amount|total|celk\w*|castk\w*|objem|volume|value|hodnot\w*|proceeds|cost|net|gross|subtotal|turnover|zaplac\w*)\b/;
const NE_CASTKA = /\b(fees?|poplat\w*|commissions?|tax|vat|dph|dan|dane|duty|rate|kurz\w*|price|cen[ay]|balance|zustat\w*|profit|loss|zisk\w*|ztrat\w*|pnl|results?|vysled\w*|filled|executed|cum\w*|men[ay]|currency|ccy|type|typ|id|qty|quantity|shares|units|kus\w*|pocet|mnozstvi|avg|average|remaining|limit|stop|market|trzni|current|aktualni)\b/;

// „Cena celkem“, „Total price“ nebo „Market value“: slova z NE_CASTKA tu neznamenají cenu za kus ani dnešní cenu.
const CELKOVA_CENA = /\b(cen[ay] (celkem|celkova|obchodu)|celkova cena|(total|full) (price|cost)|(market|trzni) (value|hodnota))\b/;

/** Nepoužité sloupce s čísly, které se jmenují jako částka obchodu („Amount“, „Net amount“, „Objem“). */
export function nepouziteCastky(hlavicka, radky, sloupce) {
  const pouzite = new Set(Object.values(sloupce));
  return hlavicka.filter((nazev, i) => nazev && !pouzite.has(nazev) && !sloupecCisel(nazev) && (CELKOVA_CENA.test(klicNazvu(nazev)) || (NAZEV_CASTKY.test(klicNazvu(nazev)) && !NE_CASTKA.test(klicNazvu(nazev)))) && jsouCisla(bunkySloupce(radky, i), 0.5));
}

/* ---------- Měna napsaná u čísla ---------- */

/**
 * Doplní k číslům, u kterých je v buňce napsaná měna nebo mince („€40,000.00“, „20000SHIB“), sloupec s jejím kódem.
 * Průvodce s ním pak zachází jako se sloupcem s měnou ze souboru. `vlastnich` = kolik sloupců je opravdu v souboru,
 * `puvodni` = buňky řádku, jak v něm jsou.
 */
export function doplnMenyUCisel(tabulka) {
  const { hlavicka, radky } = tabulka;
  const navic = hlavicka.flatMap((nazev, i) => {
    const hodnoty = nazev ? bunkySloupce(radky, i) : [];
    if (!hodnoty.some((h) => /\d/.test(h) && /[\p{L}\p{Sc}]/u.test(h)) || !jsouCisla(hodnoty, 0.5)) return [];
    const kody = hodnoty.map((h) => (Number.isFinite(prectiCislo(h) ?? NaN) && jednotkaCisla(h)?.kod) || '');
    return kody.some(Boolean) ? [{ nazev: nazevMenyUCisla(nazev), kody }] : [];
  });
  if (!navic.length) return tabulka;
  return {
    ...tabulka, vlastnich: hlavicka.length, hlavicka: [...hlavicka, ...navic.map((s) => s.nazev)],
    radky: radky.map((r, k) => ({ ...r, puvodni: r.bunky, bunky: [...hlavicka.map((_, i) => r.bunky[i] ?? ''), ...navic.map((s) => s.kody[k])] })),
  };
}

/** Řádky, kde je v sloupci `i` nenulové číslo: jeho značka měny a co říká sloupec `iMeny`. */
const dvojiceMen = (radky, i, iMeny) => radky.filter((r) => prectiCislo(r.bunky[i])).map((r) => ({ jednotka: jednotkaCisla(r.bunky[i]), mena: String(r.bunky[iMeny] ?? '').trim() }));
/** Neříká sloupec `iMeny` u žádného čísla jinou měnu, než jaká je u něj napsaná? */
const jednotkySouhlasi = (radky, i, iMeny, shoda = souhlasiJednotka) => dvojiceMen(radky, i, iMeny).every(({ jednotka, mena }) => !jednotka || !mena || shoda(jednotka, mena));

/** Je u každého nenulového čísla v tom sloupci napsané, v jaké je měně? */
export function menaUKazdehoCisla(radky, i) {
  const cisla = radky.filter((r) => prectiCislo(r.bunky[i]));
  return cisla.length > 0 && cisla.every((r) => jednotkaCisla(r.bunky[i])?.kod);
}

/** Sloupec s mincí napsanou u množství, když je u každého a žádná běžná měna to není; jinak null. */
export function aktivumUMnozstvi(hlavicka, radky, mnozstvi, jeFiat) {
  const [i, u] = [hlavicka.indexOf(mnozstvi), hlavicka.indexOf(nazevMenyUCisla(mnozstvi))];
  return i >= 0 && u >= 0 && menaUKazdehoCisla(radky, i) && !radky.some((r) => jeFiat(r.bunky[u])) ? hlavicka[u] : null;
}

/* ---------- Měna částky ---------- */

// Měny něčeho jiného než částky nebo ceny.
const CIZI_MENA = /\b(kurz\w*|fees?|poplat\w*|commissions?|aktiv\w*|asset|base|coin|result|vysled\w*|withholding|tax|dan|dane|duty|stamp|srazk\w*|balance|zustat\w*|profit|zisk\w*|pnl|rate|account|uctu|smeny)\b/;
// „Settlement currency“ tu není: v měně vypořádání částka obchodu být může, ale nemusí. Když se liší od „Currency“, vybírá uživatel.
const MENA_CASTKY = /\b(total|celk\w*|castk\w*|protihodnot\w*|subtotal|amount|proceeds|hodnot\w*|value|gross|net)\b/;
const MENA_CENY = /\b(price|cen[ay]?|share|kus|unit|spot)\b/;

/**
 * Sloupce, ve kterých může být měna částky: { i, nazev, druh }.
 * druh: 'presne' = patří k vybranému sloupci s částkou (Total → „Total Currency“, „Currency (Total)“),
 *       'castka' = podle názvu měna nějaké částky, 'cena' = měna ceny za kus, 'obecna' = jen „Currency“ nebo „Měna“
 * uCisla = není to sloupec ze souboru, ale měna napsaná přímo u částky nebo ceny
 */
export function kandidatiMeny(hlavicka, radky, sloupce) {
  const zaklad = klic(sloupce.protihodnota ?? sloupce.cenaZaKus);
  const jine = new Set([sloupce.aktivum, sloupce.typ, sloupce.menaPoplatku, sloupce.menaHodnoty].filter(Boolean));
  return hlavicka.map((nazev, i) => {
    const cisla = sloupecCisel(nazev);
    if (cisla) {
      if (cisla !== sloupce.protihodnota && cisla !== sloupce.cenaZaKus) return null;
      return { i, nazev, druh: cisla === sloupce.protihodnota || !sloupce.protihodnota ? 'presne' : 'cena', uCisla: true };
    }
    const k = bezSmenyMen(klic(nazev));
    if (!MENA.test(k) || jine.has(nazev) || CIZI_MENA.test(k) || jsouCisla(bunkySloupce(radky, i))) return null;
    const zbytek = k.replace(MENA, ' ').replace(/ +/g, ' ').trim();
    if (zbytek && zbytek === klic(sloupce.mnozstvi) && zbytek !== zaklad) return null; // „Amount currency“ u množství je aktivum
    const druh = zbytek && zbytek === zaklad ? 'presne' : MENA_CASTKY.test(zbytek) ? 'castka' : MENA_CENY.test(zbytek) ? 'cena' : 'obecna';
    return { i, nazev, druh };
  }).filter(Boolean);
}

/**
 * Sloupec s měnou vybrané částky. Když je sloupců s měnou víc, liší se a z názvu nejde poznat, který k částce patří,
 * vrátí null a průvodce se zeptá: špatná měna znamená i dvacetkrát jinou daň. Totéž když sloupec „Měna“ říká EUR, ale
 * u částky je napsané „Kč“.
 */
export function navrhniMenu(hlavicka, radky, sloupce) {
  const vse = kandidatiMeny(hlavicka, radky, sloupce);
  const mozne = vse.filter((m) => !m.uCisla);
  const zeSloupcu = menaZeSloupcu(mozne, radky, sloupce);
  const uCastky = vse.find((m) => m.uCisla && m.druh === 'presne');
  // „100 CR“ měna být nemusí: co neznáme, to sami nenavrhneme.
  const zname = (m) => radky.every((r) => !r.bunky[m.i] || jeProtimena(r.bunky[m.i]));
  if (!uCastky) return zeSloupcu ?? (mozne.length ? null : vse.find(zname)?.nazev ?? null);
  const i = hlavicka.indexOf(sloupecCisel(uCastky.nazev));
  const uplna = menaUKazdehoCisla(radky, i) && zname(uCastky);
  if (!mozne.length || !zeSloupcu) return (mozne.length ? uplna : zname(uCastky)) ? uCastky.nazev : null;
  const zvolena = mozne.find((m) => m.nazev === zeSloupcu);
  if (jednotkySouhlasi(radky, i, zvolena.i)) return zeSloupcu;
  // Libry a pence, nebo sloupec, který podle názvu patří k jiné částce či k ceně: platí to, co je u čísla.
  const jenSetiny = jednotkySouhlasi(radky, i, zvolena.i, stejnaMena);
  return uplna && (jenSetiny || zvolena.druh === 'cena' || zvolena.druh === 'castka') ? uCastky.nazev : null;
}

function menaZeSloupcu(mozne, radky, sloupce) {
  const shodne = (seznam) => seznam.every((m) => radky.every((r) => {
    const [a, b] = [r.bunky[seznam[0].i], r.bunky[m.i]].map((x) => String(x ?? '').trim());
    return !a || !b || a === b;
  }));
  const vyber = (...druhy) => { const s = mozne.filter((m) => druhy.includes(m.druh)); return s.length ? (shodne(s) ? s[0].nazev : null) : undefined; };
  const presne = mozne.find((m) => m.druh === 'presne');
  if (presne) return presne.nazev;
  const sOdlisenim = sloupce.protihodnota ? vyber('castka') : sloupce.cenaZaKus ? vyber('cena') : undefined;
  if (sOdlisenim !== undefined) return sOdlisenim;
  if (!shodne(mozne)) return null;
  return (mozne.find((m) => m.druh === 'obecna') ?? mozne[0])?.nazev ?? null;
}
