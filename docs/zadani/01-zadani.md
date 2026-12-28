## Kontext

Pracuješ v repozitáři `ceske-kalkulacky`. Je to český web, který sdružuje několik kalkulaček pro běžné lidi (daně, finance). Majitel David není programátor, web staví přes zadání pro AI a po tobě bude výsledek číst a zveřejňovat on. Web ještě nemusí být veřejně spuštěný.

Od 1. 1. 2027 se v Česku mění řada daňových a pracovněprávních pravidel. Lidé v lednu hledají, co se jich týká. Dlouhé přehledové články existují; chybí nástroj, který z nich vybere jen to, co platí pro konkrétního člověka.

## Cíl

Přidat do webu dva nové nástroje ve stejném vzhledu a stylu jako stávající kalkulačky:

1. **Co se mi mění v roce 2027** – průvodce, který se na pár věcí zeptá a vypíše jen změny, které se člověka týkají.
2. **Dohodář 2027** – kalkulačka čisté odměny z dohody o provedení práce (DPP) a dohody o pracovní činnosti (DPČ) podle pravidel roku 2027.

## Nejdřív

1. Ulož doslovnou kopii tohoto zadání (od „Kontext“ do konce) do `docs/zadani/01-zadani.md`. Čte ji později revizní agent, který tuto konverzaci neuvidí.
2. Prozkoumej repozitář: `README`, `CLAUDE.md` (pokud existuje), strukturu, jak je postavená jedna hotová kalkulačka od vstupu po výsledek, jak se přidává do navigace, jak se spouští web a testy. Nové nástroje postav stejným způsobem a ze stejných stavebních prvků. Nezaváděj nový framework ani novou knihovnu, pokud to stávající řešení zvládne.
3. Založ větev `feature/01-zmeny-2027-a-dohodar` z aktuální hlavní větve. Pokud ti prostředí přidělí vlastní název větve a jiný použít nejde, pracuj v ní a její název uveď na prvním řádku zprávy i v chatu; David ho potřebuje pro revizi.

## Nástroj 1: Co se mi mění v roce 2027

**Průběh:** nejvýš 8 obrazovek s otázkami včetně doplňujících, většinou zaškrtávacích. Člověk může patřit do více skupin najednou: zaměstnanec, OSVČ na hlavní činnost, OSVČ na vedlejší činnost, pracuji na dohodu, rodič dítěte ve školce, student, důchodce, zaměstnavatel, provozuji e-shop, provozuji restauraci nebo kavárnu, držím nebo prodávám kryptoměny. Doplňující otázky pokládej jen tam, kde mění výsledek (např. u OSVČ: paušální daň ano/ne, přijímám hotovost nebo karty ano/ne).

**Výsledek:** seznam změn seřazený podle toho, jak moc se člověka dotknou. Každá změna má:

- krátký název a jednu větu „co to pro mě znamená“,
- stav před a po (částka, limit, povinnost),
- od kdy platí,
- co mám udělat a do kdy (pokud něco),
- odkaz na primární zdroj,
- štítek stavu. Neurčuj ho ručně: u každé změny ulož stav předpisu (*vyhlášeno ve Sbírce zákonů* / *schváleno, čeká na vyhlášení* / *v legislativním procesu*) a datum účinnosti. Vyhlášená změna se zobrazí jako „platí“ nebo „platí od D. M. RRRR“ podle dnešního data, ostatní svým stavem. Důvod: většina změn začne platit 1. 1. 2027 a ručně napsaný štítek by byl za pár dní špatně. Stejné tři stavy používej i v `docs/zdroje/`.

Na konci možnost výsledek vytisknout nebo uložit jako PDF přes tisk prohlížeče.

**Obsah:** změny ulož do jednoho datového souboru (jedna položka = jedna změna se všemi poli výše a se seznamem skupin, kterých se týká), ne do kódu stránky. Důvod: David bude obsah každý rok přepisovat a nemá hledat čísla v programu.

Kandidáti na změny z průzkumu k 25. 12. 2026. Ber je jako seznam témat k ověření, ne jako fakta:

- evidence tržeb „EET 2.0“ (pilot od 1. 1., ostrý provoz od 1. 2. 2027; varianta „EET OFF“ pro první pásmo paušální daně s příjmy do 1 mil. Kč za příplatek),
- povinné tlačítko pro odstoupení od smlouvy uzavřené online (§ 1830a občanského zákoníku),
- vyšší limity příjmů, od kterých se podává daňové přiznání,
- návrat školkovného a slevy na studenta,
- konec srážkové daně u dohod a limity pro odvody z DPP a DPČ,
- změny u zaměstnaneckých benefitů a osvobození spropitného v restauracích,
- minimální mzda, minimální zálohy OSVČ, paušální daň a rozhodná částka u vedlejší činnosti na rok 2027,
- transparentní odměňování (novela zákoníku práce; 9. 12. 2026 ji schválila Sněmovna, ověř Senát, podpis a Sbírku zákonů),
- hlášení kryptoburz finanční správě (DAC8; ověř, zda česká novela platí),
- důchody: valorizace a důchodový věk od ledna 2027.

Zařaď jen změny, které ověříš. Cíl je aspoň 15 ověřených položek; deset spolehlivých je lepší než dvacet nejistých. Když na něco důležitého narazíš mimo tento seznam, přidej to.

## Nástroj 2: Dohodář 2027

**Vstupy:** typ dohody (DPP / DPČ), hrubá měsíční odměna, podepsané prohlášení poplatníka (ano / ne), student (ano / ne), počet měsíců v roce s touto odměnou (výchozí 12), mám v roce i jiné zdanitelné příjmy (ano / ne). Další vstup přidej jen tehdy, když podle ověřených pravidel mění výsledek.

**Výstupy:**

- čistá odměna, s rozpadem: pojistné zaměstnance, daň nebo záloha na daň, uplatněné slevy,
- celkový náklad zaměstnavatele,
- srovnání se stejnou dohodou podle pravidel roku 2026 (parametry roku 2026 ověř a zapiš stejně jako parametry roku 2027),
- odpověď na otázku „vyplatí se mi podat daňové přiznání nebo požádat o roční zúčtování?“. Když člověk jiné příjmy nemá, spočítej roční daň a případný přeplatek ze zadaných měsíců. Když jiné příjmy má, nic nepočítej a vysvětli obecné pravidlo, protože bez znalosti těch příjmů by číslo bylo zavádějící,
- upozornění, když odměna překračuje hranici pro placení pojistného nejvýš o 500 Kč: o kolik by stačilo méně a jaký je rozdíl v čisté odměně.

Pravidla si ověř v zákoně o daních z příjmů a v předpisech o pojistném. Z průzkumu: srážková daň u dohod má od roku 2027 skončit a nahradit ji záloha; hranice pro odvody mají být 12 499 Kč u DPP a 4 999 Kč u DPČ. Potvrď to v primárním zdroji a zjisti přesně, zda uvedená částka je poslední bez pojistného, nebo první s pojistným.

Sazby, limity a slevy drž v jednom souboru parametrů s označením roku. Pokud web už takový soubor má, rozšiř ten. Pokud ne, založ jeden společný pro celý web; budou ho používat i další nástroje.

## Pravidla a omezení

- **Ověřuj v primárních zdrojích** (Sbírka zákonů, financnisprava.gov.cz, mpsv.gov.cz, cssz.cz, mfcr.cz). Zpravodajské a poradenské weby slouží jen k tomu, abys věděl, co hledat. Důvod: lidé se podle výsledku budou rozhodovat o penězích a chybu v pravidle uživatel sám nepozná.
- Každé použité pravidlo a číslo zapiš do `docs/zdroje/01-zdroje.md`: co, hodnota, odkaz, datum ověření, stav předpisu a datum účinnosti.
- Co se nepodaří ověřit, do nástroje nedávej jako fakt, a vždy to uveď v závěrečné zprávě. V průvodci takovou položku vynech, nebo ji zobraz s jejím skutečným stavem. V kalkulačce, kde hodnotu vynechat nejde, použij poslední ověřenou hodnotu a u výsledku viditelně napiš, že hodnota pro rok 2027 není potvrzená. Když primární zdroj nejde otevřít, zkus jiný úřední zdroj téhož údaje; když ani ten, postupuj stejně.
- Na každé stránce viditelně uveď datum poslední aktualizace a větu, že jde o orientační výpočet, ne o daňové nebo právní poradenství.
- Vše se počítá v prohlížeči, žádné zadané údaje se nikam neposílají. Nepřidávej měření návštěvnosti ani jiné služby třetích stran nad to, co web už používá.
- Piš česky, srozumitelně pro člověka bez daňového vzdělání. Odborný pojem vysvětli při prvním použití jednou větou.
- **Mimo rozsah:** úpravy stávajících kalkulaček (kromě odkazu v navigaci a případného sdíleného souboru parametrů), změny vzhledu celého webu, přihlašování, ukládání na server, nasazení na web.

## Režim práce a kdy se zastavit

- Pracuješ samostatně od začátku do konce. Na nic se neptej.
- Chybí-li údaj nebo je zadání nejednoznačné, zvol rozumný předpoklad, zapiš ho do zprávy a pokračuj.
- Zastav se a zeptej jen tehdy, když by další krok znamenal: sloučení do hlavní větve, nasazení nebo zveřejnění, smazání či přepsání hotové kalkulačky, založení účtu u cizí služby, práci s hesly nebo klíči, placenou službu.
- Na jeden problém nejvýš 3 pokusy. Potom ho zapiš jako otevřený a pokračuj dál.
- Průběžně commituj do své větve. Po každé dokončené části doplň sekci „Průběh“ v `docs/zpravy/01-zprava.md` (co je hotovo, co je rozpracované, kde navázat). Kdyby se práce přerušila, naváže podle ní jiný agent.
- Na konci větev odešli na vzdálený repozitář. Pokud to prostředí umožňuje, otevři pull request ve stavu draft. Neslučuj.

## Ověření a definice hotovo

- [ ] Oba nástroje jsou dostupné z navigace webu a vypadají jako ostatní kalkulačky.
- [ ] Průvodce má nejvýš 8 otázek a aspoň 15 ověřených změn (nebo méně s vysvětlením ve zprávě), každá s odkazem na primární zdroj a štítkem stavu.
- [ ] `docs/zdroje/01-zdroje.md` obsahuje každé číslo a pravidlo použité v obou nástrojích.
- [ ] Výpočty Dohodáře mají automatické testy s aspoň 10 příklady pro rok 2027 a aspoň 3 pro rok 2026, včetně hodnot těsně pod limitem, přesně na limitu a těsně nad ním, s prohlášením i bez něj. Očekávané výsledky jsou spočítané ručně podle zdrojů a rozepsané v testu nebo vedle něj.
- [ ] Testy výběru změn: aspoň 5 profilů (např. student na DPP; OSVČ na paušální dani s hotovostí; zaměstnanec s dítětem ve školce) vrací očekávané položky.
- [ ] Všechny testy v repozitáři procházejí a web jde sestavit a spustit příkazem, který uvedeš ve zprávě.
- [ ] Obě stránky jsou použitelné na šířce 375 px a ovladatelné klávesnicí.
- [ ] V kódu ani ve stránkách není žádné volání na cizí server s údaji uživatele.

Před odevzdáním projdi tento seznam bod po bodu a u každého si ověř skutečný stav (spusť testy, otevři stránky), nespoléhej na to, že sis to pamatuješ.

## Závěrečná zpráva

Do `docs/zpravy/01-zprava.md` a stručně i do chatu, 5–15 řádků:

- co je hotovo a jak to vyzkoušet (příkaz ke spuštění, adresy stránek),
- co hotovo není nebo je otevřené,
- co se nepodařilo ověřit v primárním zdroji,
- předpoklady, které jsi zvolil,
- stav definice hotovo bod po bodu,
- doporučený další krok.
