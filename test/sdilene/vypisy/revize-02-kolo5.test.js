// Nález R-49 z kola 5 revize kroku 02 (docs/revize/02-revize.md): smíšené měny v jednom souboru. Když byla
// většina obchodů v korunách, kontrola množství × cena se neozvala a částka v korunách se u zbytku přečetla jako
// dolary. Data jsou vymyšlená, částky spočítané ručně.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, pripravMapovani, chybyMapovani, otazkaNaMenu } from '../../../src/js/vypisy/formaty.js';
import { vychoziStav, spocitej } from '../../../src/js/vypisy/jadro.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { mapovaniHtml } from '../../../src/js/vypisy/vystup-import.js';
import { simulaceHtml } from '../../../src/nastroje/hlidac-casoveho-testu/vystup.js';
import { DANE, VYPISY, kurzy, cti, potvrdOtazkuVzdy } from './pomocnik.mjs';

const PRAVIDLA = JSON.parse(cti('src/nastroje/hlidac-casoveho-testu/rules.json'));
const CP = 'cenny-papir';
const radkySouboru = (...r) => `${r.join('\n')}\n`;
const holy = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

/** Průvodce: návrh s vybraným druhem a úpravou, texty, které brání načtení, a výsledek. */
function pruvodce(text, uprav = () => {}) {
  const { tabulka, navrh: m, uvod } = pripravMapovani(text);
  m.pevne.druh = CP;
  uprav(m, tabulka);
  potvrdOtazkuVzdy(m, tabulka); // obecné potvrzení u cizí měny, viz pomocnik.mjs
  const stav = vychoziStav();
  stav.soubory.push({ nazev: 'x.csv', vysledek: nactiSoubor({ nazev: 'x.csv', text }, { mapovani: m }) });
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  return {
    m, tabulka, v, stav, chyby: chybyMapovani(m, tabulka).join(' '), otazka: otazkaNaMenu(tabulka, m),
    html: holy(mapovaniHtml({ nazev: 'x.csv', tabulka, navrh: m, uvod }, 0)),
    dan: vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt }).vysledek.orientacniDan,
  };
}
/** Celý soubor v jedné měně: sloupec s měnou se nepoužije. */
const vKorunach = (m) => { m.sloupce.mena = null; m.pevne.mena = 'CZK'; };

/* ---------- R-49: cena v měně akcie, částka v korunách z účtu ---------- */

const HLAVICKA = 'Date,Type,Symbol,Quantity,Price,Currency,Total';
const CEZ_NAKUP = '2025-01-05,Buy,CEZ,10,1000,CZK,10000';
const AAPL_NAKUP = '2025-01-10,Buy,AAPL,10,200,USD,48000';
const KB_NAKUP = '2025-01-20,Buy,KB,10,800,CZK,8000';
const CEZ_PRODEJ = '2026-03-05,Sell,CEZ,10,1100,CZK,11000';
const AAPL_PRODEJ = '2026-06-10,Sell,AAPL,10,300,USD,62000';
const VSTUP_T = radkySouboru(HLAVICKA, CEZ_NAKUP, AAPL_NAKUP, KB_NAKUP, CEZ_PRODEJ, AAPL_PRODEJ);
const VSTUP_U = radkySouboru(HLAVICKA, CEZ_NAKUP, AAPL_NAKUP, KB_NAKUP, CEZ_PRODEJ);

test('R-49: dolarové řádky v menšině taky vyvolají otázku na měnu (vstup T)', () => {
  const p = pruvodce(VSTUP_T);
  assert.equal(p.m.sloupce.mena, 'Currency');
  assert.match(p.chyby, /Částka ve sloupci „Total“ nevychází jako množství × cena\..*v měně USD/);
  assert.match(p.html, /Na řádku 3 je 10 × 200 = 2 000, ale částka je 48 000/);
  assert.match(p.html, /Jestli je částka „Total“ u všech řádků ve stejné měně.*vyber u pole Měna protihodnoty „V souboru není“/);
  // korunová částka pro celý soubor: prodáno za 11 000 + 62 000 = 73 000 Kč, vejde se do limitu, daň 0 Kč (dřív 19 855 Kč)
  const czk = pruvodce(VSTUP_T, vKorunach);
  assert.deepEqual([czk.chyby, czk.dan], ['', 0]);
});

test('R-49: u držené americké akcie simulace počítá s nákupem za 48 000 Kč (vstup U)', () => {
  assert.match(pruvodce(VSTUP_U).chyby, /v měně USD/);
  const p = pruvodce(VSTUP_U, vKorunach);
  assert.equal(p.chyby, '');
  const s = holy(simulaceHtml({ aktivum: 'AAPL', druh: CP, mnozstvi: 10, cenaZaKus: 20000, datum: '2026-12-31' },
    { v: p.v, stav: p.stav, dane: DANE, vypisy: VYPISY, pravidla: PRAVIDLA, dnes: '2026-12-31', zdanimTo: '../zdanim-to/' }));
  // příjem 11 000 + 200 000 je nad limitem: (200 000 − 48 000 + 11 000 − 10 000) × 15 % = 22 950 Kč (dřív 0 Kč)
  assert.match(s, /22 950 Kč orientační daň z tohoto prodeje/);
});

test('R-49: totéž, když uživatel ze dvou sloupců s měnou vybere měnu ceny', () => {
  const text = radkySouboru('Date,Type,Symbol,Quantity,Price,Currency,Total,Currency',
    `${CEZ_NAKUP},CZK`, `${AAPL_NAKUP},CZK`, `${KB_NAKUP},CZK`, `${CEZ_PRODEJ},CZK`, `${AAPL_PRODEJ},CZK`);
  assert.match(pruvodce(text, (m) => { m.sloupce.mena = 'Currency'; }).chyby, /v měně USD/);
  // správný sloupec: žádná otázka, daň 0 Kč
  const spravne = pruvodce(text, (m) => { m.sloupce.mena = 'Currency (2)'; });
  assert.deepEqual([spravne.chyby, spravne.dan], ['', 0]);
});

test('R-49: kdo potvrdí, že je částka opravdu v dolarech, dostane ji v dolarech', () => {
  const p = pruvodce(VSTUP_T, (m, t) => { m.menaPotvrzena = otazkaNaMenu(t, m).klic; });
  assert.equal(p.chyby, '');
  assert.equal(p.v.transakce.filter((t) => t.mena === 'USD').length, 2);
});

/* ---------- Bez zbytečných otázek ---------- */

test('R-49: smíšený soubor, kde částka sedí s cenou v každé měně, se na nic neptá', () => {
  const p = pruvodce(VSTUP_T.replace(',48000', ',2000').replace(',62000', ',3000'));
  assert.equal(p.chyby, '');
});

test('R-49: dividenda nebo poplatek v jiné měně, kde částka s cenou sedět nemusí, otázku nevyvolá', () => {
  const text = radkySouboru(HLAVICKA, CEZ_NAKUP, KB_NAKUP, CEZ_PRODEJ, '2026-04-01,Dividend,AAPL,10,0.25,USD,2.13', '2026-04-02,Fee,AAPL,1,5,USD,4');
  assert.equal(pruvodce(text).otazka, null);
});

test('R-49: pár korunových řádků, které nesedí, otázku nevyvolá, když většina korunových sedí', () => {
  const p = pruvodce(radkySouboru(HLAVICKA, CEZ_NAKUP, KB_NAKUP, CEZ_PRODEJ, '2026-05-01,Sell,KB,1,900,CZK,800'));
  assert.equal(p.chyby, '');
});
