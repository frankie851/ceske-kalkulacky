// Co se mi mění v roce 2027 – výběr změn pro typické lidi, řazení, štítky a kontrola datového souboru.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { nactiParametry } from '../../../_lib/parametry.js';
import { nactiNastroje } from '../../../_lib/nastroje.js';
import { doplnStavZakona, stavZeZaznamu, zbytkyNavrhu } from '../../../_lib/zmeny.js';
import { cislo } from '../../../js/format.js';
import { STAVY_PREDPISU, dnesIso, doplnujiciOtazky, stitekZmeny, vyberZmeny } from '../vyber.js';

const surova = JSON.parse(fs.readFileSync(new URL('../rules.json', import.meta.url), 'utf8'));
const pravidla = doplnStavZakona(surova);
const zaznamy = JSON.parse(fs.readFileSync(new URL('../../../_data/zmeny2027.json', import.meta.url), 'utf8'));
const vyber = (odpovedi) => vyberZmeny(odpovedi, pravidla).map((z) => z.id);
const otazky = (...skupiny) => doplnujiciOtazky(skupiny, pravidla).map((o) => o.id);

/** Celý očekávaný seznam (na pořadí nezáleží, to má vlastní test). */
const presne = (odpovedi, cekam) => assert.deepEqual(vyber(odpovedi).sort(), [...cekam].sort());

describe('profily', () => {
  test('student na DPP', () => {
    presne({ skupiny: ['student', 'dohoda'] },
      ['sleva-student', 'dohody-limity', 'minimalni-mzda', 'srazkova-dan-konec', 'priznani-limity', 'transparentni-odmenovani']);
  });
  test('OSVČ na paušální dani (1. pásmo) s hotovostí', () => {
    presne({ skupiny: ['osvc-hlavni'], pausal: 'pasmo1', platby: 'ano' }, ['eet-2', 'eet-off', 'pausalni-dan']);
  });
  test('OSVČ bez paušální daně a bez plateb na místě', () => {
    presne({ skupiny: ['osvc-hlavni'], pausal: 'ne', platby: 'ne' }, ['osvc-zalohy']);
  });
  test('zaměstnanec s dítětem ve školce', () => {
    presne({ skupiny: ['zamestnanec', 'rodic-skolka'] },
      ['skolkovne', 'minimalni-mzda', 'rodicovsky-prispevek', 'benefity', 'priznani-limity', 'transparentni-odmenovani', 'home-office', 'cestovni-nahrady']);
  });
  test('vedlejší podnikání při zaměstnání, platby na místě, bez paušální daně', () => {
    const v = vyber({ skupiny: ['zamestnanec', 'osvc-vedlejsi'], pausal: 'ne', platby: 'ano' });
    for (const id of ['eet-2', 'sleva-evidence', 'vedlejsi-rozhodna', 'priznani-limity']) assert.ok(v.includes(id), id);
    for (const id of ['osvc-zalohy', 'pausalni-dan', 'eet-off']) assert.ok(!v.includes(id), id);
  });
  test('e-shop bez plateb na místě nedostane EET', () => {
    presne({ skupiny: ['eshop'], platby: 'ne' }, ['tlacitko-odstoupeni', 'oprava-tri-roky', 'info-zaruky-eko']);
  });
  test('restaurace dostane EET i bez doplňující otázky', () => {
    presne({ skupiny: ['restaurace'] }, ['eet-2', 'spropitne']);
  });
  test('kdo důchod pobírá, dostane jiné změny než ten, kdo se na něj chystá', () => {
    presne({ skupiny: ['duchodce'], duchod: 'pobiram' }, ['duchody-valorizace', 'priznani-limity']);
    presne({ skupiny: ['duchodce'], duchod: 'chystam' }, ['duchody-nove', 'duchody-manzele', 'duchody-pece', 'priznani-limity']);
  });
  test('kryptoměny', () => presne({ skupiny: ['krypto'] }, ['dac8', 'priznani-limity']));
  test('druhé a třetí pásmo paušální daně nedostane změny 1. pásma', () => {
    presne({ skupiny: ['osvc-hlavni'], pausal: 'pasmo23', platby: 'ne' }, []);
  });
});

describe('otázky', () => {
  test('doplňující otázky jen tam, kde mění výsledek', () => {
    assert.deepEqual(otazky('zamestnanec', 'student'), []);
    assert.deepEqual(otazky('osvc-hlavni'), ['pausal', 'platby']);
    assert.deepEqual(otazky('osvc-hlavni', 'restaurace'), ['pausal']);
    assert.deepEqual(otazky('duchodce'), ['duchod']);
  });
  test('nejvýš 8 obrazovek, i když člověk zaškrtne všechno', () => {
    assert.ok(1 + pravidla.otazky.length <= 8);
  });
});

test('pořadí: největší dopad první, při stejném dopadu dřívější termín', () => {
  assert.deepEqual(vyber({ skupiny: ['osvc-hlavni'], pausal: 'pasmo1', platby: 'ano' }), ['eet-off', 'pausalni-dan', 'eet-2']);
  const dopady = vyberZmeny({ skupiny: pravidla.skupiny.map((s) => s.id), pausal: 'ne', platby: 'ano', duchod: 'pobiram' }, pravidla).map((z) => z.dopad);
  assert.deepEqual(dopady, [...dopady].sort((a, b) => b - a));
});

describe('štítek podle data', () => {
  const zmena = { id: 'x', stavPredpisu: 'vyhlaseno', ucinnost: '2027-01-01' };
  const text = (z, dnes) => stitekZmeny(z, dnes).text.replace(/\u00a0/g, ' ');
  test('vyhlášená změna', () => {
    assert.equal(text(zmena, '2026-12-31'), 'Platí od 1. 1. 2027');
    assert.equal(text(zmena, '2027-01-01'), 'Platí');
  });
  test('nevyhlášená změna ukazuje svůj stav i po plánovaném datu', () => {
    assert.equal(text({ ...zmena, stavPredpisu: 'schvaleno' }, '2027-05-01'), 'Schváleno, čeká na vyhlášení');
    assert.equal(text({ ...zmena, stavPredpisu: 'v-procesu', ucinnost: null }, '2027-05-01'), 'V legislativním procesu');
  });
  test('neznámý stav je chyba', () => assert.throws(() => stitekZmeny({ ...zmena, stavPredpisu: 'asi' }, '2027-01-01')));
  test('dnešní datum se bere podle místního času', () => {
    assert.equal(dnesIso(new Date(2027, 0, 1, 0, 5)), '2027-01-01');
  });
});

describe('datový soubor', () => {
  const skupiny = new Set(pravidla.skupiny.map((s) => s.id));
  test('aspoň 15 změn, každá má všechna pole', () => {
    assert.ok(pravidla.zmeny.length >= 15);
    assert.equal(new Set(pravidla.zmeny.map((z) => z.id)).size, pravidla.zmeny.length);
    const nastroje = new Set(nactiNastroje().flatMap((n) => [n.id, ...(n.zalozky ?? []).map((z) => z.id)]));
    for (const z of pravidla.zmeny) {
      for (const pole of ['nazev', 'proMe', 'pred', 'po']) assert.ok(z[pole]?.length > 2, `${z.id}: chybí ${pole}`);
      assert.ok(STAVY_PREDPISU[z.stavPredpisu], `${z.id}: stavPredpisu`);
      if (z.stavPredpisu === 'vyhlaseno') assert.match(z.ucinnost ?? '', /^\d{4}-\d{2}-\d{2}$/, `${z.id}: vyhlášená změna musí mít datum účinnosti`);
      assert.match(z.zdroj.url, /^https:\/\/(e-sbirka\.gov\.cz|(www\.)?cssz\.gov\.cz|(www\.)?financnisprava\.gov\.cz|eet\.gov\.cz|(www\.)?mpsv\.gov\.cz|www\.psp\.cz)\//, `${z.id}: primární zdroj`);
      assert.ok([1, 2, 3].includes(z.dopad), `${z.id}: dopad`);
      assert.ok(z.skupiny.length && z.skupiny.every((s) => skupiny.has(s)), `${z.id}: skupiny`);
      if (z.nastroj) assert.ok(nastroje.has(z.nastroj), `${z.id}: nástroj ${z.nastroj} neexistuje`);
      for (const [id, hodnoty] of Object.entries(z.jenKdyz ?? {})) {
        const o = pravidla.otazky.find((x) => x.id === id);
        assert.ok(o && hodnoty.every((h) => o.moznosti.some((m) => m.hodnota === h)), `${z.id}: jenKdyz ${id}`);
      }
    }
  });
  test('R-44: stav zákona k DAC8 je jen v zmeny2027.json, stejný jako v DAC8 zrcadle', () => {
    const surovy = surova.zmeny.find((z) => z.id === 'dac8');
    for (const pole of ['stavPredpisu', 'ucinnost', 'poznamka', 'zdroj', 'nastroj']) assert.ok(!(pole in surovy), `${pole} nesmí být v rules.json podruhé`);
    const zaznam = zaznamy.find((z) => z.id === 'dac8');
    const z = pravidla.zmeny.find((x) => x.id === 'dac8');
    assert.deepEqual([z.zdroj.url, z.nastroj, z.stavPredpisu === 'v-procesu'], [zaznam.zdroj.url, 'dac8-zrcadlo', zaznam.stav === 'navrh']);
    assert.ok(z.poznamka.startsWith(zaznam.kratce));
    // až bude zákon vyhlášený, změní se stav všude úpravou jednoho záznamu; bez data účinnosti se web nesestaví
    const { stavPredpisu, ucinnost } = stavZeZaznamu({ ...zaznam, stav: 'schvaleno', platnostOd: '2027-02-01' });
    assert.deepEqual([stavPredpisu, ucinnost], ['vyhlaseno', '2027-02-01']);
    assert.throws(() => stavZeZaznamu({ ...zaznam, stav: 'schvaleno', platnostOd: null, ucinnost: 'dnem po vyhlášení' }), /platnostOd/);
    assert.throws(() => doplnStavZakona(surova, []), /chybí záznam dac8/);
  });
  test('R-44: vyhlášená změna se v textech netváří jako návrh', () => {
    const vyhlasene = pravidla.zmeny.filter((z) => z.stavPredpisu === 'vyhlaseno');
    for (const z of vyhlasene) for (const pole of ['nazev', 'proMe', 'po', 'coUdelat', 'poznamka']) assert.doesNotMatch(z[pole] ?? '', /návrh/i, `${z.id}.${pole}`);
    if (vyhlasene.some((z) => z.id === 'dac8')) assert.ok(!pravidla.meta.neovereno.some((t) => t.includes('DAC8')), 'meta.neovereno pořád mluví o návrhu DAC8');
  });
  test('R-44: po vyhlášení zákona k DAC8 test vyjmenuje všechny texty, které je potřeba přepsat', async () => {
    const cti = (soubor) => JSON.parse(fs.readFileSync(new URL(`../../../../${soubor}`, import.meta.url), 'utf8'));
    const zrcadlo = cti('src/nastroje/dac8-zrcadlo/rules.json');
    const dalsi = {
      'co-se-mi-meni-2027/rules.json, karta dac8': surova.zmeny.find((z) => z.id === 'dac8'),
      'co-se-mi-meni-2027/rules.json, meta.neovereno': surova.meta.neovereno.filter((t) => t.includes('DAC8')),
      'dac8-zrcadlo/rules.json': { ...zrcadlo, meta: { neovereno: zrcadlo.meta.neovereno } },
      'dac8-zrcadlo/nastroj.json, termin': cti('src/nastroje/dac8-zrcadlo/nastroj.json').termin,
    };
    const zaznam = zaznamy.find((z) => z.id === 'dac8');
    const { default: hlidac } = await import('../../hlidac-casoveho-testu/hlidac-casoveho-testu.11tydata.js');
    const [, , burza] = hlidac.hc.rozdilyDruhu.radky.find(([co]) => co === 'Kdo to hlásí úřadu');
    assert.equal(burza.includes('(zatím návrh)'), zaznam.stav === 'navrh');
    // Až se stav změní, tady test ukáže, co ještě mluví o návrhu.
    assert.deepEqual(zbytkyNavrhu(zaznam, dalsi), []);
    if (zaznam.stav !== 'navrh') return;
    const mista = zbytkyNavrhu({ ...zaznam, stav: 'schvaleno', platnostOd: '2027-02-01' }, dalsi).map((x) => x.split(': ')[0]);
    for (const m of ['zmeny2027.json.datum', 'zmeny2027.json.text', 'zmeny2027.json.kratce', 'zmeny2027.json.zbyva', 'co-se-mi-meni-2027/rules.json, karta dac8.proMe', 'co-se-mi-meni-2027/rules.json, karta dac8.po',
      'co-se-mi-meni-2027/rules.json, karta dac8.coUdelat', 'dac8-zrcadlo/rules.json.hlaseni.stav', 'dac8-zrcadlo/rules.json.hlaseni.poznamka', 'dac8-zrcadlo/nastroj.json, termin']) assert.ok(mista.includes(m), `${m} v seznamu chybí`);
  });
  test('každá skupina dostane aspoň jednu změnu', () => {
    for (const s of skupiny) assert.ok(pravidla.zmeny.some((z) => z.skupiny.includes(s)), s);
  });
  test('částky v textech sedí se společnými parametry', () => {
    const { roky } = nactiParametry(['2026', '2027']);
    const [a, b] = [roky['2026'], roky['2027']];
    const zkontroluj = (id, pole, ...castky) => {
      const z = pravidla.zmeny.find((x) => x.id === id);
      for (const c of castky) assert.ok(z[pole].replace(/\s/g, ' ').includes(cislo(c).replace(/\s/g, ' ')), `${id}.${pole}: chybí ${c}`);
    };
    zkontroluj('dohody-limity', 'pred', a.dppHranice, a.dpcHranice);
    zkontroluj('dohody-limity', 'po', b.dppHranice, b.dpcHranice);
    zkontroluj('dohody-limity', 'proMe', b.dppHranice - 1, b.dpcHranice - 1);
    zkontroluj('minimalni-mzda', 'pred', a.minimalniMzda);
    zkontroluj('minimalni-mzda', 'po', b.minimalniMzda);
    zkontroluj('skolkovne', 'po', b.minimalniMzda);
    zkontroluj('sleva-student', 'po', b.slevaStudent, b.slevaStudent / 12);
    zkontroluj('priznani-limity', 'pred', a.priznaniPrijmy, a.priznaniJinePrijmy);
    zkontroluj('priznani-limity', 'po', b.priznaniPrijmy, b.priznaniJinePrijmy);
    // Dopočty: sociální 29,2 % z 35 % průměrné mzdy (paušální daň 1,15×), zdravotní 13,5 % z poloviny průměrné mzdy
    const soc = (p, nasobek = 1) => Math.ceil(Math.ceil(p.prumernaMzda * 0.35 * nasobek) * 0.292);
    const zdr = (p) => Math.ceil(p.prumernaMzda / 2 * p.zdravotniCelkem / 100);
    zkontroluj('osvc-zalohy', 'pred', soc(a), zdr(a));
    zkontroluj('osvc-zalohy', 'po', soc(b), zdr(b));
    zkontroluj('osvc-zalohy', 'proMe', soc(b) + zdr(b), soc(b) + zdr(b) - soc(a) - zdr(a));
    zkontroluj('pausalni-dan', 'pred', 100 + soc(a, 1.15) + zdr(a));
    zkontroluj('pausalni-dan', 'po', 100 + soc(b, 1.15) + zdr(b));
    zkontroluj('benefity', 'pred', Math.floor(a.prumernaMzda / 2));
  });
});
