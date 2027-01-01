Větev: `claude/wonderful-faraday-a3ye68`

# Zpráva ke kroku 02: DAC8 zrcadlo a Hlídač časového testu

Zadání: `docs/zadani/02-zadani.md`. Zdroje a stav pravidel: `docs/zdroje/02-zdroje.md`.

Zadání chtělo větev `feature/02-dac8-a-casovy-test`. Prostředí, ve kterém práce běžela, dovoluje odesílat jen do větve `claude/wonderful-faraday-a3ye68`, proto je práce tam. Větev vychází z `main` (commit `ea4aa6e`).

## Opravy po revizi (25. 12. 2026)

Nezávislá revize (`docs/revize/02-revize.md`, kolo 1) skončila verdiktem **Nepouštět**. Co se opravilo, co ne a proč, je na jejím konci v části „Stav oprav“. Závěrečná zpráva níže popisuje stav před revizí. Změněné jsou v ní jen věty o stablecoinech (R-14) a důvod, proč nešel přečíst text směrnice. Aktuální počty testů jsou ve „Stavu oprav“.

Druhé kolo revize skončilo verdiktem **Pustit po opravách** s jedním vysokým nálezem v průvodci mapováním (směr obchodu v jiném sloupci). Opravy jsou z 26. 12. 2026: šest z osmi nálezů kola 2 je opravených, dva čekají na Davidovo rozhodnutí nebo s krokem nesouvisí. Podrobnosti jsou v `docs/revize/02-revize.md`, část „Stav oprav po kole 2“. Tytéž nálezy opravila souběžně i jiná session. Obě verze jsou spojené, konečný stav popisuje část „Druhé opravy kola 2 a jejich spojení“.

Třetí kolo revize skončilo verdiktem **Pustit po opravách** se čtyřmi vysokými a čtyřmi středními nálezy (zrušené pokyny, odkoupení, nenačtený soubor, měna částky, pence, poplatek za směnu měny, „Shares“ a „Amount“, konec kurzů). Všech osm je od 28. 12. 2026 opravených, viz „Stav oprav po kole 3“. Na rozhodnutí čeká jen délka stránek na mobilu.

Čtvrté kolo revize skončilo verdiktem **Pustit** se čtyřmi středními a třemi nízkými nálezy. Střední (simulace s nenačteným souborem, dva sloupce „Currency“, zrušené a nepovedené obchody, stav DAC8 na dvou místech) jsou od 28. 12. 2026 opravené, viz „Stav oprav po kole 4“. Nízké zůstávají otevřené.

Páté kolo (31. 12. 2026) našlo jeden vysoký nález: u smíšených měn v jednom souboru se částka v korunách mohla tiše přečíst jako dolary (R-49). Je opravený, viz „Stav oprav po kole 5“. Opravu zatím nikdo nezávisle nezkontroloval. Střední a nízké nálezy kola 5 zůstávají otevřené.

Střední nálezy kola 5 (zčásti provedené zrušené pokyny, další zápisy neprovedených obchodů, simulace s nenačteným souborem, texty o DAC8) jsou od 31. 12. 2026 opravené taky a obě opravy R-49 jsou spojené, viz „Stav oprav po kole 5, druhá část“. Nízké (R-20, R-46, R-47, R-48, R-51) zůstávají otevřené.

Nezávislá kontrola opravy R-49 (31. 12. 2026) skončila verdiktem **Pustit po opravách**. Vysoký nález R-52 (jinak pojmenovaná cena za kus vypnula kontrolu měny) a střední R-53 (rada navádějící na koruny, cena v pencích s částkou v librách) jsou opravené, viz „Stav oprav po nezávislé kontrole R-49“. Tuhle opravu zatím nikdo nezávisle nezkontroloval. R-54 až R-58 zůstávají otevřené.

Střední nálezy R-54 až R-57 (zbytečné otázky na měnu, menšina nesedících řádků, prázdná částka, provedené množství u cizích obchodů) jsou od 31. 12. 2026 opravené taky, viz „Stav oprav R-54 až R-57“. Ani tuhle opravu zatím nikdo nezávisle nezkontroloval. Nízké R-20, R-46, R-47, R-48, R-51 a R-58 zůstávají otevřené.

Nezávislá kontrola oprav R-52 a R-53 (31. 12. 2026) skončila verdiktem **Pustit po opravách**. Otevřený je vysoký nález R-59 (cena za kus s názvem jako „Price excl. fees“ nebo „Cena bez poplatku“ se nezkontroluje a daň může vyjít špatně bez upozornění), střední R-60 až R-63 a nízký R-64. Tichý špatný výsledek z R-59 je od téhož dne pryč: když měnu částky není čím ověřit, průvodce se zeptá (oddíl „Pojistka k R-52 a R-59“). Příčina R-59 (cena s takovým názvem se nepozná) a R-60 až R-64 zůstávají.

Střední nálezy R-60 až R-63 (kurz nebo cena v korunách brané jako cena za kus, dva sloupce s měnou, pence u nepřiřazené ceny, slabé testy) jsou od 31. 12. 2026 opravené, viz „Stav oprav R-60 až R-63“. Přitom se našly a opravily dvě starší tiché chyby: cena i částka v korunách u obchodu s měnou USD a sloupec „Settlement currency“, který průvodce vybral sám. Tuhle opravu zatím nikdo nezávisle nezkontroloval. Otevřené zůstávají nízké R-20, R-46, R-47, R-48, R-51, R-58 a R-64 a příčina R-59.

Závěrečná kontrola před zveřejněním (kolo 6, 31. 12. 2026) skončila verdiktem **Nepouštět**: dva kritické nálezy (nákup i prodej na jednom řádku, mince napsaná u čísla), dva vysoké (měna v buňce, štěpení akcií) a střední a nízké. R-65 až R-71 jsou od téhož dne opravené, viz „Stav oprav R-65 až R-71“. Tuhle opravu zatím nikdo nezávisle nezkontroloval. Otevřený zůstává střední R-59 a nízké R-20, R-46, R-47, R-48, R-51, R-58, R-64 a R-72.

Pravidlo „otázka vždy“ (31. 12. 2026, Davidovo rozhodnutí): když se měna částky bere ze sloupce, jehož název neříká, že k částce patří, a u obchodů je cizí měna, průvodce chce potvrzení pokaždé. Viz „Pravidlo otázka vždy“ na konci `docs/revize/02-revize.md`. Tuhle změnu zatím nikdo nezávisle nezkontroloval.

Kolo 7 (31. 12. 2026) skončilo znovu verdiktem **Nepouštět**: jeden kritický nález (měna napsaná v názvu sloupce s poplatkem), jeden vysoký (další názvy u nákupu a prodeje na jednom řádku) a střední a nízké. R-73 až R-78, zbytky R-59, R-65, R-66 a R-69 a nízké R-46, R-47, R-48, R-51, R-58 a R-72 jsou od téhož dne opravené. Průvodce navíc před potvrzením ukazuje náhled, jak soubor přečetl. Viz „Stav oprav po kole 7 a náhled přečtených obchodů“. Tuhle opravu zatím nikdo nezávisle nezkontroloval. Otevřené zůstávají nízké R-20 (dlouhé stránky) a R-64 (pence).

Kolo 8 (31. 12. 2026) skončilo verdiktem **Nepouštět** kvůli jednomu starému kritickému nálezu: Degiro s poplatkem za směnu měny (AutoFX) dávalo místo 21 129 Kč jen 12 130 Kč. R-79, střední R-75 (zbytek), R-80, R-81, R-82 a R-87 a nízký R-83 jsou od 1. 1. 2027 opravené, R-86 zčásti. Průvodce nově sčítá poplatky z víc sloupců a na jejich měnu se ptá, když ji neumí doložit. Viz „Stav oprav po kole 8“. Tuhle opravu zatím nikdo nezávisle nezkontroloval. Otevřené zůstávají nízké R-20, R-64, R-84, R-85, R-88 a zbytky R-46, R-65, R-66 a R-86.

Kolo 9 (1. 1. 2027) skončilo verdiktem **Pustit po opravách**: 0 kritických, 1 vysoký a 3 střední nálezy. Všechny čtyři jsou od 1. 1. 2027 opravené. Poplatky ve dvou měnách už neodmítnou prodej (R-89), u cen v pencích jde zodpovědět měna druhého poplatku (R-90), mince se nepřiřadí cizímu poplatku (R-91) a Hlídač má **výběr roku**, takže po Novém roce ukáže i daň z prodejů za rok 2026 (R-92). Viz „Stav oprav po kole 9“. Tuhle opravu zatím nikdo nezávisle nezkontroloval. Otevřené zůstávají jen nízké nálezy.

Kolo 10 (1. 1. 2027) skončilo verdiktem **Pustit**: 0 kritických, 0 vysokých, 2 střední a 6 nových nízkých nálezů. Krok 02 se ten den zveřejnil. Oba střední nálezy jsou opravené v samostatném návrhu: poplatek se nepřičítá k částce dopočítané z ceny (R-97) a průvodce se ptá i na poplatek, který je jen v jiné měně než částka (R-98). S nimi je opravený i nízký R-100 a stránka nově říká, kdy je jednotný kurz jen dopočtený. Viz „Stav oprav po kole 10“. Tuhle opravu zatím nikdo nezávisle nezkontroloval.

Kolo 11 (1. 1. 2027, kontrola návrhu 56) skončilo verdiktem **Pustit po opravách**: 0 kritických, 2 vysoké, 2 střední a 3 nízké nálezy. Opravy R-97 a R-98 drží. Oba vysoké nálezy byly na webu už předtím. Ve stejném návrhu je teď opravené zaokrouhlení jednotného kurzu jenu a forintu (R-105), ocenění stablecoinů 1 : 1 u výpisu bez cizí měny (R-106), návod k doplnění prodeje s poplatkem bez kurzu (R-107) a nákup s takovým poplatkem (R-108). Viz „Stav oprav po kole 11“. Tyhle opravy zatím nikdo nezávisle nezkontroloval.

## Závěrečná zpráva

Stav k 25. 12. 2026. Práce je na větvi `claude/wonderful-faraday-a3ye68`, do hlavní větve se nic neslučovalo a nic se nenasazovalo.

### Co je hotovo a jak to vyzkoušet

Dva nové nástroje v kategorii Peníze se společným základem pro nahrání výpisů:

- **Hlídač časového testu** – `/penize/hlidac-casoveho-testu/`. Tabulka držených nákupů s datem osvobození, časová osa, simulace „co když dnes prodám“ (použité nákupy, osvobozená část, zdanitelný zisk, orientační daň, úspora počkáním, stav ročního limitu).
- **DAC8 zrcadlo** – `/penize/dac8-zrcadlo/`. Nahoře pruh se stavem zákona, výstup A (co burza nahlásí), výstup B (co z toho plyne, s odkazem do Zdaním to? a s tím, na čem závěr stojí), výstup C (kontrolní seznam a co zrcadlo nevidí).

Vyzkoušení na počítači:

```bash
npm install
```

```bash
npm start
```

Pak otevřít `http://localhost:8080/penize/hlidac-casoveho-testu/` a `http://localhost:8080/penize/dac8-zrcadlo/`. Obě stránky se po načtení samy naplní vymyšlenou ukázkou, takže je vidět výsledek i bez souboru.

Vzorové soubory (všechny vymyšlené) leží v `src/js/vypisy/vzory/`:

| Soubor | K čemu |
|---|---|
| `sablona.csv` | vzorová šablona, jde stáhnout přímo ze stránky |
| `ukazka.csv` | ukázka, kterou stránky ukazují po načtení |
| `kraken-ledger.csv` | zkušební soubor pro formát Kraken – Ledger |
| `ibkr-activity.csv` | zkušební soubor pro Interactive Brokers – Activity Statement |

Testy a kontroly:

| Příkaz | Co ověřuje | Výsledek |
|---|---|---|
| `npm test` | všechny výpočty v repozitáři včetně Zdaním to? | 924 testů, všechny prošly |
| `npm run build` | sestavení webu | 32 stránek |
| `npm run kontrola` | přístupnost, šířka 360 px, cizí požadavky, konzole, ukázka bez JavaScriptu | 31 stránek bez chyby |
| `npm run test:e2e` | testy ve skutečném prohlížeči | 220 testů, všechny prošly (i s adresou `/ceske-kalkulacky/`) |
| `npm run lighthouse -- penize/hlidac-casoveho-testu/ penize/dac8-zrcadlo/` | výkon a přístupnost na mobilu | výkon 99, přístupnost 100 u obou |

Při jednom z běhů `npm run test:e2e` jednou selhal test cizí kalkulačky (Slevy 2027). Při třech dalších bězích prošel a jejích souborů se tato práce nedotkla, beru to jako náhodné zakolísání, ne jako chybu.

### Stav zákona k DAC8

**Zákon zatím neplatí** (ověřeno 25. 12. 2026). Novela zákona o mezinárodní spolupráci při správě daní, sněmovní tisk 98, prošla 18. 12. 2026 třetím čtením ve Sněmovně. Čeká ji Senát, podpis prezidenta a vyhlášení ve Sbírce zákonů. Návrh počítá s tím, že burzy poprvé nahlásí rok 2026, a to do 30. 4. 2027. Na stránce je to řečeno hned nahoře, se štítkem „Návrh“ a s datem ověření. Stav je zapsaný na jednom místě (`src/_data/zmeny2027.json`, záznam `dac8`); až se změní, stačí upravit tam.

### Co hotovo není nebo zůstává otevřené

- **Jen dva přednastavené formáty místo tří až pěti** (Kraken – Ledger, Interactive Brokers – Activity Statement). Pro ostatní platformy se oficiální popis sloupců nepodařilo dohledat nebo otevřít. Kde se hledalo, je v `docs/zdroje/02-zdroje.md`, část 9. Ostatní výpisy jdou nahrát přes průvodce mapováním sloupců.
- **Jednotný kurz za rok 2026** finanční správa ještě nevydala. Nástroj ho nedopočítává a u volby jednotného kurzu pro rok 2026 ukáže „chybí kurz“.
- **Kurzy ČNB jsou přiložené jako soubor** (1. 1. 2013 až 23. 12. 2026, 12 měn). Od 28. 12. 2026 je hotový automat `.github/workflows/aktualizace-kurzu.yml`, který každé pondělí otevře návrh s novými kurzy. Běžet začne po sloučení do hlavní větve. Ručně je doplní `node tools/vypisy/aktualizuj-kurzy.mjs`. Začátkem ledna je potřeba zkontrolovat, že kurzy končí 31. 12. 2026.
- **Stránky jsou na mobilu dlouhé** (kolem 20 obrazovek), protože ukazují import, kontrolu, volby i výsledek pod sebou. Dlouhé části jsou sbalené, ale stálo by za to zvážit rozdělení do kroků.
- Mimo rozsah podle zadání: štěpení akcií, deriváty, staking a půjčování, dividendy. Nástroj takové řádky ukáže v bloku „Našli jsme, ale nepočítáme“.

### Co se nepodařilo ověřit v primárním zdroji

Podrobně v `docs/zdroje/02-zdroje.md`, část 10. Hlavní body:

- text směrnice DAC8 v Úředním věstníku EU (eur-lex odmítá automatické čtení); výčet hlášených údajů je z českého návrhu,
- znění novely po třetím čtení (dva technické pozměňovací návrhy jsme nečetli) a stav v Senátu (senat.cz blokovaný),
- **který nákup se prodal, když se prodává jen část** – zákon ani pokyn to neříká. Výchozí je „od nejstaršího nákupu“, průměrná cena je volba; obojí má štítek „Nejasné“ a stránka ukazuje rozdíl,
- **zda je stablecoin elektronický peněžní token** (pak pro něj neplatí roční limit, časový test ano) – volbu má uživatel, štítek „Nejasné“,
- zda burza hlásí částky před poplatky, nebo po nich,
- hranice vyšší sazby pro rok 2027 jako hotová částka (1 859 868 Kč je dopočet z nařízení vlády).

### Formáty „neověřeno na skutečném exportu“ a co má David vyzkoušet

Oba přednastavené formáty jsou postavené podle dokumentace a vyzkoušené jen na vymyšleném souboru. Na stránce mají štítek „Neověřeno na skutečném exportu“.

Na vlastních výpisech prosím vyzkoušet (soubory nikam neposílat, jen nahrát ve vlastním prohlížeči):

1. **Kraken – export „Ledgers“**: jestli ho nástroj pozná sám, jestli sedí počet obchodů a jestli se vklady a výběry nepočítají jako prodeje.
2. **Interactive Brokers – Activity Statement (CSV, anglicky)**: jestli načte část Trades, správná data a měnu.
3. **Jakákoli jiná burza přes průvodce mapováním**: jestli jdou sloupce přiřadit a co skončí v nerozpoznaných řádcích.
4. **Převod mezi dvěma vlastními účty**: jestli ho nástroj navrhne jako dvojici.
5. U všeho: počet řádků v souboru proti součtu „transakce + nerozpoznané + vynechané“, který stránka u souboru ukazuje.

### Zvolené předpoklady

1. **Jiný název větve** než v zadání (prostředí dovoluje jen `claude/wonderful-faraday-a3ye68`).
2. **Jedna zásoba na aktivum přes všechny burzy.** Nákup na jedné burze a prodej na druhé se spojí.
3. **Výběr z burzy nikdy není prodej.** Nespárovaný výběr čeká na to, jestli jde o vlastní peněženku, nebo odchod z majetku.
4. **Datum z výpisu se bere jako den obchodu.** U akcií a ETF rozhoduje den vypořádání, který bývá o den až dva později; stránka na to upozorňuje a u prodeje do 5 dnů po datu osvobození varuje. U kryptoaktiv varuje kvůli časovému pásmu výpisu.
5. **Simulovaný prodej je poslední transakcí daného dne** a prodává se za zadanou cenu bez poplatku.
6. **Orientační daň je 15 %**; věta o sazbě 23 % nad hranicí je u výsledku, protože nástroj nezná ostatní příjmy.
7. **Stablecoiny se ve výchozím stavu berou jako elektronické peněžní tokeny** (roční limit je neosvobodí, časový test pro ně platí dál, § 4 odst. 1 písm. zj) a zk) zákona). Není to vždy opatrnější volba: ve vlastních scénářích 22 a 23 vychází s ní daň 750 Kč, bez ní 6 750 Kč. Uživatel to může přepnout a vidí rozdíl.
8. **Ocenění směny přes stablecoin 1 : 1 k dolaru** se nabízí jen jako výslovná volba, nikdy samo.
9. **Poplatek zaplacený v kryptu** ubere ze zásoby, ale nepočítá se jako prodej ani jako výdaj.
10. **Jednotný kurz** se u nákupu bere za rok nákupu, u prodeje za rok prodeje.
11. **Odměny (staking, airdrop)** vytvoří nákup bez ceny; jeho prodej je „nelze určit“, ne zisk z nuly.
12. **Zrcadlo ukazuje jen roky od 2026** (první hlášené období podle návrhu). Částky v korunách jsou orientační přepočet, burza hlásí v měně obchodu. Odměny řadí mezi „převody na účet“.
13. **Čas ve výpisu Interactive Brokers** se bere jako místní.

### Oponentura: vstupy, na kterých by nástroj dal špatný výsledek

Zkoušel jsem najít vstupy, kde nástroj mlčky spočítá něco jiného, než je pravda. Čtyři jsem našel a opravil, u každého je test:

| Vstup | Co se dělo | Jak je to teď |
|---|---|---|
| Částka „45,000“ nebo „100.000“ | četla se jako 45, resp. 100 (tisíckrát méně) | průvodce neodhaduje a chce desetinnou značku; do té doby se soubor nepočítá |
| Datum „03/04/2025“ | četlo se jako 3. dubna, u amerického výpisu jde o 4. března | průvodce chce pořadí dne a měsíce, pokud ho neprozradí jiný řádek |
| Tentýž výpis nahraný dvakrát | všechno se počítalo dvakrát | stejný soubor se podruhé nenačte; stejné transakce ve dvou různých souborech nástroj ohlásí červeným blokem |
| Prodej krypta v den osvobození podle výpisu v jiném časovém pásmu | bez upozornění | varování u prodeje do 5 dnů po datu osvobození i pro kryptoaktiva |

Vyzkoušeno a v pořádku: nákup a prodej ve stejný den bez času (nákup se řadí první), prodej většího množství, než je v datech („chybí nákup“, žádná daň z nuly), prodej ve výroční den nákupu (daní se, osvobozený je až den poté).

Při kontrole pod adresou, na které web skutečně běží (`/ceske-kalkulacky/`), se navíc ukázalo, že odkazy do Zdaním to? ve výsledcích a ve zdrojích vedly na neexistující stránku. Opraveno, hlídá to test.

Známé slabiny, které zůstávají: nástroj nepozná štěpení akcií (po splitu ukáže špatný počet kusů), nepozná dva různé tokeny se stejnou zkratkou a u dvou překrývajících se výpisů jen upozorní, sám nic neodebere.

### Stav definice hotovo

| Bod | Stav | Jak ověřeno |
|---|---|---|
| Oba nástroje v navigaci, vzhled jako ostatní, odkazy se Zdaním to? oběma směry | splněno | kategorie Peníze, hledání, „Souvisí“ u Zdaním to?; test odkazů v prohlížeči |
| Zdroje pokrývají všechny body „Co ověřit“ | splněno | `docs/zdroje/02-zdroje.md`, části 1–8 odpovídají osmi bodům zadání |
| Šablona a mapování fungují; aspoň 3 formáty | **částečně** | šablona a průvodce ano; formáty jen 2 doložené (zadání tuto možnost připouští), hledání vypsáno |
| Aspoň 15 scénářů s ručně rozepsaným očekáváním | splněno | 27 scénářů v `test/sdilene/vypisy/scenare.test.js`, všechny povinné jsou mezi nimi (č. 1–7, 9, 11, 13) |
| Součty zrcadla = součet transakcí | splněno | test v `src/nastroje/dac8-zrcadlo/test/dac8.test.js` a test v prohlížeči |
| Nerozpoznané řádky se vždy ukážou | splněno | počet u souboru a rozbalený seznam s číslem řádku; testy |
| Žádný síťový požadavek s daty | splněno | test v prohlížeči zachytává všechny požadavky po nahrání: jen stažení souboru kurzů z vlastního webu, nic v úložišti bez kliknutí |
| Všechny testy procházejí, web jde sestavit | splněno | viz tabulka výše |
| Použitelné na 375 px | splněno | test přetečení s nahranými daty a rozbaleným obsahem; prohlédnuto na snímcích |

## Průběh

Předávka pro případ, že práci dokončí někdo jiný. Řazeno podle částí zadání.

### 1. Ověření pravidel – hotovo

- Vše je v `docs/zdroje/02-zdroje.md` (co, hodnota, odkaz, datum, stav).
- Stav zákona k DAC8 je na jednom místě: záznam `dac8` v `src/_data/zmeny2027.json`. Čtou ho stránka „Co se mění v roce 2027“, průvodce „Co se mi mění v roce 2027“ a DAC8 zrcadlo.
- Parametry společné se Zdaním to? jsou doplněné v `src/nastroje/zdanim-to/rules.json`: hranice vyšší sazby pro roky 2026 a 2027 (`dane.sazba.vyssiSazba.hranice`), způsoby přiřazení nákupů (`prodeje.prirazeni`), počítání dnů a den nabytí (`prodeje.casovyTest.pocitani`, `denNabyti`), dopočet jednotného kurzu (`kurzy.jednotnyVypocet`).

### 2. Import – hotovo (výpočetní část)

- `src/js/vypisy/csv.js`, `hodnoty.js`, `transakce.js`, `formaty.js`: čtení CSV, čísla a časy, jednotný záznam, vzorová šablona, průvodce mapováním, formáty Kraken Ledger a IBKR Activity Statement.
- Vzorové a testovací soubory: `src/js/vypisy/vzory/`.
- Kurzy ČNB: `src/js/vypisy/kurzy-data.js` (vyrábí `tools/vypisy/aktualizuj-kurzy.mjs`), přepočet v `kurzy.js`.

### 3. Párování – hotovo (výpočetní část)

- `prevody.js` (návrh dvojic výběr → vklad), `oceneni.js` (hodnota v Kč, „chybí ocenění“), `loty.js` (nákupy a jejich přiřazení k prodejům), `dan.js` (předá kusy prodejů pravidlům Zdaním to?), `jadro.js` (všechno dohromady ze stavu stránky).

### 4. DAC8 zrcadlo – hotovo

- Výpočet: `src/nastroje/dac8-zrcadlo/dac8.js`, texty a kategorie hlášení: `rules.json`.
- Stránka `index.njk`, výstupy A a B `vystup.js`, ovládání `ui.js`, ukázka při sestavení webu `dac8-zrcadlo.11tydata.js`.

### 5. Hlídač časového testu – hotovo

- Výpočet: `src/nastroje/hlidac-casoveho-testu/hlidac.js`, texty: `rules.json`.
- Stránka `index.njk`, výsledky a simulace `vystup.js`, ovládání `ui.js`, ukázka `hlidac-casoveho-testu.11tydata.js`.

### Společná část stránek – hotovo

- Šablona stránky `src/_includes/komponenty/vypisy.njk`, vzhled `src/css/vypisy.css`.
- Ovládání nahrání, kontroly a voleb `src/js/vypisy/ui.js`, texty kontroly a průvodce mapováním `src/js/vypisy/vystup-import.js`.
- Ukázka z vymyšlených dat `tools/vypisy/ukazka.mjs`.

### 6. Testy – hotovo

- Výpočty: `test/sdilene/vypisy/*.test.js` (základ, formáty, 27 scénářů) a testy obou nástrojů.
- Prohlížeč: `test/e2e/vypisy.test.js` (20 testů).
- Hodiny v testech prohlížeče jsou zastavené na 25. 12. 2026 (`test/e2e/pomocnik.mjs`, volba `cas`), aby výsledky nezávisely na dni spuštění.

### Kde navázat

- Další formáty: přidat položku do `FORMATY` v `src/js/vypisy/formaty.js`, zkušební soubor do `src/js/vypisy/vzory/` a test do `test/sdilene/vypisy/formaty.test.js`.
- Změna stavu zákona DAC8: `src/_data/zmeny2027.json`, záznam `dac8`. Po vyhlášení `stav` na `schvaleno` a `platnostOd` s datem; pak ručně přepsat texty, které mluví o návrhu (záznam `dac8`, karta `dac8` v průvodci Co se mi mění v roce 2027, pravidla a `termin` DAC8 zrcadla). Celý postup je v `docs/revize/02-revize.md`, část „Co dělat, až zákon k DAC8 vyjde ve Sbírce zákonů“. Test „R-44“ vypíše, co ještě zbývá.
- Nový jednotný kurz nebo nové denní kurzy: `node tools/vypisy/aktualizuj-kurzy.mjs`.
