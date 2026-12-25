Větev: `claude/wonderful-faraday-a3ye68`

# Zpráva ke kroku 02: DAC8 zrcadlo a Hlídač časového testu

Zadání: `docs/zadani/02-zadani.md`. Zdroje a stav pravidel: `docs/zdroje/02-zdroje.md`.

Zadání chtělo větev `feature/02-dac8-a-casovy-test`. Prostředí, ve kterém práce běžela, dovoluje odesílat jen do větve `claude/wonderful-faraday-a3ye68`, proto je práce tam. Větev vychází z `main` (commit `ea4aa6e`).

## Průběh

Předávka pro případ, že práci dokončí někdo jiný. Řazeno podle částí zadání.

### 1. Ověření pravidel – hotovo

- Vše je v `docs/zdroje/02-zdroje.md` (co, hodnota, odkaz, datum, stav).
- Stav zákona k DAC8 je na jednom místě: záznam `dac8` v `src/_data/zmeny2027.json`. Čte ho průvodce „Co se mění v roce 2027“ i oba nástroje.
- Parametry společné se Zdaním to? jsou doplněné v `src/nastroje/zdanim-to/rules.json`: hranice vyšší sazby pro roky 2026 a 2027 (`dane.sazba.vyssiSazba.hranice`), způsoby přiřazení nákupů (`prodeje.prirazeni`), počítání dnů a den nabytí (`prodeje.casovyTest.pocitani`, `denNabyti`), dopočet jednotného kurzu (`kurzy.jednotnyVypocet`).

### 2. Import – hotovo (výpočetní část)

- `src/js/vypisy/csv.js`, `hodnoty.js`, `transakce.js`, `formaty.js`: čtení CSV, čísla a časy, jednotný záznam, vzorová šablona, průvodce mapováním, formáty Kraken Ledger a IBKR Activity Statement.
- Vzorové a testovací soubory: `src/js/vypisy/vzory/`.
- Kurzy ČNB: `src/js/vypisy/kurzy-data.js` (vyrábí `tools/vypisy/aktualizuj-kurzy.mjs`), přepočet v `kurzy.js`.

### 3. Párování – hotovo (výpočetní část)

- `prevody.js` (návrh dvojic výběr → vklad), `oceneni.js` (hodnota v Kč, „chybí ocenění“), `loty.js` (nákupy a jejich přiřazení k prodejům), `dan.js` (předá kusy prodejů pravidlům Zdaním to?), `jadro.js` (všechno dohromady ze stavu stránky).

### 4. DAC8 zrcadlo – rozpracováno

- Hotovo: `src/nastroje/dac8-zrcadlo/dac8.js`, `rules.json`, testy.
- Zbývá: stránka, ovládání, ukázka při sestavení webu.

### 5. Hlídač časového testu – rozpracováno

- Hotovo: `src/nastroje/hlidac-casoveho-testu/hlidac.js`, `rules.json`, testy.
- Zbývá: stránka, ovládání, ukázka při sestavení webu.

### 6. Testy – rozpracováno

- Hotovo: `test/sdilene/vypisy/*.test.js` (základ, formáty, 26 scénářů s ručně rozepsaným očekáváním) a testy obou nástrojů. `npm test` prochází.
- Zbývá: testy v prohlížeči (žádný síťový požadavek s daty, šířka 375 px), `npm run kontrola`.
