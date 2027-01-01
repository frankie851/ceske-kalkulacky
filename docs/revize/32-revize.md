# Revize kroku 32 – Sdílet, nebo nesdílet?

## Kolo 1 – 2027-01-01
Kontroloval: Opus 5.6, effort High · Větev: `claude/project-thread-9fwm8g` (draft PR 54) · Commit: `76e1e12`

Zadání počítalo s větví `feature/32-sdilet-nebo-nesdilet`. Stavitel pracoval ve větvi uvedené výše a v první řádce své zprávy to přiznal. Tahle revize je uložená ve větvi `claude/project-thread-hgypwt`, která z ní vychází a navíc obsahuje jen tento soubor.

### Verdikt
**Nepouštět**

Samotný výpočet důchodu a dělení výdělků je správný: vlastní přepočet vyšel ve všech kontrolních dvojicích na korunu stejně a parametry sedí se zákonem. Nástroj ale na třech místech říká o zákoně něco, co neplatí. Nejvážnější je tvrzení, že sdílení nemění výchovné: u rodiny s dětmi a nízkým příjmem jednoho z rodičů, tedy u lidí, pro které sdílení vzniklo, kvůli tomu nástroj přínos sdílení výrazně nadhodnotí. Opravy jsou ohraničené, jádro se přepisovat nemusí.

Nálezy: 3 kritické, 3 vysoké, 5 středních, 3 nízké.

### Nálezy
| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-01 | Kritická | `rules.json`, pravidlo `jine` (stav „platí“); stránka, „Jiné nároky“; `docs/zdroje/32-zdroje.md`; zpráva | Nástroj tvrdí: „Výchovné je pevná částka za dítě a sdílením se nemění.“ To neplatí. Úřad u péče o malé děti porovná dvě varianty a použije výhodnější: (a) roky péče vynechá a přidá výchovné 500 Kč za každé dítě, (b) k rokům péče přičte průměrnou mzdu a výchovné dá až od třetího dítěte. Sdílení zvedne průměr výdělků, a tím může variantu přehodit. Nástroj tyto varianty nepočítá a u výsledku to neříká. Je to jen v seznamu „Co výpočet nezohledňuje“, na telefonu asi o 11 000 bodů (zhruba 15 obrazovek) níž, a bez toho, že to mění právě rozdíl mezi sdílením a nesdílením. | § 19a odst. 1 až 5 a § 34a odst. 1 zákona č. 155/1995 Sb.; ČSSZ, Důchodová reforma: „Obě varianty však budeme automaticky srovnávat“. **Příklad:** muž 1970, 62 000 Kč, od 1989, důchod 2035; žena 1972, 18 000 Kč, od 1991, důchod 2038, 2 děti, roky 1998–2003 bez výdělku a celé vyloučené (přesný režim); sňatek 1996. Nástroj: žena 16 203 → 21 313 Kč (**+5 110**), domácnost **+2 457 Kč**. Podle zákona: bez sdílení 18 837 Kč (varianta b, výchovné 0), se sdílením 22 313 Kč (varianta a, výchovné 1 000 Kč), tedy **+3 476**, domácnost **+823 Kč**. | Opravit text pravidla, zdroje i zprávu. Nejlépe doplnit vstup „roky péče o děti do 3 let a počet vychovaných dětí“ a počítat obě varianty. Když ne, dát přímo k výsledku viditelné upozornění: kdo pečoval o malé děti, má důchod bez sdílení pravděpodobně vyšší, než nástroj ukazuje, a přínos sdílení může být výrazně nižší. |
| R-02 | Kritická | `vystup.js`, `upozorneni()`; `rules.json`, `potrebnaDoba: 35` | U doby pojištění pod 35 let nástroj píše: „na řádný důchod nestačí… S kratší dobou vzniká nárok později, nebo vůbec.“ Pro lidi s 30 až 34 lety skutečné práce (bez náhradních dob) to není pravda, v důchodovém věku nárok mají. | § 29 odst. 3 písm. a) zákona č. 155/1995 Sb. (aspoň 30 let doby pojištění podle § 11 a § 13 odst. 1). Totéž píše ČSSZ na stránce o starobním důchodu. **Zopakování:** rychlý odhad, u druhého z manželů „Pracuje od roku“ 2005, odchod 2038 → 33 let a hláška, že to nestačí. Rychlý odhad přitom bere všechny roky jako práci. | Přidat do `rules.json` druhou podmínku (30 let bez náhradních dob). Pro 30–34 let napsat, že nárok vznikne, pokud jde o dobu bez náhradních dob. Současný text nechat jen pod 30 let a zmínit nárok o 2 roky později při 20 letech pojištění, popř. 15 letech bez náhradních dob (§ 29 odst. 2 písm. g) a odst. 3 písm. b)). |
| R-03 | Kritická | `vystup.js`, `coKdyz()`, část Rozvod; chybí i v „Jak sdílení funguje“ | „Každému zůstane jeho přepočtený důchod a na druhém už nezávisí.“ Zákon říká něco jiného: už přiznaný důchod se může snížit, když se při vyřizování důchodu druhého z dvojice nově stanoví sdílený základ, nebo když se zjistí, že se sdílení použít nemá. Přeplatek pak úřad může chtít zpět. O téhle možnosti nástroj nikde nemluví. Rozvod na tom nic nemění, protože rozdělené roky zůstávají. | § 118a odst. 3 zákona č. 582/1991 Sb. ve znění od 1. 1. 2027: „Jestliže byl občanu snížen starobní důchod v důsledku nově stanoveného sdíleného vyměřovacího základu… v řízení o stanovení výše starobního důchodu osoby, s níž občan učinil společné prohlášení… má plátce důchodu vůči tomuto občanu nárok na vrácení…“. K tomu § 85a odst. 5 (povinná součinnost při řízení o důchodu druhého) a § 18a odst. 5 zákona č. 155/1995 Sb. | Větu „a na druhém už nezávisí“ smazat. Doplnit pravidlo: i přiznaný důchod se může později upravit podle údajů druhého a přeplatek se vrací; oba mají povinnost úřadu poskytnout součinnost, i po rozvodu. Uvést zdroj. |
| R-04 | Vysoká | `vystup.js`, hlavní číslo výsledku; `ui.js` a `index.njk`, spodní lišta | Největší číslo na stránce říká „Kolik sdílení přesune… měsíčně mezi vašimi důchody“, ale je to vyšší z obou změn. Když se změny liší, číslo neplatí. Věta a tabulka pod ním jsou správně, takže si odporují s nadpisem. | **A)** Výchozí zadání, jen mzda druhého 18 000 Kč: číslo 5 218 Kč, první přitom ztrácí jen 3 150 Kč. **B)** Mzdy 22 000 a 14 000 Kč, druhý pracuje od 2007, sňatek 2007: „přesune 1 409 Kč mezi vašimi důchody“, ve skutečnosti první ztratí 1 409 Kč a druhý nedostane nic. | Nahoře ukázat obě změny zvlášť (např. „první −3 150 Kč, druhý +5 218 Kč“), stejně i ve spodní liště. Slovo „přesune“ použít jen při shodných částkách. |
| R-05 | Vysoká | `vystup.js`, `vysvetleni()` | „Oba jste ve stejném pásmu… součet důchodů se mění jen málo.“ se ukáže i tehdy, když domácnost ztratí stovky až přes tisíc korun měsíčně. Podmínka nebere v úvahu různou dobu pojištění ani nejnižší důchod. | Příklad B z R-04: domácnost −1 409 Kč měsíčně (−16 908 Kč ročně), a pod tím věta „mění jen málo“. Druhý: 1970, od 1988, 80 000 Kč, důchod 2035 a 1972, od 2012, 45 000 Kč, důchod 2037, sňatek 2012: domácnost −693 Kč, stejná věta. | Větu řídit skutečným rozdílem domácnosti. Když je velký, říct důvod: různá délka pojištění, nebo nejnižší procentní výměra, kvůli které druhý nezíská nic. |
| R-06 | Vysoká | `ui.js`, `prepniRezim()` | Přesný výpočet převezme rychlý odhad jen při prvním přepnutí. Kdo se vrátí, změní mzdu a přepne znovu, dostane bez upozornění výsledek ze staré mzdy i staré doby pojištění. Text přitom slibuje: „roky se předvyplní tímhle odhadem“. | Mzda druhého 18 000 → přesný → zpět na rychlý → 40 000 (výsledek 1 575 Kč) → přesný: ukáže se znovu 5 218 Kč. | Když do tabulky uživatel nic nenapsal, při přepnutí ji vyplnit znovu. Když napsal, upozornit, že tabulka patří k dřívějšímu odhadu, a nabídnout „Vyplnit znovu odhadem“. Doplnit test. |
| R-07 | Střední | `rules.json`, pravidlo `partneri` (stav „nejasné“); zdroje; zpráva | Nástroj píše, že u partnerů je zákon nejasný. Není: partnerství i registrované partnerství se pro účely tohoto zákona považují za manželství. | § 24 odst. 2 zákona č. 155/1995 Sb.: „Za manžela (manželku) se pro účely tohoto zákona považuje též partner (partnerka) a registrovaný partner (registrovaná partnerka)… a za manželství se považuje též partnerství a registrované partnerství.“ | Stav „platí“, zdroj § 24 odst. 2, přidat i partnerství uzavřené od roku 2025, zrušit radu „ověř si to“. |
| R-08 | Střední | `vypocet.js`, `doplnRadu()` | Budoucí roky se dopočítají z posledního zadaného roku bez ohledu na vyloučené dny. Kdo byl v posledním roce dlouho nemocný nebo na rodičovské, má dopočtený nízký výdělek až do důchodu. Zadání to doslova nezakazuje a hodnoty jsou v polích vidět, ale snadno se přehlédnou. | 480 000 Kč ročně v letech 2022–2024, v roce 2025 120 000 Kč a 274 vyloučených dnů: nástroj doplní každý další rok 126 780 Kč místo asi 507 000 Kč. | Podíl počítat z denního výdělku za nevyloučené dny, nebo upozornit, když má poslední zadaný rok vyloučené dny. |
| R-09 | Střední | „Jak sdílení funguje“ | Chybí dvě pravidla: 1) po zrušení sdílení můžou manželé podat nové společné prohlášení; 2) podle ČSSZ se sdílení přerušuje, když jeden z manželů pracuje v cizině a nemá po celý rok příjmy v Česku. Druhé je jen ve zprávě, na stránce stojí pouze „Práci v cizině“ jako nezohledněná. | § 18b odst. 2 poslední věta zákona č. 155/1995 Sb.; ČSSZ, Důchodová reforma, odstavec o přerušení sdílení. | Doplnit obě pravidla. U druhého uvést, že jde o výklad ČSSZ. |
| R-10 | Střední | `test/vypocet.test.js`, `test/vystup.test.js`, e2e | Testy výpočtu jsou poctivé, očekávané hodnoty mají rozepsané ručně. Chybí ale testy na místa, kde jsou chyby: 30–34 let pojištění, hlavní číslo při různých změnách, věta o součtu při různé délce pojištění, opakované přepnutí režimu. Test 17 (odchod po roce 2034) počítá vzorec přímo v testu, výsledný důchod z nástroje s číslem nesrovnává. | Čtení testů. Odchody po roce 2034 jsem ověřil vlastním přepočtem, jsou správně. | Doplnit testy k R-01, R-02, R-04, R-05 a R-06. V testu 17 zkontrolovat důchod, který vrátí `duchod()`. |
| R-11 | Střední | Formulář, rok sňatku | Nástroj přijme sňatek před narozením manželů a počítá s ním bez hlášky. | Narození 1990 a 1992, sňatek 1970: „Sdílejí se roky 1971 až 2056“. | Odmítnout sňatek dřív než v 16 letech mladšího z manželů. |
| R-12 | Nízká | Věta ve výsledku | U výchozí ukázky vyjde „Domácnost dohromady dostane o 1 Kč měsíčně méně.“ Je to jen zaokrouhlení, působí jako skutečná ztráta. | Otevřít stránku bez změn. | Rozdíl do pár korun popsat jako „prakticky stejně“. |
| R-13 | Nízká | Hlášky u výdělků | „45 000,50“ hlásí jen „v celých korunách“, text „abc“ v tabulce „musí být nezáporné číslo“. Rok sňatku 1950 i 3000 dostane jen „Zadej rok sňatku, třeba 1996“ bez povoleného rozsahu. | Vyzkoušeno v prohlížeči. | Napsat povolený rozsah, místo „nezáporné“ použít „číslo od nuly výš“. |
| R-14 | Nízká | Celá stránka na telefonu | Na šířce 360 px má stránka asi 19 000 bodů. Výsledek začíná až na 4 000 a omezení jsou úplně dole. | Měřeno v prohlížeči. | Pravidla „Jak sdílení funguje“ sbalit, omezení posunout hned pod výsledek. |

### Ověřená fakta
Zdroje jsem hledal sám v e-Sbírce (znění k 1. 1. 2027) a na webu ČSSZ, teprve potom jsem je porovnal s údaji stavitele.

| Pravidlo nebo údaj | Hodnota v nástroji | Hodnota ve zdroji | Zdroj | Sedí |
|---|---|---|---|---|
| Kdo žádá a jak | Oba společně, tiskopis, ověřené podpisy | Stejně | § 18b odst. 1 a 3 zák. 155/1995 | Ano |
| Do kdy | Za trvání manželství, nejpozději v den první žádosti o starobní důchod | Stejně | § 18b odst. 1 | Ano |
| Které roky | Od roku po sňatku do roku před prvním důchodem, zánikem manželství nebo zrušením; i před rokem 2027 | Stejně | § 18a odst. 4; ČSSZ (příklad sňatku 1990, sdílení od 1991 do 2026) | Ano |
| Výběr roků | Nejde | Nejde | ČSSZ, Důchodová reforma | Ano |
| Co se dělí | Denní průměry, jen společný počet dnů; rok bez výdělku jednoho se nesdílí | Stejně | § 18a odst. 1 až 3 | Ano |
| Podmínka roku přiznání | Oba důchody přiznané po roce 2026 | Stejně | § 18a odst. 5 | Ano |
| Zrušení | Společně i jednostranně, jen do budoucna | Stejně, a jde podat nové prohlášení | § 18b odst. 2, § 18a odst. 4 písm. c); ČSSZ | Neúplné (R-09) |
| Rozvod | Rozdělené roky zůstávají; důchod „na druhém už nezávisí“ | První část ano, druhá ne | § 18a odst. 4 písm. b); § 118a odst. 3 zák. 582/1991 | **Ne (R-03)** |
| Úmrtí, když oba pobírají důchod | Vdovský = 50 % procentní výměry, vyšší důchod celý a z nižšího polovina procentní výměry | Stejně | § 51 odst. 2, § 59 odst. 1 | Ano |
| Úmrtí před důchodem | Nejasné | Zákon to výslovně neřeší | § 18a odst. 4 a 5 | Ano |
| Invalidní důchod | Ze sdílených základů se nepočítá, v těch letech se nesdílí | Stejně | § 16 odst. 2, § 18a odst. 4 | Ano |
| Výchovné | Sdílením se nemění | Může se změnit volbou varianty péče | § 19a, § 34a odst. 1 | **Ne (R-01)** |
| Partneři | Nejasné | Platí i pro ně | § 24 odst. 2 | **Ne (R-07)** |
| Potřebná doba pojištění | 35 let | 35 let, nebo 30 let bez náhradních dob | § 29 odst. 1 písm. k) a odst. 3 písm. a) | **Ne (R-02)** |
| Redukční hranice 2027 | 22 732 a 206 652 Kč | Stejně | NV č. 177/2026 Sb., § 2 | Ano |
| Základní a nejnižší procentní výměra | 5 170 a 5 170 Kč, vdovský 2 585 Kč | Stejně | NV č. 177/2026 Sb., § 3 a 4 | Ano |
| Všeobecný vyměřovací základ 2025, koeficient, průměrná mzda | 48 900 Kč; 1,0565; 51 663 Kč | Stejně | NV č. 177/2026 Sb., § 1; ČSSZ, přehled 2027 | Ano |
| Řada základů 1986–2025 a stropy 2008–2027 | 40 a 20 hodnot | Všechny řádky stejné | Kalkulačka ČSSZ (soubor Excel); rok 2024 i NV č. 365/2025 Sb. | Ano |
| Zápočet do 1. hranice | 98 % (2027), každý rok o 1 bod méně, 90 % od 2035 | Stejně | § 15 odst. 3 | Ano |
| Zápočet mezi hranicemi | 26 % | 26 % | § 15 odst. 3 písm. b) | Ano |
| Sazba za rok pojištění | 1,490 % (2027) až 1,450 % (od 2035) | Stejně | § 34 odst. 1 | Ano |
| Důchodový věk | Tabulka 1936–1973, pak +1 měsíc ročně, od 1989 67 let | Všech 38 řádků stejných | § 32 a příloha č. 1 | Ano |
| Kde vzít výdělky | ePortál ČSSZ, Moje konto a Informativní důchodová aplikace | Stejně | ČSSZ, Informativní výpis konta | Ano |

### Kontrolní příklady
Vlastní skript napsaný přímo podle zákona, nezávisle na kódu nástroje. Uvedené jsou důchody prvního / druhého z manželů bez sdílení → se sdílením. Kromě důchodů jsem srovnal i osobní vyměřovací základ a výpočtový základ, všude stejně. Mzdy jsou násobky průměrné mzdy.

| Vstup | Můj výsledek | Výsledek nástroje | Sedí |
|---|---|---|---|
| Oba pod 1. hranicí: 0,42 a 0,28 průměru, 44 a 42 let, důchod 2027 a 2029, sňatek 1986 | 19 103 / 13 797 → 16 838 / 15 804 | Stejně | Ano |
| Jeden vysoko nad 1. hranicí, druhý pod ní: 3,0 a 0,30, 44 a 40 let, 2030 a 2032, sňatek 1990 | 41 485 / 13 245 → 31 061 / 25 356 | Stejně | Ano |
| Jeden nad 2. hranicí: 5,0 a 0,8, 45 a 42 let, 2027 a 2029, sňatek 1988 | 52 171 / 21 737 → 41 418 / 35 267 | Stejně | Ano |
| Různá doba pojištění 46 a 31 let: 1,3 a 0,5, 2035 a 2038, sňatek 1996 | 26 514 / 12 059 → 24 334 / 15 138 | Stejně | Ano |
| Manželství jen 1998–2012: 1,6 a 0,55, 45 a 44 let, 2033 a 2037 | 28 831 / 19 163 → 27 523 / 20 407 | Stejně | Ano |
| Vyloučené dny v letech 2001–2005 (různé počty): 1,2 a 0,6, 2041 a 2043, sňatek 1999 | 25 619 / 19 591 → 23 494 / 21 803 | Stejně | Ano |
| Základ přesně na 1. hranici a ±1 Kč (22 731 / 22 732 / 22 733) | výpočtový základ 22 277 / 22 278 / 22 278, důchod 18 448 | Stejně | Ano |
| Péče o 2 děti (R-01), žena bez sdílení → se sdílením | 18 837 → 22 313 (+3 476) | 16 203 → 21 313 (+5 110) | **Ne** |

**Srovnání s úřední kalkulačkou ČSSZ** (soubor Excel, tři nové případy, důchod 2027 bez sdílení; výsledek nástroje je stejný jako můj přepočet podle zákona):

| Vstup | ČSSZ | Podle zákona | Rozdíl |
|---|---|---|---|
| Průměrný výdělek, 44 let | 24 702 | 24 701 | 1 Kč |
| 0,45 průměru, tři roky s vyloučenými dny, 38 let | 17 858 | 17 858 | 0 |
| 1,8 průměru, 46 let | 32 950 | 32 950 | 0 |

Rozdíl 1 Kč vzniká tím, že kalkulačka zaokrouhlí i mezisoučet. Stavitel to ve zprávě správně vysvětlil, jen se to může projevit i ve výsledném důchodu. Nález to není.

**Rychlý odhad a přesný výpočet** dávají při prvním přepnutí stejný výsledek. Rychlý odhad je jasně označený jako hrubý. Opakované přepnutí viz R-06.

**Nedovolené výpočty:** sdílení mimo manželství, výběr let ani zpětné zrušení nástroj neumožňuje. Po odchodu prvního do důchodu správně přestává sdílet.

### Definice hotovo
| Bod ze zadání | Stav | Jak ověřeno |
|---|---|---|
| Zdroje odpovídají na šest otázek s ustanovením | Nesplněno | Odpovědi tam jsou všechny, ale u výchovného a u partnerů jsou věcně špatně (R-01, R-07) a chybí § 118a (R-03) |
| Důchod bez sdílení souhlasí s úředním výpočtem | Splněno | Kalkulačka ČSSZ, tři vlastní případy |
| 15 a více příkladů s ručním postupem | Splněno | 18 příkladů, všechny požadované typy. Slabší je test 17 (R-10) |
| Test rychlý = přesný a test součtu základů | Splněno | Oba testy existují a procházejí; potvrzeno v prohlížeči |
| Křížová kontrola s modelovými příklady | Splněno | Vstupy a částky jsem srovnal s článkem Banky.cz, sedí; rozdíl 3–12 Kč je vysvětlený |
| Texty bez rady, důsledky podle kroku A | Nesplněno | Rada ve výsledku ani v pravidlech není. Důsledek rozvodu je popsaný nepřesně (R-03) |
| Příkazy procházejí, e2e vyplní 2 příklady, Lighthouse | Splněno | `npm test` 967 z 967, sestavení bez chyb, `npm run kontrola` 32 stránek bez nálezu, testy v prohlížeči 229 z 229 (spuštěné ve třech částech souběžně), Lighthouse nové stránky 100 ve všech čtyřech kategoriích (jeden běh) |
| 360 px, klávesnice, bez JavaScriptu | Splněno | Na 360 px nic nepřetéká (vlastní měření a snímky), klávesnice a stránka bez JavaScriptu přes e2e testy |
| Žádný požadavek mimo vlastní web | Splněno | Za běhu odešly jen požadavky na obrázky vlastního webu, bez zadaných údajů. Adresa, cookies i úložiště beze změny |
| Navigace, kategorie, vyhledávání, ostatní nástroje | Splněno | e2e testy všech nástrojů procházejí; sestavení se skrytými nástroji také |
| Zadání, zdroje a zpráva existují a jsou úplné | Splněno | Zadání je doslovná kopie. Věcné chyby ve zdrojích viz první řádek |

**Mimo rozsah a zásahy jinde:** nic z části „Mimo rozsah“ nástroj nedělá. Mimo svou složku stavitel změnil jen zařazení do webu (kategorie, situace, stránka změn 2027, přehled adres, seznam pro Lighthouse) a výsledek automatické kontroly. Nové závislosti nepřibyly, hesla, klíče ani osobní údaje ve větvi nejsou. Částky a sazby zákona v kódu natvrdo nejsou.

**Poctivost:** u nástroje je „Pravidla ověřena k 1. 1. 2027“, „orientačně, v dnešních cenách“ i věta „Nejde o investiční, daňové ani právní poradenství. Výpočty jsou orientační.“ Nevratnost je popsaná správně a věcně.

### Co se nepodařilo zkontrolovat
- **Kalkulačku MPSV** jsem nezkoušel, srovnání stojí na kalkulačce ČSSZ.
- **Úřední příklad se sdílením v korunách** jsem na webu ČSSZ ani MPSV nenašel. Sdílení je ověřené proti textu zákona a vlastnímu přepočtu.
- **Jak úřad určí počet dnů s výdělkem** v roce, kdy někdo pracoval jen část roku bez vyloučené doby. Nástroj to přiznává jako zjednodušení.
- **Jak v praxi proběhne úprava už přiznaného důchodu** podle § 118a odst. 3 (R-03). Zákon ji umožňuje, metodiku jsem nenašel.
- **Skutečný telefon, čtečku obrazovky a uložení do PDF** jsem nezkoušel, jen prohlížeč zúžený na 360 px.

### Co má David vyzkoušet sám
- Na telefonu zadat mzdy 22 000 a 14 000 Kč, druhý pracuje od 2007, sňatek 2007. Uvidíš nálezy R-04 a R-05 na vlastní oči.
- Po opravách projít příklad z R-01 a zkontrolovat, že upozornění na péči o děti je vidět hned u výsledku.
- Zkusit tlačítko „Vytisknout nebo uložit jako PDF“ na telefonu i na počítači.
- Zeptat se ČSSZ na dvě věci: co se sdílením, když jeden z manželů zemře před důchodem, a kdy se může už přiznaný důchod kvůli sdílení snížit.

### Stav oprav – 2027-01-01
Opravy jsou ve větvi `claude/project-thread-9fwm8g` (draft PR 54), do které je tahle revize převzatá. Fakta u nálezů R-01, R-02, R-03, R-07 a R-09 jsem si ověřil sám v e-Sbírce ve znění k 1. 1. 2027 a na webu ČSSZ; všechna sedí s tím, co píše kontrolor. Opravy se v souborech `vystup.js` a `rules.json` prolínají, proto jsou ve dvou commitech místo jednoho na nález.

| ID | Stav | Co jsem udělal | Commit |
|---|---|---|---|
| R-01 | Opraveno (variantou s upozorněním, bez výpočtu obou variant) | Ověřeno: § 19a odst. 1 až 5 a § 34a odst. 1 a 2 zákona č. 155/1995 Sb., ČSSZ. Pravidlo `jine` už netvrdí, že se výchovné sdílením nemění. Pravidlo `pece` (nově „Péče o děti a výchovné“) popisuje obě varianty a to, že sdílení může variantu přehodit. Přímo v oddíle s čísly výsledku, hned pod tabulkou, je viditelné upozornění „Pečoval někdo z vás o dítě do 3 let? Pak počítej s jinými čísly“: kdo pečoval, má důchod bez sdílení nejspíš vyšší, než nástroj ukazuje, a rozdíl může být výrazně menší. Opravené jsou i zdroje, zpráva a seznam „Co výpočet nezohledňuje“. Výpočet obou variant jsem nedoplnil: chtěl by nový vstup (roky péče, počet dětí), tedy novou funkci, a stojí na pravidle, které zákon neříká jasně (§ 19a odst. 4 neříká, jestli se ocenění za péči přičítá před rozdělením podle § 18a, nebo po něm; ČSSZ to na webu neuvádí). Příklad kontrolora (+3 476 Kč místo +5 110 Kč) jsem proto nepřepočítával, závisí na tomhle výkladu. Jestli upozornění stačí, ať posoudí další revize a David. Testy: `R-01` v `test/vystup.test.js` a v e2e. | `cb8d8ce` |
| R-02 | Opraveno | Ověřeno: § 29 odst. 1 písm. k), odst. 2 písm. g) a odst. 3 písm. a) a b). Do `rules.json` přibylo `vypocet.narok` (30 let bez náhradních dob; o 2 roky později při 20 letech, nebo 15 letech bez náhradních dob). Pro 30 až 34 let nástroj píše, že doba stačí jen bez náhradních dob. Text „nestačí“ zůstal jen pod 30 let a říká, kdy nárok vzniká později. Testy: `R-02` (34, 33, 30, 29 a 35 let) a e2e (33 let). | `cb8d8ce` |
| R-03 | Opraveno | Ověřeno: § 118a odst. 3 a § 85a odst. 5 zákona č. 582/1991 Sb. ve znění od 1. 1. 2027 (doslovné znění je ve zdrojích). Věta „a na druhém už nezávisí“ je pryč. Nové pravidlo `uprava` (stav platí): přiznaný důchod se může snížit, přeplatek se vrací, druhý z dvojice musí úřadu dodat údaje, i po rozvodu. Je v části „Co když“ pod Rozvodem i v „Jak sdílení funguje“. Zákon č. 582/1991 Sb. je mezi zdroji nástroje. Test: `R-03` a e2e. | `cb8d8ce` |
| R-04 | Opraveno | Nahoře jsou obě změny zvlášť (nadpis „O kolik sdílení změní důchody“, u každého z manželů jeho částka se znaménkem). Spodní lišta ukazuje totéž („−3 150 / +5 218 Kč“, popisek „Změna: první / druhý“). Slovo „přesune“ se už nepoužívá vůbec. Testy: `R-04` (oba příklady kontrolora) a e2e na 360 px včetně toho, že se lišta vejde. | `cb8d8ce` |
| R-05 | Opraveno | Závěrečná věta vysvětlení se řídí rozdílem domácnosti: do 5 Kč „prakticky nemění“, jinak „Dohromady to u domácnosti dělá o X Kč měsíčně méně/více“. Před ní jsou důvody: pásma, nejnižší procentní výměra (nová věta) a doba pojištění. Testy: `R-05` (oba příklady kontrolora, −1 409 Kč a −693 Kč) a e2e. | `cb8d8ce` |
| R-06 | Opraveno | Dokud uživatel do tabulky ani do doby pojištění nesáhne, každé přepnutí na přesný výpočet ji vyplní znovu aktuálním rychlým odhadem. Po ruční úpravě se tabulka nepřepisuje; když se mezitím změnila mzda, začátek práce nebo rok odchodu, ukáže se nad ní upozornění s odkazem na tlačítko „Vyplnit znovu odhadem“. Testy: dva e2e testy `R-06` (postup kontrolora a ručně upravená tabulka). | `cb8d8ce` |
| R-07 | Opraveno | Ověřeno: § 24 odst. 2 zákona č. 155/1995 Sb. Pravidlo `partneri` má stav platí, zdroj § 24 odst. 2, zmiňuje partnerství od roku 2025 a radu „ověř si to“ už nemá. Opravené jsou i zdroje a zpráva. Test: `R-07 a R-09`. | `cb8d8ce` |
| R-08 | Opraveno | `doplnRadu()` bere podíl průměrné mzdy z výdělku za den bez vyloučených dob. Příklad kontrolora: dopočtený rok je 508 515 Kč místo 126 780 Kč. Test s ručním postupem ve `test/vypocet.test.js`. | `fc61298` |
| R-09 | Opraveno | 1) Pravidlo `zruseni` říká, že po zrušení jde podat nové společné prohlášení (§ 18b odst. 2 poslední věta). 2) Nové pravidlo `cizina` s doslovnou citací ČSSZ a s poznámkou, že jde o výklad ČSSZ, který v § 18a není; stav nejasné. Test: `R-07 a R-09`. | `cb8d8ce` |
| R-10 | Opraveno | Přibyly testy k R-01 až R-09 a R-11 až R-13 (8 testů textů a kontroly zadání, 1 test výpočtu, 5 testů v prohlížeči). Test 17 teď porovnává důchod vrácený funkcí `duchod()` s ručním výpočtem pro odchod v roce 2035 (19 638 Kč) a 2031 (20 372 Kč). | `fc61298`, `cb8d8ce` |
| R-11 | Opraveno | Sňatek dřív než v roce, kdy bylo mladšímu z manželů 16 let, nástroj odmítne s hláškou, která ten rok říká. Hranice je v `rules.json` (`limity.vekSnatkuOd`). Test: `R-11` a e2e. | `cb8d8ce` |
| R-12 | Opraveno | Rozdíl domácnosti do 5 Kč věta popisuje jako „prakticky stejně“ (hranice v `rules.json`, `limity.rozdilZaokrouhleniKc`). V tabulce zůstává přesné číslo. Test: výchozí zadání ve `test/vystup.test.js` a e2e. | `cb8d8ce` |
| R-13 | Opraveno | Hlášky říkají rozsah: mzda „od 1 Kč do 500 000 Kč“, rok sňatku „mezi 1966 a 2080“, výdělek v tabulce „číslo od nuly výš, nejvýš 20 000 000 Kč“ a vyloučené dny „0 až 365/366“. Test: `R-13` a e2e. | `cb8d8ce` |
| R-14 | Odloženo | Nízká závažnost a není to minutová úprava: sbalení pravidel mění chování stránky bez JavaScriptu a při tisku a blok „Co výpočet nezohledňuje“ vykresluje společný layout všech nástrojů, takže by šlo o zásah mimo nástroj. Nejdůležitější omezení (péče o děti) je po opravě R-01 přímo u výsledku. | — |

Kontroly po opravách (1. 1. 2027): `npm test` 976 z 976, `npm run build` bez chyb, `npm run kontrola` 32 stránek bez nálezu, `npm run test:e2e` 234 z 234, Lighthouse nové stránky 100 ve všech čtyřech kategoriích (medián ze 3 běhů). Při novém průchodu bodů „Ověření a definice hotovo“ jsem nenašel žádný nesplněný bod, který by v revizi nebyl, proto tabulka nemá řádek „navíc“.

## Kolo 2 – 2027-01-01
Kontroloval: Opus 5.6, effort High · Větev: `claude/project-thread-9fwm8g` (draft PR 54) · Commit: `6a97d42`

Kontrola po opravách z kola 1. Tahle sekce je uložená ve větvi `claude/project-thread-2g3n9t`, která vychází z kontrolované větve a navíc obsahuje jen ji.

### Verdikt
**Pustit po opravách**

Všechny tři kritické nálezy z kola 1 jsou opravené správně a výpočet důchodu i sdílení sedí s mým přepočtem na korunu. Zbývají dva vysoké nálezy, oba jen v přesném výpočtu. Nejvážnější je dopočet budoucích let u člověka, který měl v posledních zadaných letech rodičovskou nebo dlouhou nemoc: nástroj mu může ukázat důchod o tisíce korun vedle a u sdílení i opačný směr. Oprava R-08 tenhle problém vyřešila jen pro jeden případ. Rychlý odhad oběma chybami netrpí.

Nálezy, které zbývají: 0 kritických, 2 vysoké, 3 střední, 2 nízké.

### Jak dopadly nálezy z kola 1
| ID | Výsledek | Jak ověřeno |
|---|---|---|
| R-01 | **Vyřešeno** | Nepravdivá věta o výchovném zmizela z pravidel, zdrojů i zprávy. Upozornění je na telefonu hned pod tabulkou s čísly (vlastní měření a snímek, 360 px). Obě varianty jsou popsané podle § 19a a § 34a. Příklad z kola 1 jsem přepočítal znovu: nástroj ukazuje ženě +5 110 Kč, podle zákona je to +3 476 Kč, takže text „může být výrazně menší“ odpovídá. Upozornění místo výpočtu považuji za dostatečné pro zveřejnění, kolo 1 ho jako řešení připouštělo. Nepřesnosti v textu viz R-16 a R-17. |
| R-02 | **Vyřešeno** | Texty pro 35, 30 až 34 a méně než 30 let sedí s § 29 odst. 1 písm. k), odst. 2 písm. g) a odst. 3. Vyzkoušeno s 33 lety. |
| R-03 | **Vyřešeno** | Nový text odpovídá § 118a odst. 3 a § 85a odst. 5 zákona č. 582/1991 Sb. Je u rozvodu i v pravidlech. |
| R-04 | **Vyřešeno** | Obě změny jsou zvlášť nahoře i ve spodní liště, na 360 px se vejdou. |
| R-05 | **Vyřešeno** | Závěrečná věta se řídí skutečným rozdílem. Jiná věta ve stejném odstavci je ale nepřesná, viz R-18. |
| R-06 | **Vyřešeno** | Postup z kola 1 už dává správný výsledek (−1 575 / +1 575 Kč), ručně upravená tabulka i doba pojištění zůstanou a ukáže se upozornění. Podobná chyba zůstala jinde, viz R-15. |
| R-07 | **Vyřešeno** | Sedí s § 24 odst. 2. |
| R-08 | **Trvá, závažnost zvýšena na vysokou** | Původní příklad je opravený, jiné běžné případy ne. Viz níže. |
| R-09 | **Vyřešeno** | Sedí s § 18b odst. 2 a s webem ČSSZ. |
| R-10 | **Vyřešeno** | Vrátil jsem v kopii mimo repozitář šest původních chyb (R-01, R-02, R-05, R-08, R-11, R-12) a testy pokaždé selhaly, jak mají. Test 17 už kontroluje skutečný výsledek nástroje. |
| R-11 | **Vyřešeno** | Sňatek 1987 odmítnut, 1988 přijat (mladší 1972). |
| R-12 | **Vyřešeno** | Výchozí ukázka píše „prakticky stejně“. |
| R-13 | **Vyřešeno** | Prázdné pole, záporné číslo, 999 999 999 i rok mimo rozsah mají srozumitelnou hlášku. |
| R-14 | **Trvá** (odloženo) | Viz níže. |

### Nálezy
| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-08 | Vysoká | `vypocet.js`, `doplnRadu()`; tabulka v přesném výpočtu | Budoucí roky se dopočítají z posledního zadaného roku. Když je to rok rodičovské nebo dlouhé nemoci, výsledek je špatně, a to třemi způsoby: **a)** výdělek 0 a celý rok vyloučený → nástroj doplní nulu až do důchodu a ty roky ani nesdílí; **b)** výdělek prázdný a celý rok vyloučený → nástroj do vyloučeného roku přidá výdělek, který člověk neměl; **c)** malý výdělek (třeba odměna) a skoro celý rok vyloučený → přepočet na celý rok vyletí na milionový příjem. Případ c) vznikl až opravou R-08. Nástroj na nic z toho neupozorní, dopočtená čísla jsou jen šedě v polích tabulky. Týká se hlavně rodičů malých dětí. | **Zopakování:** první 1983, pracuje od 2003, 70 000 Kč; druhý 1985, od 2007, 40 000 Kč; sňatek 2015; přepnout na přesný výpočet. U druhého dát v letech 2023–2025 celý rok vyloučený a výdělek 0. Když budoucí roky zůstanou vyplněné: druhý 20 993 → 22 745 Kč, první −1 715 Kč. **a)** Roky od 2026 smazat (má je dopočítat nástroj): druhý 13 517 → 14 887 Kč, první jen −387 Kč. **b)** Smazat i roky 2023–2025 a nechat vyloučené dny: 21 445 → 23 197 Kč. **c)** 2023: 480 000 Kč bez vyloučených dnů, 2024: 60 000 Kč a 350 vyloučených dnů, dál prázdné: nástroj dopočítá 1 532 207 Kč ročně, druhý 29 585 → 27 401 Kč a **první získá** +2 236 Kč. Směr sdílení se otočil. | Podíl průměrné mzdy brát z posledního roku, který má výdělek a většinu roku bez vyloučených dnů. V prázdném roce s vyloučenými dny dopočítat výdělek jen za zbylé dny (celý rok vyloučený = 0). Nad tabulkou napsat, ze kterého roku se dopočítává a kolik to dělá měsíčně. Přidat testy na a), b) i c). |
| R-15 | Vysoká | `ui.js`, přesný výpočet, pole „Doba pojištění“ | Když uživatel v přesném výpočtu změní rok odchodu do důchodu (nebo rok narození, který ho přepíše), tabulka se prodlouží, ale doba pojištění, kterou předvyplnil sám nástroj, zůstane stará. Upozornění se neukáže. Stejné zadání pak dává v obou režimech jiný důchod. Je to stejný druh chyby jako R-06, jen jinou cestou. | Otevřít stránku, přepnout na přesný výpočet, u druhého změnit odchod z 2038 na 2042. Doba pojištění zůstane 47 let (má být 51). Přesný výpočet: 21 106 → 22 953 Kč. Rychlý odhad se stejnými údaji: 22 462 → 24 466 Kč. Rozdíl přes 1 300 Kč měsíčně. | Dokud uživatel do tabulky ani do doby pojištění nesáhl, při změně roku odchodu nebo narození předvyplnit obojí znovu. Když sáhl, upozornit na dobu pojištění. Přidat e2e test. |
| R-16 | Střední | Upozornění na péči u výsledku (`vystup.js`); pravidlo `pece`; `docs/zdroje/32-zdroje.md` | Nástroj popisuje srovnání dvou variant a výchovné jako platný stav a neříká, že se chystá změna. Dnes to platí, ale většina uživatelů půjde do důchodu za několik let. Podle připravované novely má výchovné u nově přiznaných důchodů skončit, automatické srovnání také a péče se má počítat do 4 let věku dítěte. Jiný nástroj na stejném webu (Co se mi mění 2027) na rozpracovanou novelu už upozorňuje. | ČSSZ, Důchodová reforma, část „Od nabytí účinnosti novely zákona o důchodovém pojištění v roce 2027“: „Ocenění za péči poté již plně nahradí výchovné… žádný srovnávací výpočet již automaticky dělat nebudeme.“ Ve Sbírce změna k 1. 1. 2027 není: znění zákona od 1. 7. 2027 má § 19a a § 34a beze změny. MPSV zveřejnilo zprávu „Senát vrátil důchodovou novelu do Sněmovny“. | Přidat do upozornění i do pravidla jednu větu: pravidla pro péči a výchovné se mají změnit, návrh zatím neplatí. Stav návrhu a odkaz zapsat do zdrojů. Po vyhlášení novely text přepsat. |
| R-17 | Střední | Stejné upozornění a pravidlo `pece` | „Nebo za dobu péče připočte průměrnou mzdu“ neplatí vždy. U péče o osobu ve stupni II (a o dítě do 10 let ve stupni I) je to jen polovina. U dětí se průměrná mzda připočte nejvýš za první dvě. Na výpočet to vliv nemá, nástroj péči nepočítá. | § 19a odst. 1 věta druhá a odst. 6 zákona č. 155/1995 Sb.; ČSSZ: „ve výši 100 % nebo 50 %“. | Doplnit „nejvýš u prvních dvou dětí“ a „u lehčí závislosti polovinu průměrné mzdy“. |
| R-18 | Střední | `vystup.js`, `vysvetleni()` | Věta „Přesunuté výdělky se proto u obou započítávají stejným procentem“ neplatí, když jsou oba pod první hranicí a odcházejí v různých letech. Hned další odstavec říká opak. | První 1963, 20 000 Kč, od 1983, odchod 2027; druhý 1970, 14 000 Kč, od 1991, odchod 2035; sňatek 1996. Nástroj napíše „stejným procentem“ a pod tím „pro rok 2027 platí zápočet 98 %… pro rok 2035 zápočet 90 %“. | Větu o stejném procentu použít jen při stejném procentu u obou. Jinak napsat jen, že jsou oba ve stejném pásmu. |
| R-14 | Nízká | Celá stránka na telefonu | Na šířce 360 px stránka po opravách narostla z asi 19 000 na 22 000 bodů. Výsledek začíná na 4 000. | Měřeno v prohlížeči. | Sbalit pravidla „Jak sdílení funguje“. Nebrání zveřejnění. |
| R-19 | Nízká | Řádky „Zdroj“ | Za zkratkou jsou dvě tečky: „zákona č. 155/1995 Sb..“ | Ve stránce je to dvanáctkrát. | Tečku přidat jen tehdy, když jí zdroj nekončí. |

### Ověřená fakta
V rozsahu změn. Zákony jsem znovu stáhl z e-Sbírky ve znění k 1. 1. 2027 a porovnal i s vyhlášeným zněním od 1. 7. 2027.

| Pravidlo nebo údaj | Hodnota v nástroji | Hodnota ve zdroji | Zdroj | Sedí |
|---|---|---|---|---|
| Sdílení od 1. 7. 2027 | Nezmiňuje změnu | § 18a a 18b beze změny | Zákon č. 155/1995 Sb., znění od 1. 7. 2027 | Ano |
| Dvě varianty péče a výchovné | Vyšší z obou; 500 Kč za každé dítě, nebo až od třetího | Stejně | § 19a odst. 2 a 3, § 34a odst. 1 a 2 | Ano |
| Ocenění za péči | Průměrná mzda | Průměrná mzda nebo polovina, nejvýš 2 děti | § 19a odst. 1, 5 a 6 | Neúplné (R-17) |
| Budoucnost výchovného | Nezmiňuje | Chystá se zrušení u nových důchodů | ČSSZ, Důchodová reforma | Neúplné (R-16) |
| Potřebná doba pojištění | 35 let; 30 bez náhradních dob; o 2 roky později 20, nebo 15 bez náhradních dob | Stejně | § 29 odst. 1 písm. k), odst. 2 písm. g), odst. 3 | Ano |
| Snížení už přiznaného důchodu a přeplatek | Může se stát, přeplatek se vrací | Stejně | § 118a odst. 3 zák. 582/1991 | Ano |
| Součinnost druhého z dvojice | Povinná na výzvu, i po rozvodu | Povinná; trvání manželství zákon nepodmiňuje | § 85a odst. 5 zák. 582/1991 | Ano |
| Partneři a registrovaní partneři | Můžou sdílet | Stejně | § 24 odst. 2 | Ano |
| Nové prohlášení po zrušení | Jde podat | Stejně | § 18b odst. 2 poslední věta | Ano |
| Práce v cizině | Výklad ČSSZ, stav nejasné | ČSSZ to uvádí, zákon ne | ČSSZ; § 18a odst. 4 | Ano |
| Zápočet a sazba podle roku | 98 až 90 %, 1,490 až 1,450 % | Stejně | § 15 odst. 3, § 34 odst. 1 | Ano |

### Kontrolní příklady
Nový vlastní skript podle zákona, nezávislý na kódu nástroje. Důchody prvního / druhého bez sdílení → se sdílením. Mzdy jsou násobky průměrné mzdy.

| Vstup | Můj výsledek | Výsledek nástroje | Sedí |
|---|---|---|---|
| Oba pod 1. hranicí: 0,40 a 0,25, 46 a 45 let, 2029 a 2031, sňatek 1990 | 18 667 / 13 197 → 16 432 / 15 230 | Stejně | Ano |
| Vysoko nad ní a pod ní: 2,6 a 0,33, 45 a 45 let, 2033 a 2035, sňatek 1994 | 37 458 / 14 959 → 29 190 / 25 704 | Stejně | Ano |
| Jeden nad 2. hranicí: 4,9 a 0,7, 43 a 43 let, 2031 a 2033, sňatek 1995 | 48 904 / 20 104 → 38 732 / 31 549 | Stejně | Ano |
| Různá doba pojištění 45 a 29 let: 1,2 a 0,5, 2035 a 2040, sňatek 2011 | 24 946 / 11 199 → 23 413 / 13 997 | Stejně | Ano |
| Manželství 2000 až 2011: 1,5 a 0,5, 46 a 45 let, 2034 a 2036 | 28 536 / 18 948 → 27 560 / 19 900 | Stejně | Ano |
| Vyloučené dny 2000–2003: 1,1 a 0,6, 46 a 46 let, 2036 a 2040, sňatek 1998 | 24 724 / 20 125 → 23 067 / 21 855 | Stejně | Ano |
| Základ na 1. hranici a ±1 Kč (22 731 / 22 732 / 22 733) | důchod 18 448 ve všech třech | Stejně | Ano |
| 3 000 náhodných dvojic | — | Stejně jako můj výpočet i jako nástroj před opravami | Ano |
| Rodičovská 2023–2025 v posledních zadaných letech (R-08 a), druhý z manželů | 20 993 → 22 745 (budoucí roky vyplněné) | 13 517 → 14 887 | **Ne** |
| Odchod změněný na 2042 v přesném výpočtu (R-15), druhý z manželů | 22 462 → 24 466 (rychlý odhad, 51 let) | 21 106 → 22 953 (47 let) | **Ne** |

V posledních dvou řádcích je „můj výsledek“ číslo, které dá nástroj při správně vyplněném zadání.

Srovnání s kalkulačkou ČSSZ jsem neopakoval. Výpočet důchodu se od kola 1 nezměnil a automatické srovnání v testech prochází.

### Definice hotovo
| Bod ze zadání | Stav | Jak ověřeno |
|---|---|---|
| Zdroje odpovídají na šest otázek s ustanovením | Splněno | Chyby z kola 1 jsou opravené, citace sedí. Chybí jen zmínka o novele (R-16) |
| Důchod bez sdílení souhlasí s úředním výpočtem | Splněno | Kolo 1 a automatický test; výpočet beze změny |
| 15 a více příkladů s ručním postupem | Splněno | Test 17 je opravený a postup jsem přečetl |
| Test rychlý = přesný a test součtu základů | Splněno s výhradou | Testy procházejí. Po změně roku odchodu v přesném výpočtu ale shoda neplatí (R-15) |
| Křížová kontrola s modelovými příklady | Splněno | Beze změny od kola 1, test prochází |
| Texty bez rady, důsledky podle kroku A | Splněno | Rada nikde není, rozvod a úprava důchodu odpovídají zákonu |
| Příkazy procházejí, e2e, Lighthouse | Splněno | `npm test` 976 z 976, sestavení bez chyb (i se skrytými nástroji), `npm run kontrola` 32 stránek bez nálezu, testy v prohlížeči 234 z 234 (ve třech souběžných částech), Lighthouse stránky 4× 100 |
| 360 px, klávesnice, bez JavaScriptu | Splněno | Nic nepřetéká, snímek výsledku, e2e testy |
| Žádný požadavek mimo vlastní web | Splněno | e2e test za běhu; adresa, cookies i úložiště prázdné |
| Navigace, kategorie, vyhledávání, ostatní nástroje | Splněno | e2e testy všech nástrojů procházejí |
| Zadání, zdroje a zpráva existují a jsou úplné | Splněno | Zadání je beze změny |

**Zásahy mimo úkol:** žádné. Opravy změnily jen složku nástroje, jeho testy a tři dokumenty. Nové závislosti, hesla ani osobní údaje nepřibyly.

### Co se nepodařilo zkontrolovat
- **Přesný stav novely o péči a výchovném (R-16).** Text zpráv MPSV jsem neotevřel, načítání webů mělo vyčerpaný limit. Znám jen jejich nadpisy, web ČSSZ a to, že ve Sbírce změna není. Kdy bude Sněmovna znovu hlasovat a od kdy má novela platit, nevím.
- **Kalkulačku MPSV** a **úřední příklad se sdílením v korunách**: stav stejný jako v kole 1.
- **Jak úřad v praxi upraví už přiznaný důchod** a **jestli se ocenění za péči sdílí**. Zákon to jasně neříká, nástroj to přiznává.
- **Skutečný telefon, čtečku obrazovky a uložení do PDF** jsem nezkoušel.

### Co má David vyzkoušet sám
- Po opravách projít příklad z R-08: nechat prázdné budoucí roky po rodičovské a zkontrolovat, že důchod nespadne ani nevyletí.
- V přesném výpočtu změnit rok odchodu a podívat se, že se změnila i doba pojištění.
- Zkusit na telefonu tlačítko „Vytisknout nebo uložit jako PDF“.
- Před zveřejněním ověřit, jestli mezitím neprošla novela o péči o děti a výchovném.
- Rozhodnout, jestli chceš samostatné zadání na výpočet obou variant péče. Než bude jasno kolem novely, doporučuji počkat.

### Stav oprav – 2027-01-01 (kolo 2)
Opravy nálezů z kola 2. Větev `claude/project-thread-9fwm8g` (draft PR 54). Fakta jsem ověřil sám: § 19a a § 34a zákona č. 155/1995 Sb. v e-Sbírce ve znění od 1. 1. 2027 i ve vyhlášeném znění od 1. 7. 2027, web ČSSZ (Důchodová reforma) a tiskovou zprávu MPSV z 16. 12. 2026. Po opravách: `npm test` 985 z 985, `npm run build` bez chyb (i se skrytými nástroji), `npm run kontrola` 32 stránek bez nálezu, `npm run test:e2e` 238 z 238, Lighthouse stránky 99 / 100 / 100 / 100 (medián ze 3 běhů; výkon po kole 1 byl 100).

| ID | Stav | Co jsem udělal | Commit |
|---|---|---|---|
| R-08 | Opraveno | Vzorem pro dopočet budoucích let je poslední rok s výdělkem, ve kterém většina dnů není vyloučená (jeho výdělek se přepočte na celý rok). Když takový rok v zadání není, bere se poslední rok s výdělkem bez přepočtu. Prázdný rok s vyloučenými dny dostane výdělek jen za zbylé dny, celý vyloučený rok 0 Kč. Nad tabulkou je věta „Roky 2026 až 2037 dopočítáváme podle roku 2022: asi 34 000 Kč měsíčně…“. Příklad z revize dává v případech a) i b) 20 993 → 22 745 Kč a prvnímu −1 715 Kč, v případě c) 21 764 → 23 201 Kč a prvnímu −1 471 Kč (směr se neotáčí). Testy: pět v `test/vypocet.test.js` (a, b, c, hranice poloviny roku, celý příklad z revize), jeden v `test/vystup.test.js`, jeden v prohlížeči. Test z kola 1 jsem upravil: rok, kde je vyloučená většina dnů, se už na celý rok nepřepočítává. Hranice je v `rules.json` (`limity.dopocetMinPodilRoku`). | `9a882af` |
| R-15 | Opraveno | Změna roku odchodu, roku narození nebo sloupce důchodového věku v přesném výpočtu znovu předvyplní tabulku i dobu pojištění, dokud do nich člověk nesáhl. Příklad z revize: po změně odchodu na 2042 je doba pojištění 51 let a vyjde 22 462 → 24 466 Kč, stejně jako v rychlém odhadu. Po ruční úpravě se nic nepřepisuje a nad tabulkou je upozornění, že tabulka a doba pojištění patří k dřívějšímu zadání. Dva testy v prohlížeči; první bez opravy selže (ověřeno). | `fa74e06` |
| R-16 | Opraveno | Sám ověřeno: ČSSZ („Ocenění za péči poté již plně nahradí výchovné… žádný srovnávací výpočet již automaticky dělat nebudeme“, péče do 4 let věku dítěte) a MPSV 16. 12. 2026 („Senát vrátil důchodovou novelu do Poslanecké sněmovny, která o ní bude znovu hlasovat po novém roce“). Ve Sbírce změna není, § 19a a § 34a jsou ve znění od 1. 7. 2027 stejné. Upozornění u výsledku má větu „Tahle pravidla se mají změnit. Chystaná novela má u nově přiznaných důchodů výchovné i tohle srovnání zrušit. Zatím neplatí.“ Pravidlo `pece` říká totéž podrobněji. Stav `navrh`, zdroj a poznámka „po vyhlášení přepsat“ jsou v `rules.json` (`pece.novela`), citace ve zdrojích. Datum účinnosti ani termín hlasování zdroje neuvádějí, nástroj je proto neuvádí. Test v `test/vystup.test.js` a v prohlížeči. | `d7350a4` |
| R-17 | Opraveno | Ověřeno v § 19a odst. 1 („nejvýše u prvních 2 těchto dětí“) a odst. 6 (koeficient 0,5 u stupně I u osoby do 10 let, u stupně II a u částečně bezmocné osoby starší 80 let). Upozornění i pravidlo `pece` mají větu, že se průměrná mzda připočte nejvýš u prvních dvou dětí a u péče o osobu s lehkou nebo středně těžkou závislostí jen polovina. Čísla jsou v `rules.json` (`pece.oceneniNejvysDeti`, `pece.oceneniNizsiZavislostProcent`). Test v `test/vystup.test.js`. | `d7350a4` |
| R-18 | Opraveno | Věta „Přesunuté výdělky se proto u obou započítávají stejným procentem“ se ukáže jen při stejném procentu: oba pod první hranicí se stejným zápočtem podle roku odchodu, nebo oba mezi hranicemi (tam je to u obou 26 %). Jinak zůstane jen „Oba jste před rozdělením i po něm ve stejném pásmu.“ a rozdíl vysvětlí další odstavec. Test s příkladem z revize (odchod 2027 a 2035). | `d7350a4` |
| R-14 | Opraveno | Seznam „Jak sdílení funguje“ je sbalený pod „Ukázat všech 15 pravidel sdílení“, rozbalí se i klávesnicí a při tisku. Stránka má na 360 px asi 17 100 bodů místo 22 000. Výsledek dál začíná kolem 4 000 bodů, formulář jsem neměnil. Důsledky (nevratnost, rozvod, úmrtí) zůstávají rozbalené u výsledku. Test v prohlížeči. | `d7350a4` |
| R-19 | Opraveno | Řádek „Zdroj“ přidá tečku jen tehdy, když jí zdroj nekončí. Ve stránce už „Sb..“ není. Test v `test/vystup.test.js` a v prohlížeči. | `d7350a4` |
| navíc | Nalezeno při opravách | Opravy R-16 až R-19 a R-14 jsou v jednom commitu: mění stejné texty a stejné testy, po nálezech rozdělit nešly. | — |
| navíc | Nalezeno při opravách | Výkon v Lighthouse vyšel 99 místo 100 (ve všech třech bězích). Kontrola prošla, příčinu jsem nehledal. | — |

## Kolo 3 – 2027-01-01
Kontroloval: Opus 5.6, effort High · Větev: `claude/project-thread-9fwm8g` (draft PR 54) · Commit: `813e57f`

Kontrola po opravách z kola 2. Tahle sekce je uložená ve větvi `claude/project-thread-dj6xxt`, která vychází z kontrolované větve a navíc obsahuje jen ji.

### Verdikt
**Pustit po opravách**

Všech sedm nálezů z kola 2 je opravených a výpočet sedí s mým přepočtem na korunu. Našel jsem ale jeden vysoký nález, který je v nástroji od začátku a předchozí kola ho přehlédla. Kdo jde rovnou do přesného výpočtu a vloží své výdělky, tomu v budoucích letech zůstane mzda a doba pojištění z ukázky na stránce. Výsledek pak může být o tisíce korun vedle a nástroj na to neupozorní. Rychlého odhadu se to netýká.

Nálezy, které zbývají: 0 kritických, 1 vysoký, 4 střední, 2 nízké.

### Jak dopadly nálezy z kola 2
| ID | Výsledek | Jak ověřeno |
|---|---|---|
| R-08 | **Vyřešeno** | Příklad z kola 2 jsem v prohlížeči prošel znovu. Případy a) i b) dávají 20 993 → 22 745 Kč, stejně jako vyplněná tabulka. Případ c) dává 21 764 → 23 201 Kč a směr se neotáčí. Nad tabulkou je věta, podle kterého roku se dopočítává. Dopočet jsem naprogramoval i sám a na 2 000 náhodných dvojicích vyšel stejně. Jeden vedlejší účinek opravy viz R-21. |
| R-15 | **Vyřešeno** | Po změně odchodu na 2042 je doba pojištění 51 let a vyjde 22 462 → 24 466 Kč. Po ruční úpravě doba zůstane a ukáže se upozornění. Skrytý začátek práce ale zůstává z ukázky, viz R-20. |
| R-16 | **Vyřešeno** | Text odpovídá webu ČSSZ a zprávě MPSV z 16. 12. 2026. Ve vyhlášeném znění zákona od 1. 7. 2027 změna opravdu není. |
| R-17 | **Vyřešeno** | Nejvýš dvě děti a polovina u nižší závislosti sedí s § 19a odst. 1 a 6. Drobná nepřesnost viz R-24. |
| R-18 | **Vyřešeno** | Přečteno v kódu, test s příkladem z kola 2 prochází. |
| R-19 | **Vyřešeno** | Test prochází, dvě tečky už ve stránce nejsou. |
| R-14 | **Vyřešeno** | Stránka má na 360 px 17 136 bodů místo 22 000, pravidla jdou rozbalit a při tisku se rozbalí sama. Výsledek dál začíná na 4 034, zveřejnění to nebrání. |

Vrátil jsem v kopii mimo repozitář sedm chyb z kola 2 (R-08 a, b, c, R-16 až R-19) a k tomu R-15. Testy pokaždé selhaly, jak mají.

### Nálezy
| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-20 | Vysoká | `ui.js`, `predvypln()` a `vlozSloupec()`; přesný výpočet | Přesný výpočet se předvyplní rychlým odhadem až do důchodu. Kdo rychlý odhad nevyplnil, má v tabulce mzdu 62 000 a 34 000 Kč a začátek práce 1989 a 1991 z ukázky. Pole s mzdou a začátkem práce jsou přitom v přesném výpočtu schovaná. Když vloží své výdělky do roku 2025, roky 2026 a další zůstanou s mzdou z ukázky a doba pojištění také. Text nad tabulkou přitom slibuje: „Roky po posledním vyplněném dopočítáme stejným podílem průměrné mzdy.“ Zadání chce totéž. Upozornění se neukáže žádné. | **Budoucí roky:** otevřít stránku, hned přepnout na přesný výpočet a vložit sloupce do roku 2025: první od 1989 výdělky 0,7 průměrné mzdy, druhý od 1991 0,35 průměrné mzdy. Druhému zůstane v roce 2025 jeho 205 380 Kč, ale v roce 2026 je 408 000 Kč. Nástroj ukáže druhému 18 745 → 20 469 Kč (+1 724) a domácnosti +262 Kč. Když se roky od 2026 smažou a nástroj je dopočítá, vyjde 16 254 → 19 581 Kč (+3 327) a domácnost **+2 033 Kč**. Stejně vyjde i postup, kdy se nejdřív správně vyplní rychlý odhad. **Doba pojištění:** rovnou přesný výpočet, u druhého změnit rok narození na 1980. Doba pojištění se předvyplní na 55 let, tedy od 11 let věku, a bez hlášky. Rychlý odhad stejné zadání odmítne. | Po vložení nebo přepsání skutečných výdělků nechat pozdější předvyplněné roky prázdné, aby je nástroj dopočítal z posledního zadaného roku, a napsat to nad tabulku. Roky, které člověk sám přepsal, nechat. Když rychlý odhad nikdo nevyplnil, nepředvyplňovat dobu pojištění z ukázky, nebo u ní jasně napsat, z čeho je. Nepřijmout začátek práce před 15 lety věku ani v přesném výpočtu. Přidat test v prohlížeči na oba postupy. |
| R-21 | Střední | `vypocet.js`, `vzorDopoctu()` | Kdo má v posledních letech výdělek 0 a žádné vyloučené dny (třeba je doma), tomu nástroj od příštího roku dopočítá mzdu z posledního roku, kdy pracoval. Je to vedlejší účinek opravy R-08; zadání říká dopočítávat podle posledního zadaného roku. Nad tabulkou je to poctivě napsané, u výsledku ne. Proto jen střední. | Druhý z ukázky, roky 2015–2025 výdělek 0, roky od 2026 smazané: nástroj počítá od 2026 s 34 000 Kč měsíčně, druhý 19 697 → 21 121 Kč, domácnost −1 Kč. S nulami až do důchodu: 15 812 → 19 099 Kč, domácnost +2 337 Kč. | Když má poslední zadaný rok nulu a většinu roku bez vyloučených dnů, napsat výslovně: „Počítáme, že od roku 2026 zase vyděláváš. Jestli ne, napiš do roku 2026 nulu a zkopíruj ji šipkou dolů.“ Nebo dopočítat nulu. Přidat test. |
| R-22 | Střední | `vystup.js`, `zkontroluj()`; přesný výpočet | Nástroj bez hlášky přijme rok, který je celý vyloučený, a přesto má výdělek. Po předvyplnění se to stane snadno: člověk k rodičovské dopíše 365 dnů a výdělek z odhadu v poli nechá. Výdělek se pak započítá, ale dny ne, a průměr vyjde vyšší. | Ukázka, přesný výpočet, u druhého v letech 1998–2003 dopsat celý rok vyloučený: důchod bez sdílení 21 987 Kč. Když se výdělky v těch letech změní na 0, vyjde 21 106 Kč. Rozdíl 881 Kč měsíčně. | U takového roku ukázat hlášku, třeba „Rok 1998 je celý vyloučený, ale má výdělek. Zkontroluj ho podle výpisu.“ Přidat test. |
| R-23 | Střední | PR 54 | Větev nejde sloučit. Do hlavní větve mezitím přibyly jiné nástroje a dva soubory se změnily na obou stranách. Nástroj sám tím rozbitý není. | GitHub u PR 54 hlásí konflikt. Týká se `tools/kontroly/lighthouse.mjs` (seznam stránek) a `docs/kontroly/web-vysledky.json` (výsledek automatické kontroly). Zkusil jsem sloučení mimo repozitář: po ponechání obou seznamů stránek prošlo `npm test` 1 359 z 1 359, sestavení a testy tohoto nástroje v prohlížeči. | Při opravách převzít do větve aktuální hlavní větev, v seznamu stránek nechat obě strany, `npm run kontrola` spustit znovu a pak celé `npm run test:e2e`. |
| R-24 | Nízká | Upozornění na péči u výsledku; pravidlo `pece` | „U péče o osobu s lehkou nebo středně těžkou závislostí jen polovinu“ platí u lehké závislosti jen pro osobu mladší 10 let. U starších se lehká závislost nezapočítá vůbec. | § 19a odst. 6 a § 5 odst. 2 písm. d) zákona č. 155/1995 Sb. | Napsat „u péče o osobu se středně těžkou závislostí nebo o dítě do 10 let s lehkou závislostí jen polovinu“. |
| R-25 | Nízká | Pole „Konec manželství“ | Přijme jakýkoli pozdější rok. Na výsledek to vliv nemá, jen text působí divně. | Zadat 3000: projde bez hlášky. | Omezit stejným rozsahem jako rok sňatku. |
| R-26 | Střední | Tisk a uložení do PDF | Na některých stranách se přes sebe vytisknou dva bloky textu a část nejde přečíst. V jednom případě je to i upozornění „Rozdělené roky už nejdou vzít zpět“. Záleží na zadání a na okrajích tisku. | Uložení do PDF na A4, 14 pokusů, překryv ve 2 (vždy strana 10): ukázka bez okrajů, a druhý z manželů od roku 2005 s mzdou 18 000 Kč při okrajích 12 mm (tam se přes nadpis „Rozvod“ tiskne konec tabulky s výpočtem). Příčinou je nejspíš společné pravidlo pro tisk, které zakazuje dělit rámečky mezi strany; to je odhad, neověřoval jsem ho. | Ve stylech nástroje pro tisk dovolit dělení velkých karet mezi strany a zakázat ho jen u malých upozornění a řádků tabulky. Zkontrolovat PDF pro několik zadání a okrajů. |

### Ověřená fakta
V rozsahu změn. Zákon jsem znovu stáhl z e-Sbírky ve znění od 1. 1. 2027 a od 1. 7. 2027, k tomu web ČSSZ a zprávy MPSV.

| Pravidlo nebo údaj | Hodnota v nástroji | Hodnota ve zdroji | Zdroj | Sedí |
|---|---|---|---|---|
| Sdílení: roky, dny, zrušení, podmínka přiznání po roce 2026 | Beze změny od kola 1 | Stejně | § 18a a § 18b | Ano |
| § 15 až 19a a § 34a od 1. 7. 2027 | Beze změny | Beze změny | Porovnání obou znění zákona | Ano |
| Průměrná mzda za péči jen u dvou dětí | Ano | „nejvýše u prvních 2 těchto dětí“ | § 19a odst. 1 | Ano |
| Poloviční ocenění | Lehká nebo středně těžká závislost | Stupeň II; stupeň I jen do 10 let | § 19a odst. 6 | Neúplné (R-24) |
| Novela: konec výchovného a automatického srovnání, péče do 4 let | Má se změnit, zatím neplatí | Stejně | ČSSZ, Důchodová reforma | Ano |
| Stav novely | Senát ji v prosinci 2026 vrátil Sněmovně | Stejně, Sněmovna má hlasovat po Novém roce | MPSV, 16. 12. 2026 | Ano |
| Novela a sdílení | Nezmiňuje | ČSSZ u novely žádnou změnu sdílení neuvádí | ČSSZ, Důchodová reforma | Ano |

### Kontrolní příklady
Nový vlastní skript podle zákona v jiném programovacím jazyce. Důchody prvního / druhého bez sdílení → se sdílením. Mzdy jsou násobky průměrné mzdy.

| Vstup | Můj výsledek | Výsledek nástroje | Sedí |
|---|---|---|---|
| Oba pod 1. hranicí: 0,38 a 0,27, 45 a 43 let, 2028 a 2030, sňatek 1989 | 17 889 / 13 379 → 16 223 / 14 857 | Stejně | Ano |
| Vysoko nad ní a pod ní: 2,8 a 0,35, 44 a 42 let, 2032 a 2034, sňatek 1993 | 38 163 / 14 346 → 29 407 / 25 122 | Stejně | Ano |
| Jeden nad 2. hranicí: 5,5 a 0,9, 45 a 44 let, 2027 a 2028, sňatek 1987 | 52 171 / 23 611 → 42 812 / 39 352 | Stejně | Ano |
| Různá doba pojištění 47 a 30 let: 1,2 a 0,55, 2037 a 2041, sňatek 2012 | 26 063 / 12 267 → 24 511 / 14 518 | Stejně | Ano |
| Manželství 1999 až 2010: 1,7 a 0,5, 45 a 44 let, 2036 a 2038 | 29 230 / 18 549 → 28 088 / 19 665 | Stejně | Ano |
| Rodičovská 2022–2024 a dopočet dalších let: 1,4 a 0,7, 45 a 44 let, 2049 a 2052, sňatek 2018 | 26 404 / 19 915 → 24 643 / 21 713 | Stejně | Ano |
| Základ na 1. hranici a ±1 Kč (22 731 / 22 732 / 22 733) | důchod 18 448 ve všech třech | Stejně | Ano |
| 2 000 náhodných dvojic s vyloučenými dny a dopočtem | — | Žádný rozdíl | Ano |
| Rovnou přesný výpočet, vložené výdělky do 2025 (R-20), druhý z manželů | 16 254 → 19 581 | 18 745 → 20 469 | **Ne** |

V posledním řádku je „můj výsledek“ číslo, které dá nástroj, když budoucí roky dopočítá z posledního zadaného. Srovnání s kalkulačkou ČSSZ jsem neopakoval, výpočet důchodu a dělení se od kola 1 nezměnily a automatické srovnání prochází.

### Definice hotovo
| Bod ze zadání | Stav | Jak ověřeno |
|---|---|---|
| Zdroje odpovídají na šest otázek s ustanovením | Splněno | Doplněné citace jsem srovnal se zákonem, ČSSZ a MPSV |
| Důchod bez sdílení souhlasí s úředním výpočtem | Splněno | Kolo 1 a automatický test; výpočet beze změny |
| 15 a více příkladů s ručním postupem | Splněno | Přibylo pět testů dopočtu s rozepsaným postupem |
| Test rychlý = přesný a test součtu základů | Splněno | Oba testy procházejí, shoda platí i po změně roku odchodu |
| Křížová kontrola s modelovými příklady | Splněno | Beze změny od kola 1, test prochází |
| Texty bez rady, důsledky podle kroku A | Splněno | Rada nikde není, důsledky odpovídají zákonu |
| Příkazy procházejí, e2e, Lighthouse | Splněno | `npm test` 985 z 985, sestavení bez chyb, `npm run kontrola` 32 stránek bez nálezu, testy v prohlížeči 238 z 238 (ve třech souběžných částech), Lighthouse 99 / 100 / 100 / 100 (jeden běh) |
| 360 px, klávesnice, bez JavaScriptu | Splněno | Nic nepřetéká, snímek výsledku, e2e testy |
| Žádný požadavek mimo vlastní web | Splněno | Za běhu odešel jen požadavek na obrázky vlastního webu; adresa, cookies i úložiště beze změny |
| Navigace, kategorie, vyhledávání, ostatní nástroje | Splněno | e2e testy všech nástrojů procházejí |
| Zadání, zdroje a zpráva existují a jsou úplné | Splněno | Zpráva i zdroje jsou doplněné o opravy kola 2 |

Mimo tenhle seznam zadání v části „Nástroj“ chce, aby se roky po posledním zadaném dopočítaly z něj. Při postupu z R-20 to splněné není.

**Zásahy mimo úkol:** žádné. Opravy změnily jen složku nástroje, jeho test v prohlížeči a tři dokumenty. Nové závislosti, hesla ani osobní údaje nepřibyly.

### Co se nepodařilo zkontrolovat
- **Termín hlasování o novele a její datum účinnosti.** Úřady je neuvádějí, novinové články se mi kvůli limitu načítání webů otevřít nepodařilo.
- **Celé testy v prohlížeči po sloučení s hlavní větví.** Zkusil jsem jen testy tohoto nástroje a pomocníka.
- **Kalkulačku MPSV, úřední příklad se sdílením v korunách a praxi úřadu při úpravě už přiznaného důchodu:** stav stejný jako v kolech 1 a 2.
- **Skutečný telefon, čtečku obrazovky a tiskárnu** jsem nezkoušel. Uložení do PDF jsem zkusil jen v Chromiu (R-26).

### Co má David vyzkoušet sám
- Po opravách otevřít stránku, hned přepnout na přesný výpočet, vložit výdělky z vlastního výpisu ČSSZ a podívat se, že roky od 2026 odpovídají poslednímu výdělku a doba pojištění sedí.
- Po opravách zkusit na telefonu i na počítači tlačítko „Vytisknout nebo uložit jako PDF“ a prolistovat, že se nikde nepřekrývá text.
- Před zveřejněním ověřit, jestli mezitím neprošla novela o péči o děti a výchovném.

### Stav oprav – 2027-01-01 (kolo 3)
Opravy nálezů z kola 3. Větev `claude/project-thread-9fwm8g` (draft PR 54), po převzetí hlavní větve. Po opravách: `npm test` 1 364 z 1 364, `npm run build` bez chyb (i se skrytými nástroji), `npm run kontrola` 34 stránek bez nálezu, `npm run test:e2e` 306 z 306 (celé, v jednom běhu), Lighthouse stránky 99 / 100 / 100 / 100 (medián ze 3 běhů).

| ID | Stav | Co jsem udělal | Commit |
|---|---|---|---|
| R-20 | Opraveno | Nad tabulkou je věta, z čeho jsou čísla: „Tabulka i doba pojištění jsou vyplněné ukázkou, ne tvými údaji: mzda 34 000 Kč měsíčně, práce od roku 1991…“, nebo „…tvým rychlým odhadem…“. Ukázka = mzdu ani začátek práce v rychlém odhadu nikdo nezměnil. Po prvním vlastním výdělku (psaní, vložení sloupce, kopírování dolů) ukázka zmizí ze všech nepřepsaných let i z doby pojištění a stránka chce skutečnou dobu. Roky po posledním zadaném se pak dopočítají z něj. Postup z revize (rovnou přesný výpočet, vložené výdělky do roku 2025) dá stejný výsledek jako správně vyplněný rychlý odhad, je na to test v prohlížeči. Schovaný začátek práce, který nesedí k roku narození (příklad s rokem 1980), se nepoužije: tabulka i doba zůstanou prázdné a stránka je chce vyplnit. **Dvě odchylky od návrhu:** 1. Vlastní rychlý odhad v nepřepsaných letech nemažu, jen to říká věta nad tabulkou („Roky, které zůstaly nepřepsané, jsou dál z rychlého odhadu…“). Mazání pozdějších let jsem zkusil: po vyplnění dalšího pozdějšího roku se prázdné roky mezi nimi začaly počítat jako roky bez výdělku, což je horší chyba. Jsou to navíc údaje, které člověk sám zadal, a kontrolor potvrdil, že tenhle postup dává správný výsledek. 2. Ručně zadaná doba pojištění delší než od 15 let věku do odchodu dostane upozornění u výsledku, ne chybu. Chyba by zablokovala kontrolní příklady 1 a 2 v testech v prohlížeči (narození 2003, důchod 2027, 40 let pojištění), které zadání požaduje. Testy: dva v `test/vystup.test.js`, v prohlížeči dva nové a tři upravené. | `4402b1a` |
| R-21 | Opraveno | Když poslední zadaný rok není rokem, podle kterého se dopočítává (výdělek 0, nebo vyloučená většina roku), věta nad tabulkou pokračuje: „Počítáme tedy, že od roku 2026 zase vyděláváš jako v roce 2024. Jestli ne, napiš do roku 2026 nulu a zkopíruj ji šipkou do dalších let.“ Dopočet jsem neměnil, u rodičovské (R-08 z kola 2) je návrat k výdělku správný předpoklad. Test v `test/vystup.test.js` a v prohlížeči. | `4402b1a` |
| R-22 | Opraveno | Celý vyloučený rok s výdělkem má hlášku nad tabulkou („Rok 1998 je celý vyloučený, ale má výdělek… Zkontroluj ho podle výpisu.“) i upozornění u výsledku. Je to hláška, ne chyba, jak navrhla revize: výpočet se neblokuje. Test v `test/vystup.test.js` a v prohlížeči. | `4402b1a` |
| R-23 | Opraveno | Do větve jsem převzal hlavní větev (`3cfecdb`). V `tools/kontroly/lighthouse.mjs` jsou obě strany seznamu stránek. `docs/kontroly/web-vysledky.json` je vygenerovaný znovu příkazem `npm run kontrola` (34 stránek bez nálezu). Potom prošlo celé `npm run test:e2e`. Do hlavní větve jsem nic neslučoval. | `cb055f9`, `fbbdc01` |
| R-24 | Opraveno | Ověřeno v § 19a odst. 6 a § 5 odst. 2 písm. d). Upozornění i pravidlo `pece` říkají „u péče o osobu se středně těžkou závislostí nebo o dítě do 10 let s lehkou závislostí jen polovinu“. Věk 10 let je v `rules.json` (`pece.oceneniNizsiZavislostDiteDo`). Test upravený. | `4402b1a` |
| R-25 | Opraveno | Konec manželství po roce 2080 má hlášku „Zadej rok konce manželství nejvýš 2080…“. Test v `test/vystup.test.js` a v prohlížeči. | `4402b1a` |
| R-26 | Opraveno | Odhad kontrolora o příčině jsem ověřil: samotné povolení dělit karty nestačilo, překryvů dokonce přibylo. Druhou příčinou byla mřížka ve sloupci výsledku. V tisku je teď sloupec obyčejný blok, velké karty, kroky formuláře a tabulky se dělit smějí a pohromadě zůstávají jen upozornění, řádky tabulek a jednotlivá pravidla. Uložil jsem 18 PDF na A4 (ukázka, druhý od roku 2005 s 18 000 Kč, vysoká mzda, krátké manželství, jména, přesný výpočet; okraje 0 až 25 mm) a prošel je programem, který hledá slova vytištěná přes sebe. Před opravou je našel ve 4 z prvních 8 PDF (vždy strana 10), po opravě v žádném. Jediný hlášený překryv na 1. straně je logo webu s podtitulem ve společné hlavičce, text se tam nepřekrývá. Test stylů tisku v prohlížeči; bez opravy selže (ověřeno). Upravil jsem jen styly nástroje, společné pravidlo tisku ne. | `8b3608b` |
| navíc | Nalezeno při opravách | Opravy R-20, R-21, R-22, R-24 a R-25 jsou v jednom commitu: mění stejné funkce a stejné testy. | — |
| navíc | Nalezeno při opravách | Stejná příčina jako u R-26 (mřížka a zákaz dělení rámečků v tisku) může dělat překryvy i u jiných nástrojů webu. Nezkoušel jsem to a společné styly jsem neměnil. | — |
| navíc | Nalezeno při opravách | Tisk má 15 až 20 stran A4, protože se tiskne i formulář a všechna pravidla. Nález to není, neměnil jsem to. | — |

## Kolo 4 – 2027-01-01
Kontroloval: Opus 5.6, effort High · Větev: `claude/project-thread-9fwm8g` (draft PR 54) · Commit: `f321708`

Kontrola po opravách z kola 3. Tahle sekce je uložená ve větvi `claude/project-thread-iavrmn`, která vychází z kontrolované větve a navíc obsahuje jen ji.

### Verdikt
**Pustit**

Všech sedm nálezů z kola 3 je opravených a výpočet sedí s mým přepočtem na korunu. Kritický ani vysoký nález nezbývá. Opravy přinesly dvě středně závažné nejasnosti v přesném výpočtu. Důležitější z nich: kdo zadá výdělky jen za poslední roky, dostane bez výrazného upozornění nízký důchod, protože starší prázdné roky se berou jako roky bez výdělku. Rychlého odhadu se to netýká. Zveřejnění to nebrání, doporučuji to ale opravit.

Nálezy, které zbývají: 0 kritických, 0 vysokých, 2 střední, 2 nízké.

### Jak dopadly nálezy z kola 3
| ID | Výsledek | Jak ověřeno |
|---|---|---|
| R-20 | **Vyřešeno** | Postup z kola 3 jsem zopakoval v prohlížeči: rovnou přesný výpočet, vložené výdělky do roku 2025. Ukázka z tabulky zmizí, nástroj chce skutečnou dobu pojištění a po jejím doplnění vyjde druhému 16 254 → 19 581 Kč a domácnosti +2 033 Kč, přesně jako můj přepočet. Příklad s rokem narození 1980 už dobu 55 let nepředvyplní. **Dvě odchylky od mého návrhu přijímám:** 1. Vlastní rychlý odhad v nepřepsaných letech zůstává. Je to dnešní mzda, kterou člověk sám zadal, a mazání by z mezer udělalo roky bez výdělku. Věta nad tabulkou by ale měla být přesnější, viz R-30. 2. Příliš dlouhá doba pojištění dostane upozornění místo chyby. Upozornění je u výsledku vidět. Vedlejší účinky opravy viz R-27 a R-28. |
| R-21 | **Vyřešeno** | Nuly v letech 2015–2025: nad tabulkou je „Počítáme tedy, že od roku 2026 zase vyděláváš jako v roce 2014. Jestli ne, napiš do roku 2026 nulu…“. Podle návodu to funguje: 15 812 → 19 099 Kč, domácnost +2 337 Kč. |
| R-22 | **Vyřešeno** | Vyloučené roky 1998–2003 s výdělkem mají hlášku nad tabulkou i u výsledku. |
| R-23 | **Vyřešeno** | Oba seznamy stránek jsou zachované. Do hlavní větve mezitím přibyly nové kurzy ČNB (PR 55), konflikt to nedělá a GitHub hlásí, že PR 54 sloučit jde. Sloučenou podobu jsem zkusil mimo repozitář: `npm test` 1 364 z 1 364, testy tohoto nástroje v prohlížeči 24 z 24. |
| R-24 | **Vyřešeno** | Text sedí s § 19a odst. 6 a § 5 odst. 2 písm. d). |
| R-25 | **Vyřešeno** | Rok 3000 nástroj odmítne a řekne povolenou mez. |
| R-26 | **Vyřešeno** | Uložil jsem 12 PDF na A4 (4 zadání, okraje 0, 12 a 20 mm) a hledal slova vytištěná přes sebe: žádná. Stejný postup na stylech před opravou překryvy našel ve dvou ze dvou PDF, hledání tedy funguje. |

V kopii mimo repozitář jsem vrátil devět původních chyb ke všem opravám kromě R-23. Testy pokaždé selhaly, jak mají.

### Nálezy
| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-27 | Střední | `ui.js`, `uklidOdhad()`; přesný výpočet | Po prvním vlastním výdělku zmizí celá ukázka. Kdo zadá jen poslední roky, má starší roky prázdné a nástroj je počítá jako roky bez výdělku, i když doba pojištění říká, že pracoval. Důchod bez sdílení pak vyjde moc nízký a přínos sdílení moc vysoký. Obecná věta „Prázdný rok před posledním vyplněným znamená rok bez výdělku“ nad tabulkou je a pod výsledkem jsou vypsané nesdílené roky, přímé upozornění ale chybí. Proto jen střední. | Otevřít stránku, hned přesný výpočet, druhému vložit jen roky 2016–2025 (výdělky odpovídající dnešním 36 000 Kč) a dobu pojištění 47 let: 15 499 → 18 720 Kč (+3 221), domácnost +2 290 Kč. Se všemi roky od 1991: 21 460 → 23 322 Kč (+1 862), domácnost 0 Kč. | Když před prvním vyplněným rokem zůstanou prázdné roky a doba pojištění je výrazně delší než počet let s výdělkem, napsat nad tabulku i k výsledku: „Roky 1991 až 2015 jsou prázdné a počítáme je bez výdělku. Jestli v nich byl výdělek, doplň je z výpisu.“ Přidat test. |
| R-28 | Střední | `ui.js`, `predvypln()`; tlačítko „Vyplnit znovu odhadem“ | Když schovaný začátek práce nesedí k roku narození, tlačítko smaže vlastní výdělky, nic nevyplní a neřekne proč. Upozornění nad tabulkou přitom tohle tlačítko samo nabízí. Týká se to každého, kdo šel rovnou do přesného výpočtu a je mladší než osoba z ukázky (první od ročníku 1975, druhý od 1977). Špatný výsledek nevznikne, jen ztráta zadaných čísel. | Rovnou přesný výpočet, druhému rok narození 1980, vložit výdělky 2000–2025, doba 47 let, sňatek 2005. Potom změnit odchod na 2048: ukáže se upozornění s radou použít tlačítko. Po kliknutí je z 26 vyplněných let 0 a zůstane jen „Vyplň výdělek aspoň v jednom roce“. | Když odhad nejde použít, tabulku nemazat a napsat: „Odhad nejde použít, začátek práce v rychlém odhadu nesedí k roku narození. Uprav ho v rychlém odhadu.“ Přidat test. |
| R-29 | Nízká | Výsledek přesného výpočtu | Když člověk vyplní jen jednoho z manželů, druhý zůstane z ukázky. Nad jeho tabulkou to napsané je, u výsledku ne, a tam stojí „Přesný výpočet“. | Druhému vložit vlastní výdělky a dobu, prvního nechat být: výsledek počítá se mzdou 62 000 Kč z ukázky. | K výsledku přidat krátkou poznámku, kdo je ještě z ukázky. |
| R-30 | Nízká | Věta nad tabulkou u vlastního rychlého odhadu | „Roky, které zůstaly nepřepsané, jsou dál z rychlého odhadu“ neříká, které roky to jsou. Obecná věta nad ní přitom slibuje dopočet z posledního vyplněného roku. | Rychlý odhad druhého 40 000 Kč, v přesném výpočtu vložit roky 1991–2025 s nižšími výdělky (poslední asi 18 000 Kč měsíčně): roky od 2026 dál počítají se 40 000 Kč. Domácnost 0 Kč; po smazání těch let +2 033 Kč. | Napsat rozsah, třeba „Roky 2026 až 2037 jsou dál z rychlého odhadu (40 000 Kč). Když je smažeš, dopočítáme je podle roku 2025.“ |

### Ověřená fakta
V rozsahu změn. Zákony jsem znovu stáhl z e-Sbírky (č. 155/1995 Sb. ve znění od 1. 1. a od 1. 7. 2027, č. 582/1991 Sb., nařízení vlády č. 177/2026 Sb.), k tomu web ČSSZ a zprávy MPSV.

| Pravidlo nebo údaj | Hodnota v nástroji | Hodnota ve zdroji | Zdroj | Sedí |
|---|---|---|---|---|
| Které roky se sdílejí, co se dělí, podmínka přiznání po roce 2026 | Beze změny od kola 1 | Stejně | § 18a odst. 1 až 5 | Ano |
| Podání, zrušení a nové prohlášení | Beze změny od kola 2 | Stejně | § 18b odst. 1 až 3 | Ano |
| Poloviční ocenění péče | Středně těžká závislost, nebo dítě do 10 let s lehkou | Stejně; navíc částečně bezmocná osoba nad 80 let (dřívější pojem, v textu vynechaný, ve zdrojích přiznaný) | § 19a odst. 6, § 5 odst. 2 písm. d) | Ano |
| Redukční hranice, základní a nejnižší výměry 2027 | 22 732 a 206 652 Kč; 5 170, 5 170 a 2 585 Kč | Stejně | NV č. 177/2026 Sb., § 2 až 4 | Ano |
| Zápočet mezi hranicemi a sazba za rok | 26 %; 1,490 až 1,450 % | Stejně | § 15 odst. 3, § 34 odst. 1 | Ano |
| Snížení už přiznaného důchodu, součinnost druhého | Beze změny od kola 1 | Stejně | § 118a odst. 3 a § 85a odst. 5 zák. 582/1991 | Ano |
| Pravidla sdílení a péče od 1. 7. 2027 | Beze změny | § 18a, 18b, 19a a 34a beze změny; obě znění zákona se liší jen v § 106b a § 106c | Porovnání obou znění | Ano |
| Stav novely o péči a výchovném | Zatím neplatí, vrátila se do Sněmovny | Stejně; MPSV píše o hlasování po Novém roce bez data | MPSV, 16. 12. 2026; ČSSZ | Ano |

### Kontrolní příklady
Nový vlastní skript podle zákona, počítaný ve zlomcích a nezávislý na kódu nástroje. Důchody prvního / druhého bez sdílení → se sdílením. Mzdy jsou násobky průměrné mzdy.

| Vstup | Můj výsledek | Výsledek nástroje | Sedí |
|---|---|---|---|
| Oba pod 1. hranicí: 0,36 a 0,24, 45 a 43 let, 2029 a 2030, sňatek 1991 | 17 054 / 12 468 → 15 350 / 14 037 | Stejně | Ano |
| Vysoko nad ní a pod ní: 3,2 a 0,31, 43 a 43 let, 2033 a 2035, sňatek 1995 | 39 797 / 13 753 → 30 003 / 26 665 | Stejně | Ano |
| Jeden nad 2. hranicí: 6,0 a 0,75, 44 a 43 let, 2030 a 2031, sňatek 1990 | 50 221 / 21 023 → 43 051 / 36 231 | Stejně | Ano |
| Různá doba pojištění 48 a 30 let: 1,3 a 0,6, 2038 a 2039, sňatek 2010 | 27 442 / 13 256 → 25 563 / 15 061 | Stejně | Ano |
| Manželství 2001 až 2013: 1,8 a 0,45, 44 a 44 let, 2035 a 2037 | 29 198 / 18 214 → 27 816 / 19 634 | Stejně | Ano |
| Vyloučené dny 2005–2007: 1,1 a 0,65, 46 a 46 let, 2044 a 2046, sňatek 2003 | 24 514 / 20 720 → 22 926 / 22 350 | Stejně | Ano |
| Základ na 1. hranici a ±1 Kč (22 731 / 22 732 / 22 733) | důchod 18 448 ve všech třech | Stejně | Ano |
| 1 500 náhodných dvojic | — | Žádný rozdíl | Ano |
| Rovnou přesný výpočet, vložené výdělky do 2025 (R-20) | 21 142 / 16 254 → 19 848 / 19 581 | Stejně | Ano |

Soubor s výpočtem se od kola 3 nezměnil. Srovnání s kalkulačkou ČSSZ jsem proto neopakoval, automatické srovnání v testech prochází.

### Definice hotovo
| Bod ze zadání | Stav | Jak ověřeno |
|---|---|---|
| Zdroje odpovídají na šest otázek s ustanovením | Splněno | Změněné místo jsem srovnal se zákonem, zbytek beze změny od kola 3 |
| Důchod bez sdílení souhlasí s úředním výpočtem | Splněno | Kolo 1 a automatický test; výpočet beze změny |
| 15 a více příkladů s ručním postupem | Splněno | Beze změny, testy procházejí |
| Test rychlý = přesný a test součtu základů | Splněno | Oba testy procházejí; nově i pro vložené výdělky |
| Křížová kontrola s modelovými příklady | Splněno | Beze změny od kola 1, test prochází |
| Texty bez rady, důsledky podle kroku A | Splněno | Nové texty radu neobsahují, důsledky beze změny |
| Příkazy procházejí, e2e, Lighthouse | Splněno | `npm test` 1 364 z 1 364, sestavení bez chyb (i se skrytými nástroji), `npm run kontrola` 34 stránek bez nálezu, testy v prohlížeči 306 z 306 (ve třech souběžných částech), Lighthouse 99 / 100 / 100 / 100 (jeden běh) |
| 360 px, klávesnice, bez JavaScriptu | Splněno | Nic nepřetéká v žádném režimu, psaní do tabulky z klávesnice a přechod tabulátorem fungují, e2e testy |
| Žádný požadavek mimo vlastní web | Splněno | Za běhu odešly jen požadavky na obrázky vlastního webu; adresa, cookies i úložiště beze změny |
| Navigace, kategorie, vyhledávání, ostatní nástroje | Splněno | e2e testy všech nástrojů procházejí i po převzetí hlavní větve |
| Zadání, zdroje a zpráva existují a jsou úplné | Splněno | Zadání je beze změny, zpráva i zdroje mají opravy kola 3 |

**Zásahy mimo úkol:** žádné. Proti hlavní větvi se mimo nástroj a jeho dokumenty liší jen zařazení do webu, seznam pro Lighthouse a výsledek automatické kontroly. Nové závislosti, hesla ani osobní údaje nepřibyly.

### Co se nepodařilo zkontrolovat
- **Automatická kontrola na GitHubu** u commitu `f321708` v době revize ještě běžela. Stejné testy jsem spustil sám a prošly.
- **Novější zprávy o novele než z 16. 12. 2026.** Na webu MPSV a ve Sbírce nic novějšího není, novinové články se kvůli limitu načítání webů otevřít nepodařilo.
- **Kalkulačku MPSV, úřední příklad se sdílením v korunách a praxi úřadu při úpravě už přiznaného důchodu:** stav stejný jako v kolech 1 až 3.
- **Skutečný telefon, čtečku obrazovky, tiskárnu a jiný prohlížeč než Chromium** jsem nezkoušel.

### Co má David vyzkoušet sám
- Na telefonu otevřít přesný výpočet a vložit výdělky z vlastního výpisu ČSSZ, všechny roky. Zkontrolovat, že nezůstaly prázdné roky, ve kterých se pracovalo.
- Zkusit „Vytisknout nebo uložit jako PDF“ na telefonu i na počítači a prolistovat výsledek.
- Těsně před zveřejněním ověřit, jestli mezitím neprošla novela o péči o děti a výchovném. Když projde, je potřeba přepsat upozornění u výsledku.
