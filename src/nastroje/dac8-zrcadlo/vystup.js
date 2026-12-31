// DAC8 zrcadlo – texty a HTML výsledků. Sdílí je build (ukázka bez JavaScriptu) i prohlížeč.
// Co burza hlásí, je v rules.json; stav zákona v src/_data/zmeny2027.json; daňová pravidla
// (limit, časový test, sazba) počítá kalkulačka Zdaním to? přes src/js/vypisy/dan.js.
import { kc, cislo, procenta } from '../../js/format.js';
import { esc, mnozstvi, tabulka, stitek, pocet, tvar, vetaCeka, listaCeka, varovaniCeka, chybiVeVysledku, proDruh } from '../../js/vypisy/html.js';
import { vyhodnotRok } from '../../js/vypisy/dan.js';
import { souhrnDac8, hlaseneRoky, dopady, KATEGORIE } from './dac8.js';

const pct = (podil) => { const p = Math.round(podil * 10000) / 100; return procenta(p, Number.isInteger(p) ? 0 : 1); };
const castkaVMene = (castka, mena) => (mena === 'CZK' ? kc(castka, Number.isInteger(castka) ? 0 : 2) : `${cislo(castka, 2)}\u00a0${esc(mena)}`);

/** Stablecoiny navázané na jednu měnu (seznam je ve společných pravidlech výpisů). */
const tokenyMeny = ({ vypisy }) => new Set(Object.entries(vypisy.stablecoiny.tokeny).filter(([, t]) => t.emt).map(([kod]) => kod));

/** Součet v korunách. Když neznáme hodnotu žádného obchodu, je to „–“, ne „0 Kč“. */
const soucetKc = (b) => (b.pocet && b.pocet === b.bezHodnoty ? '–' : kc(b.hodnotaKc));
/** Dovětek, kolika obchodům hodnota chybí („, u 2 hodnotu neznáme“). */
const bezHodnotyText = (b) => (!b.bezHodnoty ? '' : b.pocet === b.bezHodnoty ? ', hodnotu neznáme' : `, u ${cislo(b.bezHodnoty)} hodnotu neznáme`);

/** Roky, které zrcadlo nabízí (hlášené), a starší roky v datech, za které se nehlásí. */
export function rokyZrcadla(ctx) {
  const souhrn = souhrnDac8(ctx.v.ocenene, { stablecoiny: tokenyMeny(ctx) });
  const hlasene = hlaseneRoky(souhrn, ctx.stavZakona.prvniObdobi);
  return { souhrn, hlasene, roky: hlasene.map((r) => r.rok), starsi: souhrn.roky.filter((r) => r.rok < ctx.stavZakona.prvniObdobi).map((r) => r.rok) };
}

function bunkaCastky(kategorie, b) {
  if (kategorie === 'prevodDovnitr' || kategorie === 'prevodVen') return '<span class="dz-pozn">tržní hodnotu určí burza</span>';
  const bez = b.bezHodnoty ? `<span class="dz-pozn vy-pozor">${pocet(b.bezHodnoty, 'transakce', 'transakce', 'transakcí')} bez hodnoty ve výpisu, v součtu ${tvar(b.bezHodnoty, 'není', 'nejsou', 'není')}</span>` : '';
  if (kategorie === 'nakupSmena' || kategorie === 'prodejSmena') {
    return `${b.pocet > b.bezHodnoty ? `${kc(b.hodnotaKc)}<span class="dz-pozn">hodnota z tvého výpisu</span>` : '–'}${bez}`;
  }
  const meny = Object.entries(b.meny);
  if (!meny.length) return `–${bez}`;
  const text = meny.map(([mena, castka]) => castkaVMene(castka, mena)).join(' + ');
  const jenKoruny = meny.length === 1 && meny[0][0] === 'CZK';
  return `${text}${jenKoruny ? '' : `<span class="dz-pozn">v korunách asi ${kc(b.hodnotaKc)} (kurz ČNB)</span>`}${bez}`;
}

/** Výstup A – „Co uvidí úřad“ za zvolený rok. */
export function vystupA(ctx, rok) {
  const { souhrn, hlasene, starsi } = rokyZrcadla(ctx);
  const r = hlasene.find((x) => x.rok === rok);
  const kategorie = Object.fromEntries(ctx.pravidla.hlaseni.kategorie.map((k) => [k.id, k]));
  const casti = [];
  if (!r) {
    casti.push(`<p class="muted vy-prazdne">V nahraných datech nejsou za rok ${ctx.stavZakona.prvniObdobi} ani pozdější žádné obchody ani převody kryptoaktiv.</p>`);
  } else {
    const aktiv = new Set(r.platformy.flatMap((p) => p.aktiva.map((a) => a.aktivum)));
    const { prodejFiat, prodejSmena, nakupFiat } = r.soucet;
    casti.push(`<ul class="stats"><li class="stat"><b>${soucetKc(prodejFiat)}</b><span>prodeje za běžnou měnu (${pocet(prodejFiat.pocet, 'prodej', 'prodeje', 'prodejů')}${bezHodnotyText(prodejFiat)})</span></li>`
      + `<li class="stat"><b>${soucetKc(prodejSmena)}</b><span>směny za jiné krypto (${pocet(prodejSmena.pocet, 'směna', 'směny', 'směn')}${bezHodnotyText(prodejSmena)})</span></li>`
      + `<li class="stat"><b>${soucetKc(nakupFiat)}</b><span>nákupy za běžnou měnu (${pocet(nakupFiat.pocet, 'nákup', 'nákupy', 'nákupů')}${bezHodnotyText(nakupFiat)})</span></li>`
      + `<li class="stat"><b>${cislo(r.soucet.prevodVen.pocet)}</b><span>${tvar(r.soucet.prevodVen.pocet, 'převod', 'převody', 'převodů')} z burzy ven</span></li></ul>`);
    casti.push(`<p class="small muted">Součty jsou za ${pocet(r.platformy.length, 'burzu', 'burzy', 'burz')} a ${pocet(aktiv.size, 'kryptoaktivum', 'kryptoaktiva', 'kryptoaktiv')}. Každá burza hlásí zvlášť a ke svému hlášení přidá tvoje identifikační údaje.</p>`);
    const st = ctx.pravidla.stablecoiny;
    const stablecoiny = tokenyMeny(ctx);
    for (const p of r.platformy) {
      const tabulky = p.aktiva.map((a) => {
        const radky = KATEGORIE.filter((k) => a[k].pocet > 0).map((k) => [
          `${esc(kategorie[k]?.nazev ?? k)}<span class="dz-pozn">${esc(kategorie[k]?.bod ?? '')}</span>${a[k].seStablecoinem ? `<span class="dz-pozn">${stitek(st.stav)} ${pocet(a[k].seStablecoinem, 'směna', 'směny', 'směn')} se stablecoinem: ${esc(st.smena)}</span>` : ''}`,
          bunkaCastky(k, a[k]),
          `${mnozstvi(a[k].jednotky)}\u00a0${esc(a.aktivum)}`,
          cislo(a[k].pocet),
        ]);
        return `<div class="dz-aktivum"><h4>${esc(a.aktivum)}</h4>${stablecoiny.has(a.aktivum) ? `<p class="dz-pozn">${stitek(st.stav)} ${esc(st.text)} <a href="${esc(st.zdroj.url)}">Zdroj</a></p>` : ''}${tabulka({
          caption: `${a.aktivum} na ${p.platforma}: roční součty za rok ${rok}`,
          sloupce: ['Co burza nahlásí', 'Částka nebo hodnota', 'Počet jednotek', 'Počet transakcí'], radky, vpravo: [1, 2, 3], stack: true,
        })}</div>`;
      }).join('');
      casti.push(`<section class="dz-platforma"><h3>${esc(p.platforma)}</h3>${tabulky}</section>`);
    }
  }
  if (starsi.length) {
    casti.push(`<p class="small muted">V nahraných datech jsou i roky ${starsi.sort((a, b) => a - b).join(', ')}. Za ně se podle ${ctx.stavZakona.stav === 'navrh' ? 'návrhu' : 'zákona'} nehlásí, proto je zrcadlo neukazuje.</p>`);
  }
  const m = souhrn.mimo;
  const mimo = [];
  if (m.cennePapiry) mimo.push(`${pocet(m.cennePapiry, 'transakce', 'transakce', 'transakcí')} s cennými papíry. ${esc(ctx.pravidla.cennePapiry.text)}`);
  if (m.bezneMeny) mimo.push(`${pocet(m.bezneMeny, 'vklad nebo výběr', 'vklady nebo výběry', 'vkladů nebo výběrů')} běžné měny. Do hlášení o kryptoaktivech nepatří.`);
  if (m.poplatky) mimo.push(`${pocet(m.poplatky, 'poplatek placený', 'poplatky placené', 'poplatků placených')} kryptoaktivem. Jak je burza do hlášení zahrne, nevíme.`);
  if (mimo.length) casti.push(`<details class="vy-blok"><summary><span class="vy-blok-nadpis">Co v zrcadle není</span></summary><div class="vy-blok-telo"><ul class="vy-seznam">${mimo.map((x) => `<li>${x}</li>`).join('')}</ul></div></details>`);
  return casti.join('');
}

/** Hlava karty výsledku. */
export function hlavaZrcadla(ctx, rok) {
  const { hlasene } = rokyZrcadla(ctx);
  const r = hlasene.find((x) => x.rok === rok);
  const navrh = ctx.stavZakona.stav === 'navrh' ? ' Podle návrhu zákona, který zatím neplatí.' : '';
  const v = proDruh(ctx.v, 'kryptoaktivum');
  const ceka = vetaCeka(v) ? `${vetaCeka(v)} ` : '';
  if (!r) {
    return {
      nadpis: `Za rok ${ctx.stavZakona.prvniObdobi} a pozdější tu nic k hlášení není`, cislo: '–',
      popis: 'Nahraj výpis z burzy za hlášený rok.',
      vysvetleni: `${ceka}Burzy mají poprvé hlásit za rok ${ctx.stavZakona.prvniObdobi}.${navrh}`,
      lista: { cislo: '–', popis: ctx.ukazka ? 'Ukázka: úřad uvidí' : `${listaCeka(v)}úřad uvidí` },
    };
  }
  const { prodejFiat: p, prodejSmena: s } = r.soucet;
  const vse = { pocet: p.pocet + s.pocet, bezHodnoty: p.bezHodnoty + s.bezHodnoty, hodnotaKc: p.hodnotaKc + s.hodnotaKc };
  const celkem = soucetKc(vse);
  return {
    nadpis: `Co o tobě burzy nahlásí za rok ${rok}`,
    cislo: celkem,
    popis: `prodeje a směny krypta, které úřad uvidí${bezHodnotyText(vse)}`,
    vysvetleni: `${ceka}Úřad dostane roční součty za každé kryptoaktivum, ne jednotlivé obchody. Nákupní ceny ani zisk v nich nejsou.${navrh}`,
    // Slovo „ukázka“ je v liště první a popis krátký, aby ho úzký displej neuřízl. Rok je v kartě výsledku.
    lista: { cislo: celkem, popis: ctx.ukazka ? 'Ukázka: úřad uvidí' : `${listaCeka(v)}úřad uvidí${listaCeka(v) ? '' : ` za rok ${rok}`}` },
  };
}

/** Výstup B – „Co z toho plyne pro mě“. */
export function vystupB(ctx, rok) {
  const { dane, pravidla, zdanimTo } = ctx;
  const v = proDruh(ctx.v, 'kryptoaktivum');
  // Nenačtený soubor nebo nepřečtený řádek může být další prodej: „vejdeš se“ pak tvrdit nejde.
  const chybi = chybiVeVysledku(v);
  const proc = chybi?.soubory ? 'Některé soubory ale ještě nejsou načtené' : 'Některé řádky ale nástroj nepřečetl';
  const { hlasene } = rokyZrcadla(ctx);
  const r = hlasene.find((x) => x.rok === rok);
  if (!r) return `${varovaniCeka(v)}<p class="muted vy-prazdne">Až tu budou obchody za hlášený rok, uvidíš, co z nich plyne pro daně.</p>`;
  const krypto = v.realizace.filter((k) => k.druh === 'kryptoaktivum');
  const vyh = vyhodnotRok(krypto, rok, dane, { emt: v.emt });
  const d = dopady(r, vyh);
  const pr = dane.prodeje;
  const ht = pr.hodnotovyTest;
  const odkaz = `<a href="${esc(zdanimTo)}">Projít prodeje ve Zdaním to?</a>`;
  const zdroj = (z) => (z?.url ? ` <a href="${esc(z.url)}">${esc(z.pravniZaklad ?? 'Zdroj')}</a>` : '');
  const zavery = [];
  const pridej = (ton, nadpis, text, zaklad) => zavery.push(`<li class="dz-zaver dz-zaver-${ton}"><h3>${nadpis}</h3><p>${text}</p><p class="dz-zaklad"><strong>Na čem to stojí:</strong> ${zaklad}</p></li>`);

  const prodano = d.prodejuPocet + d.smenPocet;
  if (!prodano && chybi) {
    pridej('pozor', `Podle ${chybi.zeCeho} jsi v roce ${rok} krypto neprodával(a)`,
      `Z nákupů a převodů daň nevzniká. ${proc} a může mezi nimi být prodej nebo směna. Dokonči to v kroku ${chybi.soubory ? 1 : 2}.`,
      `Daní se příjem z prodeje, nákup ani převod mezi vlastními účty příjmem není.${zdroj(pr.casovyTest.zdroj)}`);
  } else if (!prodano) {
    pridej('ok', `V roce ${rok} jsi krypto neprodával(a)`,
      'V nahraných datech není za tento rok žádný prodej ani směna. Z nákupů a převodů daň nevzniká.',
      `Daní se příjem z prodeje, nákup ani převod mezi vlastními účty příjmem není.${zdroj(pr.casovyTest.zdroj)}`);
  } else if (d.limit?.splneno && d.limitNejisty) {
    pridej('pozor', `Zatím nejde určit, jestli se vejdeš do ročního limitu ${kc(d.limit.limit)}`,
      `Známé příjmy z prodejů a směn krypta za rok ${rok} jsou ${kc(d.limit.uhrn)}. ${pocet(d.limitNejisty, 'obchod ale nemá', 'obchody ale nemají', 'obchodů ale nemá')} ve výpisu hodnotu, takže skutečný součet je vyšší. Když se do limitu vejde, je osvobozené všechno. Když ne, jsou osvobozené jen kusy držené déle než ${pr.casovyTest.let} roky. Doplň hodnotu v kroku 2.`,
      `${stitek(ht.stav)} Limit se počítá z příjmů, ne ze zisku, a sčítají se všechny burzy.${zdroj(ht.zdroj)}`);
  } else if (d.limit?.splneno && chybi) {
    pridej('pozor', `Zatím nejde určit, jestli se vejdeš do ročního limitu ${kc(d.limit.limit)}`,
      `Podle ${chybi.zeCeho} jsou příjmy z prodejů a směn krypta za rok ${rok} ${kc(d.limit.uhrn)}. ${proc} a může mezi nimi být další prodej. Když se do limitu vejde i s nimi, je osvobozené všechno. Když ne, jsou osvobozené jen kusy držené déle než ${pr.casovyTest.let} roky. Dokonči to v kroku ${chybi.soubory ? 1 : 2}.`,
      `${stitek(ht.stav)} Limit se počítá z příjmů, ne ze zisku, a sčítají se všechny burzy.${zdroj(ht.zdroj)}`);
  } else if (d.limit?.splneno) {
    pridej('ok', `Vejdeš se do ročního limitu ${kc(d.limit.limit)}`,
      `Příjmy z prodejů a směn krypta za rok ${rok} jsou ${kc(d.limit.uhrn)}. Limit nepřesahují, takže jsou osvobozené všechny, bez ohledu na to, jak dlouho jsi krypto držel(a). ${odkaz}`,
      `${stitek(ht.stav)} Limit se počítá z příjmů, ne ze zisku, a sčítají se všechny burzy. Pozor: počítají se i burzy a peněženky, které jsi sem nenahrál(a).${zdroj(ht.zdroj)}`);
  } else if (d.limit) {
    const cas = vyh.kusy.filter((k) => k.zaver === 'osvobozeno-cas').reduce((a, k) => a + k.prijemKc, 0);
    const zdan = vyh.kusy.filter((k) => k.zaver === 'zdanitelne' || k.zaver === 'castecne').reduce((a, k) => a + k.prijemKc, 0);
    const neurcite = d.neuplne?.danNeurcena || chybi;
    pridej('dan', `Jsi nad ročním limitem ${kc(d.limit.limit)}`,
      `Příjmy z prodejů a směn krypta za rok ${rok} jsou ${kc(d.limit.uhrn)}. Osvobozené jsou jen prodeje kusů držených déle než ${pr.casovyTest.let} roky: ${kc(cas)}. Zdanitelné prodeje dělají ${kc(zdan)}, zisk z nich ${kc(d.zdanitelnyRozdil)} a orientační daň ${neurcite ? 'zatím ' : ''}<strong>${kc(d.orientacniDan)}</strong> (sazba ${pct(dane.dane.sazba.hodnota)}). ${neurcite ? `Může vyjít víc i míň, protože ${d.neuplne?.danNeurcena ? 've výpisu něco chybí' : 'něco není načtené'}. ` : ''}${odkaz}`,
      `${stitek(pr.casovyTest.stav)} Časový test se posuzuje u každého nákupu zvlášť. Nákupy k prodejům přiřazujeme způsobem „${esc(pr.prirazeni.metody[v.nastaveni.metoda].nazev.toLowerCase())}“.${zdroj(pr.casovyTest.zdroj)}`);
  }
  if (vyh.kusy.some((k) => k.zaver.startsWith('osvobozeno') || k.zaver === 'castecne')) {
    const rozsah = pr.krypto.rozsahOsvobozeni;
    pridej('pozor', 'Osvobození neplatí pro každé krypto', esc(rozsah.text), `${stitek(rozsah.stav)}${zdroj(rozsah.zdroj)}`);
  }
  if (d.limit?.mimoTest) {
    pridej('dan', 'Stablecoiny se do limitu nepočítají',
      `${pocet(d.limit.mimoTest, 'prodej stablecoinu bereme', 'prodeje stablecoinů bereme', 'prodejů stablecoinů bereme')} jako prodej elektronického peněžního tokenu. Do ročního limitu nevstupuje a limit ho neosvobodí, platí pro něj jen časový test. Volbu změníš v kroku 3.`,
      `${stitek(ctx.vypisy.stablecoiny.stav)} ${esc(ctx.vypisy.stablecoiny.text)}${zdroj(ctx.vypisy.stablecoiny.zdroj)}`);
  }
  if (d.smenPocet) {
    pridej('dan', 'Směna krypta za krypto je prodej',
      `Úřad uvidí ${pocet(d.smenPocet, 'směnu', 'směny', 'směn')}${d.smenPocet > d.smenBezHodnoty ? ` v hodnotě ${kc(d.smenyKc)}` : ''}${bezHodnotyText({ pocet: d.smenPocet, bezHodnoty: d.smenBezHodnoty })}. Směna se daní jako prodej: příjmem je hodnota toho, co jsi dostal(a), v korunách ke dni směny. Do ročního limitu se počítá.`,
      `${stitek('plati')} Informace Generálního finančního ředitelství ke zdanění kryptoměn. <a href="${esc(pravidla.kontrolniSeznam.find((k) => k.zdroj?.url?.includes('Info_kryptomeny'))?.zdroj.url ?? zdanimTo)}">Zdroj</a>`);
  }
  if (prodano) {
    const bez = d.prodejuBezHodnoty + d.smenBezHodnoty;
    const zaKolik = bez === prodano ? ' (za kolik, ve výpisu není)' : ` za ${kc(d.prodejeKc + d.smenyKc)}${bez ? ` a k tomu ${pocet(bez, 'obchod, u kterého', 'obchody, u kterých', 'obchodů, u kterých')} hodnotu neznáme` : ''}`;
    pridej('pozor', 'Úřad uvidí příjem, ne tvoje náklady',
      `V hlášení bude, že jsi prodal(a) nebo směnil(a) krypto${zaKolik}. Nebude tam, za kolik jsi nakoupil(a) ani jak dlouho jsi držel(a). Že je prodej osvobozený nebo jaký byl zisk, dokládáš ty: výpisy s nákupy a vlastní evidencí.`,
      `${stitek(pravidla.coUradNevidi.stav)} Výčet hlášených údajů v ${ctx.stavZakona.stav === 'navrh' ? 'návrhu zákona' : 'zákoně'}.${zdroj(pravidla.coUradNevidi.zdroj)}`);
  }
  if (d.prevoduVen) {
    const vlastni = v.prevody.platne.filter((p) => { const t = v.transakce.find((x) => x.id === p.vyber); return t && Number(t.datum.slice(0, 4)) === rok; }).length;
    pridej('pozor', `Burzy nahlásí ${pocet(d.prevoduVen, 'převod ven', 'převody ven', 'převodů ven')}`,
      `${vlastni ? `Z toho ${pocet(vlastni, 'převod jsme spárovali', 'převody jsme spárovali', 'převodů jsme spárovali')} s vkladem na jiný tvůj účet. ` : ''}Převod na vlastní peněženku nebo jinou burzu není prodej a daň z něj nevzniká. Úřad ale uvidí, že krypto z burzy odešlo, a může se ptát kam. Měj to doložené.`,
      `${stitek(pravidla.hlaseni.stav)} Převody z účtu a převody na adresy mimo burzy jsou samostatné položky hlášení.${zdroj(pravidla.hlaseni.zdroj)}`);
  }
  const n = d.neuplne;
  if (n && (n.chybiNakup.pocet || n.chybiCena.pocet || n.chybiOceneni.pocet)) {
    const co = [];
    if (n.chybiNakup.pocet) co.push(`u prodejů za ${kc(n.chybiNakup.prijemKc)} chybí nákup`);
    if (n.chybiCena.pocet) co.push(`u prodejů za ${kc(n.chybiCena.prijemKc)} chybí nákupní cena`);
    if (n.chybiOceneni.pocet) co.push(`${pocet(n.chybiOceneni.pocet, 'obchod nemá', 'obchody nemají', 'obchodů nemá')} ocenění a v součtech chybí`);
    pridej('pozor', 'Výsledek není úplný',
      `V roce ${rok}: ${co.join('; ')}. Tyhle prodeje nepočítáme jako osvobozené ani s nulovou nákupní cenou a daň z nich neurčíme. Doplň je v kroku 2.`,
      'Bez data a ceny nákupu nejde posoudit časový test ani zisk.');
  }
  const ozn = pr.oznameni;
  const osvobozene = new Map();
  for (const k of vyh.kusy) if (k.zaver === 'osvobozeno-cas' || k.zaver === 'osvobozeno-limit') osvobozene.set(k.txId, (osvobozene.get(k.txId) || 0) + k.prijemKc);
  if ([...osvobozene.values()].some((x) => x > ozn.limit)) {
    pridej('pozor', 'Velký osvobozený příjem se oznamuje',
      `Osvobozený příjem vyšší než ${kc(ozn.limit)} se finančnímu úřadu oznamuje, i když se z něj daň neplatí.`,
      `${stitek(ozn.stav)}${zdroj(ozn.zdroj)}`);
  }
  pridej('ok', 'Co s tím do přiznání',
    `Zrcadlo ukazuje, co uvidí úřad. Jestli musíš podat přiznání a co do něj napsat, projdi v kalkulačce Zdaním to?. ${odkaz}`,
    'Stejná pravidla osvobození používá zrcadlo i Zdaním to?. Jejich zdroje najdeš tam.');
  return `${varovaniCeka(v)}<ul class="dz-zavery">${zavery.join('')}</ul>`;
}
