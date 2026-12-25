// Co se mi mění v roce 2027 – čistá logika (bez DOM): které otázky položit, které změny vybrat,
// v jakém pořadí a s jakým štítkem. Obsah změn je v rules.json, tady žádný není.
//
// odpovedi: { skupiny: ['zamestnanec', …], pausal: 'pasmo1' | 'pasmo23' | 'ne', platby: 'ano' | 'ne', duchod: 'pobiram' | 'chystam' }
import { datum } from '../../js/format.js';

/** Stavy předpisu. Stejné tři se používají v src/_data/parametry.json a docs/zdroje/01-zdroje.md. */
export const STAVY_PREDPISU = {
  vyhlaseno: 'vyhlášeno ve Sbírce zákonů',
  schvaleno: 'schváleno, čeká na vyhlášení',
  'v-procesu': 'v legislativním procesu',
};

/** Dnešní datum jako RRRR-MM-DD podle hodin v zařízení. */
export function dnesIso(d = new Date()) {
  const dve = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dve(d.getMonth() + 1)}-${dve(d.getDate())}`;
}

/** Štítek změny: vyhlášená „platí“ / „platí od…“ podle data, ostatní svým stavem. */
export function stitekZmeny(zmena, dnes) {
  const popis = STAVY_PREDPISU[zmena.stavPredpisu];
  if (!popis) throw new Error(`${zmena.id}: neznámý stav předpisu ${zmena.stavPredpisu}`);
  if (zmena.stavPredpisu !== 'vyhlaseno') {
    return { text: popis[0].toUpperCase() + popis.slice(1), trida: 'badge-draft', ikona: 'ikona-tuzka' };
  }
  return zmena.ucinnost <= dnes
    ? { text: 'Platí', trida: 'badge-ok', ikona: 'ikona-overeno' }
    : { text: `Platí od ${datum(zmena.ucinnost)}`, trida: 'badge-ok', ikona: 'ikona-overeno' };
}

/** Odpověď, která plyne už ze skupin (restaurace bere peníze na místě vždy). */
function jasnaOdpoved(otazka, skupiny) {
  const klic = Object.keys(otazka.jasne ?? {}).find((s) => skupiny.includes(s));
  return klic ? otazka.jasne[klic] : null;
}

/** Doplňující otázky pro zvolené skupiny; jen ty, které změní výsledek. */
export function doplnujiciOtazky(skupiny, pravidla) {
  return pravidla.otazky.filter((o) => o.proSkupiny.some((s) => skupiny.includes(s)) && !jasnaOdpoved(o, skupiny));
}

function odpovedNa(otazka, odpovedi) {
  return jasnaOdpoved(otazka, odpovedi.skupiny) ?? odpovedi[otazka.id];
}

/** Změny pro odpovědi: největší dopad první, při stejném dopadu dřívější termín, pak pořadí v souboru. */
export function vyberZmeny(odpovedi, pravidla) {
  const otazky = Object.fromEntries(pravidla.otazky.map((o) => [o.id, o]));
  return pravidla.zmeny
    .filter((z) => z.skupiny.some((s) => odpovedi.skupiny.includes(s)))
    .filter((z) => Object.entries(z.jenKdyz ?? {}).every(([id, povolene]) => povolene.includes(odpovedNa(otazky[id], odpovedi))))
    .map((z, poradi) => ({ z, poradi }))
    .sort((a, b) => b.z.dopad - a.z.dopad
      || (a.z.termin ?? '9999').localeCompare(b.z.termin ?? '9999')
      || a.poradi - b.poradi)
    .map(({ z }) => z);
}
