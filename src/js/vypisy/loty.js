// Loty: jednotlivé nákupy a jejich přiřazení k prodejům (čistý ES modul bez DOM).
//
// „Lot“ = jeden konkrétní nákup (datum, množství, cena). Časový test se posuzuje u každého lotu
// zvlášť, proto se každý prodej rozdělí na kusy podle lotů, ze kterých se prodávalo.
//
// Model:
// - Jedna zásoba na druh a aktivum přes všechny platformy. Akcie DASH a kryptoaktivum DASH jsou dvě různé
//   věci, i když mají stejnou zkratku. Poplatky a směny v kryptu berou vždy ze zásoby kryptoaktiv. Vklady a výběry mezi vlastními účty zásobu
//   nemění (výběr není prodej), proto se loty mezi platformami nestěhují.
// - Lot vzniká nákupem, směnou (získané aktivum), odměnou (bez ceny) a ručně doplněným nákupem.
// - Lot ubývá prodejem, směnou (odevzdané aktivum), poplatkem placeným v kryptu a výběrem,
//   u kterého uživatel řekl, že aktivum odešlo z jeho majetku.
// - Prodej, na který zásoba nestačí, dostane kus s problémem „chybi-nakup“.
// - Metoda přiřazení: 'fifo' (nejstarší nákup první). U metody 'prumer' se nákupy přiřazují také od
//   nejstaršího (kvůli časovému testu), ale cena za kus je vážený průměr cen všech držených kusů.
import { jeFiat, seradTransakce, poplatkyTransakce } from './transakce.js';

export const METODY = Object.freeze(['fifo', 'prumer']);

const EPS = 1e-9;
const jeNula = (n, meritko = 1) => Math.abs(n) <= EPS * Math.max(1, Math.abs(meritko));

/** Klíč zásoby. Zkratka sama nestačí: akcie a kryptoaktivum ji mohou mít stejnou. */
export const klicZasoby = (druh, aktivum) => `${druh}|${aktivum}`;

/**
 * @param {Array} ocenene – záznamy z ocenTransakce (mají hodnotaKc, poplatekKc)
 * @param {object} [p]
 * @param {'fifo'|'prumer'} [p.metoda]
 * @param {Array<{vyber:string, vklad:string, rozdil:number}>} [p.prevody] – platné dvojice převodů mezi vlastními účty
 * @param {Record<string,'pryc'|'vlastni'>} [p.povahy] – u nespárovaných výběrů: 'pryc' = aktivum odešlo z majetku
 * @returns {{ loty: Array, realizace: Array, odchody: Array, souhrn: object }}
 */
export function sestavLoty(ocenene, { metoda = 'fifo', prevody = [], povahy = {} } = {}) {
  if (!METODY.includes(metoda)) throw new Error(`Neznámá metoda přiřazení nákupů: ${metoda}`);
  const zasoby = new Map(); // klicZasoby(druh, aktivum) → loty v pořadí nabytí
  const loty = [];
  const realizace = [];
  const odchody = [];
  const souhrn = { odmeny: 0, dividendy: 0, poplatkyVKryptu: 0, vyberyBezParu: 0, vkladyBezParu: 0, nepocitane: [] };
  const vyberVParu = new Map(prevody.map((x) => [x.vyber, x]));
  const vkladVParu = new Set(prevody.map((x) => x.vklad));

  const zasoba = (druh, aktivum) => {
    const klic = klicZasoby(druh, aktivum);
    if (!zasoby.has(klic)) zasoby.set(klic, []);
    return zasoby.get(klic);
  };

  function prumeruj(druh, aktivum) {
    if (metoda !== 'prumer') return;
    const drzene = zasoba(druh, aktivum).filter((l) => l.zbyva > 0 && l.jednotkovaCena != null);
    const kusu = drzene.reduce((s, l) => s + l.zbyva, 0);
    if (!kusu) return;
    const prumer = drzene.reduce((s, l) => s + l.zbyva * l.jednotkovaCena, 0) / kusu;
    for (const l of drzene) l.jednotkovaCena = prumer;
  }

  function pridejLot(t, aktivum, mnozstvi, cenaKc, puvod) {
    if (!(mnozstvi > 0)) return null;
    const lot = {
      id: `lot-${loty.length + 1}`, txId: t.id, aktivum, druh: t.druh, platforma: t.platforma, datum: t.datum, cas: t.cas,
      mnozstvi, zbyva: mnozstvi, cenaKc: cenaKc ?? null, jednotkovaCena: cenaKc == null ? null : cenaKc / mnozstvi,
      puvod, rucni: Boolean(t.rucni),
    };
    loty.push(lot);
    zasoba(t.druh, aktivum).push(lot);
    prumeruj(t.druh, aktivum);
    return lot;
  }

  /** Odebere množství ze zásoby od nejstaršího lotu. Vrací kusy { lot|null, mnozstvi, nakladyKc|null }. */
  function odeber(druh, aktivum, mnozstvi) {
    const kusy = [];
    let zbyva = mnozstvi;
    for (const lot of zasoba(druh, aktivum)) {
      if (jeNula(zbyva, mnozstvi)) break;
      if (jeNula(lot.zbyva, lot.mnozstvi)) continue;
      const q = Math.min(lot.zbyva, zbyva);
      kusy.push({ lot, mnozstvi: q, nakladyKc: lot.jednotkovaCena == null ? null : lot.jednotkovaCena * q });
      lot.zbyva -= q;
      if (jeNula(lot.zbyva, lot.mnozstvi)) lot.zbyva = 0;
      zbyva -= q;
    }
    if (!jeNula(zbyva, mnozstvi)) kusy.push({ lot: null, mnozstvi: zbyva, nakladyKc: null });
    return kusy;
  }

  /** Poplatek placený kryptoaktivem: ubere ze zásoby, daňově ho nástroj nepočítá. */
  function spotrebujPoplatek(druh, aktivum, mnozstvi) {
    if (!(mnozstvi > 0) || jeFiat(aktivum)) return;
    odeber(druh, aktivum, mnozstvi);
    souhrn.poplatkyVKryptu++;
  }

  /** Prodej nebo odevzdaná strana směny. vydajeKc = poplatek v Kč, který patří mezi výdaje prodeje. */
  function prodej(t, aktivum, mnozstvi, vydajeKc) {
    const kusy = odeber(t.druh, aktivum, mnozstvi);
    const vydaje = vydajeKc ?? 0;
    kusy.forEach((k, i) => {
      const podil = k.mnozstvi / mnozstvi;
      const prijemKc = t.hodnotaKc == null ? null : t.hodnotaKc * podil;
      let problem = null;
      if (prijemKc == null) problem = 'chybi-oceneni';
      else if (!k.lot) problem = 'chybi-nakup';
      else if (k.nakladyKc == null) problem = 'chybi-cena-nakupu';
      realizace.push({
        id: `${t.id}/${i + 1}`, txId: t.id, lotId: k.lot?.id ?? null, aktivum, druh: t.druh, platforma: t.platforma,
        typ: t.typ, nakup: k.lot?.datum ?? null, prodej: t.datum, cas: t.cas, mnozstvi: k.mnozstvi,
        prijemKc, nakladyKc: k.nakladyKc, vydajeProdejeKc: vydaje * podil,
        problem, bezNakupu: !k.lot, puvodLotu: k.lot?.puvod ?? null, duvodBezOceneni: prijemKc == null ? t.bezOceneni : null,
      });
    });
  }

  for (const t of seradTransakce(ocenene)) {
    const krypto = t.druh === 'kryptoaktivum';
    // Zkratka akcie může být stejná jako kód měny (HKD, USD). Měna i poplatek „v aktivu“ se proto hledají jen u krypta.
    const jeMena = (kod) => krypto && jeFiat(kod);
    const poplatky = poplatkyTransakce(t);
    const poplatekVAktivu = (kod) => (krypto && poplatky.find((p) => p.menaPoplatku === kod)?.poplatek) || 0; // každá měna je v seznamu jednou
    /** Poplatky v Kč bez těch, které se strhly z kusů aktiv `kody`. */
    const poplatkyKc = (...kody) => poplatky.reduce((soucet, p) => soucet + (krypto && kody.includes(p.menaPoplatku) ? 0 : p.poplatekKc ?? 0), 0);
    const poplatekVJinemKryptu = () => {
      for (const p of poplatky) {
        if (!p.menaPoplatku || jeFiat(p.menaPoplatku) || p.menaPoplatku === t.aktivum || p.menaPoplatku === t.mena) continue;
        spotrebujPoplatek('kryptoaktivum', p.menaPoplatku, p.poplatek);
      }
    };
    switch (t.typ) {
      case 'nakup': {
        if (jeMena(t.aktivum)) break;
        // Poplatek stržený z nakoupeného aktiva snižuje, kolik ho přibylo; cena zůstává celá.
        // Poplatek v běžné měně se přičítá k ceně nákupu.
        const vlastni = poplatekVAktivu(t.aktivum);
        const cena = t.hodnotaKc == null ? null : t.hodnotaKc + poplatkyKc(t.aktivum);
        pridejLot(t, t.aktivum, t.mnozstvi - vlastni, cena, t.rucni ? 'rucne' : 'nakup');
        if (vlastni) souhrn.poplatkyVKryptu++;
        poplatekVJinemKryptu();
        break;
      }
      case 'prodej': {
        if (jeMena(t.aktivum)) break;
        const vlastni = poplatekVAktivu(t.aktivum);
        prodej(t, t.aktivum, t.mnozstvi, poplatkyKc(t.aktivum));
        spotrebujPoplatek(t.druh, t.aktivum, vlastni);
        poplatekVJinemKryptu();
        break;
      }
      case 'smena': {
        // Odevzdané aktivum se prodává za hodnotu směny, získané se za tutéž hodnotu nakupuje.
        const zOdevzdaneho = poplatekVAktivu(t.aktivum);
        const zeZiskaneho = poplatekVAktivu(t.mena);
        prodej(t, t.aktivum, t.mnozstvi, poplatkyKc(t.aktivum, t.mena));
        spotrebujPoplatek(t.druh, t.aktivum, zOdevzdaneho);
        if (!jeFiat(t.mena)) pridejLot(t, t.mena, t.protihodnota - zeZiskaneho, t.hodnotaKc, 'smena');
        if (zeZiskaneho) souhrn.poplatkyVKryptu++;
        poplatekVJinemKryptu();
        break;
      }
      case 'odmena': {
        if (jeMena(t.aktivum)) break;
        souhrn.odmeny++;
        pridejLot(t, t.aktivum, t.mnozstvi, null, 'odmena');
        break;
      }
      case 'dividenda':
        souhrn.dividendy++;
        break;
      case 'vklad': {
        if (!krypto || jeFiat(t.aktivum)) break;
        if (!vkladVParu.has(t.id)) souhrn.vkladyBezParu++;
        break;
      }
      case 'vyber':
      case 'prevod-ven': {
        if (!krypto || jeFiat(t.aktivum)) break;
        const par = vyberVParu.get(t.id);
        if (par) {
          spotrebujPoplatek(t.druh, t.aktivum, par.rozdil + poplatekVAktivu(t.aktivum));
        } else {
          souhrn.vyberyBezParu++;
          if (povahy[t.id] === 'pryc') {
            const kusy = odeber(t.druh, t.aktivum, t.mnozstvi);
            odchody.push({ txId: t.id, aktivum: t.aktivum, datum: t.datum, mnozstvi: t.mnozstvi, platforma: t.platforma, kusy: kusy.map((k) => ({ lotId: k.lot?.id ?? null, mnozstvi: k.mnozstvi })) });
          }
          spotrebujPoplatek(t.druh, t.aktivum, poplatekVAktivu(t.aktivum));
        }
        break;
      }
      case 'poplatek':
        spotrebujPoplatek(t.druh, t.aktivum, t.mnozstvi);
        break;
      default:
        souhrn.nepocitane.push(t.id);
    }
  }
  return { loty, realizace, odchody, souhrn };
}

/** Držené loty (zbývá z nich aspoň něco), od nejstaršího. */
export function drzeneLoty(loty) {
  return loty.filter((l) => l.zbyva > 0).map((l) => ({ ...l, zbyvaCenaKc: l.jednotkovaCena == null ? null : l.jednotkovaCena * l.zbyva }));
}
