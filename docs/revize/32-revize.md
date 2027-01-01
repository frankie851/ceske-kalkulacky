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
