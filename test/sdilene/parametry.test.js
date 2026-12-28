// Společné parametry (src/_data/parametry.json): úplnost a shoda se staršími nástroji,
// které mají stejná čísla ještě ve svých rules.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nactiParametry, doplnParametry } from '../../src/_lib/parametry.js';
import { nactiNastroje } from '../../src/_lib/nastroje.js';
import { STAVY_PREDPISU } from '../../src/nastroje/co-se-mi-meni-2027/vyber.js';

const cti = (cesta) => JSON.parse(readFileSync(new URL(`../../src/${cesta}`, import.meta.url)));
const data = cti('_data/parametry.json');
const { roky } = nactiParametry(['2026', '2027']);

test('každý rok má stejné parametry a každý parametr popis, zdroj, stav a účinnost', () => {
  const klice = Object.keys(data.roky['2026']);
  for (const [rok, sada] of Object.entries(data.roky)) {
    assert.deepEqual(Object.keys(sada), klice, rok);
    for (const [k, p] of Object.entries(sada)) {
      assert.ok(p.hodnota !== undefined && p.popis, `${rok}.${k}`);
      assert.ok(data.zdroje[p.zdroj]?.url.startsWith('https://e-sbirka.gov.cz/'), `${rok}.${k}: zdroj`);
      assert.ok(STAVY_PREDPISU[p.stavPredpisu], `${rok}.${k}: stavPredpisu`);
      assert.ok(p.ucinnost <= `${rok}-12-31`, `${rok}.${k}: ucinnost`);
    }
  }
});

test('hodnoty roku 2027 sedí se Slevami 2027, OSVČ 2027 a Rodičovskou', () => {
  const p = roky['2027'];
  const slevy = cti('nastroje/slevy-2027/rules.json');
  assert.equal(slevy.minimalniMzda.mesicne, p.minimalniMzda);
  assert.equal(slevy.sazbaDane.hraniceZvysene, p.prumernaMzda * p.zvysenaDanRocneNasobek);
  assert.equal(slevy.slevy.poplatnik.rocne, p.slevaPoplatnik);
  assert.equal(slevy.slevy.student.rocne, p.slevaStudent);
  assert.equal(slevy.priznani.limitPrijmu, p.priznaniPrijmy);
  assert.equal(slevy.priznani.limitOstatnichPrijmuZamestnance, p.priznaniJinePrijmy);
  assert.equal(slevy.priznani.limitMaleDppMesicne, p.dppHranice);
  assert.equal(slevy.priznani.limitMalyRozsahMesicne, p.dpcHranice);
  assert.equal(cti('nastroje/mam-eet/rules.json').osvc2027.averageWage.monthly, p.prumernaMzda);
  const mzda = cti('nastroje/rodicovska/rules.json').cistaMzda;
  assert.equal(mzda['2027'].prumernaMzda.castka, p.prumernaMzda);
  assert.equal(mzda['2026'].prumernaMzda.castka, roky['2026'].prumernaMzda);
});

test('parametry se do pravidel doplní jen nástroji, který si o ně řekne', () => {
  const nastroje = nactiNastroje();
  assert.equal(nastroje.find((n) => n.id === 'dohodar-2027').pravidla.parametry.roky['2027'].dppHranice, 12500);
  const puvodni = { rok: 2027 };
  assert.equal(doplnParametry(puvodni), puvodni);
  assert.throws(() => nactiParametry(['1999']), /1999/);
});
