// Formáty výpisů: obecná šablona, průvodce mapováním sloupců a přednastavené formáty platforem
// (čistý ES modul bez DOM). Každý formát převádí řádky CSV na jednotné záznamy (transakce.js).
//
// Zásada: žádný řádek nesmí tiše zmizet. Každý datový řádek souboru skončí právě v jednom seznamu:
//   transakce    – řádek (nebo dvojice řádků jednoho obchodu) převedený na záznam,
//   nerozpoznane – řádek, kterému nástroj nerozumí nebo ho neumí spočítat (s důvodem),
//   vynechane    – řádek, kterému nástroj rozumí a vědomě ho nepoužívá (vnitřní přesun na burze,
//                  směna běžných měn, přehledové části výpisu), také s důvodem.
import { rozdelCsv, detekujOddelovac, nactiTabulku, radekJakoObjekt } from './csv.js';
import { prectiCislo, prectiCas, odhadniDesetinnou, odhadniPoradiData, jeDvojznacneCislo, dnes } from './hodnoty.js';
import { novaTransakce, normalizujKod, jeFiat, TYPY } from './transakce.js';
import { datum as datumText } from '../format.js';

/* ================= Pomůcky ================= */

/** Název sloupce nebo hodnota typu bez diakritiky, malými písmeny, jen písmena a číslice. */
export const klic = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const abs = (n) => (typeof n === 'number' && Number.isFinite(n) ? Math.abs(n) : n);
/** Odstraní chybu sčítání desetinných čísel (0,1 − 0,00026 = 0,09974000000000001). */
const zaokr = (n) => Math.round(n * 1e12) / 1e12;
const textRadku = (bunky) => bunky.join(' | ');

/* ================= Obecná šablona a mapování sloupců ================= */

/** Pole jednotného záznamu, která jde namapovat na sloupce souboru. */
export const POLE = Object.freeze({
  datum: { nazev: 'Datum (a čas)', povinne: true },
  typ: { nazev: 'Typ transakce', povinne: true },
  aktivum: { nazev: 'Aktivum (co se kupovalo nebo prodávalo)', povinne: true },
  mnozstvi: { nazev: 'Množství (počet kusů)', povinne: true },
  protihodnota: { nazev: 'Protihodnota celkem (kolik se zaplatilo nebo dostalo, před poplatkem)', povinne: false },
  cenaZaKus: { nazev: 'Cena za kus (když chybí protihodnota celkem)', povinne: false },
  mena: { nazev: 'Měna protihodnoty', povinne: false, pevne: true },
  poplatek: { nazev: 'Poplatek', povinne: false },
  menaPoplatku: { nazev: 'Měna poplatku', povinne: false, pevne: true },
  hodnota: { nazev: 'Hodnota směny v běžné měně', povinne: false },
  menaHodnoty: { nazev: 'Měna hodnoty směny', povinne: false, pevne: true },
  druh: { nazev: 'Druh (krypto, nebo cenný papír)', povinne: false, pevne: true },
  platforma: { nazev: 'Platforma (burza, broker)', povinne: false, pevne: true },
  poznamka: { nazev: 'Poznámka', povinne: false },
});

/** Hlavička vzorové šablony (pořadí sloupců ke stažení). */
export const SABLONA_HLAVICKA = Object.freeze([
  'datum', 'typ', 'druh', 'aktivum', 'mnozstvi', 'protihodnota', 'mena', 'poplatek', 'mena_poplatku', 'hodnota', 'mena_hodnoty', 'platforma', 'poznamka',
]);
const SABLONA_NA_POLE = { mena_poplatku: 'menaPoplatku', mena_hodnoty: 'menaHodnoty' };

/** Jak se názvy sloupců v cizích výpisech obvykle jmenují (jen návrh, uživatel ho potvrzuje). */
const SYNONYMA = {
  datum: ['datum', 'datum a cas', 'cas', 'date', 'time', 'timestamp', 'date utc', 'utc time', 'time utc', 'date time', 'datetime', 'created', 'created at', 'trade date'],
  typ: ['typ', 'typ transakce', 'type', 'transaction type', 'action', 'operation', 'side', 'operace', 'smer'],
  aktivum: ['aktivum', 'asset', 'coin', 'ticker', 'symbol', 'kryptomena', 'instrument', 'mena aktiva', 'mena castky', 'amount currency', 'isin'],
  mnozstvi: ['mnozstvi', 'quantity', 'quantity transacted', 'amount', 'no of shares', 'shares', 'pocet', 'pocet kusu', 'objem', 'volume', 'units', 'castka', 'change', 'executed', 'vol'],
  protihodnota: ['protihodnota', 'subtotal', 'total', 'celkem', 'value', 'proceeds', 'cost', 'hodnota obchodu', 'gross amount'],
  cenaZaKus: ['cena', 'cena za kus', 'price', 'price share', 'price at transaction', 'spot price at transaction', 't price', 'kurz'],
  mena: ['mena', 'price currency', 'spot price currency', 'currency total', 'mena ceny', 'mena celkem', 'currency', 'quote currency'],
  poplatek: ['poplatek', 'fee', 'fees', 'fees and or spread', 'commission', 'comm fee', 'transaction fee'],
  menaPoplatku: ['mena poplatku', 'fee currency', 'fee coin', 'currency transaction fee', 'fee asset'],
  hodnota: ['hodnota', 'hodnota smeny', 'hodnota v kc'],
  menaHodnoty: ['mena hodnoty'],
  druh: ['druh', 'asset category', 'asset class', 'trida aktiva'],
  platforma: ['platforma', 'burza', 'broker', 'exchange', 'zdroj'],
  poznamka: ['poznamka', 'notes', 'note', 'description', 'popis', 'remark', 'comment'],
};

/** Typy podle slov v hodnotě sloupce typu (jen návrh). Pořadí je důležité. */
const TYPY_PODLE_SLOV = [
  ['dividenda', /dividend/],
  ['poplatek', /\bfee\b|poplatek|commission/],
  ['odmena', /stak|reward|odmen|interest|urok|airdrop|\bearn|cashback|bonus/],
  ['smena', /convert|swap|smena|exchange/],
  ['prevod-ven', /prevod ven|\bsend\b|transfer out|odeslan/],
  ['vyber', /withdraw|vyber/],
  ['vklad', /deposit|vklad|receive|transfer in|prijat/],
  ['nakup', /buy|nakup|koupe|purchase|\bbought\b/],
  ['prodej', /sell|prodej|\bsale\b|\bsold\b/],
];

/** Návrh typu pro hodnotu ze sloupce typu, nebo null. */
export function navrhniTyp(hodnota) {
  const k = klic(hodnota);
  if (!k) return null;
  for (const [typ] of Object.entries(TYPY)) if (klic(TYPY[typ].nazev) === k) return typ;
  if (k === 'smena') return 'smena';
  for (const [typ, vzor] of TYPY_PODLE_SLOV) if (vzor.test(k)) return typ;
  return null;
}

// Cenný papír se zkouší první: „Crypto ETP“ nebo „Bitcoin ETN“ jsou burzovní produkty (cenné papíry
// obchodované na burze), i když mají v názvu krypto.
const DRUHY_PODLE_SLOV = [['cenny-papir', /cenn|akci|etf|\betp\b|\betn\b|exchange traded|stock|share|equity|fond|fund|podilov|securit|^cp$/], ['kryptoaktivum', /krypto|crypto|coin|token/]];
// Dluhopisy a deriváty nástroj nepočítá, i když mají v názvu „akcie“ nebo „crypto“ (Stock option, Crypto CFD).
// „ETC“ může být burzovní produkt na komoditu i kryptoměna Ethereum Classic, proto se neodhaduje.
const DRUHY_MIMO = /dluhopis|bond|opce|option|future|cfd|warrant|derivat|certifik|forex|\betc\b/;

/** Druh podle textu ve výpisu, nebo null. Neznámý druh se nehádá: řádek patří mezi nerozpoznané. */
function prectiDruh(hodnota) {
  const k = klic(hodnota);
  if (DRUHY_MIMO.test(k)) return null;
  for (const [druh, vzor] of DRUHY_PODLE_SLOV) if (vzor.test(k)) return druh;
  return null;
}

/** Měna napsaná slovem (pole „jedna měna pro celý soubor“ je volný text). */
const MENY_SLOVEM = {
  kc: 'CZK', korun: 'CZK', koruna: 'CZK', koruny: 'CZK', 'ceska koruna': 'CZK', 'ceske koruny': 'CZK', 'ceskych korun': 'CZK', 'koruny ceske': 'CZK', 'korun ceskych': 'CZK',
  euro: 'EUR', eura: 'EUR', eur: 'EUR', dolar: 'USD', dolary: 'USD', dolaru: 'USD', 'americky dolar': 'USD', 'americke dolary': 'USD',
  libra: 'GBP', libry: 'GBP', liber: 'GBP', frank: 'CHF', franky: 'CHF', zloty: 'PLN', zlote: 'PLN',
};

/**
 * Kód měny z textu, který uživatel napsal do pole „jedna měna pro celý soubor“.
 * @returns {{ kod: string|null, neznama: boolean, fiat: boolean }} neznama = nejde o kód ani o známé slovo
 */
export function prectiMenu(text) {
  const t = String(text ?? '').trim();
  if (!t) return { kod: null, neznama: false, fiat: false };
  const kod = MENY_SLOVEM[klic(t)] ?? normalizujKod(t);
  if (!/^[A-Z0-9]{2,10}$/.test(kod)) return { kod: null, neznama: true, fiat: false };
  return { kod, neznama: false, fiat: jeFiat(kod) };
}
const POLE_MEN = ['mena', 'menaPoplatku', 'menaHodnoty'];

const ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
/** Má soubor kódy ISIN? Ty mívají akcie a ETF, ne krypto. V průvodci je to jen nápověda, vybírá uživatel. */
export function maIsin(tabulka) {
  return tabulka.hlavicka.some((h) => klic(h) === 'isin') || tabulka.radky.slice(0, 50).some((r) => r.bunky.some((b) => ISIN.test(b.trim())));
}

/**
 * Návrh mapování sloupců podle názvů v hlavičce a obsahu sloupců.
 * @param {string[]} hlavicka
 * @param {Array<{bunky:string[]}>} radky
 * @returns {{ sloupce: Record<string,string|null>, pevne: object, typy: Record<string,string|null>, desetinna, poradiData, zona, jeSablona: boolean }}
 */
export function navrhniMapovani(hlavicka, radky = []) {
  const klice = hlavicka.map(klic);
  const sloupce = {};
  const pouzite = new Set();
  const jeSablona = SABLONA_HLAVICKA.filter((s) => ['datum', 'typ', 'aktivum', 'mnozstvi'].includes(s)).every((s) => klice.includes(klic(s)))
    && klice.includes('protihodnota');
  for (const pole of Object.keys(POLE)) {
    sloupce[pole] = null;
    for (const syn of SYNONYMA[pole]) {
      const i = klice.findIndex((k, j) => k === syn && !pouzite.has(j));
      if (i >= 0) { sloupce[pole] = hlavicka[i]; pouzite.add(i); break; }
    }
  }
  const sloupec = (nazev) => { const i = hlavicka.indexOf(nazev); return i < 0 ? [] : radky.map((r) => r.bunky[i] ?? ''); };
  // Sloupců, které se jmenují jako typ, bývá víc: „Type“ s druhem pokynu (MARKET, LIMIT) a „Side“ se směrem
  // (BUY, SELL). Jako typ se navrhne ten, jehož hodnotám rozumíme nejčastěji; při shodě ten první.
  const kandidati = klice.map((k, j) => j).filter((j) => SYNONYMA.typ.includes(klice[j]) && (hlavicka[j] === sloupce.typ || !pouzite.has(j)));
  if (kandidati.length > 1 && radky.length) {
    const rozumime = (j) => radky.filter((r) => navrhniTyp(r.bunky[j])).length;
    const nejlepsi = kandidati.reduce((a, j) => (rozumime(j) > rozumime(a) ? j : a), kandidati[0]);
    sloupce.typ = hlavicka[nejlepsi];
  }
  const typy = {};
  if (sloupce.typ) for (const h of new Set(sloupec(sloupce.typ).map((x) => x.trim()).filter(Boolean))) typy[h] = navrhniTyp(h);
  const cisla = CISELNA_POLE.flatMap((p) => (sloupce[p] ? sloupec(sloupce[p]) : []));
  return {
    sloupce,
    // Druh se nepředvoluje: špatný druh znamená špatný limit, proto ho musí vybrat uživatel.
    pevne: { mena: null, menaPoplatku: null, menaHodnoty: null, druh: null, platforma: null },
    typy,
    znamenka: {}, // hodnota ze sloupce typu → co znamená minus: 'smer' | 'storno' (viz smisenaZnamenka)
    // Výpis bez sloupce s typem: nákup a prodej se pozná podle znaménka množství. Nepředvoluje se, protože
    // sloupec s typem se může jen jmenovat nezvykle a výběry by se pak načetly jako prodeje. Volí uživatel.
    typZeZnamenka: false,
    poplatekVCastce: null, // 'ne' | 'ano': je poplatek v protihodnotě už započítaný? (viz otazkaNaPoplatek)
    desetinna: odhadniDesetinnou(cisla) ?? 'auto',
    poradiData: (sloupce.datum && odhadniPoradiData(sloupec(sloupce.datum))) || 'auto',
    zona: sloupce.datum && /utc/i.test(sloupce.datum) ? 'utc' : 'mistni',
    jeSablona,
  };
}

const CISELNA_POLE = ['mnozstvi', 'protihodnota', 'cenaZaKus', 'poplatek', 'hodnota'];

/** Jsou mezi hodnotami kladná i záporná čísla? (Na desetinné značce tu nezáleží.) */
function maPlusIMinus(hodnoty) {
  const znamenka = hodnoty.map((h) => prectiCislo(h)).filter((n) => Number.isFinite(n) && n !== 0).map(Math.sign);
  return znamenka.includes(1) && znamenka.includes(-1);
}

/**
 * Desetinná značka pro každý sloupec s čísly: co prozradí sloupec sám, jinak volba pro celý soubor.
 * (Jeden soubor může mít množství s tečkou a částky s čárkou.)
 * @returns {Record<string, '.'|','|'auto'>}
 */
function znackySloupcu(tabulka, mapovani) {
  const znacky = {};
  for (const pole of CISELNA_POLE) {
    const i = tabulka.hlavicka.indexOf(mapovani.sloupce[pole]);
    znacky[pole] = (i >= 0 && odhadniDesetinnou(tabulka.radky.map((r) => r.bunky[i]))) || mapovani.desetinna || 'auto';
  }
  return znacky;
}

/**
 * Čísla ve sloupcích s čísly, která jdou číst dvěma způsoby, když není jasná desetinná značka.
 * Špatný odhad by znamenal tisíckrát jinou částku, proto se na ně průvodce zeptá.
 * @returns {string[]} až tři příklady; prázdné pole = není co řešit
 */
export function nejednoznacnaCisla(tabulka, mapovani) {
  if (mapovani.desetinna === ',' || mapovani.desetinna === '.') return [];
  const nalezena = new Set();
  const znacky = znackySloupcu(tabulka, mapovani);
  for (const pole of CISELNA_POLE) {
    const i = tabulka.hlavicka.indexOf(mapovani.sloupce[pole]);
    if (i < 0 || znacky[pole] !== 'auto') continue;
    for (const r of tabulka.radky) {
      const h = String(r.bunky[i] ?? '').trim();
      if (jeDvojznacneCislo(h)) nalezena.add(h);
      if (nalezena.size >= 3) return [...nalezena];
    }
  }
  return [...nalezena];
}

// Datum s lomítky nebo pomlčkami, kde den i měsíc jsou nejvýš 12 a liší se: 03/04/2025 je 3. dubna, nebo 4. března?
const DATUM_DVOJZNACNE = /^(\d{1,2})[/-](\d{1,2})[/-]\d{2,4}(\D|$)/;
function jeDvojznacneDatum(text) {
  const m = DATUM_DVOJZNACNE.exec(String(text ?? '').trim());
  return Boolean(m) && Number(m[1]) <= 12 && Number(m[2]) <= 12 && Number(m[1]) !== Number(m[2]);
}

/**
 * Data, u kterých nejde poznat pořadí dne a měsíce. Vrací příklady jen tehdy, když ho neurčil
 * uživatel ani jiný řádek souboru (pak je `poradiData` 'dmy' nebo 'mdy'). Zápis s tečkami je vždy den první.
 * @returns {string[]} až tři příklady
 */
export function nejednoznacnaData(tabulka, mapovani) {
  if (mapovani.poradiData === 'dmy' || mapovani.poradiData === 'mdy') return [];
  const i = tabulka.hlavicka.indexOf(mapovani.sloupce.datum);
  if (i < 0) return [];
  const nalezena = new Set();
  for (const r of tabulka.radky) {
    const h = String(r.bunky[i] ?? '').trim();
    if (jeDvojznacneDatum(h)) nalezena.add(h);
    if (nalezena.size >= 3) break;
  }
  return [...nalezena];
}

/* ---------- Znaménko minus ---------- */

// Některé výpisy mají jeden typ („Trade“) a směr obchodu poznáš jen podle znaménka. Jinde minus znamená
// storno. Nástroj to neodhaduje: u smíšených znamének se průvodce zeptá a bez odpovědi se řádky nepočítají.
/** Typ podle znaménka množství: [plus, minus]. Jen u těchto typů dává otázka „je minus opačný směr?“ smysl. */
const TYP_PODLE_ZNAMENKA = {
  nakup: ['nakup', 'prodej'], prodej: ['nakup', 'prodej'],
  vklad: ['vklad', 'vyber'], vyber: ['vklad', 'vyber'], 'prevod-ven': ['vklad', 'prevod-ven'],
};

/**
 * Hodnoty ze sloupce typu, které mají v souboru kladná i záporná čísla.
 * @returns {Record<string, { zdroj: 'mnozstvi'|'protihodnota', plus: number, minus: number }>}
 *   zdroj 'protihodnota' = množství má vždy stejné znaménko, ale částky ne (minus = zaplaceno, plus = přijato)
 */
export function smisenaZnamenka(tabulka, mapovani) {
  const { sloupce, typy = {} } = mapovani;
  const index = (pole) => (sloupce[pole] ? tabulka.hlavicka.indexOf(sloupce[pole]) : -1);
  const iTyp = index('typ');
  if (iTyp < 0) return {};
  const znacky = znackySloupcu(tabulka, mapovani);
  const pocty = Object.create(null);
  for (const r of tabulka.radky) {
    const text = (r.bunky[iTyp] ?? '').trim();
    if (!text || typy[text] === 'preskocit') continue;
    const p = (pocty[text] ??= { mnozstvi: { plus: 0, minus: 0 }, protihodnota: { plus: 0, minus: 0 } });
    for (const pole of ['mnozstvi', 'protihodnota']) {
      const n = index(pole) < 0 ? null : prectiCislo(r.bunky[index(pole)], { desetinna: znacky[pole] });
      if (n > 0) p[pole].plus++; else if (n < 0) p[pole].minus++;
    }
  }
  const smisene = Object.create(null);
  for (const [text, p] of Object.entries(pocty)) {
    const typ = typy[text] ?? (TYPY[text] ? text : null);
    if (p.mnozstvi.plus && p.mnozstvi.minus) smisene[text] = { zdroj: 'mnozstvi', ...p.mnozstvi };
    else if ((typ === 'nakup' || typ === 'prodej') && p.protihodnota.plus && p.protihodnota.minus) smisene[text] = { zdroj: 'protihodnota', ...p.protihodnota };
  }
  return smisene;
}

/** Hodnoty typu, u kterých se průvodce musí zeptat, co znamená minus: { text, typ, zdroj }. */
export function otazkyNaZnamenko(tabulka, mapovani) {
  return Object.entries(smisenaZnamenka(tabulka, mapovani))
    .map(([text, s]) => ({ text, typ: mapovani.typy[text], zdroj: s.zdroj }))
    .filter((o) => TYP_PODLE_ZNAMENKA[o.typ]);
}

/**
 * Typ řádku s ohledem na znaménko.
 * @returns {{ typ: string } | { duvod: string }} duvod = řádek se nesmí započítat
 */
function typSeZnamenkem(typ, typText, { mnozstvi, protihodnota }, smisene, odpoved) {
  if (typ === 'dividenda') return { typ };
  const pribyva = TYPY[typ].smer > 0;
  if (smisene && odpoved === 'smer' && TYP_PODLE_ZNAMENKA[typ]) {
    if (smisene.zdroj === 'mnozstvi') return { typ: TYP_PODLE_ZNAMENKA[typ][mnozstvi < 0 ? 1 : 0] };
    if (!protihodnota) return { duvod: `U „${typText}“ se nákup a prodej pozná podle znaménka částky, ale tady částka chybí nebo je nulová.` };
    return { typ: protihodnota < 0 ? 'nakup' : 'prodej' };
  }
  if (mnozstvi < 0 && pribyva) {
    return { duvod: `${TYPY[typ].nazev} se záporným množstvím. Nejspíš je to prodej nebo storno, proto řádek nepočítáme.` };
  }
  if (smisene) {
    // Opačné znaménko než většina řádků téhož typu = storno nebo oprava. Když většina není, nejde to poznat.
    const cislo = smisene.zdroj === 'mnozstvi' ? mnozstvi : protihodnota;
    const mensina = smisene.plus < smisene.minus ? 1 : smisene.minus < smisene.plus ? -1 : 0;
    if (cislo && (mensina === 0 || Math.sign(cislo) === mensina) && !(smisene.zdroj === 'mnozstvi' && pribyva)) {
      return { duvod: `Řádky „${typText}“ mají v souboru plus i minus. Tenhle je nejspíš storno nebo oprava, proto ho nepočítáme.` };
    }
  }
  return { typ };
}

/* ---------- Směr obchodu v jiném sloupci ---------- */

/**
 * Sloupce (jiné než zvolený sloupec typu), jejichž každá hodnota znamená nákup nebo prodej a obě se
 * v souboru vyskytují. Tak vypadá sloupec „Side“ s hodnotami BUY a SELL.
 * @returns {Array<{ nazev: string, index: number }>}
 */
export function smeroveSloupce(tabulka, mapovani) {
  const nalezene = [];
  tabulka.hlavicka.forEach((nazev, index) => {
    if (!nazev || nazev === mapovani.sloupce.typ) return;
    const smery = new Set();
    for (const r of tabulka.radky) {
      const h = (r.bunky[index] ?? '').trim();
      if (!h) continue;
      const typ = /^[\d\s.,+-]+$/.test(h) ? null : navrhniTyp(h);
      if (typ !== 'nakup' && typ !== 'prodej') return;
      smery.add(typ);
    }
    if (smery.size === 2) nalezene.push({ nazev, index });
  });
  return nalezene;
}

const smerRadku = (bunky, smerove) => (smerove ? navrhniTyp((bunky[smerove.index] ?? '').trim()) : null);

/**
 * Řádky, kde zvolený sloupec typu říká nákup a jiný sloupec prodej (nebo naopak). Znamená to, že směr
 * obchodu je ve výpisu jinde, než kde ho průvodce čte: bez opravy by se prodeje načetly jako nákupy.
 * @returns {{ sloupec: string, pocet: number } | null}
 */
export function rozporSmeru(tabulka, mapovani) {
  const [smerove] = smeroveSloupce(tabulka, mapovani);
  if (!smerove) return null;
  const iTyp = mapovani.sloupce.typ ? tabulka.hlavicka.indexOf(mapovani.sloupce.typ) : -1;
  if (iTyp < 0) return null;
  let pocet = 0;
  for (const r of tabulka.radky) {
    const text = (r.bunky[iTyp] ?? '').trim();
    if (mapovani.znamenka?.[text] === 'smer') continue; // směr určuje znaménko, ne slovo
    const typ = mapovani.typy?.[text] ?? (TYPY[text] ? text : null);
    const smer = smerRadku(r.bunky, smerove);
    if ((typ === 'nakup' || typ === 'prodej') && smer && smer !== typ) pocet++;
  }
  return pocet ? { sloupec: smerove.nazev, pocet } : null;
}

/* ---------- Poplatek v protihodnotě ---------- */

/**
 * Má se průvodce zeptat, jestli je poplatek v protihodnotě už započítaný? Burzy mívají sloupec „Celkem“
 * po odečtení poplatku; kdyby se poplatek odečetl ještě jednou, vyšel by příjem pro roční limit nižší.
 * Ve vzorové šabloně je protihodnota podle návodu před poplatkem, tam se neptáme.
 */
export function otazkaNaPoplatek(tabulka, mapovani) {
  if (mapovani.jeSablona || !mapovani.sloupce.protihodnota || !mapovani.sloupce.poplatek) return false;
  const i = tabulka.hlavicka.indexOf(mapovani.sloupce.poplatek);
  const znacka = znackySloupcu(tabulka, mapovani).poplatek;
  return i >= 0 && tabulka.radky.some((r) => { const n = prectiCislo(r.bunky[i], { desetinna: znacka }); return Number.isFinite(n) && n !== 0; });
}

/**
 * Věci, které uživatel v průvodci má vědět, ale načtení nebrání (texty pro uživatele).
 */
export function poznamkyMapovani(mapovani, tabulka) {
  const poznamky = [];
  if (mapovani.typZeZnamenka && !mapovani.sloupce.typ && mapovani.sloupce.mnozstvi) {
    const i = tabulka.hlavicka.indexOf(mapovani.sloupce.mnozstvi);
    if (!maPlusIMinus(tabulka.radky.map((r) => r.bunky[i]))) {
      poznamky.push('Ve sloupci množství nejsou kladná i záporná čísla zároveň. Všechny řádky se proto načtou jedním směrem (plus jako nákup, minus jako prodej). Zkontroluj, že to tak má být.');
    }
  }
  for (const pole of POLE_MEN) {
    const m = prectiMenu(mapovani.pevne?.[pole]);
    if (m.kod && !m.fiat) poznamky.push(`„${m.kod}“ bereme jako kryptoaktivum, ne jako běžnou měnu. Pokud jde o běžnou měnu, napiš její kód, například CZK, EUR nebo USD.`);
  }
  return poznamky;
}

/**
 * Co v mapování ještě chybí, aby šel soubor převést (texty pro uživatele).
 * @param {object} mapovani
 * @param {object} [tabulka] – když je, zkontrolují se i čísla a data, která jdou číst dvěma způsoby
 */
export function chybyMapovani(mapovani, tabulka = null) {
  const chyby = [];
  const dvojznacna = tabulka ? nejednoznacnaCisla(tabulka, mapovani) : [];
  if (dvojznacna.length) {
    chyby.push(`Čísla jako ${dvojznacna.map((h) => `„${h}“`).join(', ')} jdou přečíst dvěma způsoby (s desetinnou čárkou, nebo s oddělovačem tisíců). Vyber dole desetinnou značku.`);
  }
  const data = tabulka ? nejednoznacnaData(tabulka, mapovani) : [];
  if (data.length) {
    chyby.push(`U dat jako ${data.map((h) => `„${h}“`).join(', ')} nejde poznat, jestli je první den, nebo měsíc. Vyber dole pořadí v datu.`);
  }
  for (const [pole, def] of Object.entries(POLE)) {
    if (!def.povinne || mapovani.sloupce[pole]) continue;
    if (pole === 'typ' && mapovani.typZeZnamenka) continue;
    chyby.push(pole === 'typ'
      ? 'Vyber sloupec pro: Typ transakce. Když ve výpisu není a nákup od prodeje se liší jen znaménkem u množství, vyber u něj možnost „Sloupec není: plus je nákup, minus prodej“.'
      : `Vyber sloupec pro: ${def.nazev}.`);
  }
  for (const pole of POLE_MEN) {
    if (prectiMenu(mapovani.pevne?.[pole]).neznama) chyby.push(`Měnu „${mapovani.pevne[pole]}“ neznáme. Napiš kód měny, například CZK, EUR nebo USD.`);
  }
  const rozpor = tabulka ? rozporSmeru(tabulka, mapovani) : null;
  if (rozpor) {
    chyby.push(`Ve sloupci „${rozpor.sloupec}“ je u ${rozpor.pocet === 1 ? '1 řádku' : `${rozpor.pocet} řádků`} jiný směr obchodu (nákup, nebo prodej) než podle sloupce „${mapovani.sloupce.typ}“. Nejspíš je typ transakce ve sloupci „${rozpor.sloupec}“: vyber ho nahoře jako Typ transakce.`);
  }
  if (tabulka && otazkaNaPoplatek(tabulka, mapovani) && mapovani.poplatekVCastce !== 'ano' && mapovani.poplatekVCastce !== 'ne') {
    chyby.push(`Vyber, jestli je poplatek v částce ze sloupce „${mapovani.sloupce.protihodnota}“ už započítaný.`);
  }
  if (!mapovani.sloupce.mena && !mapovani.pevne.mena && (mapovani.sloupce.protihodnota || mapovani.sloupce.cenaZaKus)) {
    chyby.push('Vyber sloupec s měnou protihodnoty, nebo napiš jednu měnu pro celý soubor.');
  }
  if (!mapovani.sloupce.druh && !mapovani.pevne.druh) chyby.push('Vyber, jestli jsou v souboru kryptoaktiva, nebo cenné papíry. Každý druh má vlastní limit.');
  const bezTypu = Object.entries(mapovani.typy).filter(([, t]) => !t).map(([h]) => h);
  if (bezTypu.length) chyby.push(`Urči, co znamená: ${bezTypu.map((h) => `„${h}“`).join(', ')}.`);
  const bezZnamenka = tabulka ? otazkyNaZnamenko(tabulka, mapovani).filter((o) => !mapovani.znamenka?.[o.text]).map((o) => `„${o.text}“`) : [];
  if (bezZnamenka.length) chyby.push(`Řádky ${bezZnamenka.join(', ')} mají plus i minus. Vyber, co znamená minus.`);
  return chyby;
}

/**
 * Převede tabulku podle mapování sloupců.
 * @param {{ hlavicka: string[], radky: Array<{cislo:number, bunky:string[]}> }} tabulka
 * @param {object} mapovani – viz navrhniMapovani; typy: hodnota → typ | 'preskocit'
 * @returns {{ surove: Array, nerozpoznane: Array, vynechane: Array }}
 */
export function prevedMapovanim(tabulka, mapovani) {
  const surove = []; const nerozpoznane = []; const vynechane = [];
  const { sloupce, pevne = {}, typy = {}, znamenka = {} } = mapovani;
  const znacky = znackySloupcu(tabulka, mapovani);
  const smisene = smisenaZnamenka(tabulka, mapovani);
  const podleZnamenka = Boolean(mapovani.typZeZnamenka) && !sloupce.typ;
  const [smerove] = podleZnamenka ? [] : smeroveSloupce(tabulka, mapovani);
  const meny = Object.fromEntries(POLE_MEN.map((pole) => [pole, prectiMenu(pevne[pole]).kod]));
  for (const r of tabulka.radky) {
    const o = radekJakoObjekt(tabulka.hlavicka, r.bunky);
    const h = (pole) => (sloupce[pole] ? (o[sloupce[pole]] ?? '') : '');
    const zamitni = (duvod) => nerozpoznane.push({ radek: r.cislo, text: textRadku(r.bunky), duvod });
    const typText = h('typ');
    let typ = podleZnamenka ? 'nakup' : typy[typText] ?? (TYPY[typText] ? typText : null);
    if (typ === 'preskocit') { vynechane.push({ radek: r.cislo, text: textRadku(r.bunky), duvod: `Typ „${typText}“ se podle tvého nastavení přeskakuje.` }); continue; }
    if (!typ) { zamitni(typText ? `Neznámý typ „${typText}“.` : 'Chybí typ transakce.'); continue; }
    const cas = prectiCas(h('datum'), { poradi: mapovani.poradiData || 'auto', zona: mapovani.zona || 'mistni' });
    if (!cas) { zamitni(`Datum „${h('datum')}“ se nepodařilo přečíst.`); continue; }
    const cisla = Object.fromEntries(CISELNA_POLE.map((pole) => [pole, prectiCislo(h(pole), { desetinna: znacky[pole] })]));
    const necitelne = CISELNA_POLE.find((pole) => Number.isNaN(cisla[pole]));
    if (necitelne) { zamitni(`Číslo „${h(necitelne)}“ se nepodařilo přečíst.`); continue; }
    const { mnozstvi, cenaZaKus: cena, poplatek, hodnota } = cisla;
    let { protihodnota } = cisla;
    if (podleZnamenka) {
      if (!mnozstvi) { zamitni('Množství chybí nebo je nula, takže nejde poznat, jestli je to nákup, nebo prodej.'); continue; }
      typ = mnozstvi > 0 ? 'nakup' : 'prodej';
    } else {
      const smer = typSeZnamenkem(typ, typText, { mnozstvi, protihodnota }, smisene[typText], znamenka[typText]);
      if (smer.duvod) { zamitni(smer.duvod); continue; }
      typ = smer.typ;
      // Pojistka: jiný sloupec říká opačný směr než zvolený sloupec typu. Řádek se nesmí započítat naslepo.
      const jinySmer = znamenka[typText] === 'smer' ? null : smerRadku(r.bunky, smerove);
      if ((typ === 'nakup' || typ === 'prodej') && jinySmer && jinySmer !== typ) {
        zamitni(`Podle sloupce „${sloupce.typ}“ je to ${TYPY[typ].nazev.toLowerCase()}, podle sloupce „${smerove.nazev}“ ${TYPY[jinySmer].nazev.toLowerCase()}. Vyber v mapování jako typ transakce sloupec „${smerove.nazev}“.`);
        continue;
      }
    }
    const menaPoplatku = h('menaPoplatku') || meny.menaPoplatku || null;
    const mena = h('mena') || meny.mena || null;
    if (protihodnota != null && poplatek && mapovani.poplatekVCastce === 'ano' && (typ === 'nakup' || typ === 'prodej')
      && (!menaPoplatku || !mena || normalizujKod(menaPoplatku) === normalizujKod(mena))) {
      // Částka ve výpisu je už po poplatku: u prodeje o něj snížená, u nákupu zvýšená. Vrátíme ji na částku
      // před poplatkem, aby se poplatek neodečetl dvakrát a příjem pro roční limit nebyl nižší.
      const pred = zaokr(typ === 'prodej' ? Math.abs(protihodnota) + Math.abs(poplatek) : Math.abs(protihodnota) - Math.abs(poplatek));
      if (pred <= 0) { zamitni('Poplatek je stejný nebo vyšší než celá částka, řádek proto nepočítáme.'); continue; }
      protihodnota = pred;
    }
    if (protihodnota == null && cena != null && mnozstvi != null) protihodnota = Math.abs(mnozstvi) * Math.abs(cena);
    const druhText = h('druh');
    const druh = druhText ? prectiDruh(druhText) : pevne.druh;
    if (!druh) {
      zamitni(druhText
        ? `Neznámý druh „${druhText}“. Nástroj počítá jen kryptoaktiva, akcie a ETF. Pokud je to jedno z nich, napiš do sloupce „krypto“ nebo „cenný papír“.`
        : 'Chybí druh: doplň, jestli jde o krypto, nebo o cenný papír.');
      continue;
    }
    surove.push({
      radek: r.cislo, typ, datum: cas.datum, cas: cas.cas, druh,
      aktivum: h('aktivum'), mnozstvi: abs(mnozstvi), protihodnota: abs(protihodnota),
      mena,
      poplatek: abs(poplatek), menaPoplatku,
      hodnota: abs(hodnota), menaHodnoty: h('menaHodnoty') || meny.menaHodnoty || (hodnota != null ? 'CZK' : null),
      platforma: h('platforma') || pevne.platforma || null, poznamka: h('poznamka') || null,
    });
  }
  return { surove, nerozpoznane, vynechane };
}

/** Mapování vzorové šablony (naše vlastní sloupce, nic se neodhaduje). */
function mapovaniSablony(hlavicka, radky) {
  const navrh = navrhniMapovani(hlavicka, radky);
  const sloupce = Object.fromEntries(Object.keys(POLE).map((p) => [p, null]));
  for (const h of hlavicka) {
    const k = klic(h).replace(/ /g, '_');
    const pole = SABLONA_NA_POLE[k] ?? k;
    if (pole in sloupce) sloupce[pole] = h;
  }
  return { ...navrh, sloupce };
}

/* ================= Kraken – export Ledger ================= */

// Podle nápovědy Kraken „How to interpret Ledger history fields“ a dokumentace API (AddExport):
// pole txid, refid, time, type, subtype, aclass, asset, wallet, amount, fee, balance. Čas v UTC,
// desetinná tečka. Jeden obchod = dva řádky se stejným refid (záporný = odevzdáno, kladný = získáno),
// poplatek je na řádku v jeho aktivu (zůstatek = předchozí ± amount − fee).
const KRAKEN_OBCHOD = new Set(['trade', 'spend', 'receive']);
const KRAKEN_ODMENA = new Set(['staking', 'dividend', 'invite bonus', 'reward', 'airdrop']);
const KRAKEN_NEPOCITA = new Set(['margin', 'margin trade', 'rollover', 'settled', 'adjustment', 'sale', 'nft_rebate', 'credit']);
const KRAKEN_INTERNI_SUBTYP = /^(spottostaking|stakingfromspot|stakingtospot|spotfromstaking|spottofutures|spotfromfutures|allocation|deallocation|autoallocate|autoallocation|migration)$/;

/** Kód aktiva Krakenu: bez přípony stakingu (.S, .M, .F, .B, .P) a s převedenými staršími kódy (XXBT → BTC). */
function krakenAktivum(kod) {
  const k = String(kod ?? '').trim().toUpperCase().replace(/\.(S|M|F|B|P|T)$/, '').replace(/^ETH2$/, 'ETH');
  return normalizujKod(k);
}

/**
 * Desetinná značka v exportu z Krakenu. Kraken píše tečku a tisíce neodděluje. Čárka v číslech znamená,
 * že výpis prošel tabulkovým programem (český Excel uloží 0.0125 jako 0,0125).
 * @returns {'.'|','|null} null = v souboru jsou obě: co jde přečíst dvěma způsoby, se neodhaduje
 */
function znackaKrakenu(hodnoty) {
  const maCarku = hodnoty.some((h) => String(h ?? '').includes(','));
  if (!maCarku) return '.';
  return hodnoty.some((h) => String(h ?? '').includes('.')) ? null : ',';
}

function prevedKraken(text) {
  const tab = nactiTabulku(text, { hlavicka: (b) => b.map(klic).includes('refid') || (b.map(klic).includes('txid') && b.map(klic).includes('asset')) });
  const surove = []; const nerozpoznane = []; const vynechane = [];
  const radky = tab.radky.map((r) => ({ r, o: Object.fromEntries(Object.entries(radekJakoObjekt(tab.hlavicka, r.bunky)).map(([k, v]) => [klic(k), v])) }));
  const znacka = znackaKrakenu(radky.flatMap(({ o }) => [o.amount, o.fee, o.balance]));
  const cislo = (t) => (znacka === null && jeDvojznacneCislo(t) ? NaN : prectiCislo(t, { desetinna: znacka ?? 'auto' }));
  const poradi = odhadniPoradiData(radky.map(({ o }) => o.time)) ?? 'auto';
  const zamitni = (x, duvod) => nerozpoznane.push({ radek: x.r.cislo, text: textRadku(x.r.bunky), duvod });
  const vynech = (x, duvod) => vynechane.push({ radek: x.r.cislo, text: textRadku(x.r.bunky), duvod });
  const cti = (x) => {
    const cas = poradi === 'auto' && jeDvojznacneDatum(x.o.time) ? null : prectiCas(x.o.time, { poradi, zona: 'utc' });
    const amount = cislo(x.o.amount);
    const fee = cislo(x.o.fee) ?? 0;
    return { cas, amount, fee, aktivum: krakenAktivum(x.o.asset), typ: klic(x.o.type), subtyp: klic(x.o.subtype) };
  };
  const obchody = new Map(); // refid → řádky obchodu
  for (const x of radky) {
    const d = cti(x);
    x.d = d;
    if (!d.cas || d.amount == null || Number.isNaN(d.amount) || Number.isNaN(d.fee) || !d.aktivum) { zamitni(x, 'Řádek se nepodařilo přečíst (čas, aktivum nebo množství). Pokud výpis prošel Excelem, nahraj radši původní soubor z Krakenu.'); continue; }
    const zaklad = { radek: x.r.cislo, datum: d.cas.datum, cas: d.cas.cas, druh: 'kryptoaktivum', platforma: 'Kraken', poznamka: x.o.type + (x.o.subtype ? ` / ${x.o.subtype}` : '') };
    if (KRAKEN_OBCHOD.has(d.typ)) {
      const ref = x.o.refid || `bez-refid-${x.r.cislo}`;
      if (!obchody.has(ref)) obchody.set(ref, []);
      obchody.get(ref).push(x);
    } else if (KRAKEN_INTERNI_SUBTYP.test(d.subtyp.replace(/ /g, ''))) {
      vynech(x, 'Vnitřní přesun na burze (staking, earn, futures). Množství se nemění.');
    } else if ((d.typ === 'deposit' || d.typ === 'withdrawal') && jeFiat(d.aktivum)) {
      vynech(x, 'Vklad nebo výběr peněz. Na daň z prodeje nemá vliv.');
    } else if (d.typ === 'deposit') {
      if (d.amount <= 0) zamitni(x, 'Vklad se záporným množstvím.');
      else surove.push({ ...zaklad, typ: 'vklad', aktivum: d.aktivum, mnozstvi: d.amount, poplatek: Math.abs(d.fee) || null, menaPoplatku: d.aktivum });
    } else if (d.typ === 'withdrawal') {
      if (d.amount >= 0) zamitni(x, 'Výběr s kladným množstvím (vrácený výběr?).');
      else surove.push({ ...zaklad, typ: 'vyber', aktivum: d.aktivum, mnozstvi: -d.amount, poplatek: Math.abs(d.fee) || null, menaPoplatku: d.aktivum });
    } else if (d.typ === 'transfer' && jeFiat(d.aktivum)) {
      vynech(x, 'Přesun peněz (třeba obchodní přepážka OTC nebo futures peněženka). Na daň z prodeje nemá vliv.');
    } else if (d.typ === 'transfer') {
      // Podle nápovědy Krakenu: airdropy a forky, ale také obchody přes přepážku OTC a futures peněženka.
      zamitni(x, d.amount > 0
        ? 'Připsané krypto typu „transfer“: může to být airdrop, nákup přes přepážku OTC nebo přesun z futures. Výpis to neříká. Pokud jde o nákup, doplň ho ručně v kroku 2.'
        : 'Odepsané krypto typu „transfer“: může to být prodej přes přepážku OTC nebo přesun do futures. Výpis to neříká. Pokud jde o prodej, zadej ho přes vzorovou šablonu.');
    } else if (KRAKEN_ODMENA.has(d.typ) || (d.typ === 'earn' && d.subtyp === 'reward')) {
      if (d.amount <= 0) zamitni(x, 'Odměna se záporným množstvím.');
      else surove.push({ ...zaklad, typ: 'odmena', aktivum: d.aktivum, mnozstvi: zaokr(d.amount - Math.abs(d.fee)) });
    } else if (KRAKEN_NEPOCITA.has(d.typ)) {
      zamitni(x, `Typ „${x.o.type}“ (marže, vypořádání, úpravy) nástroj nepočítá.`);
    } else {
      zamitni(x, `Neznámý typ „${x.o.type}“.`);
    }
  }
  for (const skupina of obchody.values()) {
    const ven = skupina.filter((x) => x.d.amount < 0);
    const dovnitr = skupina.filter((x) => x.d.amount > 0);
    if (ven.length !== 1 || dovnitr.length !== 1) {
      for (const x of skupina) zamitni(x, 'Obchod nemá právě jeden odepsaný a jeden připsaný řádek se stejným refid.');
      continue;
    }
    const [a] = ven; const [b] = dovnitr;
    const zaklad = { radek: a.r.cislo, radky: [a.r.cislo, b.r.cislo], datum: a.d.cas.datum, cas: a.d.cas.cas, druh: 'kryptoaktivum', platforma: 'Kraken', poznamka: `refid ${a.o.refid ?? ''}`.trim() };
    const venFiat = jeFiat(a.d.aktivum); const dovnitrFiat = jeFiat(b.d.aktivum);
    const feeVen = Math.abs(a.d.fee); const feeDovnitr = Math.abs(b.d.fee);
    if (venFiat && dovnitrFiat) {
      for (const x of skupina) vynech(x, 'Směna běžných měn. Nástroj ji nepoužívá.');
    } else if (venFiat) {
      // nákup: zaplaceno běžnou měnou; poplatek v měně se přičte k ceně, poplatek v kryptu sníží množství
      surove.push({ ...zaklad, typ: 'nakup', aktivum: b.d.aktivum, mnozstvi: zaokr(b.d.amount - feeDovnitr), protihodnota: -a.d.amount, mena: a.d.aktivum, poplatek: feeVen || null, menaPoplatku: a.d.aktivum });
    } else if (dovnitrFiat) {
      // prodej: hrubý příjem je připsaná částka před poplatkem; poplatek v kryptu zvětší, kolik ho odešlo
      surove.push({ ...zaklad, typ: 'prodej', aktivum: a.d.aktivum, mnozstvi: zaokr(-a.d.amount + feeVen), protihodnota: b.d.amount, mena: b.d.aktivum, poplatek: feeDovnitr || null, menaPoplatku: b.d.aktivum });
    } else {
      surove.push({ ...zaklad, typ: 'smena', aktivum: a.d.aktivum, mnozstvi: zaokr(-a.d.amount + feeVen), protihodnota: zaokr(b.d.amount - feeDovnitr), mena: b.d.aktivum });
    }
  }
  return { surove, nerozpoznane, vynechane };
}

/* ================= Interactive Brokers – Activity Statement (CSV) ================= */

// Podle příručky IBKR „Trades“ (Activity Statement): sloupce Symbol, Date/Time, Quantity, T. Price,
// Proceeds, Comm/Fee… Proceeds jsou u nákupu záporné, u prodeje kladné. Výpis má víc částí: první
// sloupec je název části, druhý Header / Data / SubTotal / Total; každá část má vlastní hlavičku.
const IBKR_PREHLEDY = 'Přehledová část výpisu, ne transakce.';
// Části, kterými přibývají nebo ubývají kusy bez obchodu (převod od jiného brokera, darované akcie).
// Rozložení jejich sloupců ověřené nemáme, proto se nepočítají, ale musí být vidět.
const IBKR_KUSY_BEZ_NAKUPU = /transfer|grant/i;

function prevedIbkr(text) {
  const radky = rozdelCsv(text, ',').filter((r) => r.bunky.some((b) => b.trim() !== ''));
  const surove = []; const nerozpoznane = []; const vynechane = [];
  const hlavicky = new Map(); // část → hlavička (od třetího sloupce)
  const maObjednavky = radky.some((r) => r.bunky[0] === 'Trades' && r.bunky[1] === 'Data' && r.bunky[2] === 'Order');
  const souhrnCasti = new Map();
  const cislo = (t) => prectiCislo(t, { desetinna: '.' });
  for (const r of radky) {
    const [cast, druhRadku] = r.bunky.map((b) => b.trim());
    if (druhRadku === 'Header') { hlavicky.set(cast, r.bunky.slice(2).map((b) => b.trim())); continue; }
    const zamitni = (duvod) => nerozpoznane.push({ radek: r.cislo, text: textRadku(r.bunky), duvod });
    const vynech = (duvod) => vynechane.push({ radek: r.cislo, text: textRadku(r.bunky), duvod });
    if (druhRadku !== 'Data') {
      if (cast === 'Trades' || cast === 'Dividends' || cast === 'Corporate Actions') vynech('Součtový řádek výpisu.');
      else souhrnCasti.set(cast, (souhrnCasti.get(cast) || 0) + 1);
      continue;
    }
    const hl = hlavicky.get(cast) || [];
    const o = radekJakoObjekt(hl, r.bunky.slice(2));
    if (cast === 'Trades') {
      const rozliseni = o.DataDiscriminator ?? '';
      if (rozliseni && rozliseni !== (maObjednavky ? 'Order' : 'Trade')) { vynech(`Podrobnost „${rozliseni}“ téhož obchodu (počítá se řádek ${maObjednavky ? 'Order' : 'Trade'}).`); continue; }
      const kategorie = o['Asset Category'] ?? '';
      if (/forex/i.test(kategorie)) { vynech('Směna běžných měn. Nástroj ji nepoužívá.'); continue; }
      if (!/^stocks?$/i.test(kategorie) && !/crypto/i.test(kategorie)) { zamitni(`Kategorie „${kategorie}“ (deriváty, dluhopisy a jiné) nástroj nepočítá.`); continue; }
      const cas = prectiCas((o['Date/Time'] ?? '').replace(',', ''), { zona: 'mistni' });
      const mnozstvi = cislo(o.Quantity);
      const vynos = cislo(o.Proceeds);
      const poplatek = cislo(o['Comm/Fee']) ?? cislo(o['Comm in ' + (o.Currency ?? '')]) ?? 0;
      if (!cas || !mnozstvi || Number.isNaN(mnozstvi) || vynos == null || Number.isNaN(vynos) || Number.isNaN(poplatek) || !o.Symbol || !o.Currency) { zamitni('Řádek obchodu se nepodařilo přečíst.'); continue; }
      surove.push({
        radek: r.cislo, typ: mnozstvi > 0 ? 'nakup' : 'prodej', datum: cas.datum, cas: cas.cas,
        druh: /crypto/i.test(kategorie) ? 'kryptoaktivum' : 'cenny-papir', platforma: 'Interactive Brokers',
        aktivum: o.Symbol, mnozstvi: Math.abs(mnozstvi), protihodnota: Math.abs(vynos), mena: o.Currency,
        poplatek: Math.abs(poplatek) || null, menaPoplatku: o.Currency, poznamka: o.Code || null,
      });
    } else if (cast === 'Dividends') {
      if (/^total/i.test(o.Currency ?? '')) { vynech('Součtový řádek výpisu.'); continue; }
      const cas = prectiCas(o.Date ?? '', { zona: 'mistni' });
      const castka = cislo(o.Amount);
      const symbol = /^([A-Za-z0-9. ]+?)\s*\(/.exec(o.Description ?? '')?.[1];
      if (!cas || castka == null || Number.isNaN(castka) || !symbol) { zamitni('Řádek dividendy se nepodařilo přečíst.'); continue; }
      surove.push({ radek: r.cislo, typ: 'dividenda', datum: cas.datum, cas: cas.cas, druh: 'cenny-papir', platforma: 'Interactive Brokers', aktivum: symbol, mnozstvi: 0, protihodnota: Math.abs(castka), mena: o.Currency, poznamka: o.Description });
    } else if (cast === 'Corporate Actions') {
      zamitni('Korporátní akce (štěpení akcií, spojení, výměna). Nástroj je nepočítá, počty kusů po ní nemusí sedět.');
    } else if (cast === 'Withholding Tax') {
      vynech('Srážková daň z dividend. Dividendy řeší kalkulačka Zdaním to?.');
    } else if (cast === 'Deposits & Withdrawals') {
      vynech('Vklad nebo výběr peněz. Na daň z prodeje nemá vliv.');
    } else if (IBKR_KUSY_BEZ_NAKUPU.test(cast)) {
      if (r.bunky.slice(2).some((b) => /^total/i.test(b.trim()))) vynech('Součtový řádek výpisu.');
      else if (/^cash$/i.test(o['Asset Category'] ?? '')) vynech('Převod peněz. Na daň z prodeje nemá vliv.');
      else zamitni('Převod kusů od jiného brokera nebo k němu, případně kusy získané bez nákupu. Datum ani cenu nákupu tu výpis neříká. U příchozích kusů nahraj výpis původního brokera, nebo nákup doplň ručně v kroku 2.');
    } else {
      souhrnCasti.set(cast, (souhrnCasti.get(cast) || 0) + 1);
    }
  }
  for (const [cast, pocet] of souhrnCasti) vynechane.push({ radek: null, text: `Část „${cast}“: ${pocet} řádků`, duvod: IBKR_PREHLEDY, pocet });
  return { surove, nerozpoznane, vynechane };
}

/* ================= Registr formátů ================= */

/**
 * Přednastavené formáty. `overeno: false` = „neověřeno na skutečném exportu“ (postaveno podle
 * dokumentace a vyzkoušeno na vymyšleném souboru).
 */
export const FORMATY = Object.freeze([
  {
    id: 'sablona', nazev: 'Vzorová šablona Spočítáno', platforma: null, overeno: true, vzor: 'sablona.csv',
    popis: 'Naše vlastní šablona. Stáhni ji, vyplň v tabulkovém programu a ulož jako CSV.',
    dokumentace: [],
    pozna: (text) => { const t = nactiTabulku(text); return navrhniMapovani(t.hlavicka).jeSablona; },
    preved: (text) => { const t = nactiTabulku(text); return prevedMapovanim(t, mapovaniSablony(t.hlavicka, t.radky)); },
  },
  {
    id: 'kraken-ledger', nazev: 'Kraken – Ledger (ledgers.csv)', platforma: 'Kraken', overeno: false, vzor: 'kraken-ledger.csv',
    popis: 'Export historie „Ledgers“ z Krakenu. Export „Trades“ nenahrávej, obchody by se počítaly dvakrát.',
    dokumentace: [
      { nazev: 'Kraken Support – How to interpret Ledger history fields', url: 'https://support.kraken.com/articles/360001169383-how-to-interpret-ledger-history-fields' },
      { nazev: 'Kraken API – Request Export Report', url: 'https://docs.kraken.com/api-reference/account-data/request-export-report' },
    ],
    urovenDokladu: 'Význam polí a typů podle oficiální nápovědy Krakenu (stránku jsme četli přímo, stav 14. 12. 2026). Sloupce refid a wallet nápověda nepopisuje, ty jsou podle dokumentace API čtené zprostředkovaně přes vyhledávač.',
    pozna: (text) => {
      const k = nactiTabulku(text).hlavicka.map(klic);
      return ['time', 'type', 'asset', 'amount', 'fee'].every((s) => k.includes(s)) && (k.includes('refid') || k.includes('txid'));
    },
    preved: prevedKraken,
  },
  {
    id: 'ibkr-activity', nazev: 'Interactive Brokers – Activity Statement (CSV)', platforma: 'Interactive Brokers', overeno: false, vzor: 'ibkr-activity.csv',
    popis: 'Výpis „Activity Statement“ v angličtině uložený jako CSV. Čte část Trades (akcie a ETF) a Dividends.',
    dokumentace: [
      { nazev: 'IBKR Guides – Trades (Activity Statement)', url: 'https://www.ibkrguides.com/reportingreference/reportguide/trades_default.htm' },
    ],
    urovenDokladu: 'Sloupce části Trades podle oficiální příručky IBKR (čteno zprostředkovaně přes vyhledávač). Rozložení CSV na části s řádky Header a Data oficiálně popsané není, vychází z veřejně dostupných ukázek.',
    pozna: (text) => /^Trades,Header,/m.test(text) || /^Statement,Header,/m.test(text),
    preved: prevedIbkr,
  },
]);

export const najdiFormat = (id) => FORMATY.find((f) => f.id === id) || null;

/** Najde přednastavený formát, který soubor pozná, nebo null (pak je potřeba mapování sloupců). */
export function poznejFormat(text) {
  for (const f of FORMATY) {
    try { if (f.pozna(text)) return f; } catch { /* formát soubor nepoznal */ }
  }
  return null;
}

const RADKU_NA_VYBER = 12;

/**
 * Podklad pro průvodce mapováním: tabulka, návrh sloupců a první řádky souboru, ze kterých jde vybrat
 * ten s názvy sloupců (výpisy mívají nahoře název účtu nebo období).
 * @param {string} text
 * @param {number|null} [hlavickaRadek] – pořadí mezi neprázdnými řádky (od 0); null = odhadnout
 */
export function pripravMapovani(text, hlavickaRadek = null) {
  const oddelovac = detekujOddelovac(text);
  const prvni = rozdelCsv(text, oddelovac).filter((r) => r.bunky.some((b) => b.trim() !== '')).slice(0, RADKU_NA_VYBER);
  let index = hlavickaRadek;
  if (index == null) {
    // Názvy sloupců jsou nejspíš na řádku, kde jich známe nejvíc (aspoň tři). Jinak na prvním.
    const znamych = prvni.map((r) => Object.values(navrhniMapovani(r.bunky.map((b) => b.trim())).sloupce).filter(Boolean).length);
    const nejvic = Math.max(0, ...znamych);
    index = nejvic >= 3 ? znamych.indexOf(nejvic) : 0;
  }
  const tabulka = nactiTabulku(text, { oddelovac, hlavicka: index });
  return {
    stav: 'mapovani', tabulka,
    navrh: { ...navrhniMapovani(tabulka.hlavicka, tabulka.radky), oddelovac, hlavickaRadek: index },
    uvod: prvni.map((r) => ({ radek: r.cislo, text: textRadku(r.bunky.map((b) => b.trim()).filter(Boolean)) })),
  };
}

/**
 * Načte jeden soubor.
 * @param {{ nazev: string, text: string }} soubor
 * @param {{ format?: string, mapovani?: object, platforma?: string, dnesek?: string }} [volby]
 *   format – id přednastaveného formátu (jinak se pozná sám); mapovani – potvrzené mapování sloupců;
 *   dnesek – RRRR-MM-DD, řádky s pozdějším datem jsou nerozpoznané (parametr pro testy)
 * @returns {{ stav: 'hotovo', format, transakce, nerozpoznane, vynechane, radku }
 *          | { stav: 'mapovani', tabulka, navrh, uvod? } } – 'mapovani' = formát jsme nepoznali, uživatel musí určit sloupce
 */
export function nactiSoubor(soubor, { format, mapovani, platforma, dnesek = dnes() } = {}) {
  const text = soubor.text;
  let vysledek; let pouzity;
  if (mapovani) {
    const tabulka = nactiTabulku(text, { oddelovac: mapovani.oddelovac, hlavicka: mapovani.hlavickaRadek ?? 0 });
    vysledek = prevedMapovanim(tabulka, mapovani);
    // Řádky nad názvy sloupců se nepoužijí, ale nesmí tiše zmizet.
    vysledek.vynechane.push(...tabulka.pred.map((r) => ({ radek: r.cislo, text: textRadku(r.bunky), duvod: 'Řádek nad názvy sloupců.' })));
    pouzity = { id: 'mapovani', nazev: 'Vlastní mapování sloupců', overeno: true };
  } else {
    pouzity = format ? najdiFormat(format) : poznejFormat(text);
    if (!pouzity) {
      return pripravMapovani(text);
    }
    if (pouzity.id === 'sablona') {
      // Šablona s čísly nebo daty, která jdou číst dvěma způsoby (100.000, 03/04/2025), nebo bez sloupce
      // s druhem: neodhadujeme, zeptáme se v průvodci.
      const tabulka = nactiTabulku(text);
      const navrh = { ...mapovaniSablony(tabulka.hlavicka, tabulka.radky), oddelovac: tabulka.oddelovac, hlavickaRadek: 0 };
      if (nejednoznacnaCisla(tabulka, navrh).length || nejednoznacnaData(tabulka, navrh).length || !navrh.sloupce.druh) return { stav: 'mapovani', tabulka, navrh };
    }
    vysledek = pouzity.preved(text);
  }
  const transakce = []; const nerozpoznane = [...vysledek.nerozpoznane]; const vynechane = [...vysledek.vynechane];
  for (const s of vysledek.surove) {
    if (s.datum > dnesek) {
      for (const radek of s.radky ?? [s.radek]) nerozpoznane.push({ radek, text: popisSuroveho(s), duvod: `Datum ${datumText(s.datum)} je v budoucnosti. Nejspíš je to překlep.` });
      continue;
    }
    const v = novaTransakce({ ...s, id: `${soubor.nazev}#${s.radek}`, soubor: soubor.nazev, platforma: s.platforma || platforma || pouzity.platforma || soubor.nazev.replace(/\.[^.]+$/, '') });
    if (v.ok) transakce.push({ ...v.tx, radky: s.radky ?? [s.radek] });
    else for (const radek of s.radky ?? [s.radek]) nerozpoznane.push({ radek, text: popisSuroveho(s), duvod: v.duvod });
  }
  const serad = (a, b) => (a.radek ?? 1e12) - (b.radek ?? 1e12);
  nerozpoznane.sort(serad); vynechane.sort(serad);
  return {
    stav: 'hotovo', format: { id: pouzity.id, nazev: pouzity.nazev, overeno: pouzity.overeno !== false }, transakce, nerozpoznane, vynechane,
    radku: transakce.reduce((s, t) => s + t.radky.length, 0) + nerozpoznane.length + vynechane.reduce((s, v) => s + (v.pocet ?? 1), 0),
  };
}

function popisSuroveho(s) {
  return [s.datum, s.typ, s.aktivum, s.mnozstvi, s.protihodnota, s.mena].filter((x) => x != null && x !== '').join(' | ');
}

/** Oddělovač souboru (pro průvodce mapováním). */
export { detekujOddelovac };
