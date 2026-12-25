// Refixační kalkulačka – termíny ze zákona a soubor .ics (test ho načte zpět vlastním čtením podle RFC 5545).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { terminy } from '../calc.js';
import { popisTerminu, udalosti, zkontrolujSdeleni } from '../vystup.js';
import { vytvorIcs } from '../kalendar.js';

const pravidla = JSON.parse(readFileSync(new URL('../rules.json', import.meta.url), 'utf8'));

/** Přečte .ics zpět: ověří konce řádků, délku a vnoření bloků, vrátí události s vlastnostmi. */
function nactiIcs(ics) {
  assert.ok(ics.endsWith('\r\n'));
  assert.ok(!/(^|[^\r])\n/.test(ics), 'každý řádek končí CRLF');
  const syrove = ics.slice(0, -2).split('\r\n');
  for (const r of syrove) assert.ok(Buffer.byteLength(r, 'utf8') <= 75, `řádek delší než 75 oktetů: ${r}`);
  const radky = ics.slice(0, -2).replace(/\r\n[ \t]/g, '').split('\r\n');
  const zasobnik = [];
  const kalendar = { vlastnosti: {}, udalosti: [] };
  for (const r of radky) {
    const m = /^([A-Z-]+)((?:;[A-Z-]+=[^:;]+)*):(.*)$/s.exec(r);
    assert.ok(m, `neplatný řádek: ${r}`);
    const [, jmeno, parametry, hodnota] = m;
    if (jmeno === 'BEGIN') {
      zasobnik.push(hodnota);
      if (hodnota === 'VEVENT') kalendar.udalosti.push({ alarmy: [] });
      if (hodnota === 'VALARM') kalendar.udalosti.at(-1).alarmy.push({});
      continue;
    }
    if (jmeno === 'END') { assert.equal(zasobnik.pop(), hodnota); continue; }
    const cil = { VCALENDAR: () => kalendar.vlastnosti, VEVENT: () => kalendar.udalosti.at(-1), VALARM: () => kalendar.udalosti.at(-1).alarmy.at(-1) }[zasobnik.at(-1)]();
    assert.ok(!(jmeno in cil), `${jmeno} je v bloku dvakrát`);
    cil[jmeno] = hodnota.replace(/\\([\\;,nN])/g, (_, z) => (/n/i.test(z) ? '\n' : z));
    if (parametry) cil[`${jmeno}|parametry`] = parametry.slice(1);
  }
  assert.deepEqual(zasobnik, []);
  return kalendar;
}

describe('termíny', () => {
  test('bez známého sdělení: poslední zákonný den a 3 měsíce od něj', () => {
    const t = terminy('2027-11-30', null, pravidla);
    assert.deepEqual([t.sdeleniDo, t.bezPoplatkuOd, t.bezPoplatkuDo], ['2027-08-30', '2027-08-30', '2027-11-30']);
  });

  test('sdělení dřív: bezplatné období skončí před koncem fixace', () => {
    const t = popisTerminu('2027-11-30', '2027-06-15', pravidla, '2027-01-01');
    assert.deepEqual([t.sdeleniDo, t.bezPoplatkuOd, t.bezPoplatkuDo, t.pozde], ['2027-08-30', '2027-06-15', '2027-09-15', false]);
    const p = t.poznamky.join(' ').replace(/\u00a0/g, ' ');
    assert.match(p, /skončí 15\. 9\. 2027, tedy před koncem fixace 30\. 11\. 2027/);
    assert.match(p, /Ke dni konce fixace jde splatit znovu bez poplatku/);
  });

  test('konec fixace je vždy samostatný termín bez poplatku, i když tříměsíční období skončilo dřív (R-01)', () => {
    for (const [konec, sdeleno] of [['2027-11-30', null], ['2027-11-30', '2027-06-01'], ['2027-05-31', null], ['2027-11-30', '2027-10-10']]) {
      const t = popisTerminu(konec, sdeleno, pravidla, '2027-01-01');
      const x = t.polozky.find((p) => p.id === 'konec');
      assert.equal(x.datum, konec);
      assert.match(x.nazev, /bez poplatku/);
      assert.match(x.url, /#p117-5$/);
      assert.doesNotMatch(JSON.stringify(t), /[Pp]oslední den pro splacení|musí být splacení/);
      assert.deepEqual(t.polozky.map((p) => p.datum), t.polozky.map((p) => p.datum).sort(), 'termíny jdou podle data');
    }
  });

  test('konec měsíce bez známého sdělení: období skončí pár dní před koncem fixace a stránka to vysvětlí (R-01)', () => {
    const t = popisTerminu('2027-05-31', null, pravidla, '2027-01-01');
    assert.equal(t.bezPoplatkuDo, '2027-05-28');
    assert.equal(t.poznamky.length, 1);
    assert.match(t.poznamky[0], /Mezi těmito dny smí banka chtít poplatek.*Ke dni konce fixace jde splatit znovu bez poplatku/);
    assert.deepEqual(popisTerminu('2027-11-30', null, pravidla, '2027-01-01').poznamky, [], 'období končí s fixací, není co vysvětlovat');
  });

  test('konec měsíce, tři měsíce od sdělení končí přesně s fixací: sporné, ne pozdě (R-02)', () => {
    // 31. 8. + 3 měsíce = 30. 11. (listopad nemá 31 dní); 31. 1. → 30. 4.; 29. a 30. 11. → 28. 2.
    for (const [konec, sdeleno] of [['2027-11-30', '2027-08-31'], ['2028-04-30', '2028-01-31'], ['2027-02-28', '2026-11-29'], ['2027-02-28', '2026-11-30']]) {
      const t = popisTerminu(konec, sdeleno, pravidla, '2026-11-01');
      assert.deepEqual([t.pozde, t.sporne, t.novaSazbaOd, t.bezPoplatkuDo], [false, true, null, konec], `${konec}, sdělení ${sdeleno}`);
      const p = t.poznamky.join(' ');
      assert.match(p, /Není jednoznačné/);
      assert.doesNotMatch(p, /repo sazbou|po zákonné lhůtě/);
    }
  });

  test('hranice lhůty: poslední den je včas, den po ní pozdě (R-02)', () => {
    const stav = (konec, s) => { const t = terminy(konec, s, pravidla); return [t.pozde, t.sporne]; };
    assert.deepEqual(stav('2027-11-15', '2027-08-15'), [false, false]);
    assert.deepEqual(stav('2027-11-15', '2027-08-16'), [true, false]);
    assert.deepEqual(stav('2027-11-30', '2027-08-30'), [false, false]);
    assert.deepEqual(stav('2027-11-30', '2027-09-01'), [true, false]);
  });

  test('sdělení až po konci fixace: období začne sdělením a nová sazba po dalších 3 měsících (R-03)', () => {
    const t = popisTerminu('2027-11-30', '2027-12-10', pravidla, '2027-01-01');
    assert.deepEqual([t.pozde, t.bezPoplatkuOd, t.bezPoplatkuDo, t.novaSazbaOd], [true, '2027-12-10', '2028-03-10', '2028-03-10']);
    assert.deepEqual(t.polozky.map((p) => p.id), ['sdeleni', 'konec', 'od', 'do']);
    assert.match(t.poznamky.join(' ').replace(/\u00a0/g, ' '), /po uplynutí 3 měsíců od sdělení, tedy po 10\. 3\. 2028/);
  });

  test('sdělení pozdě: podle novely č. 217/2026 Sb. platí nová sazba až 3 měsíce po sdělení', () => {
    const t = terminy('2027-11-30', '2027-10-10', pravidla);
    assert.equal(t.pozde, true);
    assert.equal(t.novaSazbaOd, '2028-01-10');
    assert.equal(t.bezPoplatkuDo, '2028-01-10');
  });

  test('pozdní sdělení u fixace, která končí do 1. 5. 2027 včetně: novela se nepoužije (přechodné ustanovení)', () => {
    assert.equal(terminy('2027-05-01', '2027-03-01', pravidla).novaSazbaOd, null);
    assert.equal(terminy('2027-05-02', '2027-03-01', pravidla).novaSazbaOd, '2027-06-01');
  });

  test('den sdělení mimo rozumné rozmezí je chyba, prázdný ne', () => {
    assert.deepEqual(zkontrolujSdeleni('', '2027-11-30', pravidla), { hodnota: null });
    assert.equal(zkontrolujSdeleni('2027-09-01', '2027-11-30', pravidla).hodnota, '2027-09-01');
    assert.ok(zkontrolujSdeleni('2020-01-01', '2027-11-30', pravidla).chyba);
    assert.ok(zkontrolujSdeleni('2029-01-01', '2027-11-30', pravidla).chyba);
  });

  test('každý termín má odkaz na ustanovení zákona a texty nic nedoporučují', () => {
    for (const s of [null, '2027-06-15', '2027-10-10']) {
      const t = popisTerminu('2027-11-30', s, pravidla, '2027-01-01');
      assert.equal(t.polozky.length, 4);
      for (const p of t.polozky) {
        assert.match(p.url, /^https:\/\/www\.zakonyprolidi\.cz\/cs\/2016-257#p(102-3|117-3-d|117-5)$/);
        assert.match(p.ustanoveni, /^§ \d+ odst\. \d/);
        assert.doesNotMatch(`${p.nazev} ${p.popis}`, /doporuč|měl[ai]? bys|vyplatí se/i);
      }
    }
  });
});

describe('soubor .ics se dá načíst zpět', () => {
  // konec fixace → dny událostí, spočítáno ručně z kalendáře. Termíny na stejný den tvoří jednu událost.
  const pripady = {
    '2027-10-15 běžný den': ['2027-10-15', ['20270715', '20271015']],
    '2027-05-31 konec měsíce': ['2027-05-31', ['20270228', '20270528', '20270531']],
    '2028-05-31 přestupný rok': ['2028-05-31', ['20280229', '20280529', '20280531']],
    '2028-02-29 konec v přestupný den': ['2028-02-29', ['20271129', '20280229']],
  };
  const dalsi = { 20270715: '20270716', 20271015: '20271016', 20270228: '20270301', 20270528: '20270529', 20270531: '20270601', 20280531: '20280601', 20280229: '20280301', 20280529: '20280530', 20271129: '20271130' };

  for (const [nazev, [konec, data]] of Object.entries(pripady)) {
    test(nazev, () => {
      const t = popisTerminu(konec, null, pravidla, '2026-12-25');
      const kal = nactiIcs(vytvorIcs(udalosti(t), pravidla.kalendar, { ted: new Date('2026-12-25T10:00:00Z') }));
      assert.equal(kal.vlastnosti.VERSION, '2.0');
      assert.ok(kal.vlastnosti.PRODID);
      assert.deepEqual(kal.udalosti.map((u) => u.DTSTART), data);
      kal.udalosti.forEach((u, i) => {
        assert.equal(u['DTSTART|parametry'], 'VALUE=DATE');
        assert.equal(u.DTEND, dalsi[data[i]], 'DTEND celodenní události je den po ní');
        assert.equal(u.DTSTAMP, '20261225T100000Z');
        assert.ok(u.SUMMARY.startsWith('Hypotéka: '));
        for (const p of t.polozky.filter((x) => x.datum.replaceAll('-', '') === data[i])) {
          assert.ok(u.DESCRIPTION.includes(p.popis), 'popis přežije escapování i dělení řádků');
          assert.ok(u.DESCRIPTION.includes(`Zdroj: ${p.url}`));
          assert.ok(u.SUMMARY.includes(p.nazev.slice(1)));
        }
        assert.match(u.URL, /^https:/);
        assert.deepEqual(u.alarmy.map((a) => a.TRIGGER), ['-P6DT15H', 'PT9H']);
      });
      assert.equal(new Set(kal.udalosti.map((u) => u.UID)).size, data.length, 'UID jsou různá');
    });
  }

  test('proběhlé termíny v souboru nejsou', () => {
    const t = popisTerminu('2027-11-30', null, pravidla, '2027-09-01');
    assert.deepEqual(udalosti(t).map((u) => u.id), ['do-konec']);
    assert.deepEqual(t.polozky.map((p) => p.probehlo), [true, true, false, false]);
  });

  test('když banka sazbu už sdělila, její lhůta v souboru není', () => {
    const t = popisTerminu('2027-11-30', '2027-06-01', pravidla, '2027-06-05');
    assert.deepEqual(udalosti(t).map((u) => [u.id, u.datum]), [['do', '2027-09-01'], ['konec', '2027-11-30']]);
  });
});
