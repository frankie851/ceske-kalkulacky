// Refixační kalkulačka – pole formuláře, kontrola vstupů, texty a tabulky. Bez DOM: stejný modul běží při
// buildu (refixacni-kalkulacka.11tydata.js) i v prohlížeči (ui.js). Výpočet je v calc.js.
import { spocitej, terminy, sazbyScenaru, sazbaProFixaci, splatekDoKonce, kRefixaci, jeDatum, posunMesice } from './calc.js';
import { kc, cislo, procenta, datum, NBSP } from '../../js/format.js';
import { prectiCislo } from '../../js/cislo-vstup.js';
import { esc } from '../../js/graf.js';

const MINUS = '−';
export const SCENARE = [
  { id: 'nizsi', nazev: 'Nižší sazba' },
  { id: 'stredni', nazev: 'Střední sazba' },
  { id: 'vyssi', nazev: 'Vyšší sazba' },
];

/* ---------- formátování ---------- */

export const sazbaText = (s) => procenta(s, 2);
/** +1 234 Kč, −1 234 Kč, 0 Kč */
export const rozdil = (n) => (n === 0 ? kc(0) : `${n > 0 ? '+' : MINUS}${kc(Math.abs(n))}`);

const sklonuj = (n, jeden, dva, pet) => `${cislo(n)}${NBSP}${n === 1 ? jeden : n >= 2 && n <= 4 ? dva : pet}`;
export const roky = (n) => sklonuj(n, 'rok', 'roky', 'let');
export const mesice = (n) => sklonuj(n, 'měsíc', 'měsíce', 'měsíců');
/** Druhý pád: „po uplynutí 3 měsíců“ */
export const mesicu = (n) => `${cislo(n)}${NBSP}${n === 1 ? 'měsíce' : 'měsíců'}`;
/** 253 → „21 let a 1 měsíc“ */
export function doba(n) {
  const r = Math.floor(n / 12);
  const m = n % 12;
  if (!r) return mesice(m);
  return m ? `${roky(r)} a ${mesice(m)}` : roky(r);
}
/** Číslo do textového pole: 2500000 → „2 500 000“, 1.99 → „1,99“ */
export const doPole = (n) => (Number.isInteger(n) ? cislo(n).replace(/\u00a0/g, ' ') : String(+n.toFixed(2)).replace('.', ','));

/* ---------- pole a jejich kontrola ---------- */

const POLE = {
  zustatek: { id: 'rk-zustatek', label: 'Dnešní zůstatek úvěru', jednotka: 'Kč', kladne: true, max: 'zustatekMax', napoveda: 'Najdeš ho v internetovém bankovnictví nebo ve výpisu z úvěru.' },
  sazba: { id: 'rk-sazba', label: 'Současná úroková sazba', jednotka: '%', inputmode: 'decimal', max: 'sazbaMax' },
  zbyvaLet: { id: 'rk-roky', label: 'Zbývající roky splácení', jednotka: 'let', cele: true, max: 'zbyvaMaxLet' },
  zbyvaMesicu: { id: 'rk-mesice', label: 'a k tomu měsíce', jednotka: 'měs.', cele: true, prazdneJeNula: true, max: 11 },
  soucasnaSplatka: { id: 'rk-splatka', label: 'Současná splátka pro kontrolu (nepovinné)', jednotka: 'Kč', volitelne: true, kladne: true, napoveda: 'Bez pojištění a poplatků. Jen ověří, jestli zadání sedí. Do výsledku nevstupuje.' },
  zustatekKonec: { id: 'rk-zustatek-konec', label: 'Zůstatek ke konci fixace', jednotka: 'Kč', kladne: true, max: 'zustatekMax', napoveda: 'Dopočítáváme ho za tebe. Když ho znáš přesně, přepiš ho.' },
  mimoradna: { id: 'rk-mimoradna', label: 'Mimořádná splátka při refixaci (nepovinné)', jednotka: 'Kč', prazdneJeNula: true, napoveda: 'Jen pro část Vliv mimořádné splátky. Ostatní výsledky počítáme bez ní.' },
};
for (const s of SCENARE) POLE[s.id] = { id: `rk-sazba-${s.id}`, label: s.nazev, jednotka: '%', inputmode: 'decimal', max: 'sazbaMax' };
export { POLE };
export const poleFixace = (let_) => ({ id: `rk-fix-${let_}`, label: `Sazba pro fixaci na ${roky(let_)}`, jednotka: '%', max: 'sazbaMax' });

/** Přečte jedno pole. Vrací { hodnota } nebo { chyba }. */
export function prectiPole(p, text, pravidla) {
  const n = prectiCislo(text);
  const max = typeof p.max === 'string' ? pravidla.vstupy[p.max] : p.max;
  if (n === null) {
    if (p.volitelne) return { hodnota: null };
    return p.prazdneJeNula ? { hodnota: 0 } : { chyba: 'Vyplň číslo.' };
  }
  if (Number.isNaN(n)) return { chyba: 'Zadej číslo, bez písmen.' };
  if (n < 0) return { chyba: 'Číslo nemůže být záporné.' };
  if (p.kladne && n === 0) return { chyba: 'Zadej číslo větší než 0.' };
  if (p.cele && !Number.isInteger(n)) return { chyba: 'Zadej celé číslo.' };
  if (max !== undefined && n > max) return { chyba: `Zadej číslo nejvýš ${cislo(max)}.` };
  return { hodnota: n };
}

/**
 * Zkontroluje celý formulář. texty = { klic: text pole }, stav = { dnes, zustatekRucne }.
 * Vrací { vstup, chyby: { id: zpráva }, konec } – konec = dopočet ke dni konce fixace, nebo null.
 * Chyby v tabulce fixací se vracejí zvlášť (chybyFixaci): neplatná sazba vyřadí jen svůj řádek.
 */
export function zkontroluj(texty, stav, pravidla) {
  const vstup = { dnes: stav.dnes, fixaceLet: Number(texty.fixaceLet), sazby: {}, sazbyFixaci: {}, zustatekKonec: null };
  const chyby = {};
  const chybyFixaci = {};
  const nacti = (klic) => {
    const r = prectiPole(POLE[klic], texty[klic], pravidla);
    if (r.chyba) chyby[POLE[klic].id] = r.chyba;
    return r.chyba ? undefined : r.hodnota;
  };
  for (const k of ['zustatek', 'sazba', 'soucasnaSplatka', 'mimoradna']) vstup[k] = nacti(k);
  const let_ = nacti('zbyvaLet');
  const mes = nacti('zbyvaMesicu');
  if (let_ !== undefined && mes !== undefined) {
    vstup.zbyvaMesicu = let_ * 12 + mes;
    if (vstup.zbyvaMesicu === 0) chyby[POLE.zbyvaLet.id] = 'Zadej aspoň 1 měsíc.';
  }
  for (const s of SCENARE) vstup.sazby[s.id] = nacti(s.id);

  vstup.konecFixace = texty.konecFixace;
  if (!jeDatum(texty.konecFixace)) chyby['rk-konec'] = 'Vyplň datum.';
  else if (texty.konecFixace < stav.dnes) chyby['rk-konec'] = 'Tohle datum už proběhlo. Zadej konec fixace, který teprve přijde.';
  else if (vstup.zbyvaMesicu > 0 && splatekDoKonce(stav.dnes, texty.konecFixace) >= vstup.zbyvaMesicu) {
    chyby['rk-konec'] = 'Podle zbývající doby splácení bude úvěr splacený dřív, než fixace skončí. Zkontroluj obě pole.';
  }

  const zaklad = [POLE.zustatek.id, POLE.sazba.id, POLE.zbyvaLet.id, POLE.zbyvaMesicu.id, 'rk-konec'];
  const konec = zaklad.some((id) => chyby[id]) ? null : kRefixaci(vstup);
  if (stav.zustatekRucne) vstup.zustatekKonec = nacti('zustatekKonec');
  const zustatek = vstup.zustatekKonec ?? konec?.zustatek;
  if (vstup.mimoradna > 0 && zustatek !== undefined && Math.round(vstup.mimoradna) > Math.round(zustatek)) {
    chyby[POLE.mimoradna.id] = `Víc než zůstatek ke konci fixace (${kc(zustatek)}) splatit nejde.`;
  }

  for (const r of pravidla.fixace.porovnaniLet) {
    const p = prectiPole(poleFixace(r), texty[`fix-${r}`], pravidla);
    if (p.chyba) chybyFixaci[poleFixace(r).id] = p.chyba;
    vstup.sazbyFixaci[r] = p.chyba ? null : p.hodnota;
  }
  return { vstup, chyby, chybyFixaci, konec };
}

/** Výchozí texty polí (ukázkové zadání). */
export function vychoziTexty({ pravidla, sazby }) {
  const u = pravidla.ukazka;
  const roku = pravidla.fixace.vychoziLet;
  const s = sazbyScenaru(roku, sazby);
  return {
    zustatek: doPole(u.zustatek), sazba: doPole(u.sazba), zbyvaLet: String(u.zbyvaLet), zbyvaMesicu: String(u.zbyvaMesicu),
    soucasnaSplatka: '', konecFixace: u.konecFixace, zustatekKonec: '', fixaceLet: String(roku), mimoradna: doPole(u.mimoradna),
    ...Object.fromEntries(SCENARE.map(({ id }) => [id, doPole(s[id])])),
    ...Object.fromEntries(pravidla.fixace.porovnaniLet.map((r) => [`fix-${r}`, doPole(sazbaProFixaci(r, sazby))])),
  };
}

/** Ukázkový konec fixace posunutý o celé roky dopředu, když už proběhl. */
export function budouciKonec(iso, dnes) {
  let d = iso;
  while (d < dnes) d = posunMesice(d, 12);
  return d;
}

/* ---------- tabulky ---------- */

function tabulka({ caption, sloupce, radky }) {
  const hlava = sloupce.map((s, i) => `<th scope="col"${i ? ' class="r"' : ''}>${esc(s)}</th>`).join('');
  const telo = radky.map(({ id, bunky }) => `<tr data-radek="${esc(id)}">${bunky.map((b, i) => (i === 0
    ? `<th scope="row">${b}</th>` : `<td class="r" data-label="${esc(sloupce[i])}">${b}</td>`)).join('')}</tr>`).join('');
  return `<div class="table-wrap" role="region" aria-label="Tabulka: ${esc(caption)}" tabindex="0"><table class="stack-table">`
    + `<caption>${esc(caption)}</caption><thead><tr>${hlava}</tr></thead><tbody>${telo}</tbody></table></div>`;
}
const num = (t) => `<span class="num">${esc(t)}</span>`;
const nazevScenare = (id) => SCENARE.find((s) => s.id === id).nazev;
const hlavickaScenare = (s) => `${esc(nazevScenare(s.id))}<span class="rk-pod">${esc(sazbaText(s.sazba))}</span>`;

function tabulkaScenaru(v) {
  const rok = v.mesicuVRoce < 12 ? `Za ${mesice(v.mesicuVRoce)}` : 'Za rok';
  return tabulka({
    caption: `Nová splátka a rozdíl proti dnešním ${kc(v.dnesni)}`,
    sloupce: ['Scénář', 'Nová splátka', 'Za měsíc', rok, `Za celou fixaci (${doba(v.mesicuFixace)})`],
    radky: v.scenare.map((s) => ({ id: s.id, bunky: [hlavickaScenare(s), num(kc(s.splatka)), num(rozdil(s.rozdilMesic)), num(rozdil(s.rozdilRok)), num(rozdil(s.rozdilFixace))] })),
  });
}

function tabulkaMimoradne(v) {
  return tabulka({
    caption: 'Splátka s mimořádnou splátkou a bez ní',
    sloupce: ['Scénář', `Splátka bez${NBSP}ní`, `Splátka s${NBSP}ní`, 'Splátka klesne o', 'Nebo se splácení zkrátí o'],
    radky: v.mimoradna.map((m) => ({ id: m.id, bunky: [hlavickaScenare(m), num(kc(m.bez)), num(kc(m.s)), num(kc(m.pokles)), num(m.zkraceniMesicu ? doba(m.zkraceniMesicu) : mesice(0))] })),
  });
}

/** Buňky tabulky fixací (sazba je pole formuláře, proto se řádky nepřekreslují celé). */
export function bunkyFixaci(v) {
  return v.fixace.map((f) => (f.sazba === null
    ? { roky: f.roky, nazev: roky(f.roky), splatka: '–', uroky: '–', zustatek: '–', poznamka: '' }
    : { roky: f.roky, nazev: roky(f.roky), splatka: kc(f.splatka), uroky: kc(f.uroky), zustatek: kc(f.zustatek), poznamka: f.doplaceno ? `úvěr doplatíš za ${doba(f.mesicu)}` : '' }));
}

/* ---------- termíny ---------- */

/** Texty termínů pro stránku i kalendář. */
export function popisTerminu(konecFixace, sdeleno, pravidla, dnes) {
  const t = terminy(konecFixace, sdeleno, pravidla);
  const p = pravidla.terminy;
  const banka = { ustanoveni: p.sdeleniSazby.ustanoveni, url: p.sdeleniSazby.url };
  const splaceni = { ustanoveni: p.bezPoplatku.ustanoveni, url: p.bezPoplatku.url };
  const keDniKonce = { ustanoveni: p.konecFixace.ustanoveni, url: p.konecFixace.url };
  const lhuta = mesice(p.bezPoplatku.mesicuOdSdeleni);
  const polozky = [
    {
      id: 'sdeleni', datum: t.sdeleniDo, ...banka,
      nazev: 'Banka musí do tohoto dne sdělit novou sazbu',
      popis: `Nejpozději ${mesice(p.sdeleniSazby.mesicuPredKoncem)} před koncem fixace ti banka musí sdělit novou sazbu a novou výši splátek. Může to udělat i dřív.`,
    },
    {
      id: 'od', datum: t.bezPoplatkuOd, ...splaceni,
      nazev: t.znameSdeleni ? 'Začíná období pro splacení bez poplatku' : 'Nejpozději začíná období pro splacení bez poplatku',
      popis: t.znameSdeleni
        ? 'Od tohoto dne, kdy ti banka sdělila novou sazbu, jde úvěr celý nebo zčásti splatit bez poplatku, i když ho převádíš k jiné bance.'
        : 'Období začíná dnem, kdy ti banka sdělí novou sazbu. Tohle je poslední den, kdy to má udělat. Od sdělení jde úvěr celý nebo zčásti splatit bez poplatku, i když ho převádíš k jiné bance.',
    },
    {
      id: 'do', datum: t.bezPoplatkuDo, ...splaceni,
      nazev: t.znameSdeleni ? 'Konec tříměsíčního období bez poplatku' : 'Nejzazší konec tříměsíčního období bez poplatku',
      popis: t.znameSdeleni
        ? `Uplynou ${lhuta} od sdělení nové sazby.`
        : `Období trvá ${lhuta} od sdělení. Když banka sazbu sdělí dřív, skončí taky dřív, i před koncem fixace.`,
    },
    {
      id: 'konec', datum: konecFixace, ...keDniKonce,
      nazev: 'Konec fixace, splacení k tomuto dni je bez poplatku',
      popis: 'Poplatek nesmí být vyšší než úrok od splacení do konce fixace. Ke dni konce fixace je takový úrok nulový. Platí to, i když tříměsíční období už skončilo.',
    },
  ].map((x) => ({ ...x, datumText: datum(x.datum), probehlo: x.datum < dnes })).sort((a, b) => a.datum.localeCompare(b.datum));

  const poznamky = [];
  if (!t.pozde && t.bezPoplatkuDo < konecFixace) {
    poznamky.push(`Tříměsíční období skončí ${datum(t.bezPoplatkuDo)}, tedy před koncem fixace ${datum(konecFixace)}. Mezi těmito dny smí banka chtít poplatek, nejvýš ve výši úroku do konce fixace. Ke dni konce fixace jde splatit znovu bez poplatku.`);
  }
  if (t.sporne) {
    poznamky.push(`Není jednoznačné, jestli banka stihla zákonnou lhůtu. Sazbu sdělila po ${datum(t.sdeleniDo)}, ale ${lhuta} od sdělení končí přesně v den konce fixace. Zákon neříká, jak se lhůta počítá zpětně.`);
  }
  if (t.pozde) {
    poznamky.push(`Banka sazbu sdělila po zákonné lhůtě (${datum(t.sdeleniDo)}).`);
    poznamky.push(t.novaSazbaOd
      ? `Podle pravidla účinného od ${datum(p.opozdeneSdeleni.ucinnostOd)} začne nová sazba platit až po uplynutí ${mesicu(p.opozdeneSdeleni.mesicuOdSdeleni)} od sdělení, tedy po ${datum(t.novaSazbaOd)}. Od konce fixace do té doby se úvěr úročí repo sazbou ČNB (§ 102 odst. 3 ve znění zákona č. 217/2026 Sb.).`
      : `Nové pravidlo o odkladu sazby se týká až fixací, které končí po ${datum(p.opozdeneSdeleni.konecFixacePo)}.`);
  }
  return { ...t, polozky, poznamky };
}

export function zkontrolujSdeleni(text, konecFixace, pravidla) {
  if (!text) return { hodnota: null };
  if (!jeDatum(text)) return { chyba: 'Vyplň platné datum, nebo pole vymaž.' };
  const p = pravidla.terminy;
  const od = posunMesice(konecFixace, -p.sdeleniNejdriveMesicuPred);
  const doDne = posunMesice(konecFixace, p.sdeleniNejpozdejiMesicuPo);
  if (text < od || text > doDne) return { chyba: `Datum nesedí ke konci fixace. Čekáme den od ${datum(od)} do ${datum(doDne)}.` };
  return { hodnota: text };
}

/**
 * Události do kalendáře: jen termíny, které ještě neproběhly, bez lhůty banky, když už sazbu sdělila. Termíny na stejný den spojíme do jedné události,
 * aby nepřišlo víc připomenutí naráz.
 */
export function udalosti(t) {
  const dny = new Map();
  for (const x of t.polozky.filter((p) => !p.probehlo && !(t.znameSdeleni && p.id === 'sdeleni'))) dny.set(x.datum, [...(dny.get(x.datum) || []), x]);
  return [...dny].map(([den, polozky]) => ({
    id: polozky.map((x) => x.id).join('-'),
    nazev: `Hypotéka: ${polozky.map((x) => `${x.nazev.charAt(0).toLowerCase()}${x.nazev.slice(1)}`).join('; ')}`,
    datum: den,
    popis: polozky.map((x) => x.popis).join('\n'),
    urls: [...new Set(polozky.map((x) => x.url))],
  }));
}

const spriteIkona = (sprite, id) => (sprite ? `<svg class="ikona" aria-hidden="true" focusable="false"><use href="${sprite}#${id}"/></svg>` : '');
export function terminyHtml(t, sprite = '') {
  return t.polozky.map((x) => `<li data-termin="${x.id}"><p class="rk-termin-datum">${spriteIkona(sprite, 'ikona-kalendar')}<time datetime="${x.datum}">${esc(x.datumText)}</time>${x.probehlo ? ' <span class="rk-probehlo">už proběhlo</span>' : ''}</p>`
    + `<div><h3>${esc(x.nazev)}</h3><p>${esc(x.popis)}</p><p class="small">Zákon: <a href="${esc(x.url)}">${esc(x.ustanoveni)}</a></p></div></li>`).join('');
}

/* ---------- celý výstup ---------- */

export function kontrolaSplatky(k) {
  if (!k) return '';
  if (k.sedi) return `Zadaná splátka ${kc(k.zadana)} odpovídá zadání. Z údajů vychází ${kc(k.dopoctena)}.`;
  return `Z údajů vychází splátka ${kc(k.dopoctena)}, zadáváš ${kc(k.zadana)} (rozdíl ${rozdil(k.rozdil)}). Zkontroluj zůstatek, sazbu a zbývající dobu. Splátka z banky může obsahovat i pojištění nebo poplatky.`;
}

function smer(n) {
  if (n === 0) return 'stejně jako dnes';
  return `o ${kc(Math.abs(n))} měsíčně ${n > 0 ? 'víc' : 'míň'} než dnes`;
}

/** Vše, co stránka ukazuje pro platný vstup. */
export function vystup(vstup, { pravidla }) {
  const v = spocitej(vstup, pravidla);
  const stred = v.scenare.find((s) => s.id === 'stredni');
  const krajni = v.scenare.filter((s) => s.id !== 'stredni').map((s) => s.splatka);
  const uvodMimoradne = vstup.mimoradna > 0
    ? (v.poSplatce < 0.5
      ? `Mimořádná splátka ${kc(vstup.mimoradna)} zaplatí celý zůstatek. Úvěr tím končí.`
      : `Mimořádná splátka ${kc(vstup.mimoradna)} sníží zůstatek na ${kc(v.poSplatce)}. Buď pak platíš míň, nebo necháš splátku stejnou a doplatíš dřív.`)
    : 'Zadej mimořádnou splátku ve formuláři a ukážeme, co udělá se splátkou a s délkou splácení.';
  return {
    surove: v,
    vysledek: {
      kicker: `Při střední sazbě ${sazbaText(stred.sazba)}`,
      nadpis: 'Nová splátka po konci fixace',
      cislo: kc(stred.splatka),
      popis: smer(stred.rozdilMesic),
      vysvetleni: `V ostatních scénářích vychází splátka od ${kc(Math.min(...krajni))} do ${kc(Math.max(...krajni))}. Počítáme se zůstatkem ${kc(v.konec.zustatek)} a splácením dalších ${doba(v.konec.zbyvaMesicu)}.`,
      statistiky: [
        { hodnota: kc(v.dnesni), popis: 'Dnešní splátka podle zadání' },
        { hodnota: kc(v.konec.zustatek), popis: 'Zůstatek ke konci fixace' },
        { hodnota: rozdil(stred.rozdilRok), popis: v.mesicuVRoce < 12 ? `Rozdíl za ${mesice(v.mesicuVRoce)}` : 'Rozdíl za rok' },
      ],
    },
    lista: { cislo: kc(stred.splatka), popis: `Splátka při ${sazbaText(stred.sazba)}` },
    tabulkaScenaru: tabulkaScenaru(v),
    fixace: bunkyFixaci(v),
    mimoradna: { uvod: uvodMimoradne, tabulka: vstup.mimoradna > 0 ? tabulkaMimoradne(v) : '' },
    kontrola: kontrolaSplatky(v.kontrola),
    kontrolaSedi: v.kontrola ? v.kontrola.sedi : true,
  };
}

export const konecText = (konec, konecFixace) => `Ke dni ${datum(konecFixace)} (po ${sklonuj(konec.splatek, 'splátce', 'splátkách', 'splátkách')} ode dneška) zbude splácet ${doba(konec.zbyvaMesicu)}.`;

/** Shrnutí do hlaviček kroků formuláře. */
export function shrnuti(vstup) {
  return {
    1: `${kc(vstup.zustatek)}, sazba ${sazbaText(vstup.sazba)}, ${doba(vstup.zbyvaMesicu)}`,
    2: `${datum(vstup.konecFixace)}, nová fixace na ${roky(vstup.fixaceLet)}`,
    3: `${SCENARE.map((s) => sazbaText(vstup.sazby[s.id])).join(' / ')}, mimořádně ${kc(vstup.mimoradna)}`,
  };
}

export function hlaskaChyb(pocet) {
  return `Výsledek neukazujeme, dokud neopravíš označená pole (${cislo(pocet)}).`;
}
