// Měna nebo mince napsaná v buňce přímo u čísla: „€40,000.00“, „150 600 Kč“, „20000SHIB“ (čistý ES modul bez DOM).
// Čtení čísla (hodnoty.js) ji zahodí. Tady se přečte, aby se 20 000 SHIB nepočítalo jako 20 000 eur.
import { prectiMenu, dilciMena, jeFiat, normalizujKod, KRYPTO_MENY } from './transakce.js';
import { MINCE_S_CISLICI } from './hodnoty.js';

// Značky, které samy o sobě neříkají přesně, která měna to je. „$“ bereme jako americký dolar, když nic neříká opak.
const DOLARY = ['USD', 'CAD', 'AUD', 'HKD', 'SGD', 'NZD', 'MXN'];
const VIC_MEN = { $: { kod: 'USD', kody: DOLARY }, dolar: { kod: null, kody: DOLARY }, kr: { kod: null, kody: ['SEK', 'NOK', 'DKK', 'ISK'] }, '¥': { kod: null, kody: ['JPY', 'CNY'] } };
const ZNACKY = {
  '€': 'EUR', '£': 'GBP', 'kč': 'CZK', kc: 'CZK', 'kčs': 'CZK', 'zł': 'PLN', zl: 'PLN', ft: 'HUF', fr: 'CHF', sfr: 'CHF', lei: 'RON', 'лв': 'BGN', lv: 'BGN',
  us$: 'USD', usd$: 'USD', $us: 'USD', c$: 'CAD', ca$: 'CAD', cad$: 'CAD', a$: 'AUD', au$: 'AUD', aud$: 'AUD', hk$: 'HKD', s$: 'SGD', sg$: 'SGD', nz$: 'NZD', mx$: 'MXN', mex$: 'MXN', r$: 'BRL',
  '₺': 'TRY', '₴': 'UAH', '₩': 'KRW', '₹': 'INR', '₪': 'ILS', '฿': 'THB', '₱': 'PHP', p: 'GBp', '₿': 'BTC', 'ξ': 'ETH', '₮': 'USDT',
};
// Slova, která o měně nic neříkají: „10 ks“, „5 shares“.
const KUSY = /^(ks|kus\w*|pcs?|pieces?|shares?|shs?|units?|akci\w*|lots?|x|coins?|tokens?|minc\w*|pod[ií]l\w*|jednot\w*|contracts?|cp)$/i;

/** Text napsaný u čísla bez samotného čísla, znamének a závorek; '' = nic tam není. */
export function textJednotky(text) {
  const t = String(text ?? '').trim();
  if (!/[\p{L}\p{Sc}]/u.test(t) || !/\d/.test(t)) return '';
  const mince = MINCE_S_CISLICI.exec(t);
  if (mince) return mince[1];
  const kraje = [/^\D*/.exec(t)[0], /\D*$/.exec(t)[0]].map((s) => s.replace(/^[^\p{L}\p{Sc}]+|[^\p{L}\p{Sc}]+$/gu, '').split('/')[0].trim());
  return kraje[1] || kraje[0];
}

/**
 * Měna nebo mince napsaná u čísla.
 * @returns {null | { text: string, kod: string|null, kody: string[] }} null = u čísla nic není nebo to o měně nic neříká;
 *   kod = která měna to je (null = nejde poznat), kody = všechny měny, které ta značka může znamenat
 */
export function jednotkaCisla(bunka) {
  const text = textJednotky(bunka);
  if (!text || KUSY.test(text)) return null;
  const cele = precti(text);
  const prvni = text.split(/\s+/)[0];
  if (prvni === text) return { text, ...(cele ?? NEZNAMA) };
  // Víc slov: „americký dolar“ je měna, „USD per share“ nebo „Kč celkem“ má měnu v prvním slově.
  const jeMena = (x) => x && x.kody.some((k) => jeFiat(dilciMena(k)?.kod ?? k));
  if (jeMena(cele)) return { text, ...cele };
  if (KUSY.test(prvni)) return null;
  const zPrvniho = precti(prvni);
  return jeMena(zPrvniho) ? { text: prvni, ...zPrvniho } : { text, ...NEZNAMA };
}

const NEZNAMA = { kod: null, kody: [] };

function precti(text) {
  const k = text.toLowerCase().replace(/[\s.]/g, '');
  if (Object.hasOwn(VIC_MEN, k)) return VIC_MEN[k];
  const dolar = /^(us|americk\p{L}*)?(dolar(y|u|ů|ech)?|dollars?)$/u.exec(k);
  if (dolar) return dolar[1] ? { kod: 'USD', kody: ['USD'] } : VIC_MEN.dolar;
  const kod = Object.hasOwn(ZNACKY, k) ? ZNACKY[k] : dilciMena(text) ? text : prectiMenu(text);
  return kod && (dilciMena(kod) || /^[A-Z0-9]{1,12}$/.test(kod)) ? { kod, kody: [kod] } : null;
}

const cela = (mena) => dilciMena(mena)?.kod ?? prectiMenu(mena);
const setina = (mena) => Boolean(dilciMena(mena));

/** Říká značka u čísla totéž co měna z jiného místa? „$“ souhlasí s každým dolarem, „p“ s „GBX“. */
export const souhlasiJednotka = (jednotka, mena) => jednotka.kody.some((k) => cela(k) === cela(mena) && setina(k) === setina(mena));

/** Totéž, ale nevadí, že jedno jsou libry a druhé pence. */
export const stejnaMena = (jednotka, mena) => jednotka.kody.some((k) => cela(k) === cela(mena));

// Za co se na burzách běžně obchoduje, kromě běžných měn. Jinou zkratku u částky („CR“) průvodce sám za měnu nevezme.
const PROTIMENY = new Set([...KRYPTO_MENY, 'BUSD', 'FDUSD', 'TUSD', 'USDP', 'PYUSD', 'USDS', 'DAI', 'EURI', 'EURT', 'EURR', 'SOL', 'XRP', 'TRX', 'DOGE', 'DOT']);
export const jeProtimena = (mena) => jeFiat(cela(mena)) || PROTIMENY.has(cela(mena));

/* ---------- Mince u množství ---------- */

const jeNazev = (t) => /\p{Ll}/u.test(t) && t.replace(/\s/g, '').length >= 5;

/**
 * Kterého aktiva se řádek týká, když je u množství napsaná mince („20000000SHIB“ a pár „SHIBEUR“).
 * U cenných papírů se hlídá jen to, že množství není v penězích.
 * @returns {{ aktivum: string, rozpor: null | { text: string, kod: string } }} rozpor = u množství je napsané něco jiného
 */
export function aktivumZMnozstvi(aktivum, mnozstvi, druh) {
  const jednotka = jednotkaCisla(mnozstvi);
  const kod = jednotka?.kod && cela(jednotka.kod);
  const penize = Boolean(jednotka?.kody.some((k) => jeFiat(cela(k))));
  if (!jednotka || (!kod && !penize)) return { aktivum, rozpor: null };
  const zapsane = druh === 'cenny-papir' ? String(aktivum).trim().toUpperCase() : normalizujKod(aktivum);
  if (penize) return { aktivum, rozpor: jednotka.kody.some((k) => cela(k) === zapsane) ? null : { text: jednotka.text, kod: kod ?? jednotka.text } };
  if (druh === 'cenny-papir' || zapsane === kod || jeNazev(jednotka.text)) return { aktivum, rozpor: null };
  if (!zapsane || jeNazev(String(aktivum))) return { aktivum: kod, rozpor: null };
  // Obchodní pár „SHIBEUR“ nebo „BTC/USDT“: kupuje se první z dvojice.
  const [zaklad, ...zbytek] = String(aktivum).trim().split(/[\s/_:-]+/);
  const jePar = zbytek.length ? normalizujKod(zaklad) === kod : zapsane.startsWith(kod) && jeProtimena(zapsane.slice(kod.length));
  return jePar ? { aktivum: kod, rozpor: null } : { aktivum, rozpor: { text: jednotka.text, kod } };
}

/* ---------- Sloupec s měnou, která je napsaná u čísel ---------- */

const PRIPONA = ' (měna u čísla)';
/** Název sloupce, který průvodce doplní k číslům ze sloupce `nazev`. */
export const nazevMenyUCisla = (nazev) => `${nazev}${PRIPONA}`;
/** Ke kterému sloupci doplněný sloupec patří; null = je to sloupec přímo ze souboru. */
export const sloupecCisel = (nazev) => (String(nazev ?? '').endsWith(PRIPONA) ? nazev.slice(0, -PRIPONA.length) : null);
