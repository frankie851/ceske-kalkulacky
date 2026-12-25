# Refixační kalkulačka – zdroje

Všechno, co kalkulačka uvádí jako pravidlo, lhůtu nebo sazbu. Datum ověření je den, kdy jsme zdroj otevřeli.
Hodnoty jsou v `src/nastroje/refixacni-kalkulacka/rules.json` (pravidla a lhůty) a `sazby.json` (sazby).

## Pravidla a lhůty použité na stránce

| Co | Hodnota | Odkaz | Ověřeno |
|---|---|---|---|
| Do kdy musí banka sdělit novou sazbu | Nejpozději 3 měsíce před koncem fixace. Sděluje novou sazbu, výši splátek a případnou změnu jejich počtu nebo četnosti. | [§ 102 odst. 3 zákona č. 257/2016 Sb.](https://www.zakonyprolidi.cz/cs/2016-257#p102-3) | 25. 12. 2026 |
| Na jaké fixace lhůta dopadá | Fixace aspoň na 1 rok, po které následuje další fixace aspoň na 1 rok | [§ 102 odst. 3](https://www.zakonyprolidi.cz/cs/2016-257#p102-3) | 25. 12. 2026 |
| Splacení bez poplatku | Do 3 měsíců poté, co banka novou sazbu sdělila. Období běží **od sdělení**, ne od konce fixace. Týká se i splacení při převodu k jiné bance. | [§ 117 odst. 3 písm. d)](https://www.zakonyprolidi.cz/cs/2016-257#p117-3-d) | 25. 12. 2026 |
| Stejné pravidlo pro starší fixace | Totéž bylo i ve znění do 31. 8. 2024 | [znění k 1. 5. 2024](https://www.zakonyprolidi.cz/cs/2016-257/zneni-20240501) | 25. 12. 2026 |
| Potvrzení obou tříměsíčních lhůt | 3 měsíce před koncem fixace, 3 měsíce od sdělení | [ČNB, Desatero: refinancování a změna fixace](https://www.cnb.cz/cs/dohled-financni-trh/ochrana-spotrebitele/desatero-jak-na-refinancovani-hypoteky-nebo-zmenu-fixace/) | 25. 12. 2026 |
| Když banka sdělí sazbu pozdě | Nová sazba platí až po 3 měsících od sdělení. Od konce fixace do té doby se úročí repo sazbou ČNB. Účinné od 1. 2. 2027. | [§ 102 odst. 3 ve znění od 1. 2. 2027](https://www.zakonyprolidi.cz/cs/2016-257/zneni-20270201#p102-3) | 25. 12. 2026 |
| Koho se nové pravidlo netýká | Fixací, které skončí do 3 měsíců od účinnosti novely, tedy do 1. 5. 2027 | [čl. II bod 3 zákona č. 217/2026 Sb.](https://www.zakonyprolidi.cz/cs/2026-217), [Sbírka v PDF](https://www.epravo.cz/_dataPublic/sbirky/2026/Sb_2026_217_PZZ.pdf) | 25. 12. 2026 |
| Strop poplatku mimo bezplatné období, účelová hypotéka | 0,25 % ze splacené částky za každý započatý rok do konce fixace, nejvýš 1 % | [§ 117 odst. 4](https://www.zakonyprolidi.cz/cs/2016-257#p117-4) | 25. 12. 2026 |
| Splacení ke dni konce fixace | Poplatek nesmí přesáhnout úrok od splacení do konce fixace. Ke dni konce fixace je takový úrok nulový, splacení je tedy bez poplatku. Závěr plyne z textu zákona, samostatný výklad ČNB jsme nenašli. | [§ 117 odst. 5](https://www.zakonyprolidi.cz/cs/2016-257#p117-5), stejně [znění k 1. 5. 2024](https://www.zakonyprolidi.cz/cs/2016-257/zneni-20240501#p117-5), takže platí i pro fixace začaté před 1. 9. 2024 | 25. 12. 2026 |
| Další strop poplatku | Nejvýš úrok do konce fixace. Náklady banky se počítají podle § 117a. | [§ 117 odst. 5 a § 117a](https://www.zakonyprolidi.cz/cs/2016-257#p117-5) | 25. 12. 2026 |
| Od kdy stropy platí | Od 1. 9. 2024. U starších smluv až pro fixaci, která začala po tomto dni. | zákon č. 462/2023 Sb., čl. XV bod 2 | 25. 12. 2026 |
| Fixace začaté před 1. 12. 2016 | Pravidla o předčasném splacení se do konce té fixace nepoužijí | [§ 167](https://www.zakonyprolidi.cz/cs/2016-257#p167) | 25. 12. 2026 |
| Počítání lhůt na měsíce | Lhůta končí dnem se stejným číslem. Když v měsíci není, končí posledním dnem měsíce. | [§ 605 odst. 2 občanského zákoníku](https://www.zakonyprolidi.cz/cs/2012-89#p605-2) | 25. 12. 2026 |
| Konec lhůty o víkendu nebo svátku | Posouvá se na nejbližší pracovní den. Kalkulačka termíny neposouvá a říká to. | [§ 607 občanského zákoníku](https://www.zakonyprolidi.cz/cs/2012-89#p607) | 25. 12. 2026 |

### Znění pro rok 2027

Porovnali jsme § 102, § 117 a § 117a ve znění z prosince 2026, od 1. 1. 2027 a od 1. 2. 2027.

- Od 1. 1. 2027 se nemění nic, co kalkulačka používá ([zákon č. 159/2026 Sb.](https://www.zakonyprolidi.cz/cs/2026-159) mění jen § 94 odst. 6).
- Od 1. 2. 2027 přibývá následek pozdního sdělení (viz tabulka). Lhůty 3 měsíce a strop poplatku zůstávají.
- Pro úvěry sjednané od 1. 2. 2027 navíc platí bezplatné splacení i tehdy, když banka sazbu do konce fixace nesdělí (§ 117 odst. 3 písm. d) bod 2). Dnešních hypoték se to netýká, stránka to uvádí v části „Co kalkulačka nepočítá“.
- Důvodová zpráva: [sněmovní tisk 145/0](https://www.psp.cz/sqw/text/orig2.sqw?idd=268811).

## Předvyplněné sazby

Zdroj: ČNB, [průměr zápůjčních úrokových sazeb podle § 117a](https://www.cnb.cz/cs/dohled-financni-trh/ochrana-spotrebitele/spotrebitelsky-uver/prumer-zapujcnich-urokovych-sazeb-dle-117a-zakona-o-spotrebitelskem-uveru/),
[tabulka v databázi ARAD (sestava 1207)](https://www.cnb.cz/cnb/arad_zapujcni_urokove_sazby). Účelové úvěry na bydlení zajištěné
nemovitostí, klouzavý průměr za tři měsíce. **Údaj za říjen 2026 (srpen až říjen 2026), ověřeno 25. 12. 2026.**

| Délka fixace podle ČNB | Sazba | Kód řady | Použito pro |
|---|---|---|---|
| do 1 roku včetně | 5,08 % | SMIRUVNM1Z1IR3 | 1 rok |
| nad 1 rok do 3 let včetně | 5,16 % | SMIRUVNM1Z2IR3 | 2 a 3 roky |
| nad 3 roky do 5 let včetně | 5,23 % | SMIRUVNM1Z3IR3 | 4 a 5 let |
| nad 5 let do 10 let včetně | 5,30 % | SMIRUVNM1Z4IR3 | 6 až 10 let |

- Střední scénář = průměr ČNB pro zvolenou délku fixace. Nižší a vyšší = o 1 procentní bod níž a výš (`rozpetiBodu`). Rozpětí určuje zadání, není to předpověď ani údaj ČNB.
- Proč ČNB: je to úřední zdroj, vychází měsíčně a jako jediný z dostupných dělí sazby podle délky fixace.

### Jak sazby aktualizovat

ČNB zveřejňuje nový údaj každý měsíc do 10. dne, vždy za předminulý měsíc.

1. Otevři [tabulku ČNB](https://www.cnb.cz/cnb/arad_zapujcni_urokove_sazby) a najdi nejnovější měsíc u účelových úvěrů zajištěných nemovitostí.
2. V `src/nastroje/refixacni-kalkulacka/sazby.json` přepiš čtyři čísla `sazba` (s tečkou, třeba `5.23`).
3. Přepiš `kDni` (poslední den měsíce), `obdobi` (tři měsíce slovy) a `overeno` (dnešní datum).
4. Uprav tabulku v tomhle souboru.

## Výpočet

| Co | Hodnota | Zdroj | Stav |
|---|---|---|---|
| Anuitní splátka | splátka = zůstatek × i × (1 + i)^n / ((1 + i)^n − 1), při nulové sazbě zůstatek / n | Matematický vzorec. Počítá ho sdílený modul Bydlometru `mortgage.js`, test ho porovnává se simulací po měsících. | ověřeno výpočtem 25. 12. 2026 |
| Měsíční úročení | i = roční sazba / 12 | Podmínky [ČSOB Hypoteční banky](https://www.csobhypotecni.cz/documents/d/csobhyp/obchodni-podminky-pro-poskytovani-hypotecnich-uveru-a-dalsich-uveru-na-zaklade), [Fio banky](https://www.fio.cz/docs/cz/OP_Fio_banka_hypotecni_uvery_230901.pdf) a web [Monety](https://www.moneta.cz/hypoteky/hypoteka): měsíc má 30 dnů a rok 360 dnů, což je přesně dvanáctina | **jen z výsledků vyhledávání**, dokumenty se nepodařilo otevřít |
| 12 stejně dlouhých měsíců při výpočtu RPSN | rok má 12 stejně dlouhých měsíců | [příloha č. 1 zákona č. 257/2016 Sb.](https://www.zakonyprolidi.cz/cs/2016-257) | ověřeno 25. 12. 2026, týká se RPSN, ne přímo úročení |

## Co se nepodařilo ověřit

- **Způsob úročení u bank.** Viz tabulka výše. Stránka proto uvádí dvanáctinu jako náš způsob výpočtu a upozorňuje, že banka může počítat podle dnů.
- **Závazné znění v e-Sbírce.** Web e-sbirka.cz neodpovídal. Zákon jsme četli na zakonyprolidi.cz a novelu i v PDF Sbírky zákonů.
- **Jiné průměry sazeb.** ČBA Hypomonitor a Swiss Life Hypoindex nebyly dostupné, proto je kalkulačka nepoužívá.
- **Posun lhůty počítané zpětně.** Zákon výslovně neříká, jak se posouvá lhůta „3 měsíce před koncem fixace“, když vyjde na víkend. Kalkulačka ukazuje kalendářní den. U konce měsíce může sdělení přijít den nebo dva po něm, a přitom být přesně 3 měsíce před koncem fixace. Takový případ stránka označí jako nejednoznačný, ne jako pozdní.
