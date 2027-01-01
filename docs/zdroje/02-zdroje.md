# Zdroje ke kroku 02: DAC8 zrcadlo a Hlídač časového testu

Ověřeno k **25. 12. 2026**, pokud u řádku není jiné datum. Každé pravidlo a číslo, se kterým nástroje počítají, je tady: co, hodnota, odkaz, datum ověření a stav.

Stavy jsou ze slovníku webu (`src/js/stav-pravidel.js`):

- **platí**: je v účinném předpisu nebo v platném pokynu,
- **schváleno**: vyhlášeno, účinné později,
- **návrh**: zákon ještě neplatí,
- **dopočteno**: číslo jsme spočítali podle zákona, úřad ho takhle nezveřejnil,
- **nejasné**: zákon ani úřad to neřeší, nástroj počítá opatrnou variantu a upozorňuje na to,
- **neověřeno**: nepodařilo se ověřit v primárním zdroji.

Kde je pravidlo v kódu: daňová pravidla a čísla v `src/nastroje/zdanim-to/rules.json` (společná se Zdaním to?), stav zákona k DAC8 v `src/_data/zmeny2027.json` (záznam `dac8`), výčet hlášených údajů v `src/nastroje/dac8-zrcadlo/rules.json`, nastavení importu v `src/js/vypisy/pravidla.json`.

Jak se ověřovalo: úřední texty jsem stahoval přímo (zakonyprolidi.cz, financnisprava.gov.cz, cnb.cz) nebo přes vyhledávač a čtečku stránek (psp.cz, mf.gov.cz). Síť tohoto prostředí nepustila eur-lex.europa.eu, senat.cz, mfcr.cz ani nápovědy burz. Co kvůli tomu zůstalo neověřené, je v poslední části.

## 1. Podmínky osvobození

| Co | Hodnota | Zdroj | Ověřeno | Stav |
|---|---|---|---|---|
| Časový test, cenné papíry | doba mezi nabytím a prodejem přesáhne 3 roky | [§ 4 odst. 1 písm. u) ZDP](https://www.zakonyprolidi.cz/cs/1992-586#p4) | 25. 12. 2026 | platí |
| Časový test, kryptoaktiva | stejně, 3 roky | [§ 4 odst. 1 písm. zk) ZDP](https://www.zakonyprolidi.cz/cs/1992-586#p4) | 25. 12. 2026 | platí |
| Roční limit, cenné papíry | úhrn příjmů z prodejů do 100 000 Kč za rok | § 4 odst. 1 písm. t) ZDP | 25. 12. 2026 | platí |
| Roční limit, kryptoaktiva | úhrn příjmů do 100 000 Kč za rok, bez elektronických peněžních tokenů | § 4 odst. 1 písm. zj) ZDP | 25. 12. 2026 | platí |
| Limit se počítá z příjmů, ne ze zisku | „pokud jejich úhrn u poplatníka nepřesáhne ve zdaňovacím období částku 100 000 Kč“ (úhrn příjmů) | § 4 odst. 1 písm. t), zj) ZDP | 25. 12. 2026 | platí |
| Limit je oddělený | cenné papíry a kryptoaktiva mají každý svůj limit | [Finanční správa – příspěvek KV KDP 625, 29. 4. 2026](https://financnisprava.gov.cz/assets/cs/prilohy/d-placeni-dani/Krypto-29_4_2026.pdf) | 6. 11. 2026 | platí |
| Limit přesně na hranici | 100 000 Kč ještě osvobozeno (zákon říká „nepřesáhne“) | § 4 odst. 1 písm. t), zj) ZDP | 25. 12. 2026 | platí |
| Pořadí testů | nejdřív výše příjmu, potom doba držby; kombinovat nejde | [Pokyn GFŘ D-59](https://financnisprava.gov.cz/assets/cs/prilohy/d-sprava-dani-a-poplatku/Pokyn_GFR-D-59.pdf), k § 4 odst. 1 bod 20 | 25. 12. 2026 | platí |
| Počítají se do limitu i prodeje po časovém testu? | nástroj je počítá (opatrnější varianta) a upozorňuje | zákon mluví o „úhrnu“ bez výjimky; metodiku finanční správy jsme nenašli | 6. 11. 2026 | nejasné |
| Osvobození krypta platí od | 15. 2. 2025 (zákon č. 32/2025 Sb.) | [Informace MF](https://mfcr.cz/assets/attachments/2025-01-22_Info-106-99-MF-903-2024-74.pdf) | 6. 11. 2026 | platí |
| Pro které krypto osvobození platí | jen pro kryptoaktiva, která odpovídají rámci evropského nařízení MiCA; které tokeny to jsou, dokument neříká. Nástroj to nepozná, počítá s osvobozením u všech a u výsledku na to upozorňuje | [příspěvek KV KDP 625, 29. 4. 2026](https://financnisprava.gov.cz/assets/cs/prilohy/d-placeni-dani/Krypto-29_4_2026.pdf), část 2.1.1: osvobození „nelze vztahovat na veškerá kryptoaktiva v jejich nejširším technickém či pojmovém pojetí“; stanovisko GFŘ: souhlas | 25. 12. 2026 | nejasné |
| Nákupy krypta před 15. 2. 2025 | doba držby před účinností se do 3 let počítá | [příspěvek KV KDP 625, 29. 4. 2026](https://financnisprava.gov.cz/assets/cs/prilohy/d-placeni-dani/Krypto-29_4_2026.pdf) | 25. 12. 2026 | platí |
| Horní limit u krypta | časově osvobozené příjmy nad 40 mil. Kč za rok se osvobozují jen zčásti | § 4 odst. 3 ZDP | 25. 12. 2026 | platí |
| Horní limit u cenných papírů | od 1. 1. 2026 zrušen | [zákon č. 360/2025 Sb.](https://www.zakonyprolidi.cz/cs/2025-360), bod 5 | 25. 12. 2026 | platí |
| Termínový prodej | budoucí prodej sjednaný do 3 let od nákupu se neosvobozuje (nástroje ho nepoznají) | § 4 odst. 1 písm. u), zk) ZDP | 25. 12. 2026 | platí |
| Znění od 1. 1. 2027 | § 4, § 10, § 16, § 16a a § 38 jsou stejné jako ve znění do 31. 12. 2026 | [ZDP, znění od 1. 1. 2027](https://www.zakonyprolidi.cz/cs/1992-586/zneni-20270101) | 25. 12. 2026 | schváleno |

## 2. Od kterého dne je nákup osvobozený

| Co | Hodnota | Zdroj | Ověřeno | Stav |
|---|---|---|---|---|
| Počítání doby | doba 3 let končí v den, který se číslem shoduje se dnem nákupu | [§ 605 odst. 2 občanského zákoníku](https://www.zakonyprolidi.cz/cs/2012-89#p605) | 25. 12. 2026 | platí |
| První osvobozený den | den po třetím výročí nákupu (nákup 10. 5. 2023 → prodej nejdřív 11. 5. 2026); prodej ve výroční den osvobozený není | odvozeno ze slova „přesáhne“ v § 4; úřední příklad jsme nenašli | 25. 12. 2026 | dopočteno |
| Nákup 29. 2. | lhůta končí 28. 2., osvobozeno od 1. 3. | odvozeno, stejně jako Zdaním to? | 25. 12. 2026 | dopočteno |
| Den nabytí a prodeje u akcií a ETF | den připsání na účet (vypořádání), ne den pokynu | [Pokyn GFŘ D-59](https://financnisprava.gov.cz/assets/cs/prilohy/d-sprava-dani-a-poplatku/Pokyn_GFR-D-59.pdf), k § 4 odst. 1 body 4 a 5; [§ 1104 občanského zákoníku](https://www.zakonyprolidi.cz/cs/2012-89#p1104) | 25. 12. 2026 | platí |
| Den nabytí u zahraničního brokera, zlomků akcií a krypta | úřední zdroj neřeší; nástroj bere den z výpisu a u prodeje do 5 dnů po datu osvobození varuje | – | 25. 12. 2026 | nejasné |

## 3. Který nákup se prodal (metoda párování)

| Co | Hodnota | Zdroj | Ověřeno | Stav |
|---|---|---|---|---|
| Co říká zákon o daních z příjmů | výdajem je cena, za kterou se věc prokazatelně nabyla; metodu neurčuje | § 10 odst. 5 ZDP | 25. 12. 2026 | platí |
| Co říká pokyn D-59 | metodu neurčuje (slova FIFO ani vážený průměr v něm nejsou) | [Pokyn GFŘ D-59](https://financnisprava.gov.cz/assets/cs/prilohy/d-sprava-dani-a-poplatku/Pokyn_GFR-D-59.pdf) | 25. 12. 2026 | platí |
| Od nejstaršího nákupu (FIFO) | výchozí volba nástroje; ustálená praxe bez opory v zákoně či pokynu pro běžného investora | [§ 25 odst. 4 zákona o účetnictví](https://www.zakonyprolidi.cz/cs/1991-563#p25) platí přímo jen pro účetní jednotky | 25. 12. 2026 | nejasné |
| Průměrná cena | nástroj ji nabízí jako druhou volbu a ukazuje rozdíl; kusy se pro časový test odepisují také od nejstaršího | § 25 odst. 4 zákona o účetnictví; pro podnikatele potvrzeno v [zápisu KV KDP 11/22](https://financnisprava.gov.cz/assets/cs/prilohy/d-prispevky-kv-kdp/ZAPIS_KV_KDP_11_22%20.docx) | 25. 12. 2026 | nejasné |
| Od nejnovějšího nákupu (LIFO) | žádný úřední zdroj ho nezmiňuje, nástroj ho nenabízí | – | 25. 12. 2026 | neověřeno |

## 4. Směna krypto za krypto a stablecoiny

| Co | Hodnota | Zdroj | Ověřeno | Stav |
|---|---|---|---|---|
| Směna krypta za jiné krypto | zdanitelná ke dni směny; získané krypto má nové datum nabytí | [Informace GFŘ č. j. 18809/22](https://financnisprava.gov.cz/assets/cs/prilohy/d-seznam-dani/Info_kryptomeny_GFR.pdf), část 3 | 25. 12. 2026 | platí |
| Hodnota směny | musí být v korunách ke dni směny; nástroj ji bere jen z výpisu nebo od uživatele | tamtéž | 25. 12. 2026 | platí |
| Novější metodika | neexistuje; ministerstvo to potvrdilo 20. 10. 2026 | [odpověď MF č. j. MF-51011/2026/74-4](https://mf.gov.cz/assets/attachments/2026-10-20_Info-106-99-MF-51011-2026-74.pdf) | 25. 12. 2026 | platí |
| Elektronický peněžní token | vyňat jen z ročního limitu; časový test pro něj platí | § 4 odst. 1 písm. zj), zk) ZDP | 25. 12. 2026 | platí |
| Které stablecoiny jsou elektronický peněžní token | úřad seznam nevede; nástroj má vlastní seznam (USDT, USDC, EURC a další navázané na jednu měnu) a volbu nechává uživateli | návrh předkladatelů v [zápisu KV KDP 02/26](https://financnisprava.gov.cz/assets/cs/prilohy/d-prispevky-kv-kdp/Zapis_KV_KDP_2_26.pdf), GFŘ se nevyjádřilo | 25. 12. 2026 | nejasné |
| Směna krypta za stablecoin (daň) | bereme jako směnu krypto za krypto | náš závěr, úřad to výslovně neřeší | 25. 12. 2026 | nejasné |
| Stablecoin v hlášení DAC8 | elektronické peníze se jako kryptoaktivum nehlásí, burza proto může směnu krypta za stablecoin nahlásit jako prodej za měnu. Které stablecoiny tak označí, nevíme; zrcadlo na to upozorňuje přímo u řádku | [návrh § 15b odst. 1 písm. b) a příloha č. 1 bod 9, sněmovní tisk 98](https://www.psp.cz/sqw/text/orig2.sqw?idd=267359): „Tento pojem zahrnuje rovněž peníze komerčních bank a elektronické peníze podle bodu 8.“ | 25. 12. 2026 | nejasné |
| Ocenění stablecoinu 1 : 1 k jeho měně | jen na výslovnou volbu uživatele, není to úřední kurz | – | 25. 12. 2026 | nejasné |

## 5. Ztráty a poplatky

| Co | Hodnota | Zdroj | Ověřeno | Stav |
|---|---|---|---|---|
| Ztráty | zisky a ztráty se započítávají jen uvnitř druhu (cenné papíry zvlášť, krypto zvlášť); záporný výsledek druhu je 0 a nepřevádí se | § 10 odst. 4 ZDP; pokyn D-59 k § 10 odst. 4 | 25. 12. 2026 | platí |
| Poplatky u cenných papírů | k nákupní ceně patří poplatky za nákup, odečíst lze i výdaje spojené s prodejem | § 10 odst. 5 ZDP | 25. 12. 2026 | platí |
| Poplatky u krypta | nástroj je počítá stejně jako u cenných papírů; výslovné pravidlo pro krypto jsme nenašli | § 10 odst. 5 ZDP (obecně „cena, za kterou poplatník věc prokazatelně nabyl“) | 25. 12. 2026 | nejasné |
| Poplatek placený kryptem | ubere kusy ze zásoby, daň z něj nástroj nepočítá (zjednodušení) | – | 25. 12. 2026 | nejasné |

## 6. Sazby daně

| Co | Hodnota | Zdroj | Ověřeno | Stav |
|---|---|---|---|---|
| Základní sazba | 15 % | § 16 odst. 1 písm. a) ZDP | 25. 12. 2026 | platí |
| Vyšší sazba | 23 % z části základu daně nad 36násobek průměrné mzdy | § 16 odst. 1 písm. b) a § 21g odst. 2 ZDP | 25. 12. 2026 | platí |
| Hranice vyšší sazby 2026 | 1 762 812 Kč (36 × 48 967 Kč; 46 278 × 1,0581 zaokrouhleno nahoru) | [nařízení vlády č. 365/2025 Sb.](https://www.zakonyprolidi.cz/cs/2025-365); § 23b odst. 4 zákona č. 589/1992 Sb. | 25. 12. 2026 | platí |
| Hranice vyšší sazby 2027 | 1 859 868 Kč (36 × 51 663 Kč; 48 900 × 1,0565 zaokrouhleno nahoru) | [nařízení vlády č. 177/2026 Sb.](https://www.zakonyprolidi.cz/cs/2026-177); výslednou částku jsme dopočítali | 25. 12. 2026 | dopočteno |
| Sazby pro rok 2027 | beze změny (§ 16 se nemění) | [ZDP, znění od 1. 1. 2027](https://www.zakonyprolidi.cz/cs/1992-586/zneni-20270101) | 25. 12. 2026 | schváleno |

Simulace prodeje počítá jen základní sazbou a k výsledku píše, od jakého základu daně platí vyšší sazba a kolik by daň byla nejvýš.

## 7. Kurzy pro přepočet

| Co | Hodnota | Zdroj | Ověřeno | Stav |
|---|---|---|---|---|
| Volba kurzu | denní kurz ČNB ke dni příjmu nebo výdaje, nebo jednotný kurz; v jednom roce nejde kombinovat | § 38 odst. 1 písm. b), odst. 5 a 7 ZDP | 25. 12. 2026 | platí |
| Denní kurzy | kurzy devizového trhu ČNB od 1. 1. 2013 do 23. 12. 2026, 12 měn, přiložené v `src/js/vypisy/kurzy-data.js` | [ČNB – kurzy devizového trhu](https://www.cnb.cz/cs/financni-trhy/devizovy-trh/kurzy-devizoveho-trhu/kurzy-devizoveho-trhu/) | 25. 12. 2026 | platí |
| Víkend a svátek | poslední dříve vyhlášený kurz | praxe ČNB (kurz platí i pro dny pracovního klidu) | 25. 12. 2026 | platí |
| Obchod po posledním dni přiložených kurzů | když mezitím byl aspoň jeden den od pondělí do pátku, ČNB už mohla vyhlásit novější kurz, který v nástroji není: počítáme posledním kurzem, který máme, a stránka obchod vypíše v bloku „Kurz z dřívějšího dne“. Svátky ve všední den se neodlišují, upozornění se pak ukáže i zbytečně. Po 10 dnech kurz chybí úplně | naše nastavení (`src/js/vypisy/jadro.js`, `pravidla.json`), ne údaj ze zákona | 28. 12. 2026 | naše volba |
| Doplňování kurzů | automat `.github/workflows/aktualizace-kurzu.yml` každé pondělí stáhne kurzy ČNB a otevře návrh ke sloučení; ručně `node tools/vypisy/aktualizuj-kurzy.mjs` | – | 28. 12. 2026 | začne běžet po sloučení do hlavní větve, vyzkoušený není |
| Jednotný kurz 2025 | USD 21,84; EUR 24,66; GBP 28,80; CHF 26,33; CAD 15,61 | [Pokyn GFŘ-D-75](https://financnisprava.gov.cz/assets/cs/prilohy/d-sprava-dani-a-poplatku/Pokyn_GFR_D-75_podpis.pdf) | 25. 12. 2026 | platí |
| Jednotný kurz dřívějších let a dalších měn | průměr kurzů ČNB k poslednímu dni každého měsíce, zaokrouhlený na 2 místa; za rok 2025 vychází stejně jako pokyn D-75 | § 38 odst. 7 ZDP | 25. 12. 2026 | dopočteno |
| Jednotný kurz 2026 | zatím nevydán (obvykle první polovina ledna); nástroj hlásí „chybí kurz“ | [přehled pokynů D 2026](https://financnisprava.gov.cz/cs/dane/legislativa-a-metodika/pokyny-d/casove-cleneni/2026) | 25. 12. 2026 | platí |
| Jednotný kurz u nákupu z dřívějšího roku | počítáme kurzem roku nákupu; zákon to výslovně neříká | – | 25. 12. 2026 | nejasné |

## 8. Co a kdy burzy hlásí (DAC8)

| Co | Hodnota | Zdroj | Ověřeno | Stav |
|---|---|---|---|---|
| Směrnice | směrnice Rady (EU) 2023/2226; státy ji měly převzít do 31. 12. 2025 a používat od 1. 1. 2026 | [rozdílová tabulka k tisku 98](https://www.psp.cz/sqw/text/orig2.sqw?idd=267367); text směrnice v Úředním věstníku se nepodařilo otevřít | 25. 12. 2026 | platí (ověřeno jen zprostředkovaně) |
| Český zákon | novela zákona č. 164/2013 Sb., sněmovní tisk 98; Sněmovna ji schválila 18. 12. 2026 (104 hlasů ze 126, usnesení č. 418); Senát, prezident ani Sbírka zatím ne | [průběh tisku 98](https://www.psp.cz/sqw/historie.sqw?o=10&t=98); [usnesení č. 418](https://www.psp.cz/sqw/text/orig2.sqw?idd=293341) | 25. 12. 2026 | návrh |
| Účinnost | dnem následujícím po vyhlášení | [tisk 98/0](https://www.psp.cz/sqw/text/orig2.sqw?idd=267359), čl. III | 25. 12. 2026 | návrh |
| První hlášený rok | 2026 | tisk 98/0, čl. II bod 5 | 25. 12. 2026 | návrh |
| Lhůta pro hlášení | do 30. 4. následujícího roku, poprvé do 30. 4. 2027 | tisk 98/0, § 15zg; [Finanční správa](https://financnisprava.gov.cz/cs/mezinarodni-spoluprace/mezinarodni-zdanovani-prime-dane/dac8-carf/aktualni-informace-k-implementaci-dac8) (17. 12. 2025) | 25. 12. 2026 | návrh |
| Výměna mezi státy | do 9 měsíců po konci roku (do 30. 9. 2027) | tisk 98/0 | 25. 12. 2026 | návrh |
| Co se hlásí | roční úhrny za každý druh kryptoaktiva: nákupy za měnu, prodeje za měnu, nabytí a prodeje směnou, větší platby u obchodníka, převody na účet, převody z účtu, převody na adresy mimo burzy; vždy částka nebo tržní hodnota, počet jednotek a počet transakcí | tisk 98/0, § 15zf odst. 1 písm. h) body 1–9 | 25. 12. 2026 | návrh |
| Co se nehlásí | jednotlivé obchody, zůstatky, nákupní ceny ani zisk | tamtéž | 25. 12. 2026 | návrh |
| V jaké měně | v měně, ve které se platilo; víc měn přepočte burza na jednu svým způsobem; tržní hodnotu určuje burza | tisk 98/0, § 15zf odst. 3–6 | 25. 12. 2026 | návrh |
| Sdělení uživateli | burza má stejné údaje ve stejné lhůtě sdělit i uživateli | tisk 98/0, § 15zc odst. 2 | 25. 12. 2026 | návrh |
| Koho se týká | rezidenti Česka, států EU a států, se kterými si Česko údaje vyměňuje | tisk 98/0, § 15k | 25. 12. 2026 | návrh |
| Cenné papíry | DAC8 se jich netýká; brokeři hlásí podle CRS zůstatek, hrubé dividendy a hrubé výnosy z prodeje | [§ 13k zákona č. 164/2013 Sb.](https://www.zakonyprolidi.cz/cs/2013-164#p13k) | 25. 12. 2026 | platí |

## 9. Formáty výpisů

| Formát | Podle čeho | Úroveň doložení | Stav |
|---|---|---|---|
| Vzorová šablona | vlastní formát webu | – | vyzkoušeno testy |
| Průvodce mapováním sloupců | libovolné CSV | – | vyzkoušeno testy |
| Kraken – Ledger | [nápověda Kraken](https://support.kraken.com/articles/360001169383-how-to-interpret-ledger-history-fields), [dokumentace API](https://docs.kraken.com/api-reference/account-data/request-export-report) | nápověda přečtená přímo (aktualizace 14. 12. 2026): čas v UTC, znaménko množství, poplatek, typy řádků. O sloupcích `refid` a `wallet` a o označení „EUR.HOLD“ nic neříká. Dokumentace API čtená jen přes vyhledávač | neověřeno na skutečném exportu |
| Interactive Brokers – Activity Statement | [příručka IBKR, část Trades](https://www.ibkrguides.com/reportingreference/reportguide/trades_default.htm) | názvy sloupců z oficiální příručky (přes vyhledávač); rozložení CSV na části z veřejných ukázek, ne z oficiálního zdroje | neověřeno na skutečném exportu |
| Setiny měny: britské pence (GBp, GBX) | [Wiktionary – GBp](https://en.wiktionary.org/wiki/GBp), [The Motley Fool UK – proč jsou ceny v pencích](https://www.fool.co.uk/?p=1423170) | „GBp“ a „GBX“ jsou pence, setina libry, ne kódy měn podle ISO 4217; londýnská burza uvádí ceny akcií v pencích. Z výsledků vyhledávače 28. 12. 2026, stránky jsme přímo nečetli. Nástroj částku dělí stem a průvodce to řekne | vyzkoušeno testy |
| Setiny měny: jihoafrické centy (ZAc) a izraelské agory (ILA) | – | bez zdroje, zápis známe jen z paměti. Nástroj je čte stejně jako pence | neověřeno |
| Otázka na měnu částky, když v souboru není cena za kus | vlastní pravidlo nástroje, žádný předpis | Některé výpisy mají u obchodu měnu akcie a částku celkem v měně účtu. Bez ceny za kus to ze souboru nejde poznat, proto se průvodce zeptá: když je ve sloupci s měnou víc běžných měn, a u cenných papírů i u jediné cizí měny. Že to tak některý konkrétní broker opravdu zapisuje, doložené nemáme | vyzkoušeno testy na vymyšlených souborech, na skutečném výpisu ne |
| Rozdíl mezi částkou a cenou, který odpovídá kurzu | vlastní pravidlo nástroje, žádný předpis | Za kurz bereme 12 až 42 Kč za USD, EUR, GBP, CHF, CAD a AUD. Slouží jen k tomu, jestli se průvodce zeptá na měnu; do výpočtu daně jdou vždy kurzy ČNB. | vyzkoušeno testy na vymyšlených datech |
| Stav pokynu ve výpisu | vlastní seznam slov (filled, canceled, provedeno, zrušeno…) | žádný oficiální popis. Zrušený, zamítnutý nebo prošlý pokyn není obchod; u neznámého slova, částečného provedení a prázdného pole průvodce neodhaduje a zeptá se. Totéž platí pro vyplněné pole ve sloupci jako „Canceled At“ nebo „Cancel reason“ a pro typy „Failed buy“, „Pending buy“ a podobné (R-45). Pozná se i sloupec ano/ne („Provedeno“, „Success“, „isCanceled“) a zrušený pokyn, který se zčásti provedl (R-50) | vyzkoušeno testy |
| Interactive Brokers – kód Ca | [příručka IBKR, kódy](https://www.ibkrguides.com/reportingreference/reportguide/codes_default.htm) | „Ca“ je zrušený obchod: z výsledků vyhledávače 28. 12. 2026, stránka se odsud neotevřela. Jak výpis zrušení zapisuje (jestli zůstává i původní řádek), doložené nemáme, proto takový řádek nepočítáme a ukazujeme ho mezi nerozpoznanými | vyzkoušeno testy na vymyšleném řádku |
| Coinbase, Binance, Trading 212, XTB, Coinmate, Anycoin | – | oficiální popis sloupců CSV jsme nenašli nebo nešel otevřít | později; zatím přes průvodce mapováním |

Kde se hledalo: support.kraken.com, docs.kraken.com, help.coinbase.com, docs.cdp.coinbase.com, binance.com/support, helpcentre.trading212.com, docs.trading212.com, ibkrguides.com, xtb.com (centrum nápovědy), coinmate.io a jeho GitHub, anycoin.cz.

## 10. Co se nepodařilo ověřit

- **Text směrnice DAC8** v Úředním věstníku EU (eur-lex.europa.eu odmítá automatické čtení). Výčet hlášených údajů je z českého návrhu a z rozdílové tabulky. Doplněno 26. 12. 2026: kolo 2 revize text otevřelo a výčet i lhůty souhlasí (`docs/revize/02-revize.md`, „Ověřená fakta“).
- **Znění zákona po třetím čtení.** Sněmovna přijala dva technické pozměňovací návrhy (C5, C8); jejich text jsme nečetli.
- **Senát.** Stránky senat.cz jsou blokované; že Senát o návrhu nejednal, plyne z průběhu tisku na psp.cz. V historii tisku je i zmínka „navrženo na pořad 41. schůze (od 12. 1. 2027)“, kterou neumíme vysvětlit.
- **Definice elektronického peněžního tokenu** v nařízení MiCA (EU) 2023/1114 a to, zda ji konkrétní stablecoin splňuje.
- **Zda burza hlásí částky před poplatky, nebo po nich.**
- **Oficiální popis exportů** většiny burz (viz část 9).
- **Hranice vyšší sazby 2027** jako hotová částka v úředním sdělení (dopočteno z nařízení vlády).
- **e-Sbírka** (e-sbirka.gov.cz) vracela chybu; zákony jsme četli na zakonyprolidi.cz.
