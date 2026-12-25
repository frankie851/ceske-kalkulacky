// Dohodář 2027 – texty a HTML výsledku. Sdílí je prohlížeč (ui.js) i build (dohodar-2027.11tydata.js).
import { kc, datum } from '../../js/format.js';
import { esc } from '../../js/graf.js';
import { spocitejMesic, spocitejRok, kousekNadHranici } from './vypocet.js';

const TYPY = {
  dpp: { zkratka: 'DPP', nazev: 'dohoda o provedení práce' },
  dpc: { zkratka: 'DPČ', nazev: 'dohoda o pracovní činnosti' },
};
const mesicu = (n) => `${n} ${n === 1 ? 'měsíc' : n <= 4 ? 'měsíce' : 'měsíců'}`;
const minus = (n) => (n ? `−${kc(n)}` : kc(0));
const rozdil = (n) => (n > 0 ? `+${kc(n)}` : n < 0 ? `−${kc(-n)}` : 'beze změny');

export const ikona = (id, sprite) => `<svg class="ikona" aria-hidden="true" focusable="false"><use href="${esc(sprite)}#${esc(id)}"/></svg>`;

/** Tabulka se stejnými třídami jako makro `tabulka` (komponenty/vysledky.njk). Buňky jsou už hotový text. */
function tabulka({ caption, popisek, sloupce, radky, stack = true, soucty = [] }) {
  return `<div class="table-wrap" role="region" aria-label="Tabulka: ${esc(popisek)}" tabindex="0"><table${stack ? ' class="stack-table"' : ''}>
<caption>${esc(caption)}</caption>
<thead><tr>${sloupce.map((s, i) => `<th scope="col"${i ? ' class="r"' : ''}>${esc(s)}</th>`).join('')}</tr></thead>
<tbody>${radky.map((r, ri) => `<tr${soucty.includes(ri) ? ' class="hl"' : ''}>${r.map((b, i) => (i ? `<td class="r"${stack ? ` data-label="${esc(sloupce[i])}"` : ''}>${esc(b)}</td>` : `<th scope="row">${esc(b)}</th>`)).join('')}</tr>`).join('')}</tbody>
</table></div>`;
}

const notice = (typ, titulek, obsah, sprite) => `<aside class="notice${typ === 'info' ? ' notice-info' : ''}" aria-label="${esc(titulek)}">${ikona(typ === 'info' ? 'ikona-info' : 'ikona-vystraha', sprite)}<div><p><strong>${esc(titulek)}</strong></p>${obsah.map((t) => `<p>${esc(t)}</p>`).join('')}</div></aside>`;

/** Všechny výsledky pohromadě. */
export function modelDohody(vstup, pravidla) {
  const p = pravidla.parametry.roky[pravidla.rok];
  const pMinule = pravidla.parametry.roky[pravidla.rokSrovnani];
  return {
    vstup, p,
    mesic: spocitejMesic(vstup, p),
    minule: spocitejMesic(vstup, pMinule),
    rok: vstup.jine ? null : spocitejRok(vstup, p),
    nad: kousekNadHranici(vstup, p, pravidla.upozornitNadHraniciDo),
  };
}

function vysvetleni({ mesic: m, vstup }) {
  const t = TYPY[vstup.typ];
  const veta = m.plati
    ? `Od ${kc(m.hranice)} měsíčně se z ${t.zkratka} platí sociální a zdravotní pojištění. Tvoje odměna na tu hranici dosáhne.`
    : `Pojistné se z ${t.zkratka} platí až od ${kc(m.hranice)} měsíčně. Tvoje odměna je pod hranicí, takže se neplatí.`;
  let dan;
  if (!m.dan) dan = 'Daň vychází po slevách nula.';
  else if (vstup.prohlaseni) dan = `Záloha na daň (průběžná měsíční platba daně) po slevách je ${kc(m.dan)}.`;
  else dan = `Bez podepsaného prohlášení se strhne záloha na daň (průběžná měsíční platba daně) ${kc(m.dan)} bez jakékoli slevy.`;
  return `${veta} ${dan}`;
}

function rozpad({ mesic: m, vstup, p }) {
  const radky = [['Hrubá odměna', kc(m.odmena)]];
  if (m.plati) {
    radky.push([m.slevaDuchodce ? 'Sociální pojištění po slevě pro pracující důchodce' : 'Sociální pojištění', minus(m.socialni)]);
    radky.push(['Zdravotní pojištění', minus(m.zdravotni)]);
    if (m.doplatek) radky.push([`Doplatek zdravotního pojištění do minimální mzdy ${kc(p.minimalniMzda)}`, minus(m.doplatek)]);
  } else radky.push(['Sociální a zdravotní pojištění', kc(0)]);
  if (vstup.prohlaseni) {
    radky.push(['Daň před slevami', kc(m.danPred)]);
    radky.push(['Sleva na poplatníka (má na ni nárok každý)', kc(m.slevaPoplatnik)]);
    if (m.slevaStudent) radky.push(['Sleva na studenta', kc(m.slevaStudent)]);
  }
  radky.push([vstup.prohlaseni ? 'Záloha na daň po slevách' : 'Záloha na daň (bez slev)', minus(m.dan)]);
  radky.push(['Čistá odměna', kc(m.cista)]);
  const soucty = [radky.length - 1];
  if (m.vlastniZdravotni) {
    radky.push(['Zdravotní pojištění, které si platíš ze svého', minus(m.vlastniZdravotni)], ['Zbude ti', kc(m.zbude)]);
    soucty.push(radky.length - 1);
  }
  const firma = [
    ['Hrubá odměna', kc(m.odmena)],
    ['Sociální pojištění', kc(m.firmaSocialni)],
    ['Zdravotní pojištění', kc(m.firmaZdravotni)],
    ['Celkový náklad', kc(m.naklad)],
  ];
  return { radky, soucty, firma };
}

function srovnani({ mesic: a, minule: b }, pravidla) {
  const radek = (nazev, x, y) => [nazev, kc(x), kc(y), rozdil(y - x)];
  const radky = [
    radek('Pojistné zaměstnance', b.pojistne, a.pojistne),
    [b.druhDane === 'srazka' ? 'Daň (2026 srážková, 2027 záloha)' : 'Daň (záloha)', kc(b.dan), kc(a.dan), rozdil(a.dan - b.dan)],
    radek('Čistá odměna', b.cista, a.cista),
  ];
  const soucty = [2];
  if (a.vlastniZdravotni || b.vlastniZdravotni) {
    radky.push(radek('Zdravotní pojištění ze svého', b.vlastniZdravotni, a.vlastniZdravotni), radek('Zbude ti', b.zbude, a.zbude));
    soucty.push(4);
  }
  radky.push(radek('Náklad zaměstnavatele', b.naklad, a.naklad));
  const d = a.zbude - b.zbude;
  let veta = d === 0
    ? 'Měsíčně ti zbude stejně jako v roce 2026.'
    : `Měsíčně ti zbude o ${kc(Math.abs(d))} ${d > 0 ? 'víc' : 'méně'} než v roce 2026.`;
  if (a.plati !== b.plati) veta += ` Hranice pro pojistné se zvedla z ${kc(b.hranice)} na ${kc(a.hranice)}, proto se z téhle odměny pojistné už neplatí.`;
  return { radky, soucty, veta, sloupce: ['Za měsíc', pravidla.rokSrovnani, pravidla.rok, 'Rozdíl'] };
}

/** Odpověď na „vyplatí se přiznání nebo roční zúčtování?“ */
export function rocniOdpoved(model, pravidla) {
  const { vstup, mesic: m, rok: r, p } = model;
  const t = pravidla.terminy;
  const rz = datum(t.rocniZuctovani);
  const priznani = `do ${datum(t.priznaniPapir)} na papíře, do ${datum(t.priznaniElektronicky)} elektronicky`;
  if (!r) {
    const hraniceNuly = Math.floor(p.slevaPoplatnik / p.danZakladni) * 100;
    return {
      nadpis: 'Záleží na tvých dalších příjmech',
      text: ['Bez jejich výše by jakékoli číslo mohlo zavádět, proto ho neukazujeme. Obecně platí:'],
      body: [
        `Prohlášení poplatníka můžeš mít ve stejném měsíci jen u jednoho zaměstnavatele. Slevy uplatňuješ tam.`,
        `Malou dohodu bez prohlášení (DPP pod ${kc(p.dppHranice)}, DPČ pod ${kc(p.dpcHranice)} měsíčně) do přiznání dávat nemusíš. Můžeš ji tam dát dobrovolně, pak ale všechny takové dohody z celého roku. Sražená záloha se ti započte.`,
        `Vyplatí se to hlavně tehdy, když máš za celý rok zdanitelné příjmy zhruba do ${kc(hraniceNuly)}. Do té výše totiž sleva na poplatníka celou daň smaže.`,
        `Když máš ve stejné době zaměstnání u někoho jiného a z dohody se platí pojistné, roční zúčtování ti zaměstnavatel neudělá. Přiznání podáváš povinně, pokud roční příjmy přesáhnou ${kc(p.priznaniPrijmy)}.`,
        `Zaměstnanec s podepsaným prohlášením nemusí přiznání podávat, dokud má z podnikání, nájmu a podobných zdrojů nejvýš ${kc(p.priznaniJinePrijmy)} za rok.`,
      ],
    };
  }
  const vypocet = `Za ${mesicu(vstup.mesice)} vyděláš ${kc(r.prijem)}. Roční daň po slevách je ${kc(r.dan)}, na zálohách se ti strhne ${kc(r.zaplaceno)}.`;
  if (r.preplatek <= p.rocniZuctovaniMinimum) {
    return {
      nadpis: 'Ne, nemáš co získat',
      text: [vypocet, r.preplatek > 0
        ? `Rozdíl ${kc(r.preplatek)} se z ročního zúčtování nevrací, vyplácí se jen přeplatek nad ${kc(p.rocniZuctovaniMinimum)}.`
        : 'Zálohy přesně odpovídají roční dani.', 'Jinak to bude, když si odečítáš třeba úroky z hypotéky, dary nebo spoření na stáří.'],
      body: [],
    };
  }
  if (vstup.prohlaseni) {
    return {
      nadpis: `Ano, vrátí se ti ${kc(r.preplatek)}`,
      cislo: r.preplatek,
      text: [vypocet, 'Slevy ti patří za celý rok, i když pracuješ jen část roku.'],
      body: [`Požádej zaměstnavatele o roční zúčtování do ${rz}. Je to přepočet daně za celý rok, který za tebe udělá mzdová účtárna.`],
    };
  }
  const body = [
    `Jednodušší cesta: do ${rz} podepiš u zaměstnavatele dodatečně prohlášení poplatníka za celý rok a požádej o roční zúčtování. To je přepočet daně, který za tebe udělá mzdová účtárna.`,
    `Druhá možnost: podej daňové přiznání (${priznani}). ${m.mala ? 'Uvést v něm musíš všechny takové dohody z celého roku.' : ''}`.trim(),
  ];
  if (m.mala && r.prijem > p.priznaniPrijmy) body.push(`Za rok vyděláš přes ${kc(p.priznaniPrijmy)}. Jestli kvůli tomu musíš podat přiznání i z malých dohod, zákon jasně neříká. Když prohlášení nepodepíšeš, ověř si to na finančním úřadě.`);
  if (!m.mala && r.prijem > p.priznaniPrijmy) body.push(`Pozor: když prohlášení nepodepíšeš, přiznání podat musíš, protože příjem přesáhne ${kc(p.priznaniPrijmy)}.`);
  return {
    nadpis: `Ano, můžeš dostat zpět ${kc(r.preplatek)}`,
    cislo: r.preplatek,
    text: [vypocet, 'Bez podepsaného prohlášení se ti slevy během roku nepočítají. Zpětně o ně ale nepřijdeš.'],
    body,
  };
}

function upozorneniHranice({ nad, mesic: m }, sprite) {
  if (!nad) return '';
  const zacatek = `Hranice pro pojistné je ${kc(m.hranice)}. Poslední odměna bez pojistného je ${kc(nad.stacilo)}, tedy o ${kc(nad.oKolik)} méně, než zadáváš.`;
  if (nad.rozdil > 0) {
    return notice('varovani', `Kousek nad hranicí: při odměně ${kc(nad.stacilo)} ti zbude o ${kc(nad.rozdil)} víc`, [
      `${zacatek} Čistá odměna by pak byla ${kc(nad.nizsi.cista)} místo ${kc(m.cista)}.`,
      'Placené pojistné má i výhody: počítá se do důchodu a při nemoci z něj můžeš mít nemocenskou. Odměna navíc musí odpovídat skutečně odvedené práci.',
    ], sprite);
  }
  return notice('info', 'Kousek nad hranicí, ale nižší odměna by se ti nevyplatila', [
    `${zacatek} Zdravotní pojištění by pak bylo celé na tobě (${kc(nad.nizsi.vlastniZdravotni)} měsíčně), takže by ti zbylo ${nad.rozdil === 0 ? 'stejně' : `o ${kc(-nad.rozdil)} méně`}.`,
  ], sprite);
}

const seznam = (polozky) => (polozky.length ? `<ul class="dohodar-body">${polozky.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : '');

/** Celý výsledek jako HTML. */
export function vysledekHtml(model, pravidla, { sprite, ukazka = false }) {
  const { mesic: m, vstup } = model;
  const t = TYPY[vstup.typ];
  const r = rozpad(model);
  const s = srovnani(model, pravidla);
  const o = rocniOdpoved(model, pravidla);
  const statistiky = [
    [kc(m.pojistne), 'strhne se na pojistné'],
    [kc(m.dan), 'strhne se na zálohu na daň'],
    [kc(m.naklad), 'zaplatí celkem zaměstnavatel'],
  ];
  return `<section class="result" id="vysledek" aria-labelledby="vysledek-nadpis"${ukazka ? ' data-ukazka' : ''}>
  <div class="result-top">
    <div>
      <p class="result-kicker">Pravidla ${esc(pravidla.rok)} · ${t.zkratka} · ${vstup.prohlaseni ? 's prohlášením' : 'bez prohlášení'}</p>
      <h2 id="vysledek-nadpis">Čistá odměna za měsíc</h2>
      <p class="big-num" data-vysledek-cislo>${esc(kc(m.cista))}</p>
      <p class="big-num-label">z hrubé odměny ${esc(kc(m.odmena))}</p>
    </div>
    <svg class="result-art" viewBox="0 0 96 96" aria-hidden="true" focusable="false"><use href="${esc(sprite)}#nastroj-obecny"/></svg>
  </div>
  <p class="result-expl">${esc(vysvetleni(model))}</p>
  <ul class="stats">${statistiky.map(([h, p]) => `<li class="stat"><b>${esc(h)}</b><span>${esc(p)}</span></li>`).join('')}</ul>
</section>
${m.slevaDuchodce ? notice('info', `Počítáme se slevou pro pracující důchodce: ${kc(m.slevaDuchodce)} měsíčně`, [
    'Patří ti, když máš důchodový věk a starobní důchod ti chodí v plné výši. Musíš o ni požádat zaměstnavatele, zpětně se nepřiznává.',
  ], sprite) : ''}
${m.vlastniZdravotni ? notice('varovani', `Zdravotní pojištění si platíš ze svého, zbude ti ${kc(m.zbude)}`, [
    `Dohoda pod hranicí tě zdravotně nepojistí. Když za tebe neplatí stát ani jiný zaměstnavatel, musíš zdravotní pojišťovně každý měsíc zaplatit ${kc(m.vlastniZdravotni)} (${String(model.p.zdravotniCelkem).replace('.', ',')} % z minimální mzdy).`,
  ], sprite) : ''}
${m.doplatek ? notice('info', `Doplácíš zdravotní pojištění: ${kc(m.doplatek)} měsíčně`, [
    `Zdravotní pojištění se musí zaplatit aspoň z minimální mzdy ${kc(model.p.minimalniMzda)}. Rozdíl ti zaměstnavatel strhne z odměny. Když máš ještě jinou práci, stačí, aby minima dosáhly odměny dohromady.`,
  ], sprite) : ''}
${upozorneniHranice(model, sprite)}
<section class="card" aria-labelledby="rok-nadpis" id="dohodar-rok">
  <p class="result-kicker">Vyplatí se přiznání nebo roční zúčtování?</p>
  <h2 id="rok-nadpis">${esc(o.nadpis)}</h2>
  ${o.text.map((x) => `<p>${esc(x)}</p>`).join('')}
  ${seznam(o.body)}
</section>
<section class="card" aria-labelledby="srovnani-nadpis" id="dohodar-srovnani">
  <h2 id="srovnani-nadpis">Stejná dohoda v roce ${esc(pravidla.rokSrovnani)} a ${esc(pravidla.rok)}</h2>
  <p>${esc(s.veta)}</p>
  ${tabulka({ caption: `Srovnání pravidel ${pravidla.rokSrovnani} a ${pravidla.rok}`, popisek: 'srovnání roků', sloupce: s.sloupce, radky: s.radky, soucty: s.soucty })}
</section>
<section class="card" aria-labelledby="rozpad-nadpis" id="dohodar-rozpad">
  <h2 id="rozpad-nadpis">Z čeho se to skládá</h2>
  ${tabulka({ caption: 'Od hrubé odměny k čisté', popisek: 'rozpad čisté odměny', sloupce: ['Položka', 'Za měsíc'], radky: r.radky, soucty: r.soucty, stack: false })}
  ${tabulka({ caption: 'Kolik stojí dohoda zaměstnavatele', popisek: 'náklad zaměstnavatele', sloupce: ['Položka', 'Za měsíc'], radky: r.firma, soucty: [3], stack: false })}
</section>`;
}

/** Krátká věta pro čtečky po přepočtu. */
export const oznameni = ({ mesic: m }) => `Čistá odměna ${kc(m.cista)} měsíčně, náklad zaměstnavatele ${kc(m.naklad)}.`;
