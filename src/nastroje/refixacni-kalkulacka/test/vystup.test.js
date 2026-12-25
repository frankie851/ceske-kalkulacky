// Refixační kalkulačka – kontrola vstupů, texty a vypnutý blok pro nabídky.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { vychoziTexty, zkontroluj, vystup, doba, roky, rozdil, budouciKonec, kontrolaSplatky, POLE } from '../vystup.js';

const cti = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const pravidla = JSON.parse(cti('../rules.json'));
const sazby = JSON.parse(cti('../sazby.json'));
const m = (t) => t.replace(/\u00a0/g, ' ');
const stav = { dnes: '2026-12-25', zustatekRucne: false };
const kontrola = (zmena = {}, s = stav) => zkontroluj({ ...vychoziTexty({ pravidla, sazby }), ...zmena }, s, pravidla);

test('výchozí zadání je platné a předvyplní průměry a scénáře z dat', () => {
  const { vstup, chyby, chybyFixaci } = kontrola();
  assert.deepEqual([chyby, chybyFixaci], [{}, {}]);
  assert.equal(vstup.fixaceLet, 5);
  assert.equal(vstup.sazby.stredni, vstup.sazbyFixaci[5]);
  assert.ok(Math.abs(vstup.sazby.vyssi - vstup.sazby.nizsi - 2 * sazby.rozpetiBodu) < 1e-9);
});

test('chybná pole: prázdné, text, záporné, nula, desetinné roky', () => {
  const chyba = (z) => Object.keys(kontrola(z).chyby);
  assert.deepEqual(chyba({ zustatek: '' }), [POLE.zustatek.id]);
  assert.deepEqual(chyba({ zustatek: '0' }), [POLE.zustatek.id]);
  assert.deepEqual(chyba({ sazba: 'abc' }), [POLE.sazba.id]);
  assert.deepEqual(chyba({ sazba: '-1' }), [POLE.sazba.id]);
  assert.deepEqual(chyba({ sazba: '45' }), [POLE.sazba.id]);
  assert.deepEqual(chyba({ zbyvaLet: '2,5' }), [POLE.zbyvaLet.id]);
  assert.deepEqual(chyba({ zbyvaMesicu: '12' }), [POLE.zbyvaMesicu.id]);
  assert.deepEqual(chyba({ zbyvaLet: '0', zbyvaMesicu: '' }), [POLE.zbyvaLet.id]);
  assert.deepEqual(chyba({ sazba: '0' }), [], 'nulová sazba je v pořádku');
});

test('konec fixace: chybí, už proběhl, nebo je až po doplacení úvěru', () => {
  assert.match(kontrola({ konecFixace: '' }).chyby['rk-konec'], /Vyplň/);
  assert.match(kontrola({ konecFixace: '2026-12-24' }).chyby['rk-konec'], /už proběhlo/);
  assert.match(kontrola({ zbyvaLet: '0', zbyvaMesicu: '6' }).chyby['rk-konec'], /splacený dřív/);
  assert.deepEqual(kontrola({ konecFixace: '2026-12-25' }).chyby, {}, 'dnešek je v pořádku');
});

test('mimořádná splátka: víc než zůstatek ke konci fixace nejde, celý zůstatek ano', () => {
  const s = { ...stav, zustatekRucne: true };
  assert.ok(kontrola({ zustatekKonec: '100 000', mimoradna: '100 001' }, s).chyby[POLE.mimoradna.id]);
  const { vstup, chyby } = kontrola({ zustatekKonec: '100 000', mimoradna: '100 000' }, s);
  assert.deepEqual(chyby, {});
  assert.match(m(vystup(vstup, { pravidla }).mimoradna.uvod), /zaplatí celý zůstatek/);
  // Dopočtený zůstatek má haléře, na obrazovce je zaokrouhlený: opsané číslo musí projít
  const konec = kontrola().konec;
  assert.deepEqual(kontrola({ mimoradna: String(Math.round(konec.zustatek)) }).chyby, {});
});

test('chyba v tabulce fixací nezruší celý výsledek', () => {
  const { vstup, chyby, chybyFixaci } = kontrola({ 'fix-7': 'x' });
  assert.deepEqual(chyby, {});
  assert.deepEqual(Object.keys(chybyFixaci), ['rk-fix-7']);
  assert.equal(vystup(vstup, { pravidla }).fixace.find((f) => f.roky === 7).splatka, '–');
});

test('texty: skloňování, znaménka, kontrola splátky', () => {
  assert.deepEqual([1, 2, 5, 12, 13, 26, 60].map((n) => m(doba(n))), ['1 měsíc', '2 měsíce', '5 měsíců', '1 rok', '1 rok a 1 měsíc', '2 roky a 2 měsíce', '5 let']);
  assert.equal(m(roky(10)), '10 let');
  assert.deepEqual([rozdil(1234), rozdil(-5), rozdil(0)].map(m), ['+1 234 Kč', '−5 Kč', '0 Kč']);
  assert.equal(kontrolaSplatky(null), '');
  assert.match(kontrolaSplatky({ zadana: 11000, dopoctena: 10000, rozdil: 1000, sedi: false }), /Zkontroluj zůstatek/);
});

test('nižší nová sazba: splátka klesne a text to řekne', () => {
  const { vstup } = kontrola({ sazba: '7' });
  assert.match(m(vystup(vstup, { pravidla }).vysledek.popis), /^o [\d ]+ Kč měsíčně míň než dnes$/);
});

test('ukázkový konec fixace se po uplynutí posune o celé roky', () => {
  assert.equal(budouciKonec('2027-11-30', '2026-12-25'), '2027-11-30');
  assert.equal(budouciKonec('2027-11-30', '2029-01-01'), '2029-11-30');
});

test('blok „Chci porovnat nabídky“ je vypnutý a šablona ho kreslí jen při zapnutí', () => {
  assert.equal(pravidla.blokPorovnatNabidky.zapnuto, false);
  assert.match(cti('../index.njk'), /\{%- if nabidky\.zapnuto %\}\s*<section[^>]*data-blok-nabidky>/);
});

test('sazby a lhůty nejsou zapsané v kódu, jen v datech', () => {
  for (const f of ['../calc.js', '../vystup.js', '../ui.js', '../kalendar.js']) {
    const kod = cti(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const s of sazby.skupiny) assert.ok(!kod.includes(String(s.sazba)), `${f} obsahuje sazbu ${s.sazba}`);
    assert.doesNotMatch(kod, /0\.25|2027-0[25]-01/);
  }
});
