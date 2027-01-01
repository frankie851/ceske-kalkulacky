// Společný základ: čtení CSV, čísla a časy, kurzy ČNB, jednotný záznam transakce.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rozdelCsv, detekujOddelovac, nactiTabulku, dekodujSoubor, zapisCsv } from '../../../src/js/vypisy/csv.js';
import { prectiCislo, prectiCas, dniMezi, dnes } from '../../../src/js/vypisy/hodnoty.js';
import { vytvorKurzy, jednotnyZeVzorce, tabulkaJednotnych } from '../../../src/js/vypisy/kurzy.js';
import { novaTransakce, seradTransakce, normalizujKod, jeFiat } from '../../../src/js/vypisy/transakce.js';
import { KURZY_DATA, DANE, kurzy, bliz } from './pomocnik.mjs';

test('CSV: uvozovky, oddělovač uvnitř uvozovek, zdvojené uvozovky, konce řádků', () => {
  const r = rozdelCsv('a,b,c\r\n"1,5","řekl ""ano""",3\n\n4,5,6', ',').filter((x) => x.bunky.join('') !== '');
  assert.deepEqual(r.map((x) => x.bunky), [['a', 'b', 'c'], ['1,5', 'řekl "ano"', '3'], ['4', '5', '6']]);
  assert.deepEqual(r.map((x) => x.cislo), [1, 2, 4], 'čísla řádků podle souboru (prázdný řádek číslování neposune)');
});

test('CSV: oddělovač se pozná sám (středník, čárka, tabulátor)', () => {
  assert.equal(detekujOddelovac('a;b;c\n1;2;3'), ';');
  assert.equal(detekujOddelovac('a,b,c\n1,2,3'), ',');
  assert.equal(detekujOddelovac('a\tb\tc\n1\t2\t3'), '\t');
  const t = nactiTabulku('datum;castka\n2026-01-01;1,5\n');
  assert.deepEqual(t.hlavicka, ['datum', 'castka']);
  assert.equal(t.radky.length, 1);
  assert.equal(t.radky[0].cislo, 2);
});

test('CSV: zápis a zpětné čtení dává totéž', () => {
  const radky = [['datum', 'pozn'], ['2026-01-01', 'a;b "c"']];
  assert.deepEqual(rozdelCsv(zapisCsv(radky, ';'), ';').map((x) => x.bunky), radky);
});

test('CSV: kódování UTF-8 s BOM, UTF-16 a Windows-1250', () => {
  const utf8 = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('měna;částka')]);
  assert.deepEqual(dekodujSoubor(utf8), { text: 'měna;částka', kodovani: 'UTF-8' });
  const utf16 = new Uint8Array([0xff, 0xfe, 0x6d, 0x00, 0x1b, 0x01]); // „mě“
  assert.deepEqual(dekodujSoubor(utf16), { text: 'mě', kodovani: 'UTF-16' });
  const cp1250 = new Uint8Array([0x6d, 0xec, 0x6e, 0x61]); // „měna“ ve Windows-1250
  assert.deepEqual(dekodujSoubor(cp1250), { text: 'měna', kodovani: 'Windows-1250' });
});

test('čísla: česká i anglická desetinná značka, mezery, měna, nesmysl', () => {
  assert.equal(prectiCislo('1 234,56'), 1234.56);
  assert.equal(prectiCislo('1,234.56'), 1234.56);
  assert.equal(prectiCislo('0,05'), 0.05);
  assert.equal(prectiCislo('-12.5'), -12.5);
  assert.equal(prectiCislo('1.234,5', { desetinna: ',' }), 1234.5);
  assert.equal(prectiCislo(''), null);
  assert.ok(Number.isNaN(prectiCislo('abc')));
});

test('časy: různé zápisy, UTC se převede na český čas (rok prodeje podle českého kalendáře)', () => {
  assert.deepEqual(prectiCas('2026-02-10 11:20'), { datum: '2026-02-10', cas: '2026-02-10T11:20:00', maCas: true });
  assert.equal(prectiCas('10.2.2026').datum, '2026-02-10');
  assert.equal(prectiCas('10/02/2026', { poradi: 'dmy' }).datum, '2026-02-10');
  assert.equal(prectiCas('02/10/2026', { poradi: 'mdy' }).datum, '2026-02-10');
  // Silvestr 23:30 UTC je v Česku už 1. ledna 0:30 (zimní čas, UTC+1)
  assert.deepEqual(prectiCas('2025-12-31 23:30:00', { zona: 'utc' }), { datum: '2026-01-01', cas: '2026-01-01T00:30:00', maCas: true });
  // v létě je posun 2 hodiny
  assert.equal(prectiCas('2026-06-30T22:30:00Z').cas, '2026-07-01T00:30:00');
  assert.equal(prectiCas('nesmysl'), null);
  assert.equal(dniMezi('2026-12-25', '2027-06-21'), 178);
  assert.equal(dnes(Date.UTC(2026, 11, 25, 23, 30)), '2026-12-26', 'dnešek podle českého času');
});

test('kurzy ČNB: pracovní den, víkend a svátek berou poslední dříve vyhlášený kurz', () => {
  assert.deepEqual(kurzy.denni('USD', '2025-01-02'), { kurz: 24.398, den: '2025-01-02' });
  assert.deepEqual(kurzy.denni('USD', '2025-06-14'), { kurz: 21.57, den: '2025-06-13' }, 'sobota → pátek');
  assert.equal(kurzy.denni('USD', '2025-01-01').den, '2024-12-31', 'Nový rok → poslední kurz starého roku');
  assert.deepEqual(kurzy.denni('CZK', '2020-01-01'), { kurz: 1, den: '2020-01-01' });
  assert.equal(kurzy.denni('USD', '2012-12-31'), null, 'před začátkem přiložených dat kurz není');
  assert.equal(kurzy.denni('XXX', '2025-01-02'), null, 'neznámá měna');
});

test('kurzy ČNB: den daleko za koncem přiložených dat kurz nedostane (zastaralá data nejsou jistota)', () => {
  const posledni = KURZY_DATA.do;
  const zaRok = `${Number(posledni.slice(0, 4)) + 1}${posledni.slice(4)}`;
  assert.equal(kurzy.denni('EUR', zaRok), null);
  assert.equal(kurzy.prepocet(100, 'EUR', zaRok), null);
});

test('jednotný kurz: zákonný vzorec (§ 38 odst. 7 ZDP) dává za rok 2025 stejná čísla jako pokyn GFŘ-D-75', () => {
  const denni = vytvorKurzy(KURZY_DATA);
  const uredni = DANE.kurzy.jednotny['2025'];
  for (const [mena, hodnota] of Object.entries(uredni)) {
    assert.equal(Math.round(jednotnyZeVzorce(denni, mena, 2025) * 100) / 100, hodnota, mena);
  }
});

test('jednotný kurz: úřední hodnota má přednost, chybějící se dopočítá, neukončený rok se nedopočítává', () => {
  const { kurzy: tab, puvod } = tabulkaJednotnych(KURZY_DATA, { 2025: { USD: 99 }, 2026: null });
  assert.equal(tab['2025'].USD, 99);
  assert.equal(puvod['2025'].USD, 'uredni');
  assert.equal(puvod['2025'].EUR, 'odvozeno');
  assert.equal(tab['2024'].USD, 23.28);
  assert.equal(tab['2024'].EUR, 25.16);
  const rokKonce = KURZY_DATA.do.slice(0, 4);
  if (KURZY_DATA.do < `${rokKonce}-12-31`) assert.equal(tab[rokKonce], undefined, 'rok bez kurzu k 31. 12. se nedopočítává');
  assert.equal(kurzy.prepocet(100, 'USD', '2025-06-10', 'jednotny').kc, 2184);
  assert.ok(bliz(kurzy.prepocet(100, 'USD', '2025-06-10', 'denni').kc, 2168.4));
});

test('transakce: kontrola a normalizace', () => {
  assert.equal(normalizujKod(' xbt '), 'BTC');
  assert.ok(jeFiat('czk') && !jeFiat('BTC'));
  const ok = novaTransakce({ id: 'a', typ: 'nakup', datum: '2026-01-01', aktivum: 'btc', mnozstvi: 1, protihodnota: 100, mena: 'kč' });
  assert.equal(ok.ok, true);
  assert.equal(ok.tx.aktivum, 'BTC');
  assert.equal(ok.tx.mena, 'CZK');
  assert.equal(ok.tx.druh, 'kryptoaktivum');
  assert.equal(novaTransakce({ typ: 'nakup', datum: '2026-01-01', aktivum: 'BTC', mnozstvi: 0 }).ok, false);
  assert.equal(novaTransakce({ typ: 'nakup', datum: '1.1.2026', aktivum: 'BTC', mnozstvi: 1 }).ok, false);
  assert.equal(novaTransakce({ typ: 'cosi', datum: '2026-01-01', aktivum: 'BTC', mnozstvi: 1 }).ok, false);
  assert.equal(novaTransakce({ typ: 'nakup', datum: '2026-01-01', aktivum: 'BTC', mnozstvi: 1, protihodnota: 5 }).ok, false, 'protihodnota bez měny');
});

test('transakce: nákup nebo prodej za kryptoměnu je směna krypto za krypto', () => {
  const nakup = novaTransakce({ typ: 'nakup', datum: '2026-01-01', aktivum: 'ETH', mnozstvi: 2, protihodnota: 0.1, mena: 'BTC' }).tx;
  assert.deepEqual([nakup.typ, nakup.aktivum, nakup.mnozstvi, nakup.mena, nakup.protihodnota], ['smena', 'BTC', 0.1, 'ETH', 2]);
  const prodej = novaTransakce({ typ: 'prodej', datum: '2026-01-01', aktivum: 'ETH', mnozstvi: 2, protihodnota: 5000, mena: 'USDT' }).tx;
  assert.deepEqual([prodej.typ, prodej.aktivum, prodej.mena], ['smena', 'ETH', 'USDT']);
  assert.equal(novaTransakce({ typ: 'smena', datum: '2026-01-01', aktivum: 'ETH', mnozstvi: 2, protihodnota: 5000, mena: 'EUR' }).ok, false);
});

test('transakce: řazení podle času, při shodě nejdřív přírůstek', () => {
  const t = (id, typ, cas) => ({ id, typ, cas });
  const s = seradTransakce([t('p', 'prodej', '2026-01-01T10:00:00'), t('n', 'nakup', '2026-01-01T10:00:00'), t('d', 'nakup', '2025-01-01T00:00:00')]);
  assert.deepEqual(s.map((x) => x.id), ['d', 'n', 'p']);
});
