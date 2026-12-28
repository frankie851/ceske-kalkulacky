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
import { novaTransakce, normalizujKod, prectiMenu, jePence, jeFiat, TYPY, KRYPTO_MENY } from './transakce.js';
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
  stav: { nazev: 'Stav pokynu (provedeno, nebo zrušeno)', povinne: false },
  aktivum: { nazev: 'Aktivum (co se kupovalo nebo prodávalo)', povinne: true },
  mnozstvi: { nazev: 'Množství (počet kusů)', povinne: true },
  protihodnota: { nazev: 'Protihodnota celkem (částka před odečtením poplatku)', povinne: false },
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
  typ: ['typ', 'typ transakce', 'type', 'transaction type', 'action', 'operation', 'side', 'operace', 'smer', 'direction', 'buy sell', 'nakup prodej', 'typ obchodu', 'typ operace', 'trade type'],
  stav: ['stav', 'stav pokynu', 'stav objednavky', 'stav obchodu', 'stav transakce', 'status', 'state', 'order status', 'order state', 'trade status', 'transaction status'],
  aktivum: ['aktivum', 'asset', 'coin', 'ticker', 'symbol', 'kryptomena', 'instrument', 'mena aktiva', 'mena castky', 'amount currency', 'base currency', 'base asset', 'isin'],
  // Pořadí je důležité. Provedené množství má přednost před zadaným (pokyn se nemusel provést celý) a kusy
  // před slovy „Amount“ a „Částka“, která bývají i peníze.
  mnozstvi: ['mnozstvi', 'provedene mnozstvi', 'filled', 'filled quantity', 'filled qty', 'filled amount', 'executed', 'executed quantity', 'executed qty', 'executed amount',
    'quantity', 'quantity transacted', 'no of shares', 'shares', 'pocet', 'pocet kusu', 'kusy', 'kusu', 'units', 'objem', 'volume', 'vol', 'amount', 'castka', 'change'],
  // „Amount“ a „Částka“ jsou tu až na konci: použijí se jen tehdy, když množství je v jiném sloupci.
  protihodnota: ['protihodnota', 'subtotal', 'total', 'celkem', 'value', 'proceeds', 'cost', 'hodnota obchodu', 'gross amount', 'amount', 'castka'],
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
  // Odkoupení (zpětný odkup podílových listů fondem) je z pohledu majitele prodej, i když je v něm „koup“.
  ['prodej', /odkoup|odkup|\bbuy ?backs?\b|redemption|redeem|vykoup|\bvykup/],
  ['nakup', /buy|nakup|nakoup|koup|purchase|\bbought\b/],
  ['prodej', /sell|proda|prodej|\bsale\b|\bsold\b/],
];
// Storno, zrušení nebo vrácení obchodu: „Cancel Buy“ ani „Nákup - storno“ není nákup. Co to je, musí říct uživatel.
const TYP_STORNO = /storn|cancel|zrus|revers|refund|vracen|vratk|\bvoid|rollback|oprav|correct/;

/** Návrh typu pro hodnotu ze sloupce typu, nebo null. */
export function navrhniTyp(hodnota) {
  const k = klic(hodnota);
  if (!k) return null;
  for (const [typ] of Object.entries(TYPY)) if (klic(TYPY[typ].nazev) === k) return typ;
  if (k === 'smena') return 'smena';
  if (TYP_STORNO.test(k)) return null;
  for (const [typ, vzor] of TYPY_PODLE_SLOV) if (vzor.test(k)) return typ;
  return null;
}

/* ---------- Stav pokynu ---------- */

// Výpis „historie pokynů“ obsahuje i pokyny, které se neprovedly. Zrušený prodej není prodej.
const STAV_PLATI = /^((fully |completely )?filled|executed|completed?|done|closed|success(ful)?|succeeded|settled|confirmed|finished|ok|proveden[oay]?|dokoncen[oay]?|vyrizen[oay]?|uspesn[eaoy]|zobchodovan[oay]?|realizovan[oay]?|vyporadan[oay]?|potvrzen[oay]?|hotovo|plne proveden[oay]?)$/;
const STAV_NEPLATI = /cancel|zrusen|storn|reject|odmitnut|zamitnut|expir|vyprsel|propad|fail|selhal|neuspes|pending|\bopen\b|\bnew\b|ceka|otevren|unfilled|not filled|neproveden|nezobchodov|\bvoid|declin|invalid|neplatn|\bdraft|rozpracov|zadan[oay]?$/;
// Částečně provedený pokyn se počítat má, ale jen v provedeném množství. To nástroj z jednoho slova nepozná.
const STAV_CASTECNE = /partial|castecn|\bpart\b/;

/** Návrh, jestli se řádek s tímhle stavem má počítat: 'plati' | 'neplati' | null (zeptat se). */
export function navrhniStav(hodnota) {
  const k = klic(hodnota);
  if (!k || STAV_CASTECNE.test(k)) return null;
  if (STAV_NEPLATI.test(k)) return 'neplati';
  return STAV_PLATI.test(k) ? 'plati' : null;
}

// Burzovní produkt na krypto (Crypto ETP, ETN) je cenný papír obchodovaný na burze, ne kryptoaktivum. Samotné
// „ETC“ nepoznáme: může to být burzovní produkt i zkratka Ethereum Classic.
const CENNY_PAPIR = /cenn|akci|etf|\bet[pn]s?\b|exchange traded (product|note|fund)|stock|share|equity|fond|fund|podilov|securit|^cp$/;
// Krypto jen tehdy, když tam kromě krypta nic dalšího není: „Crypto trust“ nebo „Crypto tracker“ může být cenný papír.
const KRYPTO = /krypto|crypto|coin|token/;
const SLOVO_KRYPTA = /^(krypto\w*|crypto\w*|\w*coins?|tokens?|aktiv\w*|assets?|men[ay]|currenc(y|ies)|digital\w*|virtual\w*|spot|a|and|or|nebo)$/;
// Dluhopisy a deriváty nástroj nepočítá, i když mají v názvu „akcie“ nebo „crypto“ (Stock option, Crypto CFD).
const DRUHY_MIMO = /dluhopis|bond|opce|option|future|cfd|warrant|derivat|certifik|forex/;

/** Druh podle textu ve výpisu, nebo null. Neznámý druh se nehádá: řádek patří mezi nerozpoznané. */
function prectiDruh(hodnota) {
  const k = klic(hodnota);
  if (DRUHY_MIMO.test(k)) return null;
  if (CENNY_PAPIR.test(k)) return /token/.test(k) ? null : 'cenny-papir'; // „tokenizovaná akcie“ je obojí
  return KRYPTO.test(k) && k.split(' ').every((s) => SLOVO_KRYPTA.test(s)) ? 'kryptoaktivum' : null;
}

/* ---------- Který sloupec říká, jestli jde o nákup, nebo prodej ---------- */

const jeSmer = (typ) => typ === 'nakup' || typ === 'prodej';
const NEJVIC_HODNOT = 20; // sloupec s víc různými texty je popis, ne typ

/** Různé neprázdné hodnoty jednoho sloupce v pořadí, v jakém v souboru jsou. */
function hodnotySloupce(hlavicka, radky, sloupec) {
  const i = sloupec ? hlavicka.indexOf(sloupec) : -1;
  return i < 0 ? [] : [...new Set(radky.map((r) => (r.bunky[i] ?? '').trim()).filter(Boolean))];
}

/** Návrh, co znamenají hodnoty ve sloupci s typem: { hodnota: typ | null }. */
export const typySloupce = (tabulka, sloupec) => Object.fromEntries(hodnotySloupce(tabulka.hlavicka, tabulka.radky, sloupec).map((h) => [h, navrhniTyp(h)]));

/**
 * Sloupce, ve kterých je slovy napsaný nákup nebo prodej (BUY, SELL, nákup, prodej). U sloupců s neznámým názvem
 * musí být typem transakce každá hodnota a nákup nebo prodej musí být první slovo, jinak by se chytil název akcie „Best Buy“.
 */
const ZACINA_SMEREM = /^(buy|bought|purchase|sell|sold|sale|nakup|nakoup|koup|prodej|proda|odkoup|odkup|zpetny odkup|redemption|redeem)/;
function sloupceSeSmerem(hlavicka, radky) {
  return [...new Set(hlavicka)].filter((h) => {
    if (h === '') return false;
    const hodnoty = hodnotySloupce(hlavicka, radky, h);
    if (hodnoty.length > NEJVIC_HODNOT || !hodnoty.some((x) => jeSmer(navrhniTyp(x)))) return false;
    return SYNONYMA.typ.includes(klic(h)) || hodnoty.every((x) => { const typ = navrhniTyp(x); return typ && (!jeSmer(typ) || ZACINA_SMEREM.test(klic(x))); });
  });
}

/** Návrh, které stavy pokynu se počítají: { hodnota: 'plati' | 'neplati' | null }. */
export const stavySloupce = (tabulka, sloupec) => Object.fromEntries(hodnotySloupce(tabulka.hlavicka, tabulka.radky, sloupec).map((h) => [h, navrhniStav(h)]));

/** Sloupec s neznámým názvem, ve kterém jsou samé stavy pokynu a aspoň jeden znamená „neprovedeno“. */
function sloupecSeStavem(hlavicka, radky, vynechat) {
  return hlavicka.find((h, j) => {
    if (h === '' || vynechat.has(j)) return false;
    const hodnoty = hodnotySloupce(hlavicka, radky, h);
    return hodnoty.length > 0 && hodnoty.length <= NEJVIC_HODNOT
      && hodnoty.every((x) => navrhniStav(x) || STAV_CASTECNE.test(klic(x))) && hodnoty.some((x) => navrhniStav(x) === 'neplati');
  }) ?? null;
}

/* ---------- Který sloupec je měna a který poplatek ---------- */

const MENA_V_NAZVU = /\b(mena|meny|currency|ccy)\b/;
const POPLATEK_V_NAZVU = /\b(poplat\w+|fees?|commissions?|provize)\b/;
// „Celkem včetně poplatků“, „Fee coin“ nebo „Sazba poplatku“ poplatek nejsou.
const NENI_POPLATEK = /\b(coin|asset|total|celkem|castka|amount|value|incl\w*|excl\w*|vcetne|bez|po|pred|net\w*|gross|after|before|rate|sazba|percent\w*|procent\w*|typ|type)\b/;
/** Kmen názvu bez českých koncovek: „Měna poplatku“ patří ke sloupci „Poplatek“, „Měna ceny“ ke sloupci „Cena“. */
const kmen = (k) => k.split(' ').map((w) => w.replace(/ek$/, 'k').replace(/[aeiouy]+$/, '')).join(' ');
/** Ke kterému názvu sloupce měna patří: „Total Currency“ i „Currency (Total)“ → „total“. Samotné „Currency“ k žádnému. */
const zakladyMeny = (k) => [k.replace(/^(mena|meny|currency|ccy) /, ''), k.replace(/ (mena|meny|currency|ccy)$/, '')].filter((z) => z !== k);

/**
 * Rozliší sloupce s měnou od sloupců s čísly. Název nestačí: „Currency conversion fee“ je poplatek za směnu měny,
 * „Currency (Currency conversion fee)“ jeho měna. Rozhoduje obsah (čísla, nebo kódy měn) a u prázdného souboru to,
 * jestli je ve výpisu jiný sloupec, který se jmenuje jako měna tohohle.
 */
function rozborSloupcu(hlavicka, radky) {
  const klice = hlavicka.map(klic);
  const hodnoty = hlavicka.map((_, j) => [...new Set(radky.map((r) => (r.bunky[j] ?? '').trim()).filter(Boolean))]);
  const ciselny = (j) => hodnoty[j].length > 0 && hodnoty[j].every((h) => Number.isFinite(prectiCislo(h)));
  const patriK = (j, i) => i !== j && zakladyMeny(klice[j]).some((z) => kmen(z) === kmen(klice[i]));
  const maVlastniMenu = (j) => klice.some((k, i) => MENA_V_NAZVU.test(k) && patriK(i, j));
  const menovy = (j) => MENA_V_NAZVU.test(klice[j]) && !ciselny(j) && !(hodnoty[j].length === 0 && maVlastniMenu(j));
  return { klice, ciselny, patriK, menovy };
}

/**
 * Sloupec s měnou k dané částce. Když má výpis měnu ceny za kus i měnu celkové částky, patří k částce ta se stejným
 * názvem. Když to z názvů nejde poznat, nevybere se nic a průvodce se zeptá.
 * @returns {number} index sloupce, nebo -1
 */
function menaKCastce(rozbor, kandidati, castka) {
  if (castka >= 0) {
    const jeji = kandidati.filter((j) => rozbor.patriK(j, castka));
    if (jeji.length === 1) return jeji[0];
    if (jeji.length > 1) return -1;
  }
  // Zbylé sloupce: jen ty, které nejsou měnou jiného sloupce (měna ceny není měna celkové částky).
  const volne = kandidati.filter((j) => !rozbor.klice.some((_, i) => i !== castka && rozbor.patriK(j, i)));
  return volne.length === 1 ? volne[0] : -1;
}

/** Sloupce s měnou, které nejsou měnou poplatku (nabídka, když průvodce neví, která měna patří k částce). */
function sloupceSMenou(tabulka, mapovani) {
  const rozbor = rozborSloupcu(tabulka.hlavicka, tabulka.radky);
  const jinde = new Set(Object.entries(mapovani.sloupce).filter(([pole, h]) => h && pole !== 'mena').map(([, h]) => h));
  return tabulka.hlavicka.filter((h, j) => h !== '' && !jinde.has(h) && rozbor.menovy(j) && !POPLATEK_V_NAZVU.test(rozbor.klice[j]));
}

/** Další sloupce s poplatkem vedle toho, se kterým se počítá (výpis může mít poplatek za obchod i za směnu měny). */
export function dalsiPoplatky(tabulka, mapovani) {
  if (!mapovani.sloupce.poplatek) return [];
  const rozbor = rozborSloupcu(tabulka.hlavicka, tabulka.radky);
  const pouzite = new Set(Object.values(mapovani.sloupce).filter(Boolean));
  return tabulka.hlavicka.filter((h, j) => h !== '' && !pouzite.has(h) && POPLATEK_V_NAZVU.test(rozbor.klice[j]) && !NENI_POPLATEK.test(rozbor.klice[j])
    && rozbor.ciselny(j) && tabulka.radky.some((r) => prectiCislo(r.bunky[j]) > 0 || prectiCislo(r.bunky[j]) < 0));
}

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
  const seSmerem = sloupceSeSmerem(hlavicka, radky);
  const jinePole = (h) => Object.entries(SYNONYMA).some(([pole, slova]) => pole !== 'typ' && slova.includes(klic(h)));
  for (const pole of Object.keys(POLE)) {
    sloupce[pole] = null;
    // Druh pokynu (MARKET, LIMIT) a směr obchodu (BUY, SELL) bývají ve dvou sloupcích. Typ je ten, kde je nákup a prodej.
    const smer = pole === 'typ' && (SYNONYMA.typ.map((syn) => seSmerem.find((h) => klic(h) === syn)).find(Boolean) ?? seSmerem.find((h) => !jinePole(h)));
    if (smer) { sloupce.typ = smer; pouzite.add(hlavicka.indexOf(smer)); continue; }
    for (const syn of SYNONYMA[pole]) {
      const i = klice.findIndex((k, j) => k === syn && !pouzite.has(j));
      if (i >= 0) { sloupce[pole] = hlavicka[i]; pouzite.add(i); break; }
    }
  }
  const rozbor = rozborSloupcu(hlavicka, radky);
  const uvolni = (pole) => { pouzite.delete(hlavicka.indexOf(sloupce[pole])); sloupce[pole] = null; };
  const obsad = (pole, j) => { if (j >= 0) { sloupce[pole] = hlavicka[j]; pouzite.add(j); } };
  if (!sloupce.stav) obsad('stav', hlavicka.indexOf(sloupecSeStavem(hlavicka, radky, pouzite)));
  // Sloupec se jménem poplatku, ve kterém jsou kódy měn, je měna poplatku, ne poplatek.
  if (sloupce.poplatek && rozbor.menovy(hlavicka.indexOf(sloupce.poplatek))) uvolni('poplatek');
  if (!sloupce.poplatek) {
    // Názvy poplatků bývají dlouhé („Transakční a/nebo poplatky třetích stran“), stačí v nich slovo poplatek.
    obsad('poplatek', klice.findIndex((k, j) => !pouzite.has(j) && POPLATEK_V_NAZVU.test(k) && !NENI_POPLATEK.test(k) && !rozbor.menovy(j)));
  }
  // Měna částky: sloupec, který patří k částce, ze které se počítá. Měna ceny za kus k celkové částce nepatří.
  if (sloupce.mena) uvolni('mena');
  const castka = hlavicka.indexOf(sloupce.protihodnota ?? sloupce.cenaZaKus);
  obsad('mena', menaKCastce(rozbor, hlavicka.map((_, j) => j).filter((j) => !pouzite.has(j) && rozbor.menovy(j) && !POPLATEK_V_NAZVU.test(klice[j])), castka));
  // Měna poplatku: přednost má sloupec pojmenovaný po sloupci s poplatkem.
  const iPoplatek = hlavicka.indexOf(sloupce.poplatek);
  if (iPoplatek >= 0) {
    const jeho = klice.findIndex((_, j) => (!pouzite.has(j) || hlavicka[j] === sloupce.menaPoplatku) && rozbor.menovy(j) && rozbor.patriK(j, iPoplatek));
    if (jeho >= 0 && hlavicka[jeho] !== sloupce.menaPoplatku) { if (sloupce.menaPoplatku) uvolni('menaPoplatku'); obsad('menaPoplatku', jeho); }
  }
  const sloupec = (nazev) => { const i = hlavicka.indexOf(nazev); return i < 0 ? [] : radky.map((r) => r.bunky[i] ?? ''); };
  const cisla = CISELNA_POLE.flatMap((p) => (sloupce[p] ? sloupec(sloupce[p]) : []));
  return {
    sloupce,
    // Druh se nepředvoluje: špatný druh znamená špatný limit, proto ho musí vybrat uživatel.
    pevne: { mena: null, menaPoplatku: null, menaHodnoty: null, druh: null, platforma: null },
    typy: typySloupce({ hlavicka, radky }, sloupce.typ),
    stavy: stavySloupce({ hlavicka, radky }, sloupce.stav), // hodnota ze sloupce stavu → 'plati' | 'neplati' | null (zeptat se)
    typZeZnamenka: null, // 'mnozstvi' | 'protihodnota': typ ve výpisu není, nákup a prodej se pozná podle znaménka
    typPotvrzen: null, // název sloupce s typem, u kterého uživatel potvrdil, že směr obchodu opravdu říká (viz otazkaNaSmer)
    poplatekVCastce: null, // 'ano' | 'ne': je poplatek už započítaný v protihodnotě (viz otazkaNaPoplatek)
    znamenka: {}, // hodnota ze sloupce typu → co znamená minus: 'smer' | 'storno' (viz smisenaZnamenka)
    desetinna: odhadniDesetinnou(cisla) ?? 'auto',
    poradiData: (sloupce.datum && odhadniPoradiData(sloupec(sloupce.datum))) || 'auto',
    zona: sloupce.datum && /utc/i.test(sloupce.datum) ? 'utc' : 'mistni',
    jeSablona,
  };
}

const CISELNA_POLE = ['mnozstvi', 'protihodnota', 'cenaZaKus', 'poplatek', 'hodnota'];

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

/** Čísla z jednoho sloupce podle mapování (nečitelná a prázdná vynechá). */
function cislaSloupce(tabulka, mapovani, pole) {
  const i = mapovani.sloupce[pole] ? tabulka.hlavicka.indexOf(mapovani.sloupce[pole]) : -1;
  if (i < 0) return [];
  const desetinna = znackySloupcu(tabulka, mapovani)[pole];
  return tabulka.radky.map((r) => prectiCislo(r.bunky[i], { desetinna })).filter((n) => n != null && !Number.isNaN(n));
}
const maMinus = (tabulka, mapovani, pole) => cislaSloupce(tabulka, mapovani, pole).some((n) => n < 0);

/**
 * Sloupce (jiné než zvolený sloupec typu), jejichž každá hodnota znamená nákup nebo prodej a obě se
 * v souboru vyskytují. Tak vypadá sloupec „Side“ s hodnotami BUY a SELL.
 * @returns {Array<{ nazev: string, index: number }>}
 */
function smeroveSloupce(tabulka, mapovani) {
  return tabulka.hlavicka.map((nazev, index) => ({ nazev, index })).filter(({ nazev }) => {
    if (!nazev || nazev === mapovani.sloupce.typ) return false;
    const typy = hodnotySloupce(tabulka.hlavicka, tabulka.radky, nazev).map((h) => (/^[\d\s.,+-]+$/.test(h) ? null : navrhniTyp(h)));
    return typy.every(jeSmer) && new Set(typy).size === 2;
  });
}
const smerRadku = (bunky, smerove) => (smerove ? navrhniTyp((bunky[smerove.index] ?? '').trim()) : null);

/**
 * Řádky, kde zvolený sloupec typu říká nákup a jiný sloupec prodej (nebo naopak). Znamená to, že směr
 * obchodu je ve výpisu nejspíš jinde, než kde ho průvodce čte, a prodeje by se načetly jako nákupy.
 * @returns {{ sloupec: string, pocet: number } | null}
 */
export function rozporSmeru(tabulka, mapovani) {
  const [smerove] = smeroveSloupce(tabulka, mapovani);
  const iTyp = mapovani.sloupce.typ ? tabulka.hlavicka.indexOf(mapovani.sloupce.typ) : -1;
  if (!smerove || iTyp < 0) return null;
  const pocet = tabulka.radky.filter((r) => {
    const text = (r.bunky[iTyp] ?? '').trim();
    if (mapovani.znamenka?.[text] === 'smer') return false; // směr určuje znaménko, ne slovo
    const typ = mapovani.typy?.[text] ?? (TYPY[text] ? text : null);
    const smer = smerRadku(r.bunky, smerove);
    return jeSmer(typ) && smer && smer !== typ;
  }).length;
  return pocet ? { sloupec: smerove.nazev, pocet } : null;
}

/**
 * Musí se průvodce zeptat, jestli zvolený sloupec opravdu říká, co je nákup a co prodej? Ano, když
 * (1) jiný sloupec říká u některých řádků opak,
 * (2) ve zvoleném sloupci takové slovo není a v jiném ano (Type = MARKET, Side = BUY/SELL),
 * (3) směr určil jen uživatel a všechny obchody by šly stejným směrem („MARKET“ = nákup, prodej nikde),
 * (4) směr se má poznat podle znaménka, ale ve sloupci žádné minus není.
 * @returns {null | { sloupec: string, jine: Array<{ sloupec: string, hodnoty: string[] }>, smer: 'nakup'|'prodej'|null, rozpor: number, podleZnamenka?: boolean }}
 */
export function otazkaNaSmer(tabulka, mapovani) {
  const { sloupce, typy = {}, znamenka = {}, typZeZnamenka } = mapovani;
  if (typZeZnamenka) {
    const sloupec = sloupce[typZeZnamenka];
    if (!sloupec || maMinus(tabulka, mapovani, typZeZnamenka)) return null;
    return { sloupec, jine: [], smer: typZeZnamenka === 'mnozstvi' ? 'nakup' : 'prodej', rozpor: 0, podleZnamenka: true };
  }
  if (!sloupce.typ) return null;
  const hodnoty = Object.keys(typy);
  const rozpor = rozporSmeru(tabulka, mapovani);
  if (rozpor) {
    return { sloupec: sloupce.typ, jine: [{ sloupec: rozpor.sloupec, hodnoty: hodnotySloupce(tabulka.hlavicka, tabulka.radky, rozpor.sloupec) }], smer: null, rozpor: rozpor.pocet };
  }
  if (hodnoty.some((h) => jeSmer(navrhniTyp(h)))) return null;
  const jina = new Set(Object.entries(sloupce).filter(([pole]) => pole !== 'poznamka').map(([, s]) => s));
  const jine = sloupceSeSmerem(tabulka.hlavicka, tabulka.radky).filter((h) => !jina.has(h))
    .map((h) => ({ sloupec: h, hodnoty: hodnotySloupce(tabulka.hlavicka, tabulka.radky, h) }));
  const podleZnamenka = smisenaZnamenka(tabulka, mapovani);
  const smery = new Set(hodnoty.flatMap((h) => {
    if (!jeSmer(typy[h])) return [];
    return podleZnamenka[h] && znamenka[h] === 'smer' ? ['nakup', 'prodej'] : [typy[h]];
  }));
  const smer = smery.size === 1 ? [...smery][0] : null;
  // Dokud je otevřená otázka na minus, nejde říct, že jsou všechny obchody stejným směrem.
  const cekaNaMinus = hodnoty.some((h) => jeSmer(typy[h]) && podleZnamenka[h] && !znamenka[h]);
  return jine.length || (smer && !cekaNaMinus) ? { sloupec: sloupce.typ, jine, smer, rozpor: 0 } : null;
}

/**
 * Musí se průvodce zeptat, jestli je poplatek už započítaný v protihodnotě? Sloupec „Celkem“ bývá před poplatkem
 * i po něm a z názvu to nejde poznat. Naše šablona to má dané (před poplatkem), tam se neptáme.
 * @returns {null | { sloupec: string, radek: number, typ: string|null, castka: number, poplatek: number }} příklad ze souboru
 */
export function otazkaNaPoplatek(tabulka, mapovani) {
  const { sloupce, pevne = {}, typy = {}, znamenka = {}, typZeZnamenka } = mapovani;
  if (!sloupce.protihodnota || !sloupce.poplatek || (mapovani.jeSablona && klic(sloupce.protihodnota) === 'protihodnota')) return null;
  const znacky = znackySloupcu(tabulka, mapovani);
  const smisene = smisenaZnamenka(tabulka, mapovani);
  const priklady = [];
  for (const r of tabulka.radky) {
    const o = radekJakoObjekt(tabulka.hlavicka, r.bunky);
    const h = (pole) => (sloupce[pole] ? (o[sloupce[pole]] ?? '') : '');
    const castka = prectiCislo(h('protihodnota'), { desetinna: znacky.protihodnota });
    const poplatek = prectiCislo(h('poplatek'), { desetinna: znacky.poplatek });
    if (!castka || !poplatek) continue; // prázdné, nula nebo nečitelné
    const mena = h('mena') || pevne.mena || '';
    const menaPoplatku = h('menaPoplatku') || pevne.menaPoplatku || mena;
    if (prectiMenu(menaPoplatku) !== prectiMenu(mena) || jePence(menaPoplatku) !== jePence(mena)) continue;
    const mnozstvi = prectiCislo(h('mnozstvi'), { desetinna: znacky.mnozstvi });
    const text = h('typ');
    let typ = typy[text] ?? null;
    if (typZeZnamenka) typ = (typZeZnamenka === 'mnozstvi') === ((typZeZnamenka === 'mnozstvi' ? mnozstvi : castka) < 0) ? 'prodej' : 'nakup';
    else if (TYPY[typ] && smisene[text]) typ = znamenka[text] ? typSeZnamenkem(typ, text, { mnozstvi, protihodnota: castka }, smisene[text], znamenka[text]).typ ?? null : null;
    if (typ && !jeSmer(typ) && typ !== 'smena') continue;
    priklady.push({ sloupec: sloupce.protihodnota, radek: r.cislo, typ, castka: Math.abs(castka), poplatek: Math.abs(poplatek) });
  }
  return priklady.find((p) => p.typ === 'prodej') ?? priklady[0] ?? null;
}

/** Věci, které má uživatel v průvodci vědět, ale načtení nebrání (texty pro uživatele). */
export function poznamkyMapovani(mapovani, tabulka = null) {
  const poznamky = ['mena', 'menaPoplatku', 'menaHodnoty'].map((pole) => prectiMenu(mapovani.pevne?.[pole] ?? '')).filter((kod) => KRYPTO_MENY.includes(kod))
    .map((kod) => `„${kod}“ bereme jako kryptoaktivum, ne jako běžnou měnu. Nákup nebo prodej za ně počítáme jako směnu.`);
  const dalsi = tabulka ? dalsiPoplatky(tabulka, mapovani) : [];
  if (dalsi.length) {
    poznamky.push(`Ve výpisu je víc sloupců s poplatkem. Počítáme jen se sloupcem „${mapovani.sloupce.poplatek}“. ${dalsi.length === 1 ? 'Sloupec' : 'Sloupce'} ${dalsi.map((h) => `„${h}“`).join(', ')} do výpočtu ${dalsi.length === 1 ? 'nevstupuje' : 'nevstupují'}, zisk proto může vyjít o tyhle poplatky vyšší.`);
  }
  const neprovedene = Object.entries(mapovani.stavy ?? {}).filter(([, st]) => st === 'neplati').map(([h]) => `„${h}“`);
  if (mapovani.sloupce.stav && neprovedene.length) poznamky.push(`Řádky se stavem ${neprovedene.join(', ')} nepočítáme, protože se pokyn neprovedl. Najdeš je pak mezi vynechanými.`);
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
    if (!def.povinne || mapovani.sloupce[pole] || (pole === 'typ' && mapovani.typZeZnamenka)) continue;
    chyby.push(`Vyber sloupec pro: ${def.nazev}.${pole === 'typ' ? ' Když ve výpisu není, zvol tam, že se nákup a prodej pozná podle znaménka. Nebo si do souboru doplň sloupec „typ“ se slovy nákup a prodej.' : ''}`);
  }
  if (tabulka && mapovani.typZeZnamenka) {
    const pole = mapovani.typZeZnamenka;
    const slovem = sloupceSeSmerem(tabulka.hlavicka, tabulka.radky).find((h) => !Object.values(mapovani.sloupce).includes(h));
    if (slovem) chyby.push(`Nákup a prodej je ve sloupci „${slovem}“ napsaný slovem. Vyber ho jako typ transakce.`);
    else if (!mapovani.sloupce[pole] && pole === 'protihodnota') chyby.push('Vyber sloupec s částkou, podle které se má nákup a prodej poznat.');
  }
  if (!mapovani.sloupce.mena && !mapovani.pevne.mena && (mapovani.sloupce.protihodnota || mapovani.sloupce.cenaZaKus)) {
    const castka = mapovani.sloupce.protihodnota ?? mapovani.sloupce.cenaZaKus;
    const menove = tabulka ? sloupceSMenou(tabulka, mapovani) : [];
    chyby.push(menove.length > 1
      ? `Ve výpisu je víc sloupců s měnou (${menove.map((h) => `„${h}“`).join(', ')}). Vyber ten, který patří k částce ve sloupci „${castka}“.`
      : 'Vyber sloupec s měnou protihodnoty, nebo jednu měnu pro celý soubor.');
  }
  const bezStavu = mapovani.sloupce.stav ? Object.entries(mapovani.stavy ?? {}).filter(([, st]) => !st).map(([h]) => `„${h}“`) : [];
  if (bezStavu.length) chyby.push(`Urči, jestli se mají počítat řádky se stavem ${bezStavu.join(', ')}.`);
  for (const pole of ['mena', 'menaPoplatku', 'menaHodnoty']) {
    const kod = mapovani.pevne[pole];
    if (kod && !jeFiat(prectiMenu(kod)) && !KRYPTO_MENY.includes(prectiMenu(kod))) chyby.push(`Měnu „${kod}“ neznáme. Vyber ji ze seznamu, například CZK nebo EUR.`);
  }
  if (!mapovani.sloupce.druh && !mapovani.pevne.druh) chyby.push('Vyber, jestli jsou v souboru kryptoaktiva, nebo cenné papíry. Každý druh má vlastní limit.');
  const bezTypu = Object.entries(mapovani.typy).filter(([, t]) => !t).map(([h]) => h);
  if (bezTypu.length) chyby.push(`Urči, co znamená: ${bezTypu.map((h) => `„${h}“`).join(', ')}.`);
  const bezZnamenka = tabulka ? otazkyNaZnamenko(tabulka, mapovani).filter((o) => !mapovani.znamenka?.[o.text]).map((o) => `„${o.text}“`) : [];
  if (bezZnamenka.length) chyby.push(`Řádky ${bezZnamenka.join(', ')} mají plus i minus. Vyber, co znamená minus.`);
  const smer = tabulka ? otazkaNaSmer(tabulka, mapovani) : null;
  if (smer && mapovani.typPotvrzen !== smer.sloupec) {
    const jen = smer.smer === 'nakup' ? 'nákupy a žádný prodej' : 'prodeje a žádný nákup';
    if (smer.rozpor) chyby.push(`Ve sloupci „${smer.jine[0].sloupec}“ je u ${smer.rozpor === 1 ? '1 řádku' : `${smer.rozpor} řádků`} jiný směr obchodu (nákup, nebo prodej) než podle sloupce „${smer.sloupec}“. Nejspíš je typ transakce ve sloupci „${smer.jine[0].sloupec}“: vyber ho nahoře jako Typ transakce.`);
    else if (smer.podleZnamenka) chyby.push(`Ve sloupci „${smer.sloupec}“ není žádné minus, takže by v souboru byly jen ${jen}. Potvrď to, zkus znaménko ${smer.smer === 'nakup' ? 'částky' : 'množství'}, nebo si do souboru doplň sloupec „typ“ se slovy nákup a prodej.`);
    else chyby.push(smer.jine.length
      ? `Ve sloupci „${smer.sloupec}“ není napsané, jestli jde o nákup, nebo prodej. Ve sloupci ${smer.jine.map((j) => `„${j.sloupec}“`).join(' nebo ')} ano. Vyber, který platí.`
      : `Podle sloupce „${smer.sloupec}“ by v souboru byly jen ${jen}. Potvrď to, nebo vyber jiný sloupec s typem.`);
  }
  if (tabulka && !mapovani.poplatekVCastce) {
    const p = otazkaNaPoplatek(tabulka, mapovani);
    if (p) chyby.push(`Vyber, jestli je poplatek už započítaný ve sloupci „${p.sloupec}“.`);
  }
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
  const { sloupce, pevne = {}, typy = {}, stavy = {}, znamenka = {}, typZeZnamenka = null, poplatekVCastce = null } = mapovani;
  const znacky = znackySloupcu(tabulka, mapovani);
  const smisene = smisenaZnamenka(tabulka, mapovani);
  const [smerove] = typZeZnamenka || mapovani.typPotvrzen === sloupce.typ ? [] : smeroveSloupce(tabulka, mapovani);
  const obojiSeZnamenkem = Boolean(typZeZnamenka) && maMinus(tabulka, mapovani, 'mnozstvi') && maMinus(tabulka, mapovani, 'protihodnota');
  for (const r of tabulka.radky) {
    const o = radekJakoObjekt(tabulka.hlavicka, r.bunky);
    const h = (pole) => (sloupce[pole] ? (o[sloupce[pole]] ?? '') : '');
    const zamitni = (duvod) => nerozpoznane.push({ radek: r.cislo, text: textRadku(r.bunky), duvod });
    const stavText = h('stav').trim();
    if (stavText) {
      // Zrušený, odmítnutý nebo čekající pokyn není obchod. Prázdný stav bereme jako provedený řádek.
      const stav = stavy[stavText] ?? navrhniStav(stavText);
      if (stav === 'neplati') { vynechane.push({ radek: r.cislo, text: textRadku(r.bunky), duvod: `Stav „${stavText}“: pokyn se neprovedl, proto ho nepočítáme.` }); continue; }
      if (!stav) { zamitni(`U stavu „${stavText}“ nevíme, jestli se pokyn provedl.`); continue; }
    }
    const typText = h('typ');
    let typ = typZeZnamenka ? 'nakup' : typy[typText] ?? (TYPY[typText] ? typText : null); // směr podle znaménka se určí níž
    if (typ === 'preskocit') { vynechane.push({ radek: r.cislo, text: textRadku(r.bunky), duvod: `Typ „${typText}“ se podle tvého nastavení přeskakuje.` }); continue; }
    if (!typ) { zamitni(typText ? `Neznámý typ „${typText}“.` : 'Chybí typ transakce.'); continue; }
    const cas = prectiCas(h('datum'), { poradi: mapovani.poradiData || 'auto', zona: mapovani.zona || 'mistni' });
    if (!cas) { zamitni(`Datum „${h('datum')}“ se nepodařilo přečíst.`); continue; }
    const cisla = Object.fromEntries(CISELNA_POLE.map((pole) => [pole, prectiCislo(h(pole), { desetinna: znacky[pole] })]));
    const necitelne = CISELNA_POLE.find((pole) => Number.isNaN(cisla[pole]));
    if (necitelne) { zamitni(`Číslo „${h(necitelne)}“ se nepodařilo přečíst.`); continue; }
    const { mnozstvi, cenaZaKus: cena, poplatek, hodnota } = cisla;
    let { protihodnota } = cisla;
    if (typZeZnamenka) {
      const cislo = typZeZnamenka === 'mnozstvi' ? mnozstvi : protihodnota;
      if (!cislo) { zamitni('Nákup a prodej se pozná podle znaménka, ale tady číslo chybí nebo je nulové.'); continue; }
      if (obojiSeZnamenkem && mnozstvi && protihodnota && Math.sign(mnozstvi) === Math.sign(protihodnota)) {
        zamitni('Množství a částka mají stejné znaménko, takže nejde poznat, jestli jde o nákup, nebo prodej.');
        continue;
      }
      typ = (typZeZnamenka === 'mnozstvi') === (cislo < 0) ? 'prodej' : 'nakup';
    } else {
      const smer = typSeZnamenkem(typ, typText, { mnozstvi, protihodnota }, smisene[typText], znamenka[typText]);
      if (smer.duvod) { zamitni(smer.duvod); continue; }
      typ = smer.typ;
      // Pojistka: jiný sloupec říká opačný směr a uživatel nepotvrdil, že platí zvolený. Řádek se nesmí započítat naslepo.
      const jinySmer = znamenka[typText] === 'smer' ? null : smerRadku(r.bunky, smerove);
      if (jeSmer(typ) && jinySmer && jinySmer !== typ) {
        zamitni(`Podle sloupce „${sloupce.typ}“ je to ${TYPY[typ].nazev.toLowerCase()}, podle sloupce „${smerove.nazev}“ ${TYPY[jinySmer].nazev.toLowerCase()}. Vyber v mapování jako typ transakce sloupec „${smerove.nazev}“.`);
        continue;
      }
    }
    if (poplatekVCastce === 'ano' && protihodnota != null && poplatek && (jeSmer(typ) || typ === 'smena')) {
      // Částka po poplatku → částka před poplatkem: u nákupu se poplatek zaplatil navíc, u prodeje a směny se strhl.
      const mena = h('mena') || pevne.mena || '';
      const menaPoplatku = h('menaPoplatku') || pevne.menaPoplatku || mena;
      const stejnaMena = prectiMenu(menaPoplatku) === prectiMenu(mena) && jePence(menaPoplatku) === jePence(mena);
      if (stejnaMena) protihodnota = zaokr(Math.abs(protihodnota) + (typ === 'nakup' ? -1 : 1) * Math.abs(poplatek));
      else if (typ !== 'smena') { zamitni('Poplatek má být podle tvého nastavení započítaný v částce, ale je v jiné měně, takže ho z ní nejde oddělit.'); continue; }
      if (protihodnota <= 0) { zamitni('Poplatek je stejný nebo větší než částka, ve které má být započítaný.'); continue; }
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
      mena: h('mena') || pevne.mena || null,
      poplatek: abs(poplatek), menaPoplatku: h('menaPoplatku') || pevne.menaPoplatku || null,
      hodnota: abs(hodnota), menaHodnoty: h('menaHodnoty') || pevne.menaHodnoty || (hodnota != null ? 'CZK' : null),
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
  // Sloupec se stavem pokynu v šabloně není, ale kdo si ho přidal, nesmí mít zrušené pokyny mezi obchody.
  if (!sloupce.stav && navrh.sloupce.stav && !Object.values(sloupce).includes(navrh.sloupce.stav)) sloupce.stav = navrh.sloupce.stav;
  return { ...navrh, sloupce, typy: typySloupce({ hlavicka, radky }, sloupce.typ), stavy: stavySloupce({ hlavicka, radky }, sloupce.stav) };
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
      // Kódy ve sloupci Code (oddělené středníkem): Ca = zrušený obchod, Co = opravený obchod. Jak přesně výpis zrušení
      // a opravu zapisuje (jestli vedle nich zůstává i původní řádek), doložené nemáme, proto se takový řádek nepočítá naslepo.
      const kody = String(o.Code ?? '').split(';').map((k) => k.trim());
      if (kody.includes('Ca')) { zamitni('Obchod má kód „Ca“, což je zrušený obchod. Nepočítáme ho. Zkontroluj, jestli ve výpisu není i původní obchod, který se tím ruší.'); continue; }
      if (kody.includes('Co')) { zamitni('Obchod má kód „Co“, což je opravený obchod. Nevíme, jestli nahrazuje jiný řádek výpisu, proto ho nepočítáme. Pokud platí, zadej ho přes vzorovou šablonu.'); continue; }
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
      const nejasnyStav = Object.values(navrh.stavy).some((st) => !st);
      if (nejednoznacnaCisla(tabulka, navrh).length || nejednoznacnaData(tabulka, navrh).length || !navrh.sloupce.druh || nejasnyStav) return { stav: 'mapovani', tabulka, navrh };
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
