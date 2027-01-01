// HTML společné části obou nástrojů: nahrané soubory, kontrola a doplnění, průvodce mapováním
// sloupců a rozdíly mezi volbami (čistý ES modul bez DOM; build i prohlížeč).
import { kc, cislo, datum } from '../format.js';
import { esc, kusy, mnozstvi, denCas, pocet, tvar, seznam, stitek, cekajiciSoubory, chybiVeVysledku, proDruh, procNejde } from './html.js';
import { TYPY, MENY, KRYPTO_MENY, prectiMenu, dilciMena, jeFiat, poplatkyTransakce, poplatkyVJineMene } from './transakce.js';
import { POLE, chybyMapovani, otazkyNaZnamenko, otazkaNaSmer, otazkaNaPoplatek, otazkaNaMenuCastky, otazkaNaMenuPoplatku, otazkaNaVicePoplatku, otazkaNaMenuDalsich, otazkaNaKusy, otazkaNaPozice, nactiZPruvodce, nepouziteSloupce, poznamkyMapovani, naRadcich, prikladStorna, jdeVybrat, jeStepeni, jeKorporatniAkce, poziceNaRadku, maIsin, nejednoznacnaCisla, nejednoznacnaData } from './formaty.js';
import { duvodPozic } from './uzavrene-pozice.js';
import { STAV_VYPLNENO } from './navrh-sloupcu.js';
import { spocitej } from './jadro.js';
import { vyhodnotRok, rokDne } from './dan.js';

const MAX_RADKU = 200;

/** Jednořádkový popis transakce pro seznamy. */
export function popisTransakce(t) {
  const kde = ` <span class="muted">(${esc(t.platforma)})</span>`;
  if (t.typ === 'smena') return `${denCas(t)}: směna ${kusy(t.mnozstvi, t.aktivum)} za ${kusy(t.protihodnota, t.mena)}${kde}`;
  const castka = t.protihodnota != null && t.mena ? ` za ${mnozstvi(t.protihodnota)}\u00a0${esc(t.mena)}` : '';
  return `${denCas(t)}: ${TYPY[t.typ].nazev.toLowerCase()} ${kusy(t.mnozstvi, t.aktivum)}${castka}${kde}`;
}

/** Co přesně doplnit u obchodu, kde je v částce z výpisu započítaný poplatek v jiné měně (viz rucniOceneni v oceneni.js). */
function pokynDoplneni(t) {
  const poplatky = t.poplatekVCastce ? poplatkyVJineMene(t) : [];
  if (!poplatky.length) return '';
  const jake = poplatky.map((p) => `${mnozstvi(p.poplatek)}\u00a0${esc(p.menaPoplatku)}`).join(' a ');
  if (t.typ === 'nakup') return `V částce z výpisu už je poplatek ${jake}. Doplň celou částku v korunách i s ním.`;
  if (t.doplnitNad != null) return `Z částky ve výpisu už je odečtený poplatek ${jake}. Doplň částku před odečtením, tedy víc než ${kc(t.doplnitNad)}. Rozdíl započítáme jako poplatek do výdajů.`;
  return `Z částky ve výpisu už je odečtený poplatek ${jake}. Doplň částku v korunách před odečtením.`
    + (poplatky.some((p) => p.poplatekKc == null) ? ' Poplatek bez kurzu do výdajů nezapočítáme.' : '');
}

/* ================= Nahrané soubory ================= */

export function souboryHtml(v, { ukazka = false } = {}) {
  if (!v.soubory.length) return '<p class="muted vy-prazdne">Zatím tu není žádný soubor.</p>';
  const radky = v.soubory.map((s, i) => {
    const odebrat = `<button type="button" class="btn btn-ghost vy-male" data-akce="odebrat-soubor" data-i="${i}">Odebrat<span class="sr-only"> soubor ${esc(s.nazev)}</span></button>`;
    if (s.nejdeNacist) {
      return `<li class="vy-soubor vy-soubor-ceka"><span><strong>${esc(s.nazev)}</strong><span class="vy-soubor-info">Není načtený: ${procNejde(s.nejdeNacist)}. Níže je, co s tím.</span></span>${odebrat}</li>`;
    }
    if (s.cekaNaMapovani) {
      return `<li class="vy-soubor vy-soubor-ceka"><span><strong>${esc(s.nazev)}</strong><span class="vy-soubor-info">Ještě není načtený. Níže potvrď, co je který sloupec.</span></span>${odebrat}</li>`;
    }
    const casti = [pocet(s.transakci, 'transakce', 'transakce', 'transakcí')];
    if (s.nerozpoznano) casti.push(`<strong class="vy-pozor">${pocet(s.nerozpoznano, 'nerozpoznaný řádek', 'nerozpoznané řádky', 'nerozpoznaných řádků')}</strong>`);
    if (s.vynechano) casti.push(pocet(s.vynechano, 'vynechaný řádek', 'vynechané řádky', 'vynechaných řádků'));
    const neovereno = s.format.overeno ? '' : ` ${stitek('neovereno', 'Neověřeno na skutečném exportu')}`;
    return `<li class="vy-soubor"><span><strong>${esc(s.nazev)}</strong><span class="vy-soubor-info">${esc(s.format.nazev)}${neovereno}</span>`
      + `<span class="vy-soubor-info">${pocet(s.radku, 'řádek', 'řádky', 'řádků')}: ${casti.join(', ')}</span></span>${odebrat}</li>`;
  });
  const uvod = ukazka ? '<p class="vy-ukazka-pruh"><strong>Tohle jsou vymyšlená ukázková data.</strong> Až nahraješ vlastní soubor, zmizí.</p>' : '';
  return `${uvod}<ul class="vy-soubory">${radky.join('')}</ul>`;
}

/* ================= Kontrola a doplnění ================= */

function blok({ id, nadpis, n, otevreno, obsah, ton = '' }) {
  return `<details class="vy-blok${ton ? ` vy-blok-${ton}` : ''}" id="vy-blok-${id}"${otevreno ? ' open' : ''}>`
    + `<summary><span class="vy-blok-nadpis">${esc(nadpis)}</span>${n != null ? `<span class="tag vy-pocet">${cislo(n)}</span>` : ''}</summary>`
    + `<div class="vy-blok-telo">${obsah}</div></details>`;
}

function radkySouboru(polozky) {
  const li = polozky.slice(0, MAX_RADKU).map((x) => `<span class="vy-radek-kde">${esc(x.soubor)}${x.radek != null ? `, řádek ${x.radek}` : ''}</span>`
    + `<span class="vy-radek-duvod">${esc(x.duvod)}</span><code class="vy-radek-text">${esc(x.text)}</code>`);
  const zbytek = polozky.length > MAX_RADKU ? `<p class="small muted">A dalších ${cislo(polozky.length - MAX_RADKU)}. Zobrazujeme prvních ${MAX_RADKU}.</p>` : '';
  return seznam(li, 'vy-radky') + zbytek;
}

/**
 * @param {object} v – výsledek spocitej()
 * @param {object} stav – stav stránky (kvůli rozhodnutím, povahám a doplněným hodnotám)
 * @param {{ vypisy: object, zdanimTo: string }} kontext – pravidla.json, adresa kalkulačky Zdaním to?
 */
export function kontrolaHtml(v, stav, { vypisy, zdanimTo = '../zdanim-to/' }) {
  const cekaji = cekajiciSoubory(v);
  if (v.prazdne && !v.nerozpoznane.length && !v.vynechane.length && !cekaji.length) {
    return '<p class="muted vy-prazdne">Až nahraješ výpis, ukáže se tu, co se nepodařilo přečíst a co je potřeba doplnit.</p>';
  }
  const bloky = [];
  const p = v.problemy;

  if (cekaji.length) {
    bloky.push(blok({
      id: 'ceka', nadpis: tvar(cekaji.length, 'Soubor ještě není načtený', 'Soubory ještě nejsou načtené', 'Soubory ještě nejsou načtené'), n: cekaji.length, otevreno: true, ton: 'pozor',
      obsah: '<p>Ve výsledku zatím <strong>není nic</strong> z těchto souborů. V kroku 1 urči, co je který sloupec, a potvrď to tlačítkem „Sedí to, načíst soubor“. Nebo soubor odeber.</p>'
        + v.soubory.filter((s) => s.nejdeNacist).map((s) => `<p>„${esc(s.nazev)}“: ${procNejde(s.nejdeNacist)}, takový soubor nástroj neumí. V kroku 1 je, co s tím.</p>`).join('')
        + seznam(cekaji.map(esc), 'vy-seznam'),
    }));
  }

  if (v.nerozpoznane.length) {
    bloky.push(blok({
      id: 'nerozpoznane', nadpis: 'Nerozpoznané řádky', n: v.nerozpoznane.length, otevreno: true, ton: 'pozor',
      obsah: '<p>Těmhle řádkům nástroj nerozumí, proto je <strong>nepočítá</strong>. Když je mezi nimi nákup nebo prodej, výsledek nesedí. Oprav je ve výpisu, nebo je zadej přes vzorovou šablonu.</p>'
        + radkySouboru(v.nerozpoznane),
    }));
  }

  if (p.duplicity.length) {
    const soubory = [...new Set(p.duplicity.flatMap((d) => d.soubory))];
    bloky.push(blok({
      id: 'duplicity', nadpis: 'Stejné transakce ve víc souborech', n: p.duplicity.length, otevreno: true, ton: 'pozor',
      obsah: `<p>${pocet(p.duplicity.length, 'transakce je', 'transakce jsou', 'transakcí je')} úplně stejných ve víc souborech (${soubory.map(esc).join(', ')}). Vypadá to na tentýž výpis nahraný dvakrát nebo na výpisy, které se překrývají. <strong>Počítáme je tolikrát, kolikrát jsou nahrané</strong>, výsledek proto nejspíš nesedí. Odeber jeden ze souborů, nebo překrývající se řádky z jednoho smaž.</p>`
        + seznam(p.duplicity.slice(0, 20).map((d) => `${popisTransakce(d.transakce)}<span class="vy-radek-duvod">${d.pocet}× v souborech: ${d.soubory.map(esc).join(', ')}</span>`), 'vy-seznam')
        + (p.duplicity.length > 20 ? `<p class="small muted">A dalších ${cislo(p.duplicity.length - 20)}.</p>` : ''),
    }));
  }

  if (v.navrhy.length) {
    const polozky = v.navrhy.map((n) => {
      const r = stav.rozhodnuti?.[n.klic];
      const vyber = v.transakce.find((t) => t.id === n.vyber);
      const vklad = v.transakce.find((t) => t.id === n.vklad);
      const rozdil = n.rozdil > 0 ? `, rozdíl ${kusy(n.rozdil, n.aktivum)} bereme jako poplatek` : '';
      const stavText = r === 'potvrzeno' ? '<span class="tag vy-tag-ok">Potvrzeno: převod mezi tvými účty</span>'
        : r === 'zruseno' ? '<span class="tag vy-tag-pozor">Zrušeno: výběr a vklad spolu nesouvisí</span>'
          : '<span class="tag">Čeká na tvoje potvrzení. Zatím počítáme jako převod.</span>';
      const tl = (hodnota, text, aktivni) => `<button type="button" class="btn ${aktivni ? 'btn-primary' : 'btn-ghost'} vy-male" data-akce="prevod" data-klic="${esc(n.klic)}" data-hodnota="${hodnota}" aria-pressed="${aktivni}">${text}</button>`;
      return `<span class="vy-prevod-popis">${denCas(vyber)}: výběr ${kusy(n.odeslano, n.aktivum)} z ${esc(vyber.platforma)} → vklad ${kusy(n.prijato, n.aktivum)} na ${esc(vklad.platforma)}`
        + ` <span class="muted">(${n.hodin < 0 ? 'vklad je ve výpisu dřív o' : 'za'} ${cislo(Math.abs(n.hodin), 1)}\u00a0h${rozdil})</span></span>`
        + `<span class="vy-prevod-stav">${stavText}</span>`
        + `<span class="vy-tlacitka">${tl('potvrzeno', 'Ano, je to můj převod', r === 'potvrzeno')}${tl('zruseno', 'Ne, nesouvisí', r === 'zruseno')}</span>`;
    });
    const cekajici = v.prevody.platne.filter((x) => x.cekaNaPotvrzeni).length;
    bloky.push(blok({
      id: 'prevody', nadpis: 'Převody mezi vlastními účty', n: v.navrhy.length, otevreno: cekajici > 0,
      obsah: '<p>Výběr z jedné burzy a vklad na druhou není prodej. Podle kryptoaktiva, množství a času jsme navrhli tyhle dvojice. Potvrď je, nebo zruš.</p>' + seznam(polozky, 'vy-prevody'),
    }));
  }

  if (p.vyberyBezParu.length) {
    const polozky = p.vyberyBezParu.map((t, i) => {
      const povaha = stav.povahy?.[t.id] === 'pryc' ? 'pryc' : 'vlastni';
      const id = `vy-povaha-${i}`;
      return `<label for="${id}" class="vy-povaha-popis">${popisTransakce(t)}</label>`
        + `<span class="input input-select vy-povaha"><select id="${id}" data-povaha="${esc(t.id)}">`
        + `<option value="vlastni"${povaha === 'vlastni' ? ' selected' : ''}>Pořád je to moje (peněženka, jiná burza)</option>`
        + `<option value="pryc"${povaha === 'pryc' ? ' selected' : ''}>Odešlo to z mého majetku (platba, dar)</option></select></span>`;
    });
    bloky.push(blok({
      id: 'vybery', nadpis: 'Výběry, ke kterým jsme nenašli vklad', n: p.vyberyBezParu.length, otevreno: false,
      obsah: '<p>Výběr nikdy nepočítáme jako prodej. Řekni jen, jestli kryptoaktivum pořád máš.</p>' + seznam(polozky, 'vy-povahy')
        + `<p class="small muted">Když kryptoaktivem zaplatíš za zboží nebo službu, je to pro daně prodej. Nástroj ho nepočítá: kusy jen odečte. Zadej takovou platbu ručně do <a href="${esc(zdanimTo)}">Zdaním to?</a>.</p>`,
    }));
  }

  if (p.vkladyBezParu.length) {
    bloky.push(blok({
      id: 'vklady', nadpis: 'Vklady, u kterých nevíme, odkud přišly', n: p.vkladyBezParu.length, otevreno: false,
      obsah: '<p>U těchhle kusů nevíme, kdy a za kolik se koupily. Do zásoby je proto nepočítáme. Až je budeš prodávat, objeví se „chybí nákup“. Nahraj výpis z místa, kde se koupily, nebo nákup doplň ručně níže.</p>'
        + seznam(p.vkladyBezParu.slice(0, MAX_RADKU).map(popisTransakce), 'vy-seznam'),
    }));
  }

  const bezHodnoty = [...p.chybiOceneni, ...p.chybiKurz];
  const doplnene = v.ocenene.filter((t) => t.oceneni?.zdroj === 'rucne');
  if (bezHodnoty.length || doplnene.length) {
    const radek = (t, i, hodnota) => {
      const id = `vy-oceneni-${i}`;
      const kurz = t.bezOceneni === 'chybi-kurz'
        ? `Chybí kurz: pro měnu ${esc(t.menaBezKurzu ?? '')} a tento den kurz nemáme${v.nastaveni.zpusobKurzu === 'jednotny' ? ' (jednotný kurz za tento rok ještě není)' : ''}.` : '';
      const malo = t.doplnenoMalo ? 'Doplněná částka je moc nízká, obchod zatím nepočítáme. ' : '';
      const pokyn = pokynDoplneni(t);
      const duvod = (malo || kurz ? `<span class="vy-radek-duvod">${malo}${kurz}</span>` : '') + (pokyn ? `<span class="vy-radek-pokyn">${pokyn}</span>` : '');
      return `<label for="${id}" class="vy-oceneni-popis">${popisTransakce(t)}${duvod}</label>`
        + `<span class="input vy-oceneni"><input id="${id}" type="text" inputmode="decimal" autocomplete="off" data-oceneni="${esc(t.id)}" value="${hodnota != null ? esc(cislo(hodnota).replace(/\u00a0/g, ' ')) : ''}" aria-describedby="vy-oceneni-napoveda"><span class="unit" aria-hidden="true">Kč</span></span>`;
    };
    const polozky = [...bezHodnoty, ...doplnene].map((t, i) => radek(t, i, stav.rucniOceneni?.[t.id])); // v poli je vždy to, co uživatel napsal
    const stable = p.lzeStablecoinem
      ? `<p class="vy-nabidka">${stitek(vypisy.stablecoiny.stav)} ${pocet(p.lzeStablecoinem, 'řádek jde', 'řádky jdou', 'řádků jde')} ocenit přes stablecoin 1 : 1 k jeho měně. ${esc(vypisy.stablecoiny.paritaText)} <button type="button" class="btn btn-ghost vy-male" data-akce="parita">Ocenit stablecoiny 1 : 1</button></p>` : '';
    bloky.push(blok({
      id: 'oceneni', nadpis: 'Chybí ocenění', n: bezHodnoty.length, otevreno: bezHodnoty.length > 0, ton: bezHodnoty.length ? 'pozor' : '',
      obsah: '<p>U těchhle obchodů neznáme hodnotu v korunách: výpis ji neříká, nebo k její měně nemáme kurz. Odjinud ji nedopočítáváme. <strong>Dokud ji nedoplníš, nejsou v žádném součtu.</strong></p>'
        + stable + seznam(polozky, 'vy-oceneni-seznam')
        + '<p class="hint" id="vy-oceneni-napoveda">Hodnota celého obchodu v korunách ke dni obchodu. U směny je to hodnota toho, co jsi dostal(a).</p>',
    }));
  }

  if (p.starsiKurz?.length) {
    bloky.push(blok({
      id: 'kurz', nadpis: 'Kurz z dřívějšího dne', n: p.starsiKurz.length, otevreno: true,
      obsah: `<p>Kurzy ČNB na webu končí dnem ${datum(v.kurzyDo)}. U těchhle pozdějších obchodů jsme použili kurz z tohoto dne. Až novější kurzy doplníme, částky se můžou o málo změnit. Do přiznání je přepočítej kurzem ze dne obchodu.</p>`
        + seznam(p.starsiKurz.slice(0, MAX_RADKU).map(popisTransakce), 'vy-seznam'),
    }));
  }

  if (p.chybiNakup.length) {
    const podle = new Map();
    for (const k of p.chybiNakup) podle.set(k.txId, (podle.get(k.txId) || 0) + k.mnozstvi);
    const polozky = [...podle.entries()].map(([txId, bez]) => {
      const t = v.ocenene.find((x) => x.id === txId);
      return `${popisTransakce(t)}<span class="vy-radek-duvod">Bez nákupu: ${kusy(bez, t.aktivum)}</span>`;
    });
    bloky.push(blok({
      id: 'nakup', nadpis: 'Chybí nákup', n: podle.size, otevreno: true, ton: 'pozor',
      obsah: '<p>K těmhle prodejům jsme nenašli nákup. Nevíme, kdy a za kolik se kusy koupily, proto je <strong>nepočítáme jako osvobozené ani s nulovou cenou</strong> a daň z nich neurčíme. Nahraj starší výpis, nebo nákup doplň ručně níže.</p>'
        + seznam(polozky, 'vy-seznam'),
    }));
  }

  if (p.chybiCena.length) {
    const podle = new Map();
    for (const k of p.chybiCena) podle.set(k.txId, (podle.get(k.txId) || 0) + k.mnozstvi);
    const polozky = [...podle.entries()].map(([txId, bez]) => {
      const t = v.ocenene.find((x) => x.id === txId);
      return `${popisTransakce(t)}<span class="vy-radek-duvod">Kusy bez nákupní ceny: ${kusy(bez, t.aktivum)}</span>`;
    });
    bloky.push(blok({
      id: 'cena', nadpis: 'Prodej kusů bez nákupní ceny', n: podle.size, otevreno: true, ton: 'pozor',
      obsah: `<p>Tyhle prodané kusy přišly jako odměna, nebo neznáme hodnotu nákupu či směny, kterou přišly. Nákupní cenu proto nemáme a daň z nich neurčíme.${bezHodnoty.length ? ' Chybějící hodnotu doplň výš v části „Chybí ocenění“.' : ''}</p>` + seznam(polozky, 'vy-seznam'),
    }));
  }

  if (stav.rucni?.length) {
    const polozky = stav.rucni.map((r, i) => `${datum(r.datum)}: nákup ${kusy(r.mnozstvi, String(r.aktivum).toUpperCase())} za ${kc(r.cenaKc)} `
      + `<button type="button" class="btn btn-ghost vy-male" data-akce="odebrat-nakup" data-i="${i}">Odebrat<span class="sr-only"> ručně doplněný nákup ${i + 1}</span></button>`);
    bloky.push(blok({ id: 'rucni', nadpis: 'Ručně doplněné nákupy', n: stav.rucni.length, otevreno: true, obsah: seznam(polozky, 'vy-seznam vy-rucni') }));
  }

  const nepocita = [];
  if (v.souhrn.odmeny) nepocita.push(`${pocet(v.souhrn.odmeny, 'odměna', 'odměny', 'odměn')} (staking, úroky, airdrop). Kusy přičteme, ale příjem z odměny ani jejich nákupní cenu nepočítáme.`);
  if (v.souhrn.dividendy) nepocita.push(`${pocet(v.souhrn.dividendy, 'dividenda', 'dividendy', 'dividend')}. Dividendy řeší <a href="${esc(zdanimTo)}dividendy/">Zdaním to?</a>.`);
  const prevodyCp = v.ocenene.filter((t) => t.druh === 'cenny-papir' && ['vklad', 'vyber', 'prevod-ven'].includes(t.typ)).length;
  if (prevodyCp) nepocita.push(`${pocet(prevodyCp, 'převod', 'převody', 'převodů')} akcií nebo ETF mezi účty. Převod není prodej. Příchozí kusy ale nepřičítáme, protože nevíme, kdy a za kolik se koupily. Doplň jejich nákup ručně níže.`);
  if (v.souhrn.poplatkyVKryptu) nepocita.push(`${pocet(v.souhrn.poplatkyVKryptu, 'poplatek placený', 'poplatky placené', 'poplatků placených')} kryptoaktivem. Kusy odečteme, daň z nich nepočítáme.`);
  if (nepocita.length) {
    bloky.push(blok({ id: 'nepocita', nadpis: 'Našli jsme, ale nepočítáme', n: null, otevreno: false, obsah: seznam(nepocita, 'vy-seznam') }));
  }

  if (v.vynechane.length) {
    bloky.push(blok({
      id: 'vynechane', nadpis: 'Vynechané řádky', n: v.vynechane.reduce((a, x) => a + (x.pocet ?? 1), 0), otevreno: false,
      obsah: '<p>Řádky, kterým nástroj rozumí a schválně je nepoužívá. Na výsledek nemají vliv.</p>' + radkySouboru(v.vynechane),
    }));
  }

  if (!bloky.length) return '<p class="vy-vporadku"><strong>Všechny řádky se podařilo přečíst.</strong> Není co doplňovat.</p>';
  return bloky.join('');
}

/* ================= Rozdíly mezi volbami ================= */

/**
 * Jak by vyšla orientační daň za rok při druhé volbě (způsob přiřazení nákupů, kurz, stablecoiny).
 * Zákon dává na výběr, proto se rozdíl ukazuje. Počítá se stejnou cestou jako hlavní výsledek.
 * @param {{ druh?: 'kryptoaktivum'|'cenny-papir' }} [volby] druh – počítej jen z prodejů tohoto druhu
 *   (zrcadlo ukazuje jen krypto, porovnání proto nesmí míchat daň z akcií)
 * @returns {Array<{ volba, text, dan, danJinak, lisiSe, rozsah }>} rozsah – z čeho je daň, když jsou v datech oba druhy
 */
export function rozdilyVoleb(stav, prostredi, rok, dane, { druh = null } = {}) {
  const zaklad = spocitej(stav, prostredi);
  const prodaneDruhy = new Set(zaklad.realizace.filter((k) => rokDne(k.prodej) === rok).map((k) => k.druh));
  const rozsah = prodaneDruhy.size < 2 ? '' : druh === 'kryptoaktivum' ? 'jen z krypta' : druh ? 'jen z cenných papírů' : 'z krypta i cenných papírů';
  // Dokud chybí soubor nebo se některé řádky nepřečetly, není konečná ani tahle daň.
  const neuplne = Boolean(chybiVeVysledku(druh ? proDruh(zaklad, druh) : zaklad));
  const dan = (v) => {
    const r = vyhodnotRok(druh ? v.realizace.filter((k) => k.druh === druh) : v.realizace, rok, dane, { emt: v.emt });
    return { dan: r.vysledek.orientacniDan, neurcite: r.neuplne.danNeurcena || neuplne };
  };
  const ted = dan(zaklad);
  const n = zaklad.nastaveni;
  const jinak = (zmena) => dan(spocitej({ ...stav, nastaveni: { ...n, ...zmena } }, prostredi));
  const vysledek = [];
  const pridej = (volba, text, zmena) => {
    const j = jinak(zmena);
    vysledek.push({ volba, text, dan: ted.dan, danJinak: j.dan, lisiSe: j.dan !== ted.dan || j.neurcite !== ted.neurcite, neurcite: ted.neurcite, neurciteJinak: j.neurcite, rozsah });
  };
  const metody = dane.prodeje.prirazeni.metody;
  const druha = n.metoda === 'fifo' ? 'prumer' : 'fifo';
  pridej('metoda', metody[druha].nazev, { metoda: druha });
  if (zaklad.ciziMeny.size) {
    const druhy = n.zpusobKurzu === 'denni' ? 'jednotny' : 'denni';
    pridej('zpusobKurzu', dane.kurzy.zpusoby[druhy].nazev, { zpusobKurzu: druhy });
  }
  const tokeny = prostredi.vypisy.stablecoiny.tokeny;
  if (zaklad.realizace.some((k) => tokeny[k.aktivum]?.emt)) {
    pridej('stablecoinyEmt', n.stablecoinyEmt ? 'stablecoiny jako běžné kryptoaktivum' : 'stablecoiny jako elektronický peněžní token', { stablecoinyEmt: !n.stablecoinyEmt });
  }
  return vysledek;
}

export function rozdilyHtml(rozdily, rok) {
  const vety = { metoda: 'Jiným přiřazením nákupů', zpusobKurzu: 'Druhým kurzem', stablecoinyEmt: 'S opačnou volbou' };
  const castka = (dan, neurcite) => `${kc(dan)}${neurcite ? ' (neúplné)' : ''}`;
  const zCeho = (r) => (r.rozsah ? ` Počítáno ${r.rozsah}.` : '');
  return Object.fromEntries(rozdily.map((r) => [r.volba, (r.lisiSe
    ? `<strong>${vety[r.volba]} (${esc(r.text)}) by orientační daň z prodejů za rok ${rok} vyšla ${castka(r.danJinak, r.neurciteJinak)}</strong> místo ${castka(r.dan, r.neurcite)}.`
    : `${vety[r.volba]} (${esc(r.text)}) vyjde orientační daň z prodejů za rok ${rok} stejně: ${castka(r.dan, r.neurcite)}.`) + zCeho(r)]));
}

/**
 * Věta pod volbou kurzu: které jednotné kurzy nejsou úřední. Prázdná, když jsou všechny z pokynu finanční správy.
 * @param {Array<{ rok: number, meny: Array<{ mena: string, jednotek: number, kurz: number }> }>} roky – dopocteneJednotne (jadro.js)
 */
export function poznamkaJednotnych(roky) {
  if (!roky.length) return '';
  const seznamRoku = roky.map((r) => `${r.rok} (${r.meny.map((m) => `${m.jednotek} ${m.mena} = ${cislo(m.kurz, 2)} Kč`).join(', ')})`);
  const kdy = seznamRoku.length > 1 ? `roky ${seznamRoku.slice(0, -1).join(', ')} a ${seznamRoku.at(-1)}` : `rok ${seznamRoku[0]}`;
  return ` Jednotný kurz pro ${kdy} jsme dopočítali podle zákona jako průměr kurzů ČNB k poslednímu dni každého měsíce. Úřední kurz z pokynu finanční správy tu nemáme. Ten má přednost, před podáním přiznání si ho ověř.`;
}

/* ================= Průvodce mapováním sloupců ================= */

const zkrat = (text, delka) => (text.length > delka ? `${text.slice(0, delka - 1)}…` : text);

/** Odpovědi na otázku, co u smíšených znamének znamená minus (podle typu a podle toho, které číslo má znaménka). */
function odpovediZnamenka({ typ, zdroj }) {
  const smer = zdroj === 'protihodnota' ? 'Zaplaceno = nákup, plus je prodej'
    : typ === 'nakup' || typ === 'prodej' ? 'Prodej, plus je nákup' : 'Odchod z účtu, plus je příchod';
  return [['smer', smer], ['storno', 'Storno nebo oprava, takové řádky nepočítat']];
}

const moznost = (hodnota, text, vybrana) => `<option value="${esc(hodnota)}"${vybrana ? ' selected' : ''}>${esc(text)}</option>`;
const vyber = (id, data, moznosti, popis = '') => `<span class="input input-select"><select id="${id}" ${data}${popis ? ` aria-describedby="${popis}"` : ''}>${moznosti}</select></span>`;

/**
 * Volby v poli „Typ transakce“ pro výpis, ve kterém sloupec s typem není. Hodnota začíná mezerou, názvy sloupců
 * jsou oříznuté, takže se s žádným nesplete.
 */
export const TYP_ZE_ZNAMENKA = Object.freeze({
  ' znamenko-mnozstvi': { pole: 'mnozstvi', text: 'Není, podle znaménka množství', hint: 'Řádek se záporným množstvím je prodej, s kladným nákup.' },
  ' znamenko-castky': { pole: 'protihodnota', text: 'Není, podle znaménka částky', hint: 'Řádek se zápornou částkou je nákup (peníze odešly), s kladnou prodej.' },
});

const PENCE = 'GBp';

/** Štěpení a podobné akce na daň vliv mají, jen je nástroj neumí spočítat. */
const varovaniAkce = (hodnota) => (jeKorporatniAkce(hodnota)
  ? `<span class="hint"><strong>Pozor, na daň to vliv má.</strong> ${jeStepeni(hodnota) ? 'Štěpení mění počet kusů i nákupní cenu za kus' : 'Změní se počet nebo druh kusů'} a nástroj to nepočítá. Daň z prodeje těchhle akcií nevyjde správně. Po načtení najdeš v kroku 2, co s tím.</span>` : '');

/** Výběr jedné měny pro celý soubor. Ze seznamu, aby se „korun“ nebo „euro“ nevzalo jako neznámé krypto. */
function vyberMeny(id, pole, zvolena) {
  const popisek = 'Jedna měna pro celý soubor';
  const kod = zvolena === PENCE ? PENCE : zvolena ? String(zvolena).toUpperCase() : '';
  const bezne = MENY.map(([k, nazev]) => moznost(k, `${k} – ${nazev}`, k === kod)).join('') + moznost(PENCE, `${PENCE} – britské pence`, kod === PENCE);
  const krypto = pole === 'menaHodnoty' ? '' : `<optgroup label="Kryptoměny">${[...KRYPTO_MENY, ...(kod && kod !== PENCE && !KRYPTO_MENY.includes(kod) && !MENY.some(([k]) => k === kod) ? [kod] : [])].map((k) => moznost(k, k, k === kod)).join('')}</optgroup>`;
  return `<span class="input input-select vy-map-pevne"><select id="${id}" data-map-pevne="${pole}" aria-label="${popisek}">`
    + `${moznost('', 'Nebo vyber měnu', !kod)}<optgroup label="Běžné měny">${bezne}</optgroup>${krypto}</select></span>`;
}

/** Otázka, jestli je poplatek už započítaný v částce, s příkladem ze souboru. */
function otazkaPoplatku(o, zvoleno, id) {
  const c = (n) => mnozstvi(n);
  const jinaMena = Boolean(o.menaPoplatku);
  const [ano, ne] = [o.castka, o.typ === 'nakup' ? o.castka + o.poplatek : Math.max(0, o.castka - o.poplatek)];
  const slovo = o.typ === 'nakup' ? 'jsi celkem zaplatil(a)' : 'ti přišlo';
  const castka = `${c(o.castka)}${jinaMena ? ` ${esc(o.mena)}` : ''}`;
  const cisla = `částka ${castka}, poplatek ${c(o.poplatek)}${jinaMena ? ` ${esc(o.menaPoplatku)}` : ''}`;
  // V jiné měně nejde druhou možnost vyčíslit bez kurzu. Poplatek navíc mohli strhnout i z jiného účtu, a pak částka sedí taky.
  const [kdyAno, kdyNe] = !jinaMena ? [`${slovo} ${c(ano)}`, `${slovo} ${c(ne)}`]
    : o.typ === 'nakup' ? [`je poplatek součástí těch ${castka}`, 'jsi ho zaplatil(a) k nim navíc']
      : [`je ${castka} to, co zbylo po stržení poplatku`, 'ho strhli až z téhle částky nebo z jiného účtu'];
  const priklad = o.typ
    ? `Podívej se na řádek ${o.radek} (${TYPY[o.typ].nazev.toLowerCase()}): ${cisla}. Když ${kdyAno}, zvol Ano. Když ${kdyNe}, zvol Ne.`
    : `Například řádek ${o.radek}: ${cisla}.`;
  return `<label class="vy-map-minus" for="${id}">Je poplatek už započítaný ve sloupci „${esc(o.sloupec)}“?</label>`
    + vyber(id, 'data-map-volba="poplatekVCastce"', moznost('', 'Vyber', !zvoleno) + moznost('ano', 'Ano, částka je po poplatku', zvoleno === 'ano') + moznost('ne', 'Ne, poplatek se platil navíc', zvoleno === 'ne'), `${id}-hint`)
    + `<span class="hint" id="${id}-hint">${priklad}${jinePoplatky(o.jineMeny, jinaMena)}</span>`;
}

/** Co odpověď znamená pro poplatky v jiné měně, než je částka: ty se z ní neodečítají stejně. */
function jinePoplatky({ vCastce, zvlast }, jenJinaMena) {
  const meny = (m) => m.map(esc).join(m.length > 2 ? ', ' : ' a ');
  return (vCastce.length ? (jenJinaMena ? ` Když zvolíš Ano, poplatek v ${meny(vCastce)} od částky oddělíme kurzem ČNB.` : ` Odpověď platí i pro poplatek v ${meny(vCastce)}, ten od částky oddělíme kurzem ČNB.`) : '')
    + (zvlast.length ? ` Poplatek v ${meny(zvlast)} bereme vždycky jako zaplacený zvlášť.` : '');
}

/** Otázka, jestli je částka opravdu ve zvolené měně, s příkladem ze souboru (viz otazkaNaMenu). */
function otazkaMeny(o, potvrzena, id) {
  if (o.uCisla) return otazkaMenyUCisla(o, potvrzena, id);
  const mena = `v ${o.meny.length > 1 ? 'měnách' : 'měně'} ${o.meny.map(esc).join(o.meny.length > 2 ? ', ' : ' a ')}`;
  return `<label class="vy-map-minus" for="${id}">Je ${o.jinaCastka || (o.vzdy && o.bezCastky) ? 'cena' : 'částka'} ve sloupci „${esc(o.sloupec)}“ ${o.mensina ? `${naRadcich(o.radky).toLowerCase()} ` : ''}opravdu ${mena}?</label>`
    + vyber(id, 'data-map-volba="menaPotvrzena"', moznost('', 'Vyber, nebo změň měnu výš', potvrzena !== o.klic) + moznost(o.klic, 'Ano, je', potvrzena === o.klic), `${id}-hint`)
    + `<span class="hint" id="${id}-hint">${napovedaMeny(o, mena)}</span>`;
}

/** Pole s otázkou, na kterou se odpovídá jedním potvrzením. `napoveda` je hotové HTML. */
function potvrzeni({ id, data, popisek, ano, hodnota, zvoleno, napoveda, vybidka = 'Vyber' }) {
  return `<label class="vy-map-minus" for="${id}">${popisek}</label>`
    + vyber(id, data, moznost('', vybidka, zvoleno !== hodnota) + moznost(hodnota, ano, zvoleno === hodnota), `${id}-hint`)
    + `<span class="hint" id="${id}-hint">${napoveda}</span>`;
}

/** Je na každém řádku jen jeden obchod (viz otazkaNaPozice)? */
const otazkaPozic = (o, zvoleno, id) => `<div class="field">${potvrzeni({
  id, data: 'data-map-volba="jedenObchod"', popisek: 'Je na každém řádku jen jeden obchod?', ano: 'Ano, nákup a prodej mají každý svůj řádek', hodnota: o.klic, zvoleno,
  napoveda: `Na řádku ${o.radek} je ${o.sloupce.map((s, i) => `ve sloupci „${esc(s)}“ ${esc(o.hodnoty[i])}`).join(' a ')}. Jestli je jedno nákup a druhé prodej, tenhle soubor nástroj neumí: prodeje by ve výsledku chyběly. `
    + 'Odeber ho a stáhni od brokera seznam jednotlivých obchodů, nebo obchody přepiš do vzorové šablony.',
})}</div>`;

/** Jsou ve sloupci kusy, nebo peníze (viz otazkaNaKusy)? */
const otazkaKusu = (o, zvoleno, id) => potvrzeni({
  id, data: 'data-map-volba="kusyPotvrzeny"', popisek: `Je ve sloupci „${esc(o.sloupec)}“ opravdu počet kusů?`, ano: 'Ano, počet kusů', hodnota: o.sloupec, zvoleno,
  napoveda: `Na řádku ${o.radek} je „${esc(o.text)}“. Když jsou to peníze, vyber výš jiný sloupec s množstvím. Když v souboru počet kusů není, nástroj ho neumí načíst: přepiš obchody do vzorové šablony.`,
});

/** Kde je v souboru jiná měna než měna obchodu: „Celkem CZK“, nebo CZK ve sloupci „Currency (Total)“. */
const jinaMenaKde = (o) => (o.vNazvu ? `v názvu sloupce „${esc(o.sloupec)}“ je ${esc(o.priklad)}` : `ve sloupci „${esc(o.sloupec)}“ je ${esc(o.priklad)}`);
const vyjmenujSloupce = (nazvy) => `${nazvy.length > 1 ? 've sloupcích' : 've sloupci'} ${nazvy.map((n) => `„${esc(n)}“`).join(nazvy.length > 2 ? ', ' : ' a ')}`;

/** Mají se poplatky z víc sloupců sečíst (viz otazkaNaVicePoplatku)? `menaJista` = na měnu poplatků se průvodce neptá. */
function otazkaVicePoplatku(o, menaJista, id) {
  const meny = o.dalsi.filter((p) => p.mena).map((p) => `„${esc(p.sloupec)}“ v ${esc(p.mena)}`);
  const bezMeny = (menaJista ? o.dalsi : []).filter((p) => p.bezMeny && !p.mena).map((p) => `„${esc(p.sloupec)}“`);
  const priklad = o.hodnoty.map((h) => `„${esc(h.sloupec)}“ ${esc(h.text)}`).join(' a ');
  const duvod = o.duvod === 'soucet' ? `„${esc(o.soucet.celkem)}“ se od „${esc(o.soucet.castka)}“ liší přesně o všechny poplatky, takže patří sečíst.`
    : o.duvod ? 'Na žádném řádku není vyplněný víc než jeden, takže se nic nezapočítá dvakrát.'
    : `Na řádku ${o.radek} je ${priklad}. Když je to tentýž poplatek ve dvou měnách, nebo je jeden součtem ostatních, vyber Ne. Jinak by se započítal dvakrát a daň by vyšla nižší.${o.opacny ? ' Jeden z nich má opačné znaménko. Jestli ti ho platforma vrátila, vyber taky Ne, sčítáme totiž bez znamének.' : ''}`;
  return `<label class="vy-map-minus" for="${id}">Poplatky jsou i ${vyjmenujSloupce(o.dalsi.map((p) => p.sloupec))}. Máme je sečíst?</label>`
    + vyber(id, 'data-map-volba="sectiPoplatky"', (o.duvod ? '' : moznost('', 'Vyber', !o.zvoleno)) + moznost('ano', 'Ano, jsou to různé poplatky', o.zvoleno === 'ano') + moznost('ne', `Ne, počítat jen „${zkrat(o.sloupec, 40)}“`, o.zvoleno === 'ne'), `${id}-hint`)
    + `<span class="hint" id="${id}-hint">${duvod}${meny.length ? ` Bereme ${meny.join(', ')}.` : ''}${bezMeny.length ? ` U ${bezMeny.join(', ')} měna v souboru není, bereme stejnou jako u obchodu.` : ''}</span>`;
}

/** V jaké měně jsou další poplatky, které ji nemají napsanou (viz otazkaNaMenuDalsich)? */
function otazkaMenyDalsich(o, zvoleno, id) {
  const popis = { obchod: `V ${o.mena}, stejně jako obchod`, poplatek: o.vybrany ? `Stejně jako „${zkrat(o.vybrany.sloupec, 30)}“, podle sloupce „${zkrat(o.vybrany.mena, 30)}“` : '' };
  const proc = o.pence
    ? `Na řádku ${o.radek} je poplatek ${esc(o.poplatek)} a obchod je v ${esc(o.mena)}, což je setina měny ${esc(o.priklad)}. U poplatku měna v souboru není.`
    : `Na řádku ${o.radek} je poplatek ${esc(o.poplatek)} a obchod je v ${esc(o.mena)}, ale ${jinaMenaKde(o)}.`;
  return `<label class="vy-map-minus" for="${id}">V jaké měně je poplatek ${vyjmenujSloupce(o.sloupce)}?</label>`
    + vyber(id, 'data-map-volba="menaDalsich"', moznost('', 'Vyber', !o.moznosti.includes(zvoleno)) + o.moznosti.map((m) => moznost(m, popis[m] ?? `V ${m}`, zvoleno === m)).join(''), `${id}-hint`)
    + `<span class="hint" id="${id}-hint">${proc} Zkontroluj na výpisu, v čem se poplatek platil.</span>`;
}

/** V jaké měně je poplatek (viz otazkaNaMenuPoplatku). */
function otazkaMenyPoplatku(o, potvrzena, id) {
  if (o.druh === 'ucet') {
    return `<label class="vy-map-minus" for="${id}">V jaké měně je poplatek${o.sloupce.length > 1 ? ` ${vyjmenujSloupce(o.sloupce)}` : ''}?</label>`
      + vyber(id, 'data-map-mena-poplatku', moznost('', 'Vyber, nebo zvol měnu výš', potvrzena !== o.klic) + moznost('sloupec', `V ${o.priklad}`, false) + moznost('jinak', `V ${o.mena}, stejně jako obchod`, potvrzena === o.klic), `${id}-hint`)
      + `<span class="hint" id="${id}-hint">Na řádku ${o.radek} je poplatek ${esc(o.poplatek)} a obchod je v ${esc(o.mena)}, ale ${jinaMenaKde(o)}. Poplatek bývá v měně akcie, nebo v měně účtu. Zkontroluj na výpisu, v čem se platil.</span>`;
  }
  const jinak = o.druh === 'nazev' ? `Ne, je v ${o.mena} podle názvu sloupce` : 'Ne, je ve stejné měně jako částka obchodu';
  return `<label class="vy-map-minus" for="${id}">Je měna poplatku ve sloupci „${esc(o.sloupec)}“?</label>`
    + vyber(id, 'data-map-mena-poplatku', moznost('', 'Vyber', potvrzena !== o.klic) + moznost('sloupec', `Ano, „${o.sloupec}“ patří k poplatku`, false) + moznost('jinak', jinak, potvrzena === o.klic), `${id}-hint`)
    + `<span class="hint" id="${id}-hint">Na řádku ${o.radek} je poplatek ${esc(o.poplatek)} a ve sloupci „${esc(o.sloupec)}“ je „${esc(o.priklad)}“. ${o.druh === 'nazev' ? 'Název sloupce s poplatkem' : 'Obchod'} je ale v ${esc(o.mena)}. Zkontroluj na výpisu, v čem se poplatek platil.</span>`;
}

/** U částky je napsaná jiná měna, než jaká je vybraná. */
function otazkaMenyUCisla(o, potvrzena, id) {
  const zvolena = o.meny.map(esc).join(', ');
  const znacky = o.uCisla.znacky.map((z) => `„${esc(z)}“`).join(', ');
  const rada = o.uCisla.nabidka
    ? `Když platí, co je napsané u částky, vyber u pole Měna protihodnoty sloupec „${esc(o.uCisla.nabidka)}“.`
    : 'Když platí, co je napsané u částky, vyber výš tu měnu.';
  return `<label class="vy-map-minus" for="${id}">U částky je napsané ${znacky}. Je přesto v měně ${zvolena}?</label>`
    + vyber(id, 'data-map-volba="menaPotvrzena"', moznost('', 'Vyber, nebo změň měnu výš', potvrzena !== o.klic) + moznost(o.klic, 'Ano, je', potvrzena === o.klic), `${id}-hint`)
    + `<span class="hint" id="${id}-hint">Na řádku ${o.radek} je „${esc(o.uCisla.text)}“. ${rada} „Ano, je“ vyber, jen když je značka u čísla na výpisu špatně nebo měnu neznamená.</span>`;
}

/** Název sloupce s částkou říká jinou měnu, než jaká je vybraná: „Total (CZK)“ a vybrané USD. */
const nazevCastky = (o) => (o.vNazvu ? `<strong>Sloupec „${esc(o.sloupec)}“ má v názvu ${esc(o.vNazvu)}.</strong> Když platí název, vyber u pole Měna protihodnoty „V souboru není“ a pod tím ${esc(o.vNazvu)}. ` : '');

/** Proč se na měnu ptáme a co s tím. Na koruny navádí jen tam, kde se čísla liší tak, že to poplatek být nemůže. */
function napovedaMeny(o, mena) {
  if (o.jinaCastka) {
    return `Na řádku ${o.radek} je ${mnozstvi(o.mnozstvi)} × ${mnozstvi(o.cena)} = ${mnozstvi(o.mnozstvi * o.cena)}, ale ve sloupci „${esc(o.vedle)}“ je ${mnozstvi(o.hodnota)}. Cena a „${esc(o.vedle)}“ jsou nejspíš každá v jiné měně. `
      + `Když je „${esc(o.vedle)}“ částka obchodu ${mena}, vyber tenhle sloupec u pole Protihodnota celkem. „Ano, je“ vyber, jen když je ${mena} opravdu cena za kus.`;
  }
  if (o.vzdy) {
    // Otázka, která se u cizí měny klade vždy (viz potvrzeniMeny): řekne, co je v souboru vidět, a co s tím.
    const jine = o.jine.length ? ` Na stejném řádku je i ${o.jine.map((m) => `${esc(m.mena)} (sloupec „${esc(m.nazev)}“)`).join(' a ')}.` : '';
    const fakt = o.overeno
      ? `Na řádku ${o.radek} je ${mnozstvi(o.mnozstvi)} × ${mnozstvi(o.cena)} = ${mnozstvi(o.mnozstvi * o.cena)} a částka je ${mnozstvi(o.castka)}, takže je nejspíš ve stejné měně jako cena za kus.`
      : `Na řádku ${o.radek} je ${o.bezCastky ? 'cena' : 'částka'} ${mnozstvi(o.castka)} a sloupec „${esc(o.zdroj)}“ u ${o.bezCastky ? 'ní' : 'něj'} říká ${esc(o.mena) || 'prázdno'}.`;
    const vNazvu = o.vNazvu ? ` Sloupec „${esc(o.sloupec)}“ má ale v názvu ${esc(o.vNazvu)}. Když platí název, vyber u pole Měna protihodnoty „V souboru není“ a pod tím ${esc(o.vNazvu)}.` : '';
    const pence = o.meny.find((m) => dilciMena(m));
    const kPencim = pence ? ` „${esc(pence)}“ je setina měny ${dilciMena(pence).kod}; jak s ní počítáme, je v poznámce pod nastavením.` : '';
    return `${fakt}${vNazvu}${jine}${kPencim} U výpisu s cizí měnou se ptáme vždy: některé výpisy mají u obchodu měnu akcie nebo ceny, ale částku v korunách z účtu. `
      + 'Zkontroluj to na výpisu. Když to sedí, vyber „Ano, je“. Když je částka u všech řádků v jedné měně (třeba v korunách), vyber u pole Měna protihodnoty „V souboru není“ a pod tím tu měnu.';
  }
  if (o.bezCeny) {
    return `V souboru jsme nenašli cenu za kus, podle které by to šlo ověřit. Některé výpisy mají ve sloupci „${esc(o.bezCeny.sloupec)}“ měnu, ve které se obchodovalo, ale částku celkem v měně účtu (třeba v korunách). `
      + `${nazevCastky(o)}Zkontroluj to na výpisu. Když je částka opravdu ${mena}, zvol „Ano, je“. Když je u všech řádků v jedné jiné měně (třeba v korunách), vyber u pole Měna protihodnoty „V souboru není“ a pod tím tu měnu. Když v souboru cena za kus je, vyber ji výš u pole Cena za kus.`;
  }
  const soucin = `${nazevCastky(o)}Na řádku ${o.radek} je ${mnozstvi(o.mnozstvi)} × ${mnozstvi(o.cena)} = ${mnozstvi(o.mnozstvi * o.cena)}`;
  const stem = dilciMena(o.spor?.mena) ? ` (÷ 100 = ${mnozstvi((o.mnozstvi * o.cena) / 100)})` : '';
  if (o.spor?.vNazvu) {
    return `${soucin}${stem} a částka je ${mnozstvi(o.castka)}. Cena je podle názvu sloupce „${esc(o.spor.nazev)}“ v ${esc(o.spor.kod)}, takže v ${esc(o.spor.kod)} je nejspíš i částka. `
      + `Vyber u pole Měna protihodnoty „V souboru není“ a pod tím ${esc(o.spor.kod)}. „Ano, je“ vyber jen tehdy, když je ${mena} i cena.`;
  }
  if (o.spor?.zvoleny) {
    // Dva sloupce s měnou: z čísel víme jen to, že částka je v měně ceny. Která to je, ví uživatel.
    return `${soucin}${stem} a částka je ${mnozstvi(o.castka)}. Částka je tedy ve stejné měně jako cena za kus. V souboru jsou ale u toho řádku dvě měny: ${esc(o.meny[0])} (sloupec „${esc(o.spor.zvoleny)}“) a ${esc(o.spor.mena)} (sloupec „${esc(o.spor.nazev)}“). `
      + `Podívej se na výpis, ve které z nich je cena za kus. Když v ${esc(o.meny[0])}, vyber „Ano, je“. Když v ${esc(o.spor.mena)}, vyber u pole Měna protihodnoty sloupec „${esc(o.spor.nazev)}“ a potvrď to u něj.`;
  }
  if (o.spor) {
    return `${soucin} a částka je ${mnozstvi(o.castka)}, sloupec „${esc(o.spor.nazev)}“ u něj ale říká ${esc(o.spor.mena)}. Částka pak nejspíš není ${mena}. `
      + `Jestli je v ${esc(o.spor.kod)}, vyber u pole Měna protihodnoty sloupec „${esc(o.spor.nazev)}“.`;
  }
  const jine = o.jine.length ? ` Na stejném řádku je i ${o.jine.map((m) => `${esc(m.mena)} (sloupec „${esc(m.nazev)}“)`).join(' a ')}.` : '';
  // Opce mají násobek 100, dluhopisy cenu v procentech a britské akcie cenu v pencích.
  const stokrat = o.stokrat ? ' Stokrát se částka liší i u opcí a dluhopisů (ty nástroj nepočítá, smaž je ze souboru) a u cen v pencích (pak je částka správně).' : '';
  if (o.mensina) {
    return `${soucin}, ale částka je ${mnozstvi(o.castka)}. U většiny řádků v téže měně to vychází.${jine} `
      + `Jestli je tam částka v jiné měně nebo je v řádku překlep, oprav to v souboru a nahraj ho znovu. Když je částka i měna správně (jen cena za kus je v jiné měně), vyber „Ano, je“.${stokrat}`;
  }
  const jednaMena = 'vyber u pole Měna protihodnoty „V souboru není“ a pod tím tu měnu.';
  if (!o.velke) {
    return `${soucin}, ale částka je ${mnozstvi(o.castka)}. Rozdíl je malý: může to být poplatek v částce nebo zaokrouhlení (pak vyber „Ano, je“), `
      + `ale taky jiná měna s podobným kurzem. Zkontroluj na výpisu, v jaké měně částka opravdu je.${jine}${o.jine.length ? '' : ` Když je u všech řádků v jiné měně, ${jednaMena}`}`;
  }
  // Žádný jiný sloupec s měnou na výběr: částka bývá celá v měně účtu.
  const nejspis = o.sedi && o.vsechnyVelke;
  const rada = o.jine.length ? '' : ` Jestli je částka „${esc(o.sloupec)}“ u všech řádků ve stejné měně${nejspis ? ` (nejspíš ${esc(o.sedi)}, tam to vychází)` : ''}, ${jednaMena}`
    + (nejspis ? '' : ` Když je v jiné měně jen cena za kus a částka je opravdu ${mena}, vyber „Ano, je“.`);
  return `${soucin}, ale částka je ${mnozstvi(o.castka)}. Cena za kus a částka bývají každá v jiné měně.${jine}${rada}`
    + (o.vsechnyVelke ? '' : ' Kde se liší jen o málo (třeba o poplatek), je částka nejspíš v měně ceny.') + stokrat;
}

/** Název sloupce v nabídce měn i s tím, jaké měny v něm jsou: „Currency (2) – CZK“. Jiné sloupce zůstanou, jak jsou. */
function sloupecSMenou(t, sloupec) {
  const i = t.hlavicka.indexOf(sloupec);
  const hodnoty = [...new Set(t.radky.map((r) => (r.bunky[i] ?? '').trim()).filter(Boolean))];
  const jeMena = (h) => dilciMena(h) || jeFiat(prectiMenu(h)) || KRYPTO_MENY.includes(prectiMenu(h));
  return hodnoty.length && hodnoty.every(jeMena) ? `${sloupec} – ${hodnoty.slice(0, 3).join(', ')}${hodnoty.length > 3 ? '…' : ''}` : sloupec;
}

/** Otázka, který sloupec říká, co je nákup a co prodej (viz otazkaNaSmer). */
function otazkaSmeru(o, potvrzeny, id) {
  const popisek = o.jine.length ? 'Který sloupec říká, jestli jde o nákup, nebo prodej?' : `Jsou v souboru opravdu jen ${o.smer === 'nakup' ? 'nákupy' : 'prodeje'}?`;
  const nechat = o.jine.length ? `„${o.sloupec}“, platí, co jsem určil(a) výše` : `Ano, žádný ${o.smer === 'nakup' ? 'prodej' : 'nákup'} v něm není`;
  const napoveda = o.jine.length
    ? (o.rozpor ? `U některých řádků říkají sloupce „${o.sloupec}“ a „${o.jine[0].sloupec}“ opak.` : `Ve sloupci „${o.sloupec}“ není slovo nákup ani prodej. Bývá tam druh pokynu (tržní, limitní).`)
    : o.podleZnamenka ? `Ve sloupci „${o.sloupec}“ není žádné minus. Když jsou v souboru i ${o.smer === 'nakup' ? 'prodeje' : 'nákupy'}, podle znaménka je tu nepoznáme.`
    : `Hodnoty ve sloupci „${o.sloupec}“ samy neříkají, jestli jde o nákup, nebo prodej. Když jsou v souboru i ${o.smer === 'nakup' ? 'prodeje' : 'nákupy'}, vyber výš jiný sloupec s typem.`;
  return `<div class="field vy-map-pole vy-map-smer"><label for="${id}">${popisek}</label>`
    + vyber(id, `data-map-smer="${esc(o.sloupec)}"`, moznost('', 'Vyber', potvrzeny !== o.sloupec)
      + o.jine.map((j) => moznost(j.sloupec, `„${j.sloupec}“ (${zkrat(j.hodnoty.join(', '), 40)})`, false)).join('')
      + moznost(o.sloupec, nechat, potvrzeny === o.sloupec), `${id}-hint`)
    + `<span class="hint" id="${id}-hint">${esc(napoveda)}</span></div>`;
}

/* ---------- Náhled: jak jsme soubor přečetli ---------- */

const SLOVA = {
  nakup: ['nákup', 'nákupy', 'nákupů'], prodej: ['prodej', 'prodeje', 'prodejů'], smena: ['směna krypta za krypto', 'směny krypta za krypto', 'směn krypta za krypto'],
  odmena: ['odměna', 'odměny', 'odměn'], dividenda: ['dividenda', 'dividendy', 'dividend'], poplatek: ['poplatek', 'poplatky', 'poplatků'],
  vklad: ['vklad', 'vklady', 'vkladů'], vyber: ['výběr', 'výběry', 'výběrů'], 'prevod-ven': ['převod ven', 'převody ven', 'převodů ven'],
};
const vMene = (n, mena) => `${mnozstvi(Math.round(n * 1e8) / 1e8)}\u00a0${esc(mena)}`;
const castkaSouctu = (n, mena) => (jeFiat(mena) ? `${cislo(n, Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2)}\u00a0${esc(mena)}` : vMene(n, mena));

/** Součet po měnách: „20 000 USD a 5 000 CZK“, '' = není co sčítat. */
function soucetPoMenach(polozky) {
  const meny = new Map();
  for (const [n, mena] of polozky) if (n != null && mena) meny.set(mena, (meny.get(mena) ?? 0) + n);
  const casti = [...meny].slice(0, 6).map(([mena, n]) => castkaSouctu(n, mena));
  return casti.join(', ') + (meny.size > 6 ? ` a ${pocet(meny.size - 6, 'další měna', 'další měny', 'dalších měn')}` : '');
}

/** Jeden obchod větou: „nákup 100 AAPL 6. 1. 2025 za 20 000 USD (200 USD za kus), poplatek 500 CZK“. */
function vetaObchodu(t) {
  const poplatky = poplatkyTransakce(t).filter((p) => p.poplatek);
  const poplatek = poplatky.length ? `, ${poplatky.length > 1 ? 'poplatky' : 'poplatek'} ${poplatky.map((p) => vMene(p.poplatek, p.menaPoplatku)).join(' a ')}` : '';
  if (t.typ === 'smena') return `směna ${kusy(t.mnozstvi, t.aktivum)} za ${kusy(t.protihodnota, t.mena)} ${datum(t.datum)}${poplatek}`;
  const obchod = t.typ === 'nakup' || t.typ === 'prodej';
  const zaKus = obchod && t.protihodnota && t.mnozstvi !== 1 ? ` (${vMene(Number((t.protihodnota / t.mnozstvi).toPrecision(8)), t.mena)} za kus)` : '';
  const castka = t.protihodnota != null && t.mena ? ` za ${vMene(t.protihodnota, t.mena)}${zaKus}` : obchod ? ', částka chybí' : '';
  return `${SLOVA[t.typ][0]} ${t.mnozstvi ? kusy(t.mnozstvi, t.aktivum) : esc(t.aktivum)} ${datum(t.datum)}${castka}${poplatek}`;
}

/** Příklady: od každého typu a měny jeden, přednost má řádek s poplatkem. Nejdřív nákupy a prodeje. */
function prikladyObchodu(transakce, nejvic = 5) {
  const skupiny = new Map();
  for (const t of transakce) {
    const k = `${t.typ}|${t.mena ?? ''}`;
    if (!skupiny.has(k) || (t.poplatek && !skupiny.get(k).poplatek)) skupiny.set(k, t);
  }
  const poradi = Object.keys(SLOVA);
  const vse = [...skupiny.values()].sort((a, b) => poradi.indexOf(a.typ) - poradi.indexOf(b.typ));
  // Aby nákupy v pěti měnách nevytlačily prodeje: nejdřív první z každého typu, pak ostatní.
  const prvni = vse.filter((t, i) => vse.findIndex((x) => x.typ === t.typ) === i);
  return [...prvni, ...vse.filter((t) => !prvni.includes(t))].slice(0, nejvic);
}

const vyjmenovat = (polozky, nejvic) => polozky.slice(0, nejvic).join(', ') + (polozky.length > nejvic ? ` a ${pocet(polozky.length - nejvic, 'další', 'další', 'dalších')}` : '');

/**
 * Jak jsme soubor přečetli, ještě než se z něj začne počítat: kolik je v něm čeho, příklady, součty a co jsme nepoužili.
 * Špatně vybraný sloupec nebo měna je tu vidět na první pohled, i když by na ně žádná otázka nepřišla.
 */
function prectenoHtml(soubor, id) {
  const { tabulka: t, navrh: n } = soubor;
  const v = nactiZPruvodce(soubor, n);
  const po = (typ) => v.transakce.filter((x) => x.typ === typ);
  const [nakupy, prodeje, smeny] = ['nakup', 'prodej', 'smena'].map(po);
  const radek = (typ, seznamTypu) => `<li><strong>${pocet(seznamTypu.length, ...SLOVA[typ])}</strong>${(typ === 'nakup' || typ === 'prodej') && seznamTypu.length ? ` celkem za ${soucetPoMenach(seznamTypu.map((x) => [x.protihodnota, x.mena])) || 'neznámou částku'}` : ''}</li>`;
  const ostatni = Object.keys(SLOVA).filter((typ) => typ !== 'nakup' && typ !== 'prodej').map((typ) => [typ, po(typ)]).filter(([, s]) => s.length);
  const poplatky = soucetPoMenach(v.transakce.filter((x) => x.typ !== 'dividenda').flatMap((x) => poplatkyTransakce(x).map((p) => [p.poplatek, p.menaPoplatku])));
  const dny = v.transakce.map((x) => x.datum).sort();
  const aktiva = [...new Set(v.transakce.map((x) => x.aktivum))].map(esc);
  const souhrn = [
    radek('nakup', nakupy), radek('prodej', prodeje), ...ostatni.map(([typ, s]) => radek(typ, s)),
    `<li><strong>Poplatky:</strong> ${poplatky ? `celkem ${poplatky}` : 'žádné'}</li>`,
    ...(dny.length ? [`<li><strong>Období:</strong> ${datum(dny[0])} až ${datum(dny.at(-1))}</li>`, `<li><strong>Co se obchodovalo:</strong> ${vyjmenovat(aktiva, 8)}</li>`] : []),
  ].join('');
  const priklady = prikladyObchodu(v.transakce).map((x) => `<span class="vy-radek-kde">Řádek ${x.radky[0]}</span><span>${vetaObchodu(x)}</span>`);
  const pozor = [];
  if (!v.transakce.length) pozor.push('<strong>Nepřečetli jsme žádný obchod.</strong> Sloupce nejspíš nejsou vybrané správně.');
  else if (!prodeje.length && !smeny.length) pozor.push('<strong>V souboru jsme nenašli žádný prodej.</strong> Jestli jsi z něj něco prodal(a), sloupce nejsou vybrané správně, nebo prodeje v souboru chybí.');
  else if (!nakupy.length && !smeny.length) pozor.push('<strong>V souboru jsme nenašli žádný nákup.</strong> Jestli v něm nákupy jsou, sloupce nejsou vybrané správně. Když jsou v jiném souboru, nahraj i ten.');
  const bezCastky = [...nakupy, ...prodeje].filter((x) => x.protihodnota == null).length;
  if (bezCastky) pozor.push(`<strong>U ${pocet(bezCastky, 'obchodu', 'obchodů', 'obchodů')} jsme nenašli částku.</strong> Když v souboru je, vyber ji výš u pole Protihodnota celkem nebo Cena za kus. Jinak ji pak doplníš v kroku 2.`);
  const chybne = v.nerozpoznane;
  if (chybne.length) pozor.push(`<strong>${pocet(chybne.length, 'řádek nepřečteme', 'řádky nepřečteme', 'řádků nepřečteme')}, ve výsledku ${tvar(chybne.length, 'nebude', 'nebudou', 'nebude')}.</strong> Například řádek ${chybne[0].radek}: ${esc(chybne[0].duvod)}`);
  const vynechanych = v.vynechane.reduce((a, x) => a + (x.pocet ?? 1), 0);
  const nepouzite = nepouziteSloupce(t, n, { smeny: smeny.length > 0 }).map((s) => `„${esc(s.nazev)}“ (${esc(zkrat(s.priklad, 24))})`);
  return `<div class="vy-precteno" role="group" aria-labelledby="${id}"><h4 id="${id}">Zkontroluj, jak jsme soubor přečetli</h4>`
    + '<p class="small">Porovnej to s výpisem: počty, částky, měny a poplatky. Když něco nesedí, oprav výš výběr sloupců.</p>'
    + `<ul class="vy-precteno-souhrn">${souhrn}</ul>`
    + pozor.map((x) => `<p class="vy-varovani">${x}</p>`).join('')
    + (priklady.length ? `<p class="vy-precteno-popis"><strong>Příklady ze souboru</strong></p>${seznam(priklady, 'vy-radky')}` : '')
    + (nepouzite.length ? `<p class="vy-precteno-popis"><strong>Sloupce, které jsme nepoužili:</strong> ${vyjmenovat(nepouzite, 12)}. Je mezi nimi datum prodeje, částka obchodu nebo poplatek? Pak nejsou sloupce vybrané správně.</p>` : '')
    + (vynechanych ? `<p class="vy-precteno-popis"><strong>Schválně vynecháme ${pocet(vynechanych, 'řádek', 'řádky', 'řádků')}.</strong> Například: ${esc(v.vynechane[0].duvod)}</p>` : '')
    + '</div>';
}

/**
 * Formulář mapování pro jeden soubor, jehož formát jsme nepoznali.
 * @param {{ nazev, tabulka, navrh, uvod? }} soubor – tabulka, návrh a první řádky z nactiSoubor (stav 'mapovani')
 * @param {number} i – pořadí souboru ve stavu
 */
export function mapovaniHtml(soubor, i) {
  const { tabulka: t, navrh: n } = soubor;
  const id = (co) => `vy-map-${i}-${co}`;
  const sloupce = t.hlavicka.filter((h) => h !== '');
  const pole = Object.entries(POLE).map(([klic, def]) => {
    const bezTypu = klic === 'typ' ? Object.entries(TYP_ZE_ZNAMENKA).map(([hodnota, v]) => moznost(hodnota, v.text, n.typZeZnamenka === v.pole)).join('') : '';
    const sloupec = vyber(id(klic), `data-map-sloupec="${klic}"`, moznost('', def.povinne ? 'Vyber sloupec' : 'V souboru není', !n.sloupce[klic] && !(bezTypu && n.typZeZnamenka))
      + sloupce.filter((s) => jdeVybrat(n, klic, s)).map((s) => moznost(s, klic.startsWith('mena') ? sloupecSMenou(t, s) : s, n.sloupce[klic] === s)).join('') + bezTypu);
    const znamenko = klic === 'typ' && n.typZeZnamenka ? `<span class="hint">${Object.values(TYP_ZE_ZNAMENKA).find((v) => v.pole === n.typZeZnamenka).hint}</span>` : '';
    const poplatek = klic === 'poplatek' ? otazkaNaPoplatek(t, n) : null;
    const mena = klic === 'mena' ? otazkaNaMenuCastky(t, n) : null;
    const menaPoplatku = klic === 'menaPoplatku' ? otazkaNaMenuPoplatku(t, n) : null;
    const pocetKusu = klic === 'mnozstvi' ? otazkaNaKusy(t, n) : null;
    const vice = klic === 'poplatek' ? otazkaNaVicePoplatku(t, n) : null;
    const dalsich = klic === 'poplatek' ? otazkaNaMenuDalsich(t, n) : null;
    const poplatky = (vice ? otazkaVicePoplatku(vice, !dalsich && !otazkaNaMenuPoplatku(t, n), id('vice-poplatku')) : '') + (dalsich ? otazkaMenyDalsich(dalsich, n.menaDalsich, id('mena-dalsich')) : '');
    const dotaz = poplatky + (poplatek ? otazkaPoplatku(poplatek, n.poplatekVCastce, id('poplatek-v-castce')) : mena ? otazkaMeny(mena, n.menaPotvrzena, id('mena-potvrzena'))
      : menaPoplatku ? otazkaMenyPoplatku(menaPoplatku, n.menaPoplatkuPotvrzena, id('mena-poplatku-ceho')) : pocetKusu ? otazkaKusu(pocetKusu, n.kusyPotvrzeny, id('kusy')) : '');
    let pevne = '';
    if (def.pevne && klic === 'druh') {
      pevne = `<span class="input input-select vy-map-pevne"><select id="${id('pevne-druh')}" data-map-pevne="druh" aria-label="Druh pro celý soubor">`
        + `${moznost('', 'Vyber druh pro celý soubor', !n.pevne.druh)}${moznost('kryptoaktivum', 'Celý soubor: kryptoaktiva', n.pevne.druh === 'kryptoaktivum')}${moznost('cenny-papir', 'Celý soubor: cenné papíry', n.pevne.druh === 'cenny-papir')}</select></span>`
        + (maIsin(t) ? '<span class="hint">V souboru jsou kódy ISIN. Ty mívají akcie a ETF, ne krypto.</span>' : '');
    } else if (def.pevne && klic !== 'platforma') {
      pevne = vyberMeny(id(`pevne-${klic}`), klic, n.pevne[klic]);
    } else if (def.pevne) {
      const popisek = 'Název burzy pro celý soubor';
      pevne = `<span class="input vy-map-pevne"><input type="text" inputmode="text" autocomplete="off" id="${id(`pevne-${klic}`)}" data-map-pevne="${klic}" value="${esc(n.pevne[klic] ?? '')}" placeholder="${esc(popisek)}" aria-label="${esc(popisek)}"></span>`;
    }
    return `<div class="field vy-map-pole"><label for="${id(klic)}">${esc(def.nazev)}${def.povinne ? ' <span class="vy-povinne">(povinné)</span>' : ''}</label>${sloupec}${znamenko}${pevne}${dotaz}</div>`;
  });
  const znamenka = Object.fromEntries(otazkyNaZnamenko(t, n).map((o) => [o.text, o]));
  const minus = (hodnota, j) => {
    const o = znamenka[hodnota];
    if (!o) return '';
    const zvoleno = n.znamenka?.[hodnota];
    return `<label class="vy-map-minus" for="${id(`minus-${j}`)}">Co u „${esc(hodnota)}“ znamená minus ${o.zdroj === 'protihodnota' ? 'u částky' : 'u množství'}</label>`
      + `<span class="input input-select"><select id="${id(`minus-${j}`)}" data-map-znamenko="${esc(hodnota)}">${moznost('', 'Vyber', !zvoleno)}`
      + `${odpovediZnamenka(o).map(([k, text]) => moznost(k, text, zvoleno === k)).join('')}</select></span>`;
  };
  const typy = Object.entries(n.typy).map(([hodnota, typ], j) => `<div class="field vy-map-pole"><label for="${id(`typ-${j}`)}">„${esc(hodnota)}“ znamená</label>`
    + `<span class="input input-select"><select id="${id(`typ-${j}`)}" data-map-typ="${esc(hodnota)}">${jeStepeni(hodnota) ? '' : moznost('', 'Vyber', !typ)}`
    + `${jeStepeni(hodnota) ? '' : Object.entries(TYPY).map(([k, d]) => moznost(k, d.nazev, typ === k)).join('')}`
    + `${moznost('preskocit', jeKorporatniAkce(hodnota) ? 'Nepočítat (nástroj to neumí)' : 'Přeskočit (na daň nemá vliv)', typ === 'preskocit')}</select></span>${varovaniAkce(hodnota)}${minus(hodnota, j)}</div>`);
  const smer = otazkaNaSmer(t, n);
  if (smer) typy.push(otazkaSmeru(smer, n.typPotvrzen, id('smer')));
  const stavy = Object.entries(n.stavy ?? {}).map(([hodnota, stav], j) => `<div class="field vy-map-pole"><label for="${id(`stav-${j}`)}">${hodnota === STAV_VYPLNENO ? `Vyplněné pole (třeba „${esc(zkrat(prikladStorna(t, n), 40))}“)` : hodnota ? `„${esc(hodnota)}“` : 'Prázdné pole'} znamená</label>`
    + vyber(id(`stav-${j}`), `data-map-stav="${esc(hodnota)}"`, moznost('', 'Vyber', !stav) + moznost('pocitat', 'Proběhl, počítat', stav === 'pocitat') + moznost('nepocitat', 'Neproběhl', stav === 'nepocitat')) + '</div>');
  const poznamky = poznamkyMapovani(n, t);
  // Jen sloupce ze souboru, ne ty, které jsme k nim doplnili (měna u čísla).
  const vlastni = t.hlavicka.slice(0, t.vlastnich ?? t.hlavicka.length);
  const nahled = t.radky.slice(0, 3).map((r) => `<tr>${vlastni.map((_, k) => `<td>${esc(r.bunky[k] ?? '')}</td>`).join('')}</tr>`).join('');
  const tabulkaNahledu = `<div class="table-wrap vy-nahled" role="region" aria-label="Náhled souboru ${esc(soubor.nazev)}" tabindex="0"><table><caption>${['Soubor nemá další řádky', 'První řádek souboru', 'První 2 řádky souboru', 'První 3 řádky souboru'][Math.min(3, t.radky.length)]}</caption>`
    + `<thead><tr>${vlastni.map((h) => (h ? `<th scope="col">${esc(h)}</th>` : '<td></td>')).join('')}</tr></thead><tbody>${nahled}</tbody></table></div>`;
  const chyby = chybyMapovani(n, t);
  const dvojznacne = nejednoznacnaCisla(t, n).length > 0 || nejednoznacnaData(t, n).length > 0;
  const bezStavu = n.sloupce.druh && !dvojznacne && stavy.length > 0;
  const uvod = soubor.uvod ?? [];
  const hlavickaRadek = uvod.length > 1
    ? `<div class="field"><label for="${id('hlavicka')}">Řádek s názvy sloupců</label><span class="input input-select"><select id="${id('hlavicka')}" data-map-hlavicka>`
      + `${uvod.map((r, k) => moznost(String(k), zkrat(`Řádek ${r.radek}: ${r.text}`, 80), k === (n.hlavickaRadek ?? 0))).join('')}</select></span>`
      + '<span class="hint">Nahoře ve výpisu bývá název účtu nebo období. Řádky nad názvy sloupců nepoužijeme.</span></div>'
    : '';
  const pozice = poziceNaRadku(t, n);
  const mozne = otazkaNaPozice(t, n);
  if (pozice) {
    return `<section class="vy-mapovani" aria-labelledby="${id('nadpis')}" data-map="${i}">`
      + `<h3 id="${id('nadpis')}">Tenhle soubor nástroj neumí načíst: ${esc(soubor.nazev)}</h3>`
      + `<p class="vy-varovani">${esc(duvodPozic(pozice))}</p>`
      + `<p class="small"><strong>Co s tím:</strong></p>${seznam(pozice.vTextu ? [
        'Přepiš obchody do vzorové šablony (odkaz je výš, v nápovědě k nahrávání). Počet kusů a cenu najdeš v tom textu. Tenhle soubor pak odeber.',
        'Nebo do souboru doplň sloupec „Počet kusů“ s číslem z textu a nahraj ho znovu.',
      ] : [
        'Stáhni od brokera seznam jednotlivých obchodů nebo pokynů, kde má každý nákup i každý prodej vlastní řádek. Tenhle soubor pak odeber. Historie hotovostních operací (třeba z XTB) stačit nemusí: počet kusů v ní bývá jen v komentáři.',
        'Nebo obchody přepiš do vzorové šablony (odkaz je výš, v nápovědě k nahrávání). Nákup napiš na jeden řádek, prodej na další.',
        `Je na každém řádku opravdu jen jeden obchod? Smaž ze souboru ${pozice.sloupce.length > 2 ? 'sloupce' : 'jeden ze sloupců'} ${pozice.sloupce.map((s) => `„${esc(s)}“`).join(', ')}, které k němu nepatří, a nahraj ho znovu.`,
      ])}`
      + hlavickaRadek + tabulkaNahledu + '</section>';
  }
  return `<section class="vy-mapovani" aria-labelledby="${id('nadpis')}" data-map="${i}">`
    + `<h3 id="${id('nadpis')}">Urči sloupce: ${esc(soubor.nazev)}</h3>`
    + (!n.jeSablona || hlavickaRadek
      ? '<p class="small">Formát souboru jsme nepoznali. Sloupce jsme zkusili odhadnout podle názvů. Zkontroluj je, oprav a potvrď.</p>'
      : bezStavu
        ? '<p class="small">Šablonu jsme poznali, ale nevíme, které obchody se opravdu provedly. Vyber dole, co znamenají hodnoty ve sloupci se stavem, a potvrď.</p>'
      : dvojznacne || n.sloupce.druh
        ? '<p class="small">Šablonu jsme poznali, ale některá čísla nebo data jdou přečíst dvěma způsoby. Vyber dole, jak jsou zapsaná, a potvrď.</p>'
        : '<p class="small">Šablonu jsme poznali, ale chybí v ní sloupec s druhem. Vyber, jestli jde o krypto, nebo o cenné papíry, a potvrď.</p>')
    + '<p class="small"><strong>Zkontroluj, že v souboru nejsou zrušené nebo nepovedené pokyny.</strong> Když v něm jsou, vyber dole sloupec, podle kterého se poznají, nebo ty řádky ze souboru smaž. Jinak bychom je počítali jako skutečné obchody.</p>'
    + hlavickaRadek
    + tabulkaNahledu
    + (mozne ? otazkaPozic(mozne, n.jedenObchod, id('pozice')) : '')
    + `<div class="vy-map-mrizka">${pole.join('')}</div>`
    + (typy.length ? `<h4>${Object.keys(n.typy).length ? 'Co znamenají hodnoty ve sloupci typu' : 'Nákup, nebo prodej'}</h4><div class="vy-map-mrizka">${typy.join('')}</div>` : '')
    + (stavy.length ? `<h4>Co znamenají hodnoty ve sloupci „${esc(n.sloupce.stav)}“</h4><p class="small muted">Pokyn, který se provedl jen zčásti, počítej, když sloupec s množstvím říká, kolik se opravdu provedlo.</p><div class="vy-map-mrizka">${stavy.join('')}</div>` : '')
    + '<h4>Jak jsou zapsaná čísla a data</h4><div class="vy-map-mrizka">'
    + `<div class="field vy-map-pole"><label for="${id('desetinna')}">Desetinná značka</label><span class="input input-select"><select id="${id('desetinna')}" data-map-volba="desetinna">`
    + `${moznost('auto', 'Poznat samo', n.desetinna === 'auto')}${moznost(',', 'Čárka (1 234,56)', n.desetinna === ',')}${moznost('.', 'Tečka (1,234.56)', n.desetinna === '.')}</select></span></div>`
    + `<div class="field vy-map-pole"><label for="${id('poradi')}">Pořadí v datu s lomítky</label><span class="input input-select"><select id="${id('poradi')}" data-map-volba="poradiData">`
    + `${moznost('auto', 'Poznat samo', n.poradiData === 'auto')}${moznost('dmy', 'Den/měsíc/rok', n.poradiData === 'dmy')}${moznost('mdy', 'Měsíc/den/rok', n.poradiData === 'mdy')}</select></span></div>`
    + `<div class="field vy-map-pole"><label for="${id('zona')}">Čas ve výpisu je</label><span class="input input-select"><select id="${id('zona')}" data-map-volba="zona">`
    + `${moznost('mistni', 'český čas', n.zona !== 'utc')}${moznost('utc', 'světový čas (UTC)', n.zona === 'utc')}</select></span></div></div>`
    + (poznamky.length ? `<ul class="vy-map-poznamky">${poznamky.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : '')
    + (chyby.length ? `<div role="status"><ul class="vy-map-chyby">${chyby.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>` : '')
    + (chyby.length ? '<p class="small muted">Až to vyplníš, ukážeme ti tady, jak jsme soubor přečetli.</p>' : prectenoHtml(soubor, id('precteno')))
    + `<div class="form-actions"><button type="button" class="btn btn-primary" data-akce="pouzit-mapovani" data-i="${i}"${chyby.length ? ' disabled' : ''}>Sedí to, načíst soubor</button></div>`
    + '</section>';
}

export { tvar };
