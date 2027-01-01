// Jednotný záznam transakce pro DAC8 zrcadlo a Hlídač časového testu (čistý ES modul bez DOM).
// Každý formát výpisu (obecná šablona i přednastavené burzy) se převádí do tohoto tvaru.
//
// Záznam:
//   id            jedinečný řetězec (soubor a řádek, u ručně přidaného nákupu „rucne-N“)
//   platforma     název burzy nebo brokera (zdroj)
//   soubor, radek odkud záznam pochází (číslo řádku v souboru)
//   datum, cas    RRRR-MM-DD a RRRR-MM-DDTHH:MM:SS v českém čase
//   typ           nakup | prodej | smena | vklad | vyber | prevod-ven | poplatek | dividenda | odmena
//   druh          kryptoaktivum | cenny-papir
//   aktivum       kód aktiva, kterého se řádek týká (BTC, VWCE…); u směny to, co odchází
//   mnozstvi      počet jednotek aktiva (kladné číslo)
//   protihodnota  kolik se za to zaplatilo / dostalo; u směny počet jednotek získaného aktiva
//   mena          měna protihodnoty (CZK, USD…); u směny kód získaného aktiva
//   hodnota, menaHodnoty  u směny krypto za krypto hodnota obchodu v běžné měně, pokud ji výpis uvádí
//   poplatek, menaPoplatku
//   dalsiPoplatky [{ poplatek, menaPoplatku }] – jen když má řádek poplatky ve víc měnách; stejná měna je sečtená v poplatek
//   poplatekVCastce  true, když je v protihodnotě započítaný i poplatek v jiné běžné měně. Oddělí se až v korunách
//                 (ocenTransakce), protože k tomu je potřeba kurz.
//   poznamka      volný text z výpisu
//   rucni         true u nákupu doplněného ručně

/** Typy transakcí. `smer`: +1 aktivum přibývá, −1 ubývá, 0 jinak. */
export const TYPY = Object.freeze({
  nakup: { nazev: 'Nákup', smer: 1 },
  prodej: { nazev: 'Prodej', smer: -1 },
  smena: { nazev: 'Směna krypto za krypto', smer: -1 },
  vklad: { nazev: 'Vklad', smer: 1 },
  vyber: { nazev: 'Výběr', smer: -1 },
  'prevod-ven': { nazev: 'Převod ven', smer: -1 },
  poplatek: { nazev: 'Poplatek', smer: -1 },
  dividenda: { nazev: 'Dividenda', smer: 0 },
  odmena: { nazev: 'Odměna', smer: 1 },
});

export const DRUHY = Object.freeze({
  kryptoaktivum: { nazev: 'Kryptoaktiva' },
  'cenny-papir': { nazev: 'Cenné papíry' },
});

/** Běžné (státní) měny [kód, název]. Všechno ostatní ve výpisu z kryptoburzy je kryptoaktivum. */
export const MENY = Object.freeze([
  ['CZK', 'česká koruna'], ['EUR', 'euro'], ['USD', 'americký dolar'], ['GBP', 'britská libra'], ['PLN', 'polský zlotý'], ['CHF', 'švýcarský frank'],
  ['AED', 'emirátský dirham'], ['AUD', 'australský dolar'], ['BGN', 'bulharský lev'], ['BRL', 'brazilský real'], ['CAD', 'kanadský dolar'], ['CNY', 'čínský jüan'],
  ['DKK', 'dánská koruna'], ['HKD', 'hongkongský dolar'], ['HUF', 'maďarský forint'], ['IDR', 'indonéská rupie'], ['ILS', 'izraelský šekel'], ['INR', 'indická rupie'],
  ['ISK', 'islandská koruna'], ['JPY', 'japonský jen'], ['KRW', 'jihokorejský won'], ['MXN', 'mexické peso'], ['MYR', 'malajsijský ringgit'], ['NOK', 'norská koruna'],
  ['NZD', 'novozélandský dolar'], ['PHP', 'filipínské peso'], ['RON', 'rumunský lei'], ['SEK', 'švédská koruna'], ['SGD', 'singapurský dolar'], ['THB', 'thajský baht'],
  ['TRY', 'turecká lira'], ['UAH', 'ukrajinská hřivna'], ['ZAR', 'jihoafrický rand'],
]);
const FIAT = new Set(MENY.map(([kod]) => kod));

/** Kryptoměny, za které se na burzách běžně obchoduje (výběr jedné měny pro celý soubor v průvodci). */
export const KRYPTO_MENY = Object.freeze(['USDT', 'USDC', 'EURC', 'BTC', 'ETH', 'BNB']);

export const jeFiat = (kod) => FIAT.has(String(kod ?? '').toUpperCase());

/** Jiné zápisy téhož aktiva. Kódy s předponou X/Z používá Kraken ve starších výpisech. */
const ALIASY = {
  XBT: 'BTC', XXBT: 'BTC', XETH: 'ETH', XLTC: 'LTC', XXRP: 'XRP', XXLM: 'XLM', XXMR: 'XMR', XZEC: 'ZEC', XETC: 'ETC',
  XXDG: 'DOGE', XDG: 'DOGE', XREP: 'REP', XMLN: 'MLN',
  ZEUR: 'EUR', ZUSD: 'USD', ZGBP: 'GBP', ZCAD: 'CAD', ZJPY: 'JPY', ZCHF: 'CHF', ZAUD: 'AUD',
  'KČ': 'CZK', KC: 'CZK', '€': 'EUR', $: 'USD', '£': 'GBP',
};

/**
 * Pamatuje si výsledky funkce, která z téhož textu udělá vždycky totéž. Průvodce čte po každé změně celý soubor
 * několikrát a u tisíců řádků by se bez toho čekalo.
 */
export function sPameti(f, nejvic = 200000) {
  const pamet = new Map();
  return (vstup) => {
    const text = String(vstup ?? '');
    let vysledek = pamet.get(text);
    if (vysledek === undefined) {
      vysledek = f(text);
      if (pamet.size >= nejvic) pamet.clear();
      pamet.set(text, vysledek);
    }
    return vysledek;
  };
}

/** Kód aktiva nebo měny velkými písmeny, bez mezer, s převedenými aliasy. */
export function normalizujKod(kod) {
  const k = String(kod ?? '').trim().toUpperCase().replace(/\s+/g, '');
  return ALIASY[k] ?? k;
}

// Měna napsaná slovem. „Korun“ nebo „euro“ je běžná měna, ne neznámé krypto. Dolarů, liber nebo franků je
// víc druhů a u jiných zápisů nevíme nic, proto se neodhadují a řádek patří mezi nerozpoznané.
const MENA_SLOVEM = [[/^(cesk(a|e|ych))?korun(a|y|ach)?(cesk(a|e|ych))?$/, 'CZK'], [/^eur(o|a|ach)$/, 'EUR']];
const MENA_NEJASNA = /^(us|americk\w*)?(dolar(y|u|ech)?|dollars?)$|^(britsk\w*)?(liber|libr[ay]|pounds?)$|^(svycarsk\w*)?(frank(y|u)?|francs?)$|^(polsk\w*)?(zlot(y|e|ych))$/;
// Tyhle kódy velkými písmeny jsou názvy tokenů, ne slova.
const TOKEN_JAKO_SLOVO = new Set(['EURA', 'LIBRA', 'FRANK']);
const bezDiakritiky = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s.]+/g, '');

// Ceny na londýnské burze bývají v pencích, v Johannesburgu v centech a v Tel Avivu v agorách. „GBp“ se od „GBP“
// liší jen velikostí písmene, ale částka je stokrát jiná.
const DILCI_MENY = [[/^GBp$|^gbx$|^GBX$/, 'GBP'], [/^(britsk\w* )?(pence|penny|pennies|penci)$/i, 'GBP'], [/^ZAc$/, 'ZAR'], [/^ILA$/, 'ILS']];

/** Setina měny (GBp → { kod: 'GBP', delitel: 100 }), jinak null. */
export const dilciMena = sPameti((text) => {
  const t = text.trim();
  const nalez = DILCI_MENY.find(([vzor]) => vzor.test(t));
  return nalez ? Object.freeze({ kod: nalez[1], delitel: 100 }) : null;
});

/** Kód měny nebo kryptoaktiva, za které se obchodovalo. null = z textu nejde poznat, která měna to je. */
export function prectiMenu(text) {
  if (dilciMena(text)) return null; // pence nejsou libry: kdo je umí přepočítat, ptá se dilciMena()
  if (TOKEN_JAKO_SLOVO.has(String(text ?? '').trim())) return String(text).trim();
  const slovo = bezDiakritiky(text);
  const znama = MENA_SLOVEM.find(([vzor]) => vzor.test(slovo));
  if (znama) return znama[1];
  const kod = normalizujKod(text);
  return MENA_NEJASNA.test(slovo) || /[\u00c0-\u024f]/.test(kod) ? null : kod;
}

const jeCislo = (n) => typeof n === 'number' && Number.isFinite(n);
const DATUM = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Zkontroluje a doplní záznam. Vrací { ok: true, tx } nebo { ok: false, duvod } (řádek pak patří
 * mezi nerozpoznané – nikdy nesmí tiše zmizet).
 */
export function novaTransakce(s) {
  const typ = s?.typ;
  if (!TYPY[typ]) return { ok: false, duvod: 'Neznámý typ transakce.' };
  if (!DATUM.test(s.datum ?? '')) return { ok: false, duvod: 'Datum se nepodařilo přečíst.' };
  // Zkratka cenného papíru se nepřekládá: akcie KC nebo HKD nejsou koruna ani hongkongský dolar.
  const aktivum = s.druh === 'cenny-papir' ? String(s.aktivum ?? '').trim().toUpperCase() : normalizujKod(s.aktivum);
  if (!aktivum) return { ok: false, duvod: 'Chybí aktivum (kód kryptoměny nebo cenného papíru).' };
  if (s.druh != null && !DRUHY[s.druh]) return { ok: false, duvod: 'Neznámý druh: nástroj počítá jen kryptoaktiva a cenné papíry.' };
  for (const pole of ['mena', 'menaHodnoty', 'menaPoplatku']) {
    if (dilciMena(s[pole])) return { ok: false, duvod: `Měna „${String(s[pole]).trim()}“ je setina měny ${dilciMena(s[pole]).kod}. Přepiš částku na celé jednotky a měnu na ${dilciMena(s[pole]).kod}.` };
    if (s[pole] && !prectiMenu(s[pole])) return { ok: false, duvod: `Měnu „${String(s[pole]).trim()}“ neznáme. Napiš ji zkratkou, například CZK, EUR nebo USD.` };
  }
  const tx = {
    id: String(s.id ?? ''),
    platforma: String(s.platforma ?? '').trim() || 'Neuvedeno',
    soubor: s.soubor ?? null,
    radek: s.radek ?? null,
    datum: s.datum,
    cas: s.cas ?? `${s.datum}T00:00:00`,
    typ,
    druh: s.druh ?? 'kryptoaktivum',
    aktivum,
    mnozstvi: s.mnozstvi ?? null,
    protihodnota: s.protihodnota ?? null,
    mena: s.mena ? prectiMenu(s.mena) : null,
    hodnota: s.hodnota ?? null,
    menaHodnoty: s.menaHodnoty ? prectiMenu(s.menaHodnoty) : null,
    poplatek: s.poplatek ?? null,
    menaPoplatku: s.menaPoplatku ? prectiMenu(s.menaPoplatku) : null,
    nazev: s.nazev ?? null,
    poznamka: s.poznamka ?? null,
    rucni: Boolean(s.rucni),
  };
  for (const pole of ['mnozstvi', 'protihodnota', 'hodnota', 'poplatek']) {
    if (tx[pole] != null && (!jeCislo(tx[pole]) || tx[pole] < 0)) return { ok: false, duvod: `Pole „${pole}“ není kladné číslo.` };
  }
  if (typ === 'dividenda') {
    if (tx.mnozstvi == null) tx.mnozstvi = 0;
    return { ok: true, tx };
  }
  if (!jeCislo(tx.mnozstvi) || tx.mnozstvi <= 0) return { ok: false, duvod: 'Chybí množství nebo není kladné.' };
  if (typ === 'smena') {
    if (!jeCislo(tx.protihodnota) || tx.protihodnota <= 0 || !tx.mena) return { ok: false, duvod: 'U směny chybí, kolik čeho přišlo.' };
    if (tx.mena === aktivum) return { ok: false, duvod: 'Směna aktiva za totéž aktivum nedává smysl.' };
    if (jeFiat(tx.mena)) return { ok: false, duvod: 'U směny je jako protihodnota běžná měna. Zadej řádek jako prodej, nebo doplň, jaké kryptoaktivum přišlo.' };
  }
  if (tx.protihodnota != null && !tx.mena) return { ok: false, duvod: 'U protihodnoty chybí měna.' };
  if (tx.poplatek === 0) tx.poplatek = null;
  const dalsi = (s.dalsiPoplatky ?? []).filter((p) => p.poplatek !== 0);
  if (dalsi.some((p) => !jeCislo(p.poplatek) || p.poplatek < 0 || !prectiMenu(p.menaPoplatku ?? ''))) return { ok: false, duvod: 'U dalšího poplatku chybí měna nebo to není kladné číslo.' };
  if (dalsi.length) slozPoplatky(tx, dalsi.map((p) => ({ poplatek: p.poplatek, menaPoplatku: prectiMenu(p.menaPoplatku) })));
  if (tx.poplatek != null && !tx.menaPoplatku) tx.menaPoplatku = tx.mena && jeFiat(tx.mena) ? tx.mena : null;
  if (tx.poplatek != null && !tx.menaPoplatku) return { ok: false, duvod: 'U poplatku chybí měna.' };
  if (s.poplatekVCastce && poplatkyVJineMene(tx).length) tx.poplatekVCastce = true;
  // Nákup nebo prodej „za kryptoměnu“ je ve skutečnosti směna krypto za krypto.
  if ((typ === 'nakup' || typ === 'prodej') && tx.mena && !jeFiat(tx.mena) && tx.druh === 'kryptoaktivum' && jeCislo(tx.protihodnota) && tx.protihodnota > 0) {
    if (tx.mena === aktivum) return { ok: false, duvod: 'Protihodnota je ve stejném aktivu jako obchod.' };
    if (typ === 'prodej') tx.typ = 'smena';
    else Object.assign(tx, { typ: 'smena', aktivum: tx.mena, mnozstvi: tx.protihodnota, mena: aktivum, protihodnota: tx.mnozstvi });
  }
  return { ok: true, tx };
}

/** Poplatky z víc sloupců: ve stejné měně se sečtou, v jiné zůstanou zvlášť. */
function slozPoplatky(tx, dalsi) {
  const podleMeny = new Map();
  const vlastni = tx.poplatek == null ? [] : [{ poplatek: tx.poplatek, menaPoplatku: tx.menaPoplatku ?? (tx.mena && jeFiat(tx.mena) ? tx.mena : null) }];
  for (const p of [...vlastni, ...dalsi]) podleMeny.set(p.menaPoplatku, Math.round(((podleMeny.get(p.menaPoplatku) ?? 0) + p.poplatek) * 1e12) / 1e12);
  const [prvni, ...ostatni] = [...podleMeny].map(([menaPoplatku, poplatek]) => ({ poplatek, menaPoplatku }));
  Object.assign(tx, prvni);
  if (ostatni.length) tx.dalsiPoplatky = ostatni;
}

/** Všechny poplatky transakce: [{ poplatek, menaPoplatku, poplatekKc? }]. */
export const poplatkyTransakce = (t) => (t.poplatek == null ? [] : [{ poplatek: t.poplatek, menaPoplatku: t.menaPoplatku, poplatekKc: t.poplatekKc }, ...(t.dalsiPoplatky ?? [])]);

/** Poplatky v jiné běžné měně, než ve které je protihodnota (obchod za koruny, poplatek v dolarech). */
export const poplatkyVJineMene = (t) => (jeFiat(t.mena) ? poplatkyTransakce(t).filter((p) => p.menaPoplatku !== t.mena && jeFiat(p.menaPoplatku)) : []);

/** Řazení podle času; při stejném čase nejdřív to, co přibývá (nákup před prodejem), pak původní pořadí. */
export function seradTransakce(transakce) {
  const poradi = (t) => (TYPY[t.typ].smer > 0 ? 0 : 1);
  return transakce
    .map((t, i) => ({ t, i }))
    .sort((a, b) => (a.t.cas < b.t.cas ? -1 : a.t.cas > b.t.cas ? 1 : poradi(a.t) - poradi(b.t) || a.i - b.i))
    .map((x) => x.t);
}

/** Je řádek pohybem kryptoaktiva (ne běžné měny)? */
export const jeKryptoPohyb = (t) => t.druh === 'kryptoaktivum' && !jeFiat(t.aktivum);
