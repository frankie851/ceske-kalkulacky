// Formáty výpisů: vzorová šablona, průvodce mapováním sloupců a přednastavené formáty.
// Přednastavené formáty jsou postavené podle dokumentace platforem a tady vyzkoušené jen na
// VYMYŠLENÝCH souborech (src/js/vypisy/vzory). Na skutečném exportu ověřené nejsou.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nactiSoubor, navrhniMapovani, chybyMapovani, prevedMapovanim, navrhniTyp, poznejFormat, FORMATY, SABLONA_HLAVICKA, POLE } from '../../../src/js/vypisy/formaty.js';
import { nactiTabulku, rozdelCsv } from '../../../src/js/vypisy/csv.js';
import { cti, H } from './pomocnik.mjs';

const vzor = (nazev) => cti(`src/js/vypisy/vzory/${nazev}`);
/** Počet neprázdných řádků souboru. */
const radku = (text) => text.split(/\r?\n/).filter((r) => r.trim() !== '').length;

test('vzorová šablona: hlavička odpovídá modulu a všechny vzorové řádky se převedou', () => {
  const text = vzor('sablona.csv');
  assert.equal(text.split('\n')[0], SABLONA_HLAVICKA.join(';'));
  assert.equal(H, SABLONA_HLAVICKA.join(';'));
  const v = nactiSoubor({ nazev: 'sablona.csv', text });
  assert.equal(v.stav, 'hotovo');
  assert.equal(v.format.id, 'sablona');
  assert.equal(v.transakce.length, radku(text) - 1);
  assert.equal(v.nerozpoznane.length, 0);
  const smena = v.transakce.find((t) => t.typ === 'smena');
  assert.deepEqual([smena.aktivum, smena.mnozstvi, smena.mena, smena.protihodnota, smena.hodnota, smena.menaHodnoty], ['ETH', 0.5, 'BTC', 0.02, 45000, 'CZK']);
  const etf = v.transakce.find((t) => t.aktivum === 'VWCE');
  assert.deepEqual([etf.druh, etf.mena, etf.protihodnota, etf.poplatek, etf.menaPoplatku], ['cenny-papir', 'EUR', 1800, 2, 'EUR']);
});

test('soubor s nerozpoznanými řádky: žádný řádek nezmizí, každý má číslo řádku a důvod', () => {
  const text = [
    H,
    '2026-01-05;nakup;krypto;BTC;0,1;200000;CZK;;;;;Burza;',     // v pořádku
    '2026-01-06;margin call;krypto;BTC;0,1;200000;CZK;;;;;Burza;', // neznámý typ
    'vloni v létě;nakup;krypto;BTC;0,1;200000;CZK;;;;;Burza;',     // nečitelné datum
    '2026-01-08;nakup;krypto;BTC;hodně;200000;CZK;;;;;Burza;',     // nečitelné číslo
    '2026-01-09;prodej;krypto;;0,1;200000;CZK;;;;;Burza;',         // chybí aktivum
    '2026-01-10;prodej;krypto;BTC;0,1;200000;;;;;;Burza;',         // protihodnota bez měny
    '2026-01-11;prodej;krypto;BTC;0,1;210000;CZK;;;;;Burza;',      // v pořádku
  ].join('\n');
  const v = nactiSoubor({ nazev: 'chyby.csv', text });
  assert.equal(v.transakce.length, 2);
  assert.equal(v.nerozpoznane.length, 5);
  assert.deepEqual(v.nerozpoznane.map((n) => n.radek), [3, 4, 5, 6, 7]);
  for (const n of v.nerozpoznane) assert.ok(n.duvod && n.text, 'důvod i původní text řádku');
  assert.match(v.nerozpoznane[0].duvod, /Neznámý typ „margin call“/);
  assert.equal(v.transakce.length + v.nerozpoznane.length + v.vynechane.length, radku(text) - 1, 'každý datový řádek je právě v jednom seznamu');
  assert.equal(v.radku, radku(text) - 1);
});

test('ukázková data stránky: všech 11 řádků se přečte, neznámý typ navíc se ohlásí', () => {
  const text = vzor('ukazka.csv');
  const v = nactiSoubor({ nazev: 'ukazka.csv', text });
  assert.equal(v.transakce.length, 11);
  // S nepřečteným řádkem by od R-69 měl výsledek ukázky výhrady hned při otevření stránky.
  assert.deepEqual([v.nerozpoznane, v.vynechane], [[], []]);
  const s = nactiSoubor({ nazev: 'x.csv', text: `${text.trimEnd()}\n2026-03-01 12:00;futures;krypto;BTC;1;50000;CZK;;;;;Burza A;obchod s derivátem\n` });
  assert.equal(s.transakce.length, 11);
  assert.deepEqual(s.nerozpoznane.map((n) => [n.radek, n.duvod]), [[13, 'Neznámý typ „futures“.']]);
});

test('průvodce mapováním: neznámý soubor se nepřevede sám, navrhne se mapování k potvrzení', () => {
  // Vymyšlený export s anglickými názvy sloupců (není to formát žádné konkrétní burzy).
  const text = [
    'Timestamp,Transaction Type,Asset,Quantity Transacted,Price Currency,Price at Transaction,Subtotal,Fees and/or Spread,Notes',
    '2025-03-01T10:00:00Z,Buy,BTC,0.01,EUR,80000,800.00,3.99,Bought 0.01 BTC',
    '2025-07-01T10:00:00Z,Sell,BTC,0.004,EUR,95000,380.00,1.99,Sold 0.004 BTC',
    '2025-08-01T10:00:00Z,Send,BTC,0.002,EUR,96000,192.00,0,Sent to wallet',
    '2025-09-01T10:00:00Z,Staking Income,ETH,0.001,EUR,3000,3.00,0,',
    '2025-10-01T10:00:00Z,Learning Reward,GRT,5,EUR,0.1,0.50,0,',
    '2025-11-01T10:00:00Z,Vault Unlock,BTC,0.001,EUR,90000,90.00,0,',
  ].join('\n');
  assert.equal(poznejFormat(text), null);
  const v = nactiSoubor({ nazev: 'export.csv', text });
  assert.equal(v.stav, 'mapovani');
  const n = v.navrh;
  assert.deepEqual(
    [n.sloupce.datum, n.sloupce.typ, n.sloupce.aktivum, n.sloupce.mnozstvi, n.sloupce.protihodnota, n.sloupce.mena, n.sloupce.poplatek, n.sloupce.cenaZaKus, n.sloupce.poznamka],
    ['Timestamp', 'Transaction Type', 'Asset', 'Quantity Transacted', 'Subtotal', 'Price Currency', 'Fees and/or Spread', 'Price at Transaction', 'Notes'],
  );
  assert.deepEqual(n.typy, { Buy: 'nakup', Sell: 'prodej', Send: 'prevod-ven', 'Staking Income': 'odmena', 'Learning Reward': 'odmena', 'Vault Unlock': null });
  assert.equal(n.desetinna, '.');
  // Dokud uživatel neurčí, co znamená „Vault Unlock“, průvodce to hlásí.
  assert.match(chybyMapovani(n).join(' '), /Vault Unlock/);
  // Uživatel typ přeskočí (vnitřní přesun) a mapování potvrdí.
  // Druh v souboru není, vybere ho také (revize R-04: nic se nepředvoluje).
  assert.match(chybyMapovani({ ...n, typy: { ...n.typy, 'Vault Unlock': 'preskocit' } }).join(' '), /Vyber, jestli jsou v souboru kryptoaktiva, nebo cenné papíry/);
  const mapovani = { ...n, typy: { ...n.typy, 'Vault Unlock': 'preskocit' }, pevne: { ...n.pevne, druh: 'kryptoaktivum', platforma: 'Moje burza' } };
  assert.deepEqual(chybyMapovani(mapovani), []);
  const h = nactiSoubor({ nazev: 'export.csv', text }, { mapovani });
  assert.equal(h.stav, 'hotovo');
  assert.equal(h.transakce.length, 5);
  assert.equal(h.vynechane.length, 1);
  assert.equal(h.nerozpoznane.length, 0);
  const nakup = h.transakce[0];
  assert.deepEqual([nakup.typ, nakup.cas, nakup.aktivum, nakup.mnozstvi, nakup.protihodnota, nakup.mena, nakup.poplatek, nakup.menaPoplatku, nakup.platforma],
    ['nakup', '2025-03-01T11:00:00', 'BTC', 0.01, 800, 'EUR', 3.99, 'EUR', 'Moje burza']);
});

test('průvodce mapováním: povinná pole a měna protihodnoty', () => {
  const t = nactiTabulku('kdy;co;kolik;za\n1.2.2026;BTC;0,5;100000\n');
  const n = navrhniMapovani(t.hlavicka, t.radky);
  const chyby = chybyMapovani(n);
  for (const pole of ['datum', 'typ', 'aktivum', 'mnozstvi']) assert.ok(chyby.some((c) => c.includes(POLE[pole].nazev)), pole);
  // ruční mapování včetně jedné měny pro celý soubor a jednoho typu pro všechny řádky nejde bez sloupce typu
  const m = { ...n, sloupce: { ...n.sloupce, datum: 'kdy', aktivum: 'co', mnozstvi: 'kolik', protihodnota: 'za' } };
  assert.ok(chybyMapovani(m).some((c) => c.includes('měn')));
  // cena za kus místo protihodnoty celkem
  const t2 = nactiTabulku('datum;typ;aktivum;mnozstvi;cena\n2026-02-01;nakup;BTC;0,5;2000000\n');
  const n2 = navrhniMapovani(t2.hlavicka, t2.radky);
  assert.equal(n2.sloupce.cenaZaKus, 'cena');
  const v2 = prevedMapovanim(t2, { ...n2, pevne: { ...n2.pevne, mena: 'CZK', druh: 'kryptoaktivum' } });
  assert.equal(v2.surove[0].protihodnota, 1000000);
});

test('návrh typu podle textu ve sloupci', () => {
  const ocekavane = { Nákup: 'nakup', BUY: 'nakup', 'Advanced Trade Sell': 'prodej', Prodej: 'prodej', Deposit: 'vklad', Vklad: 'vklad', Withdrawal: 'vyber', 'Výběr': 'vyber', Convert: 'smena', 'Směna': 'smena', Dividend: 'dividenda', 'Staking reward': 'odmena', Airdrop: 'odmena', 'Něco úplně jiného': null };
  for (const [text, typ] of Object.entries(ocekavane)) assert.equal(navrhniTyp(text), typ, text);
});

/* ---------- Kraken – Ledger (neověřeno na skutečném exportu) ---------- */
test('Kraken Ledger: vymyšlený soubor podle dokumentace', () => {
  const text = vzor('kraken-ledger.csv');
  const f = poznejFormat(text);
  assert.equal(f.id, 'kraken-ledger');
  assert.equal(f.overeno, false, 'formát je označený jako neověřený na skutečném exportu');
  const v = nactiSoubor({ nazev: 'ledgers.csv', text });
  // 13 datových řádků: 3 obchody po dvou řádcích (6), odměna, výběr = 8 řádků v 5 transakcích;
  // 2 nerozpoznané (margin, neznámý typ); 3 vynechané (vklad eur, dva vnitřní přesuny)
  assert.equal(v.transakce.length, 5);
  assert.equal(v.nerozpoznane.length, 2);
  assert.equal(v.vynechane.length, 3);
  assert.equal(v.transakce.reduce((s, t) => s + t.radky.length, 0) + v.nerozpoznane.length + v.vynechane.length, radku(text) - 1);
  const podle = (typ) => v.transakce.find((t) => t.typ === typ);
  // nákup: −500 EUR (poplatek 7,50 EUR) → +0,0125 BTC; čas 09:15:30 UTC = 10:15:30 českého času
  const nakup = podle('nakup');
  assert.deepEqual([nakup.cas, nakup.aktivum, nakup.mnozstvi, nakup.protihodnota, nakup.mena, nakup.poplatek, nakup.menaPoplatku, nakup.platforma],
    ['2024-01-10T10:15:30', 'BTC', 0.0125, 500, 'EUR', 7.5, 'EUR', 'Kraken']);
  // prodej: −0,005 XXBT (starý kód bitcoinu) → +400 ZEUR, poplatek 1,04 EUR
  const prodej = podle('prodej');
  assert.deepEqual([prodej.aktivum, prodej.mnozstvi, prodej.protihodnota, prodej.mena, prodej.poplatek], ['BTC', 0.005, 400, 'EUR', 1.04]);
  // směna: −0,0025 BTC → +0,1 ETH, poplatek 0,00026 ETH stržený z přijatého → 0,09974 ETH; hodnota v měně ve výpisu není
  const smena = podle('smena');
  assert.deepEqual([smena.aktivum, smena.mnozstvi, smena.mena, smena.protihodnota, smena.hodnota], ['BTC', 0.0025, 'ETH', 0.09974, null]);
  // odměna ze stakingu: ETH.S se bere jako ETH
  assert.deepEqual([podle('odmena').aktivum, podle('odmena').mnozstvi], ['ETH', 0.001]);
  // výběr: 0,004 BTC a poplatek 0,0001 BTC
  assert.deepEqual([podle('vyber').mnozstvi, podle('vyber').poplatek, podle('vyber').menaPoplatku], [0.004, 0.0001, 'BTC']);
  assert.match(v.nerozpoznane.map((n) => n.duvod).join(' | '), /margin.*nepočítá.*\| Neznámý typ „nft_trade“/);
});

test('Kraken Ledger: obchod bez druhého řádku se neodhaduje, skončí mezi nerozpoznanými', () => {
  const text = '"txid","refid","time","type","subtype","aclass","asset","wallet","amount","fee","balance"\n"L1","R1","2025-01-01 10:00:00","trade","","currency","XXBT","spot / main","-0.01","0","0"\n';
  const v = nactiSoubor({ nazev: 'ledgers.csv', text });
  assert.equal(v.transakce.length, 0);
  assert.equal(v.nerozpoznane.length, 1);
});

/* ---------- Interactive Brokers – Activity Statement (neověřeno na skutečném exportu) ---------- */
test('IBKR Activity Statement: vymyšlený soubor podle příručky', () => {
  const text = vzor('ibkr-activity.csv');
  const f = poznejFormat(text);
  assert.equal(f.id, 'ibkr-activity');
  assert.equal(f.overeno, false);
  const v = nactiSoubor({ nazev: 'activity.csv', text });
  assert.equal(v.transakce.length, 4);
  const [nakup, prodej, etf, dividenda] = v.transakce;
  // kladné množství = nákup; Proceeds −1855 USD, poplatek −1 USD
  assert.deepEqual([nakup.typ, nakup.druh, nakup.aktivum, nakup.mnozstvi, nakup.protihodnota, nakup.mena, nakup.poplatek, nakup.cas],
    ['nakup', 'cenny-papir', 'AAPL', 10, 1855, 'USD', 1, '2025-01-15T10:30:00']);
  // záporné množství = prodej
  assert.deepEqual([prodej.typ, prodej.mnozstvi, prodej.protihodnota, prodej.mena], ['prodej', 4, 800, 'USD']);
  assert.deepEqual([etf.aktivum, etf.mena, etf.protihodnota, etf.poplatek], ['VWCE', 'EUR', 330, 1.25]);
  assert.deepEqual([dividenda.typ, dividenda.aktivum, dividenda.protihodnota], ['dividenda', 'AAPL', 2.5]);
  // opce a štěpení akcií nástroj nepočítá: jsou vidět mezi nerozpoznanými
  assert.equal(v.nerozpoznane.length, 2);
  assert.match(v.nerozpoznane[0].duvod, /Equity and Index Options/);
  assert.match(v.nerozpoznane[1].duvod, /Korporátní akce/);
  // součtové řádky, směna měn, vklad peněz, srážková daň a přehledové části jsou vynechané s důvodem
  const datovych = rozdelCsv(text, ',').filter((r) => r.bunky.join('') !== '' && r.bunky[1] !== 'Header').length;
  assert.equal(v.radku, datovych, 'každý řádek kromě hlaviček je v některém seznamu');
});

test('každý přednastavený formát má vzorový soubor, popis a u formátů platforem odkaz na dokumentaci', () => {
  for (const f of FORMATY) {
    assert.ok(f.popis && f.nazev, f.id);
    const text = vzor(f.vzor);
    assert.equal(poznejFormat(text).id, f.id, `vzor ${f.vzor} pozná formát ${f.id}`);
    if (f.platforma) {
      assert.equal(f.overeno, false, `${f.id}: neověřeno na skutečném exportu`);
      assert.ok(f.dokumentace.length > 0 && f.urovenDokladu, `${f.id}: dokumentace a úroveň doložení`);
    }
  }
});

/* ---------- Čísla, která jdou číst dvěma způsoby ---------- */

test('číslo „45,000“ bez dalšího vodítka: průvodce neodhaduje a chce desetinnou značku', async () => {
  const { nejednoznacnaCisla, chybyMapovani, navrhniMapovani } = await import('../../../src/js/vypisy/formaty.js');
  const { nactiTabulku } = await import('../../../src/js/vypisy/csv.js');
  const t = nactiTabulku('Date,Type,Asset,Amount,Total,Currency\n2026-01-05,BUY,XYZ,"1,234","45,000",USD\n');
  const navrh = navrhniMapovani(t.hlavicka, t.radky);
  navrh.sloupce = { ...navrh.sloupce, datum: 'Date', typ: 'Type', aktivum: 'Asset', mnozstvi: 'Amount', protihodnota: 'Total', mena: 'Currency' };
  navrh.typy = { BUY: 'nakup' };
  navrh.pevne.druh = 'cenny-papir';
  assert.equal(navrh.desetinna, 'auto');
  assert.deepEqual(nejednoznacnaCisla(t, navrh), ['1,234', '45,000']);
  assert.match(chybyMapovani(navrh, t).join(' '), /„1,234“, „45,000“ jdou přečíst dvěma způsoby/);
  // Po výběru desetinné značky chyba zmizí a čísla se čtou podle ní.
  // Očekávání změněné kvůli R-52 a R-59: u cenných papírů v cizí měně bez ceny za kus se průvodce ještě zeptá na měnu částky.
  const { otazkaNaMenu } = await import('../../../src/js/vypisy/formaty.js');
  assert.match(chybyMapovani({ ...navrh, desetinna: '.' }, t).join(' '), /^Ve sloupci „Currency“ je měna USD a v souboru není cena za kus/);
  assert.deepEqual(chybyMapovani({ ...navrh, desetinna: '.', menaPotvrzena: otazkaNaMenu(t, navrh).klic }, t), []);
  const us = nactiSoubor({ nazev: 'us.csv', text: 'Date,Type,Asset,Amount,Total,Currency\n2026-01-05,BUY,XYZ,"1,234","45,000",USD\n' }, { mapovani: { ...navrh, desetinna: '.' } });
  assert.deepEqual([us.transakce[0].mnozstvi, us.transakce[0].protihodnota], [1234, 45000]);
  const cz = nactiSoubor({ nazev: 'cz.csv', text: 'Date,Type,Asset,Amount,Total,Currency\n2026-01-05,BUY,XYZ,"1,234","45,000",USD\n' }, { mapovani: { ...navrh, desetinna: ',' } });
  assert.deepEqual([cz.transakce[0].mnozstvi, cz.transakce[0].protihodnota], [1.234, 45]);
});

test('číslo začínající nulou (0,001) a číslo s jasnou desetinnou částí dvojznačné nejsou', async () => {
  const { nejednoznacnaCisla, navrhniMapovani } = await import('../../../src/js/vypisy/formaty.js');
  const { nactiTabulku } = await import('../../../src/js/vypisy/csv.js');
  const t = nactiTabulku('datum;typ;aktivum;mnozstvi;protihodnota;mena\n2026-01-05;nakup;BTC;0,001;2500;CZK\n2026-01-06;nakup;BTC;0,015;37500,50;CZK\n');
  const navrh = navrhniMapovani(t.hlavicka, t.radky);
  assert.equal(navrh.desetinna, ',');
  assert.deepEqual(nejednoznacnaCisla(t, navrh), []);
  assert.deepEqual(nejednoznacnaCisla(t, { ...navrh, desetinna: 'auto' }), []);
});

test('šablona s částkou „100.000“ se nenačte naslepo: vrátí se do průvodce', () => {
  const text = 'datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;poplatek;mena_poplatku;hodnota;mena_hodnoty;platforma;poznamka\n'
    + '2026-03-01;nakup;krypto;BTC;1;100.000;CZK;;;;;X;\n';
  const v = nactiSoubor({ nazev: 's.csv', text });
  assert.equal(v.stav, 'mapovani');
  assert.equal(v.navrh.jeSablona, true);
  // Uživatel řekne, že desetinná je čárka → tečka je oddělovač tisíců → 100 000 Kč
  const hotovo = nactiSoubor({ nazev: 's.csv', text }, { mapovani: { ...v.navrh, desetinna: ',' } });
  assert.equal(hotovo.transakce[0].protihodnota, 100000);
});

test('datum „03/04/2025“ jde číst dvěma způsoby: šablona se vrátí do průvodce, tečky a ISO zápis ne', async () => {
  const { nejednoznacnaData, chybyMapovani } = await import('../../../src/js/vypisy/formaty.js');
  const hlava = 'datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;poplatek;mena_poplatku;hodnota;mena_hodnoty;platforma;poznamka\n';
  const text = `${hlava}03/04/2025;nakup;krypto;BTC;1;100000;CZK;;;;;X;\n05/04/2026;prodej;krypto;BTC;1;150000;CZK;;;;;X;\n`;
  const v = nactiSoubor({ nazev: 'd.csv', text });
  assert.equal(v.stav, 'mapovani');
  assert.deepEqual(nejednoznacnaData(v.tabulka, v.navrh), ['03/04/2025', '05/04/2026']);
  assert.match(chybyMapovani(v.navrh, v.tabulka).join(' '), /nejde poznat, jestli je první den, nebo měsíc/);
  // Uživatel vybere pořadí: nákup je buď 3. dubna, nebo 4. března
  const dmy = nactiSoubor({ nazev: 'd.csv', text }, { mapovani: { ...v.navrh, poradiData: 'dmy' } });
  const mdy = nactiSoubor({ nazev: 'd.csv', text }, { mapovani: { ...v.navrh, poradiData: 'mdy' } });
  assert.equal(dmy.transakce[0].datum, '2025-04-03');
  assert.equal(mdy.transakce[0].datum, '2025-03-04');
  // Jiný řádek pořadí prozradí (25/04/2025 může být jen den první) → na nic se neptáme
  const jasne = nactiSoubor({ nazev: 'j.csv', text: `${hlava}03/04/2025;nakup;krypto;BTC;1;100000;CZK;;;;;X;\n25/04/2025;nakup;krypto;BTC;1;100000;CZK;;;;;X;\n` });
  assert.equal(jasne.stav, 'hotovo');
  assert.equal(jasne.transakce[0].datum, '2025-04-03');
  // Tečky (český zápis) a ISO jsou jednoznačné
  for (const d of ['3.4.2025', '2025-04-03', '3. 4. 2025']) {
    assert.equal(nactiSoubor({ nazev: 't.csv', text: `${hlava}${d};nakup;krypto;BTC;1;100000;CZK;;;;;X;\n` }).stav, 'hotovo', d);
  }
});
