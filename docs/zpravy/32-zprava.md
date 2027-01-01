claude/project-thread-9fwm8g

# Zpráva 32: Sdílet, nebo nesdílet?

Stav k 1. 1. 2027, po opravách z revize (kolo 1, viz oddíl „Opravy po revizi“ níže a tabulka „Stav oprav“ v `docs/revize/32-revize.md`). Větev má jiný název než v zadání (`feature/32-sdilet-nebo-nesdilet`), protože prostředí dovoluje odesílat jen do větve uvedené na prvním řádku. Nic není sloučené ani nasazené.

## Co je hotovo

- **Nástroj Sdílet, nebo nesdílet?** na adrese `/prace-rodina/sdilet-nebo-nesdilet/`. Odhadne starobní důchody obou manželů bez sdílení vyměřovacích základů a se sdílením, ukáže rozdíl u každého z nich a u domácnosti za měsíc a za rok. Neradí, jestli sdílet.
- **Dva režimy, jeden výpočet.** Rychlý odhad (rok narození, od kdy pracuje, dnešní hrubá mzda, rok odchodu) a přesný výpočet (tabulka let s výdělky a vyloučenými dny z výpisu ČSSZ, vložení sloupce ze schránky, kopírování dolů, doplnění budoucích let stejným podílem průměrné mzdy). Oba plní stejnou řadu ročních základů a volají `vypocet.js`.
- **Výsledek:** částky obou manželů, jedna shrnující věta bez rady, vysvětlení (pásma, doba pojištění, rok odchodu), které roky se sdílejí, rozepsaný postup, „Co když“ (rozvod, úmrtí, zrušení, nevratnost), seznam toho, co výpočet nezohledňuje, tisk přes prohlížeč.
- **Pravidla** v `src/nastroje/sdilet-nebo-nesdilet/rules.json`: každé se zdrojem a stavem, v JavaScriptu nejsou žádné částky.
- **Zdroje** v `docs/zdroje/32-zdroje.md`, zadání v `docs/zadani/32-zadani.md`.
- **Zapojení do webu:** kategorie Práce a rodina (karta i pomocník), situace „Mám rodinu a děti“, stránka Co se mění v roce 2027, vyhledávání, seznam stránek pro Lighthouse, `docs/informacni-architektura.md`.

### Jak to vyzkoušet

```bash
npm ci
```

```bash
npm start
```

Pak otevři `http://localhost:8080/prace-rodina/sdilet-nebo-nesdilet/`. Testy: `npm test`, `npm run build`, `npm run kontrola`, `npm run test:e2e`.

## Co hotovo není nebo je otevřené

- **Úmrtí před přiznáním důchodů** nástroj nepočítá. Zákon tu není jednoznačný (viz níže), nástroj to říká a posílá na správu sociálního zabezpečení.
- **Předčasný důchod a přesluhování** nástroj nepočítá, důchod bere jako řádný v zadaném roce.
- **Péči o děti a výchovné (§ 19a a § 34a)** nástroj nepočítá. Úřad u péče o dítě do 3 let srovnává dvě varianty výpočtu a podle nich je i výchovné. Sdílení může variantu přehodit, takže u toho, kdo pečoval, může nástroj přínos sdílení nadhodnotit. Upozornění je přímo u výsledku a říká i to, že tahle pravidla má změnit chystaná novela, která k 1. 1. 2027 neplatí (Senát ji 16. 12. 2026 vrátil Sněmovně). **Před zveřejněním a po vyhlášení novely je potřeba text upozornění a pravidla o péči zkontrolovat.** Výpočet obou variant by chtěl nový vstup (roky péče, počet dětí) a stojí na pravidle, které zákon neříká jasně (jestli se ocenění za péči sdílí). Doporučuji ho jako samostatné zadání.
- **Vlastní ilustrace** nástroj nemá, používá obecnou (`nastroj-obecny`).
- **Celý běh Lighthouse pro všech 20 stránek** se do časového limitu prostředí nevešel. Pro novou stránku zvlášť proběhl (viz níže). Soubor `docs/kontroly/lighthouse.json` jsem proto nechal beze změny.

## Co se nepodařilo ověřit v primárním zdroji

- **Kalkulačka MPSV** (`duchodovakalkulacka.mpsv.cz`) nebyla z pracovního prostředí dostupná. Srovnávám jen s kalkulačkou ČSSZ.
- **Úřední příklad s částkami důchodů se sdílením** jsem u ČSSZ ani MPSV nenašel. Sdílení je ověřené proti textu § 18a, ručním výpočtům a příkladům Banky.cz.
- **Tři pravidla mají stav `nejasne`** a nástroj je tak označuje: péče o děti a výchovné při sdílení (§ 19a odst. 4 neříká, jestli se ocenění za péči sdílí), úmrtí jednoho z manželů před přiznáním důchodů (§ 18a odst. 5) a přerušení sdílení při práci v cizině (uvádí ho ČSSZ, v § 18a není).
- **Jak úřad v praxi upraví už přiznaný důchod** podle § 118a odst. 3 zákona č. 582/1991 Sb. Zákon snížení a vrácení přeplatku umožňuje, metodiku jsem nenašel.
- **Přímý odkaz na tiskopis prohlášení** jsem neověřil, nástroj na něj neodkazuje.

## Předpoklady

1. **Dnešní ceny.** Částky v korunách (redukční hranice, průměrná mzda, základní a nejnižší výměry) jsou z roku 2027 i pro pozdější odchody. Procento zápočtu a sazba za rok pojištění jsou z roku odchodu, ty zákon stanoví dopředu.
2. **Budoucí roky** (2026 a dál) mají úroveň mezd 51 663 Kč a koeficient nárůstu 1. Výdělek v nich je stejný podíl průměrné mzdy jako dnes (rychlý odhad) nebo jako v posledním zadaném roce (přesný výpočet).
3. **Rychlý odhad** bere dobu pojištění jako roky od začátku práce do roku před odchodem, bez mezer.
4. **Rok odchodu** stačí jako rok. Předvyplňuje se z důchodového věku; když důchodový věk připadá na přelom roku, bere se rok podle měsíce (od 6 měsíců výš rok následující). Uživatel ho může přepsat.
5. **Dny, za které výdělek náleží** = dny roku minus vyloučené dny. Nástup do práce uprostřed roku bez vyloučené doby nástroj nerozliší (je v seznamu „Co výpočet nezohledňuje“).
6. **Strop výdělku** (maximální vyměřovací základ) se uplatní před sdílením.
7. **Konec manželství** zadaný rokem znamená rozvod nebo zrušení sdílení; poslední sdílený rok je rok před ním.
8. **Pozůstalý** se počítá jen pro dobu, kdy už oba starobní důchod pobírají (vyšší důchod celý, z nižšího polovina procentní výměry, § 59).
9. **Výpočtový základ** se zaokrouhluje jednou, na konci (§ 16 odst. 8). Kalkulačka ČSSZ zaokrouhluje i mezisoučet prvního pásma, proto se může lišit o 1 Kč.
10. **Oslovení manželů** je „první z manželů“ a „druhý z manželů“, dokud uživatel nezadá jména. Jména zůstávají jen na stránce.
11. **Dopočet budoucích let** v přesném výpočtu bere podíl průměrné mzdy z posledního roku s výdělkem, ve kterém většina dnů není vyloučená (výdělek se přepočte na celý rok podle dnů bez vyloučených dob). Rok rodičovské nebo dlouhé nemoci vzorem není. Dopočítaný rok se zadanými vyloučenými dny dostane výdělek jen za zbylé dny. Nad tabulkou je věta, podle kterého roku se dopočítává a kolik to dělá měsíčně (po revizi, R-08 v kole 1 a 2). Hranice „většina roku“ je v `rules.json` (`limity.dopocetMinPodilRoku`). Když poslední zadané roky výdělek nemají, stránka výslovně píše, že počítá s návratem k výdělku, a jak zadat nulu (R-21).
12. **Předvyplnění přesného výpočtu.** Tabulka a doba pojištění se předvyplní rychlým odhadem. Když mzdu ani začátek práce v rychlém odhadu nikdo nezměnil, jsou to čísla ukázky: stránka to nad tabulkou říká a po prvním vlastním výdělku ukázku z tabulky i z doby pojištění smaže. Vlastní rychlý odhad v nepřepsaných letech zůstává (po revizi, R-20).
12. **Rozdíl domácnosti do 5 Kč** nástroj popisuje jako „prakticky stejně“, protože vzniká zaokrouhlením každého důchodu na koruny nahoru (po revizi, R-12). Hranice je v `rules.json` (`limity.rozdilZaokrouhleniKc`).
13. **Sňatek** nástroj nepřijme dřív než v roce, kdy bylo mladšímu z manželů 16 let (po revizi, R-11).

## Srovnání s úředním výpočtem

Úřední Důchodová kalkulačka ČSSZ (soubor pro Excel `Duchodova_kalkulacka_261021.xls`, uložený 10. 11. 2026), přepočítaná v LibreOffice se stejnými vstupy. Důchod přiznaný v roce 2027, bez sdílení. Srovnání je i jako automatický test `test/cssz-kalkulacka.test.js`.

| Případ | Osobní vyměřovací základ | Výpočtový základ (ČSSZ / my) | Procentní výměra | Důchod (ČSSZ / my) |
| --- | --- | --- | --- | --- |
| Průměrný výdělek 1986–2026, 44 let pojištění | 51 589 | 29 781 / 29 781 | 19 525 | 24 695 / 24 695 |
| 40 % průměru, 3 × 120 vyloučených dnů, 38 let | 21 165 | 20 742 / 20 742 | 11 745 | 16 915 / 16 915 |
| Pětinásobek průměru (nad stropem i nad druhou hranicí), 45 let | 232 773 | 70 098 / 70 097 | 47 001 | 52 171 / 52 171 |
| Žena 1963, 3 roky bez výdělku celé vyloučené, 36 let | 38 624 | 26 410 / 26 410 | 14 167 | 19 337 / 19 337 |
| Těsně pod první redukční hranicí, 40 let | 22 717 | 22 263 / 22 263 | 13 269 | 18 439 / 18 439 |

Důchody vycházejí ve všech pěti případech na korunu stejně. Jediný rozdíl je 1 Kč ve výpočtovém základu u třetího případu: kalkulačka zaokrouhluje nahoru už 98 % z první hranice (22 277,36 → 22 278) a potom ještě součet, zákon zaokrouhluje jen výsledek. Na důchod to tady vliv nemá. Kalkulačka ČSSZ začíná rozhodné období vždy rokem 1986; pro srovnání jsou proto zvolené ročníky, u kterých to platí i podle zákona.

## Srovnání s modelovými příklady (Banky.cz, 7. 12. 2026)

Článek „Sdílení výdělků manželů pro důchod od 2027“ uvádí vstupy: dnešní hrubé mzdy, 40 let pojištění u obou, délku manželství a důchod přiznaný v roce 2027. Není to primární zdroj, jen vodítko. Je i jako test (`modelové příklady Banky.cz`).

| Pár | Banky.cz bez sdílení | My bez sdílení | Banky.cz se sdílením | My se sdílením |
| --- | --- | --- | --- | --- |
| 60 000; 45 000 před svatbou a 25 000 potom; 25 let manželství | 24 223 a 19 961 | 24 217 a 19 958 | 22 528 a 21 656 | 22 523 a 21 652 |
| 120 000 a 30 000; 30 let manželství | 33 520 a 19 574 | 33 508 a 19 571 | 28 291 a 24 804 | 28 282 a 24 797 |
| 50 000; 35 000 (10 let) a 15 000 (30 let); 30 let manželství | 22 673 a 16 852 | 22 668 a 16 845 | 20 639 a 20 058 | 20 636 a 20 055 |

Rozdíl je 3 až 12 Kč, nejvýš 0,04 %. Článek bere za osobní vyměřovací základ přímo průměr měsíčních mezd. My jdeme zákonným postupem přes roční výdělky a dny (30,4167 × 12 ÷ 365,25 = 0,99932) a koeficienty na 4 desetinná místa, proto vycházíme o pár korun níž. Směr i velikost změn sedí, včetně toho, že u prvních dvou párů se příjem domácnosti nemění a u třetího roste (my +1 178 Kč, článek +1 172 Kč).

## Stav definice hotovo

1. **Zdroje odpovídají na šest otázek kroku A s ustanovením.** Splněno po opravách. Revize našla věcné chyby u výchovného a u partnerů a chybějící § 118a zákona č. 582/1991 Sb.; všechny tři jsou opravené. Tři dílčí věci jsou `nejasne` a je u nich napsáno proč. Po kole 2 je ve zdrojích i stav chystané novely o péči a výchovném (`navrh`).
2. **Důchod bez sdílení souhlasí s úředním výpočtem, aspoň 3 srovnání.** Splněno, 5 srovnání s kalkulačkou ČSSZ (tabulka výše). Kalkulačka MPSV nebyla dostupná.
3. **Aspoň 15 příkladů s ručně rozepsaným postupem.** Splněno. `test/vypocet.test.js` má 18 číslovaných příkladů s postupem v komentářích: oba pod první hranicí (1), jeden nad a druhý pod (2), jeden nad druhou hranicí (3), stejné výdělky (4), různá doba pojištění (5), manželství 5 let ze 40 (6), sňatek uprostřed roku (7), základ přesně na hranici, korunu pod a korunu nad (8–10) a další (vyloučené dny, rok bez výdělku, nejnižší výměra, konec manželství, první přiznaný důchod, strop výdělku, odchod po roce 2034, pozůstalý).
4. **Rychlý odhad = přesný výpočet; součet základů se sdílením nemění.** Splněno, dva testy v `test/vypocet.test.js`; totéž ověřuje e2e test přepnutím režimu. Po kole 2 shoda platí i po změně roku odchodu nebo narození v přesném výpočtu (R-15, e2e test).
5. **Křížová kontrola modelových příkladů.** Splněno, tabulka výše.
6. **Texty bez doporučení, důsledky podle kroku A.** Splněno. `test/vystup.test.js` prochází výsledek pro 9 různých zadání a hledá slova rady (doporuč, vyplatí, výhodné, sdílejte, měli byste a další); e2e test totéž ve skutečné stránce. Texty o nevratnosti, rozvodu a úmrtí jsou navázané na pravidla z `rules.json`. Po revizi je opravený popis rozvodu (už přiznaný důchod se může změnit) a výchovného.
7. **Příkazy procházejí.** Splněno 1. 1. 2027 po opravách kola 3: `npm test` 1 364 z 1 364, `npm run build` bez chyb, `npm run kontrola` 34 stránek bez nálezu, `npm run test:e2e` 306 z 306 (čísla po kole 3 a po převzetí hlavní větve; po kole 2 to bylo 985, 32 a 238). E2e test `test/e2e/sdilet-nebo-nesdilet.test.js` (24 testů) vyplní ve skutečném rozhraní kontrolní příklady 1 a 2 v přesném režimu a výchozí příklad v rychlém. Lighthouse nové stránky (mobil, medián ze 3 běhů): výkon 99, přístupnost 100, doporučené postupy 100, SEO 100 (po kole 1 byl výkon 100). Celý běh Lighthouse pro všechny stránky se do limitu nevešel.
8. **360 px, klávesnice, bez JavaScriptu.** Splněno, ověřeno e2e testy (šířka dokumentu 360 px v obou režimech; psaní a Enter z klávesnice; bez JavaScriptu formulář a ukázkový výsledek s označením ukázky) a kontrolou webu (axe, přetečení na 360 px).
9. **Žádný požadavek mimo vlastní web.** Splněno, ověřeno za běhu v e2e testu: při načtení, vyplňování a přepnutí režimu neodešel žádný požadavek na jinou doménu, adresa stránky se nezměnila a do úložiště prohlížeče ani do cookies se nic nezapsalo.
10. **Dostupnost z navigace, kategorie a vyhledávání; ostatní nástroje fungují.** Splněno. Kategorie Práce a rodina je v hlavní navigaci a nástroj je na její stránce, na stránce Co se mění v roce 2027 a ve vyhledávání (dotazy „sdílení“, „duchod manzele“, „sdilet“). Všechny dosavadní testy procházejí. Nástroj není skrytý; sestavení se skrytými nástroji (`npm run build:vse`) proběhlo bez chyb.
11. **Tři dokumenty existují a jsou úplné.** Splněno.

## Doporučený další krok

Spustit další kolo revize nad touto větví. Potom projít stránku očima na telefonu, přečíst texty výsledku (hlavně upozornění na péči o děti a „Co když“) a rozhodnout o sloučení pull requestu. Stojí za to zeptat se ČSSZ na nejasné body (péče a sdílení, úmrtí před důchodem, práce v cizině, úprava přiznaného důchodu) a podle odpovědi upravit stavy v `rules.json`. Výpočet obou variant péče o děti doporučuji jako samostatné zadání. Až vláda vyhlásí parametry na rok 2028, přidat je do `parametryRoku` a posunout `zakladniRok`.

## Opravy po revizi (kolo 1)

Revize `docs/revize/32-revize.md` (verdikt Nepouštět, 14 nálezů). Fakta z nálezů jsem si ověřil sám v e-Sbírce ve znění k 1. 1. 2027 (zákon č. 155/1995 Sb. § 19a, § 24, § 29, § 34a; zákon č. 582/1991 Sb. § 85a a § 118a) a na webu ČSSZ. Všechna sedí. Stav každého nálezu je v tabulce „Stav oprav“ na konci revize.

- **Opraveno 13 ze 14:** R-01 až R-13. Ke každé opravě výpočtu nebo rozhodování je test, který by původní chybu zachytil (`test/vystup.test.js`, `test/vypocet.test.js`, `test/e2e/sdilet-nebo-nesdilet.test.js`).
- **R-01 je opravený variantou s upozorněním,** ne výpočtem obou variant péče. Důvody jsou výše v části „Co hotovo není“. Rozhodnutí, jestli to stačí, je na další revizi a na Davidovi.
- **Odloženo: R-14** (délka stránky na telefonu). Není to minutová úprava a blok omezení vykresluje společný layout všech nástrojů.
- **Mimo nálezy se nezměnilo nic.** Změny jsou jen ve složce nástroje, v jeho testech a ve třech dokumentech.
- **Hlavní číslo výsledku** už není jedno („Kolik sdílení přesune“), ale dvě: změna důchodu každého z manželů zvlášť, nahoře i ve spodní liště.

## Opravy po revizi (kolo 2)

Druhé kolo revize (verdikt Pustit po opravách: 2 vysoké, 3 střední, 2 nízké nálezy). Fakta jsem ověřil sám: § 19a a § 34a zákona č. 155/1995 Sb. v e-Sbírce ve znění od 1. 1. 2027 i ve vyhlášeném znění od 1. 7. 2027, web ČSSZ a tiskovou zprávu MPSV z 16. 12. 2026. Stav každého nálezu je ve druhé tabulce „Stav oprav“ na konci revize.

- **Opraveno všech 7 nálezů:** R-08, R-15 (vysoké), R-16, R-17, R-18 (střední), R-19 a R-14 (nízké).
- **R-08:** dopočet budoucích let už nebere za vzor rok rodičovské nebo dlouhé nemoci. Tři případy z revize dávají správný výsledek a mají testy. Pozor, změnilo se tím chování opravy R-08 z kola 1: rok, kde je vyloučená většina dnů, se už na celý rok nepřepočítává, vzorem je dřívější rok.
- **R-15:** změna roku odchodu nebo narození v přesném výpočtu znovu předvyplní tabulku i dobu pojištění, dokud do nich člověk nesáhl. Potom už jen upozorní.
- **R-16:** upozornění u výsledku i pravidlo o péči říkají, že se pravidla mají změnit a návrh zatím neplatí. Datum účinnosti ani termín hlasování neznám, nástroj je neuvádí.
- **R-14:** seznam „Jak sdílení funguje“ je sbalený. Stránka má na šířce 360 px asi 17 100 bodů místo 22 000.
- **Mimo nálezy se nezměnilo nic.** Změny jsou jen ve složce nástroje, v jeho testu v prohlížeči a ve třech dokumentech.

## Opravy po revizi (kolo 3)

Třetí kolo revize (verdikt Pustit po opravách: 1 vysoký, 4 střední, 2 nízké nálezy). Stav každého nálezu je ve třetí tabulce „Stav oprav“ na konci revize. Jediný nález o faktu (R-24) jsem ověřil v § 19a odst. 6 a § 5 odst. 2 písm. d) zákona č. 155/1995 Sb. ve znění od 1. 1. 2027.

- **Opraveno všech 7 nálezů:** R-20 (vysoký), R-21, R-22, R-23, R-26 (střední), R-24 a R-25 (nízké).
- **R-20:** přesný výpočet teď nad tabulkou říká, jestli jsou čísla z ukázky na stránce, nebo z vlastního rychlého odhadu. Po prvním vlastním výdělku ukázka z tabulky i z doby pojištění zmizí a stránka chce skutečnou dobu pojištění. Roky po posledním zadaném se pak dopočítají z něj. Schovaný začátek práce, který k roku narození nesedí, se nepoužije.
- **R-20, kde jsem se od návrhu kontrolora odchýlil:** vlastní rychlý odhad v nepřepsaných letech nechávám a jen to nad tabulkou říkám. Kdybych mazal pozdější roky odhadu, stačilo by pak vyplnit ještě jeden pozdější rok a prázdné roky mezi nimi by se počítaly jako roky bez výdělku. Ručně zadaná doba pojištění delší než od 15 let věku dostane upozornění u výsledku, ne chybu: člověk ji v přesném výpočtu zadává sám a vidí ji.
- **R-23:** do větve je převzatá hlavní větev (nástroje Hlídač časového testu a DAC8 zrcadlo). V seznamu stránek pro Lighthouse jsou obě strany, výsledek kontroly webu je vygenerovaný znovu (34 stránek). Do hlavní větve jsem nic neslučoval.
- **R-26:** příčinou překryvů při tisku byla mřížka ve sloupci výsledku spolu se zákazem dělit rámečky mezi strany. V tisku je sloupec obyčejný blok a velké karty se dělit smějí. Uložil jsem 18 PDF (8 zadání, okraje 0 až 25 mm) a prošel je programem, který hledá slova vytištěná přes sebe: před opravou je našel ve 4 z prvních 8 PDF, po opravě v žádném.
- **Mimo nálezy se nezměnilo nic.** Změny jsou ve složce nástroje, v jeho testu v prohlížeči, ve třech dokumentech a ve dvou souborech, které řeší konflikt s hlavní větví.

## Průběh

- **Hotovo:** zadání v repozitáři; krok A a krok B (zdroje); `rules.json`; výpočet (`vypocet.js`); texty a kontrola zadání (`vystup.js`); stránka, styl a klientský skript; testy výpočtu, textů, srovnání s ČSSZ a s Banky.cz; e2e test; zapojení do webu; všechny kontroly; tato zpráva; větev odeslaná a draft pull request.
- **Hotovo po revizi (kolo 1):** opravy R-01 až R-13 s testy, doplněné zdroje, tabulka „Stav oprav“ v revizi, větev odeslaná.
- **Hotovo po revizi (kolo 2):** opravy všech 7 nálezů s testy, doplněné zdroje, druhá tabulka „Stav oprav“ v revizi, větev odeslaná.
- **Hotovo po revizi (kolo 3):** opravy všech 7 nálezů s testy, převzatá hlavní větev, třetí tabulka „Stav oprav“ v revizi, větev odeslaná.
- **Rozpracované:** nic. Čeká se na další kolo revize.
- **Kde navázat:** otevřené body výše. Srovnání s kalkulačkou ČSSZ se opakuje tak, že se do souboru kalkulačky zadají vstupy z `test/cssz-kalkulacka.test.js` a porovnají buňky uvedené v hlavičce testu.
