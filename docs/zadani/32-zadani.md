## Kontext

Pracuješ v repozitáři `ceske-kalkulacky`. Je to český statický web (pracovní název Spočítáno, Eleventy 3) s kalkulačkami a průvodci pro běžné lidi. Všechny výpočty běží v prohlížeči, web nemá server. Majitel David není programátor: web staví přes zadání pro AI, výsledek po tobě bude číst on a on rozhodne o zveřejnění.

Od 1. 1. 2027 si manželé podle důchodové reformy mohou nechat sečíst a rozdělit napůl vyměřovací základy (výdělky, ze kterých se počítá důchod) za dobu manželství. Říká se tomu sdílení vyměřovacích základů nebo společný vyměřovací základ manželů. Kdo vydělával méně, dostane vyšší důchod, kdo víc, nižší. Rozhodnutí má trvalé následky. Podle průzkumu k 31. 12. 2026 ČSSZ nenabízí kalkulačku, která by oběma manželům předem ukázala důchod se sdílením a bez něj, takže se lidé rozhodují naslepo.

## Cíl

Přidat do webu nástroj **Sdílet, nebo nesdílet?** Manželé zadají své výdělky a dobu pojištění a uvidí odhad obou důchodů se sdílením a bez něj: kdo kolik získá, kdo ztratí a co to udělá s příjmem domácnosti. Nástroj neradí, zda sdílet. Ukazuje čísla a důsledky, rozhodnutí nechává na lidech.

## Nejdřív

1. Ulož doslovnou kopii tohoto zadání (od „Kontext“ do konce) do `docs/zadani/32-zadani.md`. Později ji čte revizní agent, který tuto konverzaci neuvidí.
2. Přečti `README.md`, `docs/jak-pridat-nastroj.md`, `docs/informacni-architektura.md` a `CLAUDE.md` (pokud existuje). Projdi jeden hotový nástroj od vstupu po výsledek včetně testů (vzorem jsou `plan48`, `penzijko-kompas` a `rodicovska`). Nový nástroj postav stejně: složka `src/nastroje/<id>/`, `nastroj.json`, `rules.json` s blokem `meta`, výpočet v čistých modulech bez přístupu ke stránce, ukázkový výsledek při sestavení webu, hotové komponenty z `src/_includes/komponenty/`. Nezaváděj nový framework ani knihovnu.
3. Kde se technický popis v tomto zadání liší od návodu v repozitáři (názvy souborů, příkazy, pravidla pro styly), platí repozitář. V tom, co má nástroj umět a co musí být ověřené, platí toto zadání.
4. Založ větev `feature/32-sdilet-nebo-nesdilet` z aktuální hlavní větve. Pokud ti prostředí přidělí vlastní název větve a jiný použít nejde, pracuj v ní a její název uveď na prvním řádku zprávy i v chatu; David ho potřebuje pro revizi.
5. Zvol id, kategorii a adresu nástroje podle `docs/informacni-architektura.md` (návrh: id `sdilet-nebo-nesdilet`, kategorie `prace-rodina`) a volbu zapiš do zprávy.

## Krok A: zjisti, jak sdílení přesně funguje

Než začneš programovat, najdi v zákoně o důchodovém pojištění (č. 155/1995 Sb., ve znění účinném od 1. 1. 2027) a v metodice ČSSZ a MPSV odpovědi na tyto otázky. Zapiš je do `docs/zdroje/32-zdroje.md` s přesným ustanovením:

1. Kdo o sdílení žádá, jak a kde (musí souhlasit oba?), od kdy nejdřív a do kdy nejpozději.
2. Které roky se sdílejí: celé trvání manželství včetně let před rokem 2027, nebo jen roky od určitého data? Jak se počítá rok sňatku a rok, kdy manželství skončilo? Lze si roky vybírat?
3. Co přesně se dělí: roční, nebo denní vyměřovací základy? Jak se zachází s vyloučenými dobami, náhradními dobami pojištění, výdělky z podnikání a dobrovolným pojištěním?
4. Lze sdílení ukončit? Co se stane s roky, které už rozdělené jsou?
5. Co platí při rozvodu, při úmrtí jednoho z manželů (včetně vlivu na vdovský a vdovecký důchod) a když jeden z manželů už důchod pobírá nebo do něj odchází dřív?
6. Ovlivní sdílení i jiné nároky (předčasný a invalidní důchod, výchovné, nejnižší výměra důchodu)?

Kde zákon odpověď nedává nebo se výklad úřadů liší, označ pravidlo stavem `nejasne` a nástroj na to musí upozornit.

## Krok B: ověř výpočet starobního důchodu

Ověř v zákoně a v prováděcích předpisech na rok 2027 celý postup: rozhodné období, přepočet ročních základů koeficienty, osobní vyměřovací základ, redukční hranice a kolik procent se v každém pásmu započítává, procentní výměru za rok pojištění, základní výměru, výchovné a nejnižší výměry. Reforma některé parametry mění postupně podle roku, kdy se důchod přiznává.

- Parametry ulož do `rules.json` po rocích.
- Kde zákon stanoví hodnotu dopředu podle roku přiznání (procenta zápočtu, procento za rok pojištění, důchodový věk), použij hodnotu pro rok, kdy má dotyčný jít do důchodu.
- Kde se hodnota teprve vyhlašuje (redukční hranice v korunách, průměrná mzda, přepočítací koeficienty), použij poslední vyhlášenou a u výsledku jednou větou řekni, že jde o odhad v dnešních cenách. Budoucí hodnoty neodhaduj.

## Nástroj

**Dva způsoby zadání, jeden výpočet.** Oba režimy plní stejnou datovou strukturu (řada ročních základů pro každého z manželů) a volají stejný výpočetní modul.

- **Rychlý odhad:** pro každého z manželů rok narození, od kdy pracuje (nebo počet let pojištění), dnešní hrubá měsíční mzda a plánovaný odchod do důchodu (předvyplň podle ověřeného důchodového věku). Nástroj dnešní mzdu převede na podíl průměrné mzdy a předpokládá stejný podíl v každém roce kariéry, minulém i budoucím. Minulé roky dopočítá z úřední řady všeobecných vyměřovacích základů. Výsledek označ jako hrubý odhad a nabídni přechod do přesného výpočtu s předvyplněnou řadou.
- **Přesný výpočet:** tabulka let, pro každého z manželů roční vyměřovací základ a vyloučené dny podle informativního osobního listu důchodového pojištění. Napiš uživateli, kde list získá (ověř přesný název služby na ePortálu ČSSZ a postup). Zadávání musí být pohodlné: vložení sloupce čísel ze schránky, zkopírování hodnoty do dalších let. Roky od posledního zadaného roku do odchodu do důchodu doplní nástroj stejným podílem průměrné mzdy, jaký má poslední zadaný rok (stejnou reálnou hodnotou, ne stejnou částkou), a uživatel je může přepsat.
- **Manželství (v obou režimech):** datum sňatku (aspoň rok; měsíc a den jen tehdy, když na nich podle kroku A záleží) a volitelně konec manželství. Výchozí předpoklad je, že manželství i sdílení trvají do odchodu obou do důchodu; u výsledku to řekni.

Další vstup přidej jen tehdy, když podle ověřených pravidel mění výsledek (například počet vychovaných dětí, pokud ovlivňuje důchodový věk nebo výchovné).

**Výsledek:**

- pro každého z manželů odhad měsíčního důchodu bez sdílení a se sdílením a rozdíl,
- pro domácnost rozdíl za měsíc a za rok,
- jedna věta, která čísla shrne bez doporučení. Příklad formy (čísla jsou smyšlená): „Sdílení přesune 1 700 Kč měsíčně od Petra k Janě. Domácnost dohromady dostane stejně.“,
- lidské vysvětlení, proč to tak vyšlo (ve kterém pásmu zápočtu se čí výdělky pohybují),
- část „Co když“: rozvod (každému zůstane jeho přepočtený důchod, ukaž obě částky zvlášť) a úmrtí jednoho z manželů. Dopad na pozůstalého spočítej jen tehdy, když pravidla z kroku A dovolují jednoznačný výpočet; jinak ho jen popiš,
- seznam toho, co výpočet nezohledňuje,
- tisk nebo uložení do PDF přes tisk prohlížeče.

Nástroj nikde neříká „sdílejte“ ani „nesdílejte“. Důvod: jde o nevratné rozhodnutí dvou lidí s různými zájmy a odhad stojí na předpokladech.

**Z průzkumu k 31. 12. 2026 (k ověření, ne k převzetí):** sdílení je možné od 1. 1. 2027; ČSSZ má průměrovat denní vyměřovací základy manželů za každý rok manželství; roky si vybírat nejde; jeden z manželů může sdílení ukončit jen do budoucna a už rozdělené roky zůstávají; první redukční hranice pro rok 2027 má být 22 732 Kč; příjem domácnosti se sdílením obvykle nemění, pokud jsou oba manželé ve stejném pásmu zápočtu.

## Pravidla a omezení

- **Ověřuj v primárních zdrojích** (e-Sbírka a Sbírka zákonů, cssz.cz, mpsv.gov.cz, nařízení vlády a vyhlášky s parametry na rok 2027). Zpravodajské a poradenské weby slouží jen k tomu, abys věděl, co hledat. Důvod: lidé se podle výsledku rozhodnou o kroku, který nejde vzít zpět, a chybu ve výpočtu sami nepoznají.
- **Čísla z tohoto zadání nepřebírej.** Pocházejí z průzkumu k 31. 12. 2026 a jsou tu jako témata k ověření, ne jako fakta.
- Každé pravidlo, částka, limit a lhůta patří do `rules.json` se zdrojem a se stavem ze společného slovníku webu (`plati`, `schvaleno`, `navrh`, `predbezne`, `odvozeno`, `nejasne`, `neovereno`). V kódu nesmí být žádná částka, sazba ani limit natvrdo.
- Vedle toho veď `docs/zdroje/32-zdroje.md`: u každého pravidla přesné místo ve zdroji (paragraf, odstavec, písmeno), klíčová věta doslova, odkaz a datum ověření. Důvod: revizní agent i David podle toho pravidlo najdou bez hledání.
- Co se nepodaří ověřit, nedávej do nástroje jako fakt. Zapiš to do `meta.neovereno` a do závěrečné zprávy. Kde hodnotu vynechat nejde, použij poslední ověřenou a u výsledku viditelně napiš, že hodnota pro daný rok není potvrzená.
- **Když klíčový zdroj nejde otevřít,** zkus jiný úřední zdroj téhož údaje. Když se k údajům, na kterých stojí jádro nástroje, nedostaneš vůbec, nestav na hodnotách z médií ani z paměti: dokonči nástroj se vzorovými hodnotami ve stavu `neovereno`, nech ho skrytý (`"skryty": true` v `nastroj.json`, postup je v návodu) a na první řádek zprávy napiš „NEOVĚŘENO – nezveřejňovat“. Jádrem jsou tady pravidla sdílení z kroku A a parametry výpočtu z kroku B.
- Na stránce musí být vidět datum ověření pravidel a sdělení, že jde o orientační výsledek, ne o právní ani důchodové poradenství. Layout nástroje to umí sám; ověř, že se obojí zobrazuje.
- Vše se počítá v prohlížeči. Zadané údaje se nikam neposílají a neukládají, ani do adresy stránky, ani do `localStorage`. Žádné požadavky na cizí domény, měření návštěvnosti, reklamy ani affiliate odkazy.
- Piš česky, tykej, rodově neutrálně, v krátkých větách. Odborný pojem vysvětli při prvním použití jednou větou.
- **Mimo rozsah:** úpravy ostatních nástrojů (kromě zařazení nového nástroje do navigace, kategorie, vyhledávání a bloku „Souvisí“), změny vzhledu webu, přihlašování, server, nasazení na web, výpočet invalidních a pozůstalostních důchodů nad rámec části „Co když“, doporučení, zda sdílet.

## Režim práce a kdy se zastavit

- Pracuješ samostatně od začátku do konce. Na nic se neptej.
- Chybí-li údaj nebo je zadání nejednoznačné, zvol rozumný předpoklad, zapiš ho do zprávy a pokračuj.
- Zastav se a zeptej jen tehdy, když by další krok znamenal: sloučení do hlavní větve, nasazení nebo zveřejnění, smazání či přepsání hotového nástroje, založení účtu u cizí služby, práci s hesly nebo klíči, placenou službu.
- Na jeden problém nejvýš 3 pokusy. Potom ho zapiš jako otevřený a pokračuj dál.
- Průběžně commituj do své větve. Po každé dokončené části doplň sekci „Průběh“ v `docs/zpravy/32-zprava.md` (co je hotovo, co je rozpracované, kde navázat). Kdyby se práce přerušila, naváže podle ní jiný agent.
- Na konci větev odešli na vzdálený repozitář. Pokud to prostředí umožňuje, otevři pull request ve stavu draft. Neslučuj.

## Ověření a definice hotovo

- [ ] `docs/zdroje/32-zdroje.md` odpovídá na všech šest otázek z kroku A s přesným ustanovením, nebo u otázky uvádí, proč odpověď nejde najít.
- [ ] Důchod bez sdílení souhlasí s úředním výpočtem: aspoň 3 srovnání s důchodovou kalkulačkou MPSV nebo ČSSZ, případně s úředně zveřejněnými příklady, jsou zapsaná ve zprávě a rozdíly vysvětlené. Když se k žádnému úřednímu výpočtu nedostaneš, napiš to do zprávy jako neověřené.
- [ ] Automatické testy výpočtu: aspoň 15 příkladů s ručně rozepsaným postupem v testu nebo vedle něj. Mezi nimi: oba manželé pod první redukční hranicí; jeden nad ní a druhý pod ní; jeden nad druhou hranicí; stejné výdělky (rozdíl 0); různě dlouhá doba pojištění; manželství trvající 5 let ze 40; sňatek uprostřed roku; osobní vyměřovací základ přesně na redukční hranici, korunu pod ní a korunu nad ní.
- [ ] Test, že rychlý odhad a přesný výpočet dávají pro stejnou řadu základů stejný výsledek, a test, že součet základů obou manželů za sdílené roky je před rozdělením i po něm stejný.
- [ ] Křížová kontrola: pokus zopakovat veřejně zveřejněné modelové příklady sdílení (MPSV, ČSSZ, média) je popsaný ve zprávě včetně vysvětlení rozdílů. Vodítko z průzkumu, ne test: Banky.cz 7. 12. 2026 uvádí páry 24 223 a 19 961 Kč → 22 528 a 21 656 Kč, a 22 673 a 16 852 Kč → 20 639 a 20 058 Kč. Když zdroj neuvádí vstupy a nejdou odvodit, stačí to ve zprávě napsat.
- [ ] Texty výsledku neobsahují doporučení, zda sdílet, a důsledky (nevratnost, rozvod, úmrtí) odpovídají tomu, co je ověřené v kroku A.
- [ ] `npm test`, `npm run build`, `npm run kontrola` a `npm run test:e2e` procházejí. Nový nástroj má e2e test, který ve skutečném rozhraní vyplní aspoň 2 kontrolní příklady. Lighthouse spusť, pokud to prostředí dovolí; jinak napiš, že neběžel.
- [ ] Stránka je použitelná na šířce 360 px, ovladatelná klávesnicí a bez JavaScriptu ukáže formulář s ukázkovým výsledkem.
- [ ] Při používání neodchází žádný požadavek mimo vlastní web. Ověř to za běhu, ne jen čtením kódu.
- [ ] Nástroj je dostupný z navigace, ze své kategorie a z vyhledávání. Ostatní nástroje a jejich testy fungují dál. Když je nástroj podle tohoto zadání skrytý, ověř totéž v sestavení se skrytými nástroji.
- [ ] `docs/zadani/32-zadani.md`, `docs/zdroje/32-zdroje.md` a `docs/zpravy/32-zprava.md` existují a jsou úplné.

Před odevzdáním projdi tento seznam bod po bodu a u každého ověř skutečný stav (spusť testy, otevři stránku). Nespoléhej na to, že si to pamatuješ. Bod, který nejde splnit z důvodu, se kterým zadání počítá (nedostupný zdroj, skrytý nástroj), označ ve zprávě „splněno s výhradou“ a napiš proč.

## Závěrečná zpráva

Do `docs/zpravy/32-zprava.md` a stručně i do chatu, 5–15 řádků:

- název větve (první řádek),
- co je hotovo a jak to vyzkoušet (příkaz ke spuštění, adresa stránky),
- co hotovo není nebo je otevřené,
- co se nepodařilo ověřit v primárním zdroji,
- předpoklady, které jsi zvolil,
- stav definice hotovo bod po bodu,
- srovnání s úředním výpočtem a s modelovými příklady,
- doporučený další krok.
