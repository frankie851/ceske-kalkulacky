claude/jolly-dijkstra-lp7lbd

# Zpráva 01: Dohodář 2027 a Co se mi mění v roce 2027

Stav k 25. 12. 2026. Větev má jiný název než v zadání (`feature/01-zmeny-2027-a-dohodar`), protože prostředí dovoluje odesílat jen do větve uvedené na prvním řádku.

## Co je hotovo

- **Co se mi mění v roce 2027** – průvodce s nejvýš 4 obrazovkami a 26 změnami. Adresa `/dane-podnikani/co-se-mi-meni-2027/`.
- **Dohodář 2027** – kalkulačka čisté odměny z DPP a DPČ. Adresa `/prace-rodina/dohodar-2027/`.
- **Společné parametry podle roku** – `src/_data/parametry.json` (2026 a 2027), návod v `docs/jak-pridat-nastroj.md`, části 9 a 10.
- **Zdroje** – `docs/zdroje/01-zdroje.md`.

### Jak to vyzkoušet

```bash
npm ci
```

```bash
npm start
```

Pak otevři `http://localhost:8080/dane-podnikani/co-se-mi-meni-2027/` a `http://localhost:8080/prace-rodina/dohodar-2027/`.

Obsah průvodce se mění v `src/nastroje/co-se-mi-meni-2027/rules.json`. Vysvětlení polí je v klíči `_navod`.

## Co hotovo není nebo je otevřené

- Sloučení a nasazení čeká na Davida.
- Transparentní odměňování a hlášení kryptoburz (DAC8) nejsou vyhlášené. V průvodci mají štítek „V legislativním procesu“. Až se stav změní, stačí u odměňování přepsat `stavPredpisu` a `ucinnost`. DAC8 má od 28. 12. 2026 stav jen v záznamu `dac8` v `src/_data/zmeny2027.json`, odkud ho bere průvodce i DAC8 zrcadlo.
- Starší stránka `/co-se-meni-2027/` má dál svých pět změn s vlastními texty. Přibyly na ní jen odkazy na nové nástroje.

## Co se nepodařilo ověřit v primárním zdroji

- **Stav návrhů v Senátu:** web Senátu je povolený, ale automatické dotazy odmítá. Stačí ho otevřít v běžném prohlížeči. Že novela odměňování prošla Sněmovnou 9. 12. 2026 a jde do Senátu, potvrzuje MPSV. U DAC8 víme z e-Sbírky jen to, že vyhlášená není.
- **Paušální daň 2027 (9 661 Kč):** dopočet podle zákona, tabulka Finanční správy ještě nevyšla. Průvodce to u částky píše.
- **DPČ 4 500 Kč v roce 2026:** hranice plyne ze vzorce v zákoně a potvrzuje ji i přehled ČSSZ. Samostatné sdělení MPSV jsme nenašli.
- **EET „ostrý provoz od 1. 2. 2027“:** úřední zdroj mluví o lednu bez vymáhání, ne o ostrém startu v únoru. Text průvodce je podle toho.

- **Přiznání kvůli malým dohodám nad 100 000 Kč za rok:** zákon to jasně neříká a výklad Finanční správy jsme nenašli. Dohodář u takové odměny radí ověřit si to na finančním úřadě.

## Předpoklady

- Dohodář počítá jednu dohodu u jednoho zaměstnavatele, celé měsíce a stejnou odměnu každý měsíc. Studium bere jako celoroční.
- Přidaná otázka: kdo za člověka jinak platí zdravotní pojištění. Bez ní by čistá odměna mohla vyjít až o 3 362 Kč měsíčně jinak. Studentům se neukazuje, za ně platí stát.
- Kdo zvolí „jiná práce, podnikání“, má podle kalkulačky i jiné příjmy. Přeplatek se mu proto nepočítá, jen se vysvětlí pravidlo.
- Upozornění na hranici porovnává peníze, které zbudou po zaplacení vlastního zdravotního pojištění. Někomu tak vyjde, že nižší odměna by se nevyplatila.
- Pořadí změn: dopad 1 až 3 (nastavený v datech), při shodě dřívější termín.
- Štítek „Pravidla ověřena k…“ slouží jako datum poslední aktualizace stránky.

## Definice hotovo

- [x] **Navigace a vzhled:** oba nástroje jsou v kategoriích, v hledání, v situacích na úvodní stránce a na stránce „Co se mění v roce 2027“, která je v hlavním menu. Používají stejné komponenty jako ostatní.
- [x] **Průvodce:** nejvýš 4 obrazovky, 26 změn, každá má odkaz na úřední zdroj a štítek. 24 je vyhlášených, 2 jsou v legislativním procesu.
- [x] **Zdroje:** `docs/zdroje/01-zdroje.md` obsahuje parametry, pravidla výpočtu i všechny změny.
- [x] **Testy Dohodáře:** 21 ručně rozepsaných příkladů pro rok 2027 a 9 pro rok 2026, pod hranicí, na ní i nad ní, s prohlášením i bez.
- [x] **Testy výběru změn:** 10 profilů včetně tří ze zadání.
- [x] **Všechny testy a sestavení:** `npm test` 914 testů, testy v prohlížeči 215 (spuštěné po částech), `npm run build` bez chyby.
- [x] **375 px a klávesnice:** ověřeno snímky a testy v prohlížeči, `npm run kontrola` bez chyb. Lighthouse na mobilu: výkon 99 a 100, přístupnost 100.
- [x] **Žádná cizí volání:** výpočet běží v prohlížeči, `npm run kontrola` nezachytila žádný cizí požadavek.

## Změny mimo nové nástroje

- Odkazy: kategorie, situace na úvodní stránce, hledání (synonyma pro dohody) a stránka `/co-se-meni-2027/`.
- `src/_lib/nastroje.js`: nástroj si může vyžádat společné parametry. Starší nástroje se nemění.
- `test/e2e/pomocnik.mjs`: testy v prohlížeči běží bez animací. Jeden starší test Slev 2027 (SLV-02) občas selhal, protože se klikalo během plynulého rolování. Na původní verzi webu selhal v 1 z 8 běhů.
- Během práce přibyl do hlavní větve nový vzhled webu „Přehled“ a pak byl vrácen zpět (pull request 49). Tahle větev má aktuální hlavní větev, tedy původní vzhled, a oba nástroje mu odpovídají.
- `tools/kontroly/lighthouse.mjs`: přidané obě nové stránky.

Výpočty, data ani stránky stávajících kalkulaček jsem neměnil.

## Čeho jsem si všiml u stávajících nástrojů

- **Cestovní příkaz 2027** nemá sazby pro rok 2027. Vyhláška č. 301/2026 Sb. už vyšla: stravné 162, 245 a 385 Kč, auto 6 Kč/km. Doplňuje je samostatný pull request 50. Průvodce už na nástroj odkazuje, proto je lepší sloučit 50 dřív než tuhle větev.
- **Stránka `/co-se-meni-2027/`** odkazuje u některých změn na zpravodajské weby místo zákonů.

## Opravy po revizi, kolo 1

Revize je v `docs/revize/01-revize.md`. Nálezy jsem před opravou ověřil v zákoně a na úředních stránkách.

| Nález | Stav |
|---|---|
| R1-01 sleva pro důchodce | Opraveno. Volba je rozdělená: řádný starobní důchod (se slevou) a předčasný či jiný důchod (bez slevy). Přibylo vysvětlení, komu sleva patří a že se o ni žádá. |
| R1-02 benefity | Opraveno. Text říká, že akce a příspěvky na ně musí být obvyklé a přiměřené. |
| R1-03 chybějící příklady | Doplněno 8 příkladů pro rok 2027, 1 pro rok 2026 a roční výpočet 2026. |
| R1-04 přiznání u malých dohod | Opraveno ve zdrojích, v Dohodáři přibylo upozornění nad 100 000 Kč za rok. |
| R1-05 odkaz k EET | Vyměněn za tiskovou zprávu, která lednovou toleranci výslovně uvádí. |
| R1-06 paušální daň | V nadpisu i v textu stojí „podle výpočtu“. |
| R1-07 starý výsledek při chybě | Výsledek teď říká, pro jakou odměnu platí, spodní lišta částku skryje. |
| R1-08 štítky bez JavaScriptu | Otevřené. Po 1. 1. 2027 je potřeba web znovu sestavit a nasadit. |
| R1-09 zdroj 4 500 Kč | Doplněn přehled ČSSZ pro rok 2026. |

## Doporučený další krok

Projít obě stránky na mobilu a nechat udělat nezávislou revizi čísel podle `docs/zdroje/01-zdroje.md`. V lednu zkontrolovat tabulku paušální daně 2027 a stav obou návrhů.

## Průběh

1. **Ověření pravidel** – hotovo. Výsledek je v `docs/zdroje/01-zdroje.md`.
2. **Společné parametry a Dohodář** – hotovo, včetně testů výpočtu a testů v prohlížeči.
3. **Průvodce** – hotovo, včetně testů výběru, štítků a tisku.
4. **Navigace, dokumentace, celková kontrola** – hotovo.
5. **Začlenění hlavní větve** – hotovo, naposledy po vrácení původního vzhledu. Všechny kontroly zopakované.
6. **Opravy po revizi, kolo 1** – hotovo kromě R1-08, který jde udělat až po Novém roce.
7. **Kde navázat:** ověřit stav sněmovních tisků 300 (odměňování) a 98 (DAC8) a případně upravit položku o odměňování v `rules.json` průvodce a záznam `dac8` v `src/_data/zmeny2027.json`.
