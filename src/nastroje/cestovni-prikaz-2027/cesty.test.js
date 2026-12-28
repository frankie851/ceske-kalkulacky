import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ChybaSazby, ChybaVstupu,
  pravidlaProDatum, zakladniNahrada, nahradaPHM, cenaPHM,
  hodinyPoDnech, pasmo, stravneDen, spocitejCestu, souhrn, formatKc,
} from './cesty.js';

const rules = JSON.parse(readFileSync(new URL('./rules.json', import.meta.url), 'utf8'));
const r2026 = rules['2026'];
const r2027 = rules['2027'];

const hlavicka = (o = {}) => ({
  firma: 'Test s.r.o.', zamestnanec: 'Jan Novák',
  vozidlo: { spz: '1AB 2345', druh: 'osobni', palivo: 'benzin95', spotreba: 6 },
  sfera: 'soukroma', ...o,
});

// --- Povinné případy ze zadání (sazby 2026, osobní auto) ---

test('100 km × 5,90 Kč = 590 Kč základní náhrady', () => {
  assert.equal(zakladniNahrada(100, r2026.sazbaKm.osobni), 59000);
  assert.equal(formatKc(59000), '590,00 Kč');
});

test('PHM: 100 km, 6 l/100 km, benzin 95 bez dokladu (před 1. 10. 2026) → 208,20 Kč', () => {
  const cena = cenaPHM(r2026, 'benzin95', '2026-03-15');
  assert.deepEqual(cena, { cenaHal: 3470, zdroj: 'vyhlaska', od: '2026-01-01' });
  assert.equal(nahradaPHM(100, 6, cena.cenaHal), 20820);
});

test('cesta 13 hodin bez jídla, soukromá sféra → 236 Kč', () => {
  const v = spocitejCestu(hlavicka(), {
    odjezd: '2026-03-15T06:00', navrat: '2026-03-15T19:00', km: 0,
  }, rules);
  assert.equal(v.stravneHal, 23600);
});

test('cesta 20 hodin → 370 Kč', () => {
  assert.equal(stravneDen(20 * 60, 0, hlavicka(), r2026).stravneHal, 37000);
});

test('cesta 4 hodiny → 0 Kč', () => {
  assert.equal(stravneDen(4 * 60, 0, hlavicka(), r2026).stravneHal, 0);
});

test('elektromobil 100 km, 18 kWh/100 km bez dokladu → 129,60 Kč', () => {
  const cena = cenaPHM(r2026, 'elektrina', '2026-03-15');
  assert.equal(cena.cenaHal, 720);
  assert.equal(nahradaPHM(100, 18, cena.cenaHal), 12960);
});

test('cesta v roce bez vydané vyhlášky (null) → výpočet se nepustí a vysvětlí proč', () => {
  const bez2028 = { ...rules, 2028: null };
  assert.throws(() => pravidlaProDatum(bez2028, '2028-01-10'), (e) => {
    assert.ok(e instanceof ChybaSazby);
    assert.match(e.message, /2028/);
    assert.match(e.message, /vyhláška/i);
    return true;
  });
  assert.throws(() => spocitejCestu(hlavicka(), {
    odjezd: '2028-01-10T07:00', navrat: '2028-01-10T15:00', km: 100,
  }, bez2028), ChybaSazby);
});

// --- Doplňující případy ---

test('benzin 95 od 1. 10. 2026 (vyhl. 175/2026 Sb.) → 41,80 Kč/l', () => {
  assert.equal(cenaPHM(r2026, 'benzin95', '2026-09-30').cenaHal, 3470);
  assert.equal(cenaPHM(r2026, 'benzin95', '2026-10-01').cenaHal, 4180);
});

test('nafta od 1. 6. 2026 (vyhl. 78/2026 Sb.) → 44,50 Kč/l', () => {
  assert.equal(cenaPHM(r2026, 'nafta', '2026-05-31').cenaHal, 3410);
  assert.equal(cenaPHM(r2026, 'nafta', '2026-06-01').cenaHal, 4450);
});

test('cena z dokladu má přednost před vyhláškovou', () => {
  assert.deepEqual(cenaPHM(r2026, 'benzin95', '2026-03-15', 38.9), { cenaHal: 3890, zdroj: 'doklad' });
});

test('rok bez záznamu v rules.json → ChybaSazby', () => {
  assert.throws(() => pravidlaProDatum(rules, '2025-12-31'), ChybaSazby);
  assert.throws(() => pravidlaProDatum(rules, '2028-01-01'), ChybaSazby);
});

test('hranice pásem: 5:00 h → 155 Kč, 12:00 h → 155 Kč, 12:01 → 236, 18:00 → 236, 18:01 → 370, 4:59 → 0', () => {
  const h = hlavicka();
  const s = (min) => stravneDen(min, 0, h, r2026).stravneHal;
  assert.equal(s(300), 15500);
  assert.equal(s(720), 15500);
  assert.equal(s(721), 23600);
  assert.equal(s(1080), 23600);
  assert.equal(s(1081), 37000);
  assert.equal(s(299), 0);
  assert.equal(pasmo(299), -1);
});

test('krácení, soukromá sféra: 13 h + 1 oběd → 236 × 0,65 = 153,40 Kč', () => {
  assert.equal(stravneDen(13 * 60, 1, hlavicka(), r2026).stravneHal, 15340);
});

test('krácení nesmí jít pod nulu: 6 h + 2 jídla (2 × 70 %) → 0 Kč', () => {
  assert.equal(stravneDen(6 * 60, 2, hlavicka(), r2026).stravneHal, 0);
});

test('soukromá sféra: nižší krácení určené předem (např. 50 %)', () => {
  const h = hlavicka({ kraceniPct: [50, 35, 25] });
  assert.equal(stravneDen(6 * 60, 1, h, r2026).stravneHal, 7750);
});

test('soukromá sféra: krácení nad zákonné maximum se odmítne', () => {
  const h = hlavicka({ kraceniPct: [80, 35, 25] });
  assert.throws(() => stravneDen(6 * 60, 1, h, r2026), ChybaVstupu);
});

test('veřejná sféra: bez určení se použije dolní hranice, krácení je pevné', () => {
  const h = hlavicka({ sfera: 'verejna', kraceniPct: [10, 10, 10] });
  assert.equal(stravneDen(13 * 60, 0, h, r2026).stravneHal, 23600);
  assert.equal(stravneDen(13 * 60, 1, h, r2026).stravneHal, 15340);
});

test('veřejná sféra: určená částka v rozpětí, mimo rozpětí chyba', () => {
  const h = hlavicka({ sfera: 'verejna', stravneVerejna: [185, 284, 442] });
  assert.equal(stravneDen(20 * 60, 0, h, r2026).stravneHal, 44200);
  const spatne = hlavicka({ sfera: 'verejna', stravneVerejna: [200, 284, 442] });
  assert.throws(() => stravneDen(6 * 60, 0, spatne, r2026), ChybaVstupu);
});

test('hodiny po kalendářních dnech u vícedenní cesty', () => {
  assert.deepEqual(hodinyPoDnech('2026-03-15T14:00', '2026-03-17T10:30'), [
    { datum: '2026-03-15', minuty: 600 },
    { datum: '2026-03-16', minuty: 1440 },
    { datum: '2026-03-17', minuty: 630 },
  ]);
  // návrat přesně o půlnoci nevytvoří prázdný den
  assert.deepEqual(hodinyPoDnech('2026-03-15T08:00', '2026-03-16T00:00'), [
    { datum: '2026-03-15', minuty: 960 },
  ]);
});

test('návrat před odjezdem → ChybaVstupu', () => {
  assert.throws(() => hodinyPoDnech('2026-03-15T10:00', '2026-03-15T09:00'), ChybaVstupu);
});

test('vícedenní cesta: stravné za každý den zvlášť, jídla po dnech', () => {
  const v = spocitejCestu(hlavicka(), {
    odjezd: '2026-03-15T14:00', navrat: '2026-03-17T10:30', km: 0,
    jidla: { '2026-03-16': 1 },
  }, rules);
  // 10 h → 155; 24 h + 1 jídlo → 370 − 25 % = 277,50; 10,5 h → 155
  assert.deepEqual(v.dny.map((d) => d.stravneHal), [15500, 27750, 15500]);
  assert.equal(v.stravneHal, 58750);
});

test('celá cesta: základ + PHM + stravné; jednostopé vozidlo 1,60 Kč/km', () => {
  const v = spocitejCestu(hlavicka(), {
    odjezd: '2026-03-15T06:00', navrat: '2026-03-15T19:00', km: 100,
  }, rules);
  assert.equal(v.zakladniHal, 59000);
  assert.equal(v.phmHal, 20820);
  assert.equal(v.stravneHal, 23600);
  assert.equal(v.celkemHal, 59000 + 20820 + 23600);

  const moto = hlavicka({ vozidlo: { spz: 'X', druh: 'jednostope', palivo: 'benzin95', spotreba: 4 } });
  assert.equal(spocitejCestu(moto, { odjezd: '2026-03-15T08:00', navrat: '2026-03-15T10:00', km: 50 }, rules).zakladniHal, 8000);
});

// Revize 5. 11. 2026, CES-02: § 157 odst. 4 ZP – při použití přívěsu se sazba za km zvýší
// nejméně o 15 %. Původní test výpočet s přívěsem odmítal.
test('přívěs: sazba za km zvýšená o 15 % (§ 157 odst. 4 ZP)', () => {
  const cesta = { odjezd: '2026-03-15T06:00', navrat: '2026-03-15T19:00', km: 100 };
  const v = spocitejCestu(hlavicka(), { ...cesta, prives: true }, rules);
  assert.equal(v.zakladniHal, 67850);
  assert.equal(v.privesPct, 15);
  // z přesného součinu: 12,5 × 5,90 × 1,15 = 84,8125 → 84,81 Kč (ne 12,5 × 6,79)
  assert.equal(spocitejCestu(hlavicka(), { ...cesta, km: 12.5, prives: true }, rules).zakladniHal, 8481);
  const moto = hlavicka({ vozidlo: { spz: 'X', druh: 'jednostope', palivo: 'benzin95', spotreba: 4 } });
  assert.equal(spocitejCestu(moto, { ...cesta, km: 50, prives: true }, rules).zakladniHal, 9200);
  assert.equal(spocitejCestu(hlavicka(), cesta, rules).zakladniHal, 59000);
  assert.equal(rules.zakonik.prives.pct, 15);
  assert.match(rules.zakonik.prives.zdroj.url, /2006-262#p157/);
});

// Revize 5. 11. 2026, CES-01: § 163 odst. 4 ZP – cesta, která spadá do 2 kalendářních dnů,
// se posoudí dohromady, je-li to pro zaměstnance výhodnější.
test('cesta přes 2 kalendářní dny se posoudí dohromady, je-li to výhodnější (§ 163 odst. 4)', () => {
  const st = (odjezd, navrat, extra = {}, h = hlavicka()) => spocitejCestu(h, { odjezd, navrat, km: 0, ...extra }, rules);
  const a = st('2026-03-15T20:00', '2026-03-16T02:00');
  assert.equal(a.stravneHal, 15500);
  assert.equal(a.posouzeni, 'spolecne');
  assert.equal(st('2026-04-10T06:00', '2026-04-11T00:30').stravneHal, 37000);
  assert.equal(st('2026-03-15T22:00', '2026-03-16T11:00').stravneHal, 23600);
  const odd = st('2026-03-15T19:00', '2026-03-16T10:00');
  assert.equal(odd.stravneHal, 31000);
  assert.equal(odd.posouzeni, 'oddelene');
  assert.equal(st('2026-02-28T22:00', '2026-03-01T04:00').stravneHal, 15500);
  assert.equal(st('2026-03-15T21:00', '2026-03-16T09:00', { jidla: { '2026-03-16': 1 } }).stravneHal, 4650);
  assert.equal(st('2026-03-15T20:00', '2026-03-16T02:00', {}, hlavicka({ sfera: 'verejna' })).stravneHal, 15500);
  // Cesty přes 3 a více dní se nemění.
  assert.equal(st('2026-03-15T14:00', '2026-03-17T10:30', { jidla: { '2026-03-16': 1 } }).posouzeni, 'oddelene');
});

test('desetinné km a haléřové zaokrouhlení', () => {
  // 12,5 km × 5,90 = 73,75 Kč
  assert.equal(zakladniNahrada(12.5, 5.9), 7375);
  // 33,3 km × 6,4 l/100 × 34,70 = 73,95264 → 73,95 Kč
  assert.equal(nahradaPHM(33.3, 6.4, 3470), 7395);
  // 0,5 haléře se zaokrouhluje nahoru: 0,1 km × 5 l × 41,0 → 0,205 Kč → 0,21 Kč
  assert.equal(nahradaPHM(0.1, 5, 4100), 21);
});

// Revize 5. 11. 2026, CES-05/CES-06: zaokrouhlení částky k výplatě nahoru na celé koruny stanoví
// § 183 odst. 5 zákoníku práce (dřív test i aplikace mluvily o „konvenci aplikace“).
test('souhrn sčítá položky a částku k výplatě zaokrouhlí nahoru na koruny (§ 183 odst. 5 ZP)', () => {
  const s = souhrn([
    { zakladniHal: 7375, phmHal: 7395, stravneHal: 15340, celkemHal: 30110 },
    { zakladniHal: 59000, phmHal: 20820, stravneHal: 23600, celkemHal: 103420 },
  ]);
  assert.equal(s.zakladniHal, 66375);
  assert.equal(s.phmHal, 28215);
  assert.equal(s.stravneHal, 38940);
  assert.equal(s.celkemHal, 133530);
  assert.equal(s.celkemKc, 1336);
});

test('formatKc', () => {
  assert.equal(formatKc(123456789), '1 234 567,89 Kč');
  assert.equal(formatKc(5), '0,05 Kč');
  assert.equal(formatKc(0), '0,00 Kč');
});

// --- Rok 2027: vyhláška č. 301/2026 Sb., příklady spočítané ručně ---

const cesta2027 = (o = {}) => ({ odjezd: '2027-03-15T06:00', navrat: '2027-03-15T19:00', km: 0, ...o });
const vozidlo = (o) => hlavicka({ vozidlo: { spz: '1AB 2345', druh: 'osobni', palivo: 'benzin95', spotreba: 6, ...o } });

test('2027: 100 km autem na benzin 95 (6 l/100 km), 13 h → 600 + 238,20 + 245 = 1 083,20 Kč', () => {
  const v = spocitejCestu(hlavicka(), cesta2027({ km: 100 }), rules);
  assert.equal(v.vyhlaska, '301/2026 Sb.');
  assert.equal(v.zakladniHal, 60000); // 100 × 6 Kč
  assert.deepEqual(v.cena, { cenaHal: 3970, zdroj: 'vyhlaska', od: '2027-01-01' });
  assert.equal(v.phmHal, 23820); // 6 l × 39,70 Kč
  assert.equal(v.stravneHal, 24500);
  assert.equal(v.celkemHal, 108320);
});

test('2027: ostatní paliva – benzin 98 259,80 Kč, nafta 246,95 Kč, elektřina 117 Kč na 100 km', () => {
  const phm = (o, km = 100) => spocitejCestu(vozidlo(o), cesta2027({ km }), rules).phmHal;
  assert.equal(phm({ palivo: 'benzin98', spotreba: 6 }), 25980); // 6 × 43,30
  assert.equal(phm({ palivo: 'nafta', spotreba: 5.5 }), 24695); // 5,5 × 44,90
  assert.equal(phm({ palivo: 'elektrina', spotreba: 18 }), 11700); // 18 × 6,50
  // cena se během roku nemění, doklad má přednost
  assert.equal(cenaPHM(r2027, 'nafta', '2027-12-31').cenaHal, 4490);
  assert.equal(spocitejCestu(hlavicka(), cesta2027({ km: 100, cenaDoklad: 38.5 }), rules).phmHal, 23100); // 6 × 38,50
});

test('2027: motorka 1,60 Kč/km, přívěs +15 %', () => {
  const zaklad = (h, o) => spocitejCestu(h, cesta2027(o), rules).zakladniHal;
  assert.equal(zaklad(vozidlo({ druh: 'jednostope', spotreba: 4 }), { km: 250 }), 40000); // 250 × 1,60
  assert.equal(zaklad(hlavicka(), { km: 100, prives: true }), 69000); // 600 × 1,15
  assert.equal(zaklad(hlavicka(), { km: 12.5, prives: true }), 8625); // 75 × 1,15 = 86,25
});

test('2027: hranice pásem 4:59 → 0, 5:00 a 12:00 → 162, 12:01 a 18:00 → 245, 18:01 → 385 Kč', () => {
  const s = (min) => stravneDen(min, 0, hlavicka(), r2027).stravneHal;
  assert.deepEqual([299, 300, 720, 721, 1080, 1081].map(s), [0, 16200, 16200, 24500, 24500, 38500]);
});

test('2027: krácení za jídlo – 8 h a oběd 48,60 Kč, 13 h a oběd 159,25 Kč, 20 h a dvě jídla 192,50 Kč', () => {
  const s = (hodin, jidla) => stravneDen(hodin * 60, jidla, hlavicka(), r2027).stravneHal;
  assert.equal(s(8, 1), 4860); // 162 × 0,30
  assert.equal(s(13, 1), 15925); // 245 × 0,65
  assert.equal(s(20, 2), 19250); // 385 × 0,50
  assert.equal(s(8, 2), 0); // 2 × 70 % → nejde pod nulu
});

test('2027: veřejná sféra – rozpětí 162–192, 245–296 a 385–460 Kč', () => {
  const s = (stravneVerejna, hodin, jidla = 0) => stravneDen(hodin * 60, jidla, hlavicka({ sfera: 'verejna', stravneVerejna }), r2027).stravneHal;
  assert.deepEqual([8, 13, 20].map((h) => s(undefined, h)), [16200, 24500, 38500]); // neurčeno → dolní hranice
  assert.deepEqual([8, 13, 20].map((h) => s([192, 296, 460], h)), [19200, 29600, 46000]);
  assert.equal(s([192, 296, 460], 13, 1), 19240); // 296 × 0,65
  assert.throws(() => s([193, 296, 460], 8), ChybaVstupu);
  assert.throws(() => s([192, 244, 460], 13), ChybaVstupu);
  assert.throws(() => s([192, 296, 461], 20), ChybaVstupu);
});

test('2027: třídenní cesta – 10 h, celý den s jedním jídlem, 10,5 h → 162 + 288,75 + 162 = 612,75 Kč', () => {
  const v = spocitejCestu(hlavicka(), {
    odjezd: '2027-03-15T14:00', navrat: '2027-03-17T10:30', km: 0, jidla: { '2027-03-16': 1 },
  }, rules);
  assert.deepEqual(v.dny.map((d) => d.stravneHal), [16200, 28875, 16200]); // 385 × 0,75 = 288,75
  assert.equal(v.stravneHal, 61275);
});

test('cesta přes Silvestr 2026/2027: auto podle dne odjezdu, stravné za každý den podle jeho roku', () => {
  const v = spocitejCestu(hlavicka(), { odjezd: '2026-12-31T14:00', navrat: '2027-01-01T20:00', km: 100 }, rules);
  assert.equal(v.zakladniHal, 59000); // 100 × 5,90 (2026)
  assert.equal(v.phmHal, 25080); // 6 × 41,80 (cena od 1. 10. 2026)
  // 10 h v roce 2026 → 155, 20 h v roce 2027 → 385; dohromady 30 h by dalo jen 370
  assert.deepEqual(v.dny.map((d) => d.stravneHal), [15500, 38500]);
  assert.equal(v.stravneHal, 54000);
  assert.equal(v.posouzeni, 'oddelene');
  // 4 h + 2 h: zvlášť nic, dohromady 6 h → 155 Kč podle dne odjezdu
  assert.equal(spocitejCestu(hlavicka(), { odjezd: '2026-12-31T20:00', navrat: '2027-01-01T02:00', km: 0 }, rules).stravneHal, 15500);
});

test('2027: ukázkové cesty na stránce → 1 397,52 Kč, k výplatě 1 398 Kč', () => {
  const s = souhrn([
    spocitejCestu(hlavicka(), cesta2027({ km: 100 }), rules), // 1 083,20
    // 18,5 × 6 = 111; 1,11 l × 39,70 = 44,067 → 44,07; 245 × 0,65 = 159,25
    spocitejCestu(hlavicka(), {
      odjezd: '2027-03-17T07:30', navrat: '2027-03-17T20:30', km: 18.5, jidla: { '2027-03-17': 1 },
    }, rules),
  ]);
  assert.deepEqual(s, { zakladniHal: 71100, phmHal: 28227, stravneHal: 40425, celkemHal: 139752, celkemKc: 1398 });
});
