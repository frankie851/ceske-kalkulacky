// DAC8 zrcadlo: roční souhrny po burzách a aktivech. Součty se musí rovnat součtu transakcí.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spocitej, vychoziStav } from '../../../js/vypisy/jadro.js';
import { nactiSoubor } from '../../../js/vypisy/formaty.js';
import { vyhodnotRok } from '../../../js/vypisy/dan.js';
import { souhrnDac8, hlaseneRoky, dopady, KATEGORIE } from '../dac8.js';
import { stavZ, kurzy, VYPISY, DANE, cti, bliz } from '../../../../test/sdilene/vypisy/pomocnik.mjs';

const pravidla = JSON.parse(readFileSync(new URL('../rules.json', import.meta.url), 'utf8'));
const zmeny = JSON.parse(cti('src/_data/zmeny2027.json'));

function ukazka() {
  const s = vychoziStav();
  s.soubory.push({ nazev: 'ukazka.csv', vysledek: nactiSoubor({ nazev: 'ukazka.csv', text: cti('src/js/vypisy/vzory/ukazka.csv') }) });
  return spocitej(s, { kurzy, vypisy: VYPISY });
}

test('souhrn ukázkových dat: ručně rozepsané roční úhrny', () => {
  const s = souhrnDac8(ukazka().ocenene);
  assert.deepEqual(s.roky.map((r) => r.rok), [2026, 2025, 2024, 2023]);
  const r2026 = s.roky[0];
  assert.deepEqual(r2026.platformy.map((p) => p.platforma), ['Burza A', 'Burza B']);
  const [a, b] = r2026.platformy;
  const aktivum = (p, kod) => p.aktiva.find((x) => x.aktivum === kod);
  // Burza A 2026: směna 0,5 ETH → 0,02 BTC za 45 000 Kč se vykáže u obou aktiv; odměna 0,01 ETH je příchozí převod
  assert.deepEqual([aktivum(a, 'BTC').nakupSmena.jednotky, aktivum(a, 'BTC').nakupSmena.hodnotaKc, aktivum(a, 'BTC').nakupSmena.pocet], [0.02, 45000, 1]);
  assert.deepEqual([aktivum(a, 'ETH').prodejSmena.jednotky, aktivum(a, 'ETH').prodejSmena.hodnotaKc], [0.5, 45000]);
  assert.deepEqual([aktivum(a, 'ETH').prevodDovnitr.jednotky, aktivum(a, 'ETH').prevodDovnitr.pocet], [0.01, 1]);
  // Burza B 2026: prodej 0,02 BTC za 44 000 Kč
  assert.deepEqual([aktivum(b, 'BTC').prodejFiat.jednotky, aktivum(b, 'BTC').prodejFiat.hodnotaKc, aktivum(b, 'BTC').prodejFiat.meny], [0.02, 44000, { CZK: 44000 }]);
  // 2025: nákup 1,5 ETH za 90 000 Kč; převod 0,0302 BTC ven z Burzy A a 0,03 BTC dovnitř na Burzu B
  const [a25, b25] = s.roky[1].platformy;
  assert.deepEqual([aktivum(a25, 'ETH').nakupFiat.jednotky, aktivum(a25, 'ETH').nakupFiat.hodnotaKc], [1.5, 90000]);
  assert.equal(aktivum(a25, 'BTC').prevodVen.jednotky, 0.0302);
  assert.equal(aktivum(b25, 'BTC').prevodDovnitr.jednotky, 0.03);
  // cenné papíry do DAC8 nepatří (3 řádky ETF)
  assert.equal(s.mimo.cennePapiry, 3);
});

test('součty zrcadla se rovnají součtu transakcí (jednotky, počty i koruny)', () => {
  const v = ukazka();
  const s = souhrnDac8(v.ocenene);
  const krypto = v.ocenene.filter((t) => t.druh === 'kryptoaktivum');
  // každá transakce je v souhrnu právě jednou, směna krypto za krypto dvakrát (u obou aktiv)
  const smen = krypto.filter((t) => t.typ === 'smena').length;
  const bunky = s.roky.flatMap((r) => r.platformy.flatMap((p) => p.aktiva.flatMap((a) => KATEGORIE.map((k) => ({ ...a[k], kategorie: k, aktivum: a.aktivum })))));
  assert.equal(s.zapocteno, krypto.length);
  assert.equal(bunky.reduce((x, b) => x + b.pocet, 0), krypto.length + smen);
  const soucet = (kategorie, pole) => bunky.filter((b) => b.kategorie === kategorie).reduce((x, b) => x + b[pole], 0);
  const zTransakci = (typ, f) => krypto.filter((t) => t.typ === typ).reduce((x, t) => x + f(t), 0);
  assert.ok(bliz(soucet('nakupFiat', 'hodnotaKc'), zTransakci('nakup', (t) => t.hodnotaKc)));
  assert.ok(bliz(soucet('prodejFiat', 'hodnotaKc'), zTransakci('prodej', (t) => t.hodnotaKc)));
  assert.ok(bliz(soucet('prodejSmena', 'hodnotaKc'), zTransakci('smena', (t) => t.hodnotaKc)));
  assert.ok(bliz(soucet('nakupSmena', 'hodnotaKc'), zTransakci('smena', (t) => t.hodnotaKc)));
  assert.ok(bliz(soucet('nakupFiat', 'jednotky'), zTransakci('nakup', (t) => t.mnozstvi), 1e-9));
  assert.ok(bliz(soucet('prodejFiat', 'jednotky'), zTransakci('prodej', (t) => t.mnozstvi), 1e-9));
  assert.ok(bliz(soucet('prevodVen', 'jednotky'), zTransakci('vyber', (t) => t.mnozstvi), 1e-9));
  assert.ok(bliz(soucet('prevodDovnitr', 'jednotky'), zTransakci('vklad', (t) => t.mnozstvi) + zTransakci('odmena', (t) => t.mnozstvi), 1e-9));
  // roční a burzovní mezisoučty odpovídají součtu řádků pod nimi
  for (const r of s.roky) {
    for (const k of KATEGORIE) {
      assert.ok(bliz(r.soucet[k].hodnotaKc, r.platformy.reduce((x, p) => x + p.soucet[k].hodnotaKc, 0)), `rok ${r.rok} ${k}`);
      for (const p of r.platformy) assert.ok(bliz(p.soucet[k].hodnotaKc, p.aktiva.reduce((x, a) => x + a[k].hodnotaKc, 0)));
    }
  }
});

test('transakce bez ocenění není v korunovém součtu a je vidět jako „bez hodnoty“', () => {
  const v = spocitej(stavZ(['2025-01-05;nakup;krypto;ETH;2;100000;CZK;;;;;Burza;', '2026-03-01;smena;krypto;ETH;1;0,02;BTC;;;;;Burza;']), { kurzy, vypisy: VYPISY });
  const r = souhrnDac8(v.ocenene).roky.find((x) => x.rok === 2026);
  assert.deepEqual([r.soucet.prodejSmena.pocet, r.soucet.prodejSmena.hodnotaKc, r.soucet.prodejSmena.bezHodnoty], [1, 0, 1]);
});

test('částky v měně, ve které se platilo (burza nehlásí v korunách)', () => {
  const v = spocitej(stavZ(['2025-06-10;nakup;krypto;BTC;0,01;1000;USD;;;;;Burza;', '2025-06-11;nakup;krypto;BTC;0,01;900;EUR;;;;;Burza;']), { kurzy, vypisy: VYPISY });
  const b = souhrnDac8(v.ocenene).roky[0].platformy[0].aktiva[0].nakupFiat;
  assert.deepEqual(b.meny, { USD: 1000, EUR: 900 });
  assert.equal(b.pocet, 2);
});

test('hlášené roky začínají prvním oznamovaným obdobím ze stavu zákona', () => {
  const dac8 = zmeny.find((z) => z.id === 'dac8');
  assert.equal(dac8.prvniObdobi, 2026);
  assert.deepEqual(hlaseneRoky(souhrnDac8(ukazka().ocenene), dac8.prvniObdobi).map((r) => r.rok), [2026]);
});

test('dopady: prodeje, směny a limit z vyhodnocení pravidly Zdaním to?', () => {
  const v = ukazka();
  const r = souhrnDac8(v.ocenene).roky[0];
  const d = dopady(r, vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }));
  // prodej za koruny 44 000 Kč + směna 45 000 Kč = úhrn 89 000 Kč, pod limitem 100 000 Kč
  assert.deepEqual([d.prodejeKc, d.smenyKc, d.limit.uhrn, d.limit.splneno, d.orientacniDan], [44000, 45000, 89000, true, 0]);
});

test('stav zákona k DAC8 je na jednom místě: v průvodci „Co se mění v roce 2027“, ne v pravidlech nástrojů', () => {
  const dac8 = zmeny.find((z) => z.id === 'dac8');
  assert.ok(dac8 && dac8.stav && dac8.overeno && dac8.zdroj.url, 'záznam dac8 se stavem, datem ověření a zdrojem');
  assert.equal(dac8.nastroj, 'dac8-zrcadlo');
  const zakazane = ['prvniObdobi', 'lhutaOznameni', 'lhutaVymenyMeziStaty', 'ucinnost', 'prubeh', 'zbyva'];
  for (const soubor of ['src/nastroje/dac8-zrcadlo/rules.json', 'src/nastroje/hlidac-casoveho-testu/rules.json', 'src/js/vypisy/pravidla.json']) {
    const text = cti(soubor);
    for (const klic of zakazane) assert.ok(!text.includes(`"${klic}"`), `${soubor} nesmí opakovat ${klic}`);
    assert.ok(!/18\. 12\. 2026|30\. 4\. 2027|2027-04-30/.test(text), `${soubor} nesmí opakovat data ze stavu zákona`);
  }
});

test('pravidla nástroje: každá kategorie hlášení má název, popis a bod návrhu zákona', () => {
  assert.deepEqual(pravidla.hlaseni.kategorie.map((k) => k.id).filter((id) => KATEGORIE.includes(id)), [...KATEGORIE]);
  for (const k of pravidla.hlaseni.kategorie) assert.ok(k.nazev && k.popis && k.bod, k.id);
});

test('daňová pravidla nejsou v nástrojích podruhé: limit, lhůta ani sazba se berou ze Zdaním to?', () => {
  for (const soubor of ['src/nastroje/dac8-zrcadlo/rules.json', 'src/nastroje/hlidac-casoveho-testu/rules.json', 'src/js/vypisy/pravidla.json']) {
    const text = cti(soubor);
    assert.ok(!/"(limity|sazba|casovyTest|hodnotovyTest|limit40mil)"\s*:/.test(text), `${soubor}: daňové parametry patří do zdanim-to/rules.json`);
    assert.ok(!/100\s?000|0[.,]15\b|1\s?762\s?812/.test(text), `${soubor}: žádná daňová čísla natvrdo`);
  }
  for (const soubor of ['src/nastroje/dac8-zrcadlo/dac8.js', 'src/nastroje/hlidac-casoveho-testu/hlidac.js', 'src/js/vypisy/dan.js', 'src/js/vypisy/loty.js', 'src/js/vypisy/jadro.js']) {
    assert.ok(!/100000|0\.15|0\.23|1762812/.test(cti(soubor)), `${soubor}: žádná daňová čísla natvrdo`);
  }
});
