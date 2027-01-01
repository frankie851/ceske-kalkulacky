## Kontext

Pracuješ v repozitáři `ceske-kalkulacky`. Je to český web sdružující kalkulačky pro běžné lidi. Majitel David není programátor, web staví přes zadání pro AI. V repozitáři je (nebo vzniká) kalkulačka **Zdaním to?**, která fyzickým osobám bez podnikání říká, zda je prodej akcií, ETF nebo kryptoměn osvobozený od daně.

Dvě věci se sešly. Kryptoburzy mají podle evropské směrnice DAC8 poprvé hlásit daňové správě údaje o klientech za rok 2026, hlášení proběhne během roku 2027. Zahraniční brokeři údaje o klientech předávají už dnes. A osvobození od daně závisí na tom, jak dlouho člověk konkrétní nákup držel („časový test“), což si skoro nikdo neeviduje.

## Cíl

Přidat do webu dva nástroje se společným základem:

1. **DAC8 zrcadlo** – člověk nahraje export z burzy a uvidí stejné roční souhrny, jaké o něm burza pošle úřadu, a co z nich plyne pro jeho přiznání.
2. **Hlídač časového testu** – člověk nahraje výpis od burzy nebo brokera a uvidí, které nákupy jsou už osvobozené, kdy se osvobodí další a kolik by stála daň, kdyby dnes prodal.

## Nejdřív

1. Ulož doslovnou kopii tohoto zadání (od „Kontext“ do konce) do `docs/zadani/02-zadani.md`. Čte ji později revizní agent, který tuto konverzaci neuvidí.
2. Prozkoumej repozitář: `README`, `CLAUDE.md`, strukturu, jak je postavená hotová kalkulačka, jak se spouští web a testy. Podrobně si projdi **Zdaním to?**: její pravidla a parametry použij znovu, nepiš je podruhé. Dvě kopie téhož pravidla by se časem rozešly. Stejně naložíš se společným souborem parametrů a s průvodcem „Co se mi mění v roce 2027“, pokud v hlavní větvi jsou: stav zákona k DAC8 má být na webu uložený na jednom místě, ze kterého čtou oba nástroje.
   - Když Zdaním to? v hlavní větvi není, pravidla ověř a zapiš do společného souboru parametrů sám, vzájemné odkazy vynech a napiš to do zprávy.
3. Založ větev `feature/02-dac8-a-casovy-test` z aktuální hlavní větve (ne z jiné rozpracované větve). Pokud ti prostředí přidělí vlastní název větve a jiný použít nejde, pracuj v ní a její název uveď na prvním řádku zprávy i v chatu; David ho potřebuje pro revizi.
4. Ověř právní stav (viz „Co ověřit“) dřív, než začneš programovat výpočty. Od výsledku závisí, co nástroj smí tvrdit.

## Společný základ

- **Import:** čtení souborů CSV přímo v prohlížeči. Soubor nikdy neopouští zařízení uživatele. Lze nahrát víc souborů z různých platforem najednou; spojí se do jedné historie. XLSX nedělej, v nápovědě popiš, jak výpis uložit jako CSV.
- **Převod mezi vlastními účty** nesmí vzniknout jako prodej. Navrhni spárování výběru a vkladu podle aktiva, množství (po odečtení poplatku) a času a nech uživatele spárování potvrdit nebo zrušit.
- **Prodej bez dohledaného nákupu** (neúplná historie): označ ho „chybí nákup“, nezapočítávej ho do odhadu daně jako osvobozený ani s nulovou cenou a vyzvi uživatele, aby nákup doplnil dalším souborem nebo ručně. Ruční přidání jednoho nákupu musí jít.
- **Chybějící ocenění** (např. směna krypto za krypto bez hodnoty v korunách či jiné měně): nedopočítávej z cizích služeb. Označ řádek „chybí ocenění“, nech uživatele hodnotu doplnit a do té doby ho ukazuj mimo součty s upozorněním.
- **Jednotný záznam transakce:** datum a čas, typ (nákup, prodej, směna krypto za krypto, vklad, výběr, převod ven, poplatek, dividenda, odměna), aktivum, množství, protihodnota a její měna, poplatek, zdrojová platforma.
- **Párování nákupů a prodejů po jednotlivých nákupech („lotech“).** Jakou metodu smí poplatník použít (FIFO, průměrná cena, jiná), ověř; nepředpokládej.
- **Přepočet měn na koruny.** Ověř, jaké kurzy smí nepodnikající fyzická osoba použít (denní kurz ČNB, jednotný roční kurz). Potřebné kurzy přilož k webu jako datový soubor s uvedením zdroje, nevolej za běhu cizí služby.

### Podporované formáty ve verzi 1

Nemáš k dispozici skutečné exporty a Davidovy osobní výpisy nedostaneš (jsou to citlivé údaje). Proto:

- **Obecná šablona + průvodce mapováním sloupců** je povinný základ. Uživatel nahraje libovolné CSV a určí, který sloupec je datum, typ, aktivum, množství, cena. Nabídni ke stažení vzorovou šablonu.
- **Přednastavené formáty** přidej jen pro platformy, jejichž strukturu exportu dohledáš v oficiální dokumentaci nebo nápovědě dané platformy. Kandidáti: Binance, Coinbase, Kraken, Anycoin, Coinmate, XTB, Trading 212, Interactive Brokers. Stačí tři až pět; ostatní uveď ve zprávě jako „později“.
- Každý přednastavený formát otestuj na vlastním vymyšleném souboru podle dokumentace a v nástroji i ve zprávě ho označ „neověřeno na skutečném exportu“, dokud ho David nevyzkouší.
- Řádek, kterému nástroj nerozumí, nesmí tiše zmizet. Ukaž počet nerozpoznaných řádků a jejich seznam, protože vynechaná transakce znamená špatný daňový výsledek.

## Nástroj 1: DAC8 zrcadlo

**Výstup A – „Co uvidí úřad“:** za zvolený rok a pro každé kryptoaktivum tytéž kategorie, které burza hlásí. Z průzkumu to mají být roční souhrny (částky zaplacené za nákupy, příjmy z prodejů, tržní hodnota směn za jiné krypto, počty jednotek a transakcí, převody na peněženky mimo regulované poskytovatele), ne jednotlivé obchody ani zůstatky. Přesný výčet vezmi ze směrnice a z české úpravy.

**Výstup B – „Co z toho plyne pro mě“:** porovnání s podmínkami osvobození (z průzkumu: úhrn příjmů z prodejů do 100 000 Kč za rok, nebo držba delší než 3 roky; počítá se z hrubých příjmů a sčítají se všechny platformy). U každého závěru napiš, na čem stojí, a odkaž do kalkulačky Zdaním to?.

**Výstup C – kontrolní seznam:** co si před podáním přiznání nachystat (vlastní evidence nákupních cen, exporty ze všech platforem) a na co nástroj nevidí (jiné burzy, peněženky, obchody mimo nahraný soubor).

Nahoře stránky pruh se stavem zákona: zda česká úprava DAC8 platí, od kdy, a datum, kdy jsi to ověřil.

## Nástroj 2: Hlídač časového testu

- **Tabulka lotů:** aktivum, datum nákupu, množství, pořizovací cena v Kč, datum, od kterého je prodej osvobozený, stav (osvobozeno / zbývá N dní).
- **Časová osa** nejbližších osvobození.
- **Simulace „co když dnes prodám X kusů“:** prodejní cenu zadá uživatel (předvyplň poslední cenu z nahraných dat a napiš, ze kterého je dne). Ukaž, které loty se použijí, jaká část je osvobozená, jaký je zdanitelný zisk a orientační daň podle pravidel roku, ve kterém se prodává. Daň počítej základní sazbou a připoj větu, od jakého celkového příjmu platí vyšší sazba. Vedle toho ukaž, kolik se ušetří počkáním na osvobození dalšího lotu.
- **Roční limit:** kolik z ročního limitu osvobození už je vyčerpáno prodeji v nahraných datech.
- Funguje pro cenné papíry (akcie, ETF) i kryptoaktiva. Kde se pravidla liší, ukaž to.

Mimo rozsah verze 1: štěpení akcií a jiné korporátní akce, deriváty, staking a půjčování, dividendy (ty řeší Zdaním to?). Když je nástroj v datech najde, upozorní, že je nepočítá.

## Co ověřit v primárních zdrojích

Zákon o daních z příjmů a jeho novely, směrnice DAC8 a česká prováděcí novela (z průzkumu: sněmovní tisk 98, na podzim 2026 ještě neschválená), financnisprava.gov.cz, pokyny Generálního finančního ředitelství, ČNB.

- přesné podmínky osvobození pro cenné papíry a pro kryptoaktiva: délka držby, roční limit, zda se limit počítá z příjmů nebo ze zisku, zda je společný nebo oddělený, od kdy platí pro krypto a jak se posuzují nákupy před účinností,
- od kterého dne přesně je lot osvobozený (jak se počítá „déle než 3 roky“),
- povolená metoda párování nákupů a prodejů,
- jak se posuzuje směna krypta za krypto a jak stablecoiny,
- zda lze odečíst ztrátu a poplatky,
- sazby daně a hranice vyšší sazby pro roky 2026 a 2027 (zrcadlo pracuje s rokem 2026, simulace prodeje s aktuálním rokem),
- kurzy pro přepočet,
- co přesně a kdy burzy hlásí.

Zpravodajský článek uváděl tyto příklady. Použij je jako testy **až po ověření** podle zákona: příjem 85 000 Kč, držba 18 měsíců → daň 0; příjem 140 000 Kč, nákup za 90 000 Kč, držba 2 roky → základ 50 000 Kč, daň 7 500 Kč; totéž při držbě 3 roky a 1 měsíc → daň 0; příjem 100 100 Kč, nákup za 90 000 Kč, držba 2 roky → daň 1 515 Kč.

## Pravidla a omezení

- Každé pravidlo a číslo zapiš do `docs/zdroje/02-zdroje.md`: co, hodnota, odkaz, datum ověření, stav (platí / schváleno / návrh). Pravidlo, které se nepodaří ověřit, nesmí v nástroji vystupovat jako jistota: zobraz ho s upozorněním a uveď ve zprávě. Důvod: podle výsledku lidé podávají přiznání.
- Kde zákon dává poplatníkovi na výběr (metoda, kurz), nech volbu na uživateli a ukaž, jak se výsledek liší.
- **Soukromí:** žádný síťový požadavek s daty uživatele. Transakce neukládej ani do úložiště prohlížeče, pokud o to uživatel výslovně nepožádá. Na stránce to řekni jednou větou hned u nahrávání.
- Na každé stránce datum poslední aktualizace a věta, že jde o orientační výpočet, ne o daňové poradenství.
- Sazby, limity a lhůty drž v souboru parametrů s rokem platnosti, společném se Zdaním to?.
- Piš česky, bez žargonu. „Lot“ vysvětli jako „jeden konkrétní nákup“.
- Nepoužívej skilly ani postupy pro analýzu akcií a kryptoměn. Tady se staví nástroj, žádná investiční analýza se nedělá.
- **Mimo rozsah:** platby a placené reporty, přihlašování, ukládání na server, napojení na burzy přes API klíče, úpravy jiných kalkulaček než nezbytné sdílení parametrů se Zdaním to?, nasazení na web.

## Režim práce a kdy se zastavit

- Pracuješ samostatně od začátku do konce. Na nic se neptej.
- Chybí-li údaj nebo je zadání nejednoznačné, zvol rozumný předpoklad, zapiš ho do zprávy a pokračuj.
- Zastav se a zeptej jen tehdy, když by další krok znamenal: sloučení do hlavní větve, nasazení nebo zveřejnění, smazání či přepsání hotové kalkulačky, založení účtu u cizí služby, práci s hesly nebo klíči, placenou službu.
- Na jeden problém nejvýš 3 pokusy. Potom ho zapiš jako otevřený a pokračuj dál.
- Průběžně commituj do své větve. Po každé dokončené části (ověření pravidel, import, párování, zrcadlo, hlídač, testy) doplň sekci „Průběh“ v `docs/zpravy/02-zprava.md`: co je hotovo, co je rozpracované, kde přesně navázat. Je to předávka pro případ, že práci dokončí jiný model.
- Na konci větev odešli na vzdálený repozitář. Pokud to prostředí umožňuje, otevři pull request ve stavu draft. Neslučuj.

## Ověření a definice hotovo

- [ ] Oba nástroje jsou dostupné z navigace a vypadají jako ostatní kalkulačky; se Zdaním to? (pokud existuje) jsou propojené odkazy oběma směry.
- [ ] `docs/zdroje/02-zdroje.md` pokrývá všechny body ze sekce „Co ověřit“, každý s odkazem na primární zdroj a stavem.
- [ ] Obecná šablona a mapování sloupců fungují. Přednastavené formáty: aspoň 3 podle oficiální dokumentace, každý s testovacím souborem; pokud se dokumentaci pro tři platformy dohledat nepodaří, udělej jen ty doložené a ve zprávě vypiš, kde jsi hledal.
- [ ] Automatické testy výpočtů: aspoň 15 scénářů s ručně rozepsaným očekávaným výsledkem. Musí mezi nimi být: prodej den před osvobozením, v den osvobození a den po něm; příjmy těsně pod ročním limitem, přesně na něm a těsně nad ním; prodej zasahující do dvou lotů; směna krypto za krypto; převod mezi vlastními účty (nesmí vzniknout prodej); transakce v cizí měně; soubor s nerozpoznanými řádky.
- [ ] Součty v DAC8 zrcadle souhlasí se součtem jednotlivých transakcí v testovacích souborech (kontrola v testu).
- [ ] Nerozpoznané řádky se uživateli vždy ukážou.
- [ ] Při práci s nástrojem neodchází žádný síťový požadavek s daty (ověř v nástrojích prohlížeče nebo testem).
- [ ] Všechny testy v repozitáři procházejí, včetně původních testů Zdaním to? (pokud existuje); web jde sestavit a spustit.
- [ ] Stránky jsou použitelné na šířce 375 px.

Před odevzdáním projdi seznam bod po bodu a u každého ověř skutečný stav. Potom si sám zahraj oponenta: zkus najít tři vstupy, na kterých by nástroj dal špatný daňový výsledek, a vyzkoušej je.

## Závěrečná zpráva

Do `docs/zpravy/02-zprava.md` a stručně i do chatu, 5–15 řádků:

- co je hotovo a jak to vyzkoušet (příkaz, adresy stránek, kde leží vzorové soubory),
- stav zákona k DAC8 a datum ověření,
- co hotovo není nebo je otevřené,
- co se nepodařilo ověřit v primárním zdroji,
- které formáty jsou „neověřeno na skutečném exportu“ a co má David vyzkoušet na vlastních výpisech,
- zvolené předpoklady,
- stav definice hotovo bod po bodu.
