## Kontext

Pracuješ v repozitáři `ceske-kalkulacky`. Je to český web sdružující kalkulačky pro běžné lidi. Majitel David není programátor, web staví přes zadání pro AI a výsledek bude zveřejňovat on.

V letech 2027 a 2028 končí fixace úrokové sazby u velkého objemu hypoték sjednaných za nízké sazby. Lidé potřebují vědět, o kolik jim vzroste splátka, jakou délku nové fixace zvolit a kdy začít jednat. Běžné hypoteční kalkulačky počítají novou hypotéku; tahle řeší situaci člověka, který hypotéku už má.

## Cíl

Přidat do webu **Refixační kalkulačku**: ukáže novou splátku po skončení fixace ve třech scénářích sazeb, porovná délky nové fixace a pomůže nezmeškat termín.

## Nejdřív

1. Ulož doslovnou kopii tohoto zadání (od „Kontext“ do konce) do `docs/zadani/03-zadani.md`. Čte ji později revizní agent, který tuto konverzaci neuvidí.
2. Prozkoumej repozitář: `README`, `CLAUDE.md`, strukturu, jak je postavená hotová kalkulačka, jak se přidává do navigace, jak se spouští web a testy. Pokud web už nějakou hypoteční nebo úvěrovou kalkulačku má, použij její výpočet splátky, nepiš druhý.
3. Založ větev `feature/03-refixacni-kalkulacka` z aktuální hlavní větve (ne z jiné rozpracované větve). Pokud ti prostředí přidělí vlastní název větve a jiný použít nejde, pracuj v ní a její název uveď na prvním řádku zprávy i v chatu; David ho potřebuje pro revizi.

## Co má kalkulačka umět

**Vstupy:** dnešní zůstatek úvěru, současná úroková sazba, zbývající doba splácení počítaná ode dneška, datum konce fixace, délka nové fixace (výchozí 5 let). Z nich dopočítej zůstatek a zbývající dobu ke dni konce fixace a obojí uživateli ukaž; kdo zná zůstatek ke konci fixace přesně, může ho přepsat. Volitelně současná splátka pro kontrolu a mimořádná splátka při refixaci.

**Výstupy:**

1. **Nová splátka ve třech scénářích** (nižší / střední / vyšší sazba). Sazby jsou předvyplněné a uživatel je může přepsat. U každého scénáře rozdíl proti dnešní splátce za měsíc, za rok a za zvolenou novou fixaci.
2. **Porovnání délek fixace** (např. 1, 3, 5, 7, 10 let): splátka, zaplacené úroky během fixace a zůstatek na jejím konci. Sazbu pro každou délku může uživatel upravit.
3. **Vliv mimořádné splátky** při refixaci: o kolik klesne splátka, nebo o kolik se zkrátí splácení.
4. **Důležité termíny** odvozené od data konce fixace, jen ty, které plynou ze zákona: do kdy musí banka sdělit novou sazbu, od kdy do kdy lze úvěr bez poplatku splatit nebo převést jinam. Každý termín má odkaz na ustanovení zákona. Neuváděj doporučení, kdy má člověk co dělat.
5. **Připomínka do kalendáře:** tlačítko, které stáhne soubor s událostmi (formát .ics) pro tyto termíny. E-mailové připomínky nedělej; vyžadovaly by server, účet u cizí služby a sběr e-mailových adres.

**Předvyplněné sazby:** vezmi je z veřejného a pravidelně zveřejňovaného zdroje průměrných hypotečních sazeb (např. statistika ČNB, Hypomonitor České bankovní asociace, Swiss Life Hypoindex). Ulož je do datového souboru se zdrojem a datem a na stránce ukaž, ke kterému dni jsou. Scénáře: střed = aktuální průměr, okraje = o 1 procentní bod níž a výš; rozpětí drž v datovém souboru a způsob na stránce popiš. Pokud zdroj uvádí sazby podle délky fixace, předvyplň je v porovnání fixací. Pokud ne, předvyplň všude stejnou průměrnou sazbu a napiš na stránce, že si uživatel má doplnit sazby z nabídek, které dostal. Nepředpovídej vývoj sazeb.

**Místo pro budoucí spolupráci s makléři:** připrav v kódu vypínatelný blok „Chci porovnat nabídky“ a nech ho vypnutý. Žádný formulář, žádné odkazy na konkrétní firmy, žádný sběr kontaktů.

## Co ověřit v primárních zdrojích

Zákon o spotřebitelském úvěru v aktuálním znění a web ČNB:

- kdy a o čem musí banka informovat před koncem fixace,
- kdy lze hypotéku splatit nebo refinancovat bez poplatku,
- jak je omezen poplatek za předčasné splacení mimo tato období (v posledních letech se pravidla měnila, ověř znění účinné pro rok 2027),
- vzorec anuitní splátky a způsob úročení běžný u českých hypoték (měsíční úročení).

## Pravidla a omezení

- Každé pravidlo, lhůtu a sazbu zapiš do `docs/zdroje/03-zdroje.md`: co, hodnota, odkaz, datum ověření. Co neověříš, na stránce neuváděj jako fakt a napiš to do zprávy. Důvod: podle uvedených termínů budou lidé plánovat jednání s bankou.
- Kalkulačka nikomu neříká, co má udělat. Ukazuje čísla a lhůty; věty typu „doporučujeme fixaci na 5 let“ do ní nepatří. Je to orientační výpočet, ne finanční poradenství, a tak to má být na stránce napsáno spolu s datem aktualizace.
- Uveď, v čem se skutečná nabídka banky může lišit (zaokrouhlení, pojištění, poplatky).
- Vše se počítá v prohlížeči, nic se nikam neposílá. Nepřidávej měření ani služby třetích stran nad to, co web už používá.
- Sazby a lhůty drž v datovém souboru, ne v kódu stránky.
- Piš česky a srozumitelně. Pojmy „fixace“, „refixace“ a „refinancování“ vysvětli jednou větou.
- **Mimo rozsah:** kalkulačka nové hypotéky, srovnávač bank, sběr kontaktů, e-maily, úpravy jiných kalkulaček, nasazení na web.

## Režim práce a kdy se zastavit

- Pracuješ samostatně od začátku do konce. Na nic se neptej.
- Chybí-li údaj nebo je zadání nejednoznačné, zvol rozumný předpoklad, zapiš ho do zprávy a pokračuj.
- Zastav se a zeptej jen tehdy, když by další krok znamenal: sloučení do hlavní větve, nasazení nebo zveřejnění, smazání či přepsání hotové kalkulačky, založení účtu u cizí služby, práci s hesly nebo klíči, placenou službu.
- Na jeden problém nejvýš 3 pokusy. Potom ho zapiš jako otevřený a pokračuj dál.
- Průběžně commituj do své větve. Po každé dokončené části doplň sekci „Průběh“ v `docs/zpravy/03-zprava.md`.
- Na konci větev odešli na vzdálený repozitář. Pokud to prostředí umožňuje, otevři pull request ve stavu draft. Neslučuj.

## Ověření a definice hotovo

- [ ] Kalkulačka je dostupná z navigace a vypadá jako ostatní.
- [ ] Všech pět výstupů funguje.
- [ ] Automatické testy výpočtu: aspoň 10 příkladů s ručně rozepsaným očekávaným výsledkem, včetně nulové sazby, velmi krátké zbývající doby, mimořádné splátky rovné celému zůstatku a porovnání s nezávisle spočítanou anuitou.
- [ ] Součet úroků a úmoru v každém měsíci splátkového plánu dává splátku a zůstatek na konci splácení je nula (kontrola v testu).
- [ ] Stažený soubor .ics má platný formát a správná data: test ho načte zpět a porovná na třech datech konce fixace, včetně konce měsíce a přestupného roku. Skutečné otevření v kalendáři na telefonu a počítači vyzkouší David; napiš mu to do zprávy.
- [ ] `docs/zdroje/03-zdroje.md` obsahuje všechny lhůty, pravidla a předvyplněné sazby.
- [ ] Všechny testy v repozitáři procházejí; web jde sestavit a spustit.
- [ ] Stránka je použitelná na šířce 375 px a ovladatelná klávesnicí.

Před odevzdáním projdi seznam bod po bodu a u každého ověř skutečný stav.

## Závěrečná zpráva

Do `docs/zpravy/03-zprava.md` a stručně i do chatu, 5–15 řádků: co je hotovo a jak to vyzkoušet, co hotovo není, co se nepodařilo ověřit, zdroj a datum předvyplněných sazeb a jak je David aktualizuje, zvolené předpoklady, stav definice hotovo bod po bodu.
