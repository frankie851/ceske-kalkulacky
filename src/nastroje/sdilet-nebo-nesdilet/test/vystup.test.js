// Sdílet, nebo nesdílet? – kontrola zadání a texty výsledku. Hlídá hlavně to, že nástroj neradí.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { zkontroluj, modelSdileni, vysledekHtml, shrnuti, vysvetleni, popisSdileni, napovedaOdchodu, zmenyLista, popisDopoctu, zdrojVeta, popisPuvodu, varovaniTabulky } from '../vystup.js';

const pravidla = JSON.parse(fs.readFileSync(new URL('../rules.json', import.meta.url), 'utf8'));
const zadani = (zmeny = {}) => ({
  rezim: 'rychly',
  a: { jmeno: '', rokNarozeni: 1970, sloupec: 'muz', rokPriznani: 2035, rokOd: 1989, mzda: 62000, ...zmeny.a },
  b: { jmeno: '', rokNarozeni: 1972, sloupec: 'zena2', rokPriznani: 2038, rokOd: 1991, mzda: 34000, ...zmeny.b },
  rokSnatku: zmeny.rokSnatku ?? 1996,
  rokKonce: zmeny.rokKonce ?? null,
});
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
// Slova, kterými by nástroj radil nebo hodnotil. Ve výsledku nesmí být v žádném zadání.
const RADY = /doporuč|vyplat[íi]|výhodn|nevýhodn|sdílejte|nesdílejte|měli byste|radíme|je lepší|se vám hodí|prodělá|ušetří/i;

test('výchozí zadání: shrnutí říká, kdo kolik dostane, a nic neradí', () => {
  const m = modelSdileni(zadani(), pravidla);
  assert.deepEqual(m.chyby, {});
  // rozdíl domácnosti 1 Kč je jen zaokrouhlení důchodů na koruny nahoru (revize R-12)
  assert.equal(m.vysledek.domacnost.mesic, -1);
  assert.equal(shrnuti(m, pravidla), 'Se sdílením dostane první z manželů o 2\u00a0005\u00a0Kč měsíčně méně a druhý z manželů o 2\u00a0004\u00a0Kč měsíčně více. Domácnost dohromady dostane prakticky stejně.');
  const html = vysledekHtml(m, pravidla, { sprite: '/img/sprite.svg', ukazka: true });
  assert.match(html, /data-ukazka/);
  assert.match(text(html), /Nástroj neradí, jestli sdílet/);
  assert.match(text(html), /Domácnost za rok/);
  assert.match(text(html), /Co když/);
  assert.match(text(html), /Rozdělené roky už nejdou vzít zpět/);
  assert.match(text(html), /Nejasné/);
  assert.match(text(html), /Odhad v dnešních cenách/);
});

test('žádné zadání nevede k doporučení, zda sdílet', () => {
  const varianty = [
    zadani(),
    zadani({ a: { mzda: 250000 }, b: { mzda: 18000 } }),
    zadani({ a: { mzda: 20000 }, b: { mzda: 20000 } }),
    zadani({ a: { mzda: 15000, rokOd: 2005 }, b: { mzda: 120000 } }),
    zadani({ rokSnatku: 2030 }),
    zadani({ rokSnatku: 2040 }),
    zadani({ rokKonce: 2010 }),
    zadani({ a: { jmeno: 'Petr', rokPriznani: 2030 }, b: { jmeno: 'Jana', rokPriznani: 2045 } }),
    zadani({ a: { rokNarozeni: 1962, rokPriznani: 2027, rokOd: 1981 }, b: { rokNarozeni: 1963, rokPriznani: 2027, rokOd: 1990, sloupec: 'zena2' } }),
  ];
  for (const z of varianty) {
    const m = modelSdileni(z, pravidla);
    assert.ok(m.vysledek, JSON.stringify(m.chyby));
    const t = text(vysledekHtml(m, pravidla, { sprite: 's' }));
    assert.doesNotMatch(t, RADY);
    for (const veta of [shrnuti(m, pravidla), ...vysvetleni(m, pravidla), ...popisSdileni(m)]) assert.doesNotMatch(veta, RADY);
  }
  for (const p of pravidla.sdileni.pravidla) assert.doesNotMatch(p.text, RADY, p.id);
});

test('shrnutí: jména, stejné výdělky a žádný sdílený rok', () => {
  const pj = modelSdileni(zadani({ a: { jmeno: 'Petr' }, b: { jmeno: ' Jana ' } }), pravidla);
  assert.match(shrnuti(pj, pravidla), /^Se sdílením dostane Petr o 2\u00a0005\u00a0Kč měsíčně méně a Jana o 2\u00a0004\u00a0Kč měsíčně více\./);
  const stejne = modelSdileni(zadani({ a: { rokNarozeni: 1972, sloupec: 'muz', rokPriznani: 2038, rokOd: 1991, mzda: 34000 } }), pravidla);
  assert.equal(shrnuti(stejne, pravidla), 'Sdílení v tomhle zadání důchody nemění.');
  const pozde = modelSdileni(zadani({ rokSnatku: 2036 }), pravidla);
  assert.equal(shrnuti(pozde, pravidla), 'Sdílení v tomhle zadání důchody nemění.');
  assert.match(popisSdileni(pozde)[0], /nesdílí žádný rok/);
  assert.match(popisSdileni(modelSdileni(zadani({ rokKonce: 2010 }), pravidla)).join(' '), /Sdílejí se roky 1997 až 2009.*koncem manželství v roce 2010/);
});

test('důsledky ve výsledku odpovídají ověřeným pravidlům', () => {
  const t = text(vysledekHtml(modelSdileni(zadani(), pravidla), pravidla, { sprite: 's' }));
  assert.match(t, /Sdílejí se roky 1997 až 2034\. Rok sňatku se nesdílí/); // § 18a odst. 4
  assert.match(t, /Roky rozdělené do rozvodu zůstávají rozdělené/); // § 18a odst. 4 písm. b)
  assert.match(t, /zrušit jen do budoucna a nejpozději v den, kdy první z vás požádá o starobní důchod/); // § 18b odst. 2
  assert.match(t, /vyšší z obou důchodů celý .* a z nižšího polovinu procentní výměry/); // § 59 odst. 1
  assert.match(t, /Vdovský a vdovecký důchod patří rok po úmrtí/); // § 50 odst. 1
  const nejasna = pravidla.sdileni.pravidla.filter((p) => p.stav === 'nejasne').map((p) => p.id);
  assert.deepEqual(nejasna, ['pece', 'umrti-pred', 'cizina']);
});

test('upozornění: hrubý odhad, málo let pojištění a rok odchodu mimo důchodový věk', () => {
  const t = text(vysledekHtml(modelSdileni(zadani({ a: { rokPriznani: 2031 }, b: { rokOd: 2010 } }), pravidla), pravidla, { sprite: 's' }));
  assert.match(t, /Tohle je hrubý odhad/);
  assert.match(t, /První z manželů: zadaný rok odchodu 2031 nesedí s důchodovým věkem/);
  assert.match(t, /Druhý z manželů: doba pojištění 28 let na důchod v důchodovém věku nestačí/);
});

test('kontrola zadání: chyby u polí', () => {
  const chyby = (z) => Object.keys(zkontroluj(z, pravidla).chyby).sort();
  assert.deepEqual(chyby(zadani()), []);
  assert.deepEqual(chyby(zadani({ a: { rokNarozeni: null } })), ['narozeni-a']);
  assert.deepEqual(chyby(zadani({ a: { rokNarozeni: 1940 } })), ['narozeni-a']);
  assert.deepEqual(chyby(zadani({ b: { rokPriznani: 2026 } })), ['odchod-b']); // sdílení jen pro důchody od roku 2027
  assert.match(zkontroluj(zadani({ b: { rokPriznani: 2026 } }), pravidla).chyby['odchod-b'], /od roku 2027/);
  assert.deepEqual(chyby(zadani({ a: { mzda: 0 }, b: { mzda: NaN } })), ['mzda-a', 'mzda-b']);
  assert.deepEqual(chyby(zadani({ a: { rokOd: 1980 } })), ['od-a']);
  assert.deepEqual(chyby(zadani({ a: { rokOd: 2035 } })), ['od-a']);
  assert.deepEqual(chyby(zadani({ rokKonce: 1990 })), ['konec']);
  assert.deepEqual(chyby({ ...zadani(), rokSnatku: null }), ['snatek']);
  const presne = { ...zadani(), rezim: 'presny' };
  presne.a = { ...presne.a, letPojisteni: 44, zadane: [{ rok: 2020, vz: 500000, vyloucene: null }] };
  presne.b = { ...presne.b, letPojisteni: null, zadane: [{ rok: 2020, vz: null, vyloucene: 400 }] };
  assert.deepEqual(chyby(presne), ['let-b', 'tabulka-b']);
  presne.b = { ...presne.b, letPojisteni: 40, zadane: [{ rok: 2020, vz: null, vyloucene: null }] };
  assert.match(zkontroluj(presne, pravidla).chyby['tabulka-b'], /aspoň v jednom roce/);
});

test('nápověda k roku odchodu', () => {
  assert.equal(napovedaOdchodu(1970, 'muz', pravidla).text, 'Důchodový věk je 65 let a 5 měsíců, tedy v roce 2035 nebo 2036, podle měsíce narození.');
  assert.equal(napovedaOdchodu(1965, 'muz', pravidla).text, 'Důchodový věk je 65 let, tedy v roce 2030.');
  assert.equal(napovedaOdchodu(1995, 'muz', pravidla).text, 'Důchodový věk je 67 let, tedy v roce 2062.');
});

test('pravidla: každé má zdroj a stav ze společného slovníku, meta je úplná', () => {
  for (const p of pravidla.sdileni.pravidla) {
    assert.ok(p.zdroj && p.url && p.text && p.otazka, p.id);
    assert.ok(['plati', 'nejasne'].includes(p.stav), p.id);
  }
  assert.equal(pravidla.meta.overeno, '2027-01-01');
  assert.ok(pravidla.meta.neovereno.length >= 5);
  assert.equal(pravidla.parametryRoku[2027].stav, 'plati');
});

// ---------- Opravy po revizi, kolo 1 (docs/revize/32-revize.md) ----------
const htmlVysledku = (z) => vysledekHtml(modelSdileni(z, pravidla), pravidla, { sprite: 's' });
const cast = (html, od, po) => text(html.slice(html.indexOf(od), html.indexOf(po)));

test('R-01: upozornění na péči o děti a výchovné je přímo u čísel, pravidla netvrdí, že se výchovné nemění', () => {
  for (const z of [zadani(), zadani({ a: { mzda: 250000 }, b: { mzda: 18000 } }), { ...zadani(), rokSnatku: 2036 }]) {
    const html = htmlVysledku(z);
    const uCisel = cast(html, 'id="vysledek"', 'id="sdilet-proc"'); // oddíl s hlavními čísly, před vysvětlením
    assert.match(uCisel, /Pečoval někdo z vás o dítě do 3 let\? Pak počítej s jinými čísly/);
    assert.match(uCisel, /spočítá důchod dvěma způsoby a použije vyšší/);
    assert.match(uCisel, /výchovné 500 Kč za každé dítě/);
    assert.match(uCisel, /výchovné dá až od 3\. dítěte/);
    assert.match(uCisel, /má proto důchod bez sdílení nejspíš vyšší, než tu vidíš, a rozdíl mezi sdílením a nesdílením může být výrazně menší/);
    assert.match(uCisel, /§ 19a odst\. 1 až 6 a § 34a/);
    assert.ok(html.indexOf('Pečoval někdo z vás') < html.indexOf('</section>'), 'upozornění je uvnitř oddílu výsledku');
  }
  const vsechnyTexty = [...pravidla.sdileni.pravidla.map((p) => p.text), ...pravidla.meta.neovereno].join(' ');
  assert.doesNotMatch(vsechnyTexty, /sdílením se nemění/);
  const jine = pravidla.sdileni.pravidla.find((p) => p.id === 'jine');
  assert.match(jine.text, /Výchovné sdílení změnit může/);
  const pece = pravidla.sdileni.pravidla.find((p) => p.id === 'pece');
  assert.match(pece.text, /dvěma způsoby a použije vyšší.*výchovné 500 Kč za každé vychované dítě.*až od třetího dítěte/);
  assert.match(pece.zdroj, /§ 19a.*§ 34a/);
  assert.deepEqual([pravidla.pece.vychovneZaDite, pravidla.pece.vekDitete, pravidla.pece.vychovneVzdyOdDitete], [500, 3, 3]); // § 34a odst. 1 a 2, § 19a odst. 1
});

test('R-02: 30 až 34 let pojištění na důchod stačí bez náhradních dob, pod 30 let ne', () => {
  assert.deepEqual([pravidla.vypocet.potrebnaDoba, pravidla.vypocet.narok.dobaBezNahradnich, pravidla.vypocet.narok.pozdejiOLet, pravidla.vypocet.narok.pozdejiDoba, pravidla.vypocet.narok.pozdejiDobaBezNahradnich], [35, 30, 2, 20, 15]); // § 29
  const sDobou = (rokOd) => text(htmlVysledku(zadani({ b: { rokOd } }))); // druhý z manželů odchází 2038
  for (const [rokOd, leta] of [[2004, 34], [2005, 33], [2008, 30]]) {
    const t = sDobou(rokOd);
    assert.match(t, new RegExp(`Druhý z manželů: doba pojištění ${leta} let stačí jen bez náhradních dob`));
    assert.match(t, /je potřeba 35 let pojištění\. Stačí i 30 let, když v nich nejsou náhradní doby/);
    assert.doesNotMatch(t, /nestačí|nebo vůbec/);
  }
  const t29 = sDobou(2009);
  assert.match(t29, /Druhý z manželů: doba pojištění 29 let na důchod v důchodovém věku nestačí/);
  assert.match(t29, /aspoň 35 let pojištění, nebo 30 let bez náhradních dob/);
  assert.match(t29, /až o 2 roky později, než je důchodový věk muže stejného data narození, a jen při aspoň 20 letech pojištění nebo 15 letech bez náhradních dob/);
  assert.doesNotMatch(sDobou(2003), /doba pojištění 35 let/); // 35 let: žádné upozornění
});

test('R-03: přiznaný důchod se může změnit, věta o nezávislosti po rozvodu zmizela', () => {
  const html = htmlVysledku(zadani());
  const t = text(html);
  assert.doesNotMatch(t, /na druhém už nezávisí/);
  const coKdyz = cast(html, 'id="sdilet-cokdyz"', 'Úmrtí jednoho z manželů');
  assert.match(coKdyz, /Může se už přiznaný důchod změnit/);
  assert.match(coKdyz, /Úřad může už přiznaný starobní důchod snížit/);
  assert.match(coKdyz, /Přeplatek za tu dobu může chtít zpět/);
  assert.match(coKdyz, /musí úřadu na výzvu dodat údaje o svých dobách pojištění a výdělcích\. Platí to i po rozvodu/);
  assert.match(coKdyz, /§ 118a odst\. 3 a § 85a odst\. 5 zákona č\. 582\/1991 Sb\./);
  const uprava = pravidla.sdileni.pravidla.find((p) => p.id === 'uprava');
  assert.deepEqual([uprava.stav, uprava.url], ['plati', 'https://e-sbirka.gov.cz/sb/1991/582/2027-01-01']);
  assert.ok(pravidla.meta.zdroje.some((z) => z.url === uprava.url));
});

test('R-04: nahoře jsou obě změny zvlášť, ne jedno číslo „přesune“', () => {
  // A) mzda druhého 18 000 Kč: první −3 150 Kč, druhý +5 218 Kč
  const a = modelSdileni(zadani({ b: { mzda: 18000 } }), pravidla);
  assert.deepEqual([a.vysledek.rozdil.a, a.vysledek.rozdil.b], [-3150, 5218]);
  const ha = vysledekHtml(a, pravidla, { sprite: 's' });
  assert.match(ha, /<dd class="big-num" data-zmena="a">−3\u00a0150\u00a0Kč<\/dd>/);
  assert.match(ha, /<dd class="big-num" data-zmena="b">\+5\u00a0218\u00a0Kč<\/dd>/);
  assert.equal(zmenyLista(a), '−3\u00a0150 / +5\u00a0218\u00a0Kč');
  // B) mzdy 22 000 a 14 000 Kč, druhý pracuje od 2007, sňatek 2007: první −1 409 Kč, druhý beze změny
  const b = modelSdileni(zadani({ a: { mzda: 22000 }, b: { mzda: 14000, rokOd: 2007 }, rokSnatku: 2007 }), pravidla);
  assert.deepEqual([b.vysledek.rozdil.a, b.vysledek.rozdil.b], [-1409, 0]);
  const hb = vysledekHtml(b, pravidla, { sprite: 's' });
  assert.match(hb, /data-zmena="a">−1\u00a0409\u00a0Kč</);
  assert.match(hb, /data-zmena="b">0\u00a0Kč</);
  assert.equal(zmenyLista(b), '−1\u00a0409 / 0\u00a0Kč');
  for (const h of [ha, hb, htmlVysledku(zadani())]) {
    assert.doesNotMatch(text(h), /přesune|mezi vašimi důchody/);
    assert.match(text(h), /O kolik sdílení změní důchody První z manželů .* Kč Druhý z manželů .* Kč měsíčně/);
  }
});

test('R-05: věta o součtu se řídí skutečným rozdílem domácnosti', () => {
  // B z R-04: stejné pásmo, ale domácnost −1 409 Kč (druhý zůstává na nejnižší procentní výměře, 46 a 31 let pojištění)
  const b = modelSdileni(zadani({ a: { mzda: 22000 }, b: { mzda: 14000, rokOd: 2007 }, rokSnatku: 2007 }), pravidla);
  assert.equal(b.vysledek.domacnost.mesic, -1409);
  const vb = vysvetleni(b, pravidla).join(' ');
  assert.doesNotMatch(vb, /jen málo|prakticky nemění/);
  assert.match(vb, /Druhý z manželů: uplatní se nejnižší procentní výměra\. Změna výdělků se proto v důchodu neprojeví celá, nebo vůbec\./);
  assert.match(vb, /Roli hraje i doba pojištění: první z manželů 46 let, druhý z manželů 31 let/);
  assert.match(vb, /Dohromady to u domácnosti dělá o 1\u00a0409\u00a0Kč měsíčně méně\.$/);
  // 80 000 Kč od 1988 a 45 000 Kč od 2012, sňatek 2012: stejné pásmo, domácnost −693 Kč kvůli době pojištění 47 a 25 let
  const c = modelSdileni(zadani({ a: { rokOd: 1988, mzda: 80000 }, b: { rokOd: 2012, mzda: 45000, rokPriznani: 2037 }, rokSnatku: 2012 }), pravidla);
  assert.equal(c.vysledek.domacnost.mesic, -693);
  const vc = vysvetleni(c, pravidla).join(' ');
  assert.doesNotMatch(vc, /jen málo|prakticky nemění/);
  assert.match(vc, /doba pojištění: první z manželů 47 let, druhý z manželů 25 let/);
  assert.match(vc, /Dohromady to u domácnosti dělá o 693\u00a0Kč měsíčně méně\.$/);
  // výchozí zadání: rozdíl 1 Kč je zaokrouhlení
  assert.match(vysvetleni(modelSdileni(zadani(), pravidla), pravidla).join(' '), /Dohromady se součet důchodů domácnosti prakticky nemění\.$/);
  // zisk domácnosti: jiná pásma
  assert.match(vysvetleni(modelSdileni(zadani({ b: { mzda: 18000 } }), pravidla), pravidla).join(' '), /Každý jste v jiném pásmu.*Dohromady to u domácnosti dělá o 2\u00a0068\u00a0Kč měsíčně více\.$/);
});

test('R-07 a R-09: partneři platí, nové prohlášení po zrušení a práce v cizině jsou mezi pravidly', () => {
  const p = Object.fromEntries(pravidla.sdileni.pravidla.map((x) => [x.id, x]));
  assert.equal(p.partneri.stav, 'plati');
  assert.match(p.partneri.zdroj, /§ 24 odst\. 2/);
  assert.doesNotMatch(p.partneri.text, /[Oo]věř si/);
  assert.match(p.zruseni.text, /může s manželem nebo manželkou podat nové společné prohlášení/);
  assert.equal(p.cizina.stav, 'nejasne');
  assert.match(p.cizina.text, /Podle ČSSZ se sdílení přerušuje.*jde o výklad ČSSZ/);
});

test('R-11: sňatek před 16. rokem mladšího z manželů se odmítne', () => {
  const mladi = zadani({ a: { rokNarozeni: 1990, rokPriznani: 2057, rokOd: 2010 }, b: { rokNarozeni: 1992, sloupec: 'muz', rokPriznani: 2059, rokOd: 2012 } });
  const chyba = (rokSnatku) => zkontroluj({ ...mladi, rokSnatku }, pravidla).chyby.snatek;
  assert.equal(chyba(1970), 'Sňatek nemůže být dřív než v roce 2008, kdy bylo mladšímu z vás 16 let.');
  assert.equal(chyba(2007), 'Sňatek nemůže být dřív než v roce 2008, kdy bylo mladšímu z vás 16 let.');
  assert.equal(chyba(2008), undefined);
  assert.equal(pravidla.limity.vekSnatkuOd, 16);
});

test('R-13: hlášky říkají povolený rozsah', () => {
  const chyby = (z) => zkontroluj(z, pravidla).chyby;
  assert.equal(chyby({ ...zadani(), rokSnatku: 1950 }).snatek, 'Zadej rok sňatku mezi 1966 a 2080, třeba 1996.');
  assert.equal(chyby({ ...zadani(), rokSnatku: 3000 }).snatek, 'Zadej rok sňatku mezi 1966 a 2080, třeba 1996.');
  assert.equal(chyby(zadani({ a: { mzda: 45000.5 } }))['mzda-a'], 'Zadej hrubou měsíční mzdu v celých korunách, od 1\u00a0Kč do 500\u00a0000\u00a0Kč.');
  const presne = { ...zadani(), rezim: 'presny' };
  presne.a = { ...presne.a, letPojisteni: 44, zadane: [{ rok: 2020, vz: NaN, vyloucene: null }] };
  presne.b = { ...presne.b, letPojisteni: 40, zadane: [{ rok: 2020, vz: 500000, vyloucene: null }] };
  assert.equal(chyby(presne)['tabulka-a'], 'Rok 2020: výdělek musí být číslo od nuly výš, nejvýš 20\u00a0000\u00a0000\u00a0Kč. Vyloučených dnů může být 0 až 366.');
});

test('kolo 2, R-08: věta nad tabulkou říká, které roky se dopočítávají, podle kterého roku a kolik to dělá měsíčně', () => {
  // 2022: 480 000 Kč = 480 000 / 40 638 × 51 663 / 12 = 50 852 Kč měsíčně v dnešních cenách. Rodičovská 2023–2025 vzorem není.
  const zadane = [{ rok: 2022, vz: 480000, vyloucene: null }, { rok: 2023, vz: 0, vyloucene: 365 }, { rok: 2024, vz: 0, vyloucene: 366 }, { rok: 2025, vz: 0, vyloucene: 365 }];
  assert.equal(popisDopoctu(zadane, 2030, pravidla).replace(/\u00a0/g, ' '), 'Roky 2026 až 2029 dopočítáváme podle roku 2022: asi 50 852 Kč měsíčně v dnešních cenách. Počítáme tedy, že od roku 2026 zase vyděláváš jako v roce 2022. Jestli ne, napiš do roku 2026 nulu a zkopíruj ji šipkou do dalších let. Dny, které máš v dopočítaných letech jako vyloučené, necháváme bez výdělku. Když to nesedí, vyplň ty roky ručně.');
  assert.match(popisDopoctu(zadane, 2027, pravidla), /^Rok 2026 dopočítáváme podle roku 2022/);
  assert.equal(popisDopoctu(zadane, 2026, pravidla), ''); // všechny roky jsou zadané
  assert.equal(popisDopoctu([{ rok: 2025, vz: 0, vyloucene: null }], 2030, pravidla), ''); // žádný výdělek: hlásí to kontrola zadání
});

test('kolo 2, R-16: upozornění i pravidlo říkají, že se pravidla pro péči a výchovné mají změnit a návrh zatím neplatí', () => {
  const uCisel = cast(htmlVysledku(zadani()), 'id="vysledek"', 'id="sdilet-proc"');
  assert.match(uCisel, /Tahle pravidla se mají změnit\. Chystaná novela má u nově přiznaných důchodů výchovné i tohle srovnání zrušit\. Zatím neplatí\./);
  assert.match(uCisel, /O novele: ČSSZ, Důchodová reforma.*MPSV, tisková zpráva z 16\. 12\. 2026\./);
  const pece = pravidla.sdileni.pravidla.find((p) => p.id === 'pece');
  assert.match(pece.text, /Pravidla se mají změnit: chystaná novela má u nově přiznaných důchodů výchovné i automatické srovnání zrušit a péči o dítě počítat do 4 let věku\. Senát ji v prosinci 2026 vrátil Sněmovně, zatím neplatí\./);
  assert.match(pece.zdroj, /MPSV/);
  const n = pravidla.pece.novela;
  assert.equal(n.stav, 'navrh'); // po vyhlášení novely přepsat texty a stav
  assert.ok(n.zdroj && n.poznamka && n.url.startsWith('https://mpsv.gov.cz/'));
  assert.ok(pravidla.meta.zdroje.some((z) => z.url === n.url));
  assert.ok(pravidla.meta.neovereno.some((t) => /novela, která zatím neplatí/.test(t)));
});

test('kolo 2, R-17: průměrná mzda za péči jen u prvních dvou dětí a u nižší závislosti polovina', () => {
  // § 19a odst. 1 věta druhá: „nejvýše u prvních 2 těchto dětí“; odst. 6: koeficient 0,5 u stupně I (dítě do 10 let) a stupně II
  assert.deepEqual([pravidla.pece.oceneniNejvysDeti, pravidla.pece.oceneniNizsiZavislostProcent, pravidla.pece.oceneniNizsiZavislostDiteDo], [2, 50, 10]);
  const uCisel = cast(htmlVysledku(zadani()), 'id="vysledek"', 'id="sdilet-proc"');
  assert.match(uCisel, /Průměrnou mzdu připočte nejvýš u prvních 2 dětí, u péče o osobu se středně těžkou závislostí nebo o dítě do 10 let s lehkou závislostí jen 50 % z ní\./);
  const pece = pravidla.sdileni.pravidla.find((p) => p.id === 'pece');
  assert.match(pece.text, /Průměrnou mzdu připočte nejvýš u prvních dvou dětí, u péče o osobu se středně těžkou závislostí nebo o dítě do 10 let s lehkou závislostí jen polovinu\./);
  assert.match(pece.zdroj, /§ 19a odst\. 1 až 6/);
});

test('kolo 2, R-18: „stejným procentem“ jen tehdy, když procento opravdu stejné je', () => {
  const proc = (z) => vysvetleni(modelSdileni(z, pravidla), pravidla).join(' ');
  // Příklad z revize: oba pod první hranicí, odchod 2027 (zápočet 98 %) a 2035 (90 %). Věta o stejném procentu odporovala dalšímu odstavci.
  const ruzneRoky = proc({ ...zadani({ a: { rokNarozeni: 1963, rokOd: 1983, mzda: 20000, rokPriznani: 2027 }, b: { rokNarozeni: 1970, rokOd: 1991, mzda: 14000, rokPriznani: 2035 } }), rokSnatku: 1996 });
  assert.match(ruzneRoky, /Oba jste před rozdělením i po něm ve stejném pásmu\./);
  assert.doesNotMatch(ruzneRoky, /stejným procentem/);
  assert.match(ruzneRoky, /Pro rok 2027 platí zápočet 98 %.*pro rok 2035 zápočet 90 %/);
  // Stejný rok odchodu, oba pod první hranicí: procento stejné je.
  const stejnyRok = proc({ ...zadani({ a: { rokNarozeni: 1968, rokOd: 1988, mzda: 20000, rokPriznani: 2035 }, b: { rokNarozeni: 1970, rokOd: 1991, mzda: 14000, rokPriznani: 2035 } }), rokSnatku: 1996 });
  assert.match(stejnyRok, /ve stejném pásmu\. Přesunuté výdělky se proto u obou započítávají stejným procentem\./);
  // Oba mezi hranicemi: další koruna se u obou započítá 26 %, ať odcházejí kdykoli.
  const meziHranicemi = proc({ ...zadani({ a: { rokNarozeni: 1963, rokOd: 1983, mzda: 120000, rokPriznani: 2027 }, b: { rokNarozeni: 1970, rokOd: 1991, mzda: 60000, rokPriznani: 2035 } }), rokSnatku: 1996 });
  assert.match(meziHranicemi, /ve stejném pásmu\. Přesunuté výdělky se proto u obou započítávají stejným procentem\./);
});

test('kolo 2, R-19: řádek Zdroj nemá za zkratkou dvě tečky', () => {
  assert.equal(zdrojVeta('§ 24 odst. 2 zákona č. 155/1995 Sb.'), 'Zdroj: § 24 odst. 2 zákona č. 155/1995 Sb.');
  assert.equal(zdrojVeta('ČSSZ, Důchodová reforma'), 'Zdroj: ČSSZ, Důchodová reforma.');
  for (const z of [zadani(), zadani({ a: { mzda: 250000 }, b: { mzda: 18000 } })]) assert.doesNotMatch(text(htmlVysledku(z)), /\.\.(?!\.)/);
});

// ---------- Opravy po revizi, kolo 3 ----------
const bezPevnychMezer = (t) => t.replace(/\u00a0/g, ' ');
const presne = (zmeny = {}) => {
  // Přesný výpočet: 2003, důchod 2027, rozhodné období 2022–2026
  const osoba = (rada, letPojisteni = 8) => ({ jmeno: '', rokNarozeni: 2003, sloupec: 'muz', rokPriznani: 2027, letPojisteni, zadane: rada });
  const plna = (vz) => [2022, 2023, 2024, 2025, 2026].map((rok) => ({ rok, vz, vyloucene: null }));
  return { rezim: 'presny', a: osoba(zmeny.a ?? plna(600000), zmeny.letA), b: osoba(zmeny.b ?? plna(400000)), rokSnatku: 2022, rokKonce: zmeny.rokKonce ?? null };
};

test('kolo 3, R-20: věta nad tabulkou říká, jestli jsou čísla z ukázky, nebo z vlastního rychlého odhadu', () => {
  const p = { mzda: 34000, rokOd: 1991, zOdhadu: 47, rucnich: 0, dobaZOdhadu: true };
  assert.equal(bezPevnychMezer(popisPuvodu({ ...p, ukazka: true })), 'Tabulka i doba pojištění jsou vyplněné ukázkou, ne tvými údaji: mzda 34 000 Kč měsíčně, práce od roku 1991. Jakmile zadáš vlastní výdělek, ukázka z tabulky i z doby pojištění zmizí.');
  assert.match(popisPuvodu({ ...p, ukazka: true, dobaZOdhadu: false }), /^Tabulka je vyplněná ukázkou, ne tvými údaji/);
  assert.match(popisPuvodu({ ...p, ukazka: true, zOdhadu: 0 }), /^Doba pojištění je vyplněná ukázkou, ne tvými údaji/);
  assert.match(popisPuvodu({ ...p, ukazka: false }), /^Tabulka i doba pojištění jsou vyplněné tvým rychlým odhadem: .*Přepiš roky, které znáš z výpisu\. Ostatní zůstanou z odhadu\.$/);
  assert.match(popisPuvodu({ ...p, ukazka: false, rucnich: 3, zOdhadu: 9 }), /^Roky, které zůstaly nepřepsané, jsou dál z rychlého odhadu: mzda/);
  assert.equal(popisPuvodu({ ...p, ukazka: false, zOdhadu: 0 }), ''); // z odhadu nezbylo nic
  assert.equal(popisPuvodu({ ...p, ukazka: true, zOdhadu: 0, dobaZOdhadu: false }), '');
});

test('kolo 3, R-20: doba pojištění delší než od 15 let věku do odchodu dostane upozornění', () => {
  // 2003 → 2027: od 15 let uplyne nejvýš 2027 − 2003 − 15 = 9 let
  const spodek = (z) => text(htmlVysledku(z));
  assert.doesNotMatch(spodek(presne({ letA: 9 })), /je delší, než může být/);
  const moc = spodek(presne({ letA: 10 }));
  assert.match(moc, /První z manželů: doba pojištění 10 let je delší, než může být/);
  assert.match(moc, /Od 15 let věku do odchodu do důchodu v roce 2027 uplyne nejvýš 9 let\. Zkontroluj dobu pojištění podle výpisu\./);
  assert.doesNotMatch(moc, /Druhý z manželů: doba pojištění \d+ let je delší/);
  assert.doesNotMatch(spodek(zadani()), /je delší, než může být/); // rychlý odhad hlídá začátek práce sám
});

test('kolo 3, R-21: po roce bez výdělku stránka řekne, že počítá s návratem k výdělku, a jak zadat nulu', () => {
  // 2024: 555 336 Kč (12 × průměrná mzda roku 2024). 2025: výdělek 0, žádné vyloučené dny (doma bez příjmu). Roky od 2026 prázdné.
  const doma = [{ rok: 2024, vz: 555336, vyloucene: null }, { rok: 2025, vz: 0, vyloucene: null }];
  assert.equal(bezPevnychMezer(popisDopoctu(doma, 2029, pravidla)), 'Roky 2026 až 2028 dopočítáváme podle roku 2024: asi 51 663 Kč měsíčně v dnešních cenách. Počítáme tedy, že od roku 2026 zase vyděláváš jako v roce 2024. Jestli ne, napiš do roku 2026 nulu a zkopíruj ji šipkou do dalších let. Dny, které máš v dopočítaných letech jako vyloučené, necháváme bez výdělku. Když to nesedí, vyplň ty roky ručně.');
  assert.match(popisDopoctu(doma, 2027, pravidla), /Jestli ne, napiš do roku 2026 nulu\. Dny/); // jediný dopočítaný rok: není kam kopírovat
  // poslední zadaný rok je běžný rok s výdělkem: věta navíc není
  assert.doesNotMatch(popisDopoctu([{ rok: 2024, vz: 555336, vyloucene: null }], 2029, pravidla), /zase vyděláváš/);
  // nuly zadané až do důchodu: nic se nedopočítává
  assert.equal(popisDopoctu([...doma, { rok: 2026, vz: 0, vyloucene: null }, { rok: 2027, vz: 0, vyloucene: null }, { rok: 2028, vz: 0, vyloucene: null }], 2029, pravidla), '');
});

test('kolo 3, R-22: celý vyloučený rok s výdělkem má hlášku nad tabulkou i u výsledku', () => {
  const rada = [{ rok: 2023, vz: 400000, vyloucene: 365 }, { rok: 2024, vz: 400000, vyloucene: 365 }, { rok: 2025, vz: 0, vyloucene: 365 }, { rok: 2026, vz: 400000, vyloucene: 364 }];
  // 2024 je přestupný (366 dnů), 365 vyloučených tedy není celý rok. 2025 nemá výdělek, 2026 má den s výdělkem.
  assert.equal(varovaniTabulky(rada), 'Rok 2023 je celý vyloučený, ale má výdělek. Výdělek se pak započítá, dny ne, a průměr výdělků vyjde vyšší. Zkontroluj ho podle výpisu.');
  assert.match(varovaniTabulky([...rada, { rok: 2022, vz: 1, vyloucene: 365 }]), /^Roky 2023, 2022 jsou celé vyloučené, ale mají výdělek\..*Zkontroluj je podle výpisu\.$/);
  assert.equal(varovaniTabulky(rada.slice(1)), '');
  const b = [2022, 2023, 2024, 2025, 2026].map((rok) => ({ rok, vz: 400000, vyloucene: rok === 2023 ? 365 : null }));
  const html = text(htmlVysledku(presne({ b })));
  assert.match(html, /Druhý z manželů: celý vyloučený rok s výdělkem Rok 2023 je celý vyloučený, ale má výdělek\./);
  assert.doesNotMatch(html, /První z manželů: celý vyloučený rok/);
  assert.doesNotMatch(text(htmlVysledku(presne())), /celý vyloučený rok/);
});

test('kolo 3, R-25: konec manželství má stejnou horní mez jako rok sňatku', () => {
  assert.match(zkontroluj({ ...zadani(), rokKonce: 3000 }, pravidla).chyby.konec, /Zadej rok konce manželství nejvýš 2080\./);
  assert.equal(zkontroluj({ ...zadani(), rokKonce: 2080 }, pravidla).chyby.konec, undefined);
  assert.equal(zkontroluj({ ...zadani(), rokKonce: 2010 }, pravidla).chyby.konec, undefined);
});
