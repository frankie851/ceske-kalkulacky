// Hlídač časového testu – texty a HTML výsledků. Sdílí je build (ukázka bez JavaScriptu) i prohlížeč.
// Žádné částky, lhůty ani sazby tu nejsou natvrdo: vše z výsledků hlidac.js a z pravidel Zdaním to?.
import { kc, cislo, datum, procenta } from '../../js/format.js';
import { esc, kusy, mnozstvi, tabulka, seznam, stitek, pocet, tvar, jmenaAktiv, vetaCeka, listaCeka, varovaniCeka, chybiVeVysledku, proDruh } from '../../js/vypisy/html.js';
import { posledniCena } from '../../js/vypisy/oceneni.js';
import { klicZasoby } from '../../js/vypisy/loty.js';
import { dniMezi } from '../../js/vypisy/hodnoty.js';
import { vyhodnotRok } from '../../js/vypisy/dan.js';
import { prehledLotu, casovaOsa, rocniLimity, rokyPrehledu, simulujProdej } from './hlidac.js';

const dni = (n) => pocet(n, 'den', 'dny', 'dní');
const pct = (podil) => { const p = Math.round(podil * 10000) / 100; return procenta(p, Number.isInteger(p) ? 0 : 1); };
const PUVOD = { rucni: 'doplněno ručně', smena: 'získáno směnou', odmena: 'odměna, nákupní cenu neznáme' };

/** Výhrada, pro která kryptoaktiva osvobození platí (pravidlo společné se Zdaním to?). */
function rozsahOsvobozeni(dane) {
  const r = dane.prodeje.krypto.rozsahOsvobozeni;
  return `${stitek(r.stav)} ${esc(r.kratce)} <a href="${esc(r.zdroj.url)}">Zdroj</a>`;
}

/** Tabulka držených nákupů. */
function tabulkaNakupu(prehled, ctx) {
  if (!prehled.length) return '<p class="muted vy-prazdne">V nahraných datech není žádný držený nákup.</p>';
  const jmeno = jmenaAktiv(prehled);
  const radky = prehled.map((l) => {
    const pozn = l.rucni ? PUVOD.rucni : PUVOD[l.puvod] ?? '';
    return [
      `${esc(jmeno(l.aktivum, l.druh))}${pozn ? `<span class="hc-pozn">${pozn}</span>` : ''}`,
      datum(l.datum),
      mnozstvi(l.zbyva),
      l.zbyvaCenaKc == null ? 'neznámá' : kc(l.zbyvaCenaKc),
      datum(l.osvobozenoOd),
      l.osvobozeno ? '<span class="tag vy-tag-ok">Osvobozeno</span>' : `<span class="tag hc-tag-ceka">Zbývá ${dni(l.dniDoOsvobozeni)}</span>`,
    ];
  });
  const prumer = ctx.v.nastaveni.metoda === 'prumer'
    ? '<p class="small muted">Máš zvolenou průměrnou cenu. Tabulka ukazuje cenu každého nákupu zvlášť, při prodeji se ale použije průměr cen všech držených kusů.</p>' : '';
  return tabulka({
    caption: 'Držené nákupy a den, od kterého je jejich prodej osvobozený',
    sloupce: ['Co', 'Datum nákupu', 'Drženo kusů', 'Nákupní cena', 'Osvobozeno od', 'Stav'],
    radky, vpravo: [2, 3], stack: true,
  }) + prumer;
}

/** Časová osa: nejbližší osvobození přes všechna aktiva a stav po aktivech. */
function osaHtml(prehled) {
  const jmeno = jmenaAktiv(prehled);
  const osy = casovaOsa(prehled).map((a) => ({ ...a, aktivum: jmeno(a.aktivum, a.druh) }));
  if (!osy.length) return '';
  const stavy = osy.map((a) => `<li><span class="hc-osa-nazev">${esc(a.aktivum)}</span>`
    + `<progress class="hc-ukazatel" max="${a.celkem}" value="${a.volne}" aria-label="${esc(a.aktivum)}: podíl kusů po časovém testu"></progress>`
    + `<span class="hc-osa-text">Po časovém testu je teď ${kusy(a.volne, a.aktivum)} z ${mnozstvi(a.celkem)}.</span></li>`).join('');
  const kroky = osy.flatMap((a) => a.kroky.map((k) => ({ ...k, aktivum: a.aktivum, celkem: a.celkem })))
    .sort((x, y) => (x.datum < y.datum ? -1 : x.datum > y.datum ? 1 : x.aktivum.localeCompare(y.aktivum)));
  const body = kroky.slice(0, 12).map((k) => `<li><span class="hc-krok-datum">${datum(k.datum)}</span><span class="hc-krok-za">za ${dni(k.dni)}</span>`
    + `<span class="hc-krok-text">Osvobodí se ${kusy(k.mnozstvi, k.aktivum)}. Volných pak bude ${mnozstvi(k.kumulativne)} z ${mnozstvi(k.celkem)}.</span></li>`).join('');
  const dalsi = kroky.length > 12 ? `<p class="small muted">A dalších ${cislo(kroky.length - 12)} později.</p>` : '';
  return `<h3 class="hc-podnadpis">Kolik je volných teď</h3><ul class="hc-osa">${stavy}</ul>`
    + (kroky.length
      ? `<h3 class="hc-podnadpis">Nejbližší osvobození</h3><ol class="hc-kroky">${body}</ol>${dalsi}`
      : '<p class="small">Všechno, co držíš, je už po časovém testu.</p>');
}

const vyjmenujRoky = (roky) => { const r = [...roky].reverse(); return r.length > 1 ? `${r.slice(0, -1).join(', ')} a ${r.at(-1)}` : String(r[0]); };

/** Proč ukazujeme tenhle rok a co v něm není. Rok jde vybrat, ale nikdo nesmí přehlédnout, že má prodeje i jinde. */
function poznamkaORoce({ letos, prvni, sProdejem, starsi }, rok) {
  const jine = sProdejem.filter((r) => r !== rok);
  const vety = [];
  if (rok !== letos && !sProdejem.includes(letos)) vety.push(`Letos (${letos}) jsme v datech žádný prodej nenašli, proto ukazujeme rok ${rok}. Letošní limit uvidíš, když vybereš ${letos}.`);
  if (jine.length) vety.push(`<strong>Prodeje máš i v ${jine.length > 1 ? 'letech' : 'roce'} ${vyjmenujRoky(jine)}.</strong> Uvidíš je, když výš změníš rok.`);
  if (starsi.length) vety.push(`Prodeje z ${starsi.length > 1 ? 'let' : 'roku'} ${vyjmenujRoky(starsi)} tu nepočítáme, známe jen pravidla platná od roku ${prvni}.`);
  return vety.length ? `<p class="small">${vety.join(' ')}</p>` : '';
}

/** Orientační daň z prodejů za rok, stejná jako v porovnání voleb v kroku 3. */
function danZaRok(ctx, rok) {
  const { v, dane } = ctx;
  const r = vyhodnotRok(v.realizace, rok, dane, { emt: v.emt });
  if (!r.kusy.length && !r.mimoSoucty.length) return '';
  const neuplna = r.neuplne.danNeurcena || chybiVeVysledku(v);
  return `<p class="hc-dan">Orientační daň z prodejů za rok ${rok}: <strong>${kc(r.vysledek.orientacniDan)}</strong>${neuplna ? ' (neúplné, v datech něco chybí)' : ''}</p>`;
}

/** Roční limit a daň za vybraný rok. Bez roku se ukáže výchozí (viz rokyPrehledu). */
export function limityHtml(ctx, vybrany = null) {
  const { v, dane, dnes, zdanimTo } = ctx;
  const roky = rokyPrehledu(v.realizace, dnes, dane);
  const rok = vybrany ?? roky.vychozi;
  const letos = rok === roky.letos;
  const limity = rocniLimity(v.realizace, rok, dane, { emt: v.emt });
  const druhy = dane.prodeje.druhy;
  /** Rok už skončil: nemá smysl psát, kolik do limitu zbývá. Důležité je, jestli se do něj prodeje vešly. */
  const minulyRok = (l, chybi, neznamych) => (l.neoceneno && l.splneno
    ? `Zatím nejde určit, jestli ses v roce ${rok} do limitu ${kc(l.limit)} vešel(a). Prodáno za ${kc(l.uhrn)}, ale ${neznamych} ve výpisu hodnotu.`
    : l.prodeju === 0
    ? (chybi ? `Podle ${chybi.zeCeho} jsi v roce ${rok} nic neprodal(a).` : `V roce ${rok} jsme v nahraných datech nenašli žádný prodej.`)
    : l.splneno
      ? `${chybi ? `Podle ${chybi.zeCeho} v` : 'V'} roce ${rok} prodáno za ${kc(l.uhrn)} z limitu ${kc(l.limit)}. Limit <strong>${chybi ? 'zatím není' : 'není'} překročený</strong>.`
      : `V roce ${rok} prodáno za ${kc(l.uhrn)}. <strong>Limit ${kc(l.limit)} je překročený</strong>: osvobozené jsou jen prodeje po časovém testu.`);
  const polozky = limity.map((l) => {
    const nazev = druhy[l.druh]?.nazev ?? l.druh;
    const chybi = chybiVeVysledku(proDruh(v, l.druh)); // mohl by tam být další prodej, zbytek limitu je proto nejvyšší možný
    const neznamych = !l.neoceneno ? '' : letos ? pocet(l.neoceneno, 'letošní prodej nemá', 'letošní prodeje nemají', 'letošních prodejů nemá') : pocet(l.neoceneno, 'prodej nemá', 'prodeje nemají', 'prodejů nemá');
    const stavText = !letos ? minulyRok(l, chybi, neznamych) : l.neoceneno && l.splneno
      ? `Zatím nejde určit, jestli se do limitu ${kc(l.limit)} vejdeš. Prodáno za ${kc(l.uhrn)}, ale ${neznamych} ve výpisu hodnotu. Do limitu zbývá <strong>nejvýš ${kc(l.zbyva)}</strong>.`
      : chybi && l.prodeju === 0
      ? `Podle ${chybi.zeCeho} jsi letos nic neprodal(a). Do limitu ${kc(l.limit)} zbývá <strong>nejvýš ${kc(l.zbyva)}</strong>.`
      : chybi && l.splneno
      ? `Podle ${chybi.zeCeho} letos prodáno za ${kc(l.uhrn)} z limitu ${kc(l.limit)}. Do limitu zbývá <strong>nejvýš ${kc(l.zbyva)}</strong>.`
      : l.prodeju === 0
      ? `Letos jsme v nahraných datech nenašli žádný prodej. Celý limit ${kc(l.limit)} je volný.`
      : l.splneno
        ? `Letos prodáno za ${kc(l.uhrn)} z limitu ${kc(l.limit)}. Do limitu zbývá <strong>${kc(l.zbyva)}</strong>.`
        : `Letos prodáno za ${kc(l.uhrn)}. <strong>Limit ${kc(l.limit)} je překročený</strong>: osvobozené jsou letos jen prodeje po časovém testu.`;
    return `<li class="hc-limit${l.splneno ? '' : ' hc-limit-pres'}"><span class="hc-limit-nazev">${esc(nazev)}</span>`
      + `<progress class="hc-ukazatel" max="${l.limit}" value="${Math.min(l.uhrn, l.limit)}" aria-label="${esc(nazev)}: vyčerpaná část ročního limitu"></progress>`
      + `<span class="hc-limit-text">${stavText}</span></li>`;
  }).join('');
  const neuplne = limity.some((l) => l.neoceneno)
    ? `<p class="vy-varovani"><strong>Některé ${letos ? 'letošní prodeje' : `prodeje z roku ${rok}`} nemají ocenění.</strong> V limitu nejsou započítané, skutečný úhrn je vyšší. Doplň je v kontrole.</p>` : '';
  const ht = dane.prodeje.hodnotovyTest;
  return `${varovaniCeka(v)}${poznamkaORoce(roky, rok)}<ul class="hc-limity">${polozky}</ul>${neuplne}${danZaRok(ctx, rok)}`
    + seznam([
      `${stitek(ht.stav)} Limit se počítá z <strong>příjmů</strong> z prodejů za rok ${rok}, ne ze zisku. Sčítají se všechny burzy a brokeři dohromady. <a href="${esc(ht.zdroj.url)}">${esc(ht.zdroj.pravniZaklad)}</a>`,
      `${stitek(ht.stav)} Cenné papíry a kryptoaktiva mají každý svůj limit. Směna krypta za jiné krypto se do limitu počítá jako prodej.`,
      `${stitek(ht.zahrnuti.stav)} Do limitu počítáme i prodeje po časovém testu. Zákon mluví o úhrnu bez výjimky, je to opatrnější varianta.`,
      `${stitek(ctx.vypisy.stablecoiny.stav)} Elektronické peněžní tokeny (stablecoiny navázané na jednu měnu) se do limitu nepočítají a limit je neosvobodí.`,
      rozsahOsvobozeni(dane),
    ], 'vy-pravidla')
    + `<p class="small">Celý rok si projdeš v kalkulačce <a href="${esc(zdanimTo)}">Zdaním to?</a>.</p>`;
}

/** Hlavní výsledek: přehled nákupů a časová osa. */
export function vysledekHlidace(ctx) {
  const { v, dane, dnes } = ctx;
  const prehled = prehledLotu(v.loty, dnes, dane);
  const cekajici = prehled.filter((l) => !l.osvobozeno).sort((a, b) => (a.osvobozenoOd < b.osvobozenoOd ? -1 : 1));
  const volnych = prehled.length - cekajici.length;
  let nadpis; let hlavni; let popis; let vysvetleni;
  if (!prehled.length) {
    nadpis = 'Žádné držené nákupy';
    hlavni = '–';
    popis = 'Nahraj výpis s nákupy, nebo nákup doplň ručně.';
    vysvetleni = 'Jakmile tu budou nákupy, uvidíš u každého den, od kterého je prodej osvobozený.';
  } else if (!cekajici.length) {
    nadpis = `${tvar(prehled.length, 'Držený nákup je', 'Všechny držené nákupy jsou', 'Všechny držené nákupy jsou')} po časovém testu`;
    hlavni = '0 dní';
    popis = 'do osvobození, na nic už nečekáš';
    vysvetleni = `Prodej po ${dane.prodeje.casovyTest.let} letech držby je osvobozený od daně z příjmů bez ohledu na částku.`;
  } else {
    const n = cekajici[0];
    nadpis = `Po časovém testu ${tvar(volnych, 'je', 'jsou', 'je')} ${cislo(volnych)} z ${pocet(prehled.length, 'drženého nákupu', 'držených nákupů', 'držených nákupů')}`;
    hlavni = dni(n.dniDoOsvobozeni);
    popis = `do dalšího osvobození: ${mnozstvi(n.zbyva)} ${jmenaAktiv(prehled)(n.aktivum, n.druh)} od ${datum(n.osvobozenoOd)}`;
    vysvetleni = `Nákup je osvobozený den po třetím výročí. Kdo prodá dřív, daní zisk, pokud se nevejde do ročního limitu.`;
  }
  if (vetaCeka(v)) vysvetleni = `${vetaCeka(v)} ${vysvetleni}`;
  const dn = dane.prodeje.casovyTest.denNabyti;
  const cp = prehled.some((l) => l.druh === 'cenny-papir')
    ? `<p class="vy-varovani">${stitek(ctx.pravidla.prodejNaHrane.stav)} ${esc(ctx.pravidla.prodejNaHrane.text)} <a href="${esc(dn.zdroj.url)}">Zdroj</a></p>` : '';
  const krypto = prehled.some((l) => l.druh === 'kryptoaktivum') ? `<p class="vy-varovani">${rozsahOsvobozeni(dane)}</p>` : '';
  // Slovo „ukázka“ je v liště první a popis krátký, aby ho úzký displej neuřízl.
  const lista = prehled.length && cekajici.length ? (ctx.ukazka ? 'do osvobození' : 'do dalšího osvobození') : 'časový test';
  return {
    nadpis, cislo: hlavni, popis, vysvetleni,
    lista: { cislo: hlavni, popis: ctx.ukazka ? `Ukázka: ${lista}` : `${listaCeka(v)}${listaCeka(v) && lista !== 'časový test' ? 'osvobození' : lista}` },
    detail: tabulkaNakupu(prehled, ctx) + cp + krypto + osaHtml(prehled),
    prehled,
  };
}

/* ================= Simulace prodeje ================= */

/**
 * Aktiva, která jde simulovat (držená), s poslední cenou z dat.
 * @returns {Array<{ hodnota, nazev, aktivum, druh, drzeno, posledni }>} hodnota – pro nabídku: zkratka, a když ji má
 *   akcie i krypto, tak zkratka s druhem; nazev – text nabídky
 */
export function moznostiSimulace(ctx) {
  const prehled = prehledLotu(ctx.v.loty, ctx.dnes, ctx.dane);
  const podle = new Map();
  for (const l of prehled) {
    const klic = klicZasoby(l.druh, l.aktivum);
    if (!podle.has(klic)) podle.set(klic, { aktivum: l.aktivum, druh: l.druh, drzeno: 0 });
    podle.get(klic).drzeno += l.zbyva;
  }
  const jmeno = jmenaAktiv(prehled);
  return [...podle.values()].sort((a, b) => a.aktivum.localeCompare(b.aktivum) || a.druh.localeCompare(b.druh)).map((a) => {
    const nazev = jmeno(a.aktivum, a.druh);
    return { ...a, nazev, hodnota: nazev === a.aktivum ? a.aktivum : klicZasoby(a.druh, a.aktivum), posledni: posledniCena(ctx.v.ocenene, a.aktivum, a.druh) };
  });
}

/** Výchozí vstup simulace: první aktivum, vše, co ještě není osvobozené (jinak polovina), poslední cena. */
export function vychoziSimulace(ctx) {
  const m = moznostiSimulace(ctx);
  if (!m.length) return null;
  const a = m[0];
  return { aktivum: a.aktivum, druh: a.druh, mnozstvi: a.drzeno, cenaZaKus: a.posledni ? Math.round(a.posledni.cena * 100) / 100 : null, datum: ctx.dnes };
}

const ZAVERY = {
  'osvobozeno-cas': ['Osvobozeno časovým testem', 'vy-tag-ok'],
  'osvobozeno-limit': ['Osvobozeno ročním limitem', 'vy-tag-ok'],
  castecne: ['Částečně osvobozeno', 'hc-tag-ceka'],
  zdanitelne: ['Zdanitelné', 'hc-tag-dan'],
  'nelze-urcit': ['Nelze určit', 'vy-tag-pozor'],
};

/**
 * @param {{ aktivum, druh?, mnozstvi, cenaZaKus, datum }} vstup
 * @returns {string} HTML výsledku simulace
 */
export function simulaceHtml(vstup, ctx) {
  const { v, dane, pravidla, zdanimTo } = ctx;
  const moznost = moznostiSimulace(ctx).find((m) => m.aktivum === vstup?.aktivum && (!vstup.druh || m.druh === vstup.druh));
  // Soubor, který čeká na určení sloupců, i nepřečtený řádek může být nákup nebo letošní prodej: bez nich výsledek není konečný.
  const ceka = chybiVeVysledku(v);
  if (!moznost) return `${ceka ? varovaniCeka(v) : ''}<p class="muted vy-prazdne">Až tu budou držené nákupy, můžeš si vyzkoušet prodej.</p>`;
  if (Number.isNaN(vstup.mnozstvi) || Number.isNaN(vstup.cenaZaKus)) return '<p class="vy-varovani">Číslu nerozumíme. Desetinná místa piš s čárkou (0,5) a tisíce bez tečky (1250).</p>';
  if (!(vstup.mnozstvi > 0) || !(vstup.cenaZaKus >= 0) || vstup.cenaZaKus == null) return '<p class="vy-varovani">Doplň, kolik kusů chceš prodat a za jakou cenu za kus.</p>';
  if (!vstup.datum || vstup.datum < ctx.dnes) return '<p class="vy-varovani">Datum prodeje nemůže být v minulosti. Simulace počítá s prodejem dnes nebo později.</p>';
  const s = simulujProdej({ ...vstup, druh: moznost.druh }, {
    ocenene: v.ocenene, prevody: v.prevody.platne, povahy: ctx.stav.povahy || {}, metoda: v.nastaveni.metoda, dane, emt: v.emt,
  }, { maxKroku: pravidla.simulace.maxKroku });
  if (!s) return '<p class="vy-varovani">Simulaci se nepodařilo spočítat. Zkontroluj zadání.</p>';

  const sazba = dane.dane.sazba;
  const casti = ceka ? [varovaniCeka(v)] : [];
  const hlavni = ceka || s.neurcite
    ? `<p class="hc-sim-cislo">zatím ${kc(s.danNavic)}</p><p class="hc-sim-popis">orientační daň z tohoto prodeje. Může vyjít víc i míň, protože ${ceka?.soubory ? 'nejsou načtené všechny soubory' : ceka ? 'některé řádky nástroj nepřečetl' : 'v datech chybí nákup nebo ocenění'}.</p>`
    : `<p class="hc-sim-cislo">${kc(s.danNavic)}</p><p class="hc-sim-popis">orientační daň z tohoto prodeje (${datum(s.datum)}, sazba ${pct(sazba.hodnota)})</p>`;
  casti.push(`<div class="hc-sim-hlava">${hlavni}</div>`);
  casti.push(`<ul class="stats"><li class="stat"><b>${kc(s.prijemKc)}</b><span>příjem z prodeje</span></li>`
    + `<li class="stat"><b>${kc(s.zdanitelnyZiskNavic)}</b><span>zdanitelný zisk navíc</span></li>`
    + `<li class="stat sage"><b>${kc(s.kusy.filter((k) => k.zaver === 'osvobozeno-cas' || k.zaver === 'osvobozeno-limit').reduce((a, k) => a + k.prijemKc, 0))}</b><span>z příjmu je osvobozeno</span></li></ul>`);

  if (s.chybiNakup > 0) {
    casti.push(`<p class="vy-varovani"><strong>Prodáváš víc, než kolik je v nahraných datech.</strong> Pro ${kusy(s.chybiNakup, vstup.aktivum)} chybí nákup. Daň z nich neurčíme a nepočítáme je jako osvobozené.</p>`);
  }

  const radky = s.kusy.map((k) => {
    const [text, trida] = ZAVERY[k.zaver] ?? ZAVERY['nelze-urcit'];
    const kdy = k.zaver === 'zdanitelne' && k.osvobozenoOd ? `<span class="hc-pozn">osvobozeno až od ${datum(k.osvobozenoOd)}</span>` : '';
    return [
      k.nakup ? `Nákup ${datum(k.nakup)}` : 'Nákup chybí',
      mnozstvi(k.mnozstvi),
      kc(k.prijemKc),
      k.problem ? 'neznámá' : kc(k.nakladyKc),
      `<span class="tag ${trida}">${text}</span>${kdy}`,
    ];
  });
  casti.push(tabulka({
    caption: 'Které nákupy se při tomto prodeji použijí',
    sloupce: ['Nákup', 'Kusů', 'Příjem', 'Nákupní cena', 'Výsledek'], radky, vpravo: [1, 2, 3], stack: true,
  }));
  casti.push(`<p class="small muted">Nákupy přiřazujeme způsobem „${esc(dane.prodeje.prirazeni.metody[v.nastaveni.metoda].nazev.toLowerCase())}“. Změníš to v kroku 3 nahoře.</p>`);

  // Roční limit před prodejem a po něm
  const druh = moznost.druh;
  const pred = s.uhrnyBez[druh]; const po = s.uhrny[druh];
  if (s.typZT === 'emt') {
    casti.push(`<p class="hc-sim-limit">${stitek(ctx.vypisy.stablecoiny.stav)} ${esc(vstup.aktivum)} bereme jako elektronický peněžní token. Do ročního limitu se nepočítá a limit ho neosvobodí, platí pro něj jen časový test.</p>`);
  } else {
    const zaver = !po.splneno ? 'Limit je překročený, osvobozené jsou jen kusy po časovém testu.'
      : s.neoceneno ? `U ${pocet(s.neoceneno, 'prodeje', 'prodejů', 'prodejů')} za tento rok ale neznáme hodnotu, proto zatím nejde určit, jestli se do limitu vejdeš. Doplň ji v kroku 2.`
        : ceka ? `Podle ${ceka.zeCeho} se do limitu vejdeš. S dalšími letošními prodeji to může vyjít jinak.`
          : 'Do limitu se vejdeš, proto je prodej osvobozený celý.';
    casti.push(`<p class="hc-sim-limit">Roční limit ${kc(po.limit)} za rok ${s.rok}: před prodejem ${kc(pred.uhrnProTest)}, po něm ${kc(po.uhrnProTest)}. ${zaver}</p>`);
  }
  if (druh === 'kryptoaktivum' && s.kusy.some((k) => k.zaver.startsWith('osvobozeno') || k.zaver === 'castecne')) {
    casti.push(`<p class="hc-sim-limit">${rozsahOsvobozeni(dane)}</p>`);
  }
  if (s.limitPadl.length) {
    casti.push(`<p class="vy-varovani"><strong>Tímhle prodejem překročíš roční limit.</strong> Zdaní se pak i dřívější letošní prodeje, které limit dosud osvobozoval. Daň navíc je proto vyšší než daň ze samotného prodeje.</p>`);
  }

  // Prodej těsně po datu osvobození u cenných papírů: rozhoduje den vypořádání
  const rezerva = dane.prodeje.casovyTest.denNabyti.rezervaDni;
  const naHrane = s.kusy.some((k) => k.osvobozenoOd && k.osvobozenoOd <= s.datum && dniMezi(k.osvobozenoOd, s.datum) <= rezerva);
  if (naHrane) {
    const hrana = pravidla.prodejNaHrane;
    casti.push(`<p class="vy-varovani">${stitek(hrana.stav)} <strong>Prodáváš jen pár dní po datu osvobození.</strong> ${esc(druh === 'cenny-papir' ? hrana.text : hrana.textKrypto)}</p>`);
  }

  // Když počkáš
  if (s.cekani.length) {
    const radkyC = s.cekani.map((c) => [
      `${datum(c.datum)}${c.jinyRok ? `<span class="hc-pozn">už rok ${c.rok}</span>` : ''}`,
      dni(c.dni),
      `${ceka || c.neurcite ? 'zatím ' : ''}${kc(c.danNavic)}`,
      `${ceka || c.neurcite || s.neurcite ? 'zatím ' : ''}${c.usetris > 0 ? `<strong>${kc(c.usetris)}</strong>` : kc(c.usetris)}`,
    ]);
    casti.push('<h3 class="hc-podnadpis">Kolik ušetříš, když počkáš</h3>'
      + tabulka({ caption: 'Daň ze stejného prodeje při stejné ceně, když s ním počkáš na osvobození dalšího nákupu', sloupce: ['Prodat až', 'Za jak dlouho', 'Orientační daň', 'Ušetříš'], radky: radkyC, vpravo: [2, 3], stack: true })
      + (s.vynechanoKroku ? `<p class="small muted">Dalších ${cislo(s.vynechanoKroku)} mezikroků jsme vynechali.</p>` : '')
      + (s.cekani.some((c) => c.jinyRok) ? '<p class="small muted">Prodej v dalším roce se počítá do ročního limitu toho roku a daní se podle jeho pravidel.</p>' : ''));
  } else if (ceka) {
    casti.push(`<p class="small">Jestli něco ušetříš čekáním, uvidíš, až budou načtené všechny ${ceka.soubory ? 'soubory' : 'řádky'}.</p>`);
  } else if (s.danNavic === 0 && !s.neurcite) {
    casti.push('<p class="hc-sim-ok">Z tohoto prodeje nevychází žádná daň. Čekáním nic neušetříš.</p>');
  } else if (!s.neurcite) {
    casti.push('<p class="small">Čekáním tady nic neušetříš: žádný z použitých nákupů se časovým testem neosvobodí později.</p>');
  }

  // Vyšší sazba
  const h = s.vyssiSazba.hranice;
  // „Nejvýš“ platí jen tehdy, když je zisk konečný. S dalším souborem nebo doplněným nákupem může být daň vyšší.
  const nejvys = ceka || s.neurcite ? '' : ` Kdyby do vyšší sazby spadl celý tento zisk, byla by daň nejvýš ${kc(s.vyssiSazba.danNejvys)}.`;
  const veta = h
    ? `Počítáme základní sazbou ${pct(sazba.hodnota)}. Vyšší sazba ${pct(s.vyssiSazba.sazba)} platí pro část ročního základu daně nad ${kc(h.castka)} (rok ${h.rok}, ${sazba.vyssiSazba.nasobek}násobek průměrné mzdy). Do základu patří i tvoje mzda a další příjmy.${nejvys}`
    : `Počítáme základní sazbou ${pct(sazba.hodnota)}. Hranici vyšší sazby ${pct(s.vyssiSazba.sazba)} pro rok ${s.rok} v pravidlech zatím nemáme.`;
  casti.push(`<p class="hc-sim-sazba">${stitek(h ? h.stav : 'neovereno')} ${veta}${h?.zdroj ? ` <a href="${esc(h.zdroj.url)}">Zdroj</a>` : ''}</p>`);

  casti.push(`<details class="vy-blok"><summary><span class="vy-blok-nadpis">S čím simulace počítá</span></summary><div class="vy-blok-telo">${seznam([
    ...pravidla.simulace.predpoklady.map(esc),
    'Daň je jen z prodejů v nahraných datech. Slevy na dani, ztráty z jiných prodejů téhož druhu mimo nahraná data ani pojistné nástroj nezná.',
  ], 'vy-seznam')}<p class="small">Skutečný prodej si pak zadej do <a href="${esc(zdanimTo)}">Zdaním to?</a>.</p></div></details>`);
  return casti.join('');
}

/** Text u pole ceny: odkud je předvyplněná. */
export function napovedaCeny(moznost) {
  if (!moznost?.posledni) return 'Cenu jsme v nahraných datech nenašli. Zadej vlastní odhad v korunách za kus.';
  return `Předvyplněno z posledního obchodu v nahraných datech (${datum(moznost.posledni.datum)}, ${moznost.posledni.platforma}). Dnešní cena je nejspíš jiná, přepiš ji.`;
}

/** Hodnota do textového pole: číslo s desetinnou čárkou bez oddělovače tisíců. */
export const doPole = (n, des = 8) => (n == null || !Number.isFinite(n) ? '' : String(Math.round(n * 10 ** des) / 10 ** des).replace('.', ','));
