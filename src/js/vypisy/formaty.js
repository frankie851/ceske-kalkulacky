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
import { novaTransakce, normalizujKod, prectiMenu, dilciMena, jeFiat, TYPY, KRYPTO_MENY } from './transakce.js';
import {
  klic, NEJVIC_HODNOT, TOLERANCE_SOUCINU, navrhniStav, jeZruseno, najdiSloupecStavu, stavySloupce, klicStavu, STAV_VYPLNENO, sloupceStorna, jeProvedene, najdiProvedene, sloupceProvedenychKusu, sloupceZadanehoMnozstvi, rozlisMnozstviACastku,
  sloupcePoplatku, najdiPoplatek, najdiMenuPoplatku, kandidatiMeny, navrhniMenu, kandidatiCeny, jeNejistaCena, muzeBytKurz,
  doplnMenyUCisel, menaUKazdehoCisla, aktivumUMnozstvi, jeNazevPoplatku, jsouKodyMen, jsouZkratky, BEZ_NAZVU, mozneMinceZaPoplatkem, nepouziteCastky, jeMenaJinehoPoplatku, jeMenaNejakehoPoplatku,
} from './navrh-sloupcu.js';
import { jednotkaCisla, souhlasiJednotka, jeProtimena, aktivumZMnozstvi, nazevMenyUCisla, sloupecCisel } from './jednotky.js';
import { uzavrenePozice, moznePozice, kusyVTextu, duvodPozic } from './uzavrene-pozice.js';
import { datum as datumText } from '../format.js';

/* ================= Pomůcky ================= */

export { klic };

const abs = (n) => (typeof n === 'number' && Number.isFinite(n) ? Math.abs(n) : n);
/** Odstraní chybu sčítání desetinných čísel (0,1 − 0,00026 = 0,09974000000000001). */
const zaokr = (n) => Math.round(n * 1e12) / 1e12;
const textRadku = (bunky) => bunky.join(' | ');
/** Totéž pro řádek z průvodce: bez sloupců, které k němu průvodce doplnil. */
const puvodniText = (r) => textRadku(r.puvodni ?? r.bunky);

/* ================= Obecná šablona a mapování sloupců ================= */

/** Pole jednotného záznamu, která jde namapovat na sloupce souboru. */
export const POLE = Object.freeze({
  datum: { nazev: 'Datum (a čas)', povinne: true },
  typ: { nazev: 'Typ transakce', povinne: true },
  stav: { nazev: 'Stav pokynu (provedený, nebo zrušený)', povinne: false },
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
  datum: ['datum', 'datum a cas', 'cas', 'date', 'time', 'timestamp', 'date utc', 'utc time', 'time utc', 'date time', 'datetime', 'created', 'created at', 'trade date',
    'datum obchodu', 'datum a cas obchodu', 'cas obchodu', 'datum transakce', 'datum provedeni', 'transaction date', 'execution date', 'execution time', 'trade time'],
  typ: ['typ', 'typ transakce', 'type', 'transaction type', 'action', 'operation', 'side', 'operace', 'smer', 'direction', 'buy sell', 'nakup prodej', 'typ obchodu', 'typ operace', 'trade type'],
  aktivum: ['aktivum', 'asset', 'coin', 'ticker', 'symbol', 'kryptomena', 'instrument', 'mena aktiva', 'mena castky', 'amount currency', 'isin'],
  // „Amount“, „Volume“ a „Částka“ můžou být i peníze, proto jsou až po názvech, které znamenají jen kusy.
  mnozstvi: ['mnozstvi', 'pocet kusu', 'pocet', 'no of shares', 'shares', 'units', 'quantity', 'quantity transacted', 'qty', 'amount', 'objem', 'volume', 'castka', 'change', 'vol'],
  protihodnota: ['protihodnota', 'subtotal', 'total', 'celkem', 'value', 'proceeds', 'cost', 'hodnota obchodu', 'gross amount'],
  cenaZaKus: ['cena', 'cena za kus', 'price', 'price share', 'price at transaction', 'spot price at transaction', 't price', 'price per share', 'unit price', 'price per unit', 'price per coin', 'share price',
    'execution price', 'trade price', 'cena za akcii', 'cena za ks', 'cena ks', 'cena za jednotku', 'jednotkova cena', 'cena za minci', 'kurz'],
  mena: ['mena', 'price currency', 'spot price currency', 'currency total', 'mena ceny', 'mena celkem', 'currency', 'quote currency'],
  poplatek: ['poplatek', 'fee', 'fees', 'fees and or spread', 'commission', 'comm fee', 'transaction fee'],
  menaPoplatku: ['mena poplatku', 'fee currency', 'fee coin', 'currency transaction fee', 'fee asset'],
  hodnota: ['hodnota', 'hodnota smeny', 'hodnota v kc'],
  menaHodnoty: ['mena hodnoty'],
  druh: ['druh', 'asset category', 'asset class', 'trida aktiva'],
  platforma: ['platforma', 'burza', 'broker', 'exchange', 'zdroj'],
  poznamka: ['poznamka', 'notes', 'note', 'description', 'popis', 'remark', 'comment'],
};

// S měnou v názvu jsou to peníze, i když by samotné „Amount“ mohly být kusy: „Amount (EUR)“, „Hodnota CZK“.
const CASTKA_S_MENOU = [...SYNONYMA.protihodnota, 'amount', 'net amount', 'total amount', 'castka', 'celkova castka', 'hodnota', 'hodnota obchodu', 'trade value', 'objem', 'volume'];

/** Název sloupce bez měny, která je v něm napsaná: „Total (CZK)“ → „total“, „Cena v Kč“ → „cena“. Null = měna v něm není. */
function klicBezMeny(nazev) {
  const mena = menaVNazvu(nazev) ?? (/\$/.test(nazev) ? '$' : null);
  return mena && klic(String(nazev).replace(mena, ' ')).replace(/ (in|v|ve)$/, '');
}

/** Pole, která se nehledají jen podle přesného názvu, ale až podle ostatních sloupců (navrh-sloupcu.js). */
const PODLE_OSTATNICH = new Set(['stav', 'mena', 'menaPoplatku']);

/** Typy podle slov v hodnotě sloupce typu (jen návrh). Pořadí je důležité. */
const TYPY_PODLE_SLOV = [
  ['dividenda', /dividend/],
  ['poplatek', /\bfee\b|poplatek|commission/],
  ['odmena', /stak|reward|odmen|interest|urok|airdrop|\bearn|cashback|bonus/],
  ['smena', /convert|swap|smena|exchange/],
  ['prevod-ven', /prevod ven|\bsend\b|transfer out|odeslan/],
  ['vyber', /withdraw|vyber/],
  ['vklad', /deposit|vklad|receive|transfer in|prijat|\bcash top ?up/],
  ['nakup', /buy|nakup|nakoup|\b(za|do|pri)?koup|purchase|\bbought\b/],
  ['prodej', /sell|proda|prodej|\bsale\b|\bsold\b/],
];
// Zrušený, opravený, nepovedený nebo nedokončený obchod („Cancel Buy“, „Failed buy“, „Nákup - storno“) není nákup ani prodej.
const TYP_STORNA = new RegExp('\\b(storn|cancel|zrus|revers|void|reject|zamit|odmit|expir|vyprs|propad|correct|oprav|refund|chargeback|vracen|return(?!s\\b)'
  + '|fail|declin|pending|partial|castec|abort|incomplete|invalid|denied|timeout|timed out|blocked|refused|un(fill|execut|complet|success|settl|match)|not (filled|executed|completed)|attempt|error|chyb|selh|ceka|smazan|delet'
  // České slovo se záporem („nepovedený“, „neuskutečněný“, „neproběhlo“) se pozná podle konce slova. „Netflix“, „negotiated“
  // ani „německé“ jím nejsou. Výjimky jsou anglická slova jako net, new, next a „nejlepší“.
  + '|ne(?!t(to)?\\b|w|x|ar|o\\b|utral|st|twork|j)\\w{3,}[ntl](y|a|e|o|i|ych|eho|ymi?)?\\b|necel|neznam|nelze|neni\\b)');
// „Odkoupení“ podílových listů je prodej zpátky fondu, i když je v něm slovo „koup“.
const ODKUP = /\b(zpetn\w* )?odk(ou|u)p\w*/;
// Tady ze slova směr nepoznáme: zpětný odkup, krytí prodeje nakrátko, vykoupení, přesun z a do úročení. „Close buy“ je
// uzavření nákupu, tedy prodej, a ne nákup.
const TYP_NEJASNY = /(?<!\bbuy to )\bopen\b(?! buy$)|\bclosed? (buy|sell)\b|\bun ?stak|buy ?(back|out)|repurchase|\b(redempt|redeem|subscri|vykoup|vykup)|\bshort\b|\bcover\b|buy to close/;

// Po štěpení má člověk jiný počet kusů za stejné peníze. Nástroj to nepočítá, takže zásoba ani nákupní cena pak nesedí.
const STEPENI = /\b((re)?split\w*|stepeni|rozstepeni|(roz)?deleni akcii|stock consolidation|share consolidation)\b/;
const KORPORATNI = /\b(merger\w*|spin ?off|corporate actions?|korporatni\w*|konsolidac\w*|consolidation|(slouceni|spojeni|vymena) akcii|fuze|ticker change)\b/;
/** Štěpení akcií. Jiná volba než „nepočítat“ by k němu byla vždycky špatně. */
export const jeStepeni = (hodnota) => STEPENI.test(klic(hodnota));
/** Štěpení, fúze a jiné akce, které mění počet kusů bez obchodu. */
export const jeKorporatniAkce = (hodnota) => jeStepeni(hodnota) || KORPORATNI.test(klic(hodnota));
const RADA_STEPENI = 'U obchodů před štěpením přepiš v souboru počet kusů (vynásob ho poměrem štěpení) a cenu za kus (vyděl ji jím), částka celkem zůstane stejná. Řádek se štěpením pak smaž a nahraj soubor znovu.';
const DUVOD_STEPENI = `Štěpení akcií nástroj nepočítá, takže po něm nesedí počty kusů ani nákupní ceny. ${RADA_STEPENI}`;
const DUVOD_KORPORATNI = 'Korporátní akce (štěpení akcií, spojení, výměna). Nástroj je nepočítá, počty kusů po ní nemusí sedět.';

/** Návrh typu pro hodnotu ze sloupce typu, nebo null. */
export function navrhniTyp(hodnota) {
  const k = klic(hodnota);
  if (!k) return null;
  if (jeStepeni(hodnota)) return 'preskocit';
  if (jeKorporatniAkce(hodnota)) return null;
  for (const [typ] of Object.entries(TYPY)) if (klic(TYPY[typ].nazev) === k) return typ;
  if (k === 'smena') return 'smena';
  if (TYP_STORNA.test(k) || TYP_NEJASNY.test(k)) return null;
  const [nakup, prodej] = ['nakup', 'prodej'].map((typ) => TYPY_PODLE_SLOV.find(([t]) => t === typ)[1].test(k.replace(ODKUP, ' ')));
  if (nakup && (prodej || ODKUP.test(k))) return null; // „Buy/Sell“ neříká, co z toho platí
  if (ODKUP.test(k)) return 'prodej';
  for (const [typ, vzor] of TYPY_PODLE_SLOV) if (vzor.test(k)) return typ;
  return null;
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
const ZACINA_SMEREM = /^(buy|bought|purchase|sell|sold|sale|nakup|nakoup|koup|prodej|proda|(zpetn\w* )?odk(ou|u)p)/;
function sloupceSeSmerem(hlavicka, radky) {
  return [...new Set(hlavicka)].filter((h) => {
    if (h === '') return false;
    const hodnoty = hodnotySloupce(hlavicka, radky, h);
    if (hodnoty.length > NEJVIC_HODNOT || !hodnoty.some((x) => jeSmer(navrhniTyp(x)))) return false;
    return SYNONYMA.typ.includes(klic(h)) || hodnoty.every((x) => { const typ = navrhniTyp(x); return typ && (!jeSmer(typ) || ZACINA_SMEREM.test(klic(x))); });
  });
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
 * @returns {{ sloupce: Record<string,string|null>, pevne: object, typy: Record<string,string|null>, stavy: Record<string,string|null>, desetinna, poradiData, zona, jeSablona: boolean }}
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
    if (PODLE_OSTATNICH.has(pole)) continue;
    // Objednané a skutečně provedené množství bývají ve dvou sloupcích (Amount a Filled). Platí to provedené.
    const provedene = pole === 'mnozstvi' ? najdiProvedene(hlavicka, radky) : -1;
    if (provedene >= 0 && !pouzite.has(provedene)) { sloupce.mnozstvi = hlavicka[provedene]; pouzite.add(provedene); continue; }
    // „Fee, Coin“: mince hned za poplatkem patří k němu. Jako aktivum se vezme, jen když jiný sloupec s aktivem není.
    const patriPoplatku = (j) => pole === 'aktivum' && j > 0 && jeNazevPoplatku(hlavicka[j - 1]);
    const volne = SYNONYMA[pole].flatMap((syn) => klice.flatMap((k, j) => (k === syn && !pouzite.has(j) ? [j] : [])));
    const i = volne.find((j) => !patriPoplatku(j)) ?? volne[0] ?? -1;
    if (i >= 0) { sloupce[pole] = hlavicka[i]; pouzite.add(i); }
  }
  const poradi = (pole) => hlavicka.indexOf(sloupce[pole] ?? NaN);
  const zapis = (pole, i) => { sloupce[pole] = i >= 0 ? hlavicka[i] : null; if (i >= 0) pouzite.add(i); };
  const rozliseno = rozlisMnozstviACastku(hlavicka, radky, { mnozstvi: poradi('mnozstvi'), protihodnota: poradi('protihodnota'), cena: poradi('cenaZaKus') }, pouzite);
  zapis('mnozstvi', rozliseno.mnozstvi);
  zapis('protihodnota', rozliseno.protihodnota);
  // Názvy poplatků bývají dlouhé („Transakční a/nebo poplatky třetích stran“, „Currency conversion fee“).
  if (!sloupce.poplatek) zapis('poplatek', najdiPoplatek(hlavicka, radky, pouzite));
  // „Total CZK“ nebo „Price (USD)“: částka i s měnou v názvu. Použije se, když jiná částka s jasnou měnou v souboru není.
  const sMenou = (nazvy) => nazvy.map((n) => hlavicka.findIndex((h, i) => !pouzite.has(i) && klicBezMeny(h) === n)).find((i) => i >= 0) ?? -1;
  if (!sloupce.protihodnota && !(sloupce.cenaZaKus && (menaVNazvu(sloupce.cenaZaKus) || kandidatiMeny(hlavicka, radky, sloupce).length))) zapis('protihodnota', sMenou(CASTKA_S_MENOU));
  if (!sloupce.protihodnota && !sloupce.cenaZaKus) zapis('cenaZaKus', sMenou(SYNONYMA.cenaZaKus));
  zapis('menaPoplatku', najdiMenuPoplatku(hlavicka, radky, sloupce.poplatek, SYNONYMA.menaPoplatku));
  sloupce.mena = navrhniMenu(hlavicka, radky, sloupce);
  if (sloupce.mena) pouzite.add(hlavicka.indexOf(sloupce.mena));
  sloupce.menaHodnoty ??= hodnotaSMenou(hlavicka, sloupce.hodnota);
  sloupce.aktivum ??= aktivumUMnozstvi(hlavicka, radky, sloupce.mnozstvi, jeFiat);
  zapis('stav', najdiSloupecStavu(hlavicka, radky, pouzite));
  const sloupec = (nazev) => { const i = hlavicka.indexOf(nazev); return i < 0 ? [] : radky.map((r) => r.bunky[i] ?? ''); };
  const cisla = CISELNA_POLE.flatMap((p) => (sloupce[p] ? sloupec(sloupce[p]) : []));
  return doplnMenyZNazvu({ hlavicka, radky }, {
    sloupce,
    // Druh se nepředvoluje: špatný druh znamená špatný limit, proto ho musí vybrat uživatel.
    pevne: { mena: null, menaPoplatku: null, menaHodnoty: null, druh: null, platforma: null },
    typy: typySloupce({ hlavicka, radky }, sloupce.typ),
    stavy: stavySloupce({ hlavicka, radky }, sloupce.stav, sloupce.mnozstvi), // hodnota stavu → 'pocitat' | 'nepocitat' | null
    typZeZnamenka: null, // 'mnozstvi' | 'protihodnota': typ ve výpisu není, nákup a prodej se pozná podle znaménka
    typPotvrzen: null, // název sloupce s typem, u kterého uživatel potvrdil, že směr obchodu opravdu říká (viz otazkaNaSmer)
    poplatekVCastce: null, // 'ano' | 'ne': je poplatek už započítaný v protihodnotě (viz otazkaNaPoplatek)
    menaPotvrzena: null, // klíč z otazkaNaMenuCastky, když uživatel potvrdil, že je částka opravdu ve zvolené měně
    znamenka: {}, // hodnota ze sloupce typu → co znamená minus: 'smer' | 'storno' (viz smisenaZnamenka)
    desetinna: odhadniDesetinnou(cisla) ?? 'auto',
    poradiData: (sloupce.datum && odhadniPoradiData(sloupec(sloupce.datum))) || 'auto',
    zona: sloupce.datum && /utc/i.test(sloupce.datum) ? 'utc' : 'mistni',
    jeSablona,
    jedenObchod: null, // klíč z otazkaNaPozice, když uživatel potvrdil, že je na každém řádku jen jeden obchod
    kusyPotvrzeny: null, // název sloupce s množstvím, u kterého uživatel potvrdil, že jsou v něm kusy, ne peníze
    menaPoplatkuPotvrzena: null, // klíč z otazkaNaMenuPoplatku, když je poplatek ve stejné měně jako částka
    sectiPoplatky: null, // 'ano' | 'ne': sečíst všechny sloupce s poplatky (viz otazkaNaVicePoplatku); null = podle souboru
    menaDalsich: null, // měna dalších poplatků, u kterých v souboru není; 'obchod' = stejná jako u obchodu (viz otazkaNaMenuDalsich)
  });
}

/**
 * Měna nebo mince napsaná v názvu sloupce: „Poplatek (CZK)“, „Fee (€)“, „Commission BNB“, „Fee ($)“. Null = v názvu není,
 * nebo jich je víc. „$“ je americký dolar, jen když v souboru není žádný jiný.
 */
function menaZNazvu({ hlavicka, radky }, { sloupce }, nazev) {
  const fiat = menaVNazvu(nazev);
  if (fiat) return dilciMena(fiat) ? (dilciMena(fiat).kod === 'GBP' ? 'GBp' : fiat) : kodMeny(fiat);
  const text = String(nazev ?? '');
  if (menyVNazvu(text).length) return null;
  const ve = (sloupec) => { const i = hlavicka.indexOf(sloupec); return i < 0 ? [] : radky.map((r) => (r.bunky[i] ?? '').trim()); };
  if (/\$/.test(text)) return ve(sloupce.mena).some((m) => /^(?!USD)[A-Z]{2}D$/.test(m)) ? null : 'USD';
  const kody = text.split(/[^\p{L}\d]+/u).filter((x) => /^[A-Z0-9]{2,12}$/.test(x) && !jeFiat(x) && (jeProtimena(x) || ve(sloupce.aktivum).some((a) => normalizujKod(a) === x)));
  if (kody.length) return kody.length === 1 ? kody[0] : null;
  // Neznámá mince v závorce nebo za „in“ na konci názvu: „Fee (SHIB)“, „Commission in PEPE“. Bez závorky by to mohla být i jiná zkratka („SEC fee“).
  const mince = jeNazevPoplatku(text) ? /[([]([A-Z0-9]{2,12})[)\]]$| in ([A-Z0-9]{2,12})$/.exec(text.trim())?.slice(1).find(Boolean) : null;
  return mince && !DRUH_POPLATKU.test(mince) ? mince : null;
}
// „Fee (SEC)“ nebo „Fee (FX)“: zkratka říká, za co poplatek je, ne v čem se platil.
const DRUH_POPLATKU = /^(SEC|TAF|FX|ALL|FINRA|NFA|ORF|PTM|ADR|GST|VAT|DPH|TAX|FTT|SDRT)$/;

/**
 * Měna napsaná v názvu sloupce platí jako „jedna měna pro celý soubor“, dokud uživatel nevybere jinou. Částku tak
 * určuje, jen když v souboru žádný sloupec s měnou není; jinak se průvodce zeptá (viz potvrzeniMeny).
 */
function doplnMenyZNazvu(tabulka, n) {
  const zNazvu = {};
  for (const [pole, volba] of [['poplatek', 'menaPoplatku'], ['hodnota', 'menaHodnoty'], [poleCastky(n), 'mena']]) {
    if (n.rucne?.[volba]) continue;
    // Měna z názvu sloupce, který se už nepoužívá, nic neříká.
    if (n.pevne[volba] && n.pevne[volba] === n.zNazvu?.[volba]) n.pevne[volba] = null;
    const mena = n.sloupce[pole] ? menaZNazvu(tabulka, n, n.sloupce[pole]) : null;
    if (!mena || n.pevne[volba] || (volba !== 'menaPoplatku' && !jeFiat(kodMeny(mena)))) continue;
    if (volba === 'mena' && (n.sloupce.mena || kandidatiMeny(tabulka.hlavicka, tabulka.radky, n.sloupce).length)) continue;
    n.pevne[volba] = mena;
    zNazvu[volba] = mena;
  }
  // Měna poplatku, která v názvu není, ale plyne ze součtu („Celkem CZK“ = „Hodnota CZK“ + poplatky).
  if (n.sloupce.poplatek && !n.rucne?.menaPoplatku && !n.sloupce.menaPoplatku && !n.pevne.menaPoplatku) {
    const mena = soucetSPoplatky(tabulka, n)?.mena;
    if (mena) { n.pevne.menaPoplatku = mena; zNazvu.menaPoplatku = mena; }
  }
  n.zNazvu = zNazvu;
  return n;
}

const CISELNA_POLE = ['mnozstvi', 'protihodnota', 'cenaZaKus', 'poplatek', 'hodnota'];

/** Sloupec s měnou napsanou u hodnoty směny, nebo null. */
const hodnotaSMenou = (hlavicka, hodnota) => (hodnota && hlavicka.includes(nazevMenyUCisla(hodnota)) ? nazevMenyUCisla(hodnota) : null);

/** Ze kterých čísel smí být měna nebo mince pro dané pole. Sloupec „Fee (měna u čísla)“ patří jen k poplatku. */
const CISLA_POLE = { mena: ['protihodnota', 'cenaZaKus'], menaPoplatku: ['poplatek'], menaHodnoty: ['hodnota'], aktivum: ['mnozstvi'] };
/** Dá se v průvodci pro pole vybrat tenhle sloupec? Doplněné sloupce s měnou jen tam, kam patří. */
export const jdeVybrat = (mapovani, pole, sloupec) => !sloupecCisel(sloupec) || Boolean(CISLA_POLE[pole]?.some((p) => mapovani.sloupce[p] === sloupecCisel(sloupec)));

/** Řádky bez zrušených pokynů: ty se nepočítají, tak kvůli nim průvodce nemá co řešit. */
function pocitaneRadky(tabulka, mapovani) {
  const i = mapovani.sloupce.stav ? tabulka.hlavicka.indexOf(mapovani.sloupce.stav) : -1;
  const stavy = mapovani.stavy ?? {};
  return i < 0 ? tabulka.radky : tabulka.radky.filter((r) => stavy[klicStavu((r.bunky[i] ?? '').trim(), stavy)] !== 'nepocitat');
}

/**
 * Změní v mapování sloupec jednoho pole a znovu navrhne, co na něm závisí: co znamenají hodnoty stavu, měnu částky
 * a měnu poplatku. Co uživatel vybral sám (`rucne`), se nepřepisuje.
 */
export function zmenSloupec(tabulka, mapovani, pole, sloupec) {
  const n = mapovani;
  const { hlavicka, radky } = tabulka;
  n.sloupce[pole] = sloupec || null;
  n.rucne = { ...n.rucne, [pole]: true };
  // Jiná částka nebo jiný poplatek = jiná otázka, jestli je jedno započítané v druhém.
  if (pole === 'protihodnota' || pole === 'poplatek') n.poplatekVCastce = null;
  if (pole === 'poplatek') { n.sectiPoplatky = null; n.menaDalsich = null; }
  // Měna napsaná u čísel, která se už nepoužívají, nic neříká. Navrhne se znovu, i když ji uživatel vybral sám.
  for (const p of Object.keys(CISLA_POLE)) if (!jdeVybrat(n, p, n.sloupce[p])) { n.sloupce[p] = null; n.rucne[p] = false; }
  if (pole === 'mnozstvi' && !n.rucne.aktivum) n.sloupce.aktivum ??= aktivumUMnozstvi(hlavicka, radky, n.sloupce.mnozstvi, jeFiat);
  if (pole === 'hodnota' && !n.rucne.menaHodnoty) n.sloupce.menaHodnoty ??= hodnotaSMenou(hlavicka, n.sloupce.hodnota);
  if (pole === 'poplatek' && !n.rucne.menaPoplatku) {
    const i = n.sloupce.poplatek ? najdiMenuPoplatku(hlavicka, radky, n.sloupce.poplatek, SYNONYMA.menaPoplatku) : -1;
    n.sloupce.menaPoplatku = i >= 0 ? hlavicka[i] : null;
  }
  if ((pole === 'protihodnota' || pole === 'cenaZaKus') && !n.rucne.mena) n.sloupce.mena = navrhniMenu(hlavicka, radky, n.sloupce);
  if (pole === 'stav' || pole === 'mnozstvi') n.stavy = stavySloupce(tabulka, n.sloupce.stav, n.sloupce.mnozstvi);
  doplnMenyZNazvu(tabulka, n);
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
  const cisla = [...CISELNA_POLE.map((pole) => [mapovani.sloupce[pole], znacky[pole]]), ...dalsiPoplatky(tabulka, mapovani).map((p) => [p.sloupec, p.desetinna])];
  for (const [sloupec, znacka] of cisla) {
    const i = tabulka.hlavicka.indexOf(sloupec);
    if (i < 0 || znacka !== 'auto') continue;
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
  for (const r of pocitaneRadky(tabulka, mapovani)) {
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
  return pocitaneRadky(tabulka, mapovani).map((r) => prectiCislo(r.bunky[i], { desetinna })).filter((n) => n != null && !Number.isNaN(n));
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
  const pocet = pocitaneRadky(tabulka, mapovani).filter((r) => {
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
 * Ptá se i tehdy, když jsou poplatky jen v jiné běžné měně nebo jednotce, než je částka (koruny a eura, pence a libry).
 * @returns {null | { sloupec: string, radek: number, typ: string|null, castka: number, poplatek: number, mena?: string, menaPoplatku?: string, jineMeny: { vCastce: string[], zvlast: string[] } }}
 *   příklad ze souboru; mena a menaPoplatku jen když se u něj liší; jineMeny = v čem dalším jsou v souboru poplatky
 *   a jestli v částce započítané být můžou
 */
export function otazkaNaPoplatek(tabulka, mapovani) {
  const { sloupce, pevne = {}, typy = {}, znamenka = {}, typZeZnamenka } = mapovani;
  if (!sloupce.protihodnota || !sloupce.poplatek || (mapovani.jeSablona && klic(sloupce.protihodnota) === 'protihodnota')) return null;
  const znacky = znackySloupcu(tabulka, mapovani);
  const smisene = smisenaZnamenka(tabulka, mapovani);
  const priklady = []; // poplatek ve stejné měně jako částka
  const vJineMene = [];
  const { vCeleJednotce } = porovnejSoucin(tabulka, mapovani);
  const seznam = sloupceSPoplatky(tabulka, mapovani);
  const jineMeny = { vCastce: new Set(), zvlast: new Set() };
  for (const r of pocitaneRadky(tabulka, mapovani)) {
    const o = radekJakoObjekt(tabulka.hlavicka, r.bunky);
    const h = (pole) => (sloupce[pole] ? (o[sloupce[pole]] ?? '') : '');
    const castka = prectiCislo(h('protihodnota'), { desetinna: znacky.protihodnota });
    if (!castka) continue; // prázdné, nula nebo nečitelné
    const menaCeny = h('mena') || pevne.mena || '';
    const mena = vCeleJednotce.has(r.cislo) ? dilciMena(menaCeny).kod : menaCeny;
    let poplatek = 0;
    let jiny = null; // první poplatek na řádku, který může být v částce, ale v jiné měně nebo jednotce
    for (const p of seznam) {
      const n = prectiCislo(o[p.sloupec], { desetinna: p.desetinna });
      if (!n) continue;
      const jeho = menaPoplatkuRadku(o, p.mapovani, mena) || mena;
      const stejnaMena = kodMeny(jeho) === kodMeny(mena);
      const obeBezne = jeFiat(kodMeny(jeho)) && jeFiat(kodMeny(mena));
      if (!stejnaMena) jineMeny[obeBezne ? 'vCastce' : 'zvlast'].add(kodMeny(jeho));
      if (stejnaMena && delitel(jeho) === delitel(mena)) poplatek = zaokr(poplatek + Math.abs(n));
      else if (obeBezne) jiny ??= { poplatek: Math.abs(n), mena, menaPoplatku: jeho };
    }
    if (!poplatek && !jiny) continue;
    const mnozstvi = prectiCislo(h('mnozstvi'), { desetinna: znacky.mnozstvi });
    const text = h('typ');
    let typ = typy[text] ?? null;
    if (typZeZnamenka) typ = (typZeZnamenka === 'mnozstvi') === ((typZeZnamenka === 'mnozstvi' ? mnozstvi : castka) < 0) ? 'prodej' : 'nakup';
    else if (TYPY[typ] && smisene[text]) typ = znamenka[text] ? typSeZnamenkem(typ, text, { mnozstvi, protihodnota: castka }, smisene[text], znamenka[text]).typ ?? null : null;
    if (typ && !jeSmer(typ) && typ !== 'smena') continue;
    (poplatek ? priklady : vJineMene).push({ sloupec: sloupce.protihodnota, radek: r.cislo, typ, castka: Math.abs(castka), ...(poplatek ? { poplatek } : jiny) });
  }
  const [priklad] = [priklady, vJineMene].flatMap((p) => p.find((x) => x.typ === 'prodej') ?? p[0] ?? []);
  return priklad ? { ...priklad, jineMeny: { vCastce: [...jineMeny.vCastce], zvlast: [...jineMeny.zvlast] } } : null;
}

/* ---------- Měna ---------- */

const VOLBA_MENY = { protihodnota: 'mena', cenaZaKus: 'mena', poplatek: 'menaPoplatku', hodnota: 'menaHodnoty' };
/**
 * Měna čísla na řádku: ze sloupce s měnou, z volby pro celý soubor, a když nic z toho není, ta, která je napsaná u čísla.
 * @param {'protihodnota'|'cenaZaKus'|'poplatek'|'hodnota'} pole
 * @param {string} [vychozi] měna, která platí, když o ní soubor ani volba nic neříká (u poplatku měna částky)
 * @returns {{ mena: string, rozpor: null|object }} '' = platí výchozí; rozpor = u čísla je napsaná jiná měna než
 *   zvolená, nebo taková, u které nejde poznat, která to je (viz jednotkaCisla). U nuly na měně nezáleží.
 */
function menaCislaRadku(o, { sloupce, pevne = {} }, pole, vychozi = '') {
  const volba = VOLBA_MENY[pole];
  const zvolena = (sloupce[volba] && o[sloupce[volba]]) || pevne[volba] || '';
  const text = sloupce[pole] ? o[sloupce[pole]] : '';
  const jednotka = prectiCislo(text) ? jednotkaCisla(text) : null;
  if (!jednotka || ((zvolena || vychozi) && souhlasiJednotka(jednotka, zvolena || vychozi))) return { mena: zvolena, rozpor: null };
  if (zvolena) return { mena: zvolena, rozpor: jednotka };
  return { mena: jednotka.kod ?? '', rozpor: jednotka.kod ? null : jednotka };
}
const menaPoplatkuRadku = (o, mapovani, menaCastky) => menaCislaRadku(o, mapovani, 'poplatek', menaCastky).mena;

/** Záleží u transakce tohoto typu na měně čísla? U vkladu, odměny nebo dividendy se částka k ničemu nepoužije. */
const zaleziNaMene = (typ, pole) => !typ || jeSmer(typ) || typ === 'smena' || (pole === 'poplatek' && typ !== 'dividenda' && typ !== 'preskocit');
/** Je ve sloupci u některého čísla něco napsané? Většina výpisů má jen čísla a dál se nemusí hledat. */
const maTextUCisel = (tabulka, sloupec) => { const i = tabulka.hlavicka.indexOf(sloupec); return i >= 0 && tabulka.radky.some((r) => /[\p{L}\p{Sc}]/u.test(r.bunky[i] ?? '')); };

/**
 * Řádky, kde je u čísla napsaná jiná měna, než jakou má podle mapování.
 * @returns {Array<{ radek: number, text: string, znacka: string, mena: string }>}
 */
function rozporyMenUCisel(tabulka, mapovani, pole) {
  const { sloupce, typy = {} } = mapovani;
  if (!maTextUCisel(tabulka, sloupce[pole])) return [];
  return pocitaneRadky(tabulka, mapovani).flatMap((r) => {
    const o = radekJakoObjekt(tabulka.hlavicka, r.bunky);
    if (!zaleziNaMene(sloupce.typ ? typy[o[sloupce.typ]] : null, pole)) return [];
    const castka = pole === 'poplatek' ? menaCislaRadku(o, mapovani, poleCastky(mapovani)).mena : pole === 'hodnota' ? 'CZK' : '';
    const { mena, rozpor } = menaCislaRadku(o, mapovani, pole, castka);
    return rozpor ? [{ radek: r.cislo, text: o[sloupce[pole]], znacka: rozpor.text, mena: mena || castka }] : [];
  });
}
/** Podle kterého sloupce se určuje částka obchodu. */
const poleCastky = ({ sloupce }) => (sloupce.protihodnota ? 'protihodnota' : 'cenaZaKus');
/** Pod čím se pamatuje „Ano, je“ na otázku, jestli platí zvolená měna, i když je u částky napsaná jiná. */
const klicMenyUCisla = ({ sloupce, pevne = {} }) => [sloupce.protihodnota ?? sloupce.cenaZaKus, sloupce.mena ?? '', pevne.mena ?? '', 'u-cisla'].join('|');

const kodMeny = (text) => dilciMena(text)?.kod ?? prectiMenu(text);
const delitel = (text) => dilciMena(text)?.delitel ?? 1;

const PRESNE = 0.002; // množství × cena = částka, liší se jen zaokrouhlením
// Směna za BTC nebo ETH má cenu v něm a částku v běžné měně. Mezi dvěma běžnými měnami takový násobek nebývá.
const CENA_V_KRYPTU = 200;

// Měny, jejichž jednotka stojí desítky korun (12 až 42 Kč). Jen u nich jde z čísel poznat, že je cena v jedné měně
// a částka v korunách, nebo naopak. U zlotého nebo jenu takový násobek nic neříká.
const SILNE_MENY = new Set(['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'AUD']);
const jeKurzSilne = (n) => n >= 12 && n <= 42;

/** Liší se částka od množství × cena tolikrát, kolikrát se liší měna ceny a měna částky? Jen koruna proti silné měně. */
function jakoKurz(pomer, cena, castka) {
  const [zCeny, zCastky] = [kodMeny(cena), kodMeny(castka)];
  const p = (pomer * delitel(cena)) / delitel(castka);
  return (zCastky === 'CZK' && SILNE_MENY.has(zCeny) && jeKurzSilne(p)) || (zCeny === 'CZK' && SILNE_MENY.has(zCastky) && jeKurzSilne(1 / p));
}

/** Běžné měny napsané v názvu sloupce: „Price in CZK“ → ['CZK'], „Cena v Kč“ → ['Kč'], „Kurz USD/CZK“ → ['USD', 'CZK']. */
function menyVNazvu(nazev) {
  const slova = String(nazev ?? '').split(/[^\p{L}]+/u).flatMap((x) => (/^[A-Z]{6}$/.test(x) && jeFiat(x.slice(0, 3)) && jeFiat(x.slice(3)) ? [x.slice(0, 3), x.slice(3)] : [x]));
  slova.push(...(String(nazev ?? '').match(/[€£]/g) ?? []).map((x) => (x === '€' ? 'EUR' : 'GBP')));
  // Malými písmeny jen měny, které nejsou zároveň slovo („try“, „inr“).
  return slova.filter((x) => x && jeFiat(kodMeny(x)) && (x === x.toUpperCase() || dilciMena(x) || ['CZK', 'EUR', 'USD', 'GBP'].includes(kodMeny(x))));
}

/** Měna ceny podle názvu jejího sloupce, nebo null. */
const menaVNazvu = (nazev) => { const meny = menyVNazvu(nazev); return meny.length === 1 ? meny[0] : null; };

/** Rozdělí řádky do skupin podle klíče, v pořadí, v jakém jsou v souboru. */
function poSkupinach(seznam, podle) {
  const skupiny = new Map();
  for (const x of seznam) {
    const k = podle(x);
    if (!skupiny.has(k)) skupiny.set(k, []);
    skupiny.get(k).push(x);
  }
  return [...skupiny.values()];
}

/** Půlka poslední vypsané číslice u ceny s aspoň třemi desetinnými místy: „0.00001“ může být cokoli od 0,000005 do 0,000015. */
function pulJednotky(text) {
  const m = /^\D*\d*[.,](\d+)(?:e([+-]?\d+))?\D*$/i.exec(String(text ?? '').trim()) ?? /^\D*(?:\d)()e([+-]?\d+)\D*$/i.exec(String(text ?? '').trim());
  const mista = m ? m[1].length - Number(m[2] ?? 0) : 0;
  return mista >= 3 ? 0.5 * 10 ** -mista : 0;
}

/**
 * Řádky, u kterých jde porovnat částku celkem s množstvím × cena za kus.
 * Jen u nákupu, prodeje a směny: u dividendy nebo odměny se částka k ničemu nepoužije. Bez opcí, dluhopisů a dalších
 * druhů, které nástroj nepočítá (u nich množství × cena částkou nebývá), a bez směn s cenou v jiném kryptu.
 * Cena v pencích (GBX) a částka v librách se liší zhruba stokrát. Takové řádky jsou ve vCeleJednotce: jejich částka
 * se stem nedělí a s cenou se porovnává vynásobená stem (převod se řídí funkcí castkyVCeleJednotce).
 * Když je měna v názvu ceny („Price (GBX)“) a liší se od měny částky jen stokrát, cena se na ni převede.
 * vysvetleno = cena je podle souboru v jiné měně než částka a rozdíl odpovídá kurzu, takže měně částky nic neodporuje.
 * @param {string} [sloupecCeny] sloupec s cenou za kus, když ho průvodce nepřiřadil (jen ke kontrole)
 * @returns {{ porovnane: Array<{ radek, mnozstvi, cena, castka, mena, pomer: number, sedi: boolean, presne: boolean, vysvetleno: boolean, zaokrouhleni: number }>,
 *   porovnano: number,
 *   nesedi: Array, meny: Map<string, { porovnano: number, nesedi: number }>, vCeleJednotce: Map<number, string> }}
 */
function porovnejSoucin(tabulka, mapovani, sloupecCeny = mapovani.sloupce.cenaZaKus) {
  const { sloupce, pevne = {}, typy = {} } = mapovani;
  const porovnane = []; const vCeleJednotce = new Map();
  if (!sloupce.protihodnota || !sloupecCeny || !sloupce.mnozstvi) return souhrnSoucinu(porovnane, vCeleJednotce);
  const menaCeny = menaCenyRadku(tabulka, mapovani, sloupecCeny);
  const zNazvu = menaVNazvu(sloupecCeny);
  const provedene = jeProvedene(sloupce.mnozstvi);
  // U sloupce, který cenou být nemusí, nestačí podobný řád, součin musí vyjít.
  const mez = jeNejistaCena(sloupecCeny) && sloupecCeny !== sloupce.cenaZaKus ? 1 + TOLERANCE_SOUCINU : 2;
  const znacky = znackySloupcu(tabulka, mapovani);
  const iCeny = tabulka.hlavicka.indexOf(sloupecCeny);
  const znackaCeny = sloupecCeny === sloupce.cenaZaKus ? znacky.cenaZaKus : odhadniDesetinnou(tabulka.radky.map((r) => r.bunky[iCeny])) || mapovani.desetinna || 'auto';
  const seznam = sloupceSPoplatky(tabulka, mapovani);
  for (const r of pocitaneRadky(tabulka, mapovani)) {
    const o = radekJakoObjekt(tabulka.hlavicka, r.bunky);
    const typ = sloupce.typ ? typy[o[sloupce.typ]] : null;
    if (typ && !jeSmer(typ) && typ !== 'smena') continue;
    if (sloupce.druh && o[sloupce.druh] && !prectiDruh(o[sloupce.druh])) continue;
    const [mnozstvi, castka] = ['mnozstvi', 'protihodnota'].map((pole) => Math.abs(prectiCislo(sloupce[pole] ? o[sloupce[pole]] : '', { desetinna: znacky[pole] }) ?? 0));
    const poplatek = seznam.reduce((soucet, p) => soucet + Math.abs(prectiCislo(o[p.sloupec], { desetinna: p.desetinna }) || 0), 0);
    const cena = Math.abs(prectiCislo(o[sloupecCeny], { desetinna: znackaCeny }) ?? 0);
    if (!(mnozstvi > 0 && cena > 0 && castka > 0)) continue;
    const mena = (sloupce.mena && o[sloupce.mena]) || pevne.mena || '';
    const soucin = mnozstvi * cena * (zNazvu && kodMeny(zNazvu) === kodMeny(mena) ? delitel(mena) / delitel(zNazvu) : 1);
    const stem = dilciMena(mena)?.delitel;
    // Řád rozhodne i u řádku s velkým poplatkem v částce, který na 5 % nevychází.
    const vCele = Boolean(stem) && castka * stem > soucin / mez && castka * stem < soucin * mez;
    if (vCele) vCeleJednotce.set(r.cislo, mena);
    const nasobek = vCele ? stem : 1;
    const pomer = (castka * nasobek) / soucin;
    if (typ === 'smena' && (pomer > CENA_V_KRYPTU || pomer < 1 / CENA_V_KRYPTU)) continue;
    const rozdil = Math.abs(castka * nasobek - soucin) - (poplatek || 0) * nasobek;
    const sedi = rozdil <= TOLERANCE_SOUCINU * soucin;
    // U provedené části pokynu může násobek znamenat i to, že částka je za celý pokyn (viz castkyZaCelyPokyn).
    const jina = sedi || provedene ? null : menaCeny(r.cislo, mena);
    porovnane.push({
      radek: r.cislo, mnozstvi, cena, castka, mena, pomer, sedi, presne: rozdil <= PRESNE * soucin, vysvetleno: Boolean(jina) && jakoKurz(pomer, jina.mena, mena),
      zaokrouhleni: mnozstvi * pulJednotky(o[sloupecCeny]),
    });
  }
  return souhrnSoucinu(porovnane, vCeleJednotce);
}

function souhrnSoucinu(porovnane, vCeleJednotce) {
  const meny = new Map(poSkupinach(porovnane, (x) => x.mena).map((radky) => [radky[0].mena, { porovnano: radky.length, nesedi: radky.filter((x) => !x.sedi).length }]));
  return { porovnane, porovnano: porovnane.length, nesedi: porovnane.filter((x) => !x.sedi), meny, vCeleJednotce };
}

/** Směr obchodu na řádku (číslo řádku → 'nakup' | 'prodej' | …). */
function smeryRadku({ hlavicka, radky }, { sloupce, typy = {} }) {
  const i = hlavicka.indexOf(sloupce.typ);
  return new Map(radky.map((r) => [r.cislo, typy[(r.bunky[i] ?? '').trim()]]));
}

/** Leží všechny násobky blízko sebe? */
function podobneNasobky(radky, odchylka) {
  const pomery = radky.map((x) => x.pomer).sort((a, b) => a - b);
  const stred = pomery[Math.floor(pomery.length / 2)];
  return pomery[0] >= stred / odchylka && pomery.at(-1) <= stred * odchylka;
}

/** Je ve sloupci „Rate“ nebo „Kurz“ kurz měny? U korun je v něm jednička, u silné měny desítky korun a částka z něj nevychází. */
function jeKurzMeny(sloupec, porovnane) {
  if (menyVNazvu(sloupec).length > 1) return true;
  if (!muzeBytKurz(sloupec) || !porovnane.length || porovnane.some((x) => x.sedi)) return false;
  const [koruny, cizi] = [porovnane.filter((x) => kodMeny(x.mena) === 'CZK'), porovnane.filter((x) => kodMeny(x.mena) !== 'CZK')];
  if (koruny.length && koruny.every((x) => x.cena === 1)) return true;
  return cizi.length > 0 && cizi.every((x) => SILNE_MENY.has(kodMeny(x.mena)) && jeKurzSilne(x.cena)) && !cizi.every((x) => jakoKurz(x.pomer, x.mena, 'CZK'));
}

/**
 * Co říká sloupec, který průvodce jako cenu nepřiřadil, o měně částky na řádcích v jedné měně:
 *  'sedi' – potvrzuje ji, 'jina' – částka je nejspíš v jiné měně, 'slabe' – nevychází a není jasné proč,
 *  'nic'  – čísla nevypadají jako cena, za kterou se obchod provedl, takže nic nepotvrzují ani nevyvracejí.
 * jenProdeje = nesedí jen prodeje a nákupy ano: ve sloupci je nákupní cena.
 * @param {{ verohodny: boolean }} volby verohodny = je to cena podle názvu, nebo z ní vychází aspoň polovina částek v souboru
 */
function posudCenu(radky, { verohodny, smery, menaZNazvu, provedene }) {
  const vadne = radky.filter((x) => !x.sedi && !x.vysvetleno);
  if (!vadne.length) return { verdikt: 'sedi' };
  // Cena je podle názvu v jiné měně: že se částka liší, je v pořádku. Podezřelé je, když z ní částka vychází.
  if (menaZNazvu(vadne[0].mena)) return { verdikt: radky.some((x) => x.sedi) ? 'jina' : 'nic' };
  const vKorunach = vadne.filter((x) => jakoKurz(x.pomer, x.mena, 'CZK') || (kodMeny(x.mena) === 'CZK' && jakoKurz(x.pomer, 'CZK', 'USD')));
  if (vKorunach.length * 2 >= vadne.length || (vadne.length > 1 && podobneNasobky(vadne, 1.2))) return { verdikt: 'jina' };
  const smer = (x) => smery.get(x.radek);
  if (!provedene && vadne.every((x) => smer(x) === 'prodej') && radky.some((x) => x.sedi && smer(x) === 'nakup')) return { verdikt: 'sedi', jenProdeje: true };
  // U provedené části pokynu může být částka za celý pokyn, proto se tam bere vážně i nejistá cena.
  if (!verohodny && !provedene) return { verdikt: 'nic' };
  if (!provedene && vadne.length > 2 && vadne.length === radky.length && !podobneNasobky(vadne, PODOBNY_NASOBEK)) return { verdikt: 'nic' };
  return { verdikt: 'slabe' };
}

/**
 * Sloupce s cenou za kus, podle kterých jde ověřit měna částky. Přiřazený sloupec platí celý. Když ho průvodce nemá,
 * hledá ho kandidatiCeny a každá měna v něm se posoudí zvlášť (posudCenu): ze sloupce zůstanou jen řádky, u kterých
 * čísla vypadají jako cena. Nejasný rozdíl nehraje roli, když měnu potvrzuje jiný sloupec, a sloupec, který cenou být
 * nemusí, nepřebije skutečnou cenu.
 * @returns {{ ceny: Array<{ sloupec: string, soucin: object }>, sporne: Set<string> }} sporne = kódy měn, u kterých sloupec
 *   s cenou podle názvu je, ale částka z něj nevychází a nejde poznat proč
 */
function cenyKeKontrole(tabulka, mapovani) {
  // Průvodce se po každé změně ptá několikrát na totéž. U velkého výpisu by se kvůli tomu zasekával.
  const klicMapovani = JSON.stringify(mapovani);
  const hotove = spocitaneCeny.get(tabulka);
  if (hotove?.klicMapovani === klicMapovani) return hotove.vysledek;
  const vysledek = spocitejCeny(tabulka, mapovani);
  spocitaneCeny.set(tabulka, { klicMapovani, vysledek });
  return vysledek;
}

/** Poslední výsledek cenyKeKontrole pro každou tabulku. */
const spocitaneCeny = new WeakMap();

function spocitejCeny(tabulka, mapovani) {
  const { sloupce } = mapovani;
  if (sloupce.cenaZaKus) return { ceny: [{ sloupec: sloupce.cenaZaKus, soucin: porovnejSoucin(tabulka, mapovani) }], sporne: new Set() };
  const smery = smeryRadku(tabulka, mapovani);
  const provedene = jeProvedene(sloupce.mnozstvi);
  const posouzene = kandidatiCeny(tabulka.hlavicka, tabulka.radky, sloupce).map((sloupec) => ({ sloupec, soucin: porovnejSoucin(tabulka, mapovani, sloupec) }))
    .filter(({ sloupec, soucin }) => !jeKurzMeny(sloupec, soucin.porovnane))
    .map(({ sloupec, soucin }) => {
      const zNazvu = menaVNazvu(sloupec);
      const menaZNazvu = (mena) => (zNazvu && kodMeny(zNazvu) !== kodMeny(mena) ? zNazvu : null);
      const vychazi = soucin.porovnane.filter((x) => x.sedi || x.vysvetleno || Math.abs(x.pomer - 1) * x.mnozstvi * x.cena <= x.zaokrouhleni).length;
      // 2 = cena podle názvu, 1 = název je nejistý, ale vychází z ní aspoň polovina částek, 0 = ani jedno
      const jistota = !jeNejistaCena(sloupec) ? 2 : Number(vychazi > 1 && vychazi * 2 >= soucin.porovnano);
      return { sloupec, soucin, skupiny: poSkupinach(soucin.porovnane, (x) => x.mena).map((radky) => ({ radky, mena: radky[0].mena, jistota, ...posudCenu(radky, { verohodny: jistota > 0, smery, menaZNazvu, provedene }) })) };
    });
  const skupiny = posouzene.flatMap((c) => c.skupiny);
  const overene = new Set(skupiny.filter((g) => g.verdikt === 'sedi').map((g) => g.mena));
  // Změna ceny, cena z jiného dne nebo kurz se do poměru měn může trefit náhodou. Skutečnou cenu, která měnu potvrzuje, nepřebije.
  const jistejsiSedi = (g) => skupiny.some((h) => h.mena === g.mena && h.verdikt === 'sedi' && !h.jenProdeje && h.jistota > g.jistota);
  const plati = (g) => g.verdikt !== 'nic' && !(g.verdikt === 'slabe' && overene.has(g.mena)) && !jistejsiSedi(g);
  return {
    ceny: posouzene.map(({ sloupec, soucin, skupiny: vlastni }) => {
      const radky = vlastni.filter(plati).flatMap((g) => g.radky.map((x) => ({ ...x, nakupniCena: Boolean(g.jenProdeje) && !x.sedi })));
      const cisla = new Set(radky.map((x) => x.radek));
      return { sloupec, soucin: souhrnSoucinu(radky, new Map([...soucin.vCeleJednotce].filter(([radek]) => cisla.has(radek)))) };
    }).filter(({ soucin }) => soucin.porovnano),
    sporne: new Set(skupiny.filter((g) => g.verdikt === 'nic').map((g) => kodMeny(g.mena))),
  };
}

/**
 * Řádky s měnou v setinách (GBX), kde je částka už v celé jednotce (v librách) a nedělí se: množství × cena ÷ 100 dává
 * částku. Stačí i cena, kterou průvodce nepřiřadil.
 * @returns {Map<number, string>} číslo řádku → měna
 */
function castkyVCeleJednotce(tabulka, mapovani) {
  return new Map(cenyKeKontrole(tabulka, mapovani).ceny.flatMap(({ soucin }) => [...soucin.vCeleJednotce]));
}

/** Údaje řádku, které průvodce ukáže jako příklad. */
const prikladRadku = ({ radek, mnozstvi, cena, castka, mena }) => ({ radek, mnozstvi, cena, castka, mena });

/** Liší se částka od množství × cena aspoň dvojnásobně? To už není poplatek ani zaokrouhlení, ale jiná měna. */
const lisiSeNasobne = (x) => x.pomer >= 2 || x.pomer <= 0.5;

/**
 * Jsou malé rozdíly u řádků v jedné měně určitě od poplatku nebo zaokrouhlení, a ne od podobné měny (euro a dolar)?
 * Jiná měna posune všechny částky stejným směrem a tím víc, čím větší je obchod. Proto to měna není, když:
 *  a) nákupy vycházejí výš a prodeje níž (poplatek je v částce),
 *  b) větší obchod v téže měně sedí přesně a u něj by se stejný rozdíl do tolerance vešel (pevný poplatek),
 *  c) cena je v souboru zaokrouhlená tak hrubě, že to rozdíl vysvětlí (levné mince).
 */
function jenPoplatkyNeboZaokrouhleni(radky, smery) {
  const vadne = radky.filter((x) => !x.sedi);
  const rozdil = (x) => Math.abs(x.pomer - 1) * x.mnozstvi * x.cena;
  const smer = (x) => smery.get(x.radek);
  const poplatky = vadne.every((x) => (smer(x) === 'nakup' ? x.pomer > 1 : smer(x) === 'prodej' && x.pomer < 1)) && new Set(vadne.map(smer)).size === 2;
  const nejvetsiPresny = radky.reduce((a, x) => (x.presne ? Math.max(a, x.mnozstvi * x.cena) : a), 0);
  return poplatky || vadne.every((x) => rozdil(x) <= TOLERANCE_SOUCINU * nejvetsiPresny) || vadne.every((x) => rozdil(x) <= x.zaokrouhleni);
}

/**
 * Co soubor říká o měně ceny za kus na řádku: { nazev, mena } pro každý sloupec, který to uvádí. Přednost má cena
 * přepočtená na koruny („Price in CZK“), pak sloupec s měnou, který podle názvu patří k ceně, pak jiná měna v názvu ceny
 * a nakonec ostatní sloupce s měnou.
 * Názvu „Price (USD)“ se nevěří u řádku, který má v jiném sloupci zvolenou měnu, ani tam, kde jsou ve sloupci s měnou
 * dolary i koruny: pak je v názvu měna jen některých řádků.
 */
function udajeOMeneCeny(tabulka, mapovani, sloupecCeny = mapovani.sloupce.cenaZaKus) {
  const { sloupce } = mapovani;
  const mozne = kandidatiMeny(tabulka.hlavicka, tabulka.radky, sloupce);
  // Bez částky celkem patří „přesná“ měna k ceně za kus (viz kandidatiMeny).
  const kCene = mozne.filter((m) => m.druh === 'cena' || (m.druh === 'presne' && !sloupce.protihodnota));
  const zvolenaKCene = kCene.some((m) => m.nazev === sloupce.mena);
  const zNazvu = menaVNazvu(sloupecCeny);
  const bunky = new Map(tabulka.radky.map((r) => [r.cislo, r.bunky]));
  const zjisti = (radek, sloupec) => String(bunky.get(radek)?.[sloupec.i] ?? '').trim();
  const zvolena = mozne.find((m) => m.nazev === sloupce.mena);
  const jeVeSloupci = Boolean(zNazvu && zvolena) && tabulka.radky.some((r) => kodMeny(zjisti(r.cislo, zvolena)) === kodMeny(zNazvu));
  const iCeny = tabulka.hlavicka.indexOf(sloupecCeny);
  return (radek, mena) => {
    // Měna napsaná přímo u ceny je nejjistější. „$“ může být kterýkoli dolar, takže zvolenému neodporuje.
    const uCeny = jednotkaCisla(bunky.get(radek)?.[iCeny]);
    if (uCeny?.kod && jeProtimena(uCeny.kod)) return [{ nazev: sloupecCeny, mena: souhlasiJednotka(uCeny, mena) ? mena : uCeny.kod, uCisla: true }];
    if (zNazvu && kodMeny(zNazvu) === 'CZK') return [{ nazev: sloupecCeny, mena: zNazvu, vNazvu: true }];
    if (zvolenaKCene) return [{ nazev: sloupce.mena, mena }];
    const vyplnene = (...druhy) => mozne.filter((m) => m.nazev !== sloupce.mena && druhy.includes(m.druh) && zjisti(radek, m)).map((m) => ({ nazev: m.nazev, mena: zjisti(radek, m) }));
    const vyplneneUCeny = kCene.filter((m) => zjisti(radek, m)).map((m) => ({ nazev: m.nazev, mena: zjisti(radek, m) }));
    if (vyplneneUCeny.length) return vyplneneUCeny;
    const jine = vyplnene('obecna');
    const plati = zNazvu && (kodMeny(zNazvu) === kodMeny(mena) || (!jeVeSloupci && !jine.some((m) => kodMeny(m.mena) === kodMeny(mena))));
    if (plati) return [{ nazev: sloupecCeny, mena: zNazvu, vNazvu: true }];
    return jine.length ? jine : vyplnene('castka');
  };
}

/** Měna ceny za kus na řádku, když podle souboru není stejná jako měna částky: { nazev, mena } nebo null. */
function menaCenyRadku(tabulka, mapovani, sloupecCeny = mapovani.sloupce.cenaZaKus) {
  const udaje = udajeOMeneCeny(tabulka, mapovani, sloupecCeny);
  const mozne = kandidatiMeny(tabulka.hlavicka, tabulka.radky, mapovani.sloupce);
  const castky = new Set(mozne.filter((m) => m.druh === 'castka').map((m) => m.nazev)); // měna částky o ceně nic neříká
  return (radek, mena) => udaje(radek, mena).find((m) => !castky.has(m.nazev) && (kodMeny(m.mena) !== kodMeny(mena) || (!m.vNazvu && delitel(m.mena) !== delitel(mena)))) ?? null;
}

/**
 * Řádky, u kterých je částka nejspíš za celý pokyn, i když množství je jen provedená část. Bývá to tam, kde množství
 * × cena nevychází, i když u většiny řádků ano. Když je cena v jiné měně než částka (cena v dolarech, celkem
 * v korunách), nevychází to nikde. Tam se porovná, kolikrát se částka od součinu liší: u stejné dvojice měn má být
 * násobek podobný. Pokyn, který se podle souboru provedl celý, mezi ně nepatří.
 * @returns {{ zaCely: Map<number, string>, nejiste: number[] }} zaCely = číslo řádku → měna částky;
 *   nejiste = řádky, které není s čím porovnat
 */
function castkyZaCelyPokyn(tabulka, mapovani, { porovnane }) {
  if (!jeProvedene(mapovani.sloupce.mnozstvi) || !porovnane.length) return { zaCely: new Map(), nejiste: [] };
  const menaCeny = menaCenyRadku(tabulka, mapovani);
  const bunky = new Map(tabulka.radky.map((r) => [r.cislo, r.bunky]));
  const zadane = sloupceZadanehoMnozstvi(tabulka.hlavicka, tabulka.radky, mapovani.sloupce);
  /** Kolikrát větší byl zadaný pokyn než jeho provedená část: 1 = provedl se celý, null = soubor to neříká. */
  const kolikrat = (x) => {
    const zadano = Math.max(...zadane.map((i) => Math.abs(prectiCislo(bunky.get(x.radek)[i], { desetinna: mapovani.desetinna }) || 0)), 0);
    return zadano ? Math.max(1, zadano / x.mnozstvi) : null;
  };
  const radky = porovnane.map((x) => ({ ...x, kolikrat: kolikrat(x) }));
  const vysledky = poSkupinach(radky, (x) => menaCeny(x.radek, x.mena)?.mena ?? '').flatMap((skupina) => {
    // Když se měny podle souboru liší, rozhoduje jen přesná shoda: euro a dolar můžou do tolerance vyjít náhodou.
    const sedi = menaCeny(skupina[0].radek, skupina[0].mena) ? 'presne' : 'sedi';
    if (skupina.filter((x) => !x[sedi]).length * 2 <= skupina.length) return [{ zaCely: skupina.filter((x) => !x.sedi), nejiste: [] }];
    return poSkupinach(skupina, (x) => x.mena).map(podleNasobku);
  });
  return {
    zaCely: new Map(vysledky.flatMap((v) => v.zaCely).filter((x) => x.kolikrat !== 1).map((x) => [x.radek, x.mena])),
    nejiste: vysledky.flatMap((v) => v.nejiste).map((x) => x.radek),
  };
}

const PODOBNY_NASOBEK = 1.4; // o tolik se kurz jedné dvojice měn může mezi obchody lišit

/** Řádky s cenou v jiné měně, u kterých násobek částky neodpovídá ostatním nebo ho není s čím porovnat (viz výše). */
function podleNasobku(radky) {
  if (radky.every((x) => x.sedi)) return { zaCely: [], nejiste: [] };
  // Vzor je pokyn, který se provedl celý. Když to soubor u žádného neříká, rozhodne většina.
  const cele = radky.filter((x) => x.kolikrat === 1);
  const vzorove = (cele.length ? cele : radky.filter((x) => x.kolikrat === null)).map((x) => x.pomer).sort((a, b) => a - b);
  if (!vzorove.length) return { zaCely: radky, nejiste: [] };
  const vzor = vzorove[Math.floor(vzorove.length / 2)];
  const podobny = (pomer) => pomer <= vzor * PODOBNY_NASOBEK && pomer >= vzor / PODOBNY_NASOBEK;
  if (!cele.length && vzorove.length > 1 && vzorove.filter(podobny).length * 2 <= vzorove.length) return { zaCely: radky, nejiste: [] };
  return {
    zaCely: radky.filter((x) => !podobny(x.pomer) || (x.kolikrat > 1 && podobny(x.pomer / x.kolikrat))),
    nejiste: !cele.length && vzorove.length === 1 ? radky.filter((x) => x.kolikrat === null) : [],
  };
}

/** Řádky, které převod stejně nezapočítá (viz prevedMapovanim), takže se kvůli nim na měnu ptát nemusíme. */
function nezapocitane(tabulka, mapovani) {
  const { sloupce } = mapovani;
  const { zaCely } = castkyZaCelyPokyn(tabulka, mapovani, porovnejSoucin(tabulka, mapovani));
  const provedeneKusy = jeProvedene(sloupce.mnozstvi) ? [] : sloupceProvedenychKusu(tabulka.hlavicka).filter((n) => !Object.values(sloupce).includes(n));
  const mimoStav = tabulka.hlavicka.filter((n) => n && ![sloupce.stav, sloupce.aktivum, sloupce.typ, sloupce.platforma].includes(n));
  const bunky = new Map(tabulka.radky.map((r) => [r.cislo, r.bunky]));
  return (x) => {
    const o = radekJakoObjekt(tabulka.hlavicka, bunky.get(x.radek));
    return zaCely.has(x.radek) || Boolean(provedeneMene(o, provedeneKusy, x.mnozstvi, mapovani)) || mimoStav.some((n) => jeZruseno(o[n], n));
  };
}

/** Sloupec, podle kterého se provedlo méně kusů, než kolik by se započítalo. */
const provedeneMene = (o, provedeneKusy, mnozstvi, mapovani) => provedeneKusy.find((n) => { const kusy = prectiCislo(o[n], { desetinna: mapovani.desetinna }); return kusy != null && Math.abs(kusy) < Math.abs(mnozstvi) * 0.999; });

/**
 * Nákupy, prodeje a směny bez částky, které mají cenu za kus podle jiného sloupce v jiné měně, než je zvolená měna
 * částky. Součin ceny a množství by dostal špatnou měnu, takže se nezapočítají.
 * @returns {Map<number, { nazev: string, mena: string, zvolena: string }>} číslo řádku → sloupec a měna ceny
 */
function bezCastkyVJineMene(tabulka, mapovani) {
  const { sloupce, pevne = {}, typy = {} } = mapovani;
  const vysledek = new Map();
  if (!sloupce.cenaZaKus || !sloupce.mnozstvi) return vysledek;
  const menaCeny = menaCenyRadku(tabulka, mapovani);
  for (const r of pocitaneRadky(tabulka, mapovani)) {
    const o = radekJakoObjekt(tabulka.hlavicka, r.bunky);
    const typ = sloupce.typ ? typy[o[sloupce.typ]] : null;
    if (typ && !jeSmer(typ) && typ !== 'smena') continue;
    if ((sloupce.protihodnota && prectiCislo(o[sloupce.protihodnota]) != null) || prectiCislo(o[sloupce.cenaZaKus]) == null) continue;
    const zvolena = (sloupce.mena && o[sloupce.mena]) || pevne.mena || '';
    const jina = zvolena && menaCeny(r.cislo, zvolena);
    if (jina) vysledek.set(r.cislo, { ...jina, zvolena });
  }
  return vysledek;
}

/**
 * Řádek, kde je cena za kus podle souboru v jiné měně, než je zvolená měna částky (jedna z nich koruny), a přitom
 * částka = množství × cena (u pencí cena ÷ 100). Částka je pak v měně ceny, a ne ve zvolené.
 * U dvou cizích měn můžou být čísla podobná i náhodou (euro a dolar). Hledají se jen na přání a jen přesné shody.
 */
function rozporMeny(porovnane, udaje, { iCizi = false } = {}) {
  let cizi = [];
  for (const x of porovnane) {
    if (!jeFiat(kodMeny(x.mena))) continue;
    for (const { nazev, mena, vNazvu = false } of udaje(x.radek, x.mena)) {
      const kod = kodMeny(mena);
      if (!jeFiat(kod) || kod === kodMeny(x.mena)) continue;
      const pomer = (x.castka * delitel(mena)) / (x.mnozstvi * x.cena);
      const nalez = { radek: x, spor: { nazev, mena, kod, vNazvu } };
      if (kod === 'CZK' || kodMeny(x.mena) === 'CZK') { if (pomer >= 0.8 && pomer <= 1.25) return nalez; } else if (Math.abs(pomer - 1) <= PRESNE) cizi = [...cizi, nalez];
    }
  }
  return iCizi && cizi.length > 1 ? cizi[0] : null;
}

/**
 * Řádky, kvůli kterým se průvodce zeptá na měnu částky. Každá měna se posuzuje zvlášť:
 *  vetsina – v dané měně nesedí víc než polovina řádků (malé rozdíly jen tehdy, když to nejsou poplatky),
 *  mensina – většina sedí, ale některé řádky se liší násobně: část částek je nejspíš v jiné měně. Bez řádků, u kterých
 *            rozdíl vysvětluje jiný sloupec s měnou, a bez těch, které převod stejně nezapočítá.
 * Řádky, u kterých rozdíl odpovídá kurzu mezi měnou ceny a částky, se nepočítají vůbec. Když je ve sloupci, který
 * průvodce nepřiřadil, nákupní cena, prodeje z ní nevycházejí: takové řádky jen vypíše (osamoceneNesedici).
 */
function podezreleRadky(tabulka, mapovani, { porovnane }, sloupecCeny) {
  const smery = smeryRadku(tabulka, mapovani);
  let vetsina = []; let mensina = [];
  for (const radky of poSkupinach(porovnane.filter((x) => x.mena), (x) => x.mena)) {
    const vadne = radky.filter((x) => !x.sedi && !x.vysvetleno && !x.nakupniCena);
    const nasobne = vadne.filter(lisiSeNasobne);
    if (vadne.length * 2 <= radky.length) mensina = mensina.concat(nasobne);
    else if (nasobne.length || !jenPoplatkyNeboZaokrouhleni(radky, smery)) vetsina = vetsina.concat(vadne);
  }
  if (!mensina.length) return { vetsina, mensina };
  const menaCeny = menaCenyRadku(tabulka, mapovani, sloupecCeny);
  const nezapocita = nezapocitane(tabulka, mapovani);
  return { vetsina, mensina: mensina.filter((x) => !menaCeny(x.radek, x.mena) && !nezapocita(x)) };
}

/**
 * Je částka opravdu ve zvolené měně? Když má soubor cenu za kus i částku celkem a množství × cena nevychází, bývá
 * cena v jiné měně než částka (cena v dolarech, celkem v korunách), nebo je vybraný špatný sloupec. Neptá se,
 * když měna podle názvu patří přímo k částce („Total Currency“). U měny jiné částky („Net Currency“) se ptá,
 * jen když jí odporuje cena: podle souboru je v jiné měně a částka z ní vychází, nebo ve stejné a částka násobně
 * nevychází. Ptá se i tehdy, když měnu vybral uživatel: ze dvou sloupců „Currency“ se snadno vybere ten druhý.
 * Posuzuje se každá měna zvlášť: v souboru s hromadou korunových obchodů a dvěma dolarovými by se jinak ztratilo, že
 * u těch dolarových je částka v korunách. Ptá se i tehdy, když zvolené měně odporuje jiný sloupec (viz rozporMeny)
 * nebo když se v jinak správné měně některé řádky liší násobně (viz podezreleRadky).
 * Cenu za kus, kterou průvodce nepřiřadil, hledá cenyKeKontrole. Když se žádná nenajde nebo u některé cizí měny nejde
 * porovnat ani jeden řádek, není čím měnu částky ověřit a průvodce se zeptá taky (viz neovereneMeny).
 * @returns {null | { sloupec, mena, meny: string[], radky: number[], mensina: boolean, klic, radek, mnozstvi, cena, castka, jine: Array<{ nazev, mena }>,
 *   sedi: string|null, spor: null|{ nazev, mena, kod, vNazvu: boolean, zvoleny: string|null }, velke: boolean, vsechnyVelke: boolean, stokrat: boolean,
 *   bezCeny: null|{ sloupec: string, meny: string[] } }}
 *   uCisla = u částky je v buňce napsaná jiná měna, než jaká je vybraná: { text: buňka, znacky, nabidka: sloupec, který to napraví };
 *   bezCeny = otázka bez příkladu: v souboru není cena za kus, podle které by šla měna částky ověřit (meny = které);
 *   příklad ze souboru; meny = všechny měny, u kterých částka nesedí; jine = jiné měny na stejném řádku;
 *   sedi = jediná další měna v souboru, u které částka sedí, když jí odpovídá i násobek: částky jsou nejspíš všechny v ní;
 *   spor = cena je podle sloupce `nazev` (vNazvu: podle názvu sloupce s cenou) v měně `mena` a částka = množství × cena;
 *          zvoleny = vybraný sloupec s měnou, null = jedna měna pro celý soubor;
 *   velke, vsechnyVelke = aspoň jeden, resp. každý nesedící řádek se liší násobně
 *   radky = řádky, kterých se otázka týká; mensina = v dané měně jich je menšina, ostatní sedí;
 *   stokrat = některý řádek se liší stokrát (opce, dluhopis, cena v pencích)
 */
export function otazkaNaMenu(tabulka, mapovani) {
  const { sloupce, pevne = {} } = mapovani;
  if (!sloupce.mena && !pevne.mena) return null;
  const mozne = kandidatiMeny(tabulka.hlavicka, tabulka.radky, sloupce);
  const zvolena = mozne.find((m) => m.nazev === sloupce.mena);
  const pole = poleCastky(mapovani);
  const rozporne = rozporyMenUCisel(tabulka, mapovani, pole).filter((x) => x.mena);
  if (rozporne.length) {
    // U částky je napsaná jiná měna, než jaká je vybraná. Co z toho platí, ví jen uživatel.
    const [prvni] = rozporne;
    return {
      sloupec: sloupce[pole], klic: klicMenyUCisla(mapovani), meny: [...new Set(rozporne.map((x) => x.mena))], radky: rozporne.map((x) => x.radek), radek: prvni.radek,
      uCisla: { text: prvni.text, znacky: [...new Set(rozporne.map((x) => x.znacka))], nabidka: mozne.find((m) => m.uCisla && m.druh === 'presne')?.nazev ?? null },
      mensina: false, jine: [], sedi: null, spor: null, velke: false, vsechnyVelke: false, stokrat: false,
    };
  }
  if (zvolena?.druh === 'presne') return null;
  // U každé částky je napsané, v čem je, a zvolená měna s tím souhlasí: není co ověřovat.
  if (sloupce.protihodnota && menaUKazdehoCisla(pocitaneRadky(tabulka, mapovani), tabulka.hlavicka.indexOf(sloupce.protihodnota))) return null;
  const jenRozpor = zvolena?.druh === 'castka';
  const vNazvu = menaZNazvu(tabulka, mapovani, sloupce.protihodnota);
  const spolecne = { sloupec: sloupce.protihodnota, vNazvu: null, klic: [sloupce.protihodnota, sloupce.mena ?? '', pevne.mena ?? ''].join('|') };
  const { ceny, sporne } = cenyKeKontrole(tabulka, mapovani);
  const overene = new Set(); // měny, u kterých šel aspoň jeden řádek porovnat s množstvím × cena
  for (const { sloupec, soucin } of ceny) {
    const { porovnane, meny: podleMeny } = soucin;
    for (const x of porovnane) overene.add(kodMeny(x.mena) ?? x.mena);
    const udaje = udajeOMeneCeny(tabulka, mapovani, sloupec);
    const vMeneCeny = (x) => udaje(x.radek, x.mena).some((m) => kodMeny(m.mena) === kodMeny(x.mena));
    const { vetsina, mensina } = jenRozpor
      ? { vetsina: porovnane.filter((x) => !x.sedi && !x.nakupniCena && lisiSeNasobne(x) && vMeneCeny(x)), mensina: [] }
      : podezreleRadky(tabulka, mapovani, soucin, sloupec);
    const rozpor = vetsina.length ? null : rozporMeny(porovnane, udaje, { iCizi: jenRozpor });
    if (rozpor) {
      return { ...prikladRadku(rozpor.radek), ...spolecne, meny: [rozpor.radek.mena], radky: [rozpor.radek.radek], mensina: false, jine: [], sedi: null, spor: { ...rozpor.spor, zvoleny: sloupce.mena ?? null }, velke: false, vsechnyVelke: false, stokrat: false };
    }
    const vadne = [...vetsina, ...mensina];
    if (vadne.length) {
      const meny = [...podleMeny.keys()].filter((mena) => vadne.some((x) => x.mena === mena));
      const hlavni = vadne.filter((x) => x.mena === vadne[0].mena);
      const priklad = prikladRadku(hlavni.find(lisiSeNasobne) ?? hlavni[0]);
      const { bunky } = tabulka.radky.find((r) => r.cislo === priklad.radek);
      const jine = mozne.map((m) => ({ nazev: m.nazev, mena: String(bunky[m.i] ?? '').trim() })).filter((m) => m.mena && m.mena !== priklad.mena);
      const sedici = [...podleMeny].filter(([mena, m]) => mena && !m.nesedi).map(([mena]) => mena);
      return {
        ...priklad, ...spolecne, vNazvu: vNazvu && meny.some((m) => kodMeny(m) !== kodMeny(vNazvu)) ? vNazvu : null, meny, radky: vadne.map((x) => x.radek), mensina: !vetsina.length, jine, spor: null,
        sedi: sedici.length === 1 && vadne.every((x) => jakoKurz(x.pomer, x.mena, sedici[0])) ? sedici[0] : null,
        velke: vadne.some(lisiSeNasobne), vsechnyVelke: vadne.every(lisiSeNasobne),
        stokrat: vadne.some((x) => Math.abs(Math.abs(Math.log10(x.pomer)) - 2) < TOLERANCE_SOUCINU / 2),
      };
    }
  }
  const neoverene = jenRozpor ? [] : neovereneMeny(tabulka, mapovani, overene, sporne);
  if (!neoverene.length) return null;
  // Jiný klíč než u otázky s příkladem: odpověď na jednu neplatí pro druhou.
  return {
    ...spolecne, vNazvu: vNazvu && neoverene.some((m) => kodMeny(m) !== kodMeny(vNazvu)) ? vNazvu : null, klic: `${spolecne.klic}|bez-ceny`, bezCeny: { sloupec: sloupce.mena, meny: neoverene }, meny: neoverene, radky: [], mensina: false, jine: [], sedi: null, spor: null,
    velke: false, vsechnyVelke: false, stokrat: false,
  };
}

/**
 * Pojistka k otazkaNaMenu: běžné měny ze sloupce s měnou, u kterých není v souboru nic, čím by šlo ověřit, že je
 * v nich i částka celkem. Výpis z účtu v korunách mívá u cizí akcie její měnu a částku celkem v korunách; bez ceny
 * za kus to ze souboru nejde poznat a daň pak vyjde i dvacetkrát jinak. Ptáme se proto, když je měn víc, a u cenných
 * papírů i u jediné cizí měny. Neptáme se u korun, u vzorové šablony (tam je sloupec „mena“ měna částky z definice),
 * když je cena za kus přiřazená, a když uživatel zvolil jednu měnu pro celý soubor. U krypta s jedinou měnou jen
 * tehdy, když v souboru nějaká cena je, ale částka z ní nevychází.
 * @param {Set<string>} overene měny, u kterých šlo množství × cena s částkou porovnat
 * @param {Set<string>} sporne měny, u kterých cena s částkou nesouhlasí a nejde poznat proč
 * @returns {string[]} měny, na které se zeptat (prázdné = neptat se)
 */
function neovereneMeny(tabulka, mapovani, overene, sporne) {
  const { sloupce, pevne = {}, typy = {} } = mapovani;
  if (!sloupce.mena || !sloupce.protihodnota || !sloupce.mnozstvi || sloupce.cenaZaKus || mapovani.jeSablona) return [];
  const meny = new Map();
  for (const r of pocitaneRadky(tabulka, mapovani)) {
    const o = radekJakoObjekt(tabulka.hlavicka, r.bunky);
    const typ = sloupce.typ ? typy[o[sloupce.typ]] : null;
    if (typ && !jeSmer(typ) && typ !== 'smena') continue; // u dividendy nebo odměny se částka k ničemu nepoužije
    if (sloupce.druh && o[sloupce.druh] && !prectiDruh(o[sloupce.druh])) continue;
    const mena = String(o[sloupce.mena] ?? '').trim();
    const kod = kodMeny(mena);
    if (mena && jeFiat(kod) && String(o[sloupce.protihodnota] ?? '').trim()) meny.set(kod, mena);
  }
  const neoverene = [...meny].filter(([kod]) => !overene.has(kod));
  if (!neoverene.some(([kod]) => kod !== 'CZK')) return [];
  if (meny.size === 1 && pevne.druh === 'kryptoaktivum' && !sporne.has([...meny.keys()][0])) return [];
  return neoverene.map(([, mena]) => mena);
}

/**
 * Pravidlo „otázka vždy“ (rozhodnutí majitele z 31. 12. 2026). Když se měna částky bere ze sloupce, jehož název
 * neříká, že k částce patří („Currency“, „Měna“, „Price currency“), a u obchodů je v souboru cizí měna, uživatel to
 * musí potvrdit vždy: i když cena za kus s částkou vychází a i u krypta s jedinou měnou. Hádání sloupce s cenou tak
 * může otázku jen zpřesnit, ne ji vypnout. Volá se, jen když otazkaNaMenu nic nenašla; odpověď má vlastní klíč.
 * Ptá se i u korun, když je v názvu částky jiná měna („Celkem (USD)“).
 * Neptá se u sloupce pojmenovaného podle vybrané částky (Total → „Total Currency“), u sloupce „mena“ naší šablony, když uživatel
 * zvolil jednu měnu pro celý soubor (to je jeho výslovná odpověď), u měn, které nejsou běžné (směna krypta za krypto),
 * a u řádků, kde je stejná měna napsaná přímo u částky.
 * @returns {null | { vzdy: true, klic, sloupec, zdroj, meny: string[], radek, mena, castka, mnozstvi?, cena?,
 *   overeno: boolean, bezCastky: boolean, jine: Array<{ nazev, mena }> }} overeno = na příkladu vychází množství × cena
 *   jako částka; bezCastky = sloupec s částkou není, ptáme se na měnu ceny za kus
 */
export function potvrzeniMeny(tabulka, mapovani) {
  const { sloupce, pevne = {}, typy = {} } = mapovani;
  const sloupecCastky = sloupce.protihodnota ?? sloupce.cenaZaKus;
  if (!sloupce.mena || !sloupecCastky) return null;
  const mozne = kandidatiMeny(tabulka.hlavicka, tabulka.radky, sloupce);
  const zvolena = mozne.find((m) => m.nazev === sloupce.mena);
  if (zvolena?.druh === 'presne' || (zvolena?.druh === 'castka' && jeMenaCelku(tabulka.hlavicka, sloupce.mena, sloupecCastky))) return null;
  if (!sloupce.protihodnota && zvolena?.druh === 'cena') return null; // částka se počítá z ceny a tohle je měna ceny
  if (mapovani.jeSablona && klic(sloupce.mena) === 'mena') return null;
  const cizi = (text) => { const kod = kodMeny(text); return Boolean(text) && jeFiat(kod) && kod !== 'CZK'; };
  // Měna jiné částky („Value currency“ u částky „Total“) se potvrzuje jen tam, kde je sama cizí.
  const ostatni = zvolena?.druh === 'castka' ? [] : mozne.filter((m) => m.nazev !== sloupce.mena);
  const znacka = znackySloupcu(tabulka, mapovani)[sloupce.protihodnota ? 'protihodnota' : 'cenaZaKus'];
  // „Celkem (USD)“ vedle sloupce „Měna“ s korunami: název a sloupec si odporují, i když cizí měna ve sloupci není.
  const zNazvu = menaZNazvu(tabulka, mapovani, sloupecCastky);
  const radky = [];
  for (const r of pocitaneRadky(tabulka, mapovani)) {
    const o = radekJakoObjekt(tabulka.hlavicka, r.bunky);
    const typ = sloupce.typ ? typy[o[sloupce.typ]] : null;
    if (typ && !jeSmer(typ) && typ !== 'smena') continue; // u dividendy nebo odměny se částka k ničemu nepoužije
    if (sloupce.druh && o[sloupce.druh] && !prectiDruh(o[sloupce.druh])) continue;
    if (!String(o[sloupecCastky] ?? '').trim()) continue;
    const mena = String(o[sloupce.mena] ?? '').trim();
    // Měna napsaná přímo u částky („USD 2000“, „€20,000“), která se sloupcem souhlasí, je odpověď sama o sobě.
    const uCastky = jednotkaCisla(o[sloupecCastky]);
    if (uCastky && mena && souhlasiJednotka(uCastky, mena)) continue;
    const jine = ostatni.map((m) => ({ nazev: m.nazev, mena: String(r.bunky[m.i] ?? '').trim() })).filter((m) => m.mena && m.mena !== mena);
    const jinakVNazvu = Boolean(zNazvu && mena) && kodMeny(zNazvu) !== kodMeny(mena);
    if (cizi(mena) || jine.some((m) => cizi(m.mena)) || jinakVNazvu) radky.push({ radek: r.cislo, mena, jine, vNazvu: jinakVNazvu ? zNazvu : null, castka: Math.abs(prectiCislo(o[sloupecCastky], { desetinna: znacka }) ?? 0), vlastni: cizi(mena) });
  }
  if (!radky.length) return null;
  const vlastni = radky.filter((x) => x.vlastni);
  const meny = [...new Set((vlastni.length ? vlastni : radky).map((x) => x.mena).filter(Boolean))];
  // Příklad: nejlépe řádek, na kterém jde měnu ukázat na přiřazené ceně za kus.
  const cisla = new Set((vlastni.length ? vlastni : radky).map((x) => x.radek));
  // Jen řádek, kde to vychází přímo: u pencí a u ceny v jiné měně by věta „částka je v měně ceny“ neplatila.
  const primo = (x) => cisla.has(x.radek) && !dilciMena(x.mena) && Math.abs(x.castka - x.mnozstvi * x.cena) <= TOLERANCE_SOUCINU * x.mnozstvi * x.cena;
  const overeny = sloupce.protihodnota && sloupce.cenaZaKus ? porovnejSoucin(tabulka, mapovani).porovnane.find(primo) : null;
  const priklad = radky.find((x) => x.radek === overeny?.radek) ?? vlastni[0] ?? radky[0];
  return {
    vzdy: true, klic: [sloupecCastky, sloupce.mena, pevne.mena ?? '', 'vzdy'].join('|'), sloupec: sloupecCastky, zdroj: sloupce.mena, meny, bezCastky: !sloupce.protihodnota,
    radek: priklad.radek, mena: priklad.mena, castka: priklad.castka, jine: priklad.jine, vNazvu: priklad.vNazvu,
    overeno: Boolean(overeny), ...(overeny && { mnozstvi: overeny.mnozstvi, cena: overeny.cena }),
  };
}

// „Měna částky“ nebo „Total currency“ patří k částce, i když se její sloupec jmenuje trochu jinak („Celkem“).
const CELEK = /^(total( amount)?|celkem|celkova castka|castk[ay]( celkem)?|protihodnot[ay])$/;
/** Je `mena` podle názvu měna částky celkem a `castka` ta jediná částka celkem v souboru? */
function jeMenaCelku(hlavicka, mena, castka) {
  const ceho = klic(mena).replace(/\b(men[ay]|currency|ccy)\b/g, ' ').replace(/ +/g, ' ').trim();
  return CELEK.test(ceho) && CELEK.test(klic(castka)) && hlavicka.filter((h) => CELEK.test(klic(h))).length === 1;
}

/** Otázka na měnu částky, kterou musí uživatel potvrdit: podložená čísly ze souboru (otazkaNaMenu), jinak ta, která se klade vždy. */
export const otazkaNaMenuCastky = (tabulka, mapovani) => otazkaNaMenu(tabulka, mapovani) ?? otazkaNaCastku(tabulka, mapovani) ?? potvrzeniMeny(tabulka, mapovani);

/**
 * Částka obchodu se počítá jako množství × cena, ale v souboru je i sloupec, který se jmenuje jako částka („Amount“,
 * „Net amount“) a říká něco násobně jiného. Bývá to částka v měně účtu, zatímco cena je v měně akcie, a pak neplatí,
 * že sloupec „Currency“ patří k ceně. Neptá se, když je měna určitě měnou ceny (podle názvu sloupce, nebo je u ceny
 * napsaná), a když jinou částku vysvětluje její vlastní měna („Hodnota CZK“, „Total currency“).
 * @returns {null | { jinaCastka: true, klic, sloupec, vedle: string, meny: string[], radky: number[], radek, mnozstvi, cena, hodnota, mena }}
 *   vedle = nepoužitý sloupec s částkou, hodnota = číslo z něj, sloupec = cena za kus
 */
export function otazkaNaCastku(tabulka, mapovani) {
  const { sloupce, pevne = {}, typy = {} } = mapovani;
  if (sloupce.protihodnota || !sloupce.cenaZaKus || !sloupce.mnozstvi || mapovani.jeSablona || (!sloupce.mena && !pevne.mena)) return null;
  const { hlavicka, radky } = tabulka;
  const druhMeny = kandidatiMeny(hlavicka, radky, sloupce).find((m) => m.nazev === sloupce.mena)?.druh;
  const vNazvuCeny = menaZNazvu(tabulka, mapovani, sloupce.cenaZaKus);
  if (druhMeny === 'presne' || druhMeny === 'cena') return null;
  const znacky = znackySloupcu(tabulka, mapovani);
  // Pole „hodnota“ je jen pro směny. Sloupec „Hodnota“ u nákupu a prodeje je částka jako každá jiná.
  for (const vedle of nepouziteCastky(hlavicka, radky, { ...sloupce, hodnota: null, menaHodnoty: null })) {
    const i = hlavicka.indexOf(vedle);
    const desetinna = odhadniDesetinnou(radky.map((r) => r.bunky[i])) || mapovani.desetinna || 'auto';
    const jehoMena = kandidatiMeny(hlavicka, radky, { ...sloupce, protihodnota: vedle }).find((m) => m.druh === 'presne')?.i ?? -1;
    const zNazvu = menaZNazvu(tabulka, mapovani, vedle);
    const jine = [];
    for (const r of pocitaneRadky(tabulka, mapovani)) {
      const o = radekJakoObjekt(hlavicka, r.bunky);
      const typ = sloupce.typ ? typy[o[sloupce.typ]] : null;
      if (typ && !jeSmer(typ) && typ !== 'smena') continue;
      const [mnozstvi, cena] = ['mnozstvi', 'cenaZaKus'].map((pole) => Math.abs(prectiCislo(o[sloupce[pole]], { desetinna: znacky[pole] }) ?? 0));
      const hodnota = Math.abs(prectiCislo(r.bunky[i], { desetinna }) ?? 0);
      const mena = (sloupce.mena && o[sloupce.mena]) || pevne.mena || '';
      if (hodnota > 0 && hodnota === mnozstvi && cena !== 1) { jine.length = 0; break; } // „Amount“ jsou objednané kusy, ne peníze
      if (!(mnozstvi > 0 && cena > 0 && hodnota > 0) || !mena || hodnota === cena) continue;
      if (jednotkaCisla(o[sloupce.cenaZaKus])?.kod || (vNazvuCeny && kodMeny(vNazvuCeny) === kodMeny(mena))) continue; // měna ceny je jistá
      const menaHodnoty = jednotkaCisla(r.bunky[i])?.kod || zNazvu || (r.bunky[jehoMena] ?? '').trim();
      if (menaHodnoty && kodMeny(menaHodnoty) !== kodMeny(mena)) continue;
      const pomer = (hodnota * delitel(mena)) / (mnozstvi * cena);
      if (lisiSeNasobne({ pomer }) && lisiSeNasobne({ pomer: pomer / delitel(mena) })) jine.push({ radek: r.cislo, mnozstvi, cena, hodnota, mena });
    }
    if (!jine.length) continue;
    return { jinaCastka: true, klic: [sloupce.cenaZaKus, sloupce.mena ?? '', pevne.mena ?? '', vedle, 'castka'].join('|'), sloupec: sloupce.cenaZaKus, vedle, meny: [...new Set(jine.map((x) => x.mena))], radky: jine.map((x) => x.radek), ...jine[0] };
  }
  return null;
}

/**
 * V jaké měně je poplatek, když to soubor neříká jasně: (vedle) za poplatkem je sloupec se zkratkami měn nebo mincí,
 * jehož název nic neříká („Coin“, druhá „Měna“), nebo (nazev) si název poplatku a sloupec s jeho měnou odporují.
 * (ucet) Měna u poplatku není vůbec, ale v souboru je vedle měny obchodu i jiná („Celkem CZK“), viz jinaMenaUPoplatku.
 * @returns {null | { druh: 'vedle'|'nazev'|'ucet', klic, sloupec: string, radek: number, poplatek: string, priklad: string, mena: string }}
 *   priklad = měna ze sloupce `sloupec` (z hodnoty, nebo z názvu); mena = druhá možnost (měna obchodu, nebo měna z názvu)
 */
export function otazkaNaMenuPoplatku(tabulka, mapovani) {
  const { sloupce, pevne = {}, typy = {}, rucne = {} } = mapovani;
  if (!sloupce.poplatek || mapovani.jeSablona) return null;
  const { hlavicka, radky } = tabulka;
  const najdi = (sloupec, menaRadku) => {
    for (const r of pocitaneRadky(tabulka, mapovani)) {
      const o = radekJakoObjekt(hlavicka, r.bunky);
      const poplatek = o[sloupce.poplatek]; const priklad = (o[sloupec] ?? '').trim(); const mena = menaRadku(o);
      if (!prectiCislo(poplatek) || jednotkaCisla(poplatek) || !priklad || !mena || !zaleziNaMene(sloupce.typ ? typy[o[sloupce.typ]] : null, 'poplatek')) continue;
      if (kodMeny(priklad) !== kodMeny(mena)) return { sloupec, radek: r.cislo, poplatek, priklad, mena };
    }
    return null;
  };
  if (sloupce.menaPoplatku) {
    const zNazvu = rucne.menaPoplatku ? null : menaZNazvu(tabulka, mapovani, sloupce.poplatek);
    const nalez = zNazvu && najdi(sloupce.menaPoplatku, () => zNazvu);
    return nalez ? { druh: 'nazev', klic: `${sloupce.poplatek}|${sloupce.menaPoplatku}|nazev`, ...nalez } : null;
  }
  if (pevne.menaPoplatku) return null;
  for (const { nazev } of mozneMinceZaPoplatkem(hlavicka, radky, sloupce)) {
    const nalez = najdi(nazev, (o) => (sloupce.mena && o[sloupce.mena]) || pevne.mena || '');
    if (nalez) return { druh: 'vedle', klic: `${sloupce.poplatek}|${nazev}|vedle`, ...nalez };
  }
  // Název ani jiný sloupec měnu poplatku neříká, ale v souboru je u toho obchodu i jiná měna (R-79).
  if (menaZNazvu(tabulka, mapovani, sloupce.poplatek) || soucetSPoplatky(tabulka, mapovani)?.sMenou) return null;
  // Další poplatky bez měny mají stejnou jako ten vybraný, tak otázka platí i pro ně.
  const bezMeny = [{ sloupec: sloupce.poplatek, mapovani }, ...dalsiPoplatky(tabulka, mapovani).filter((p) => p.bezMeny)];
  for (const p of bezMeny) {
    const jina = jinaMenaUPoplatku(tabulka, p.mapovani, p.sloupec, { dalsi: p.sloupec !== sloupce.poplatek });
    if (jina) return { druh: 'ucet', klic: `${sloupce.poplatek}|${jina.priklad}|${jina.sloupec}|ucet`, sloupce: bezMeny.map((x) => x.sloupec), ...jina };
  }
  return null;
}

/**
 * U obchodu s nenulovým poplatkem, který měnu nemá, je v souboru i jiná měna než měna obchodu: v názvu jiného sloupce
 * („Celkem CZK“), v názvu samotného poplatku („Fee USD/CZK“) nebo ve sloupci s měnou („Currency (Total)“).
 * @param {{ dalsi?: boolean, jenSloupec?: string }} [volby] dalsi = není to vybraný poplatek, takže o něm obecné „Fee Coin“
 *   nic jistého neříká; jenSloupec = hledat jen v tomhle sloupci (v něm stačí i mince)
 * @returns {null | { sloupec, radek, poplatek: string, priklad: string, mena: string, vNazvu: boolean, nalezy: Array }} priklad = ta jiná
 *   měna; nalezy = všechny jiné měny na tom řádku [{ sloupec, priklad, vNazvu }]
 */
function jinaMenaUPoplatku(tabulka, mapovani, poplatek, { dalsi = false, jenSloupec = null } = {}) {
  const { sloupce, pevne = {}, typy = {} } = mapovani;
  const { hlavicka, radky } = tabulka;
  const vNazvech = [];
  const veSloupcich = [];
  hlavicka.forEach((nazev, i) => {
    if (!nazev || (jenSloupec && nazev !== jenSloupec) || nazev === sloupce.aktivum || nazev === sloupce.typ || nazev === sloupce.mena || KURZ_V_NAZVU.test(klic(nazev))) return;
    const meny = menyVNazvu(nazev).map(kodMeny);
    if (nazev === poplatek ? meny.length > 1 : meny.length === 1 && radky.some((r) => prectiCislo(r.bunky[i]))) vNazvech.push({ nazev, meny });
    else if (!meny.length && jsouKodyMen(radky, i)) veSloupcich.push(nazev);
  });
  if (!vNazvech.length && !veSloupcich.length) return null;
  const mluviOJinem = (nazev) => jeMenaJinehoPoplatku(hlavicka, nazev, poplatek) || (dalsi && jeMenaNejakehoPoplatku(nazev));
  for (const r of pocitaneRadky(tabulka, mapovani)) {
    const o = radekJakoObjekt(hlavicka, r.bunky);
    const castka = o[poplatek];
    const mena = menaCislaRadku(o, mapovani, poleCastky(mapovani)).mena || pevne.mena || '';
    if (!prectiCislo(castka) || jednotkaCisla(castka) || !mena || (!jeFiat(kodMeny(mena)) && !dalsi && !jenSloupec) || !zaleziNaMene(sloupce.typ ? typy[o[sloupce.typ]] : null, 'poplatek')) continue;
    const [jina, ...ostatni] = [...vNazvech.flatMap((s) => s.meny.map((kod) => ({ sloupec: s.nazev, priklad: kod, vNazvu: true }))), ...veSloupcich.map((s) => ({ sloupec: s, priklad: kodMeny((o[s] ?? '').trim()), vNazvu: false }))]
      // Mince říká něco jen ve sloupci, který patří k jinému poplatku („Fee Coin“).
      .filter((x) => x.priklad && x.priklad !== kodMeny(mena) && ((jeFiat(x.priklad) && jeFiat(kodMeny(mena))) || x.sloupec === jenSloupec || (!x.vNazvu && mluviOJinem(x.sloupec))));
    if (jina) return { ...jina, radek: r.cislo, poplatek: castka, mena, nalezy: [jina, ...ostatni] };
  }
  return null;
}
// „Kurz USD/CZK“ nebo „CZK rate“ říká, čím se přepočítává, ne v čem je poplatek.
const KURZ_V_NAZVU = /\b(kurz\w*|rate|exchange rate|fx rate)\b/;

/* ---------- Víc sloupců s poplatky ---------- */

/** Další sloupce, ve kterých je podle názvu nenulový poplatek. Naše šablona má na poplatek jen jeden. */
function nazvyDalsichPoplatku({ hlavicka, radky }, { sloupce, jeSablona }) {
  if (!sloupce.poplatek || jeSablona) return [];
  const pouzite = new Set(Object.values(sloupce));
  return sloupcePoplatku(hlavicka, radky).filter((i) => !pouzite.has(hlavicka[i]) && radky.some((r) => prectiCislo(r.bunky[i]))).map((i) => hlavicka[i]);
}

/**
 * Sloupec s měnou dalšího poplatku: jen ten, který podle názvu patří právě k němu. Obecný sloupec („Fee Coin“ vedle
 * „Commission“ a „Service fee“) patří k vybranému poplatku. Jen když ho ten nepoužívá, protože má jiný, a bez měny
 * zbývá jediný poplatek, je jasné, ke kterému patří.
 */
function menaDalsihoPoplatku(tabulka, mapovani, sloupec) {
  const { hlavicka, radky } = tabulka;
  const vlastni = (nazev) => najdiMenuPoplatku(hlavicka, radky, nazev, null);
  const jeho = vlastni(sloupec);
  const { menaPoplatku } = mapovani.sloupce;
  if (jeho >= 0 || !menaPoplatku) return jeho;
  const obecny = najdiMenuPoplatku(hlavicka, radky, sloupec, SYNONYMA.menaPoplatku);
  const bezVlastni = () => nazvyDalsichPoplatku(tabulka, mapovani).filter((nazev) => !menaZNazvu(tabulka, mapovani, nazev) && vlastni(nazev) < 0).length;
  return obecny >= 0 && hlavicka[obecny] !== menaPoplatku && bezVlastni() === 1 ? obecny : -1;
}

/**
 * Jak číst další sloupec s poplatkem: totéž mapování, jen je místo vybraného poplatku tenhle, se svou vlastní měnou.
 * @returns {{ sloupec, mapovani, desetinna, mena: string|null, bezMeny: boolean, jakoObchod: boolean }} mena = pro celý
 *   sloupec; bezMeny = soubor neříká, v jaké měně poplatek je; jakoObchod = uživatel potvrdil, že v měně obchodu
 */
function dalsiPoplatek(tabulka, mapovani, sloupec) {
  const { hlavicka, radky } = tabulka;
  const i = hlavicka.indexOf(sloupec);
  const zNazvu = menaZNazvu(tabulka, mapovani, sloupec);
  const j = zNazvu ? -1 : menaDalsihoPoplatku(tabulka, mapovani, sloupec);
  const bezMeny = !zNazvu && j < 0;
  const odpoved = bezMeny ? mapovani.menaDalsich : null;
  // Bez vlastní měny: odpověď uživatele, jinak totéž co u vybraného poplatku, když ani ten měnu v souboru nemá.
  const vybranyBezMeny = !mapovani.sloupce.menaPoplatku && !menaZNazvu(tabulka, mapovani, mapovani.sloupce.poplatek);
  const jakoVybrany = odpoved === 'poplatek' || (!odpoved && vybranyBezMeny);
  const mena = !bezMeny ? zNazvu : jakoVybrany ? mapovani.pevne?.menaPoplatku ?? null : odpoved ? (odpoved === 'obchod' ? null : odpoved) : soucetSPoplatky(tabulka, mapovani)?.mena ?? null;
  const sloupecMeny = odpoved === 'poplatek' ? mapovani.sloupce.menaPoplatku : j >= 0 ? hlavicka[j] : null;
  return {
    sloupec, mena, bezMeny, jakoObchod: odpoved === 'obchod', desetinna: odhadniDesetinnou(radky.map((r) => r.bunky[i])) || mapovani.desetinna || 'auto',
    mapovani: { ...mapovani, sloupce: { ...mapovani.sloupce, poplatek: sloupec, menaPoplatku: sloupecMeny }, pevne: { ...mapovani.pevne, menaPoplatku: mena } },
  };
}

/** Další sloupce s poplatky, které se připočítají k tomu vybranému (viz otazkaNaVicePoplatku). */
function dalsiPoplatky(tabulka, mapovani) {
  const o = otazkaNaVicePoplatku(tabulka, mapovani);
  return o?.zvoleno === 'ano' ? o.dalsi : [];
}

/** Všechny sloupce, ze kterých se poplatek bere: vybraný a ty, které se k němu připočítají. */
function sloupceSPoplatky(tabulka, mapovani) {
  const { poplatek } = mapovani.sloupce;
  return poplatek ? [{ sloupec: poplatek, mapovani, desetinna: znackySloupcu(tabulka, mapovani).poplatek }, ...dalsiPoplatky(tabulka, mapovani)] : [];
}

/**
 * V souboru je víc sloupců s poplatky. Sečíst jdou, když není na žádném řádku víc než jeden, nebo když to dokládá součet
 * na každém řádku. Jinak to může být tentýž poplatek ve dvou měnách nebo součet ostatních, a to ví jen uživatel.
 * @returns {null | { sloupec: string, dalsi: Array, zvoleno: 'ano'|'ne'|null, duvod: 'zvlast'|'soucet'|null, soucet, radek, hodnoty: Array<{ sloupec, text }>, opacny: boolean }}
 *   dalsi viz dalsiPoplatek; duvod = proč to jde poznat ze souboru; hodnoty = příklad řádku s víc poplatky,
 *   opacny = na tom řádku má jeden z nich opačné znaménko
 */
export const otazkaNaVicePoplatku = (tabulka, mapovani) => jednou(viceUTabulky, tabulka, mapovani, zjistiVicePoplatku);
const viceUTabulky = new WeakMap();

/** Průvodce se na totéž ptá při každé kontrole. Pro stejný soubor a stejné mapování stačí spočítat to jednou. */
function jednou(pamet, tabulka, mapovani, spocti) {
  const klicMapovani = JSON.stringify(mapovani);
  if (pamet.get(tabulka)?.klicMapovani !== klicMapovani) pamet.set(tabulka, { klicMapovani, vysledek: spocti(tabulka, mapovani) });
  return pamet.get(tabulka).vysledek;
}

function zjistiVicePoplatku(tabulka, mapovani) {
  const nazvy = nazvyDalsichPoplatku(tabulka, mapovani);
  if (!nazvy.length) return null;
  const { poplatek } = mapovani.sloupce;
  const indexy = [poplatek, ...nazvy].map((nazev) => ({ sloupec: nazev, i: tabulka.hlavicka.indexOf(nazev) }));
  const vyplnene = (r) => indexy.filter(({ i }) => prectiCislo(r.bunky[i])).map(({ sloupec, i }) => ({ sloupec, text: r.bunky[i].trim() }));
  const vic = pocitaneRadky(tabulka, mapovani).find((r) => vyplnene(r).length > 1);
  const soucet = soucetSPoplatky(tabulka, mapovani);
  // Záporný poplatek vedle kladného může být vrácený. Sčítáme bez znamének, tak na to průvodce upozorní.
  const opacny = soucet ? null : pocitaneRadky(tabulka, mapovani).find((r) => new Set(vyplnene(r).map((h) => prectiCislo(h.text) > 0)).size > 1);
  const duvod = soucet ? 'soucet' : vic ? null : 'zvlast';
  return {
    sloupec: poplatek, dalsi: nazvy.map((nazev) => dalsiPoplatek(tabulka, mapovani, nazev)), duvod, soucet,
    zvoleno: mapovani.sectiPoplatky || (duvod ? 'ano' : null), radek: (opacny ?? vic)?.cislo ?? null, hodnoty: vic ? vyplnene(opacny ?? vic) : [], opacny: Boolean(opacny),
  };
}

/**
 * V jaké měně jsou další poplatky, u kterých to soubor neříká, i když je v něm i jiná měna než měna obchodu.
 * U vybraného poplatku se na to ptá otazkaNaMenuPoplatku; když měnu v souboru nemá ani ten, platí odpověď pro všechny.
 * Ptá se i u obchodu v pencích: poplatek bývá v librách, ale i v pencích, a z ničeho to poznat nejde.
 * @returns {null | { sloupec, sloupce: string[], radek, poplatek, priklad, mena, vNazvu, pence: boolean, vybrany: null|{ sloupec, mena }, moznosti: string[] }}
 *   moznosti = co jde odpovědět: kód měny, 'poplatek' (stejně jako vybraný poplatek, podle jeho sloupce) nebo 'obchod'
 */
export function otazkaNaMenuDalsich(tabulka, mapovani) {
  const { sloupce } = mapovani;
  const bezMeny = dalsiPoplatky(tabulka, mapovani).filter((p) => p.bezMeny);
  if (!bezMeny.length || soucetSPoplatky(tabulka, mapovani)?.sMenou || !(sloupce.menaPoplatku || menaZNazvu(tabulka, mapovani, sloupce.poplatek))) return null;
  for (const p of bezMeny) {
    const vlastni = { ...p.mapovani, sloupce: { ...p.mapovani.sloupce, menaPoplatku: null }, pevne: { ...p.mapovani.pevne, menaPoplatku: null } };
    const uVybraneho = sloupce.menaPoplatku ? jinaMenaUPoplatku(tabulka, vlastni, p.sloupec, { jenSloupec: sloupce.menaPoplatku }) : null;
    const jina = jinaMenaUPoplatku(tabulka, vlastni, p.sloupec, { dalsi: true }) ?? uVybraneho ?? penceUPoplatku(tabulka, vlastni, p.sloupec);
    if (!jina) continue;
    return {
      ...jina, sloupce: bezMeny.map((x) => x.sloupec), pence: Boolean(jina.pence), vybrany: uVybraneho ? { sloupec: sloupce.poplatek, mena: sloupce.menaPoplatku } : null,
      // U obchodu v pencích může být poplatek vždycky i v librách.
      moznosti: [...new Set([...(jina.nalezy ?? [jina]).filter((x) => x.sloupec !== sloupce.menaPoplatku).map((x) => x.priklad), ...(dilciMena(jina.mena) ? [kodMeny(jina.mena)] : []), ...(uVybraneho ? ['poplatek'] : []), 'obchod'])],
    };
  }
  return null;
}

/** Obchod v pencích s poplatkem bez měny, ve stejném tvaru jako jinaMenaUPoplatku. */
function penceUPoplatku(tabulka, mapovani, poplatek) {
  const { sloupce, pevne = {}, typy = {} } = mapovani;
  for (const r of pocitaneRadky(tabulka, mapovani)) {
    const o = radekJakoObjekt(tabulka.hlavicka, r.bunky);
    const mena = (sloupce.mena && o[sloupce.mena]) || pevne.mena;
    if (!dilciMena(mena) || !prectiCislo(o[poplatek]) || jednotkaCisla(o[poplatek]) || !zaleziNaMene(sloupce.typ ? typy[o[sloupce.typ]] : null, 'poplatek')) continue;
    return { sloupec: null, priklad: kodMeny(mena), vNazvu: false, radek: r.cislo, poplatek: o[poplatek], mena, pence: true };
  }
  return null;
}

/**
 * Dokládá soubor, že se poplatky sčítají, a v jaké jsou měně? Hledá částku a celkem ve stejné měně, mezi kterými je
 * rozdíl přesně o všechny poplatky, a to na každém řádku, kde nějaký je („Celkem CZK“ = „Hodnota CZK“ + AutoFX + poplatky).
 * @returns {null | { mena: string|null, sMenou: boolean, celkem: string, castka: string }} mena = měna poplatků bez vlastní
 *   měny, když je jiná než měna obchodu; sMenou = víme, v jaké měně poplatky jsou
 */
const soucetSPoplatky = (tabulka, mapovani) => jednou(souctyUTabulky, tabulka, mapovani, zjistiSoucetSPoplatky);
const souctyUTabulky = new WeakMap();

function zjistiSoucetSPoplatky(tabulka, mapovani) {
  const { sloupce, pevne = {} } = mapovani;
  const { hlavicka, radky } = tabulka;
  if (!sloupce.poplatek || mapovani.jeSablona) return null;
  const znacka = (i) => odhadniDesetinnou(radky.map((r) => r.bunky[i])) || mapovani.desetinna || 'auto';
  const sloupec = (nazev) => { const i = hlavicka.indexOf(nazev); return { nazev, i, desetinna: znacka(i) }; };
  const cislo = (r, s) => Math.abs(prectiCislo(r.bunky[s.i], { desetinna: s.desetinna }) || 0);
  const poplatky = [sloupce.poplatek, ...nazvyDalsichPoplatku(tabulka, mapovani)].map((nazev) => ({ ...sloupec(nazev), mena: menaZNazvu(tabulka, mapovani, nazev), jMeny: najdiMenuPoplatku(hlavicka, radky, nazev, SYNONYMA.menaPoplatku) }));
  const sPoplatkem = pocitaneRadky(tabulka, mapovani).map((r) => ({ r, soucet: poplatky.reduce((a, p) => a + cislo(r, p), 0) })).filter((x) => x.soucet > 0);
  if (!sPoplatkem.some((x) => x.soucet > NEJMENSI_DUKAZ)) return null;
  const castky = nepouziteCastky(hlavicka, radky, {}).filter((nazev) => nazev !== sloupce.mnozstvi).map((nazev) => ({
    ...sloupec(nazev), mena: menaZNazvu(tabulka, mapovani, nazev),
    jMeny: kandidatiMeny(hlavicka, radky, { ...sloupce, protihodnota: nazev }).find((m) => m.druh === 'presne')?.i ?? (nazev === sloupce.protihodnota ? hlavicka.indexOf(sloupce.mena) : -1),
  }));
  const menaRadku = (r, s) => s.mena || (s.jMeny >= 0 ? kodMeny((r.bunky[s.jMeny] ?? '').trim()) : null) || (s.nazev === sloupce.protihodnota && pevne.mena ? kodMeny(pevne.mena) : null);
  const jeCelkem = (s) => /\b(celk\w*|total|net)\b/.test(klic(s.nazev)); // jen kvůli pořadí ve větě „Celkem“ se od „Hodnota“ liší…
  for (const celkem of [...castky].sort((a, b) => jeCelkem(b) - jeCelkem(a))) {
    for (const castka of castky) {
      if (castka === celkem) continue;
      const meny = new Set();
      const vychazi = sPoplatkem.every(({ r, soucet }) => {
        const [c, h] = [cislo(r, celkem), cislo(r, castka)];
        const mena = menaRadku(r, celkem);
        if (!c || !h || mena !== menaRadku(r, castka) || Math.abs(Math.abs(c - h) - soucet) > ZAOKROUHLENI * (poplatky.length + 2)) return false;
        meny.add(mena);
        return poplatky.every((p) => { const jeho = menaRadku(r, p); return !jeho || !mena || jeho === mena || !cislo(r, p); });
      });
      if (!vychazi) continue;
      const [mena] = meny.size === 1 ? meny : [null];
      const iObchodu = hlavicka.indexOf(sloupce.mena);
      const jakoObchod = Boolean(mena) && sPoplatkem.every(({ r }) => (iObchodu >= 0 ? kodMeny((r.bunky[iObchodu] ?? '').trim()) : pevne.mena ? kodMeny(pevne.mena) : null) === mena);
      return { mena: mena && !jakoObchod ? mena : null, sMenou: Boolean(mena), celkem: celkem.nazev, castka: castka.nazev };
    }
  }
  return null;
}
const ZAOKROUHLENI = 0.0051; // každé číslo na řádku je zaokrouhlené na haléře
const NEJMENSI_DUKAZ = 0.1; // menší poplatek by v zaokrouhlení nic nedokazoval

/** Zapíše odpověď na otazkaNaMenuPoplatku: 'sloupec' = platí měna z nabízeného sloupce, 'jinak' = ta druhá možnost. */
export function odpovezMenuPoplatku(tabulka, mapovani, odpoved) {
  const o = otazkaNaMenuPoplatku(tabulka, mapovani);
  if (!o) return;
  mapovani.menaPoplatkuPotvrzena = o.druh !== 'nazev' && odpoved === 'jinak' ? o.klic : null;
  if (o.druh === 'ucet') {
    if (odpoved === 'sloupec') { mapovani.pevne.menaPoplatku = o.priklad; mapovani.rucne = { ...mapovani.rucne, menaPoplatku: true }; }
    return;
  }
  if (odpoved === 'sloupec') zmenSloupec(tabulka, mapovani, 'menaPoplatku', o.sloupec);
  else if (odpoved === 'jinak' && o.druh === 'nazev') {
    zmenSloupec(tabulka, mapovani, 'menaPoplatku', null);
    mapovani.pevne.menaPoplatku = o.mena;
  }
}

// „Amount“ nebo „Částka“ bývají peníze, i když v souboru jiný sloupec s množstvím není.
const KUSY_NEBO_PENIZE = /^(amount|castka|change|value|objem|volume|vol)$/;
/**
 * U cenných papírů bez ceny a bez částky: je ve sloupci „Amount“ opravdu počet kusů? Kdo sloupec vybral sám, toho se neptáme.
 * @returns {null | { sloupec: string, radek: number, text: string }} příklad ze souboru
 */
export function otazkaNaKusy(tabulka, mapovani) {
  const { sloupce, pevne = {}, typy = {}, rucne = {} } = mapovani;
  if (!sloupce.mnozstvi || sloupce.protihodnota || sloupce.cenaZaKus || rucne.mnozstvi || mapovani.jeSablona || !KUSY_NEBO_PENIZE.test(klic(sloupce.mnozstvi))) return null;
  for (const r of pocitaneRadky(tabulka, mapovani)) {
    const o = radekJakoObjekt(tabulka.hlavicka, r.bunky);
    const druh = sloupce.druh ? prectiDruh(o[sloupce.druh]) : pevne.druh;
    if (druh === 'cenny-papir' && jeSmer(sloupce.typ ? typy[o[sloupce.typ]] : 'nakup') && prectiCislo(o[sloupce.mnozstvi])) return { sloupec: sloupce.mnozstvi, radek: r.cislo, text: o[sloupce.mnozstvi] };
  }
  return null;
}

/** Cena za kus, kterou průvodce nepřiřadil: sloupec, podle kterého množství × cena nejčastěji vychází, i s porovnáním. */
function odhadCeny(tabulka, mapovani) {
  return cenyKeKontrole(tabulka, mapovani).ceny.map(({ sloupec, soucin }) => ({ sloupec, ...soucin }))
    .filter((x) => x.nesedi.length < x.porovnano).sort((a, b) => a.nesedi.length / a.porovnano - b.nesedi.length / b.porovnano)[0] ?? null;
}

/**
 * Řádky s cenou v jiné měně než částka, u kterých nejde ověřit, jestli částka patří k provedenému množství, nebo
 * k celému pokynu. Když průvodce cenu nepřiřadil, převod takové řádky nepozná, proto jsou tu i ty podezřelé.
 */
function neovereneCastky(tabulka, mapovani) {
  const soucin = mapovani.sloupce.cenaZaKus ? porovnejSoucin(tabulka, mapovani) : odhadCeny(tabulka, mapovani);
  if (!soucin) return [];
  const { zaCely, nejiste } = castkyZaCelyPokyn(tabulka, mapovani, soucin);
  return mapovani.sloupce.cenaZaKus ? nejiste : [...nejiste, ...zaCely.keys()].sort((a, b) => a - b);
}

/**
 * Řádky, u kterých množství × cena nevychází jako částka a otázka na měnu je neřeší. Řádky, které mají v jiném sloupci
 * jinou měnu než částka, se vynechají: tam je rozdíl vysvětlený. U ceny, kterou průvodce nepřiřadil, jen ty, které se
 * liší násobně.
 * @returns {{ sloupec: string|null, radky: Array }} sloupec s cenou, když není přiřazený
 */
function osamoceneNesedici(tabulka, mapovani) {
  const { sloupce } = mapovani;
  const odhad = sloupce.cenaZaKus ? null : odhadCeny(tabulka, mapovani);
  const nesedi = sloupce.cenaZaKus ? porovnejSoucin(tabulka, mapovani).nesedi : (odhad?.nesedi ?? []).filter(lisiSeNasobne);
  if (!nesedi.length) return { sloupec: null, radky: [] };
  const resi = new Set(otazkaNaMenu(tabulka, mapovani)?.radky);
  const mozne = kandidatiMeny(tabulka.hlavicka, tabulka.radky, sloupce).filter((m) => m.nazev !== sloupce.mena);
  const bunky = new Map(tabulka.radky.map((r) => [r.cislo, r.bunky]));
  return {
    sloupec: odhad?.sloupec ?? null,
    radky: nesedi.filter((x) => !resi.has(x.radek) && !x.vysvetleno && !mozne.some((m) => { const jina = String(bunky.get(x.radek)[m.i] ?? '').trim(); return jina && jina !== x.mena; })),
  };
}

/** Příklad měny v pencích a podobně u řádku s poplatkem, který vlastní měnu nemá: je poplatek v pencích, nebo v librách? */
function penceBezMenyPoplatku(tabulka, mapovani) {
  const { sloupce, pevne = {} } = mapovani;
  const seznam = sloupceSPoplatky(tabulka, mapovani);
  for (const r of seznam.length ? pocitaneRadky(tabulka, mapovani) : []) {
    const o = radekJakoObjekt(tabulka.hlavicka, r.bunky);
    const mena = (sloupce.mena && o[sloupce.mena]) || pevne.mena;
    if (dilciMena(mena) && seznam.some((p) => !p.jakoObchod && prectiCislo(o[p.sloupec]) && !menaPoplatkuRadku(o, p.mapovani, mena) && !jednotkaCisla(o[p.sloupec]))) return mena;
  }
  return null;
}

/** Příklad vyplněné hodnoty ze sloupce jako „Canceled At“ (viz STAV_VYPLNENO), nebo ''. */
export function prikladStorna(tabulka, mapovani) {
  const stavy = mapovani.stavy ?? {};
  const i = tabulka.hlavicka.indexOf(mapovani.sloupce.stav);
  return tabulka.radky.map((r) => (r.bunky[i] ?? '').trim()).find((h) => klicStavu(h, stavy) === STAV_VYPLNENO) ?? '';
}

/** Vyplněné zrušení ve sloupci, který se nikde nepoužil, u řádků, které se počítají: [{ nazev, radky: čísla řádků }]. */
function nepouziteStorno(tabulka, mapovani) {
  const pouzite = new Set(Object.values(mapovani.sloupce));
  const pocitane = new Set(pocitaneRadky(tabulka, mapovani));
  return sloupceStorna(tabulka.hlavicka, tabulka.radky).filter((s) => !pouzite.has(s.nazev))
    .map((s) => ({ nazev: s.nazev, radky: s.radky.map((r) => tabulka.radky[r]).filter((r) => pocitane.has(r)).map((r) => r.cislo) })).filter((s) => s.radky.length);
}

/** „Na řádku 4“ nebo „Na řádcích 4, 6, 8 a dalších“. */
export const naRadcich = (radky) => (radky.length === 1 ? `Na řádku ${radky[0]}` : `Na řádcích ${radky.slice(0, 3).join(', ')}${radky.length > 3 ? ' a dalších' : ''}`);

/** Počítané řádky, kde u množství je napsaná jiná mince (nebo peníze), než jaké je aktivum: [{ radek, text, aktivum }]. */
function rozporyMnozstvi(tabulka, mapovani) {
  const { sloupce, pevne = {}, typy = {} } = mapovani;
  if (!sloupce.aktivum || !maTextUCisel(tabulka, sloupce.mnozstvi)) return [];
  return pocitaneRadky(tabulka, mapovani).flatMap((r) => {
    const o = radekJakoObjekt(tabulka.hlavicka, r.bunky);
    const typ = sloupce.typ ? typy[o[sloupce.typ]] : null;
    if (typ === 'preskocit' || typ === 'dividenda') return [];
    const { rozpor } = aktivumZMnozstvi(o[sloupce.aktivum], o[sloupce.mnozstvi], sloupce.druh ? prectiDruh(o[sloupce.druh]) : pevne.druh);
    return rozpor ? [{ radek: r.cislo, text: rozpor.text, aktivum: o[sloupce.aktivum] }] : [];
  });
}

/** Věci, které má uživatel v průvodci vědět, ale načtení nebrání (texty pro uživatele). */
export function poznamkyMapovani(mapovani, tabulka = null) {
  const poznamky = [];
  if (tabulka) {
    const { hlavicka, radky } = tabulka;
    const vynecha = radky.length - pocitaneRadky(tabulka, mapovani).length;
    if (vynecha) poznamky.push(`Podle sloupce „${mapovani.sloupce.stav}“ se ${vynecha === 1 ? '1 řádek neprovedl' : `${vynecha} řádků neprovedlo`}. Nezapočítáme ${vynecha === 1 ? 'ho' : 'je'}, uvidíš ${vynecha === 1 ? 'ho' : 'je'} mezi vynechanými.`);
    for (const s of nepouziteStorno(tabulka, mapovani)) {
      poznamky.push(`Sloupec „${s.nazev}“ je vyplněný i u řádků, které počítáme (${s.radky.length === 1 ? 'řádek' : 'řádky'} ${s.radky.slice(0, 3).join(', ')}${s.radky.length > 3 ? ' a další' : ''}). Jestli se ty obchody neprovedly, vyber ho u pole Stav pokynu, nebo ty řádky ze souboru smaž.`);
    }
    const nesedi = osamoceneNesedici(tabulka, mapovani);
    if (nesedi.radky.length) {
      poznamky.push(`${naRadcich(nesedi.radky.map((x) => x.radek))} nevychází množství × ${nesedi.sloupec ? `„${nesedi.sloupec}“` : 'cena'} jako částka ve sloupci „${mapovani.sloupce.protihodnota}“. `
        + `${nesedi.radky.some(lisiSeNasobne) ? '' : 'Rozdíl je malý, nejspíš je to poplatek nebo zaokrouhlení. '}Zkontroluj, jestli je částka správně a ve stejné měně jako cena.`);
    }
    const neoverene = neovereneCastky(tabulka, mapovani);
    if (neoverene.length) poznamky.push(`${naRadcich(neoverene)} nejde ověřit, jestli je částka jen za provedené množství („${mapovani.sloupce.mnozstvi}“), nebo za celý pokyn. Zkontroluj ji na výpisu.`);
    const bezCastky = bezCastkyVJineMene(tabulka, mapovani);
    if (bezCastky.size) {
      const [{ nazev, mena, zvolena }] = bezCastky.values();
      poznamky.push(`${naRadcich([...bezCastky.keys()])} chybí částka a cena za kus je podle sloupce „${nazev}“ v ${mena}, ne v ${zvolena}. ${bezCastky.size === 1 ? 'Ten řádek' : 'Ty řádky'} nezapočítáme. Aby se ${bezCastky.size === 1 ? 'započítal' : 'započítaly'}, doplň do souboru částku v ${zvolena}.`);
    }
    const jineAktivum = rozporyMnozstvi(tabulka, mapovani);
    if (jineAktivum.length) {
      const [{ text, aktivum }] = jineAktivum;
      poznamky.push(`${naRadcich(jineAktivum.map((x) => x.radek))} je u množství napsané „${text}“, ale aktivum je „${aktivum}“. ${jineAktivum.length === 1 ? 'Ten řádek' : 'Ty řádky'} nezapočítáme. Zkontroluj, jestli je vybraný správný sloupec s množstvím a s aktivem.`);
    }
    const iMena = mapovani.sloupce.mena ? hlavicka.indexOf(mapovani.sloupce.mena) : -1;
    const dilci = [...new Set([mapovani.pevne?.mena, ...(iMena >= 0 ? radky.map((r) => (r.bunky[iMena] ?? '').trim()) : [])])].filter((m) => dilciMena(m));
    const vCele = [...castkyVCeleJednotce(tabulka, mapovani).values()];
    for (const m of dilci) {
      const { kod } = dilciMena(m);
      poznamky.push(vCele.includes(m)
        ? `„${m}“ je setina měny ${kod}. Cenu v ní dělíme stem. Kde množství × cena ÷ 100 vychází jako částka, částka už je v ${kod}, tu nedělíme.`
        : `„${m}“ je setina měny ${kod}. Částky v ní dělíme stem.`);
    }
    const { duvod, zvoleno, dalsi = [], soucet } = otazkaNaVicePoplatku(tabulka, mapovani) ?? {};
    const vyjmenuj = (nazvy) => nazvy.map((n) => `„${n}“`).join(', ');
    if (zvoleno === 'ne') poznamky.push(`Poplatky ze sloupce ${vyjmenuj(dalsi.map((p) => p.sloupec))} podle tvé volby nepočítáme, jen „${mapovani.sloupce.poplatek}“.`);
    const doklad = duvod === 'soucet' ? soucet : soucetSPoplatky(tabulka, mapovani);
    const zeSouctu = doklad?.mena && [...(mapovani.pevne.menaPoplatku === doklad.mena && !mapovani.rucne?.menaPoplatku && !menaZNazvu(tabulka, mapovani, mapovani.sloupce.poplatek) ? [mapovani.sloupce.poplatek] : []), ...dalsi.filter((p) => p.bezMeny && p.mena === doklad.mena).map((p) => p.sloupec)];
    if (zeSouctu?.length) poznamky.push(`Poplatek ze sloupce ${vyjmenuj(zeSouctu)} bereme v ${doklad.mena}: „${doklad.celkem}“ se od „${doklad.castka}“ liší přesně o poplatky.`);
    if (mapovani.jeSablona && mapovani.sloupce.poplatek) {
      const navic = sloupcePoplatku(hlavicka, radky).filter((i) => !Object.values(mapovani.sloupce).includes(hlavicka[i]) && radky.some((r) => prectiCislo(r.bunky[i]))).map((i) => hlavicka[i]);
      if (navic.length) poznamky.push(`Poplatky jsou i ve sloupci ${vyjmenuj(navic)}. Vzorová šablona má jen jeden, takže odečteme jen „${mapovani.sloupce.poplatek}“. Aby se počítaly všechny, sečti je v souboru do něj.`);
    }
  }
  return [...poznamky, ...['mena', 'menaPoplatku', 'menaHodnoty'].map((pole) => prectiMenu(mapovani.pevne?.[pole] ?? '')).filter((kod) => KRYPTO_MENY.includes(kod))
    .map((kod) => `„${kod}“ bereme jako kryptoaktivum, ne jako běžnou měnu. Nákup nebo prodej za ně počítáme jako směnu.`)];
}

/**
 * Co v mapování ještě chybí, aby šel soubor převést (texty pro uživatele).
 * @param {object} mapovani
 * @param {object} [tabulka] – když je, zkontrolují se i čísla a data, která jdou číst dvěma způsoby
 */
export function chybyMapovani(mapovani, tabulka = null) {
  const pozice = tabulka ? poziceNaRadku(tabulka, mapovani) : null;
  if (pozice) return [duvodPozic(pozice)]; // cokoli dalšího by jen vedlo ke špatnému výsledku
  const chyby = [];
  const mozne = tabulka ? otazkaNaPozice(tabulka, mapovani) : null;
  if (mozne && mapovani.jedenObchod !== mozne.klic) chyby.push(`Na řádku ${mozne.radek} je ${mozne.sloupce.map((s, i) => `ve sloupci „${s}“ „${mozne.hodnoty[i]}“`).join(' a ')}. Není to nákup a prodej na jednom řádku? Odpověz u otázky nad výběrem sloupců.`);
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
    const mozne = tabulka ? kandidatiMeny(tabulka.hlavicka, tabulka.radky, mapovani.sloupce) : [];
    const uCisla = mozne.find((m) => m.uCisla);
    chyby.push(mozne.length > 1
      ? `V souboru je víc sloupců s měnou: ${mozne.map((m) => `„${m.nazev}“`).join(', ')}. Vyber u pole Měna protihodnoty ten, ve kterém je měna částky „${mapovani.sloupce.protihodnota ?? mapovani.sloupce.cenaZaKus}“.${uCisla ? ` „${uCisla.nazev}“ je měna napsaná v buňce přímo za číslem nebo před ním.` : ''}`
      : 'Vyber sloupec s měnou protihodnoty, nebo jednu měnu pro celý soubor.');
  }
  const mena = tabulka ? otazkaNaMenuCastky(tabulka, mapovani) : null;
  if (mena && mapovani.menaPotvrzena !== mena.klic) {
    chyby.push(mena.jinaCastka
      ? `${naRadcich(mena.radky)} je ve sloupci „${mena.vedle}“ něco jiného než množství × cena. Ověř u pole Měna protihodnoty, jestli je cena opravdu v měně ${mena.meny.join(', ')}.`
      : mena.vzdy
      ? `Potvrď u pole Měna protihodnoty, že je ${mena.sloupec === mapovani.sloupce.protihodnota ? 'částka' : 'cena'} ve sloupci „${mena.sloupec}“ opravdu v měně ${mena.meny.join(', ')}. U výpisu s cizí měnou se ptáme vždy.`
      : mena.uCisla
      ? `${naRadcich(mena.radky)} je ve sloupci „${mena.sloupec}“ napsané „${mena.uCisla.text}“, ale zvolená měna je ${mena.meny.join(', ')}. Vyber u pole Měna protihodnoty, co platí.`
      : mena.bezCeny
      ? `Ve sloupci „${mena.bezCeny.sloupec}“ je ${mena.meny.length > 1 ? `víc měn (${mena.meny.join(', ')})` : `měna ${mena.meny[0]}`} a v souboru není cena za kus, podle které by šlo ověřit, že je v ${mena.meny.length > 1 ? 'nich' : 'ní'} i částka „${mena.sloupec}“. Potvrď to u pole Měna protihodnoty.`
      : mena.spor?.zvoleny && !mena.spor.vNazvu
      ? `V souboru jsou u stejných řádků dvě měny (${mena.meny.join(', ')} a ${mena.spor.mena}). Ověř u pole Měna protihodnoty, ve které je částka „${mena.sloupec}“.`
      : mena.spor
      ? `Částka ve sloupci „${mena.sloupec}“ vypadá, že není v měně ${mena.meny.join(', ')}. Ověř u pole Měna protihodnoty.`
      : `Částka ve sloupci „${mena.sloupec}“ ${mena.mensina ? `${naRadcich(mena.radky).toLowerCase()} ` : ''}nevychází jako množství × cena. Ověř u pole Měna protihodnoty, jestli je opravdu v měně ${mena.meny.join(', ')}.`);
  }
  const kusy = tabulka ? otazkaNaKusy(tabulka, mapovani) : null;
  if (kusy && mapovani.kusyPotvrzeny !== kusy.sloupec) chyby.push(`Ve sloupci „${kusy.sloupec}“ můžou být peníze, ne počet kusů. Odpověz u pole ${POLE.mnozstvi.nazev}.`);
  const poplatku = tabulka ? otazkaNaMenuPoplatku(tabulka, mapovani) : null;
  if (poplatku && mapovani.menaPoplatkuPotvrzena !== poplatku.klic) chyby.push(`Nejde poznat, jestli je poplatek v měně ${poplatku.priklad}, nebo ${poplatku.mena}. Vyber to u pole ${POLE.menaPoplatku.nazev}.`);
  const vice = tabulka ? otazkaNaVicePoplatku(tabulka, mapovani) : null;
  if (vice && !vice.zvoleno) chyby.push(`Poplatky jsou i ve sloupci ${vice.dalsi.map((p) => `„${p.sloupec}“`).join(', ')}. Vyber u pole ${POLE.poplatek.nazev}, jestli je máme sečíst.`);
  const dalsich = tabulka ? otazkaNaMenuDalsich(tabulka, mapovani) : null;
  const bezOdpovedi = dalsich && !dalsich.moznosti.includes(mapovani.menaDalsich);
  if (bezOdpovedi) {
    const kde = `je poplatek ve sloupci ${dalsich.sloupce.map((x) => `„${x}“`).join(', ')}`;
    chyby.push(`Nejde poznat, ${dalsich.moznosti.length > 2 ? `v jaké měně ${kde}` : `jestli ${kde} v měně ${dalsich.priklad}, nebo ${dalsich.mena}`}. Vyber to u pole ${POLE.poplatek.nazev}.`);
  }
  for (const [pole, m] of [['poplatek', mapovani], ...(tabulka ? dalsiPoplatky(tabulka, mapovani).map((p) => ['poplatek', p.mapovani]) : []), ['hodnota', mapovani]]) {
    const [jina, ...dalsi] = tabulka ? rozporyMenUCisel(tabulka, m, pole) : [];
    if (jina) chyby.push(`${naRadcich([jina, ...dalsi].map((x) => x.radek))} je ve sloupci „${m.sloupce[pole]}“ napsané „${jina.text}“, ale počítali bychom to jako ${jina.mena || 'neznámou měnu'}. Vyber u pole ${POLE[VOLBA_MENY[pole]].nazev} správnou měnu, nebo to v souboru oprav.`);
  }
  const pence = tabulka && !bezOdpovedi ? penceBezMenyPoplatku(tabulka, mapovani) : null;
  if (pence) chyby.push(`Částky jsou v „${pence}“, což je setina měny ${dilciMena(pence).kod}. Vyber, v jaké měně je poplatek.`);
  for (const pole of ['mena', 'menaPoplatku', 'menaHodnoty']) {
    const kod = mapovani.pevne[pole];
    // Poplatek bývá i v minci, se kterou se v souboru obchoduje („Fee SHIB“), nebo ji u krypta říká název sloupce.
    const vSouboru = () => pole === 'menaPoplatku' && tabulka && ((kod === mapovani.zNazvu?.menaPoplatku && mapovani.pevne.druh === 'kryptoaktivum') || hodnotySloupce(tabulka.hlavicka, tabulka.radky, mapovani.sloupce.aktivum).some((a) => normalizujKod(a) === normalizujKod(kod)));
    if (kod && !jeFiat(kodMeny(kod)) && !KRYPTO_MENY.includes(prectiMenu(kod)) && !vSouboru()) chyby.push(`Měnu „${kod}“ neznáme. Vyber ji ze seznamu, například CZK nebo EUR.`);
  }
  if (!mapovani.sloupce.druh && !mapovani.pevne.druh) chyby.push('Vyber, jestli jsou v souboru kryptoaktiva, nebo cenné papíry. Každý druh má vlastní limit.');
  const bezTypu = Object.entries(mapovani.typy).filter(([, t]) => !t).map(([h]) => h);
  if (bezTypu.length) chyby.push(`Urči, co znamená: ${bezTypu.map((h) => `„${h}“`).join(', ')}.`);
  const bezStavu = Object.entries(mapovani.stavy ?? {}).filter(([, t]) => !t).map(([h]) => (h === STAV_VYPLNENO ? 'vyplněné pole' : h ? `„${h}“` : 'prázdné pole'));
  if (bezStavu.length) chyby.push(`Urči, jestli se obchod provedl, když je ve sloupci „${mapovani.sloupce.stav}“: ${bezStavu.join(', ')}.`);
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

/** Je v souboru nákup i prodej na jednom řádku? Naše šablona takové rozložení nemá, tam se to nehledá. */
export function poziceNaRadku(tabulka, mapovani) {
  const pozice = mapovani.jeSablona ? null : najdiPozice(tabulka);
  return pozice?.nejiste ? null : pozice;
}
const hotovePozice = new WeakMap(); // průvodce se ptá po každé změně, soubor je ale pořád stejný
function najdiPozice(tabulka) {
  if (!hotovePozice.has(tabulka)) {
    const pozice = uzavrenePozice(tabulka);
    hotovePozice.set(tabulka, pozice && !pozice.nejiste ? pozice : kusyVTextu(tabulka) ?? pozice);
  }
  return hotovePozice.get(tabulka);
}

/**
 * Nejde z názvů sloupců poznat, jestli není na řádku nákup i prodej (viz moznePozice)? Průvodce se zeptá.
 * @returns {null | { klic: string, sloupce: string[], radek: number, hodnoty: string[] }}
 */
export function otazkaNaPozice(tabulka, mapovani) {
  if (mapovani.jeSablona || poziceNaRadku(tabulka, mapovani)) return null;
  const p = moznePozice(tabulka, mapovani.sloupce.datum, najdiPozice(tabulka));
  return p && { klic: p.sloupce.join('|'), ...p };
}

/** Pohyby peněz bez akcie nebo kryptoměny: proč je nástroj vynechá. */
const PENIZE_BEZ_TITULU = {
  poplatek: 'Poplatek v penězích bez akcie nebo kryptoměny. Do daně z prodeje ho nástroj nepočítá.',
  dividenda: 'Dividenda bez názvu titulu. Dividendy řeší kalkulačka Zdaním to?.',
  vklad: 'Vklad peněz na účet. Nákupů a prodejů se netýká.',
  vyber: 'Výběr peněz z účtu. Nákupů a prodejů se netýká.',
  'prevod-ven': 'Převod peněz z účtu. Nákupů a prodejů se netýká.',
  odmena: 'Úrok nebo odměna v penězích bez názvu titulu. Do daně z prodeje je nástroj nepočítá.',
};

/**
 * Převede tabulku podle mapování sloupců.
 * @param {{ hlavicka: string[], radky: Array<{cislo:number, bunky:string[]}> }} tabulka
 * @param {object} mapovani – viz navrhniMapovani; typy: hodnota → typ | 'preskocit'; stavy: hodnota → 'pocitat' | 'nepocitat'
 * @returns {{ surove: Array, nerozpoznane: Array, vynechane: Array }}
 */
export function prevedMapovanim(tabulka, mapovani) {
  const surove = []; const nerozpoznane = []; const vynechane = [];
  const { sloupce, pevne = {}, typy = {}, stavy = {}, znamenka = {}, typZeZnamenka = null, poplatekVCastce = null } = mapovani;
  const znacky = znackySloupcu(tabulka, mapovani);
  const provedene = jeProvedene(sloupce.mnozstvi);
  // U částečně provedeného pokynu může být „Total“ za celý pokyn, i když je množství jen provedená část.
  const soucin = porovnejSoucin(tabulka, mapovani);
  const { zaCely: zaCelyPokyn } = castkyZaCelyPokyn(tabulka, mapovani, soucin);
  const bezCastky = bezCastkyVJineMene(tabulka, mapovani);
  const vCeleJednotce = castkyVCeleJednotce(tabulka, mapovani);
  const menaZNazvuCeny = menaVNazvu(sloupce.cenaZaKus);
  const provedeneKusy = provedene ? [] : sloupceProvedenychKusu(tabulka.hlavicka).filter((n) => !Object.values(sloupce).includes(n));
  const mimoStav = tabulka.hlavicka.filter((n) => n && ![sloupce.stav, sloupce.aktivum, sloupce.typ, sloupce.platforma].includes(n));
  const smisene = smisenaZnamenka(tabulka, mapovani);
  const [smerove] = typZeZnamenka || mapovani.typPotvrzen === sloupce.typ ? [] : smeroveSloupce(tabulka, mapovani);
  const obojiSeZnamenkem = Boolean(typZeZnamenka) && maMinus(tabulka, mapovani, 'mnozstvi') && maMinus(tabulka, mapovani, 'protihodnota');
  const pozice = poziceNaRadku(tabulka, mapovani);
  const menaPotvrzena = mapovani.menaPotvrzena === klicMenyUCisla(mapovani);
  const dalsi = dalsiPoplatky(tabulka, mapovani);
  for (const r of tabulka.radky) {
    const o = radekJakoObjekt(tabulka.hlavicka, r.bunky);
    const h = (pole) => (sloupce[pole] ? (o[sloupce[pole]] ?? '') : '');
    const zamitni = (duvod, navic = {}) => nerozpoznane.push({ radek: r.cislo, text: puvodniText(r), duvod, ...navic });
    const vynech = (duvod) => vynechane.push({ radek: r.cislo, text: puvodniText(r), duvod });
    if (pozice) { zamitni(duvodPozic(pozice)); continue; } // pojistka, průvodce takový soubor nepustí
    if (sloupce.stav) {
      const stavText = h('stav');
      const klicOdpovedi = klicStavu(stavText, stavy);
      const stav = stavy[klicOdpovedi] ?? (klicOdpovedi === STAV_VYPLNENO ? null : navrhniStav(stavText, sloupce.stav));
      if (stav === 'nepocitat') { vynech(klicOdpovedi === STAV_VYPLNENO ? `Ve sloupci „${sloupce.stav}“ je „${stavText}“: obchod se podle tvého nastavení neprovedl.` : stavText ? `Stav „${stavText}“: obchod se neprovedl.` : 'Stav není vyplněný a podle tvého nastavení se takový řádek nepočítá.'); continue; }
      if (!stav) { zamitni(klicOdpovedi === STAV_VYPLNENO ? `Ve sloupci „${sloupce.stav}“ je „${stavText}“ a nejde poznat, jestli se obchod provedl.` : stavText ? `Ze stavu „${stavText}“ nejde poznat, jestli se obchod provedl.` : 'Chybí stav, takže nejde poznat, jestli se obchod provedl.'); continue; }
    }
    const typText = h('typ');
    let typ = typZeZnamenka ? 'nakup' : typy[typText] ?? (TYPY[typText] ? typText : null); // směr podle znaménka se určí níž
    // Štěpení se nepočítá, ale výsledek mění. Nepatří proto mezi vynechané řádky, které na něj nemají vliv.
    if (jeStepeni(typText)) { zamitni(DUVOD_STEPENI, { korporatni: true }); continue; }
    if (typ === 'preskocit' && jeKorporatniAkce(typText)) { zamitni(DUVOD_KORPORATNI, { korporatni: true }); continue; }
    if (typ === 'preskocit') { vynech(`Typ „${typText}“ se podle tvého nastavení přeskakuje.`); continue; }
    if (!typ) { zamitni(typText ? `Neznámý typ „${typText}“.` : 'Chybí typ transakce.'); continue; }
    const cas = prectiCas(h('datum'), { poradi: mapovani.poradiData || 'auto', zona: mapovani.zona || 'mistni' });
    if (!cas) { zamitni(`Datum „${h('datum')}“ se nepodařilo přečíst.`); continue; }
    const cisla = Object.fromEntries(CISELNA_POLE.map((pole) => [pole, prectiCislo(h(pole), { desetinna: znacky[pole] })]));
    const navic = dalsi.map((p) => ({ ...p, text: o[p.sloupec] ?? '', n: prectiCislo(o[p.sloupec], { desetinna: p.desetinna }) })).filter((p) => p.n);
    const necitelne = CISELNA_POLE.find((pole) => Number.isNaN(cisla[pole]));
    if (necitelne) { zamitni(`Číslo „${h(necitelne)}“ se nepodařilo přečíst.`); continue; }
    const necitelny = dalsi.find((p) => Number.isNaN(prectiCislo(o[p.sloupec], { desetinna: p.desetinna })));
    if (necitelny) { zamitni(`Poplatek „${o[necitelny.sloupec]}“ ve sloupci „${necitelny.sloupec}“ se nepodařilo přečíst.`); continue; }
    if (provedene && cisla.mnozstvi === 0) { vynech(`Ve sloupci „${sloupce.mnozstvi}“ je nula: pokyn se neprovedl.`); continue; }
    // Pojistka: jiný sloupec říká, že se provedlo méně kusů, než kolik by se započítalo.
    const mene = provedeneMene(o, provedeneKusy, cisla.mnozstvi, mapovani);
    if (mene) { zamitni(`Ve sloupci „${mene}“ je „${o[mene]}“, takže se z množství „${h('mnozstvi')}“ provedla jen část. Vyber v mapování u pole Množství sloupec „${mene}“.`); continue; }
    if (zaCelyPokyn.has(r.cislo)) { zamitni(`Množství ze sloupce „${sloupce.mnozstvi}“ × cena nevychází jako částka „${h('protihodnota')}“. Částka je nejspíš za celý pokyn, ne za provedenou část. Oprav ji v souboru. Když je správně a jen cena je v jiné měně, nahraj soubor znovu a v mapování vyber u ceny za kus „V souboru není“ a jako měnu protihodnoty tu, ve které je částka${zaCelyPokyn.get(r.cislo) ? ` (teď je vybraná ${zaCelyPokyn.get(r.cislo)})` : ''}.`); continue; }
    if (bezCastky.has(r.cislo)) { const b = bezCastky.get(r.cislo); zamitni(`Chybí částka a cena za kus je podle sloupce „${b.nazev}“ v ${b.mena}, ne v ${b.zvolena}. Doplň do souboru částku v ${b.zvolena} a nahraj ho znovu.`); continue; }
    // Částky v pencích (GBp) a podobně se hned převedou na celou měnu, aby se dál nemíchaly s částkami v librách.
    const castka = cisla.protihodnota == null ? 'cenaZaKus' : 'protihodnota';
    const meny = { [castka]: menaCislaRadku(o, mapovani, castka), hodnota: menaCislaRadku(o, mapovani, 'hodnota', 'CZK') };
    meny.poplatek = menaCislaRadku(o, mapovani, 'poplatek', meny[castka].mena);
    const jinaMena = Object.keys(meny).find((pole) => meny[pole].rozpor && zaleziNaMene(typ, pole) && !(pole === castka && menaPotvrzena));
    if (jinaMena) { zamitni(`Ve sloupci „${sloupce[jinaMena]}“ je napsané „${h(jinaMena)}“${meny[jinaMena].mena ? `, ale podle nastavení je to v měně ${meny[jinaMena].mena}` : ' a nejde poznat, která měna to je'}. Oprav to v souboru, nebo vyber správnou měnu.`); continue; }
    const [menaText, menaHodnotyText, menaPoplatkuText] = [castka, 'hodnota', 'poplatek'].map((pole) => meny[pole].mena);
    for (const p of navic) {
      Object.assign(p, menaCislaRadku(o, p.mapovani, 'poplatek', meny[castka].mena));
      if (p.jakoObchod) p.mena ||= menaText; // uživatel potvrdil, že v měně obchodu, a to i když jsou to pence
    }
    const rozporny = navic.find((p) => p.rozpor && zaleziNaMene(typ, 'poplatek'));
    if (rozporny) { zamitni(`Ve sloupci „${rozporny.sloupec}“ je napsané „${rozporny.text}“, ale měna poplatku je tam jiná nebo ji neznáme. Oprav to v souboru.`); continue; }
    if ((cisla.poplatek || navic.some((p) => !p.mena)) && dilciMena(menaText) && (navic.some((p) => !p.mena) || !menaPoplatkuText)) { zamitni(`Částka je v „${menaText}“, což je setina měny ${dilciMena(menaText).kod}, a u poplatku měna chybí. Doplň měnu poplatku.`); continue; }
    const cela = (n, mena) => (n == null || delitel(mena) === 1 ? n : zaokr(n / delitel(mena)));
    const mnozstvi = cisla.mnozstvi;
    // „250p“ je v pencích, i když je měna částky GBP.
    const menaCeny = [jednotkaCisla(h('cenaZaKus'))?.kod, menaZNazvuCeny].find((m) => m && kodMeny(m) === kodMeny(menaText)) ?? menaText;
    const cena = cela(cisla.cenaZaKus, menaCeny);
    const poplatek = cela(cisla.poplatek, menaPoplatkuText);
    const poplatky = [...(poplatek ? [{ n: Math.abs(poplatek), mena: menaPoplatkuText || menaText }] : []), ...navic.map((p) => ({ n: Math.abs(cela(p.n, p.mena)), mena: p.mena || menaText }))];
    const hodnota = cela(cisla.hodnota, menaHodnotyText);
    let protihodnota = vCeleJednotce.has(r.cislo) ? cisla.protihodnota : cela(cisla.protihodnota, menaText);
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
    // Pojistka: „zrušeno“ nebo „storno“ v poznámce nebo ve sloupci, který nikdo neurčil jako stav pokynu.
    const zruseno = mimoStav.find((n) => jeZruseno(o[n], n));
    if (zruseno) { zamitni(`Ve sloupci „${zruseno}“ je „${o[zruseno]}“, takže se obchod nejspíš neprovedl. Když se provedl, ten text v souboru smaž a nahraj ho znovu.`); continue; }
    // Odpověď mluví o sloupci s částkou. Když je v něm prázdno a částka se dopočítá z ceny, poplatek v ní není.
    const poPoplatku = poplatekVCastce === 'ano' && protihodnota != null;
    if (poPoplatku && poplatky.length && (jeSmer(typ) || typ === 'smena')) {
      // Částka po poplatku → částka před poplatkem: u nákupu se poplatek zaplatil navíc, u prodeje a směny se strhl.
      // Tady se oddělí poplatky v měně částky. Ty v jiné běžné měně se oddělí, až bude znát kurz (ocenTransakce),
      // a poplatek v kryptoměně se platí zvlášť, v částce být nemůže.
      const vMeneCastky = poplatky.filter((p) => kodMeny(p.mena) === kodMeny(menaText)).reduce((soucet, p) => soucet + p.n, 0);
      protihodnota = zaokr(Math.abs(protihodnota) + (typ === 'nakup' ? -1 : 1) * vMeneCastky);
      if (protihodnota <= 0) { zamitni('Poplatek je stejný nebo větší než částka, ve které má být započítaný.'); continue; }
    }
    if (protihodnota == null && cena != null && mnozstvi != null) protihodnota = Math.abs(mnozstvi) * Math.abs(cena);
    // Poplatek za vedení účtu a podobně: bez titulu, bez kusů a v běžné měně se nákupů a prodejů netýká.
    // Poplatek v kryptoměně ale ubírá mince, ten musí dál zůstat mezi nerozpoznanými.
    // Totéž vklad nebo výběr peněz. Úrok jen u cenných papírů: u krypta může být „odměna“ mince, u které chybí název.
    const druhText = h('druh');
    const druh = druhText ? prectiDruh(druhText) : pevne.druh;
    const bezTitulu = !h('aktivum') ? !mnozstvi : druh === 'cenny-papir' && Boolean(menaText) && h('aktivum').toUpperCase() === kodMeny(menaText);
    if (PENIZE_BEZ_TITULU[typ] && bezTitulu && (typ !== 'odmena' || druh === 'cenny-papir') && [menaText, menaPoplatkuText || menaText, ...navic.map((p) => p.mena || menaText)].every((mena) => mena && jeFiat(kodMeny(mena)))) {
      vynech(PENIZE_BEZ_TITULU[typ]);
      continue;
    }
    if (typ === 'poplatek' && druh === 'cenny-papir') { vynech('Poplatek u cenného papíru. Počet kusů nemění a do daně z prodeje ho nástroj nepočítá.'); continue; }
    if (!druh) {
      zamitni(druhText
        ? `Neznámý druh „${druhText}“. Nástroj počítá jen kryptoaktiva, akcie a ETF. Pokud je to jedno z nich, napiš do sloupce „krypto“ nebo „cenný papír“.`
        : 'Chybí druh: doplň, jestli jde o krypto, nebo o cenný papír.');
      continue;
    }
    const { aktivum, rozpor: jineAktivum } = typ === 'dividenda' ? { aktivum: h('aktivum') } : aktivumZMnozstvi(h('aktivum'), h('mnozstvi'), druh);
    if (jineAktivum) { zamitni(`U množství je napsané „${jineAktivum.text}“, ale aktivum je „${aktivum}“. Vyber v mapování správný sloupec s množstvím a s aktivem, nebo řádek oprav.`); continue; }
    surove.push({
      radek: r.cislo, typ, datum: cas.datum, cas: cas.cas, druh,
      aktivum, mnozstvi: abs(mnozstvi), protihodnota: abs(protihodnota),
      mena: dilciMena(menaText)?.kod ?? (menaText || null),
      poplatek: abs(poplatek), menaPoplatku: dilciMena(menaPoplatkuText)?.kod ?? (menaPoplatkuText || null),
      ...(navic.length && { dalsiPoplatky: navic.map((p) => ({ poplatek: Math.abs(cela(p.n, p.mena)), menaPoplatku: dilciMena(p.mena)?.kod ?? (p.mena || dilciMena(menaText)?.kod || menaText || null) })) }),
      ...(poPoplatku && { poplatekVCastce: true }),
      hodnota: abs(hodnota), menaHodnoty: dilciMena(menaHodnotyText)?.kod ?? (menaHodnotyText || (hodnota != null ? 'CZK' : null)),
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
  if (!sloupce.stav) {
    // Sloupec navíc (Status, Stav): zrušený obchod se nesmí započítat ani ze šablony.
    const obsazene = new Set(Object.values(sloupce).filter(Boolean).map((h) => hlavicka.indexOf(h)));
    sloupce.stav = hlavicka[najdiSloupecStavu(hlavicka, radky, obsazene)] ?? null;
  }
  return { ...navrh, sloupce, typy: typySloupce({ hlavicka, radky }, sloupce.typ), stavy: stavySloupce({ hlavicka, radky }, sloupce.stav, sloupce.mnozstvi) };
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
    const zamitni = (duvod, navic = {}) => nerozpoznane.push({ radek: r.cislo, text: textRadku(r.bunky), duvod, ...navic });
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
      // Jak přesně IBKR zapisuje zrušený obchod, ověřené nemáme, proto se řádek s tímhle kódem nepočítá a je vidět.
      if ((o.Code ?? '').split(/[;,\s]+/).includes('Ca')) { zamitni('Ve sloupci Code je „Ca“, což u Interactive Brokers bývá zrušený obchod. Řádek nepočítáme. Najdi ve výpisu i původní obchod, který se zrušil: pokud tam je, smaž ho, jinak se dál počítá.'); continue; }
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
      zamitni(DUVOD_KORPORATNI, { korporatni: true });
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
    id: 'kraken-ledger', nazev: 'Kraken – Ledger (ledgers.csv)', platforma: 'Kraken', druh: 'kryptoaktivum', overeno: false, vzor: 'kraken-ledger.csv',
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
    id: 'ibkr-activity', nazev: 'Interactive Brokers – Activity Statement (CSV)', platforma: 'Interactive Brokers', druh: 'cenny-papir', overeno: false, vzor: 'ibkr-activity.csv',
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
 * Tabulka pro průvodce. Některé výpisy mají měnu ve sloupci bez názvu hned vedle částky („Celkem“ a vedle něj „CZK“).
 * Takový sloupec by nešel vybrat, proto dostane název podle částky: „Celkem – měna“. Měna napsaná v buňce přímo
 * u čísla („150 600 Kč“) dostane vlastní sloupec „Celkem (měna u čísla)“, viz doplnMenyUCisel.
 */
function tabulkaPruvodce(text, volby) {
  const t = nactiTabulku(text, volby);
  const jeMena = (i) => { const h = t.radky.map((r) => (r.bunky[i] ?? '').trim()).filter(Boolean); return h.length > 0 && h.every((x) => /^[A-Za-z]{3}$/.test(x) && jeFiat(kodMeny(x))); };
  const jeMince = (i) => jeNazevPoplatku(t.hlavicka[i - 1]) && jsouKodyMen(t.radky, i); // poplatek bývá i v minci: „Fee“ a vedle „BNB“
  const hlavicka = t.hlavicka.map((h, i) => (h === '' && t.hlavicka[i - 1] && !t.hlavicka.includes(`${t.hlavicka[i - 1]} – měna`) && (jeMena(i) || jeMince(i)) ? `${t.hlavicka[i - 1]} – měna` : h === '' && i > 0 && jeNazevPoplatku(t.hlavicka[i - 1]) && jsouZkratky(t.radky, i) ? `${t.hlavicka[i - 1]}${BEZ_NAZVU}` : h));
  return doplnMenyUCisel({ ...t, hlavicka });
}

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
  const tabulka = tabulkaPruvodce(text, { oddelovac, hlavicka: index });
  return {
    stav: 'mapovani', tabulka, pozice: poziceNaRadku(tabulka, {}), // nákup i prodej na jednom řádku: takový soubor načíst nejde
    navrh: { ...navrhniMapovani(tabulka.hlavicka, tabulka.radky), oddelovac, hlavickaRadek: index },
    uvod: prvni.map((r) => ({ radek: r.cislo, text: textRadku(r.bunky.map((b) => b.trim()).filter(Boolean)) })),
  };
}

/**
 * Načte jeden soubor.
 * @param {{ nazev: string, text: string }} soubor
 * @param {{ format?: string, mapovani?: object, platforma?: string, dnesek?: string }} [volby]
 *   format – id přednastaveného formátu (jinak se pozná sám); mapovani – potvrzené mapování sloupců;
 *   tabulka – tabulka z průvodce, aby se text nemusel rozebírat znovu (jen s mapovani);
 *   dnesek – RRRR-MM-DD, řádky s pozdějším datem jsou nerozpoznané (parametr pro testy)
 * @returns {{ stav: 'hotovo', format, transakce, nerozpoznane, vynechane, radku }
 *          | { stav: 'mapovani', tabulka, navrh, uvod? } } – 'mapovani' = formát jsme nepoznali, uživatel musí určit sloupce
 */
export function nactiSoubor(soubor, { format, mapovani, tabulka: hotova, platforma, dnesek = dnes() } = {}) {
  const text = soubor.text;
  let vysledek; let pouzity;
  if (mapovani) {
    const tabulka = hotova ?? tabulkaPruvodce(text, { oddelovac: mapovani.oddelovac, hlavicka: mapovani.hlavickaRadek ?? 0 });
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
      // s druhem, nebo se stavem, ze kterého nejde poznat, jestli obchod proběhl: neodhadujeme, zeptáme se v průvodci.
      const tabulka = nactiTabulku(text);
      const navrh = { ...mapovaniSablony(tabulka.hlavicka, tabulka.radky), oddelovac: tabulka.oddelovac, hlavickaRadek: 0 };
      if (nejednoznacnaCisla(tabulka, navrh).length || nejednoznacnaData(tabulka, navrh).length || !navrh.sloupce.druh
        || Object.values(navrh.stavy).includes(null) || nepouziteStorno(tabulka, navrh).length) return { stav: 'mapovani', tabulka, navrh };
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
  // Když je celý soubor jednoho druhu, patří k němu i řádky, které se nepřečetly (viz proDruh v html.js).
  const druhSouboru = pouzity.druh ?? (mapovani && !mapovani.sloupce.druh ? mapovani.pevne.druh : null);
  if (druhSouboru) for (const x of nerozpoznane) x.druh = druhSouboru;
  return {
    stav: 'hotovo', format: { id: pouzity.id, nazev: pouzity.nazev, overeno: pouzity.overeno !== false }, transakce, nerozpoznane, vynechane,
    radku: transakce.reduce((s, t) => s + t.radky.length, 0) + nerozpoznane.length + vynechane.reduce((s, v) => s + (v.pocet ?? 1), 0),
  };
}

/**
 * Načte soubor z průvodce podle mapování. Náhled a tlačítko na potvrzení chtějí totéž, proto se výsledek pamatuje:
 * co uživatel vidí v náhledu, to se po potvrzení opravdu použije.
 * @param {{ nazev: string, tabulka: object }} soubor
 */
export function nactiZPruvodce({ nazev, tabulka }, mapovani) {
  const klicMapovani = JSON.stringify([nazev, mapovani, dnes()]);
  const hotove = nacteneZPruvodce.get(tabulka);
  if (hotove?.klicMapovani === klicMapovani) return hotove.vysledek;
  const vysledek = nactiSoubor({ nazev }, { mapovani, tabulka });
  nacteneZPruvodce.set(tabulka, { klicMapovani, vysledek });
  return vysledek;
}
const nacteneZPruvodce = new WeakMap();

/** Sloupce ze souboru, ve kterých něco je a průvodce je nepoužil: { nazev, priklad }. Nejdřív data a čísla. `smeny` = jsou v souboru směny krypta? */
export function nepouziteSloupce(tabulka, mapovani, { smeny = true } = {}) {
  const { hodnota, menaHodnoty, ...sloupce } = mapovani.sloupce;
  // Hodnota v běžné měně se použije jen u směn. Bez nich by v seznamu chyběl sloupec, který jsme ve skutečnosti přeskočili (R-81).
  const dalsi = dalsiPoplatky(tabulka, mapovani).flatMap((p) => [p.sloupec, p.mapovani.sloupce.menaPoplatku]);
  const pouzite = new Set([...Object.values(sloupce), ...dalsi, ...(smeny ? [hodnota, menaHodnoty] : [])]);
  return tabulka.hlavicka.slice(0, tabulka.vlastnich ?? tabulka.hlavicka.length).flatMap((nazev, i) => {
    const priklad = nazev && !pouzite.has(nazev) ? tabulka.radky.map((r) => String(r.bunky[i] ?? '').trim()).find(Boolean) : null;
    return priklad ? [{ nazev, priklad, cislo: Boolean(prectiCas(priklad)) || Number.isFinite(prectiCislo(priklad) ?? NaN) }] : [];
  }).sort((a, b) => Number(b.cislo) - Number(a.cislo)).map(({ nazev, priklad }) => ({ nazev, priklad }));
}

function popisSuroveho(s) {
  return [s.datum, s.typ, s.aktivum, s.mnozstvi, s.protihodnota, s.mena].filter((x) => x != null && x !== '').join(' | ');
}

/** Oddělovač souboru (pro průvodce mapováním). */
export { detekujOddelovac };
