import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pocetNastroju, hlaskaFiltru, skryjProsleTerminy } from '../../src/js/prehled.js';
import { hodnotaDoPole, hodnotaProPosuvnik } from '../../src/js/posuvnik.js';

test('pocetNastroju: skloňování', () => {
  assert.equal(pocetNastroju(1), '1 nástroj');
  assert.equal(pocetNastroju(2), '2 nástroje');
  assert.equal(pocetNastroju(4), '4 nástroje');
  assert.equal(pocetNastroju(5), '5 nástrojů');
  assert.equal(pocetNastroju(16), '16 nástrojů');
  assert.equal(pocetNastroju(0), '0 nástrojů');
});

test('hlaskaFiltru: výchozí stav, téma, hledání a prázdný výsledek', () => {
  assert.equal(hlaskaFiltru({ pocet: 16, celkem: 16 }), '16 nástrojů podle českých pravidel.');
  assert.equal(hlaskaFiltru({ pocet: 5, celkem: 16, tema: 'Peníze a investice' }), 'Peníze a investice: 5 nástrojů.');
  assert.equal(hlaskaFiltru({ pocet: 2, celkem: 16, dotaz: 'penzijko' }), 'Hledání „penzijko“: 2 nástroje.');
  assert.equal(hlaskaFiltru({ pocet: 1, celkem: 16, dotaz: 'eet', tema: 'Daně a podnikání' }), 'Hledání „eet“ v tématu Daně a podnikání: 1 nástroj.');
  assert.match(hlaskaFiltru({ pocet: 0, celkem: 16, dotaz: 'xyz' }), /^Pro „xyz“ jsme nic nenašli\. Zkus jiné slovo/);
  assert.match(hlaskaFiltru({ pocet: 0, celkem: 16, dotaz: 'xyz', tema: 'Dluhy' }), /v tématu Dluhy nic nenašli.*nebo téma Vše\.$/);
  assert.equal(hlaskaFiltru({ pocet: 0, celkem: 16, tema: 'Dluhy' }), 'V tématu Dluhy zatím žádný nástroj není.');
});

test('skryjProsleTerminy: proběhlé karty skryje, bez zbylých skryje celý blok', () => {
  const karta = (termin) => ({ dataset: { termin }, hidden: false });
  const blok = (karty) => ({ hidden: false, querySelectorAll: () => karty });
  const karty = [karta('2026-12-31'), karta('2027-01-11')];
  const b = blok(karty);
  skryjProsleTerminy(b, '2027-01-01');
  assert.deepEqual(karty.map((k) => k.hidden), [true, false]);
  assert.equal(b.hidden, false);
  skryjProsleTerminy(b, '2026-12-31');
  assert.deepEqual(karty.map((k) => k.hidden), [false, false], 'termín platí ještě v den termínu');
  skryjProsleTerminy(b, '2027-03-01');
  assert.equal(b.hidden, true);
  assert.doesNotThrow(() => skryjProsleTerminy(null, '2027-01-01'));
});

test('posuvník: zápis do pole a hodnota z pole', () => {
  assert.equal(hodnotaDoPole(1700), '1 700');
  assert.equal(hodnotaDoPole('48000'), '48 000');
  assert.equal(hodnotaDoPole(0), '0');
  assert.equal(hodnotaDoPole(2.5), '2,5');
  assert.equal(hodnotaProPosuvnik('3 000', 0, 5000), 3000);
  assert.equal(hodnotaProPosuvnik('9 000', 0, 5000), 5000, 'mimo rozsah stojí na kraji');
  assert.equal(hodnotaProPosuvnik('17', 18, 75), 18);
  assert.equal(hodnotaProPosuvnik('', 0, 5000), null);
  assert.equal(hodnotaProPosuvnik('abc', 0, 5000), null);
});
