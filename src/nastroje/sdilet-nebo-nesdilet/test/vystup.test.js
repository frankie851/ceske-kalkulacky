// Sdílet, nebo nesdílet? – kontrola zadání a texty výsledku. Hlídá hlavně to, že nástroj neradí.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { zkontroluj, modelSdileni, vysledekHtml, shrnuti, vysvetleni, popisSdileni, napovedaOdchodu } from '../vystup.js';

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
  assert.equal(shrnuti(m), 'Se sdílením dostane první z manželů o 2\u00a0005\u00a0Kč měsíčně méně a druhý z manželů o 2\u00a0004\u00a0Kč měsíčně více. Domácnost dohromady dostane o 1\u00a0Kč měsíčně méně.');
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
    for (const veta of [shrnuti(m), ...vysvetleni(m), ...popisSdileni(m)]) assert.doesNotMatch(veta, RADY);
  }
  for (const p of pravidla.sdileni.pravidla) assert.doesNotMatch(p.text, RADY, p.id);
});

test('shrnutí: jména, stejné výdělky a žádný sdílený rok', () => {
  const pj = modelSdileni(zadani({ a: { jmeno: 'Petr' }, b: { jmeno: ' Jana ' } }), pravidla);
  assert.match(shrnuti(pj), /^Se sdílením dostane Petr o 2\u00a0005\u00a0Kč měsíčně méně a Jana o 2\u00a0004\u00a0Kč měsíčně více\./);
  const stejne = modelSdileni(zadani({ a: { rokNarozeni: 1972, sloupec: 'muz', rokPriznani: 2038, rokOd: 1991, mzda: 34000 } }), pravidla);
  assert.equal(shrnuti(stejne), 'Sdílení v tomhle zadání důchody nemění.');
  const pozde = modelSdileni(zadani({ rokSnatku: 2036 }), pravidla);
  assert.equal(shrnuti(pozde), 'Sdílení v tomhle zadání důchody nemění.');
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
  assert.deepEqual(nejasna, ['pece', 'umrti-pred', 'partneri']);
});

test('upozornění: hrubý odhad, málo let pojištění a rok odchodu mimo důchodový věk', () => {
  const t = text(vysledekHtml(modelSdileni(zadani({ a: { rokPriznani: 2031 }, b: { rokOd: 2010 } }), pravidla), pravidla, { sprite: 's' }));
  assert.match(t, /Tohle je hrubý odhad/);
  assert.match(t, /První z manželů: zadaný rok odchodu 2031 nesedí s důchodovým věkem/);
  assert.match(t, /Druhý z manželů: doba pojištění 28 let na řádný důchod nestačí/);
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
