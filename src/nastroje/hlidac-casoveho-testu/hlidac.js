// Hlídač časového testu – přehled držených nákupů, časová osa osvobození a simulace prodeje
// (čisté funkce, bez DOM). Pravidla osvobození se tu nepíšou: lhůtu časového testu, limity a daň
// počítají funkce kalkulačky Zdaním to? (přes src/js/vypisy/dan.js) s jejím rules.json.
import { sestavLoty, klicZasoby } from '../../js/vypisy/loty.js';
import { vyhodnotRok, lhutaCasovehoTestu, typProZdanimTo, rokDne, rokyProdeju, hraniceVyssiSazby } from '../../js/vypisy/dan.js';
import { dniMezi } from '../../js/vypisy/hodnoty.js';

const ID_SIMULACE = 'simulace';

/**
 * Držené nákupy s datem osvobození.
 * @param {Array} loty – sestavLoty().loty
 * @param {string} dnes – RRRR-MM-DD
 * @param {object} dane – rules.json kalkulačky Zdaním to?
 * @returns {Array} držené loty od nejstaršího: + { osvobozenoOd, konecLhuty, dniDoOsvobozeni, osvobozeno, zbyvaCenaKc }
 */
export function prehledLotu(loty, dnes, dane) {
  const let_ = dane.prodeje.casovyTest.let;
  return loty.filter((l) => l.zbyva > 0).map((l) => {
    const lhuta = lhutaCasovehoTestu(l.datum, let_);
    const dni = dniMezi(dnes, lhuta.osvobozenoOd);
    return {
      ...l, osvobozenoOd: lhuta.osvobozenoOd, konecLhuty: lhuta.konec,
      dniDoOsvobozeni: Math.max(0, dni), osvobozeno: dnes >= lhuta.osvobozenoOd,
      zbyvaCenaKc: l.jednotkovaCena == null ? null : l.jednotkovaCena * l.zbyva,
    };
  });
}

/**
 * Časová osa po aktivech (akcie a krypto se stejnou zkratkou jsou dvě různé položky): kolik kusů je už teď po časovém testu a kdy se uvolní další.
 * @returns {Array<{ aktivum, druh, celkem, volne, kroky: Array<{ datum, mnozstvi, kumulativne, dni }> }>}
 */
export function casovaOsa(prehled) {
  const podle = new Map();
  for (const l of prehled) {
    const klic = klicZasoby(l.druh, l.aktivum);
    if (!podle.has(klic)) podle.set(klic, { aktivum: l.aktivum, druh: l.druh, celkem: 0, volne: 0, cekajici: new Map() });
    const a = podle.get(klic);
    a.celkem += l.zbyva;
    if (l.osvobozeno) a.volne += l.zbyva;
    else a.cekajici.set(l.osvobozenoOd, { mnozstvi: (a.cekajici.get(l.osvobozenoOd)?.mnozstvi || 0) + l.zbyva, dni: l.dniDoOsvobozeni });
  }
  return [...podle.values()].sort((a, b) => a.aktivum.localeCompare(b.aktivum)).map((a) => {
    let kumulativne = a.volne;
    const kroky = [...a.cekajici.entries()].sort(([x], [y]) => (x < y ? -1 : 1)).map(([datum, k]) => {
      kumulativne += k.mnozstvi;
      return { datum, mnozstvi: k.mnozstvi, kumulativne, dni: k.dni };
    });
    return { aktivum: a.aktivum, druh: a.druh, celkem: a.celkem, volne: a.volne, kroky };
  });
}

/**
 * Roky, pro které jde ukázat roční limit a daň: letošek a dřívější roky s prodejem. Nejstarší je první celý rok,
 * ve kterém osvobození krypta platí. Starší roky měly jiná pravidla a nástroj je nezná.
 * Po Novém roce se dělá přiznání za loňsko. Když letos ještě žádný prodej není, ukáže se proto poslední rok, kde je.
 * @returns {{ letos: number, prvni: number, roky: number[], vychozi: number, sProdejem: number[], starsi: number[] }}
 *   seznamy od nejnovějšího; sProdejem = nabízené roky s prodejem, starsi = roky s prodejem, které se nepočítají
 */
export function rokyPrehledu(realizace, dnes, dane) {
  const letos = rokDne(dnes);
  const prvni = Math.min(letos, rokDne(dane.prodeje.krypto.ucinnostOd) + 1);
  const prodeje = rokyProdeju(realizace);
  const sProdejem = prodeje.filter((r) => r <= letos && r >= prvni);
  return { letos, prvni, roky: [...new Set([letos, ...sProdejem])], vychozi: sProdejem[0] ?? letos, sProdejem, starsi: prodeje.filter((r) => r < prvni) };
}

/**
 * Roční limit pro osvobození malých příjmů: kolik z něj v daném roce vyčerpaly proběhlé prodeje.
 * @returns {Array<{ druh, limit, uhrn, zbyva, splneno, prodeju, neoceneno }>} neoceneno – kolik prodejů toho roku
 *   do limitu patří, ale jejich hodnotu neznáme: úhrn je pak vyšší a zbytek limitu nižší
 */
export function rocniLimity(realizace, rok, dane, volby) {
  const v = vyhodnotRok(realizace, rok, dane, volby);
  return Object.entries(v.vysledek.uhrny).map(([druh, u]) => ({
    druh, limit: u.limit, uhrn: u.uhrnProTest, zbyva: Math.max(0, u.limit - u.uhrnProTest), splneno: u.splneno, prodeju: u.pocet,
    neoceneno: v.neuplne.limitNejisty[druh] ?? 0,
  }));
}

/** Jeden hypotetický prodej k danému dni: daň navíc oproti stavu bez něj. */
function jedenProdej({ aktivum, druh, mnozstvi, cenaZaKus, datum }, { ocenene, prevody, povahy, metoda, dane, emt }) {
  const tx = {
    id: ID_SIMULACE, typ: 'prodej', datum, cas: `${datum}T23:59:59`, druh, aktivum, mnozstvi, platforma: 'Simulace',
    protihodnota: mnozstvi * cenaZaKus, mena: 'CZK', hodnotaKc: mnozstvi * cenaZaKus, poplatek: null, menaPoplatku: null, poplatekKc: 0, bezOceneni: null,
  };
  const rok = rokDne(datum);
  // Simulovaný prodej je poslední transakcí dne; pozdější záznamy z výpisu (pokud jsou) se nepočítají.
  const drive = ocenene.filter((t) => t.datum <= datum);
  const { realizace } = sestavLoty([...drive, tx], { metoda, prevody, povahy });
  const bez = vyhodnotRok(realizace.filter((k) => k.txId !== ID_SIMULACE), rok, dane, { emt });
  const s = vyhodnotRok(realizace, rok, dane, { emt });
  const kusy = s.kusy.filter((k) => k.txId === ID_SIMULACE);
  const let_ = dane.prodeje.casovyTest.let;
  const zisk = s.vysledek.zdanitelnyRozdil - bez.vysledek.zdanitelnyRozdil;
  return {
    datum, rok, prijemKc: tx.hodnotaKc,
    kusy: kusy.map((k) => ({
      lotId: k.lotId, nakup: k.bezNakupu ? null : k.nakup, mnozstvi: k.mnozstvi, prijemKc: k.prijemKc, nakladyKc: k.nakladyKc,
      zaver: k.zaver, problem: k.problem, osvobozenoOd: k.bezNakupu ? null : lhutaCasovehoTestu(k.nakup, let_).osvobozenoOd,
    })),
    danBez: bez.vysledek.orientacniDan, danS: s.vysledek.orientacniDan,
    danNavic: s.vysledek.orientacniDan - bez.vysledek.orientacniDan,
    zdanitelnyZiskNavic: Math.round(zisk * 100) / 100,
    // Prodej může překročit roční limit a zdanit i dřívější letošní prodeje, které limit dosud osvobozoval.
    limitPadl: Object.keys(s.vysledek.uhrny).filter((d) => bez.vysledek.uhrny[d].splneno && !s.vysledek.uhrny[d].splneno && bez.vysledek.uhrny[d].pocet > 0),
    uhrny: s.vysledek.uhrny, uhrnyBez: bez.vysledek.uhrny, neoceneno: s.neuplne.limitNejisty[druh] ?? 0,
    typZT: typProZdanimTo({ druh, aktivum }, emt),
    neurcite: kusy.some((k) => k.zaver === 'nelze-urcit') || s.neuplne.danNeurcena,
    chybiNakup: kusy.filter((k) => k.problem === 'chybi-nakup').reduce((a, k) => a + k.mnozstvi, 0),
  };
}

/**
 * Simulace „co když prodám X kusů“.
 * @param {{ aktivum, druh, mnozstvi, cenaZaKus, datum }} vstup – datum prodeje (výchozí dnešek), cena v Kč za kus
 * @param {{ ocenene, prevody, povahy, metoda, dane, emt }} kontext – z jadro.js → spocitej() a pravidel Zdaním to?
 * @param {{ maxKroku?: number }} [volby]
 * @returns {object|null} výsledek prodeje k datu + `cekani`: co se změní, když se s prodejem počká
 *   na osvobození dalších použitých nákupů (stejná cena, žádné jiné prodeje mezi tím) + `vyssiSazba`.
 */
export function simulujProdej(vstup, kontext, { maxKroku = 6 } = {}) {
  if (!(vstup?.mnozstvi > 0) || !(vstup?.cenaZaKus >= 0) || !vstup.aktivum || !/^\d{4}-\d{2}-\d{2}$/.test(vstup.datum ?? '')) return null;
  const ted = jedenProdej(vstup, kontext);
  const data = [...new Set(ted.kusy.map((k) => k.osvobozenoOd).filter((d) => d && d > vstup.datum))].sort();
  const vybrana = data.length > maxKroku ? [...data.slice(0, maxKroku - 1), data[data.length - 1]] : data;
  const cekani = vybrana.map((datum) => {
    const p = jedenProdej({ ...vstup, datum }, kontext);
    return {
      datum, dni: dniMezi(vstup.datum, datum), rok: p.rok, jinyRok: p.rok !== ted.rok,
      danNavic: p.danNavic, usetris: ted.danNavic - p.danNavic, neurcite: p.neurcite,
      osvobozenoKusu: p.kusy.filter((k) => k.zaver === 'osvobozeno-cas').reduce((a, k) => a + k.mnozstvi, 0),
    };
  });
  const sazba = kontext.dane.dane.sazba;
  const hranice = hraniceVyssiSazby(kontext.dane, ted.rok);
  const vyssiSazba = {
    sazba: sazba.vyssiSazba.hodnota, hranice,
    danNejvys: Math.round(Math.max(0, ted.zdanitelnyZiskNavic) * sazba.vyssiSazba.hodnota),
  };
  return { ...ted, cekani, vyssiSazba, vynechanoKroku: data.length - vybrana.length };
}

/** Kolik kusů aktiva jde prodat k danému dni tak, aby všechny byly po časovém testu. */
export function volneKusy(prehled, aktivum, druh = 'kryptoaktivum') {
  return prehled.filter((l) => l.aktivum === aktivum && l.druh === druh && l.osvobozeno).reduce((a, l) => a + l.zbyva, 0);
}
