# Revize kroku 01 – Co se mi mění v roce 2027 a Dohodář 2027

## Kolo 1 – 2026-12-25

Kontroloval: Claude, effort High (nezávislý kontrolor, nestavěl) · Větev: `claude/jolly-dijkstra-lp7lbd` · Commit: `df5260c`

### Verdikt

**Pustit po opravách**

Kritickou chybu jsem nenašel. Čísla i pravidla sedí s úředními zdroji a Dohodář dal ve 5 120 mnou nezávisle spočítaných kombinacích pokaždé stejný výsledek jako můj vlastní výpočet podle zákona. Jeden nález je vysoký: volba „Stát, beru důchod“ dává slevu na pojistném i lidem, kterým podle zákona nepatří (invalidní důchod, předčasný starobní důchod), a čistou odměnu jim tak nadhodnotí. Zbytek jsou drobnosti v textech, zdrojích a testech.

### Nálezy

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R1-01 | Vysoká | Dohodář, otázka „Kdo za tebe jinak platí zdravotní pojištění?“, volba „Stát, beru důchod“ (`src/nastroje/dohodar-2027/index.njk`, `vypocet.js`) | Volba vždy odečte slevu 6,5 % na sociálním pojištění pro pracující důchodce. Zákon ji ale dává jen tomu, kdo pobírá **starobní** důchod **v plné výši** a už **dosáhl důchodového věku** (§ 7d odst. 1 zákona č. 589/1992 Sb.). Kdo má invalidní nebo předčasný starobní důchod, jinou vhodnou volbu ve formuláři nemá, vybere tuhle a uvidí vyšší čistou odměnu, než jakou dostane. Nápověda slovo „starobní“ zmiňuje, podmínku věku a plné výše ne. | DPP 13 000 Kč, rok 2027, bez prohlášení, volba „Stát, beru důchod“: nástroj ukáže sociální pojištění 78 Kč a čistou odměnu 10 387 Kč. Invalidní důchodce se stejnou odměnou zaplatí 923 Kč a dostane 9 542 Kč (stejné zadání s volbou „Stát (rodičovská, úřad práce…)“). Rozdíl 845 Kč měsíčně, tedy 6,5 % odměny. Chyba se projeví u každé odměny, ze které se platí pojistné. | Rozdělit volbu na dvě: „Stát, beru starobní důchod a mám důchodový věk“ (se slevou) a „Stát, beru invalidní nebo předčasný důchod“ (bez slevy). Do nápovědy doplnit, že sleva platí jen při důchodu v plné výši a až od měsíce, kdy o ni požádáš. Přidat test pro obě varianty. |
| R1-02 | Střední | Průvodce, změna „Volnočasové benefity bez společného stropu“ (`rules.json`, id `benefity`) | Text říká, že příspěvky na sport a kulturu zůstanou bez daně „v jakékoli výši“. Zákon u příspěvku na kulturní a sportovní akce osvobozuje jen plnění „obvyklé a přiměřené“ (§ 6 odst. 9 písm. d) bod 2 zákona č. 586/1992 Sb., znění od 1. 1. 2027). | Znění § 6 odst. 9 písm. d) v e-Sbírce k 1. 1. 2027 proti větě „zůstanou bez daně v jakékoli výši“ v poli `proMe`. | Přepsat na „bez pevného stropu, pokud jsou obvyklé a přiměřené“. |
| R1-03 | Střední | Testy Dohodáře (`src/nastroje/dohodar-2027/test/vypocet.test.js`) | Chybí ručně spočítané příklady pro několik hranic a voleb: volba „Stát“ na hranici pojistného (bez doplatku do minima), důchodce v roce 2026 a při odměně pod hranicí, přechod na sazbu 23 % (154 989 a 154 990 Kč), roční výpočet za rok 2026. Výsledky v těchto místech jsou správně (ověřil jsem je vlastním výpočtem), jen je žádný test nehlídá. | V souboru je 13 příkladů pro rok 2027 a 8 pro rok 2026; žádný nepoužívá `pojisteni: 'stat'` a zvýšená sazba se zkouší jen na 160 000 Kč. | Doplnit 4–5 příkladů s rozpisem: DPP 12 500 Kč s volbou „Stát“ (čistá 11 049 Kč s prohlášením), DPČ 154 989 a 154 990 Kč s prohlášením (čistá 116 328 a 116 329 Kč), důchodce pod hranicí (bez slevy), roční přeplatek 2026. |
| R1-04 | Střední | Dohodář, odpověď „Vyplatí se přiznání nebo roční zúčtování?“ (`vystup.js`) a `docs/zdroje/01-zdroje.md`, řádek „Kdy se podává přiznání“ | Zdroje tvrdí, že malé dohody bez prohlášení se do hranice 100 000 Kč pro povinné přiznání „nepočítají“. Zákon to takhle výslovně neříká: § 38g odst. 1 vyjímá jen příjmy osvobozené a příjmy zdaněné srážkovou daní, a malé dohody od roku 2027 srážkovou daní zdaněné nejsou. Že se do přiznání uvádět nemusí, plyne až z § 5 odst. 5 a § 38g odst. 3. Tvrzení je tedy výklad, ne citace, a ve zdrojích není označené jako nepotvrzené. | § 38g odst. 1 a 3 a § 5 odst. 5 zákona č. 586/1992 Sb. ve znění od 1. 1. 2027. Příklad: DPP 12 499 Kč × 12 měsíců = 149 988 Kč za rok bez prohlášení, nástroj žádné upozornění na přiznání neukáže. | Ve zdrojích přesunout do části „co není jisté“ a doplnit odkaz na výklad Finanční správy, až vyjde. Výpočet se měnit nemusí; v nástroji stačí u malých dohod nad 100 000 Kč za rok připsat, ať si člověk povinnost podat přiznání ověří. |
| R1-05 | Nízká | Průvodce, změna „Vrací se evidence tržeb (EET 2.0)“ – odkaz na zdroj | Odkazovaná stránka s harmonogramem píše jen o „pilotním režimu“ v lednu. Větu, že finanční správa plnění povinností v lednu nebude vymáhat, obsahuje jiná úřední stránka. | Tisková zpráva Finanční správy „EET 2.0: podnikatelé se již mohou přihlásit k evidenci“ (eet.gov.cz, tiskové zprávy 2026): „finanční správa však nebude plnění povinností vymáhat“. | Přidat nebo vyměnit odkaz na tuto tiskovou zprávu. |
| R1-06 | Nízká | Průvodce, změna „Paušální daň v 1. pásmu roste na 9 661 Kč“ | Částka je dopočet, Finanční správa tabulku pro rok 2027 zatím nevydala. Poznámka to poctivě říká, nadpis a štítek „Platí od 1. 1. 2027“ ale působí jako hotová úřední částka. Můj dopočet vychází stejně (100 + 6 073 + 3 488 Kč). | Stránka Finanční správy k paušální dani uvádí k 25. 12. 2026 jen částky pro rok 2026 (9 162 Kč). | Do nadpisu nebo řádku „nově“ dát slovo „podle výpočtu“; po zveřejnění tabulky ověřit a poznámku smazat. |
| R1-07 | Nízká | Dohodář, chybné zadání odměny | Při chybném zadání (prázdné pole, „abc“, 0) zůstane pod chybovou hláškou vidět výsledek z předchozího správného zadání. Člověk si ho může splést s výsledkem pro to, co právě napsal. | Zadej 12 500, potom pole smaž: hláška „Zadej hrubou odměnu za měsíc.“ a pod ní dál 7 500 Kč. Test v prohlížeči to bere jako záměr („výsledek zůstane“). | Starý výsledek při chybě zešednout nebo k němu připsat, pro jakou odměnu platí. |
| R1-08 | Nízká | Průvodce bez JavaScriptu | Štítky „Platí od 1. 1. 2027“ se bez JavaScriptu berou z okamžiku sestavení webu. Po 1. 1. 2027 budou ukazovat „Platí od…“ místo „Platí“, dokud se web znovu nesestaví. | Stránka průvodce s vypnutým JavaScriptem: všech 26 změn s pevnými štítky. | Po Novém roce web znovu sestavit a nasadit, nebo si to dát do kalendáře. |
| R1-09 | Nízká | `docs/zdroje/01-zdroje.md`, část 5 | Zdroje uvádějí, že hranici 4 500 Kč u DPČ pro rok 2026 se nepodařilo najít v samostatném sdělení. Vzorec ze zákona vychází stejně (desetina z 48 967 Kč dolů na pětistovky), takže na výpočet to vliv nemá, jen chybí přímý odkaz. | § 6 zákona č. 187/2006 Sb.; ČSSZ uvádí pro rok 2026 stejnou částku. | Doplnit odkaz na sdělení MPSV pro rok 2026 nebo na přehled ČSSZ. |

### Ověřená fakta

Každé pravidlo jsem si nejdřív našel sám v e-Sbírce (e-sbirka.gov.cz) nebo na úředním webu a teprve potom porovnal s tím, co uvádí stavitel.

| Pravidlo nebo číslo | Hodnota v nástroji | Hodnota ve zdroji | Zdroj | Sedí |
|---|---|---|---|---|
| DPP: od jaké měsíční odměny se platí pojistné, 2027 | 12 500 Kč (12 499 Kč ještě bez pojistného) | „činí 12 500 Kč“, účast při příjmu aspoň v této výši | Sdělení MPSV č. 184/2026 Sb. | Ano |
| Totéž 2026 | 12 000 Kč | 12 000 Kč | Sdělení MPSV č. 396/2025 Sb. | Ano |
| DPČ: rozhodný příjem 2027 | 5 000 Kč | 5 000 Kč | Sdělení MPSV č. 186/2026 Sb. | Ano |
| Minimální mzda 2027 / 2026 | 24 900 Kč, 148,30 Kč/h / 22 400 Kč, 134,40 Kč/h | stejně | Sdělení MPSV č. 171/2026 Sb. a č. 356/2025 Sb. | Ano |
| Průměrná mzda pro pojistné a daně 2027 / 2026 | 51 663 Kč / 48 967 Kč | 48 900 × 1,0565 = 51 663 Kč / 48 967 Kč | Nařízení vlády č. 177/2026 Sb. a č. 365/2025 Sb., přehled ČSSZ pro rok 2027 | Ano |
| Malá dohoda bez prohlášení v roce 2027 | záloha 15 %, základ i záloha na koruny nahoru, jde získat zpět | „samostatným základem pro výpočet zálohy“, zaokrouhlení na celé koruny nahoru | Zákon č. 586/1992 Sb., znění od 1. 1. 2027, § 6 odst. 4 a 18, § 38h odst. 10 | Ano |
| Malá dohoda bez prohlášení v roce 2026 | srážková daň 15 %, dolů na koruny | stejně | Zákon č. 586/1992 Sb., znění 2026, § 6 odst. 4 a § 36 odst. 3 | Ano |
| Sleva na poplatníka a na studenta 2027 | 30 840 Kč a 4 020 Kč ročně, student do 26 let (doktorand do 28) | stejně | Zákon č. 586/1992 Sb., § 35ba a 35bc | Ano |
| Hranice pro povinné daňové přiznání 2027 / 2026 | 100 000 a 40 000 Kč / 50 000 a 20 000 Kč | stejně | Zákon č. 586/1992 Sb., § 38g | Ano |
| Roční zúčtování | žádost do 15. 2., přeplatek se vrací jen nad 50 Kč | stejně | Zákon č. 586/1992 Sb., § 38ch a § 38k odst. 7 | Ano |
| Pojistné zaměstnance a zaměstnavatele | sociální 7,1 % a 24,8 %, zdravotní 13,5 % (třetina zaměstnanec), doplatek do minimální mzdy | stejně | Zákony č. 589/1992 Sb., č. 592/1992 Sb. a č. 48/1997 Sb., znění od 1. 1. 2027 | Ano |
| Sleva pro pracujícího důchodce | 6,5 % pro každého, kdo zvolí „beru důchod“ | 6,5 %, jen starobní důchod v plné výši po dosažení důchodového věku, na žádost | Zákon č. 589/1992 Sb., § 7d a 7e | **Ne** (R1-01) |
| Školkovné | do výše minimální mzdy, jeden z rodičů | stejně | Zákon č. 586/1992 Sb., § 35bd | Ano |
| Benefity | rekreace do 20 000 Kč, ostatní „v jakékoli výši“ | rekreace do 20 000 Kč, kultura a sport jen „obvyklé a přiměřené“ | Zákon č. 586/1992 Sb., § 6 odst. 9 písm. d) | Zčásti (R1-02) |
| Spropitné | bez daně do 7 % měsíčních tržeb ze stravování | stejně | Zákon č. 586/1992 Sb., § 6 odst. 9 písm. g) | Ano |
| EET 2.0 a EET OFF | od 1. 1. 2027, přirážka 1 400 Kč, oznámení do 11. 1. 2027, sleva 5 000 Kč | stejně | Zákon č. 180/2026 Sb., § 35be zákona č. 586/1992 Sb., web Finanční správy eet.gov.cz | Ano |
| Minimální zálohy OSVČ 2027 | sociální 5 281 Kč (začínající 3 772 Kč), vedlejší 1 660 Kč, rozhodná částka 123 991 Kč, zdravotní 3 488 Kč | stejně (zdravotní můj dopočet 13,5 % z poloviny průměrné mzdy) | Přehled ČSSZ pro rok 2027 z 9. 12. 2026 | Ano |
| Důchody 2027 | základní výměra 5 170 Kč, +0,2 %, 1,490 %, 98 % | stejně | Přehled ČSSZ pro rok 2027, zákon č. 155/1995 Sb. | Ano |
| Tlačítko „Odstoupit od smlouvy“ | povinné od 1. 1. 2027 | § 1830a občanského zákoníku, účinnost 1. 1. 2027 | Zákon č. 159/2026 Sb. | Ano |
| Tři roky po opravě, nové informace, „eko“ tvrzení | od 1. 1. 2027 | stejně, vyhlášeno 18. 12. 2026 | Zákon č. 271/2026 Sb. | Ano |
| Rodičovský příspěvek | 400 000 Kč pro nejmladší dítě narozené od 1. 1. 2027 | stejně | Zákon č. 152/2026 Sb. | Ano |
| Práce z domova, stravné, auto | 4,50 Kč/h; 162 / 245 / 385 Kč; 6 Kč/km | stejně | Vyhlášky č. 302/2026 Sb. a č. 301/2026 Sb. | Ano |
| Transparentní odměňování | štítek „V legislativním procesu“ | Sněmovna schválila 9. 12. 2026, ve Sbírce do částky z 23. 12. 2026 není | Tisková zpráva MPSV, přehled Sbírky zákonů 2026 | Ano |
| Hlášení kryptoburz (DAC8) | štítek „V legislativním procesu“ | v platném znění zákona změna není | Zákon č. 164/2013 Sb. | Ano |
| Termíny | 11. 1. 2027, 15. 2. 2028, 3. 4. 2028, 2. 5. 2028 | 10. 1. 2027 je neděle, 1. 4. 2028 sobota, 1. 5. 2028 svátek | kalendář, daňový řád | Ano |

### Kontrolní příklady

Spočítal jsem si je sám mimo repozitář podle zákona (ručně a vlastním malým programem, který s kódem nástroje nemá nic společného). Kromě tabulky jsem porovnal 5 120 kombinací pro roky 2026 a 2027 (odměny těsně pod hranicí, na ní a nad ní u všech limitů, DPP i DPČ, s prohlášením i bez, student, všechny čtyři volby pojištění, 1 až 12 měsíců). **Rozdíl nebyl ani jeden.**

| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| 2027, DPP 12 499 Kč, bez prohlášení, zdravotní neplatí nikdo jiný, 12 měsíců | záloha 1 875 Kč, čistá 10 624 Kč, vlastní zdravotní 3 362 Kč, zbude 7 262 Kč, po roce zpět 22 500 Kč | stejně | Ano |
| 2027, DPP 12 500 Kč, jinak stejně | sociální 888, zdravotní 563, doplatek do minima 1 674, záloha 1 875, čistá 7 500 Kč; firma zaplatí 16 725 Kč; zpět 22 500 Kč | stejně | Ano |
| 2027, DPČ 5 000 Kč, bez prohlášení, jiná práce | sociální 355, zdravotní 225, záloha 750, čistá 3 670 Kč; firma 6 690 Kč | stejně | Ano |
| DPČ 4 999 Kč, s prohlášením, pojištěnec státu: 2027 a 2026 | 2027 bez pojistného, čistá 4 999 Kč; 2026 už nad hranicí 4 500 Kč: sociální 355, zdravotní 225, čistá 4 419 Kč | stejně | Ano |
| 2027, DPP 12 500 Kč, student s prohlášením, 10 měsíců | sociální 888, zdravotní 563, daň 0, čistá 11 049 Kč, nic se nevrací | stejně | Ano |
| 2027, DPČ 154 989 a 154 990 Kč, s prohlášením (hranice sazby 23 %) | čistá 116 328 a 116 329 Kč (záloha 20 681 Kč v obou případech) | stejně | Ano |
| DPP 12 001 Kč, s prohlášením, zdravotní neplatí nikdo jiný: 2026 a 2027 | 2026: sociální 853, zdravotní 541, doplatek 1 404, čistá 9 203 Kč; 2027: čistá 12 001, vlastní zdravotní 3 362, zbude 8 639 Kč | stejně | Ano |
| 2027, DPP 13 000 Kč, invalidní důchodce, bez prohlášení | sociální 923, zdravotní 585, záloha 1 950, čistá 9 542 Kč | s jedinou volbou pro důchodce 10 387 Kč | **Ne** (R1-01) |

### Definice hotovo

| Bod ze zadání | Stav | Jak ověřeno |
|---|---|---|
| Oba nástroje jsou dostupné z navigace a vypadají jako ostatní | Splněno | Odkazy na oba jsou na úvodní stránce, ve svých kategoriích, ve vyhledávání, na stránce Zdroje a na stránce „Co se mění v roce 2027“. V prohlížeči mají stejnou hlavičku, patičku i prvky jako ostatní nástroje. |
| Průvodce: nejvýš 8 otázek, aspoň 15 ověřených změn, každá s odkazem na primární zdroj a štítkem stavu | Splněno | Nejvýš 4 obrazovky (1 + až 3 doplňující). 26 změn, 24 vyhlášených a 2 v legislativním procesu. Všech 17 různých odkazů vede na e-Sbírku, Finanční správu, ČSSZ nebo MPSV a všechny se otevřou. |
| `docs/zdroje/01-zdroje.md` obsahuje každé číslo a pravidlo | Splněno s výhradou | Soubor má parametry pro oba roky, pravidla výpočtu, všech 26 změn, dopočty i část „co není jisté“. Výhrada: jedno tvrzení je výklad vydávaný za citaci (R1-04). |
| Testy Dohodáře: aspoň 10 příkladů pro 2027 a 3 pro 2026, těsně pod hranicí, na ní a nad ní, s prohlášením i bez, očekávání spočítaná ručně a rozepsaná | Splněno | 13 příkladů pro 2027 a 8 pro 2026, u každého je v komentáři rozpis. Hranice 12 499 / 12 500 / 12 501 i 4 999 / 5 000 / 5 001 tam jsou. Co chybí, je v nálezu R1-03. |
| Testy výběru v průvodci: aspoň 5 profilů | Splněno | 10 profilů s přesně vyjmenovaným očekávaným seznamem změn. |
| Všechny testy projdou, web se sestaví a spustí uvedeným příkazem | Splněno | Sám jsem spustil `npm test` (910 z 910), `npm run build` (bez chyby) a `npm run test:e2e` (224 z 224, asi 5 minut). |
| Obě stránky jsou použitelné na 375 px a jdou ovládat klávesnicí | Splněno | V prohlížeči na šířce 375 px nic nepřetéká do strany. Tabulátorem, mezerníkem, šipkami a Enterem jde vyplnit a odeslat obojí, zaměřený prvek je vidět. |
| Žádné volání cizího serveru s daty uživatele | Splněno | Při práci s oběma stránkami odešel prohlížeč jen požadavky na vlastní web. Žádné cookies ani uložená data. V kódu není žádné odesílání. |
| Nic z „Mimo rozsah“ | Splněno | Proti hlavní větvi se u starých souborů změnila jen navigace, seznam nástrojů, společné parametry a počty v testech přehledu (16 → 18 nástrojů). Žádná nová knihovna, žádné heslo ani klíč v kódu. Původní nástroje prošly všemi svými testy. |

Další kontroly: obě stránky mají větu „Nejde o investiční, daňové ani právní poradenství. Výpočty jsou orientační.“ a datum „Pravidla ověřena k 25. 12. 2026“. Dohodář odmítne prázdné pole, text, nulu, záporné číslo, haléře i částku nad 200 000 Kč srozumitelnou českou větou. Průvodce bez zaškrtnutí napíše „Zaškrtni aspoň jednu možnost.“

### Co se nepodařilo zkontrolovat

- **Transparentní odměňování po 9. 12. 2026:** weby Sněmovny a Senátu se z mého prostředí nedaly otevřít. Vím jen, že zákon do 23. 12. 2026 ve Sbírce nevyšel, takže štítek „V legislativním procesu“ je k dnešku správně.
- **Stav projednávání DAC8:** ze stejného důvodu. Ověřil jsem jen, že v platném zákoně změna není.
- **Paušální daň 2027:** úřední tabulka ještě neexistuje, částku 9 661 Kč jde potvrdit jen dopočtem (R1-06).
- **Povinné přiznání při malých dohodách nad 100 000 Kč ročně:** zákon je v tomhle místě nejednoznačný a výklad Finanční správy pro rok 2027 jsem nenašel (R1-04).
- **Rozhodný příjem 4 500 Kč pro rok 2026:** ověřeno vzorcem ze zákona a údaji ČSSZ, samostatné sdělení jsem nedohledal (R1-09).
- **Tisk a uložení do PDF na skutečném zařízení:** ověřil jsem jen, že tlačítko tisk spustí a že se při tisku skryjí ovládací prvky.
- **Skutečný telefon a čtečka obrazovky:** zkoušel jsem jen prohlížeč zúžený na 375 px a ovládání klávesnicí.

### Co má David vyzkoušet sám

1. Na telefonu otevřít Dohodář, zadat 12 499 a potom 12 500 Kč a zkontrolovat, že rozumíš vysvětlení, proč o korunu vyšší odměna znamená méně peněz.
2. V Dohodáři zvolit „Stát, beru důchod“ a rozhodnout, jak chceš volbu rozdělit (nález R1-01).
3. V průvodci projít sám sebe a jednoho známého (třeba student s brigádou, živnostník s hotovostí) a říct, jestli výsledný seznam dává smysl a nic zjevného nechybí.
4. V průvodci zkusit tlačítko pro tisk a uložit výsledek do PDF na telefonu i na počítači.
5. Před spuštěním a znovu v lednu zkontrolovat na webu Senátu nebo ve Sbírce zákonů, jestli už vyšla novela o transparentním odměňování; pak změnit štítek.
6. Po zveřejnění tabulky paušální daně pro rok 2027 na webu Finanční správy porovnat částku 9 661 Kč.
7. Po 1. 1. 2027 web znovu sestavit a nasadit, aby štítky ukazovaly „Platí“ i lidem bez JavaScriptu.
