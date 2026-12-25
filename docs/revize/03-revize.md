# Revize kroku 03 – Refixační kalkulačka

## Kolo 1 – 2026-12-25
Kontroloval: nezávislý kontrolor v novém sezení Claude Code (model a effort jsou ve zprávě v chatu) · Větev: `claude/pensive-archimedes-hjp0xu` · Commit: `08510f1`

### Verdikt
**Pustit po opravách**

Výpočty splátek sedí: šest vlastních příkladů mi vyšlo na korunu stejně jako nástroji a všechna ověřovaná pravidla a sazby odpovídají zákonu a datům ČNB. Nejvážnější je nález R-01 v části s termíny: stránka označuje konec tříměsíčního období jako „poslední den pro splacení bez poplatku“ a neříká, že splacení přesně ke dni konce fixace je také bez náhrady. Člověk, kterému banka sdělila sazbu dřív, podle toho může refinancovat zbytečně o měsíce dřív a přijít o nízkou sazbu. Kritický nález není žádný, po opravě R-01 a R-02 jde nástroj zveřejnit.

### Nálezy
| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-01 | Vysoká | Stránka, část „Důležité termíny ze zákona“ (`vystup.js`, funkce `popisTerminu`) a soubor .ics | Termín „Poslední den pro splacení bez poplatku“ s větou „Do tohoto dne musí být splacení provedené“ platí jen někdy. Zákon vedle tříměsíčního období říká, že náhrada nesmí přesáhnout úrok od splacení do konce fixace. Při splacení přesně ke dni konce fixace je tedy nulová. Stránka to nikde neříká a naopak upozorňuje „Bezplatné období skončí …, tedy před koncem fixace“. Kdo má sdělení od banky dřív než 3 měsíce předem, vyčte z toho, že musí refinancovat před koncem fixace. U zůstatku 2,4 mil. Kč a přechodu z 1,99 % na 5,23 % o 3 měsíce dřív to dělá zhruba 19 500 Kč na úrocích navíc. Týká se to i fixací končících posledního dne měsíce, kde stránka ukáže konec období 1 až 3 dny před koncem fixace, i když den sdělení nezná. | 1) Zadej konec fixace 30. 11. 2027 a den sdělení 1. 6. 2027: stránka ukáže „1. 9. 2027 – Poslední den pro splacení bez poplatku“. 2) Zadej konec fixace 31. 5. 2027 bez dne sdělení: „Nejzazší konec období 28. 5. 2027“ a poznámka „skončí před koncem fixace 31. 5. 2027“. 3) § 117 odst. 5 zákona č. 257/2016 Sb.: „Výše náhrady nákladů nesmí dále přesáhnout částku úroku, kterou by spotřebitel zaplatil … za dobu od předčasného splacení do konce období, pro které je stanovena pevná zápůjční úroková sazba.“ (https://www.zakonyprolidi.cz/cs/2016-257#p117-5). 4) Bydlometr na stejném webu tvrdí „Splátka ke konci fixace je zdarma“ (`bydlometr/js/mortgage.js`, řádek 179), web si tedy protiřečí. 5) Desatero ČNB, bod 8, mluví o podmínkách splacení „mimo výročí fixace“. | Přidat čtvrtý termín „Den konce fixace: splacení k tomuto dni je bez náhrady“ s odkazem na § 117 odst. 5. Třetí termín přejmenovat na „Konec tříměsíčního období bez poplatku“ a vypustit větu „Do tohoto dne musí být splacení provedené“. Poznámku „skončí před koncem fixace“ doplnit o to, že ke dni konce fixace jde splatit bez náhrady znovu a mezi tím je náhrada omezená úrokem do konce fixace. Stejně upravit texty událostí v .ics a doplnit test. |
| R-02 | Střední | Stránka, poznámky pod termíny při vyplněném dni sdělení (`calc.js`, funkce `terminy`) | U fixací končících posledního dne měsíce stránka označí banku za opožděnou i tehdy, když tři měsíce od sdělení skončí přesně v den konce fixace. Sama si pak protiřečí: napíše, že nová sazba začne platit „po 30. 11. 2027“ a že se úvěr „od konce fixace do té doby“ úročí repo sazbou, přitom konec fixace je právě 30. 11. 2027. Jak se počítá lhůta zpětně, zákon neříká, takže tvrzení „Banka sazbu sdělila po zákonné lhůtě“ je v těchto dnech sporné. | Konec fixace 30. 11. 2027, den sdělení 31. 8. 2027: poznámky „Banka sazbu sdělila po zákonné lhůtě (30. 8. 2027)“ a „nová sazba začne platit … po 30. 11. 2027“. Podle § 605 odst. 2 občanského zákoníku tři měsíce od 31. 8. končí 30. 11. Stejně vyjde konec 30. 4. se sdělením 31. 1. nebo konec 28. 2. se sdělením 29. a 30. 11. | Za opožděné považovat sdělení až tehdy, když tři měsíce od něj skončí po konci fixace. Ve sporných dnech napsat, že výklad není jednoznačný, a větu o repo sazbě nezobrazovat, když mezi koncem fixace a účinností nové sazby není žádný den. |
| R-03 | Střední | `test/terminy.test.js` | Chybí testy hranic, na kterých se projevily R-01 a R-02: sdělení den po lhůtě u konce měsíce, sdělení až po konci fixace, konec období dřív než konec fixace bez známého dne sdělení. Stávající test konce měsíce (31. 5. → 28. 5.) dnešní chování jen potvrzuje. | Výpis testů: 6 testů termínů, žádný z uvedených případů. Chování jsem zjistil vlastním skriptem mimo repozitář. | Doplnit testy těchto případů spolu s opravou R-01 a R-02. |
| R-04 | Nízká | Stránka, část „Když banka sazbu sdělí pozdě“ | U úvěrů sjednaných od 1. 2. 2027 začíná bezplatné období při sdělení až po konci fixace už dnem po konci fixace (§ 117 odst. 3 písm. d) bod 2 ve znění od 1. 2. 2027). Stránka ukáže začátek až dnem sdělení. Stavitel to vynechal vědomě a uvádí to ve zdrojích. Projeví se nejdřív v roce 2028. | https://www.zakonyprolidi.cz/cs/2016-257/zneni-20270201#p117-3-d; čl. II bod 1 zákona č. 217/2026 Sb. (starší úvěry se řídí dosavadním zněním). | Přidat větu do části „Co kalkulačka nepočítá“. |
| R-05 | Nízká | Poznámka při pozdním sdělení (`vystup.js`) | Chyba ve skloňování: „po uplynutí 3 měsíce od sdělení“. | Konec fixace 30. 11. 2027, den sdělení 15. 9. 2027. | „po uplynutí 3 měsíců od sdělení“. |
| R-06 | Nízká | `rules.json`, `terminy.opozdeneSdeleni.stav` | Štítek „Schváleno, platí od 1. 2. 2027“ se sám nezmění. Po 1. 2. 2027 bude zastaralý, dokud někdo ručně nepřepíše stav na „plati“. | Hodnota `"stav": "schvaleno"` v datech, štítek na stránce. | Zapsat úkol do zprávy pro Davida, nebo stav odvozovat z data účinnosti. |
| R-07 | Nízká | Soubor .ics bez známého dne sdělení | Dvě události připadnou na stejný den se skoro stejným významem („banka musí sdělit sazbu“ a „nejpozději začíná období bez poplatku“), takže přijdou čtyři připomenutí naráz. | Stažený soubor pro konec fixace 30. 11. 2027: dvě události 30. 8. 2027. | Námět: sloučit do jedné události. |

### Ověřená fakta
Zákony jsem četl na zakonyprolidi.cz ve třech zněních (do 31. 12. 2026, od 1. 1. 2027, od 1. 2. 2027), sazby v databázi ČNB. Odkazy stavitele jsem otevřel až potom.

| Pravidlo nebo číslo | Hodnota v nástroji | Hodnota ve zdroji | Zdroj | Sedí |
|---|---|---|---|---|
| Do kdy banka sdělí novou sazbu | 3 měsíce před koncem fixace | „nejpozději 3 měsíce před koncem období se stanovenou pevnou zápůjční úrokovou sazbou“, stejné ve všech třech zněních | § 102 odst. 3 zákona č. 257/2016 Sb. | Ano |
| Na které fixace lhůta dopadá | Fixace aspoň 1 rok, po které následuje další aspoň 1 rok | Totéž | § 102 odst. 3 | Ano |
| Splacení bez náhrady po sdělení sazby | 3 měsíce od sdělení | „do 3 měsíců poté, co poskytovatel spotřebiteli sdělil novou výši zápůjční úrokové sazby“ | § 117 odst. 3 písm. d), stejně i ve znění do 31. 8. 2024 | Ano |
| Pozdní sdělení | Nová sazba až po 3 měsících od sdělení, mezitím repo sazba ČNB | „změna … je účinná po uplynutí 3 měsíců od poskytnutí informace“; mezitím repo sazba platná den po konci fixace | § 102 odst. 3 ve znění od 1. 2. 2027 | Ano |
| Stav novely č. 217/2026 Sb. | Štítek „Schváleno, platí od 1. 2. 2027“ | Vyhlášena 18. 11. 2026, účinnost 1. 2. 2027 (čl. IX). Dnes tedy platná, ale ještě neúčinná | https://www.zakonyprolidi.cz/cs/2026-217 | Ano |
| Koho se pozdní sdělení netýká | Fixace končící do 1. 5. 2027 včetně | Fixace končící „do 3 měsíců ode dne nabytí účinnosti“, tedy do 1. 5. 2027 | čl. II bod 3 zákona č. 217/2026 Sb., § 605 odst. 2 občanského zákoníku | Ano |
| Strop náhrady u účelové hypotéky | 0,25 % za každý započatý rok do konce fixace, nejvýš 1 % | Totéž | § 117 odst. 4 věta třetí | Ano |
| Další strop náhrady | Nejvýš úrok do konce fixace | Totéž | § 117 odst. 5 | Ano, ale důsledek pro den konce fixace chybí (R-01) |
| Od kdy stropy platí | Smlouvy a fixace od 1. 9. 2024 | U starších smluv od nové fixace začaté po 1. 9. 2024 | zákon č. 462/2023 Sb., čl. XV bod 2 a čl. XVI písm. b) | Ano |
| Fixace začaté před 1. 12. 2016 | Bezplatné splacení se na ně do konce fixace nevztahuje | Pravidla o předčasném splacení se použijí až od nové fixace | § 167 zákona č. 257/2016 Sb., výklad ČNB v otázkách a odpovědích | Ano |
| Změna od 1. 1. 2027 | Nic, co kalkulačka používá | Zákon č. 159/2026 Sb. mění jen § 94 | https://www.zakonyprolidi.cz/cs/2026-159 | Ano |
| Předvyplněné sazby | 5,08 / 5,16 / 5,23 / 5,30 %, k 31. 10. 2026 | 5,08 / 5,16 / 5,23 / 5,30 % ve sloupci 10. 2026 (nejnovější) | ČNB, databáze ARAD, sestava 1207 | Ano |
| Kdy ČNB sazby zveřejňuje | Každý měsíc do 10. dne, za předminulý měsíc | Do desátého dne druhého měsíce po období | § 117a odst. 3 | Ano |
| Počítání lhůt na měsíce | Stejný den, jinak poslední den měsíce | Totéž | § 605 odst. 2 občanského zákoníku | Ano |

### Kontrolní příklady
Počítal jsem vlastním skriptem mimo repozitář (simulace měsíc po měsíci v přesné aritmetice, bez vzorce anuity a bez kódu nástroje). „Dnes“ je v závorce.

| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| 3 187 450 Kč, 2,29 %, zbývá 233 měsíců, konec fixace 9. 1. 2028 (dnes 25. 12. 2026, těsně pod hranicí zaokrouhlení měsíců), sazby 4,16 / 5,16 / 6,16 %, fixace 3 roky, mimořádná splátka 350 000 Kč | 12 splátek do konce fixace, zůstatek 3 055 557 Kč, dnešní splátka 16 959 Kč, nové 19 815 / 21 448 / 23 153 Kč, rozdíl za fixaci +161 604 Kč při střední sazbě, zkrácení o 35 / 38 / 42 měsíců | Totéž | Ano |
| Totéž s koncem fixace 10. 1. 2028 (těsně nad hranicí) | 13 splátek, zůstatek 3 044 430 Kč, nové splátky 19 803 / 21 428 / 23 125 Kč | Totéž | Ano |
| 412 000 Kč, 3,49 %, zbývá 41 měsíců, konec fixace 25. 6. 2027, sazby 0 / 5,23 / 12,5 %, fixace 5 let (delší než zbytek splácení) | Zůstatek 354 728 Kč, zbývá 35 měsíců, splátky 10 135 / 10 950 / 12 147 Kč, rozdíl za fixaci počítaný jen za 35 měsíců: −18 865 / +9 660 / +51 555 Kč, u fixací 3 roky a déle zůstatek 0 Kč | Totéž | Ano |
| 1 000 000 Kč, dnešní sazba 0 %, zbývá 100 měsíců, konec fixace dnes, mimořádná splátka 1 000 000 Kč (celý zůstatek) | Dnešní splátka 10 000 Kč, nové 11 916 / 12 392 / 12 879 Kč, s mimořádnou splátkou 0 Kč a zkrácení o 100 měsíců, úroky za 10 let 239 208 Kč | Totéž | Ano |
| 240 000 Kč, 5,99 %, zbývá 12 měsíců, konec fixace 25. 11. 2027, ručně přepsaný zůstatek 20 500 Kč (zbývá 1 splátka) | Nové splátky 20 570 / 20 587 / 20 604 Kč, rozdíl −85 / −68 / −51 Kč jen za 1 měsíc | Totéž | Ano |
| 4 750 000 Kč, 1,69 %, zbývá 300 měsíců, dnes 31. 3. 2027, konec fixace 29. 2. 2028, fixace 7 let | 11 splátek, zůstatek 4 608 932 Kč, dnešní splátka 19 424 Kč, nové 25 632 / 28 265 / 31 029 Kč, zůstatek po 7 letech 3 806 668 Kč | Totéž | Ano |
| Termíny, konec fixace 1. 5. 2027 a 2. 5. 2027, sdělení 15. 3. 2027 | 1. 5.: novela se nepoužije. 2. 5.: nová sazba až po 15. 6. 2027. Bezplatné období 15. 3. až 15. 6. 2027 | Totéž | Ano |
| Termíny, konec fixace 29. 2. 2028, 31. 5. 2028, 31. 3. 2027 bez dne sdělení | Sdělení do 29. 11. 2027, 29. 2. 2028, 31. 12. 2026. Konec období 29. 2. 2028, 29. 5. 2028, 31. 3. 2027 | Totéž | Ano, data sedí. Popis je zavádějící (R-01) |
| Termíny, konec fixace 30. 11. 2027, sdělení 31. 8. 2027 | Tři měsíce od sdělení končí 30. 11. 2027, tedy přesně s fixací. Banka opožděná není, nebo je to aspoň sporné | „Banka sazbu sdělila po zákonné lhůtě“ a repo sazba „od konce fixace do té doby“ | Ne (R-02) |

### Definice hotovo
| Bod ze zadání | Stav | Jak ověřeno |
|---|---|---|
| Kalkulačka je dostupná z navigace a vypadá jako ostatní | Splněno | V sestaveném webu vede odkaz z úvodní stránky i z kategorie Bydlení a energie (karta i pomocník). Stránka používá společné komponenty, prohlédnuto na 375 px. |
| Všech pět výstupů funguje | Splněno | V prohlížeči: tři scénáře, porovnání pěti délek fixace s přepisovatelnou sazbou, mimořádná splátka, tři termíny s odkazy na zákon, stažení .ics. K obsahu termínů viz R-01 a R-02. |
| Automatické testy výpočtu, aspoň 10 ručně rozepsaných příkladů | Splněno | 15 rozepsaných příkladů včetně nulové sazby, doby 1 měsíc a mimořádné splátky rovné zůstatku. Anuita se porovnává se simulací hledanou půlením, ne se stejným vzorcem. |
| Úrok + úmor = splátka, na konci nula | Splněno | Test to kontroluje v každém měsíci plánu u 6 úvěrů. Spuštěno, prochází. |
| Soubor .ics má platný formát a správná data | Splněno | Test načítá soubor zpět pro 4 data (běžný den, konec měsíce, přestupný rok, 29. 2.). Stažený soubor jsem sám rozebral: konce řádků CRLF, řádky do 75 bajtů, celodenní události, připomenutí 7 dní předem a v den termínu v 9:00. Otevření v kalendáři: nelze ověřit, zkusí David. |
| `docs/zdroje/03-zdroje.md` obsahuje lhůty, pravidla a sazby | Splněno | Soubor obsahuje všechny lhůty, stropy, sazby s kódy řad ČNB a postup aktualizace. Chybí v něm jen důsledek § 117 odst. 5 pro den konce fixace (R-01). |
| Všechny testy procházejí, web jde sestavit a spustit | Splněno | `npm test`: 914 z 914. `npm run test:e2e`: 226 z 226. `npm run build`: 31 stránek bez chyby. Sestavený web jsem spustil a prošel. |
| Použitelná na 375 px a ovladatelná klávesnicí | Splněno | Na 375 px nic nepřetéká do stran. Klávesou Tab jsem prošel všechna pole, tabulky, odkazy i tlačítko pro kalendář. |

### Poznámky bez nálezu
- **Mimo rozsah:** nástroj nepočítá novou hypotéku, nesrovnává banky, nesbírá kontakty a neposílá e-maily. Blok „Chci porovnat nabídky“ je vypnutý a na stránce se nevykresluje; jeho text je jen v datech stránky.
- **Doporučení:** stránka nikomu neříká, co má dělat, a sazby nepředpovídá.
- **Soukromí:** za běhu odešlo 48 požadavků, všechny na vlastní server. Žádný POST, žádné cookies ani uložená data. V kódu nástroje není žádné síťové volání.
- **Poctivost:** na stránce je „Orientační výpočet, ne finanční poradenství“, datum sazeb (31. 10. 2026) a datum ověření pravidel (25. 12. 2026).
- **Zásahy mimo úkol:** Bydlometr ani jiné nástroje se nezměnily. V `kategorie.json` teď otázka „Končí mi fixace hypotéky“ vede na novou kalkulačku a Bydlometr dostal otázku „Koupit byt, nebo zůstat v nájmu?“. V testu úvodní stránky je 17 karet místo 16. Obojí s úkolem souvisí.
- **Bezpečnost:** žádná hesla, klíče ani osobní údaje. Žádné nové závislosti.
- **Chybné vstupy:** prázdné pole, písmena, záporné číslo, sazba nad 30 %, doba 0, konec fixace v minulosti, mimořádná splátka nad zůstatek. Pokaždé srozumitelná hláška u pole a výsledek se skryje.

### Co se nepodařilo zkontrolovat
- **Úřední znění v e-Sbírce.** Web e-sbirka.cz neodpověděl. Zákony jsem četl na zakonyprolidi.cz, což je neúřední úplné znění.
- **Výslovné stanovisko ČNB ke splacení ke dni konce fixace.** Nález R-01 stojí na textu § 117 odst. 5, na desateru ČNB a na Bydlometru. Samostatný výklad ČNB k tomuto bodu jsem nenašel.
- **Která skupina úvěrů je v tabulce ČNB zobrazená jako výchozí.** Čísla pod odkazem z nástroje se shodují s nástrojem, ale zaškrtnutí filtru (účelové úvěry zajištěné nemovitostí) se mi nepodařilo přečíst.
- **Jak banky úročí.** Že úrok za měsíc je dvanáctina roční sazby, je předpoklad. Stránka ho uvádí a upozorňuje, že banka může počítat podle dnů.
- **Lighthouse.** Měření rychlosti a přístupnosti jsem znovu nespouštěl.

### Co má David vyzkoušet sám
- Stáhni termíny a otevři soubor v kalendáři na telefonu i počítači. Zkontroluj data a obě připomenutí.
- Zadej svou skutečnou hypotéku a porovnej „dnešní splátku podle zadání“ se splátkou z banky. Rozdíl do pár desítek korun je v pořádku.
- Po 1. 2. 2027 přepiš v `rules.json` stav pravidla o pozdním sdělení ze „schvaleno“ na „plati“ (R-06).
- Sazby ČNB vycházejí každý měsíc do 10. dne. Další údaj (za listopad 2026) má vyjít do 10. 1. 2027.
