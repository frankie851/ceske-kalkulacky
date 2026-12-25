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
    assert.match(t.poznamky.join(' '), /skončí 15\.\u00a09\.\u00a02027, tedy před koncem fixace/);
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
      assert.equal(t.polozky.length, 3);
      for (const p of t.polozky) {
        assert.match(p.url, /^https:\/\/www\.zakonyprolidi\.cz\/cs\/2016-257#p(102-3|117-3-d)$/);
        assert.match(p.ustanoveni, /^§ \d+ odst\. \d/);
        assert.doesNotMatch(`${p.nazev} ${p.popis}`, /doporuč|měl[ai]? bys|vyplatí se/i);
      }
    }
  });
});

describe('soubor .ics se dá načíst zpět', () => {
  // konec fixace → [sdělení, začátek, konec období], spočítáno ručně z kalendáře
  const pripady = {
    '2027-10-15 běžný den': ['2027-10-15', ['20270715', '20270715', '20271015']],
    '2027-05-31 konec měsíce': ['2027-05-31', ['20270228', '20270228', '20270528']],
    '2028-05-31 přestupný rok': ['2028-05-31', ['20280229', '20280229', '20280529']],
    '2028-02-29 konec v přestupný den': ['2028-02-29', ['20271129', '20271129', '20280229']],
  };
  const dalsi = { 20270715: '20270716', 20271015: '20271016', 20270228: '20270301', 20270528: '20270529', 20280229: '20280301', 20280529: '20280530', 20271129: '20271130' };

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
        assert.ok(u.DESCRIPTION.includes(t.polozky[i].popis), 'popis přežije escapování i dělení řádků');
        assert.equal(u.URL, t.polozky[i].url);
        assert.deepEqual(u.alarmy.map((a) => a.TRIGGER), ['-P6DT15H', 'PT9H']);
      });
      assert.equal(new Set(kal.udalosti.map((u) => u.UID)).size, 3, 'UID jsou různá');
    });
  }

  test('proběhlé termíny v souboru nejsou', () => {
    const t = popisTerminu('2027-11-30', null, pravidla, '2027-09-01');
    assert.deepEqual(udalosti(t).map((u) => u.id), ['do']);
    assert.deepEqual(t.polozky.map((p) => p.probehlo), [true, true, false]);
  });
});
