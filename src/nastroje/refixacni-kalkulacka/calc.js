// Refixační kalkulačka – výpočet (bez DOM). Anuitu, zůstatek a úroky počítá sdílený modul Bydlometru
// (bydlometr/js/mortgage.js: měsíční úročení, sazba / 12), tady je jen to, co je pro refixaci navíc.
// Sazby přicházejí ze sazby.json, lhůty z rules.json.
import { annuityPayment, balanceAfter, interestPaidInMonths, monthsBetween } from '../bydlometr/js/mortgage.js';

/* ---------- data ---------- */

const dva = (n) => String(n).padStart(2, '0');

/** Je text skutečné datum RRRR-MM-DD (ne třeba 31. 2.)? */
export function jeDatum(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  if (!m) return false;
  const [y, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return y >= 2000 && y <= 2100 && mes >= 1 && mes <= 12 && d >= 1 && d <= new Date(Date.UTC(y, mes, 0)).getUTCDate();
}

/**
 * Posune datum o n měsíců (i zpět). Den zůstává stejný; když v cílovém měsíci není, platí poslední den
 * měsíce (§ 605 odst. 2 občanského zákoníku): 31. 5. − 3 měsíce = 28. 2., v přestupném roce 29. 2.
 */
export function posunMesice(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const celkem = y * 12 + (m - 1) + n;
  const rok = Math.floor(celkem / 12);
  const mesic = celkem - rok * 12 + 1;
  const posledni = new Date(Date.UTC(rok, mesic, 0)).getUTCDate();
  return `${rok}-${dva(mesic)}-${dva(Math.min(d, posledni))}`;
}

/** Kolik měsíčních splátek proběhne do konce fixace. Den splátky neznáme, proto zaokrouhlujeme na celé měsíce. */
export const splatekDoKonce = (dnes, konec) => Math.round(monthsBetween(dnes, konec));

/* ---------- úvěr ---------- */

/** Předvyplněná sazba pro délku fixace: první skupina ČNB, do které se délka vejde. */
export function sazbaProFixaci(roky, sazby) {
  const s = sazby.skupiny.find((x) => roky <= x.doLet);
  if (!s) throw new RangeError(`Pro fixaci na ${roky} let nejsou sazby.`);
  return s.sazba;
}

const setiny = (x) => Math.round(x * 100) / 100;

/** Předvyplněné sazby scénářů: průměr pro zvolenou fixaci a o rozpětí níž a výš (nejníž 0 %). */
export function sazbyScenaru(roky, sazby) {
  const stred = sazbaProFixaci(roky, sazby);
  return {
    nizsi: Math.max(0, setiny(stred - sazby.rozpetiBodu)),
    stredni: stred,
    vyssi: setiny(stred + sazby.rozpetiBodu),
  };
}

/** Zůstatek a zbývající doba ke dni konce fixace. */
export function kRefixaci({ zustatek, sazba, zbyvaMesicu, dnes, konecFixace }) {
  const splatek = splatekDoKonce(dnes, konecFixace);
  return { splatek, zustatek: balanceAfter(zustatek, sazba, zbyvaMesicu, splatek), zbyvaMesicu: zbyvaMesicu - splatek };
}

/** Za kolik měsíců se zůstatek splatí při dané splátce (poslední splátka může být nižší). null = nikdy. */
export function dobaSplaceni(zustatek, sazba, splatka) {
  if (zustatek <= 0) return 0;
  const r = sazba / 1200;
  if (splatka <= zustatek * r) return null;
  const n = r === 0 ? zustatek / splatka : -Math.log(1 - (zustatek * r) / splatka) / Math.log(1 + r);
  return Math.ceil(n - 1e-6);
}

const koruny = (x) => Math.round(x);

/**
 * Celý výpočet. Splátky zaokrouhlujeme na celé koruny a rozdíly počítáme ze zaokrouhlených splátek,
 * aby rozdíl za rok byl přesně dvanáctinásobek rozdílu za měsíc.
 * @param {object} v zustatek, sazba, zbyvaMesicu (ode dneška), dnes, konecFixace, fixaceLet,
 *   zustatekKonec (null = dopočítat), sazby {nizsi, stredni, vyssi}, sazbyFixaci {roky: sazba|null},
 *   soucasnaSplatka (null = nezadáno), mimoradna
 */
export function spocitej(v, pravidla) {
  const konec = kRefixaci(v);
  const zustatek = v.zustatekKonec ?? konec.zustatek;
  const n = konec.zbyvaMesicu;
  const dnesni = koruny(annuityPayment(v.zustatek, v.sazba, v.zbyvaMesicu));
  const mesicuVRoce = Math.min(12, n);
  const mesicuFixace = Math.min(v.fixaceLet * 12, n);

  const scenare = Object.entries(v.sazby).map(([id, sazba]) => {
    const splatka = koruny(annuityPayment(zustatek, sazba, n));
    const rozdil = splatka - dnesni;
    return { id, sazba, splatka, rozdilMesic: rozdil, rozdilRok: rozdil * mesicuVRoce, rozdilFixace: rozdil * mesicuFixace };
  });

  const fixace = pravidla.fixace.porovnaniLet.map((roky) => {
    const sazba = v.sazbyFixaci[roky];
    if (sazba === null || sazba === undefined) return { roky, sazba: null };
    const mesicu = Math.min(roky * 12, n);
    return {
      roky, sazba, mesicu,
      splatka: koruny(annuityPayment(zustatek, sazba, n)),
      uroky: koruny(interestPaidInMonths(zustatek, sazba, n, mesicu)),
      zustatek: koruny(balanceAfter(zustatek, sazba, n, mesicu)),
      doplaceno: roky * 12 >= n,
    };
  });

  const poSplatce = Math.max(0, zustatek - v.mimoradna);
  const mimoradna = scenare.map(({ id, sazba, splatka }) => {
    const nova = koruny(annuityPayment(poSplatce, sazba, n));
    const doba = dobaSplaceni(poSplatce, sazba, annuityPayment(zustatek, sazba, n));
    return { id, sazba, bez: splatka, s: nova, pokles: splatka - nova, dobaMesicu: doba, zkraceniMesicu: n - doba };
  });

  const kontrola = v.soucasnaSplatka == null ? null : {
    zadana: v.soucasnaSplatka,
    dopoctena: dnesni,
    rozdil: koruny(v.soucasnaSplatka) - dnesni,
    sedi: Math.abs(v.soucasnaSplatka - dnesni) <= (dnesni * pravidla.vstupy.toleranceSplatkyProcent) / 100,
  };

  return {
    konec: { splatek: konec.splatek, dopocteno: konec.zustatek, zustatek, zbyvaMesicu: n },
    dnesni, scenare, fixace, mimoradna, poSplatce, kontrola, mesicuFixace, mesicuVRoce,
  };
}

/* ---------- termíny ze zákona ---------- */

/**
 * Termíny odvozené od konce fixace. `sdeleno` = den, kdy banka novou sazbu sdělila (null = zatím nevíme,
 * bere se poslední den, kdy to podle zákona musí udělat).
 * Bezplatné období běží od skutečného sdělení, takže při dřívějším sdělení skončí před koncem fixace.
 * Za pozdní bereme sdělení až tehdy, když lhůta počítaná od něj skončí po konci fixace. Jak lhůtu počítat zpětně,
 * zákon neříká: u konce měsíce může sdělení přijít po `sdeleniDo`, a přitom být přesně na čas (`sporne`).
 */
export function terminy(konecFixace, sdeleno, pravidla) {
  const t = pravidla.terminy;
  const sdeleniDo = posunMesice(konecFixace, -t.sdeleniSazby.mesicuPredKoncem);
  const od = sdeleno || sdeleniDo;
  const pozde = Boolean(sdeleno) && posunMesice(sdeleno, t.sdeleniSazby.mesicuPredKoncem) > konecFixace;
  const novePravidlo = konecFixace > t.opozdeneSdeleni.konecFixacePo;
  return {
    konecFixace,
    sdeleniDo,
    bezPoplatkuOd: od,
    bezPoplatkuDo: posunMesice(od, t.bezPoplatku.mesicuOdSdeleni),
    znameSdeleni: Boolean(sdeleno),
    pozde,
    sporne: Boolean(sdeleno) && !pozde && sdeleno > sdeleniDo,
    novePravidlo,
    // Novela č. 217/2026 Sb.: při pozdním sdělení platí nová sazba až 3 měsíce po něm
    novaSazbaOd: pozde && novePravidlo ? posunMesice(sdeleno, t.opozdeneSdeleni.mesicuOdSdeleni) : null,
  };
}
