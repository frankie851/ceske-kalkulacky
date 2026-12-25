**Větev: `claude/pensive-archimedes-hjp0xu`** (přidělilo ji prostředí místo `feature/03-refixacni-kalkulacka`)

# Refixační kalkulačka – zpráva

## Závěrečná zpráva

1. **Hotovo:** kalkulačka je na `/bydleni-energie/refixacni-kalkulacka/`, vede na ni karta i pomocník v kategorii Bydlení a energie a hledání. Umí všech pět výstupů ze zadání.
2. **Jak vyzkoušet:** `npm ci`, potom `npm start` a otevři adresu z terminálu. Změň zůstatek, sazbu a datum konce fixace, výsledek se přepočítá hned.
3. **Vyzkoušej prosím ty:** stáhni termíny tlačítkem „Stáhnout termíny do kalendáře“ a otevři soubor v kalendáři na telefonu i počítači. Zkontroluj data a připomenutí (7 dní předem a v den termínu, obojí v 9:00). Některé kalendáře připomenutí z .ics ignorují.
4. **Hotovo není:** web není nasazený a větev není sloučená. Blok „Chci porovnat nabídky“ je připravený a vypnutý (`rules.json` → `blokPorovnatNabidky.zapnuto`).
5. **Nepodařilo se ověřit:** jak banky přesně úročí. Podle výsledků vyhledávání mají ČSOB Hypoteční banka, Fio a Moneta měsíc 30 dnů a rok 360 dnů, což odpovídá výpočtu, ale jejich dokumenty se neotevřely. Neotevřela se ani e-Sbírka; zákon je ověřený na zakonyprolidi.cz a novela v PDF Sbírky.
6. **Sazby:** ČNB, průměr za srpen až říjen 2026 (k 31. 10. 2026): 5,08 % (1 rok), 5,16 % (2–3 roky), 5,23 % (4–5 let), 5,30 % (6–10 let). Okraje scénářů jsou o 1 procentní bod níž a výš.
7. **Aktualizace sazeb:** ČNB vydává nový údaj každý měsíc do 10. dne. Čtyři čísla a tři data přepiš v `src/nastroje/refixacni-kalkulacka/sazby.json`, postup je v `docs/zdroje/03-zdroje.md`.
8. **Důležité v zákoně:** bezplatné období trvá 3 měsíce od chvíle, kdy banka sazbu sdělí. Když ji sdělí brzy, skončí před koncem fixace. Bez poplatku jde splatit i přesně ke dni konce fixace, a stránka to má jako samostatný termín. Proto má kalkulačka navíc nepovinné pole pro den sdělení. Od 1. 2. 2027 platí nové pravidlo pro banky, které lhůtu nedodrží, a stránka ho uvádí.
9. **Překryv:** Bydlometr už záložku Refixace má. Neměnil jsem ho, jen otázka „Končí mi fixace hypotéky“ teď vede na novou kalkulačku.

### Zvolené předpoklady

- Doba do konce fixace se zaokrouhluje na celé měsíce, protože den splátky neznáme. Splatnost se neprodlužuje.
- Úrok za měsíc je dvanáctina roční sazby, splátky se zaokrouhlují na koruny a rozdíly se počítají ze zaokrouhlených splátek.
- Střední scénář je průměr ČNB pro zvolenou délku fixace, ne jeden průměr pro všechny.
- Současná splátka jen kontroluje zadání. Rozdíly se počítají proti splátce dopočtené ze zůstatku, sazby a doby.
- Scénáře a porovnání fixací jsou bez mimořádné splátky, ta má vlastní část.
- Termíny se neposouvají kvůli víkendům a svátkům. Termíny, které už proběhly, se do kalendáře nedávají. Termíny na stejný den tvoří jednu událost.
- Předvyplněný příklad (2 500 000 Kč, 1,99 %, 22 let, konec 30. 11. 2027, mimořádná splátka 200 000 Kč) je vymyšlený.

### Definice hotovo

Stav k 25. 12. 2026, každý bod ověřený na sestaveném webu.

- [x] **Dostupná z navigace a vypadá jako ostatní.** Karta i pomocník v kategorii, sdílené komponenty a barvy, prohlédnuto v novém vzhledu na šířce 375 a 1440 px, na mobilu i v tmavém režimu.
- [x] **Všech pět výstupů funguje.** Každý má test v prohlížeči.
- [x] **Testy výpočtu.** 15 ručně rozepsaných příkladů včetně nulové sazby, doby 1 měsíc a mimořádné splátky rovné zůstatku. Anuita se porovnává se simulací po měsících na 6 případech.
- [x] **Úrok + úmor = splátka, na konci nula.** Kontroluje se každý měsíc plánu na 6 úvěrech.
- [x] **Soubor .ics.** Test ho načte zpět pro konec fixace 15. 10. 2027, 31. 5. 2027, 31. 5. 2028 a 29. 2. 2028. Bez chyb ho přečetla i nezávislá knihovna icalendar. Skutečné otevření v kalendáři čeká na Davida.
- [x] **Zdroje.** `docs/zdroje/03-zdroje.md` obsahuje lhůty, pravidla i sazby. Neověřené věci jsou tam označené.
- [x] **Všechny testy procházejí, web jde sestavit a spustit.** 920 testů výpočtů a 226 testů v prohlížeči bez chyby, kontrola přístupnosti prošla na 30 stránkách, Lighthouse nové stránky 100/100/100/100, `npm start` běží.
- [x] **375 px a klávesnice.** Nic nepřetéká od 320 px, klávesou Tab se dá projít všechna pole i tlačítka a označení je vidět.

## Opravy po revizi (kolo 1)

Revize je v `docs/revize/03-revize.md`. Opravené jsou všechny nálezy.

| Nález | Co se změnilo |
|---|---|
| R-01 | Nový termín „Konec fixace, splacení k tomuto dni je bez poplatku“ s odkazem na § 117 odst. 5. Zmizel „poslední den pro splacení“ i věta, že do něj musí být splaceno. Poznámka vysvětluje, co platí mezi koncem tříměsíčního období a koncem fixace. Stejné texty jsou v .ics. Ověřeno i ve znění do 31. 8. 2024, platí tedy i pro starší fixace. |
| R-02 | Za pozdní se bere sdělení až tehdy, když 3 měsíce od něj skončí po konci fixace. Sporné dny na konci měsíce stránka označí jako nejednoznačné a o repo sazbě v nich nemluví. |
| R-03 | Přidané testy: konec měsíce bez známého sdělení, sporné dny, hranice lhůty, sdělení až po konci fixace. |
| R-04 | Věta o hypotékách sjednaných od 1. 2. 2027 v části „Co kalkulačka nepočítá“. |
| R-05 | „po uplynutí 3 měsíců“ |
| R-06 | Štítek zní „Platí od 1. 2. 2027“, takže nezastará a nic nemusíš přepisovat. |
| R-07 | Termíny na stejný den jsou v kalendáři jedna událost. Když je den sdělení vyplněný, lhůta banky se do kalendáře nedává. |

## Průběh

- **Podklady a rešerše.** Zadání je uložené v `docs/zadani/03-zadani.md`. Zákon jsem porovnal ve znění pro prosinec 2026, leden 2027 a únor 2027, sazby jsou z databáze ČNB.
- **Výpočet, stránka a kalendář.** Splátka se počítá modulem z Bydlometru. Stránka jde použít i bez JavaScriptu s ukázkovým výsledkem.
- **Navigace.** Karta v kategorii, pomocník, synonymum „refinancování“ pro hledání, seznam stránek pro Lighthouse.
- **Testy výpočtu.** Jeden příklad napoprvé neseděl. Nezávislý přepočet ukázal chybu v mém ručním rozpisu, ne v kalkulačce, a rozpis je opravený.
- **Testy v prohlížeči.** 15 scénářů včetně klávesnice, šířek 320 až 1440 px a kontroly, že stránka nevolá cizí servery.
- **Zdroje, rozhodnutí a zpráva.** `docs/zdroje/03-zdroje.md`, nová část v `docs/rozhodnuti.md`.
- **Sloučení s novým vzhledem webu.** Do hlavní větve mezitím přibyl vzhled „Přehled“. Začlenil jsem ho do této větve a kalkulačku mu přizpůsobil: obrázek je pryč, roky a měsíce jsou pod sebou, termíny mají širokou kartu. Výpočty se nezměnily. V testu úvodní stránky je teď 17 karet místo 16.
