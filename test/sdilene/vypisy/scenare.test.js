// Scénáře s ručně rozepsaným očekáváním (definice hotovo kroku 02).
// Každý scénář jde celou cestou: řádky vzorové šablony → jednotné záznamy → ocenění v Kč → loty
// → kusy prodejů → pravidla kalkulačky Zdaním to? (časový test, limit 100 000 Kč, daň 15 %).
// Očekávání jsou spočítaná ručně v komentáři u každého scénáře, ne opsaná z výstupu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spocitej, pripravKurzy } from '../../../src/js/vypisy/jadro.js';
import { vyhodnotRok } from '../../../src/js/vypisy/dan.js';
import { soubor, stavZ, vypocet, kurzy, KURZY_DATA, VYPISY, DANE, bliz } from './pomocnik.mjs';

const zavery = (r) => r.kusy.map((k) => k.zaver);

/* ---------- Časový test: den před, v den a den po osvobození ---------- */
// Nákup 10. 5. 2023, 1 BTC za 200 000 Kč. Doba 3 let končí 10. 5. 2026 (výroční den).
// Zákon chce, aby doba 3 roky PŘESÁHLA, proto je prodej osvobozený nejdřív 11. 5. 2026.
// Příjem 500 000 Kč je nad limitem 100 000 Kč, takže limit do toho nemluví.
const NAKUP_2023 = '2023-05-10;nakup;krypto;BTC;1;200000;CZK;;;;;Burza;';

test('1. prodej den před osvobozením (ve výroční den nákupu) se daní', () => {
  // zisk 500 000 − 200 000 = 300 000 Kč; daň 15 % = 45 000 Kč
  const { rokVysledek: r } = vypocet([NAKUP_2023, '2026-05-10;prodej;krypto;BTC;1;500000;CZK;;;;;Burza;'], 2026);
  assert.deepEqual(zavery(r), ['zdanitelne']);
  assert.equal(r.vysledek.zdanitelnyRozdil, 300000);
  assert.equal(r.vysledek.orientacniDan, 45000);
});

test('2. prodej v den osvobození (den po třetím výročí) je osvobozený časovým testem', () => {
  const { rokVysledek: r } = vypocet([NAKUP_2023, '2026-05-11;prodej;krypto;BTC;1;500000;CZK;;;;;Burza;'], 2026);
  assert.deepEqual(zavery(r), ['osvobozeno-cas']);
  assert.equal(r.vysledek.orientacniDan, 0);
});

test('3. prodej den po dni osvobození je osvobozený časovým testem', () => {
  const { rokVysledek: r } = vypocet([NAKUP_2023, '2026-05-12;prodej;krypto;BTC;1;500000;CZK;;;;;Burza;'], 2026);
  assert.deepEqual(zavery(r), ['osvobozeno-cas']);
  assert.equal(r.vysledek.orientacniDan, 0);
});

/* ---------- Roční limit 100 000 Kč: těsně pod, přesně na, těsně nad ---------- */
// Dva nákupy v roce 2025 (držba pod 3 roky): 1 ETH za 30 000 Kč a 1 ETH za 20 000 Kč.
// Dva prodeje v roce 2026: první za 60 000 Kč, druhý podle scénáře. Úhrn příjmů se sčítá.
const NAKUPY_2025 = ['2025-02-01;nakup;krypto;ETH;1;30000;CZK;;;;;Burza;', '2025-03-01;nakup;krypto;ETH;1;20000;CZK;;;;;Burza;'];
const PRODEJ_60 = '2026-04-01;prodej;krypto;ETH;1;60000;CZK;;;;;Burza;';

test('4. příjmy těsně pod limitem (99 999 Kč) jsou osvobozené', () => {
  // úhrn 60 000 + 39 999 = 99 999 Kč ≤ 100 000 Kč → vše osvobozeno, daň 0
  const { rokVysledek: r } = vypocet([...NAKUPY_2025, PRODEJ_60, '2026-09-01;prodej;krypto;ETH;1;39999;CZK;;;;;Burza;'], 2026);
  assert.equal(r.vysledek.uhrny.kryptoaktivum.uhrnProTest, 99999);
  assert.deepEqual(zavery(r), ['osvobozeno-limit', 'osvobozeno-limit']);
  assert.equal(r.vysledek.orientacniDan, 0);
});

test('5. příjmy přesně na limitu (100 000 Kč) jsou osvobozené – limit se nesmí PŘESÁHNOUT', () => {
  const { rokVysledek: r } = vypocet([...NAKUPY_2025, PRODEJ_60, '2026-09-01;prodej;krypto;ETH;1;40000;CZK;;;;;Burza;'], 2026);
  assert.equal(r.vysledek.uhrny.kryptoaktivum.uhrnProTest, 100000);
  assert.equal(r.vysledek.uhrny.kryptoaktivum.splneno, true);
  assert.deepEqual(zavery(r), ['osvobozeno-limit', 'osvobozeno-limit']);
  assert.equal(r.vysledek.orientacniDan, 0);
});

test('6. příjmy těsně nad limitem (100 001 Kč) se daní celé, ne jen koruna nad limit', () => {
  // úhrn 100 001 Kč > limit → oba prodeje zdanitelné
  // zisk (60 000 − 30 000) + (40 001 − 20 000) = 50 001 Kč; daň 15 % = 7 500,15 → 7 500 Kč
  const { rokVysledek: r } = vypocet([...NAKUPY_2025, PRODEJ_60, '2026-09-01;prodej;krypto;ETH;1;40001;CZK;;;;;Burza;'], 2026);
  assert.equal(r.vysledek.uhrny.kryptoaktivum.splneno, false);
  assert.deepEqual(zavery(r), ['zdanitelne', 'zdanitelne']);
  assert.equal(r.vysledek.zdanitelnyRozdil, 50001);
  assert.equal(r.vysledek.orientacniDan, 7500);
});

/* ---------- Prodej přes dva loty ---------- */
// Nákup A: 10. 1. 2022, 1 ETH za 50 000 Kč (osvobozeno od 11. 1. 2025).
// Nákup B: 1. 3. 2025, 1 ETH za 80 000 Kč (osvobozeno od 2. 3. 2028).
// Prodej 1. 6. 2026: 1,5 ETH za 300 000 Kč (200 000 Kč za kus).
const DVA_LOTY = [
  '2022-01-10;nakup;krypto;ETH;1;50000;CZK;;;;;Burza;',
  '2025-03-01;nakup;krypto;ETH;1;80000;CZK;;;;;Burza;',
  '2026-06-01;prodej;krypto;ETH;1,5;300000;CZK;;;;;Burza;',
];

test('7. prodej přes dva loty: starší kus je osvobozený, novější se daní (od nejstaršího nákupu)', () => {
  // kus 1: 1 ETH z nákupu A → příjem 200 000, náklady 50 000, po časovém testu → osvobozeno
  // kus 2: 0,5 ETH z nákupu B → příjem 100 000, náklady 40 000, zisk 60 000 → daň 9 000 Kč
  const { v, rokVysledek: r } = vypocet(DVA_LOTY, 2026);
  assert.equal(r.kusy.length, 2);
  assert.deepEqual(r.kusy.map((k) => [k.nakup, k.mnozstvi, Math.round(k.prijemKc), Math.round(k.nakladyKc)]), [['2022-01-10', 1, 200000, 50000], ['2025-03-01', 0.5, 100000, 40000]]);
  assert.deepEqual(zavery(r), ['osvobozeno-cas', 'zdanitelne']);
  assert.equal(r.vysledek.orientacniDan, 9000);
  // z nákupu B zbývá 0,5 ETH za 40 000 Kč
  const zbyle = v.loty.filter((l) => l.zbyva > 0);
  assert.equal(zbyle.length, 1);
  assert.ok(bliz(zbyle[0].zbyva, 0.5, 1e-9) && bliz(zbyle[0].zbyva * zbyle[0].jednotkovaCena, 40000));
});

test('8. prodej přes dva loty průměrnou cenou: kusy stejné, cena za kus je průměr (rozdíl proti FIFO je vidět)', () => {
  // průměrná cena (50 000 + 80 000) / 2 = 65 000 Kč za ETH
  // kus 2: 0,5 ETH → náklady 32 500, zisk 100 000 − 32 500 = 67 500 → daň 10 125 Kč (FIFO: 9 000 Kč)
  const { rokVysledek: r } = vypocet(DVA_LOTY, 2026, { nastaveni: { metoda: 'prumer' } });
  assert.deepEqual(r.kusy.map((k) => Math.round(k.nakladyKc)), [65000, 32500]);
  assert.deepEqual(zavery(r), ['osvobozeno-cas', 'zdanitelne']);
  assert.equal(r.vysledek.orientacniDan, 10125);
});

/* ---------- Směna krypto za krypto ---------- */
// Nákup 5. 1. 2025: 2 ETH za 100 000 Kč (50 000 Kč za kus).
// Směna 1. 3. 2026: 1 ETH → 0,02 BTC, hodnota směny 120 000 Kč.
const SMENA = ['2025-01-05;nakup;krypto;ETH;2;100000;CZK;;;;;Burza;'];

test('9. směna krypto za krypto je prodej odevzdaného a nový nákup získaného', () => {
  // prodej 1 ETH: příjem 120 000, náklady 50 000, zisk 70 000 → daň 10 500 Kč
  // nový nákup 0,02 BTC za 120 000 Kč s datem 1. 3. 2026 (časový test běží znovu)
  const { v, rokVysledek: r } = vypocet([...SMENA, '2026-03-01;smena;krypto;ETH;1;0,02;BTC;;;120000;CZK;Burza;'], 2026);
  assert.deepEqual(zavery(r), ['zdanitelne']);
  assert.equal(r.vysledek.orientacniDan, 10500);
  const btc = v.loty.find((l) => l.aktivum === 'BTC');
  assert.deepEqual([btc.datum, btc.mnozstvi, btc.cenaKc, btc.puvod], ['2026-03-01', 0.02, 120000, 'smena']);
});

test('10. směna bez hodnoty v korunách: „chybí ocenění“, nic se nedopočítává a daň není jistá', () => {
  const radky = [...SMENA, '2026-03-01;smena;krypto;ETH;1;0,02;BTC;;;;;Burza;'];
  const { v, rokVysledek: r } = vypocet(radky, 2026);
  assert.equal(v.problemy.chybiOceneni.length, 1);
  assert.equal(r.kusy.length, 0, 'kus bez ocenění není v žádném součtu');
  assert.equal(r.mimoSoucty.length, 1);
  assert.equal(r.neuplne.danNeurcena, true);
  assert.equal(v.loty.find((l) => l.aktivum === 'BTC').cenaKc, null);
  // po doplnění hodnoty uživatelem vyjde totéž jako ve scénáři 9
  const id = v.problemy.chybiOceneni[0].id;
  const { rokVysledek: r2 } = vypocet(radky, 2026, { rucniOceneni: { [id]: 120000 } });
  assert.equal(r2.vysledek.orientacniDan, 10500);
  assert.equal(r2.neuplne.danNeurcena, false);
});

/* ---------- Převod mezi vlastními účty ---------- */
// Nákup 1. 2. 2024: 1 BTC za 1 000 000 Kč na Burze A. 1. 4. 2026 výběr 1 BTC z Burzy A,
// o 40 minut později vklad 0,9995 BTC na Burzu B (0,0005 BTC síťový poplatek).
const PREVOD = [
  '2024-02-01;nakup;krypto;BTC;1;1000000;CZK;;;;;Burza A;',
  '2026-04-01 10:00;vyber;krypto;BTC;1;;;;;;;Burza A;',
  '2026-04-01 10:40;vklad;krypto;BTC;0,9995;;;;;;;Burza B;',
];

test('11. převod mezi vlastními účty není prodej a nákup si nechává původní datum', () => {
  const { v, rokVysledek: r } = vypocet(PREVOD, 2026);
  assert.equal(v.navrhy.length, 1);
  assert.ok(bliz(v.navrhy[0].rozdil, 0.0005, 1e-9));
  assert.equal(v.prevody.platne[0].cekaNaPotvrzeni, true, 'návrh čeká na potvrzení uživatelem');
  assert.equal(v.realizace.length, 0, 'žádný prodej');
  assert.equal(r.vysledek.orientacniDan, 0);
  assert.deepEqual([v.loty[0].datum, Math.round(v.loty[0].zbyva * 1e4) / 1e4], ['2024-02-01', 0.9995]);
});

test('12. zrušený návrh převodu: výběr pořád není prodej; „odešlo z majetku“ ubere kusy bez daně', () => {
  const klic = spocitej(stavZ(PREVOD), { kurzy, vypisy: VYPISY }).navrhy[0].klic;
  const zruseno = spocitej(stavZ(PREVOD, { rozhodnuti: { [klic]: 'zruseno' } }), { kurzy, vypisy: VYPISY });
  assert.equal(zruseno.realizace.length, 0);
  assert.equal(zruseno.problemy.vyberyBezParu.length, 1);
  assert.equal(zruseno.problemy.vkladyBezParu.length, 1);
  assert.equal(zruseno.loty[0].zbyva, 1, 'výchozí povaha výběru: pořád moje, kusy zůstávají');
  const idVyberu = zruseno.problemy.vyberyBezParu[0].id;
  const pryc = spocitej(stavZ(PREVOD, { rozhodnuti: { [klic]: 'zruseno' }, povahy: { [idVyberu]: 'pryc' } }), { kurzy, vypisy: VYPISY });
  assert.equal(pryc.realizace.length, 0);
  assert.equal(pryc.odchody.length, 1);
  assert.equal(pryc.loty[0].zbyva, 0);
});

/* ---------- Cizí měna ---------- */
// Nákup 15. 3. 2024: 20 ks AAPL za 4 000 USD. Prodej v sobotu 14. 6. 2025: 20 ks za 6 000 USD.
const CIZI = ['2024-03-15;nakup;cenný papír;AAPL;20;4000;USD;;;;;Broker;', '2025-06-14;prodej;cenný papír;AAPL;20;6000;USD;;;;;Broker;'];

test('13. cizí měna denním kurzem ČNB (víkend bere páteční kurz)', () => {
  // nákup: 4 000 × 23,093 (kurz 15. 3. 2024) = 92 372 Kč
  // prodej: 6 000 × 21,570 (kurz z pátku 13. 6. 2025) = 129 420 Kč
  // zisk 37 048 Kč; daň 15 % = 5 557,20 → 5 557 Kč
  const { v, rokVysledek: r } = vypocet(CIZI, 2025);
  const prodej = v.ocenene.find((t) => t.typ === 'prodej');
  assert.deepEqual([prodej.oceneni.kurz, prodej.oceneni.den], [21.57, '2025-06-13']);
  assert.ok(bliz(r.kusy[0].prijemKc, 129420) && bliz(r.kusy[0].nakladyKc, 92372));
  assert.equal(r.kusy[0].typZT, 'cenny-papir');
  assert.equal(r.vysledek.zdanitelnyRozdil, 37048);
  assert.equal(r.vysledek.orientacniDan, 5557);
});

test('14. cizí měna jednotným kurzem dá jiný výsledek (volba je na uživateli)', () => {
  // prodej: 6 000 × 21,84 (jednotný kurz 2025, pokyn GFŘ-D-75) = 131 040 Kč
  // nákup: 4 000 × 23,28 (jednotný kurz 2024) = 93 120 Kč
  // zisk 37 920 Kč; daň 15 % = 5 688 Kč (denním kurzem 5 557 Kč)
  const { rokVysledek: r } = vypocet(CIZI, 2025, { nastaveni: { zpusobKurzu: 'jednotny' } });
  assert.ok(bliz(r.kusy[0].prijemKc, 131040) && bliz(r.kusy[0].nakladyKc, 93120));
  assert.equal(r.vysledek.orientacniDan, 5688);
});

test('15. jednotný kurz za rok, pro který ještě není: „chybí kurz“, ne odhad', () => {
  // Kurzy tu schválně končí 23. 12. 2026 a úřední kurz za rok 2026 chybí, aby test platil i po doplnění dalších kurzů.
  const dane = { ...DANE, kurzy: { ...DANE.kurzy, jednotny: { ...DANE.kurzy.jednotny, 2026: null } } };
  const bezKonceRoku = pripravKurzy({ ...KURZY_DATA, do: '2026-12-23' }, dane, VYPISY);
  const stav = stavZ(['2025-01-02;nakup;cenný papír;AAPL;10;2000;USD;;;;;Broker;', '2026-03-02;prodej;cenný papír;AAPL;10;3000;USD;;;;;Broker;'], { nastaveni: { zpusobKurzu: 'jednotny' } });
  const v = spocitej(stav, { kurzy: bezKonceRoku, vypisy: VYPISY });
  const r = vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt });
  assert.equal(v.problemy.chybiKurz.length, 1);
  assert.equal(r.mimoSoucty.length, 1);
  assert.equal(r.neuplne.danNeurcena, true);
});

/* ---------- Prodej bez nákupu a ruční doplnění ---------- */
const BEZ_NAKUPU = ['2026-02-01;prodej;krypto;BTC;0,5;600000;CZK;;;;;Burza;'];

test('16. prodej bez nákupu: „chybí nákup“, nepočítá se jako osvobozený ani s nulovou cenou', () => {
  const { v, rokVysledek: r } = vypocet(BEZ_NAKUPU, 2026);
  assert.equal(v.problemy.chybiNakup.length, 1);
  assert.deepEqual(zavery(r), ['nelze-urcit']);
  assert.equal(r.neuplne.danNeurcena, true);
  assert.deepEqual(r.neuplne.chybiNakup, { pocet: 1, prijemKc: 600000 });
  // do odhadu daně nevstupuje ani jako zisk 600 000 Kč (nulová cena), ani jako osvobozený
  assert.equal(r.vysledek.zdanitelnyRozdil, 0);
  // příjem se ale počítá do ročního úhrnu pro limit
  assert.equal(r.vysledek.uhrny.kryptoaktivum.uhrnProTest, 600000);
});

test('17. ruční doplnění jednoho nákupu prodej dopočítá', () => {
  // nákup 1. 1. 2025 za 300 000 Kč: držba pod 3 roky, zisk 300 000 → daň 45 000 Kč
  const nakup = { id: 'rucne-1', datum: '2025-01-01', druh: 'kryptoaktivum', aktivum: 'BTC', mnozstvi: 0.5, cenaKc: 300000 };
  const { v, rokVysledek: r } = vypocet(BEZ_NAKUPU, 2026, { rucni: [nakup] });
  assert.equal(v.problemy.chybiNakup.length, 0);
  assert.deepEqual(zavery(r), ['zdanitelne']);
  assert.equal(r.vysledek.orientacniDan, 45000);
  assert.equal(v.loty[0].rucni, true);
  // nákup 1. 1. 2022: po časovém testu, daň 0
  const { rokVysledek: r2 } = vypocet(BEZ_NAKUPU, 2026, { rucni: [{ ...nakup, datum: '2022-01-01' }] });
  assert.deepEqual(zavery(r2), ['osvobozeno-cas']);
  assert.equal(r2.vysledek.orientacniDan, 0);
});

test('18. nákup pokrývá jen část prodeje: zbytek je „chybí nákup“', () => {
  // koupeno 0,3 BTC, prodáno 0,5 BTC → kus 0,3 (zdanitelný) a kus 0,2 bez nákupu
  const { rokVysledek: r } = vypocet(['2025-06-01;nakup;krypto;BTC;0,3;150000;CZK;;;;;Burza;', ...BEZ_NAKUPU], 2026);
  assert.deepEqual(r.kusy.map((k) => [Math.round(k.mnozstvi * 10) / 10, k.problem]), [[0.3, null], [0.2, 'chybi-nakup']]);
  assert.deepEqual(zavery(r), ['zdanitelne', 'nelze-urcit']);
  // jistá část: příjem 360 000 − náklady 150 000 = 210 000 Kč
  assert.equal(r.vysledek.zdanitelnyRozdil, 210000);
  assert.equal(r.neuplne.danNeurcena, true);
});

test('19. odměna (staking) nemá nákupní cenu: prodej je „nelze určit“, ne zisk z nuly', () => {
  const { v, rokVysledek: r } = vypocet(['2026-01-10;odmena;krypto;ETH;0,1;;;;;;;Burza;', '2026-06-01;prodej;krypto;ETH;0,1;150000;CZK;;;;;Burza;'], 2026);
  assert.equal(v.souhrn.odmeny, 1);
  assert.equal(v.problemy.chybiCena.length, 1);
  assert.deepEqual(zavery(r), ['nelze-urcit']);
  assert.equal(r.neuplne.danNeurcena, true);
});

/* ---------- Kontrolní příklady ze zadání ---------- */
test('20. kontrolní příklady: 85 000 → 0; 140 000 / 90 000 po 2 letech → 7 500; po 3 letech a měsíci → 0; 100 100 / 90 000 → 1 515', () => {
  const dan = (radky) => vypocet(radky, 2026).rokVysledek.vysledek.orientacniDan;
  // příjem 85 000 Kč, držba 18 měsíců: pod limitem 100 000 Kč → 0
  assert.equal(dan(['2024-12-01;nakup;cenný papír;ETF;10;60000;CZK;;;;;Broker;', '2026-06-01;prodej;cenný papír;ETF;10;85000;CZK;;;;;Broker;']), 0);
  // příjem 140 000, nákup 90 000, držba 2 roky: základ 50 000 → 7 500
  assert.equal(dan(['2024-06-01;nakup;cenný papír;ETF;10;90000;CZK;;;;;Broker;', '2026-06-01;prodej;cenný papír;ETF;10;140000;CZK;;;;;Broker;']), 7500);
  // totéž po 3 letech a 1 měsíci: časový test → 0
  assert.equal(dan(['2023-05-01;nakup;cenný papír;ETF;10;90000;CZK;;;;;Broker;', '2026-06-01;prodej;cenný papír;ETF;10;140000;CZK;;;;;Broker;']), 0);
  // příjem 100 100, nákup 90 000, držba 2 roky: základ 10 100 → 1 515
  assert.equal(dan(['2024-06-01;nakup;cenný papír;ETF;10;90000;CZK;;;;;Broker;', '2026-06-01;prodej;cenný papír;ETF;10;100100;CZK;;;;;Broker;']), 1515);
});

/* ---------- Cenné papíry a krypto mají každý svůj limit ---------- */
test('21. cenné papíry a kryptoaktiva mají každý svůj limit 100 000 Kč', () => {
  // 90 000 Kč z ETF a 90 000 Kč z krypta: dva úhrny, oba pod limitem → daň 0
  const { rokVysledek: r } = vypocet([
    '2025-01-10;nakup;cenný papír;ETF;10;50000;CZK;;;;;Broker;', '2026-03-10;prodej;cenný papír;ETF;10;90000;CZK;;;;;Broker;',
    '2025-01-10;nakup;krypto;BTC;0,1;50000;CZK;;;;;Burza;', '2026-03-10;prodej;krypto;BTC;0,1;90000;CZK;;;;;Burza;',
  ], 2026);
  assert.deepEqual(zavery(r), ['osvobozeno-limit', 'osvobozeno-limit']);
  assert.equal(r.vysledek.orientacniDan, 0);
});

/* ---------- Stablecoin jako elektronický peněžní token ---------- */
// 5 000 USDT koupeno za 110 000 Kč, prodáno za 115 000 Kč; k tomu BTC: nákup 50 000, prodej 90 000 Kč.
const EMT = [
  '2025-06-01;nakup;krypto;USDT;5000;110000;CZK;;;;;Burza;', '2026-02-01;prodej;krypto;USDT;5000;115000;CZK;;;;;Burza;',
  '2025-06-01;nakup;krypto;BTC;0,05;50000;CZK;;;;;Burza;', '2026-02-02;prodej;krypto;BTC;0,05;90000;CZK;;;;;Burza;',
];

test('22. stablecoin jako elektronický peněžní token: do limitu se nepočítá a limitem se neosvobodí', () => {
  // USDT mimo limit → úhrn pro limit jen BTC 90 000 Kč → BTC osvobozeno
  // USDT: zisk 5 000 Kč se daní → 750 Kč
  const { rokVysledek: r } = vypocet(EMT, 2026);
  assert.deepEqual(r.kusy.map((k) => k.typZT), ['emt', 'kryptoaktivum']);
  assert.deepEqual(zavery(r), ['zdanitelne', 'osvobozeno-limit']);
  assert.equal(r.vysledek.orientacniDan, 750);
});

test('23. tentýž stablecoin jako běžné kryptoaktivum: úhrn 205 000 Kč přesáhne limit a daní se všechno', () => {
  // zisk 5 000 + 40 000 = 45 000 Kč → daň 6 750 Kč (volba je na uživateli, rozdíl je vidět)
  const { rokVysledek: r } = vypocet(EMT, 2026, { nastaveni: { stablecoinyEmt: false } });
  assert.deepEqual(zavery(r), ['zdanitelne', 'zdanitelne']);
  assert.equal(r.vysledek.orientacniDan, 6750);
});

test('24. stablecoin 1 : 1 k dolaru ocení směnu jen na výslovnou volbu uživatele', () => {
  // prodej 0,05 BTC za 4 000 USDT dne 10. 6. 2025; kurz USD 21,684 → 86 736 Kč
  const radky = ['2025-03-01;nakup;krypto;BTC;0,05;50000;CZK;;;;;Burza;', '2025-06-10;prodej;krypto;BTC;0,05;4000;USDT;;;;;Burza;'];
  const bez = spocitej(stavZ(radky), { kurzy, vypisy: VYPISY });
  assert.equal(bez.ocenene[1].typ, 'smena');
  assert.equal(bez.problemy.chybiOceneni.length, 1);
  assert.equal(bez.problemy.lzeStablecoinem, 1);
  const s = spocitej(stavZ(radky, { nastaveni: { stablecoinyParita: true } }), { kurzy, vypisy: VYPISY });
  assert.equal(s.problemy.chybiOceneni.length, 0);
  assert.ok(bliz(s.ocenene[1].hodnotaKc, 86736));
  assert.equal(s.ocenene[1].oceneni.zdroj, 'stablecoin');
});

/* ---------- Poplatky ---------- */
test('25. poplatek za nákup v korunách se přičte k ceně, poplatek za prodej se odečte jako výdaj', () => {
  // nákup 100 000 + poplatek 500; prodej 200 000, poplatek 1 000 → zisk 200 000 − 100 500 − 1 000 = 98 500 → daň 14 775
  const { rokVysledek: r } = vypocet(['2025-01-10;nakup;krypto;BTC;0,1;100000;CZK;500;CZK;;;Burza;', '2026-03-10;prodej;krypto;BTC;0,1;200000;CZK;1000;CZK;;;Burza;'], 2026);
  assert.equal(r.vysledek.zdanitelnyRozdil, 98500);
  assert.equal(r.vysledek.orientacniDan, 14775);
});

/* ---------- Víc souborů najednou ---------- */
test('26. dva soubory z různých burz se spojí do jedné zásoby (nákup na jedné, prodej na druhé)', () => {
  const s = stavZ(['2022-02-01;nakup;krypto;BTC;0,1;80000;CZK;;;;;Burza A;']);
  s.soubory.push(soubor(['2026-03-01;prodej;krypto;BTC;0,1;250000;CZK;;;;;Burza B;'], 'druha.csv'));
  const v = spocitej(s, { kurzy, vypisy: VYPISY });
  assert.equal(v.soubory.length, 2);
  const r = vyhodnotRok(v.realizace, 2026, DANE, { emt: v.emt });
  assert.deepEqual(zavery(r), ['osvobozeno-cas']);
  assert.equal(v.problemy.chybiNakup.length, 0);
});

// 27. Tentýž výpis nahraný dvakrát (nebo překrývající se výpisy)
// Soubor A: nákup 1 BTC za 100 000 Kč, prodej 1 BTC za 150 000 Kč. Soubor B je jeho kopie.
// Nástroj nic nemaže (počítá 4 transakce), ale obě dvojice ohlásí jako stejné transakce ve víc souborech.
test('27. dvakrát nahraný výpis: nástroj na stejné transakce ve dvou souborech upozorní', () => {
  const radky = ['2025-03-01 10:00;nakup;krypto;BTC;1;100000;CZK;;;;;X;', '2026-03-01 10:00;prodej;krypto;BTC;1;150000;CZK;;;;;X;'];
  const stav = stavZ(radky);
  stav.soubory.push(soubor(radky, 'kopie.csv'));
  const v = spocitej(stav, { kurzy, vypisy: VYPISY });
  assert.equal(v.transakce.length, 4);
  assert.equal(v.problemy.duplicity.length, 2);
  assert.deepEqual(v.problemy.duplicity.map((d) => d.pocet), [2, 2]);
  assert.equal(v.problemy.duplicity[0].soubory.length, 2);
  // Jeden soubor sám žádnou duplicitu nehlásí, ani když obsahuje dva stejné obchody
  const jeden = spocitej(stavZ([radky[0], radky[0]]), { kurzy, vypisy: VYPISY });
  assert.equal(jeden.problemy.duplicity.length, 0);
});
