// Co se mi mění v roce 2027 – HTML výsledku. Sdílí ho prohlížeč (app.js) i build (11tydata).
import { datum } from '../../js/format.js';
import { esc } from '../../js/graf.js';
import { STAVY_PREDPISU, stitekZmeny } from './vyber.js';

export const ikona = (id, sprite) => `<svg class="ikona" aria-hidden="true" focusable="false"><use href="${esc(sprite)}#${esc(id)}"/></svg>`;

/** Text z datového souboru: čísla, data a jednotky se nezalomí. */
const txt = (t) => esc(t.replace(/(\d\.?) (?=\d|Kč|%|let|roky|měs)/g, '$1\u00a0'));

const zmen = (n) => `${n} ${n === 1 ? 'změna' : n >= 2 && n <= 4 ? 'změny' : 'změn'}`;

/** Jedna změna jako karta. `odkazy` = [{ id nástroje, nazev, url }]. */
export function zmenaHtml(z, { dnes, sprite, odkazy, uroven = 3 }) {
  const s = stitekZmeny(z, dnes);
  const n = z.nastroj && odkazy.find((o) => o.id === z.nastroj);
  const odkdy = z.ucinnost
    ? `${datum(z.ucinnost)} (${STAVY_PREDPISU[z.stavPredpisu]})`
    : `Zatím není jisté (${STAVY_PREDPISU[z.stavPredpisu]})`;
  return `<li class="card zmena" id="zmena-${esc(z.id)}" data-zmena="${esc(z.id)}">
  <div class="zmena-hlava"><h${uroven}>${txt(z.nazev)}</h${uroven}><span class="badge ${s.trida}">${ikona(s.ikona, sprite)}${esc(s.text)}</span></div>
  <p class="zmena-pro-me">${txt(z.proMe)}</p>
  <dl class="zmena-udaje">
    <div><dt>Dosud</dt><dd>${txt(z.pred)}</dd></div>
    <div class="zmena-nove"><dt>${z.stavPredpisu === 'v-procesu' ? 'Návrh' : 'Nově'}</dt><dd>${txt(z.po)}</dd></div>
    <div><dt>Od kdy</dt><dd>${esc(odkdy)}</dd></div>
    <div><dt>Co udělat</dt><dd>${txt(z.coUdelat ?? 'Nic, změna se tě dotkne sama.')}${z.doKdy ? ` <strong class="zmena-termin">${txt(z.doKdy)}.</strong>` : ''}</dd></div>
  </dl>
  ${z.poznamka ? `<p class="note">${ikona('ikona-info', sprite)}<span>${txt(z.poznamka)}</span></p>` : ''}
  <p class="zmena-odkazy"><span>Zdroj: <a href="${esc(z.zdroj.url)}">${esc(z.zdroj.nazev)}</a></span>${n ? `<a class="zmena-nastroj" href="${esc(n.url)}">Otevřít nástroj ${esc(n.nazev)}</a>` : ''}</p>
</li>`;
}

function shrnuti(zmeny) {
  if (!zmeny.length) return 'Z ověřených změn se tě podle odpovědí žádná netýká. Zkus zaškrtnout i další možnosti, které na tebe sedí.';
  const navrhu = zmeny.filter((z) => z.stavPredpisu !== 'vyhlaseno').length;
  const navrhy = navrhu === 1 ? ' Jedna z nich je zatím jen návrh, poznáš to podle štítku.' : navrhu ? ` Zatím jen návrh jsou ${navrhu} z nich, poznáš to podle štítku.` : '';
  return `Nahoře je to, co má na tebe největší dopad.${navrhy}`;
}

/** Celý výsledek. */
export function vysledekHtml(zmeny, odpovedi, pravidla, { dnes, sprite, odkazy, ukazka = false }) {
  const nazvy = pravidla.skupiny.filter((s) => odpovedi.skupiny.includes(s.id)).map((s) => s.nazev);
  return `<section class="result" id="vysledek" aria-labelledby="vysledek-nadpis"${ukazka ? ' data-ukazka' : ''}>
  <div class="result-top">
    <div>
      <p class="result-kicker">${ukazka ? 'Ukázka výsledku' : 'Tvůj přehled'}</p>
      <h2 id="vysledek-nadpis" tabindex="-1">${ukazka ? 'V ukázce najdeš' : `V roce ${pravidla.rok} se tě týká`}</h2>
      <p class="big-num" data-vysledek-cislo>${esc(zmen(zmeny.length))}</p>
    </div>
    <svg class="result-art" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><use href="${esc(sprite)}#kategorie-2027"/></svg>
  </div>
  <ul class="scenario">${nazvy.map((t) => `<li class="badge badge-plain">${esc(t)}</li>`).join('')}</ul>
  <p class="result-expl">${esc(shrnuti(zmeny))}</p>
</section>
${zmeny.length ? `<ol class="zmeny-seznam">${zmeny.map((z) => zmenaHtml(z, { dnes, sprite, odkazy })).join('')}</ol>` : ''}`;
}
