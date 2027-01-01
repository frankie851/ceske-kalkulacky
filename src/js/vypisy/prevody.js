// Převody mezi vlastními účty (čistý ES modul bez DOM).
// Výběr kryptoaktiva z jedné platformy a jeho vklad na jinou není prodej. Modul navrhne dvojice
// výběr → vklad podle aktiva, množství (po odečtení poplatku) a času. Návrh uživatel potvrdí nebo
// zruší; samotný výběr se jako prodej nepočítá nikdy.
import { jeKryptoPohyb } from './transakce.js';

const ms = (cas) => Date.parse(`${cas}Z`);

/**
 * @param {Array} transakce – jednotné záznamy
 * @param {{ maxHodin: number, maxHodinPredem: number, maxPodilPoplatku: number }} nastaveni – z pravidel nástroje:
 *   maxHodin – do kolika hodin po výběru musí vklad dorazit,
 *   maxHodinPredem – o kolik hodin smí být vklad „dřív“ (různé časové zóny výpisů),
 *   maxPodilPoplatku – o jakou část množství smí být vklad menší (síťový poplatek)
 * @returns {Array<{ klic, vyber, vklad, aktivum, odeslano, prijato, rozdil, hodin }>} návrhy dvojic (id záznamů)
 */
export function navrhniPrevody(transakce, nastaveni) {
  const { maxHodin, maxHodinPredem, maxPodilPoplatku } = nastaveni;
  const vybery = transakce.filter((t) => (t.typ === 'vyber' || t.typ === 'prevod-ven') && jeKryptoPohyb(t));
  const vklady = transakce.filter((t) => t.typ === 'vklad' && jeKryptoPohyb(t));
  const kandidati = [];
  for (const v of vybery) {
    for (const k of vklady) {
      if (k.aktivum !== v.aktivum) continue;
      if (k.platforma === v.platforma && k.soubor === v.soubor) continue;
      const hodin = (ms(k.cas) - ms(v.cas)) / 3600000;
      if (hodin < -maxHodinPredem || hodin > maxHodin) continue;
      const tolerance = v.mnozstvi * 1e-9;
      if (k.mnozstvi > v.mnozstvi + tolerance) continue;
      const rozdil = Math.max(0, v.mnozstvi - k.mnozstvi);
      if (rozdil > v.mnozstvi * maxPodilPoplatku + tolerance) continue;
      kandidati.push({ v, k, hodin, rozdil, skore: rozdil / v.mnozstvi * 1000 + Math.abs(hodin) });
    }
  }
  kandidati.sort((a, b) => a.skore - b.skore);
  const pouzite = new Set();
  const pary = [];
  for (const c of kandidati) {
    if (pouzite.has(c.v.id) || pouzite.has(c.k.id)) continue;
    pouzite.add(c.v.id); pouzite.add(c.k.id);
    pary.push({
      klic: `${c.v.id}→${c.k.id}`, vyber: c.v.id, vklad: c.k.id, aktivum: c.v.aktivum,
      odeslano: c.v.mnozstvi, prijato: c.k.mnozstvi, rozdil: c.rozdil, hodin: Math.round(c.hodin * 10) / 10,
    });
  }
  return pary.sort((a, b) => {
    const ca = transakce.find((t) => t.id === a.vyber).cas; const cb = transakce.find((t) => t.id === b.vyber).cas;
    return ca < cb ? -1 : ca > cb ? 1 : 0;
  });
}

/**
 * Rozdělí návrhy podle rozhodnutí uživatele.
 * @param {Array} navrhy – z navrhniPrevody
 * @param {Record<string,'potvrzeno'|'zruseno'>} rozhodnuti – podle klíče dvojice
 * @returns {{ platne: Array, zrusene: Array }} platné = potvrzené i dosud nerozhodnuté (ty mají cekaNaPotvrzeni)
 */
export function rozdelPrevody(navrhy, rozhodnuti = {}) {
  const platne = []; const zrusene = [];
  for (const n of navrhy) {
    const r = rozhodnuti[n.klic];
    if (r === 'zruseno') zrusene.push(n);
    else platne.push({ ...n, cekaNaPotvrzeni: r !== 'potvrzeno' });
  }
  return { platne, zrusene };
}
