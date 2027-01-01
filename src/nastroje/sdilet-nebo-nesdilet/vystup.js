// Sdílet, nebo nesdílet? – kontrola zadání, texty a HTML výsledku.
// Sdílí je prohlížeč (ui.js) i build (sdilet-nebo-nesdilet.11tydata.js). Výpočet je ve vypocet.js.
// Texty nikde neradí, zda sdílet: jen popisují čísla a důsledky.
import { kc, cislo } from '../../js/format.js';
import { esc } from '../../js/graf.js';
import { stitekHtml } from '../../js/stav-pravidel.js';
import { spocitej, vstupRychly, vstupPresny, rokDuchodovehoVeku, zaklad, dnuVRoce, zacatekObdobi } from './vypocet.js';

const VYCHOZI_JMENA = { a: 'první z manželů', b: 'druhý z manželů' };
/** První písmeno velké: výchozí označení manželů je psané malým, aby šlo použít uprostřed věty. */
export const velke = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const jmeno = (zadani, kdo) => (zadani[kdo].jmeno || '').trim() || VYCHOZI_JMENA[kdo];
const let_ = (n) => `${cislo(n)} ${n === 1 ? 'rok' : n >= 2 && n <= 4 ? 'roky' : 'let'}`;
const procent = (n) => `${String(n).replace('.', ',')} %`;
const zmena = (n) => (n > 0 ? `+${kc(n)}` : n < 0 ? `−${kc(-n)}` : kc(0));
const cele = (n) => Number.isInteger(n);

export const ikona = (id, sprite) => `<svg class="ikona" aria-hidden="true" focusable="false"><use href="${esc(sprite)}#${esc(id)}"/></svg>`;

function tabulka({ caption, popisek, sloupce, radky, soucty = [] }) {
  return `<div class="table-wrap" role="region" aria-label="Tabulka: ${esc(popisek)}" tabindex="0"><table class="stack-table">
<caption>${esc(caption)}</caption>
<thead><tr>${sloupce.map((s, i) => `<th scope="col"${i ? ' class="r"' : ''}>${esc(s)}</th>`).join('')}</tr></thead>
<tbody>${radky.map((r, ri) => `<tr${soucty.includes(ri) ? ' class="hl"' : ''}>${r.map((b, i) => (i ? `<td class="r" data-label="${esc(sloupce[i])}">${esc(b)}</td>` : `<th scope="row">${esc(b)}</th>`)).join('')}</tr>`).join('')}</tbody>
</table></div>`;
}

const notice = (typ, titulek, odstavce, sprite, stitek = '') => `<aside class="notice${typ === 'info' ? ' notice-info' : ''}" aria-label="${esc(titulek)}">${ikona(typ === 'info' ? 'ikona-info' : 'ikona-vystraha', sprite)}<div><p><strong>${esc(titulek)}</strong>${stitek ? ` ${stitek}` : ''}</p>${odstavce.map((t) => `<p>${esc(t)}</p>`).join('')}</div></aside>`;

/** Text nápovědy k roku odchodu: důchodový věk a rok, na který vychází. */
export function napovedaOdchodu(rokNarozeni, sloupec, pravidla) {
  const v = rokDuchodovehoVeku(rokNarozeni, sloupec, pravidla);
  if (!v) return null;
  const vek = v.mesice ? `${v.let} let a ${v.mesice} ${v.mesice === 1 ? 'měsíc' : v.mesice <= 4 ? 'měsíce' : 'měsíců'}` : `${v.let} let`;
  const kdy = v.rokOd === v.rokDo ? `v roce ${v.rokOd}` : `v roce ${v.rokOd} nebo ${v.rokDo}, podle měsíce narození`;
  return { ...v, text: `Důchodový věk je ${vek}, tedy ${kdy}.` };
}

/**
 * Zkontroluje zadání z formuláře a převede ho na vstup výpočtu.
 * @returns {{chyby: Record<string,string>, vstup: object|null}}
 */
export function zkontroluj(zadani, pravidla) {
  const L = pravidla.limity;
  const chyby = {};
  const presny = zadani.rezim === 'presny';
  for (const kdo of ['a', 'b']) {
    const o = zadani[kdo];
    const id = (pole) => `${pole}-${kdo}`;
    if (!cele(o.rokNarozeni) || o.rokNarozeni < L.rokNarozeniOd || o.rokNarozeni > L.rokNarozeniDo) {
      chyby[id('narozeni')] = `Zadej rok narození mezi ${L.rokNarozeniOd} a ${L.rokNarozeniDo}.`;
      continue;
    }
    if (!cele(o.rokPriznani)) chyby[id('odchod')] = 'Zadej rok odchodu do důchodu, třeba 2035.';
    else if (o.rokPriznani < pravidla.zakladniRok) chyby[id('odchod')] = `Sdílení se týká jen důchodů přiznaných od roku ${pravidla.zakladniRok}. Zadej rok ${pravidla.zakladniRok} nebo pozdější.`;
    else if (o.rokPriznani > L.odchodDoRoku || o.rokPriznani <= zacatekObdobi(o.rokNarozeni, pravidla)) chyby[id('odchod')] = 'Tenhle rok odchodu do důchodu k roku narození nesedí.';
    if (presny) {
      if (!cele(o.letPojisteni) || o.letPojisteni < 0 || o.letPojisteni > L.letPojisteniDo) chyby[id('let')] = `Zadej dobu pojištění v celých letech, nejvýš ${L.letPojisteniDo}.`;
      const zadane = o.zadane || [];
      const spatny = zadane.find((r) => (r.vz !== null && !(r.vz >= 0 && r.vz <= L.vzDo)) || (r.vyloucene !== null && !(cele(r.vyloucene) && r.vyloucene >= 0 && r.vyloucene <= dnuVRoce(r.rok))));
      if (spatny) chyby[id('tabulka')] = `Rok ${spatny.rok}: výdělek musí být nezáporné číslo a vyloučených dnů může být nejvýš ${dnuVRoce(spatny.rok)}.`;
      else if (!zadane.some((r) => r.vz > 0)) chyby[id('tabulka')] = 'Vyplň výdělek aspoň v jednom roce.';
    } else {
      if (!cele(o.rokOd) || o.rokOd < o.rokNarozeni + L.vekPraceOd) chyby[id('od')] = `Zadej rok, od kterého trvá práce nebo jiné pojištění. Nejdřív ${o.rokNarozeni + L.vekPraceOd}.`;
      else if (cele(o.rokPriznani) && o.rokOd >= o.rokPriznani) chyby[id('od')] = 'Začátek práce musí být před odchodem do důchodu.';
      if (!cele(o.mzda) || o.mzda < 1) chyby[id('mzda')] = 'Zadej hrubou měsíční mzdu v celých korunách.';
      else if (o.mzda > L.mzdaDo) chyby[id('mzda')] = `Počítáme mzdy do ${kc(L.mzdaDo)} měsíčně.`;
    }
  }
  if (!cele(zadani.rokSnatku) || zadani.rokSnatku < L.rokNarozeniOd + L.vekPraceOd || zadani.rokSnatku > L.odchodDoRoku) chyby.snatek = 'Zadej rok sňatku, třeba 1996.';
  if (zadani.rokKonce !== null && zadani.rokKonce !== undefined) {
    if (!cele(zadani.rokKonce) || (cele(zadani.rokSnatku) && zadani.rokKonce < zadani.rokSnatku)) chyby.konec = 'Konec manželství nemůže být před sňatkem. Když manželství trvá, nech pole prázdné.';
  }
  if (Object.keys(chyby).length) return { chyby, vstup: null };
  const vstup = presny ? vstupPresny(zadani, pravidla) : vstupRychly(zadani, pravidla);
  return { chyby, vstup };
}

/** Zadání → model výsledku, nebo null při chybě v zadání. */
export function modelSdileni(zadani, pravidla) {
  const { chyby, vstup } = zkontroluj(zadani, pravidla);
  if (!vstup) return { chyby, vysledek: null };
  return { chyby, zadani, vysledek: spocitej(vstup, pravidla), jmena: { a: jmeno(zadani, 'a'), b: jmeno(zadani, 'b') } };
}

/** Jedna věta, která čísla shrne. Bez doporučení. */
export function shrnuti(model) {
  const { vysledek: v, jmena } = model;
  const { a, b } = v.rozdil;
  if (a === 0 && b === 0) return 'Sdílení v tomhle zadání důchody nemění.';
  const veta = (kdo, n) => `${jmena[kdo]} o ${kc(Math.abs(n))} měsíčně ${n > 0 ? 'více' : 'méně'}`;
  let prvni;
  if (a === 0 || b === 0) {
    const kdo = a === 0 ? 'b' : 'a';
    const druhy = a === 0 ? 'a' : 'b';
    prvni = `Se sdílením dostane ${veta(kdo, v.rozdil[kdo])}. ${velke(jmena[druhy])} dostane stejně.`;
  } else {
    const [x, y] = a < 0 ? ['a', 'b'] : ['b', 'a']; // nejdřív ten, kdo dostane méně
    prvni = `Se sdílením dostane ${veta(x, v.rozdil[x])} a ${veta(y, v.rozdil[y])}.`;
  }
  const d = v.domacnost.mesic;
  const druha = d === 0 ? 'Domácnost dohromady dostane stejně.' : `Domácnost dohromady dostane o ${kc(Math.abs(d))} měsíčně ${d > 0 ? 'více' : 'méně'}.`;
  return `${prvni} ${druha}`;
}

const PASMA = {
  prvni: (p) => `pod první redukční hranicí ${kc(p.hranice1)}, takže se započítá z ${procent(p.zapocet1)}`,
  druhe: (p) => `nad první redukční hranicí ${kc(p.hranice1)}. Do hranice se započítá ${procent(p.zapocet1)}, z části nad ní jen ${procent(p.zapocet2)}`,
  nad: (p) => `nad druhou redukční hranicí ${kc(p.hranice2)}. Část nad ní se nezapočítá vůbec`,
};

/** Lidské vysvětlení, proč to tak vyšlo. */
export function vysvetleni(model) {
  const { vysledek: v, jmena } = model;
  const odstavce = [
    'Důchod se počítá z průměru výdělků za celou kariéru přepočtených na dnešní úroveň mezd. Říká se mu osobní vyměřovací základ. Nezapočítá se celý: do první redukční hranice skoro celý, z části nad ní jen zhruba čtvrtina.',
  ];
  for (const kdo of ['a', 'b']) {
    const bez = v.bez[kdo];
    const se = v.se[kdo];
    const zacatek = `${velke(jmena[kdo])}: průměr výdělků je bez sdílení ${kc(bez.ovz)} a se sdílením ${kc(se.ovz)} měsíčně.`;
    const pasmo = bez.pasmo === se.pasmo
      ? `V obou případech je ${PASMA[se.pasmo](se.parametry)}.`
      : `Bez sdílení je ${PASMA[bez.pasmo](bez.parametry)}. Se sdílením je ${PASMA[se.pasmo](se.parametry)}.`;
    const minimum = se.minimum || bez.minimum ? ` Procentní výměra důchodu nemůže být nižší než ${kc(se.parametry.nejnizsiProcentni)}, a tohle minimum se tu uplatní.` : '';
    odstavce.push(`${zacatek} ${pasmo}${minimum}`);
  }
  if (v.rozdil.a !== 0 || v.rozdil.b !== 0) {
    const obaDruhe = ['a', 'b'].every((k) => v.bez[k].pasmo === 'druhe' && v.se[k].pasmo === 'druhe');
    const obaPrvni = ['a', 'b'].every((k) => v.bez[k].pasmo === 'prvni' && v.se[k].pasmo === 'prvni');
    if (obaDruhe || obaPrvni) odstavce.push('Oba jste před rozdělením i po něm ve stejném pásmu. Přesunuté výdělky se proto u obou započítávají stejným procentem a součet důchodů se mění jen málo.');
    else odstavce.push('Každý jste v jiném pásmu. Přesunuté výdělky se proto u jednoho započítávají jiným procentem než u druhého, a součet důchodů domácnosti se tím mění.');
    const la = v.bez.a.letPojisteni;
    const lb = v.bez.b.letPojisteni;
    if (la !== lb) odstavce.push(`Roli hraje i doba pojištění: ${jmena.a} ${let_(la)}, ${jmena.b} ${let_(lb)}. Za každý rok pojištění se počítá stejné procento z výpočtového základu, takže stejná částka výdělků přidá víc tomu, kdo má pojištění delší.`);
    const pa = v.bez.a.parametry;
    const pb = v.bez.b.parametry;
    if (pa.zapocet1 !== pb.zapocet1 || pa.sazba !== pb.sazba) odstavce.push(`Každý odcházíte do důchodu v jiném roce a pravidla se do roku 2035 každý rok zpřísňují. Pro rok ${pa.rokPriznani} platí zápočet ${procent(pa.zapocet1)} a ${procent(pa.sazba)} za rok pojištění, pro rok ${pb.rokPriznani} zápočet ${procent(pb.zapocet1)} a ${procent(pb.sazba)}.`);
  }
  return odstavce;
}

/** Co se sdílí: období, počet let a roky, které se nesdílejí. */
export function popisSdileni(model) {
  const { vysledek: v, zadani } = model;
  const s = v.sdileni;
  if (s.obdobi.do < s.obdobi.od) {
    return [`V tomhle zadání se nesdílí žádný rok. První sdílený rok je rok po sňatku (${s.obdobi.od}) a poslední je rok před tím, než první z vás odejde do důchodu nebo než manželství skončí (${s.obdobi.do}).`];
  }
  const vety = [`Sdílejí se roky ${s.obdobi.od} až ${s.obdobi.do}. Rok sňatku se nesdílí, začíná se až rokem po něm.`];
  if (s.pocetNesdilenych) {
    const roky = s.roky.filter((r) => !r.sdili).map((r) => r.rok);
    const vypis = roky.length > 8 ? `${roky.slice(0, 8).join(', ')} a další` : roky.join(', ');
    vety.push(`Skutečně se rozdělí ${let_(s.pocetSdilenych)}. ${roky.length === 1 ? 'Rok' : 'Roky'} ${vypis} se ${roky.length === 1 ? 'nesdílí' : 'nesdílejí'}, protože v ${roky.length === 1 ? 'něm' : 'nich'} jeden z vás neměl žádný výdělek.`);
  }
  vety.push(zadani.rokKonce
    ? `Počítáme s koncem manželství v roce ${zadani.rokKonce}. Rozdělené roky zůstávají rozdělené i potom.`
    : 'Počítáme s tím, že manželství i sdílení vydrží do roku, kdy první z vás odejde do důchodu.');
  return vety;
}

function radkyOsoby(bez, se) {
  const p = se.parametry;
  return [
    ['Rozhodné období', `${bez.obdobi.od}–${bez.obdobi.do}`, `${se.obdobi.od}–${se.obdobi.do}`],
    ['Průměr výdělků (osobní vyměřovací základ)', kc(bez.ovz), kc(se.ovz)],
    ['Výpočtový základ po redukci', kc(bez.vypoctovyZaklad), kc(se.vypoctovyZaklad)],
    [`Procentní výměra: ${let_(se.letPojisteni)} × ${procent(p.sazba)}`, kc(bez.procentni), kc(se.procentni)],
    ['Základní výměra', kc(bez.zakladni), kc(se.zakladni)],
    ['Důchod měsíčně', kc(bez.celkem), kc(se.celkem)],
  ];
}

/** Upozornění k zadání, která nejsou chybou. */
function upozorneni(model, pravidla, sprite) {
  const { vysledek: v, zadani, jmena } = model;
  const out = [];
  const z = zaklad(pravidla);
  if (zadani.rezim !== 'presny') {
    out.push(notice('info', 'Tohle je hrubý odhad', [
      `Počítá s tím, že každý z vás má celou kariéru stejný podíl průměrné mzdy jako dnes (dnešní průměrná mzda pro důchody je ${kc(z.prumernaMzda)}). Minulé roky jsou dopočítané z úřední řady průměrných mezd.`,
      'Přesnější čísla dá přesný výpočet se skutečnými výdělky po letech. Přepneš na něj nahoře ve formuláři a roky se předvyplní tímhle odhadem.',
    ], sprite));
  }
  if (v.vstup.a.rokPriznani > pravidla.zakladniRok || v.vstup.b.rokPriznani > pravidla.zakladniRok) {
    out.push(notice('info', 'Odhad v dnešních cenách', [
      `Redukční hranice, průměrná mzda a základní výměra jsou vyhlášené jen pro rok ${pravidla.zakladniRok}. Pro pozdější roky je zatím nikdo nezná, proto počítáme s těmi letošními. Procento zápočtu a sazbu za rok pojištění bereme z roku odchodu, ty zákon stanoví dopředu.`,
    ], sprite));
  }
  for (const kdo of ['a', 'b']) {
    const o = zadani[kdo];
    const vek = rokDuchodovehoVeku(o.rokNarozeni, o.sloupec, pravidla);
    if (vek && (o.rokPriznani < vek.rokOd || o.rokPriznani > vek.rokDo)) {
      out.push(notice('varovani', `${velke(jmena[kdo])}: zadaný rok odchodu ${o.rokPriznani} nesedí s důchodovým věkem`, [
        `Důchodový věk vychází na rok ${vek.rokOd === vek.rokDo ? vek.rokOd : `${vek.rokOd} nebo ${vek.rokDo}`}. Důchod počítáme jako řádný, přiznaný v zadaném roce. Krácení za předčasný důchod ani zvýšení za práci po důchodovém věku nepočítáme.`,
      ], sprite));
    }
    const leta = v.bez[kdo].letPojisteni;
    if (leta < pravidla.vypocet.potrebnaDoba) {
      out.push(notice('varovani', `${velke(jmena[kdo])}: doba pojištění ${let_(leta)} na řádný důchod nestačí`, [
        `Na starobní důchod v důchodovém věku je potřeba aspoň ${pravidla.vypocet.potrebnaDoba} let pojištění. S kratší dobou vzniká nárok později, nebo vůbec. Částku přesto ukazujeme, ať vidíš, jak sdílení působí.`,
      ], sprite));
    }
  }
  return out.join('\n');
}

function coKdyz(model, pravidla, sprite) {
  const { vysledek: v, jmena } = model;
  const nejasne = pravidla.sdileni.pravidla.find((p) => p.id === 'umrti-pred');
  const radky = ['a', 'b'].map((kdo) => {
    const p = v.pozustali[kdo];
    return [`Když přežije ${jmena[kdo]}`, kc(p.bez.celkem), kc(p.se.celkem), zmena(p.se.celkem - p.bez.celkem)];
  });
  return `<section class="card" aria-labelledby="cokdyz-nadpis" id="sdilet-cokdyz">
  <h2 id="cokdyz-nadpis">Co když</h2>
  <h3>Rozvod</h3>
  <p>Roky rozdělené do rozvodu zůstávají rozdělené. Každému zůstane jeho přepočtený důchod a na druhém už nezávisí.</p>
  ${tabulka({ caption: 'Důchod každého zvlášť po rozvodu', popisek: 'důchody po rozvodu', sloupce: ['Kdo', 'Bez sdílení', 'Se sdílením', 'Rozdíl'], radky: ['a', 'b'].map((k) => [velke(jmena[k]), kc(v.bez[k].celkem), kc(v.se[k].celkem), zmena(v.rozdil[k])]) })}
  <p class="small muted">Rozvod před odchodem do důchodu sdílení ukončí: poslední sdílený rok je rok před rozvodem. Vyzkoušíš to v poli Konec manželství.</p>
  <h3>Úmrtí jednoho z manželů</h3>
  <p>Platí pro dobu, kdy už oba starobní důchod pobíráte. Pozůstalý dostává vyšší z obou důchodů celý (svůj, nebo vdovský či vdovecký) a z nižšího polovinu procentní výměry. Vdovský a vdovecký důchod se počítá z důchodu zemřelého, takže ho sdílení mění také.</p>
  ${tabulka({ caption: 'Měsíční příjem pozůstalého z důchodů', popisek: 'příjem pozůstalého', sloupce: ['Situace', 'Bez sdílení', 'Se sdílením', 'Rozdíl'], radky })}
  <p class="small muted">Vdovský a vdovecký důchod patří rok po úmrtí. Potom jen při splnění dalších podmínek, třeba věku, který je nejvýš 4 roky pod důchodovým věkem muže stejného data narození.</p>
  ${notice('varovani', nejasne.otazka, [nejasne.text], sprite, stitekHtml(nejasne, { sprite }))}
</section>`;
}

/** Celý výsledek jako HTML. */
export function vysledekHtml(model, pravidla, { sprite, ukazka = false }) {
  const { vysledek: v, jmena, zadani } = model;
  const presun = Math.max(Math.abs(v.rozdil.a), Math.abs(v.rozdil.b));
  const srovnani = [
    ...['a', 'b'].map((k) => [velke(jmena[k]), kc(v.bez[k].celkem), kc(v.se[k].celkem), zmena(v.rozdil[k])]),
    ['Domácnost za měsíc', kc(v.domacnost.bez), kc(v.domacnost.se), zmena(v.domacnost.mesic)],
    ['Domácnost za rok', kc(v.domacnost.bez * 12), kc(v.domacnost.se * 12), zmena(v.domacnost.rok)],
  ];
  const vratne = pravidla.sdileni.pravidla.find((p) => p.id === 'zruseni');
  return `<section class="result" id="vysledek" aria-labelledby="vysledek-nadpis"${ukazka ? ' data-ukazka' : ''}>
  <div class="result-top">
    <div>
      <p class="result-kicker">${zadani.rezim === 'presny' ? 'Přesný výpočet' : 'Rychlý odhad'} · orientačně, v dnešních cenách</p>
      <h2 id="vysledek-nadpis">Kolik sdílení přesune</h2>
      <p class="big-num" data-vysledek-cislo>${esc(kc(presun))}</p>
      <p class="big-num-label">měsíčně mezi vašimi důchody</p>
    </div>
    <svg class="result-art" viewBox="0 0 96 96" aria-hidden="true" focusable="false"><use href="${esc(sprite)}#nastroj-obecny"/></svg>
  </div>
  <p class="result-expl" data-shrnuti>${esc(shrnuti(model))}</p>
  ${tabulka({ caption: 'Odhad měsíčního důchodu bez sdílení a se sdílením', popisek: 'srovnání důchodů', sloupce: ['Kdo', 'Bez sdílení', 'Se sdílením', 'Rozdíl'], radky: srovnani, soucty: [2, 3] })}
  <p class="note">${ikona('ikona-info', sprite)}<span>Nástroj neradí, jestli sdílet. Ukazuje odhad čísel a důsledky. Rozhodnutí je na vás dvou.</span></p>
  <p class="form-actions sdilet-tisk"><button type="button" class="btn btn-ghost" data-tisk hidden>Vytisknout nebo uložit jako PDF</button></p>
</section>
${upozorneni(model, pravidla, sprite)}
<section class="card" aria-labelledby="proc-nadpis" id="sdilet-proc">
  <h2 id="proc-nadpis">Proč to tak vyšlo</h2>
  ${vysvetleni(model).map((t) => `<p>${esc(t)}</p>`).join('')}
  <h3>Které roky se sdílejí</h3>
  ${popisSdileni(model).map((t) => `<p>${esc(t)}</p>`).join('')}
  <details class="sdilet-postup">
    <summary>Ukázat výpočet krok za krokem</summary>
    ${['a', 'b'].map((k) => tabulka({ caption: `${velke(jmena[k])}: od výdělků k důchodu`, popisek: `výpočet, ${jmena[k]}`, sloupce: ['Krok', 'Bez sdílení', 'Se sdílením'], radky: radkyOsoby(v.bez[k], v.se[k]), soucty: [5] })).join('\n')}
  </details>
</section>
${coKdyz(model, pravidla, sprite)}
${notice('varovani', 'Rozdělené roky už nejdou vzít zpět', [
    'Sdílení jde zrušit jen do budoucna a nejpozději v den, kdy první z vás požádá o starobní důchod. Roky rozdělené do té doby zůstanou rozdělené natrvalo, i po rozvodu.',
    `Zdroj: ${vratne.zdroj}.`,
  ], sprite)}`;
}

/** Krátká věta pro čtečky po přepočtu. */
export const oznameni = (model) => shrnuti(model);
