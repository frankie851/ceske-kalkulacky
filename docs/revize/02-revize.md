# Revize kroku 02 – DAC8 zrcadlo a Hlídač časového testu

## Kolo 1 – 2026-12-25
Kontroloval: Claude, jiný model než ten, který krok stavěl (přesný název je v chatu), effort xhigh · Větev: `claude/wonderful-faraday-a3ye68` · Commit: `5d5fcfa`

### Verdikt
**Nepouštět**

Daňová pravidla má nástroj správně: všech 14 kontrolních výpočtů s čistými daty mi vyšlo stejně a sazby, limity, lhůty i stav zákona k DAC8 souhlasí s úředními zdroji. Problém je v načítání výpisů. Tři běžné situace vedou ke špatné dani, a nástroj u nich přitom tvrdí, že všechny řádky přečetl: výpis z Krakenu uložený v českém Excelu (daň 145 278 Kč místo 0 Kč), prodej označený znaménkem minus (0 Kč místo 150 000 Kč) a akcie se stejnou zkratkou jako krypto (0 Kč místo 15 730 Kč). Nejvážnější je první z nich, protože uložit výpis z Excelu jako CSV radí sama stránka.

### Nálezy

Počty: 3 kritické, 3 vysoké, 8 středních, 6 nízkých. Vstupy k zopakování jsou pod tabulkou.

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-01 | Kritická | `src/js/vypisy/hodnoty.js:38`, `src/js/vypisy/formaty.js:279–280` | **Desetinná čárka se ztratí a číslo je 10× až 10 000× větší.** Formát Kraken počítá vždy s desetinnou tečkou. Když výpis projde českým Excelem, má čárky a středníky. Nástroj ho i tak pozná jako Kraken a čárky smaže. | Vstup A: `0,0125` BTC se načte jako 125 BTC, `-0,005` jako 5 BTC, `400,25` EUR jako 40 025 EUR. Stránka hlásí „Všechny řádky se podařilo přečíst. Není co doplňovat.“, příjem 971 607 Kč a daň **145 278 Kč**. Tentýž soubor s tečkami: příjem 9 716 Kč, daň **0 Kč**. Stejná příčina v šabloně: množství `0.5` a cena `500000,50` → 50 000 050 Kč bez upozornění. | Druhé znaménko brát jako oddělovač tisíců, jen když odděluje přesně trojice číslic. Jinak řádek označit za nepřečtený nebo se zeptat. U Krakenu desetinnou značku poznat ze souboru. Přidat testy s tímto vstupem. |
| R-02 | Kritická | `src/js/vypisy/formaty.js:18, 232` | **Znaménko minus se zahodí a prodej se počítá jako nákup.** Hodně výpisů má jeden typ „Trade“ a prodej poznáš jen podle záporného množství. Průvodce nabídne typ „Trade“ přiřadit k nákupu, nebo k prodeji, ale znaménko neřeší. | Vstup B (Trade → nákup): nástroj ukáže 2 držené nákupy, žádný prodej a daň **0 Kč**. Správně je 1 prodej se ziskem 1 000 000 Kč a daň **150 000 Kč**. Stránka hlásí, že přečetla všechny řádky. Ve vzorové šabloně se storno `nakup … -1` započítá jako další nákup. | Záporné množství u nákupu dát mezi nerozpoznané řádky. V průvodci se u smíšených znamének zeptat „znamená minus prodej?“. Přidat testy. |
| R-03 | Kritická | `src/js/vypisy/loty.js:40` | **Akcie a krypto se stejnou zkratkou mají společnou zásobu.** Nákupy se hledají jen podle zkratky, ne podle druhu. Prodej akcie si tak vezme datum i cenu starého krypta. | Vstup C: krypto DASH koupené 10. 1. 2020 na Krakenu a akcie DoorDash (také DASH) koupené 15. 1. 2026 a prodané 10. 6. 2026 u Interactive Brokers. Nástroj: „osvobozeno časem“, daň **0 Kč**. Samotné akcie bez krypta: daň **15 730 Kč**. Bez upozornění, oba formáty nástroj oficiálně podporuje. Stejně kolidují třeba LTC, SUI, STX a SNX. | Zásobu vést podle dvojice druh + zkratka, i v přehledu a simulaci Hlídače. Přidat test. |
| R-04 | Vysoká | `src/js/vypisy/formaty.js:122, 229` | **Neznámý nebo prázdný druh se mlčky bere jako krypto.** Platí pro „dluhopis“, „CP“, „podílový list“, „ETC“, „bond“ i prázdné pole. V průvodci je krypto předvolené pro celý soubor a jde to rovnou potvrdit. | Vstup D: dluhopis i ETH prodané po 80 000 Kč. Nástroj je sečte do jednoho limitu a ukáže daň **6 000 Kč**, i když každý druh má vlastní limit a správně je **0 Kč**. Nerozpoznaných řádků hlásí 0 a dluhopis ukáže i v DAC8 zrcadle. Výpis z Trading 212 s ETF VWCE skončil v zrcadle jako krypto za 63 076 Kč. | Neznámý druh dát mezi nerozpoznané řádky nebo se na něj zeptat. V průvodci nic nepředvolit a chtít výslovnou volbu. Sloupec ISIN je nápověda, že jde o cenné papíry. |
| R-05 | Vysoká | `src/nastroje/dac8-zrcadlo/vystup.js:120`, `src/nastroje/hlidac-casoveho-testu/vystup.js:66` | **Nástroj slíbí osvobození, i když část příjmů nezná.** Směna krypto za krypto bez hodnoty v korunách (tak ji dává Kraken) se do limitu počítá jako 0 Kč. | Vstup E: prodej za 44 000 Kč a směna 1 BTC za 20 ETH bez hodnoty. Zelená karta: „Vejdeš se do ročního limitu 100 000 Kč… osvobozené všechny“ a „Úřad uvidí 1 směnu v hodnotě 0 Kč“. Hlídač: „Do limitu zbývá 56 000 Kč“. Že výsledek není úplný, říká až pozdější karta. | Dokud chybí ocenění, psát „zatím nejde určit, jestli se do limitu vejdeš“ a zelenou kartu neukazovat. Místo „0 Kč“ psát „hodnotu neznáme“. Přidat test. |
| R-06 | Vysoká | obě stránky a Zdaním to? | **Chybí důležité omezení osvobození u krypta.** Dokument, který nástroj sám uvádí jako zdroj, říká, že osvobození neplatí pro všechna kryptoaktiva, ale jen pro ta, která odpovídají evropskému nařízení MiCA. Finanční ředitelství s tím souhlasí. Nástroj u limitu i časového testu píše „Platí“ bez výhrady. | [Příspěvek KV KDP 625 z 29. 4. 2026](https://financnisprava.gov.cz/assets/cs/prilohy/d-placeni-dani/Krypto-29_4_2026.pdf), část 2.1.1: osvobození „nelze vztahovat na veškerá kryptoaktiva v jejich nejširším technickém či pojmovém pojetí“; „Stanovisko GFŘ: Souhlas se závěry předkladatele.“ Na stránkách ani v `docs/zdroje/02-zdroje.md` o tom není nic. | Přidat k oběma osvobozením krátké varování se štítkem „Nejasné“ a odkazem na zdroj. Dát ho i do Zdaním to?, protože pravidla jsou společná. |
| R-07 | Střední | `src/nastroje/hlidac-casoveho-testu/vystup.js:167, 220` | **„Nejméně X Kč“ nemusí být pravda.** Když chybí nákupní cena, daň může vyjít i nižší, protože ztráta z chybějícího nákupu sníží zisk. | Nástroj ukázal „nejméně 30 000 Kč“. Po doplnění skutečného nákupu SOL za 250 000 Kč vyšlo 7 500 Kč. | Psát „zatím 30 000 Kč, může vyjít víc i míň“. |
| R-08 | Střední | `src/js/vypisy/formaty.js:464, 471, 476` | **Výpis s úvodními řádky nejde načíst ani průvodcem.** Za hlavičku se bere vždy první řádek (tak vypadá třeba soubor, který začíná názvem účtu a obdobím). Vybrat jiný řádek nejde a stránka neporadí. | Soubor s úvodním textem nad hlavičkou: průvodce nabídne jako sloupce tenhle úvodní text. | Nechat vybrat řádek s hlavičkou, nebo aspoň poradit úvodní řádky smazat. |
| R-09 | Střední | `src/nastroje/dac8-zrcadlo/` (výstup A) | **Stablecoiny jsou v zrcadle jinak než v návrhu zákona.** Nástroj je ve výchozím stavu bere jako elektronický peněžní token, ale v hlášení je ukazuje jako běžné krypto. | BTC → USDT ukáže jako „směnu za jiné kryptoaktivum“ a USDT má vlastní tabulku. Návrh (§ 15b) elektronické peníze z hlášeného krypta vyjímá, takže by šlo o prodej za měnu. Výhrada je jen v seznamu na konci stránky. | Dát výhradu přímo k řádku se stablecoinem, nebo se řídit volbou v kroku 3. |
| R-10 | Střední | DAC8 zrcadlo, krok 3 a výstup B | **Na jedné stránce jsou dvě různé daně bez vysvětlení.** Krok 3 počítá daň ze všech prodejů včetně akcií, výstup B jen z krypta. | Soubor s akciemi i kryptem: v kroku 3 stojí 45 000 Kč, ve výstupu B 15 000 Kč. | V kroku 3 psát „krypto i cenné papíry dohromady“, nebo ukázat jen krypto. |
| R-11 | Střední | `src/js/vypisy/formaty.js:343` | **Převod akcií od jiného brokera se schová.** Část „Transfers“ z Interactive Brokers se označí jako „Přehledová část výpisu, ne transakce“. Kusům tak chybí nákup a člověk neví proč. | Výpis s částí Transfers: řádky jsou mezi vynechanými s textem, že na výsledek nemají vliv. | Řádky z Transfers dát mezi nerozpoznané s radou doplnit nákup ručně. |
| R-12 | Střední | pull request 48 | **Větev nejde sloučit s hlavní větví.** Hlavní větev se mezitím změnila (nový vzhled „Přehled“) a kolidují soubory. | GitHub hlásí konflikt. Týká se `docs/kontroly/lighthouse.json`, `docs/kontroly/web-vysledky.json`, `src/co-se-meni-2027.njk`, `src/img/sprite.svg` a `tools/sprite-gen.mjs` (v hlavní větvi smazaný). Otevřený je i návrh 49, který by nový vzhled zase zrušil. | Nejdřív rozhodnout o návrhu 49, potom hlavní větev přimíchat sem a obě stránky znovu prohlédnout. |
| R-13 | Střední | `test/sdilene/vypisy/` | **Testy nehlídají místa, kde jsou chyby.** 27 scénářů je dobře spočítaných, ale všechny mají čistá data. | Žádný test nemá záporné množství, smíchanou čárku a tečku, stejnou zkratku u dvou druhů, neznámý druh, neoceněnou směnu spolu s limitem, část Transfers ani úvodní řádky. | Ke každé opravě výše přidat test se vstupem z této revize. |
| R-14 | Střední | `docs/zpravy/02-zprava.md`, předpoklad 7 a část „Co se nepodařilo ověřit“ | **Zpráva tvrdí o stablecoinech něco jiného než zákon i nástroj.** Píše, že je neosvobodí „limit ani časový test“ a že výchozí volba je opatrnější. | § 4 odst. 1 písm. zk) žádnou výjimku pro elektronický peněžní token nemá, časový test pro něj platí. Nástroj i `02-zdroje.md` to mají správně. Výchozí volba navíc není vždy opatrnější: ve vlastních scénářích 22 a 23 dává 750 Kč proti 6 750 Kč. | Opravit obě věty ve zprávě. |
| R-15 | Nízká | mobil, lišta dole | Před nahráním souboru lišta ukazuje „úřad uvidí za rok 2026: 89 000 Kč“. Je to číslo z ukázky, ale lišta to neříká. | Snímek obrazovky 375 px hned po otevření. | Přidat slovo „ukázka“. |
| R-16 | Nízká | kontrola dat | Budoucí datum ani nesmyslné množství nevyvolá otázku. | Nákup k 1. 1. 2099 a množství 1e30 se přijmou bez poznámky. | Datum po dnešku dát mezi nerozpoznané. |
| R-17 | Nízká | `src/js/vypisy/jadro.js:113` | Když je v názvu souboru znak `#`, nástroj nepozná stejné transakce ve dvou souborech. | `a.csv` a `b.csv` se stejným obsahem: 2 duplicity ohlášené. `vypis #1.csv` a `vypis #2.csv`: žádná. | Brát název souboru z údaje `soubor`, ne z identifikátoru. |
| R-18 | Nízká | obě stránky, „co nástroj nepozná“ | Zpráva přiznává, že nástroj nerozliší dva tokeny se stejnou zkratkou. Na stránkách to není. | Prohledané texty obou stránek. | Doplnit jednu větu. |
| R-19 | Nízká | `test/e2e/slevy-2027.test.js:37` | Kolísavý test cizí kalkulačky. S tímto krokem nesouvisí, zpráva ho poctivě přiznává. | V mém prvním běhu selhal, při třech opakováních o samotě prošel. | Řešit zvlášť. |
| R-20 | Nízká | obě stránky na mobilu | Stránky jsou velmi dlouhé. Zpráva to přiznává. | Výška 18 987 px (DAC8 zrcadlo) a 21 416 px (Hlídač) při šířce 375 px. | Zvážit kroky nebo víc sbalených částí. |

#### Vstupy k zopakování

Každý blok ulož jako samostatný soubor `.csv` a nahraj ho. Data jsou vymyšlená.

**A – Kraken uložený z českého Excelu (R-01), DAC8 zrcadlo**

```
txid;refid;time;type;subtype;aclass;asset;wallet;amount;fee;balance
L2;R2;10.01.2024 9:15;spend;;currency;EUR;spot / main;-500;7,5;492,5
L3;R2;10.01.2024 9:15;receive;;currency;BTC;spot / main;0,0125;0;0,0125
L4;R3;02.03.2026 17:40;trade;tradespot;currency;BTC;spot / main;-0,005;0;0,0075
L5;R3;02.03.2026 17:40;trade;tradespot;currency;EUR;spot / main;400,25;1,04;891,46
```

**B – prodej poznáš jen podle minusu (R-02), Hlídač; v průvodci přiřaď „Trade“ k nákupu**

```
date,type,asset,quantity,total,currency
2025-02-01,Trade,BTC,1,1000000,CZK
2026-02-01,Trade,BTC,-1,2000000,CZK
```

**C – stejná zkratka u krypta a akcie (R-03), Hlídač; nahraj oba soubory najednou**

```
"txid","refid","time","type","subtype","aclass","asset","wallet","amount","fee","balance"
"a","r1","2020-01-10 09:15:30","trade","","currency","EUR","spot","-500","0","0"
"b","r1","2020-01-10 09:15:30","trade","","currency","DASH","spot","10","0","10"
```

```
Statement,Header,Field Name,Field Value
Trades,Header,DataDiscriminator,Asset Category,Currency,Symbol,Date/Time,Quantity,T. Price,C. Price,Proceeds,Comm/Fee,Basis,Realized P/L,MTM P/L,Code
Trades,Data,Order,Stocks,USD,DASH,"2026-01-15, 10:30:00",10,100,100,-1000,-1,1001,0,0,O
Trades,Data,Order,Stocks,USD,DASH,"2026-06-10, 15:45:12",-10,600,600,6000,-1,-1001,0,0,C
```

**D – neznámý druh (R-04), DAC8 zrcadlo**

```
datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;poplatek;mena_poplatku;hodnota;mena_hodnoty;platforma;poznamka
2025-01-01;nakup;dluhopis;STATNI30;10;70000;CZK;;;;;Banka;
2025-01-01;nakup;krypto;ETH;1;50000;CZK;;;;;A;
2026-02-01;prodej;dluhopis;STATNI30;10;80000;CZK;;;;;Banka;
2026-02-01;prodej;krypto;ETH;1;80000;CZK;;;;;A;
```

**E – směna bez hodnoty (R-05), DAC8 zrcadlo**

```
datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;poplatek;mena_poplatku;hodnota;mena_hodnoty;platforma;poznamka
2025-01-01;nakup;krypto;BTC;2;3000000;CZK;;;;;A;
2026-02-01;prodej;krypto;BTC;0,02;44000;CZK;;;;;A;
2026-03-01;smena;krypto;BTC;1;20;ETH;;;;;A;
```

### Ověřená fakta

Zákony jsem četl na zakonyprolidi.cz (znění od 1. 8. 2026 i znění od 1. 1. 2027), návrh zákona na psp.cz, pokyny na financnisprava.gov.cz.

| Pravidlo nebo číslo | Hodnota v nástroji | Hodnota ve zdroji | Zdroj | Sedí |
|---|---|---|---|---|
| Roční limit, cenné papíry | úhrn příjmů do 100 000 Kč včetně | „nepřesáhne… 100 000 Kč“ | [§ 4 odst. 1 písm. t) zákona o daních z příjmů](https://www.zakonyprolidi.cz/cs/1992-586#p4) | ano |
| Roční limit, krypto | 100 000 Kč, zvlášť, bez elektronických peněžních tokenů | totéž | § 4 odst. 1 písm. zj) | ano |
| Časový test | déle než 3 roky, u obou druhů | „přesáhne-li… dobu 3 let“ | § 4 odst. 1 písm. u) a zk) | ano |
| Pro které krypto osvobození platí | pro každé | jen pro to, které odpovídá rámci MiCA | [KV KDP 625, 29. 4. 2026](https://financnisprava.gov.cz/assets/cs/prilohy/d-placeni-dani/Krypto-29_4_2026.pdf) | **ne (R-06)** |
| Horní limit 40 mil. Kč | jen u krypta | jen u krypta | § 4 odst. 3 | ano |
| První osvobozený den | den po třetím výročí nákupu | lhůta končí ve výroční den a musí se přesáhnout | [§ 605 odst. 2 občanského zákoníku](https://www.zakonyprolidi.cz/cs/2012-89#p605) | ano |
| Den nabytí u akcií | den připsání na účet, stránka na to upozorňuje | den připsání | [Pokyn GFŘ D-59](https://financnisprava.gov.cz/assets/cs/prilohy/d-sprava-dani-a-poplatku/Pokyn_GFR-D-59.pdf) | ano |
| Směna krypto za krypto | zdanitelný prodej, nový nákup | totéž | [Informace GFŘ 2022](https://financnisprava.gov.cz/assets/cs/prilohy/d-seznam-dani/Info_kryptomeny_GFR.pdf) | ano |
| Nákupy krypta před 15. 2. 2025 | do 3 let se počítají | počítají se | KV KDP 625 | ano |
| Vyšší sazba 23 %, hranice 2026 | 1 762 812 Kč | 36 × 48 967 Kč = 1 762 812 Kč | § 16; [nařízení vlády 365/2025 Sb.](https://www.zakonyprolidi.cz/cs/2025-365) | ano |
| Vyšší sazba 23 %, hranice 2027 | 1 859 868 Kč (dopočet) | 36 × 51 663 Kč = 1 859 868 Kč | [nařízení vlády 177/2026 Sb.](https://www.zakonyprolidi.cz/cs/2026-177) | ano |
| Jednotný kurz 2025 | USD 21,84; EUR 24,66; GBP 28,80; CHF 26,33 | stejné | [Pokyn GFŘ-D-75](https://financnisprava.gov.cz/assets/cs/prilohy/d-sprava-dani-a-poplatku/Pokyn_GFR_D-75_podpis.pdf) | ano |
| Denní kurzy ČNB | přiložený soubor | porovnáno 18 036 hodnot za roky 2013, 2018, 2022, 2024, 2025 a 2026, žádný rozdíl | cnb.cz | ano |
| Stav zákona k DAC8 | návrh, zatím neplatí; Sněmovna schválila 18. 12. 2026 | třetí čtení 18. 12. 2026, usnesení č. 418; Senát ani Sbírka zatím ne | [tisk 98](https://www.psp.cz/sqw/historie.sqw?o=10&t=98) | ano |
| Lhůta hlášení | do 30. 4., poprvé 2027 za rok 2026 | totéž | tisk 98, § 15zg a přechodná ustanovení | ano |
| Co burza hlásí | roční součty za každé krypto, bez zisku a nákupních cen | totéž | tisk 98, § 15zf odst. 1 písm. h) | ano, kromě stablecoinů (R-09) |

### Kontrolní příklady

Očekávání jsem počítal sám podle zákona, dřív než jsem se podíval na výsledek nástroje.

| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| Akcie koupené za 60 000 Kč, prodané za 99 999,99 Kč | 0 Kč | 0 Kč | ano |
| Totéž za 100 000,00 Kč | 0 Kč | 0 Kč | ano |
| Totéž za 100 000,01 Kč | 6 000 Kč | 6 000 Kč | ano |
| BTC koupený 29. 2. 2024 za 300 000 Kč, prodaný za 500 000 Kč dne 28. 2. 2027 | 30 000 Kč | 30 000 Kč | ano |
| Totéž dne 1. 3. 2027 | 0 Kč | 0 Kč | ano |
| BTC koupený 15. 5. 2023, prodaný 15. 5. 2026 (výroční den) | 30 000 Kč | 30 000 Kč | ano |
| Totéž dne 16. 5. 2026 | 0 Kč | 0 Kč | ano |
| Akcie v USD, nákup i prodej o víkendu (kurz z pátku), s poplatky | 24 505 Kč | 24 505 Kč | ano |
| Prodej 0,8 BTC ze dvou nákupů, od nejstaršího | 14 925 Kč | 14 925 Kč | ano |
| Totéž průměrnou cenou | 32 925 Kč | 32 925 Kč | ano |
| Krypto koupené za 10 mil., prodané po 3 letech za 50 mil. Kč | 1 200 000 Kč | 1 200 000 Kč | ano |
| Totéž s akciemi | 0 Kč | 0 Kč | ano |
| Směna krypta a pozdější prodej získaného | 13 500 Kč | 13 500 Kč | ano |
| Příjem 100 100 Kč, nákup 90 000 Kč, držba 2 roky | 1 515 Kč | 1 515 Kč | ano |
| Vstup A: Kraken s desetinnou čárkou | 0 Kč | 145 278 Kč | **ne (R-01)** |
| Vstup B: prodej se znaménkem minus | 150 000 Kč | 0 Kč | **ne (R-02)** |
| Vstup C: krypto a akcie DASH | 15 730 Kč | 0 Kč | **ne (R-03)** |
| Vstup D: dluhopis a ETH | 0 Kč | 6 000 Kč | **ne (R-04)** |

### Definice hotovo

| Bod ze zadání | Stav | Jak ověřeno |
|---|---|---|
| Oba nástroje v navigaci, vzhled jako ostatní, odkazy se Zdaním to? oběma směry | splněno | Prohlédnuto v prohlížeči a testem odkazů. Platí pro vzhled na této větvi, hlavní větev má mezitím jiný (R-12). |
| `02-zdroje.md` pokrývá všechny body „Co ověřit“ | splněno | Porovnáno bod po bodu, u každého je odkaz a stav. Chybí závěr z R-06. |
| Šablona a mapování fungují; aspoň 3 formáty, jinak vypsat, kde se hledalo | nesplněno | Formáty jsou jen 2, což zadání s vypsaným hledáním připouští, a to tam je. Šablona a mapování ale u běžných vstupů dávají špatná čísla (R-01, R-02, R-04). |
| Aspoň 15 scénářů s ručně rozepsaným očekáváním | splněno | 27 scénářů, výpočty jsou v komentářích a vychází. Soubor s nerozpoznanými řádky je v `formaty.test.js`. |
| Součty v zrcadle souhlasí se součtem transakcí | splněno | Test prošel, přečteno, co kontroluje. |
| Nerozpoznané řádky se vždy ukážou | nesplněno | Co nástroj odmítne, to ukáže s číslem řádku a důvodem. Neznámý druh a storno se ale jako nerozpoznané neukážou (R-02, R-04). |
| Neodchází žádný síťový požadavek s daty | splněno | Zachycené požadavky po nahrání: jen stažení kurzů z vlastního webu. Do prohlížeče se ukládá jen po kliknutí na Uložit. |
| Všechny testy procházejí, web jde sestavit | splněno | `npm test` 924 z 924, sestavení v pořádku, testy v prohlížeči 219 z 220. Zbylý (Slevy 2027) prošel při třech opakováních (R-19). |
| Použitelné na šířce 375 px | splněno | Stránky nepřetékají ani s nahranými daty. Jsou ale dlouhé (R-20). |

Zásahy mimo úkol: změny mimo oba nástroje (Zdaním to?, „Co se mění 2027“, společné komponenty, kontrolní skripty) s úkolem souvisejí. Pravidla Zdaním to? se jen doplnila, nic se nezměnilo. Nepřibyly žádné nové knihovny ani hesla či klíče. Pokus vložit do souboru škodlivý kód stránka ukázala jen jako text.

### Co se nepodařilo zkontrolovat

- Text směrnice DAC8 v Úředním věstníku EU (eur-lex.europa.eu je z tohoto prostředí nedostupný). Výčet hlášených údajů je ověřený jen z českého návrhu.
- Popis výpisu přímo na stránkách Krakenu (support.kraken.com je nedostupný). Nevím proto jistě, jak Kraken značí peníze na účtu typu „EUR.HOLD“; nástroj je bere jako krypto a ohlásí „chybí ocenění“.
- Skutečné výpisy z Krakenu, Interactive Brokers ani jiných platforem. Zkoušel jsem jen vymyšlené soubory.
- Datum 30. 9. 2027 pro výměnu údajů mezi státy a počet hlasů 104 ze 126 při schválení zákona.
- Stránky Senátu (senat.cz automatické čtení odmítají). Že zákon Senátem neprošel, vím jen z psp.cz.
- Vzhled obou stránek po sloučení s hlavní větví (R-12).

### Co má David vyzkoušet sám

Má smysl až po opravě R-01 až R-04. Soubory nikam neposílej, stačí je nahrát ve svém prohlížeči.

- Nahrát vlastní výpis z Krakenu dvakrát: jednou přímo stažený, podruhé otevřený a uložený v Excelu. Množství i částky musí být stejné.
- Nahrát Activity Statement z Interactive Brokers (CSV, anglicky) a porovnat počet obchodů, data a zisk s vlastním přehledem.
- Nahrát výpis z jiné platformy přes průvodce a zkontrolovat, že prodeje jsou opravdu prodeje a že akcie nejsou označené jako krypto.
- Projít obě stránky na vlastním mobilu a říct, jestli délka stránky vadí.
- Rozhodnout, jestli nový vzhled webu zůstane, nebo se zruší (návrh 49). Teprve potom slučovat tuto větev.

### Doplnění kola 1 (2026-12-25)

Po odeslání revize se povolil přístup k nápovědě Krakenu a k EUR-Lexu, proto jsem se vrátil ke dvěma bodům z části „Co se nepodařilo zkontrolovat“. Verdikt **Nepouštět** se nemění. Přibyl jeden nízký nález, celkem jsou tedy 3 kritické, 3 vysoké, 8 středních a 7 nízkých.

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-21 | Nízká | `src/js/vypisy/formaty.js`, formát Kraken, typ „transfer“ | Každý připsaný „transfer“ bere nástroj jako odměnu, i když jde o eura. Podle nápovědy Krakenu tak ale vypadají i peníze a krypto z obchodů přes jejich OTC přepážku. Špatná daň z toho nevznikne, u pozdějšího prodeje nástroj napíše, že nejde určit. | Řádek `transfer` s 5 000 EUR se načte jako „odměna 5 000 EUR“, řádek `transfer` s 1 BTC jako „odměna 1 BTC“. | Eura a jiné běžné měny z typu „transfer“ vynechat, u krypta se zeptat, odkud přišlo. |

Nápověda Krakenu ([How to interpret Ledger history fields](https://support.kraken.com/articles/360001169383-how-to-interpret-ledger-history-fields), aktualizace 14. 12. 2026) proti nástroji:

| Pravidlo | Nástroj | Nápověda | Sedí |
|---|---|---|---|
| Čas ve výpisu | UTC, převádí na český (31. 12. 2024 23:30 → 1. 1. 2025) | UTC | ano |
| Znaménko množství | minus = odepsáno, plus = připsáno | totéž | ano |
| Poplatek | v aktivu daného řádku, snižuje zůstatek | totéž | ano |
| Nákup tlačítkem Buy Crypto | dvojice „spend“ a „receive“ | totéž | ano |
| Výměna mimo obchodování („adjustment“) | nepočítá a ukáže ji mezi nerozpoznanými | výměna jedné měny za jinou | ano, uživatel o ní ví |

Co dál zůstává neověřené:

- **Text směrnice DAC8.** EUR-Lex je už povolený, ale automatické čtení odmítá (chce ověřit, že jde o člověka). Obejít jsem to nezkoušel.
- **Označení „EUR.HOLD“ a sloupce `refid` a `wallet`.** Nápověda o nich nic neříká. Na `refid` přitom stojí spojování obchodů. Když ve výpisu chybí, nástroj řádky ukáže jako nerozpoznané, takže se nic neztratí mlčky.

## Stav oprav po kole 1 (2026-12-25)

Opravoval jiný model než ten, který krok stavěl (přesný název je v chatu). Text zadání `07-opravy-po-revizi` jsem nenašel v repozitáři ani jinde, kam vidím. Postupoval jsem proto podle nálezů výše a podle pravidel, která pro kolo oprav dává zadání revize: nic nepřepisovat, ke každému ID stav a důkaz. Verdikt **Nepouštět** platí dál, změnit ho může až další kolo revize.

Opraveno je 18 z 21 nálezů (všechny kritické a vysoké). Nesouhlas nemám s žádným. Tři zůstávají, důvod je v tabulce: R-12, R-19 a R-20. Při opravách jsem našel další tři chyby (R-22 až R-24), ty jsou opravené také.

| ID | Stav | Co se změnilo | Jak ověřeno |
|---|---|---|---|
| R-01 | Opraveno | Čárka nebo tečka se maže, jen když odděluje přesné trojice číslic. U Krakenu se desetinná značka pozná ze souboru. Číslo, které jde přečíst dvěma způsoby, nástroj nehádá a řádek ukáže mezi nerozpoznanými. Šablona zvládne množství `0.5` a částku `500000,50` v jednom souboru. | Vstup A nahraný v prohlížeči: 0,005 BTC, příjem 9 716 Kč, daň 0 Kč, stejně jako soubor s tečkami. Testy „R-01“ v `revize-02.test.js` (4) a ve `vypisy.test.js`. |
| R-02 | Opraveno | Když mají řádky jednoho typu plus i minus, průvodce se zeptá, co minus znamená, a bez odpovědi soubor nenačte. Nákup se záporným množstvím je mezi nerozpoznanými. | Vstup B: 1 prodej, zisk 1 000 000 Kč, daň 150 000 Kč. Testy „R-02“ (4 výpočtové, 1 v prohlížeči). |
| R-03 | Opraveno | Zásoba se vede podle dvojice druh a zkratka, i v přehledu, na časové ose a v simulaci. Při shodě se ukazuje „DASH (krypto)“ a „DASH (cenný papír)“. | Vstup C: daň 15 730 Kč s kryptem i bez něj. Testy „R-03“ (4 výpočtové, 1 v Hlídači, 1 v prohlížeči). |
| R-04 | Opraveno | Neznámý nebo prázdný druh je mezi nerozpoznanými. V průvodci není nic předvolené a druh se musí vybrat. Když soubor obsahuje kódy ISIN, průvodce napoví cenné papíry. | Vstup D: dluhopis je mezi nerozpoznanými (2 řádky), ETH za 80 000 Kč se vejde do limitu, daň 0 Kč. Testy „R-04“ (3). |
| R-05 | Opraveno | Dokud chybí ocenění, zrcadlo i Hlídač píšou „Zatím nejde určit, jestli se vejdeš do ročního limitu“. Místo „0 Kč“ je „–“ nebo „hodnotu neznáme“, u zbytku limitu „nejvýš“. | Vstup E: karta „Zatím nejde určit…“, žádné „osvobozené všechny“. Testy „R-05“ (2 výpočtové, 1 v zrcadle, 1 v Hlídači, 1 v prohlížeči). |
| R-06 | Opraveno | Výhrada o nařízení MiCA se štítkem „Nejasné“ a odkazem na zdroj je u výsledku v obou nástrojích i ve Zdaním to?. Text je na jednom místě ve společných pravidlech. Závěr je doplněný do `02-zdroje.md`. | Testy „R-06“ (společná pravidla, zrcadlo, Hlídač) a test ve Zdaním to?. |
| R-07 | Opraveno | Místo „nejméně“ je „zatím 30 000 Kč. Může vyjít víc i míň“. | Testy „R-07“ v obou nástrojích, včetně doplněného nákupu se ztrátou, po kterém daň klesne. |
| R-08 | Opraveno | Průvodce sám najde řádek s názvy sloupců a jde ho změnit. Řádky nad ním se ukážou jako vynechané. | Testy „R-08“ (1 výpočtový, 1 v prohlížeči). |
| R-09 | Opraveno | Výhrada je přímo u řádku se směnou za stablecoin a u jeho tabulky, s odkazem na návrh zákona. Čísla se nemění, protože burza rozhodne sama a předem to nevíme. | Test „R-09“ v zrcadle. |
| R-10 | Opraveno | Krok 3 v zrcadle počítá jen z krypta, stejně jako výstup B. V Hlídači je u částky napsáno, že jde o krypto i cenné papíry. | Test „R-10“. |
| R-11 | Opraveno | Převody akcií z části Transfers jsou mezi nerozpoznanými s radou, jak doplnit nákup. | Test „R-11“. |
| R-12 | Neopraveno, čeká na rozhodnutí | Větev dál nejde sloučit s hlavní větví. Nejdřív musí David rozhodnout o [návrhu 49](https://github.com/frankie851/ceske-kalkulacky/pull/49), který by nový vzhled zrušil. Kdybych hlavní větev přimíchal teď, mohla by se práce dělat dvakrát. | GitHub 25. 12. 2026: [návrh 48](https://github.com/frankie851/ceske-kalkulacky/pull/48) má konflikt, návrh 49 je otevřený. |
| R-13 | Opraveno | Ke každé opravě v kódu je test se vstupem z této revize. Názvy testů začínají ID nálezu. | `test/sdilene/vypisy/revize-02.test.js` a testy obou nástrojů. |
| R-14 | Opraveno | Obě věty ve zprávě jsou opravené: časový test pro stablecoiny platí a výchozí volba není vždy opatrnější. | Porovnáno s § 4 odst. 1 písm. zj) a zk) a se scénáři 22 a 23. |
| R-15 | Opraveno | Spodní lišta u ukázky končí slovem „(ukázka)“. | Testy „R-15“ v obou nástrojích a v prohlížeči. |
| R-16 | Opraveno, jedna část zůstává | Datum po dnešku je mezi nerozpoznanými a nejde zadat ani ručně. Nesmyslně velké množství (1e30) nástroj dál přijme. Hranici „příliš mnoho“ nejde rozumně určit, některých tokenů lidé drží miliony i miliardy kusů. | Test „R-16“. |
| R-17 | Opraveno | Název souboru se bere z údaje `soubor`, znak `#` nevadí. | Test „R-17“. |
| R-18 | Opraveno | Na obou stránkách je v části „co nástroj nepozná“ věta o tokenech se stejnou zkratkou. | Test „R-18“. |
| R-19 | Neopraveno | Test patří kalkulačce Slevy 2027 a s tímto krokem nesouvisí. Řešit zvlášť. | V běhu po opravách prošel. |
| R-20 | Neopraveno, čeká na rozhodnutí | Rozdělení stránek do kroků je změna návrhu, ne oprava chyby. Nejdřív ať David stránky vyzkouší na mobilu a řekne, jestli délka vadí. Opravami se stránky o něco prodloužily. | – |
| R-21 | Opraveno | „Transfer“ s eury a jinými běžnými měnami se vynechá. U krypta nástroj řádek ukáže mezi nerozpoznanými a řekne, že původ z výpisu nejde poznat. | Test „R-21“. |

### Co se našlo při opravách

| ID | Závažnost | Co bylo špatně | Stav |
|---|---|---|---|
| R-22 | Střední | V ručních polích se cena `150.000` přečetla jako 150 Kč a množství `1.250` jako 1,25 kusu. Prázdná cena nákupu se dala přidat, i když má být povinná. | Opraveno. Cena se čte stejně jako v ostatních kalkulačkách webu, tedy 150 000 Kč. U dvojznačného množství nástroj požádá o jasný zápis. Testy „R-22“ (1 výpočtový, 1 v prohlížeči). |
| R-23 | Nízká | Převody akcií mezi účty ze šablony nebo průvodce se nepočítaly a kontrola o nich mlčela. | Opraveno. Kontrola je ukáže v bloku „Našli jsme, ale nepočítáme“ s radou doplnit nákup. Test „R-23“. |
| R-24 | Nízká | Zamčené tlačítko „Použít tohle mapování“ vypadalo jako aktivní. | Opraveno, zamčené tlačítko je vybledlé. Prohlédnuto na šířce 375 px. |

### Změněná očekávání v dřívějších testech

Žádný test se nevypnul ani nesmazal. U šesti se změnil postup nebo očekávaný výsledek, protože hlídaly chování, které revize označila za chybné:

| Test | Změna | Důvod |
|---|---|---|
| `formaty.test.js`: neznámý soubor, povinná pole, číslo „45,000“ | test teď v průvodci vybere druh | R-04, druh už není předvolený |
| `vypisy.test.js`: průvodce mapováním | totéž, navíc se kontroluje, že bez druhu je tlačítko zamčené | R-04 |
| `vypisy.test.js`: prodej bez nákupu | „nejméně 0 Kč“ → „zatím 0 Kč“ a „může vyjít víc i míň“ | R-07 |
| `vypisy.test.js`: směna bez hodnoty | hlavní číslo „0 Kč“ → „–“ | R-05 |

### Výsledky kontrol po opravách

| Kontrola | Výsledek |
|---|---|
| `npm test` (výpočty) | 962 z 962, před opravami jich bylo 924 |
| `npm run build` | v pořádku, 32 souborů |
| Testy v prohlížeči | 225 z 225, před opravami jich bylo 220 |
| Přístupnost, šířka 360 px, chyby v konzoli, cizí požadavky, ukázka bez JavaScriptu | 31 stránek bez chyby |
| Vstupy A až E nahrané v prohlížeči na šířce 375 px | výsledky sedí s výpočty z kola 1, stránka nepřetéká |

Nekontrolovalo se: skutečné výpisy (žádné nemám), rychlost stránek (Lighthouse) a vzhled po sloučení s hlavní větví.

### Na co se zaměřit v kole 2

- Průvodce mapováním na skutečných výpisech. Všechny vstupy jsou dál jen vymyšlené.
- Formulace u stablecoinů a u nařízení MiCA: jestli z nich člověk pochopí, co má udělat.
- Kolo 2 má dělat jiný model než ten, který opravoval, a v nové session.

### Doplnění: rozhodnutí o vzhledu (R-12)

David 25. 12. 2026 rozhodl, že zůstane původní krémový vzhled. Nový vzhled „Přehled“ z hlavní větve odstraní [návrh 49](https://github.com/frankie851/ceske-kalkulacky/pull/49), zatím není sloučený.

Vyzkoušeno nanečisto: po návrhu 49 jde tato větev sloučit s hlavní větví bez konfliktu a výsledek se do posledního souboru shoduje s touto větví. Kontroly v tabulce výše proto platí i pro něj a obě stránky není potřeba převádět do jiného vzhledu.

Stav R-12: rozhodnuto, vyřeší se sloučením návrhu 49. Do té doby GitHub u této větve dál hlásí konflikt.

**Vyřešeno 25. 12. 2026:** návrh 49 je sloučený do hlavní větve (`413e3e1`) a GitHub u této větve konflikt už nehlásí. R-12 je tím uzavřený. Neopravené zůstávají R-19 a R-20.

## Kolo 2 – 2026-12-25
Kontroloval: Claude v nové session, která opravy nedělala (přesný název modelu a effort jsou v chatu) · Větev: `claude/wonderful-faraday-a3ye68` · Commit: `41e2daf`

### Verdikt
**Pustit po opravách**

Opravy z kola 1 fungují: všech pět tehdejších vstupů (A až E) teď dává správný výsledek a žádná oprava nic nerozbila. Daňová pravidla a stav zákona jsem znovu ověřil v úředních zdrojích, sedí. Zbývá jeden vysoký nález v průvodci mapováním: když je ve výpisu směr obchodu (nákup, nebo prodej) v jiném sloupci, než který průvodce sám vybere, všechny řádky se načtou jedním směrem a stránka tvrdí, že je vše v pořádku (daň 0 Kč místo 150 000 Kč). Přednastavené formáty Kraken a Interactive Brokers a vzorová šablona tímhle netrpí.

### Nálezy

Počty: 0 kritických, 1 vysoký, 3 střední, 4 nízké. Vstupy k zopakování jsou pod tabulkou.

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-25 | Vysoká | průvodce mapováním, `src/js/vypisy/formaty.js` (návrh sloupce pro typ) | **Směr obchodu v jiném sloupci se ztratí.** Některé výpisy mají sloupec „Type“ s druhem pokynu (MARKET, LIMIT) a nákup od prodeje odlišují ve sloupci „Side“. Průvodce sám vybere „Type“ a zeptá se, co znamená „MARKET“. Když člověk zvolí Nákup, načtou se jako nákup i všechny prodeje. Je to stejná chyba jako R-02, jen směr není ve znaménku, ale ve slově. | Vstup F v DAC8 zrcadle na šířce 375 px: průvodce předvolí sloupec „Type“, po volbě „MARKET = Nákup“ jde mapování potvrdit bez varování. Stránka hlásí „Všechny řádky se podařilo přečíst. Není co doplňovat.“ a „V roce 2026 jsi krypto neprodával(a)… daň nevzniká“. Správně je prodej za 2 000 000 Kč, zisk 1 000 000 Kč a daň **150 000 Kč**. Když člověk ručně přepne typ na sloupec „Side“, vyjde to správně. Proto vysoká, ne kritická: správná cesta existuje, ale průvodce vede k té špatné. | Jako sloupec typu navrhnout ten, jehož hodnoty jsou slova pro nákup a prodej (buy, sell, nákup, prodej). Když zvolený sloupec typu žádné takové slovo neobsahuje a jiný sloupec ano, upozornit na to a nenechat mapování potvrdit bez výslovné volby. Přidat test se vstupem F. |
| R-26 | Střední | průvodce mapováním | **Výpis bez sloupce s typem nejde načíst.** U některých brokerů je nákup a prodej poznat jen podle znaménka u počtu kusů a sloupec s typem ve výpisu není. Průvodce typ vyžaduje a neporadí, co dělat. Špatný výsledek nevznikne, člověk se jen nedostane dál. | Vstup G v Hlídači: průvodce hlásí „Vyber sloupec pro: Typ transakce.“ a tlačítko zůstane zamčené. Rozložení vstupu G odpovídá tomu, jak si pamatuju export transakcí z Degira; z oficiální dokumentace ověřené ho nemám. | Nabídnout volbu „typ ve výpisu není, nákup a prodej se pozná podle znaménka“. Nebo aspoň poradit, jak si sloupec s typem do souboru doplnit. |
| R-27 | Střední | průvodce mapováním, pole „Protihodnota celkem“ a „Poplatek“ | **Poplatek se může odečíst dvakrát a příjem vyjde nižší.** Průvodce neříká, jestli má být protihodnota před poplatkem, nebo po něm. Burzy mívají sloupec „Celkem“ už po odečtení poplatku. Když ho člověk přiřadí a zároveň přiřadí poplatek, příjem pro roční limit je o poplatek nižší a poplatek se od zisku odečte podruhé. | Vstup H: prodej za 100 400 Kč, poplatek 500 Kč, ve sloupci „Celkem“ 99 900 Kč. Nástroj: příjem 99 900 Kč, vejde se do limitu, daň **0 Kč**. Správně je hrubý příjem 100 400 Kč nad limitem, zisk 49 900 Kč a daň **7 485 Kč**. Mimo hranu limitu jde o malé rozdíly. | K poli napsat „částka před odečtením poplatku“. Když je přiřazená protihodnota i poplatek, zeptat se, jestli je poplatek v částce už započítaný. |
| R-28 | Střední | `src/js/vypisy/formaty.js:91` (čtení druhu) | **Burzovní produkt na krypto se vezme jako krypto.** Druh „Crypto ETP“ nebo „Crypto ETN“ je cenný papír obchodovaný na burze, nástroj ho ale podle slova „crypto“ zařadí mezi kryptoaktiva. Zbytek chyby R-04. | Vstup I: produkt prodaný za 90 000 Kč a ETH prodané za 80 000 Kč. Nástroj je sečte do jednoho limitu a ukáže daň **7 500 Kč**. Každý druh má vlastní limit 100 000 Kč, správně je **0 Kč**. Produkt se navíc objeví v DAC8 zrcadle. | Slova ETP, ETN a ETC brát jako cenný papír, nebo takový druh dát mezi nerozpoznané řádky. Přidat test. |
| R-15 | Nízká | spodní lišta na mobilu | **Slovo „(ukázka)“ je na šířce 375 px uříznuté.** Oprava z kola 1 text doplnila, ale na úzkém displeji je z něj vidět jen „(uk…“. | Snímek DAC8 zrcadla hned po otevření na šířce 375 px: „úřad uvidí za rok 2026 (uk…“ a pod tím 89 000 Kč. | Zkrátit popisek nebo dát slovo „ukázka“ na začátek. |
| R-29 | Nízká | průvodce mapováním, pole „Jedna měna pro celý soubor“ | Pole je volný text. Kdo napíše „korun“ nebo „euro“ místo CZK a EUR, tomu nástroj měnu vezme jako neznámé krypto a z nákupu udělá směnu. Výsledek není tiše špatně, stránka ukáže „Chybí ocenění“, ale člověk nepozná proč. | Měna „korun“: nákup 1 ETH za 50 000 se načte jako „směna 50 000 KORUN za 1 ETH“. Zkratky „Kč“ a „CZK“ fungují. | Nabídnout výběr ze seznamu měn, nebo neznámou měnu odmítnout s vysvětlením. |
| R-19 | Nízká | `test/e2e/slevy-2027.test.js` | Kolísavý test cizí kalkulačky, s tímto krokem nesouvisí. | V mém běhu prošel (225 z 225). | Řešit zvlášť. |
| R-20 | Nízká | obě stránky na mobilu | Stránky jsou dál velmi dlouhé. Čeká na Davidovo rozhodnutí. | Výška 17 874 px (Hlídač) a 18 421 px (DAC8 zrcadlo) při šířce 375 px s nahraným souborem. | Zvážit rozdělení do kroků. |

#### Vstupy k zopakování

Každý blok ulož jako samostatný soubor `.csv` a nahraj ho. Data jsou vymyšlená.

**F – směr obchodu ve sloupci „Side“ (R-25), DAC8 zrcadlo; v průvodci vyber druh kryptoaktiva a u „MARKET“ zvol Nákup**

```
Date,Pair,Asset,Type,Side,Quantity,Total,Currency,Status
2025-02-01 10:00:00,BTC/CZK,BTC,MARKET,BUY,1,1000000,CZK,FILLED
2026-02-01 10:00:00,BTC/CZK,BTC,MARKET,SELL,1,2000000,CZK,FILLED
```

**G – výpis bez sloupce s typem (R-26), Hlídač**

```
Datum,Čas,Produkt,ISIN,Reference,Venue,Počet,Cena,,Hodnota v domácí měně,,Hodnota,,Směnný kurz,Transakční a/nebo poplatky třetích stran,,Celkem,,ID objednávky
15-01-2025,10:30,VANGUARD FTSE ALL-WORLD UCITS ETF,IE00BK5BQT80,XET,XETA,10,100.00,EUR,-25000.00,CZK,-1000.00,EUR,25.0,-50.00,CZK,-25050.00,CZK,abc
10-06-2026,15:45,VANGUARD FTSE ALL-WORLD UCITS ETF,IE00BK5BQT80,XET,XETA,-10,600.00,EUR,150000.00,CZK,6000.00,EUR,25.0,-50.00,CZK,149950.00,CZK,def
```

**H – „Celkem“ po odečtení poplatku (R-27); v průvodci vyber druh kryptoaktiva, ostatní nech, jak je navržené**

```
Datum;Typ;Aktivum;Mnozstvi;Celkem;Mena;Poplatek
2025-01-10;BUY;ETH;1;50000;CZK;0
2026-03-10;SELL;ETH;1;99900;CZK;500
```

**I – druh „Crypto ETP“ (R-28), DAC8 zrcadlo nebo Hlídač**

```
datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;poplatek;mena_poplatku;hodnota;mena_hodnoty;platforma;poznamka
2025-01-01;nakup;Crypto ETP;BTCE;10;70000;CZK;;;;;XTB;
2026-02-01;prodej;Crypto ETP;BTCE;10;90000;CZK;;;;;XTB;
2025-01-01;nakup;krypto;ETH;1;50000;CZK;;;;;A;
2026-02-01;prodej;krypto;ETH;1;80000;CZK;;;;;A;
```

### Ověření oprav z kola 1

„Přehráno“ znamená, že jsem vstup z kola 1 pustil nástrojem vlastním skriptem mimo repozitář a výsledek porovnal s výpočtem z kola 1. „V prohlížeči“ znamená na sestavené stránce při šířce 375 px.

| ID | Stav po kole 2 | Jak ověřeno |
|---|---|---|
| R-01 | Opraveno, potvrzuji | Vstup A přehrán: 0,0125 BTC a 0,005 BTC, příjem 9 716 Kč, daň 0 Kč. Zkoušel jsem i čísla, ze kterých Excel udělá datum, a soubor s tečkami i čárkami: řádky jdou mezi nerozpoznané, nic se nehádá. |
| R-02 | Opraveno, potvrzuji; příbuzná chyba je R-25 | Vstup B přehrán: s odpovědí „minus je prodej“ daň 150 000 Kč, s odpovědí „storno“ je řádek mezi nerozpoznanými. Bez odpovědi nejde mapování potvrdit. |
| R-03 | Opraveno, potvrzuji | Vstup C přehrán: 15 730 Kč s kryptem DASH i bez něj. |
| R-04 | Opraveno, potvrzuji; zbytek je R-28 | Vstup D přehrán: dluhopis mezi nerozpoznanými, daň 0 Kč. V průvodci není druh předvolený. |
| R-05 | Opraveno, potvrzuji | Vstup E v prohlížeči v obou nástrojích: „Zatím nejde určit, jestli se vejdeš do ročního limitu“, „do limitu zbývá nejvýš 56 000 Kč“. |
| R-06 | Opraveno, potvrzuji | Výhrada o nařízení MiCA je na všech třech stránkách (DAC8 zrcadlo, Hlídač, Zdaním to?). Citát jsem dohledal ve zdrojovém dokumentu finanční správy. |
| R-07 | Opraveno, potvrzuji | V prohlížeči: „orientační daň zatím 18 000 Kč… Může vyjít víc i míň“. |
| R-08 | Opraveno, potvrzuji | V prohlížeči: průvodce nabízí výběr řádku s názvy sloupců. |
| R-09 | Opraveno, potvrzuji | Čteno v kódu a v testu; v prohlížeči je volba a vysvětlení u stablecoinů. |
| R-10 | Opraveno, potvrzuji | V prohlížeči se souborem s akciemi i kryptem: zrcadlo 18 000 Kč „Počítáno jen z krypta“, Hlídač 48 000 Kč „Počítáno z krypta i cenných papírů“. Obě čísla jsem přepočítal. |
| R-11, R-21, R-23 | Opraveno, potvrzuji | Čteno v kódu, testy procházejí. Vlastní výpis z Interactive Brokers s opcemi, směnou měn, štěpením akcií a dividendou: nic nezmizelo, vše je buď spočítané, nebo vypsané s důvodem. |
| R-12 | Vyřešeno | Větev jde s hlavní větví sloučit bez konfliktu a výsledek se od této větve neliší. |
| R-13 | Opraveno | 38 nových testů se vstupy z kola 1, očekávané hodnoty jsou rozepsané v komentářích. Pro R-25 až R-28 testy nejsou. |
| R-14 | Opraveno, potvrzuji | Přečteno ve zprávě, sedí se zákonem. |
| R-15 | Opraveno jen zčásti | Viz tabulka nálezů. |
| R-16 | Opraveno, zbytek přijímám | Budoucí datum jde mezi nerozpoznané. Obří množství nástroj přijme; s důvodem, proč hranici nejde určit, souhlasím. |
| R-17, R-18, R-22 | Opraveno, potvrzuji | Čteno v kódu a v textech stránek, testy procházejí. |
| R-19, R-20 | Trvají | Viz tabulka nálezů. |
| R-24 | Opraveno podle stavitele | Vzhled zamčeného tlačítka jsem pohledem nekontroloval. |

### Ověřená fakta

Zdroje jsem si otevřel sám: zákony na zakonyprolidi.cz (znění platné do 31. 12. 2026 i budoucí znění od 1. 1. 2027), pokyny na financnisprava.gov.cz, kurzy na cnb.cz, směrnici na eur-lex.europa.eu. Stránku psp.cz se mi otevřít nepodařilo přímo, četl jsem ji přes pomocný nástroj pro čtení webu.

| Pravidlo nebo číslo | Hodnota v nástroji | Hodnota ve zdroji | Zdroj | Sedí |
|---|---|---|---|---|
| Roční limit, cenné papíry | 100 000 Kč včetně, z příjmů | „úhrn… nepřesáhne… 100000 Kč“ | [§ 4 odst. 1 písm. t) zákona o daních z příjmů](https://www.zakonyprolidi.cz/cs/1992-586#p4) | ano |
| Roční limit, krypto | 100 000 Kč, zvlášť, bez elektronických peněžních tokenů | „kryptoaktiva s výjimkou elektronického peněžního tokenu… 100000 Kč“ | § 4 odst. 1 písm. zj) | ano |
| Časový test | déle než 3 roky | „přesáhne-li doba… dobu 3 let“ | § 4 odst. 1 písm. u) a zk) | ano |
| Strop 40 mil. Kč | jen u krypta | jen příjmy osvobozené podle písm. zk) | § 4 odst. 3 | ano |
| Pravidla pro rok 2027 | stejná jako 2026 | § 4, § 10, § 16 a § 38 jsou v budoucím znění od 1. 1. 2027 slovo od slova stejné | [znění od 1. 1. 2027](https://www.zakonyprolidi.cz/cs/1992-586/zneni-20270101) | ano |
| První osvobozený den | den po třetím výročí | konec doby připadá na den shodný číslem, doba se musí přesáhnout | [§ 605 odst. 2 občanského zákoníku](https://www.zakonyprolidi.cz/cs/2012-89#p605) | ano |
| Zápočet ztráty | jen v rámci druhu, akcie a krypto zvlášť | „Jsou-li výdaje… vyšší než příjem, k rozdílu se nepřihlíží“; každý druh příjmu se posuzuje samostatně | § 10 odst. 4; [Pokyn GFŘ D-59](https://financnisprava.gov.cz/assets/cs/prilohy/d-sprava-dani-a-poplatku/Pokyn_GFR-D-59.pdf), k § 10 odst. 4 | ano |
| Sazba a hranice 23 % pro 2026 | 15 %; 1 762 812 Kč | 46 278 × 1,0581 = 48 967 Kč; × 36 = 1 762 812 Kč | § 16; [nařízení vlády 365/2025 Sb.](https://www.zakonyprolidi.cz/cs/2025-365) | ano |
| Hranice 23 % pro 2027 | 1 859 868 Kč, označeno jako dopočet | 48 900 × 1,0565 = 51 663 Kč; × 36 = 1 859 868 Kč | [nařízení vlády 177/2026 Sb.](https://www.zakonyprolidi.cz/cs/2026-177) | ano |
| Kurz pro přepočet | denní kurz ČNB, nebo jednotný kurz, ne obojí v jednom roce | totéž | § 38 odst. 1 písm. b) a odst. 7 | ano |
| Jednotný kurz 2025 | USD 21,84; EUR 24,66; GBP 28,80; CHF 26,33; CAD 15,61 | stejné; vlastní průměr z konců měsíců dává totéž | [Pokyn GFŘ-D-75](https://financnisprava.gov.cz/assets/cs/prilohy/d-sprava-dani-a-poplatku/Pokyn_GFR_D-75_podpis.pdf); cnb.cz | ano |
| Denní kurzy ČNB | přiložený soubor do 23. 12. 2026 | 8 988 hodnot za roky 2024 až 2026 porovnáno, žádný rozdíl; poslední vyhlášený den je 23. 12. 2026 | [cnb.cz](https://www.cnb.cz/cs/financni-trhy/devizovy-trh/kurzy-devizoveho-trhu/kurzy-devizoveho-trhu/) | ano |
| Pro které krypto osvobození platí | výhrada „Nejasné“ na stránkách | jen kryptoaktiva odpovídající rámci MiCA, GFŘ souhlasí | [KV KDP 625, 29. 4. 2026](https://financnisprava.gov.cz/assets/cs/prilohy/d-placeni-dani/Krypto-29_4_2026.pdf) | ano |
| Stav zákona k DAC8 | návrh, zatím neplatí; Sněmovna schválila 18. 12. 2026, čeká Senát | třetí čtení 18. 12. 2026, usnesení č. 418; u Senátu, prezidenta a Sbírky žádný záznam (stav stránky k 25. 12. 2026). Zákon č. 164/2013 Sb. má poslední znění z 27. 9. 2024 a žádné budoucí. | [sněmovní tisk 98](https://www.psp.cz/sqw/historie.sqw?o=10&t=98); [zákon 164/2013 Sb.](https://www.zakonyprolidi.cz/cs/2013-164) | ano |
| Co burza hlásí | roční součty za každé krypto: nákupy a prodeje za měnu, směny, převody dovnitř a ven; platby a převody na adresy mimo burzy zrcadlo neukazuje a říká to | stejných osm kategorií, body ii) až ix) | [směrnice (EU) 2023/2226](https://eur-lex.europa.eu/legal-content/CS/TXT/?uri=CELEX:32023L2226), čl. 8ad odst. 3 písm. c) | ano |
| Lhůty | burzy do 30. 4. 2027 za rok 2026; výměna mezi státy do 30. 9. 2027 | „do 30. dubna 2027 (jak je uvedeno v návrhu novely)“; „do devíti měsíců po skončení kalendářního roku“ | [finanční správa, DAC8](https://financnisprava.gov.cz/cs/mezinarodni-spoluprace/mezinarodni-zdanovani-prime-dane/dac8-carf/aktualni-informace-k-implementaci-dac8); směrnice, čl. 8ad odst. 6 | ano |

Text směrnice se tentokrát otevřít podařilo, bod z „Co se nepodařilo zkontrolovat“ v kole 1 je tím uzavřený.

### Kontrolní příklady

Jiné než v testech stavitele a než v kole 1. Očekávání jsem počítal ručně podle zákona a kurzů z cnb.cz, potom jsem vstup pustil nástrojem.

| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| Dva prodeje krypta v roce, 60 000 + 40 000 Kč (přesně limit), nákup za 50 000 Kč | 0 Kč | 0 Kč | ano |
| Totéž, druhý prodej 40 000,01 Kč | zisk 50 000,01 Kč, daň 7 500 Kč | 7 500 Kč | ano |
| Kraken: nákup 0,5 BTC za 10 000 EUR 30. 6. 2023 ve 22:30 UTC (u nás už 1. 7.), prodej za 30 000 EUR 1. 7. 2026 v poledne (výroční den) | 30 000 × 24,250 − 10 000 × 23,730 = 490 200 Kč; daň 73 530 Kč | 73 530 Kč | ano |
| Totéž, prodej 1. 7. 2026 ve 22:30 UTC (u nás už 2. 7.) | 0 Kč | 0 Kč | ano |
| Prodej 2 ETH za 160 000 Kč, jeden kus držený přes 3 roky, druhý koupený za 50 000 Kč před 9 měsíci | úhrn 160 000 Kč je nad limitem; zisk 30 000 Kč, daň 4 500 Kč | 4 500 Kč, s poznámkou „Nejasné“ k započtení osvobozeného kusu do limitu | ano |
| Krypto: zisk 50 000 Kč a ztráta 20 000 Kč v jednom roce | 4 500 Kč | 4 500 Kč | ano |
| Totéž a k tomu ztráta 30 000 Kč z akcií | 4 500 Kč (ztráta z akcií zisk z krypta nesníží) | 4 500 Kč | ano |
| Hlídač k 25. 12. 2026: BTC koupený 26. 12. 2023, simulace prodeje za 300 000 Kč, nákup za 100 000 Kč | dnes i 26. 12. daň 30 000 Kč; od 27. 12. daň 0 Kč, úspora 30 000 Kč | stejně, „zbývá 2 dny“ | ano |
| Akcie v USD za rok 2025 jednotným kurzem 21,84: nákup 1 000 USD + 2 USD, prodej 5 500 USD − 2 USD | 120 120 − 21 883,68 − 43,68 = 98 192,64 Kč; daň 14 729 Kč | 14 729 Kč | ano |
| Vstup F: směr obchodu ve sloupci „Side“ | 150 000 Kč | 0 Kč | **ne (R-25)** |
| Vstup H: „Celkem“ po odečtení poplatku | 7 485 Kč | 0 Kč | **ne (R-27)** |
| Vstup I: „Crypto ETP“ a ETH | 0 Kč | 7 500 Kč | **ne (R-28)** |

### Definice hotovo

| Bod ze zadání | Stav | Jak ověřeno |
|---|---|---|
| Oba nástroje v navigaci, vzhled jako ostatní, odkazy se Zdaním to? oběma směry | splněno | Prohlédnuto v prohlížeči, test odkazů prochází. Větev jde sloučit s hlavní větví beze změny vzhledu. |
| `02-zdroje.md` pokrývá všechny body „Co ověřit“ | splněno | Porovnáno bod po bodu, doplněný je i závěr o nařízení MiCA. |
| Šablona a mapování fungují; aspoň 3 formáty, jinak vypsat, kde se hledalo | splněno zčásti | Šablona funguje. Formáty jsou 2 a hledání je vypsané, což zadání připouští. Mapování dává špatný výsledek, když je směr obchodu v jiném sloupci (R-25), a neporadí si s výpisem bez sloupce typu (R-26). |
| Aspoň 15 scénářů s ručně rozepsaným očekáváním | splněno | 27 scénářů a 38 testů k nálezům z kola 1. Výpočty v komentářích jsem namátkou přepočítal. |
| Součty v zrcadle souhlasí se součtem transakcí | splněno | Test prochází. Na vlastním souboru: 600 000 + 40 000 + 120 000 = 760 000 Kč, zrcadlo ukazuje totéž. |
| Nerozpoznané řádky se vždy ukážou | splněno | Neznámý typ, neznámý druh, záporný nákup, budoucí datum, nečitelné číslo i řádky nad hlavičkou jsou vidět s číslem řádku a důvodem. Zkoušeno i na výpisech Kraken a Interactive Brokers s neobvyklými řádky. |
| Neodchází žádný síťový požadavek s daty | splněno | Zachyceno v prohlížeči: při načtení 30 požadavků, všechny na vlastní web. Po nahrání souboru v korunách žádný. U souboru s cizí měnou si stránka podle kódu stáhne jen soubor kurzů z vlastního webu, což hlídá test stavitele. Úložiště prohlížeče a cookies zůstaly prázdné. |
| Všechny testy procházejí, web jde sestavit | splněno | `npm test` 962 z 962, `npm run build` v pořádku, testy v prohlížeči 225 z 225, `npm run kontrola` 31 stránek bez chyby. |
| Použitelné na šířce 375 px | splněno | Stránky nepřetékají (šířka obsahu 375 px i s průvodcem a tabulkami). Jsou dlouhé (R-20) a slovo „ukázka“ v liště je uříznuté (R-15). |

Zásahy mimo úkol: od kola 1 se měnily jen oba nástroje, společný základ pro výpisy, jejich testy, pravidla Zdaním to? (doplněná výhrada o MiCA) a dokumenty kroku 02. Nepřibyly žádné knihovny, hesla ani klíče. Pokus vložit do souboru škodlivý kód stránka ukázala jen jako text. Na každé stránce je „Pravidla ověřena k 25. 12. 2026“ a „Orientační výpočet, ne daňové poradenství“, u nahrávání věta, že se soubory nikam neposílají.

### Co se nepodařilo zkontrolovat

- Stránku psp.cz přímo. Z tohoto prostředí spojení odmítá, obsah jsem četl přes pomocný nástroj pro čtení webu. Znění návrhu zákona (§ 15zf a § 15zg) jsem proto nečetl; výčet hlášených údajů mám ze směrnice a lhůtu 30. 4. 2027 z webu finanční správy.
- Počet hlasů 104 ze 126 při třetím čtení. Stránka tisku ho neuvádí. Na webu se toto číslo nezobrazuje, je jen v datovém souboru.
- Stránky Senátu (senat.cz automatické čtení odmítá). Že Senát o zákonu nejednal, vím z psp.cz.
- Skutečné výpisy z Krakenu, Interactive Brokers ani jiných platforem. Všechny vstupy jsou vymyšlené, včetně vstupů F a G. Jak přesně vypadají exporty konkrétních burz se sloupcem „Side“ nebo bez sloupce typu, jsem z jejich dokumentace neověřoval.
- Zda Kraken ve výpisu uvádí některé výběry a vklady dvakrát (jeden řádek s prázdným `txid`). Nápověda Krakenu o tom mlčí. Nástroj by takový výběr započítal dvakrát mezi převody ven; na daň z prodeje to vliv nemá.

### Co má David vyzkoušet sám

Soubory nikam neposílej, stačí je nahrát ve svém prohlížeči.

- Vlastní výpis z Krakenu: jestli sedí počet obchodů a jestli výběry a vklady nejsou v DAC8 zrcadle dvakrát.
- Activity Statement z Interactive Brokers (CSV, anglicky): počet obchodů, data a zisk proti vlastnímu přehledu.
- Výpis z jiné burzy nebo brokera přes průvodce. Po načtení zkontroluj tři věci: že prodeje jsou vedené jako prodeje, že počet držených kusů odpovídá skutečnosti a že příjem z prodeje je částka před poplatkem.
- Projít obě stránky na vlastním mobilu a rozhodnout, jestli délka stránky vadí (R-20).

## Stav oprav po kole 2 (2026-12-26)

Opravovala session, která krok původně stavěla, na Davidův pokyn. Kolo 2 nekontrolovala. Verdikt **Pustit po opravách** platí dál, změnit ho může až další kolo revize.

Opraveno je 6 z 8 nálezů (vysoký, všechny tři střední a dva nízké). Nesouhlas nemám s žádným. R-19 a R-20 zůstávají ze stejných důvodů jako po kole 1.

| ID | Stav | Co se změnilo | Jak ověřeno |
|---|---|---|---|
| R-25 | Opraveno | Když se jako typ nabízí víc sloupců („Type“ a „Side“), průvodce navrhne ten, jehož hodnotám rozumí. Když člověk přesto zvolí sloupec, se kterým jiný sloupec nesouhlasí ve směru obchodu, průvodce mapování nepustí a řekne, který sloupec vybrat. Pojistka je i ve čtení souboru: takový řádek skončí mezi nerozpoznanými, nikdy se nenačte opačným směrem. | Vstup F v prohlížeči na šířce 375 px: průvodce sám vybere „Side“, daň 150 000 Kč. Po přepnutí na „Type“ a volbě „MARKET = Nákup“ je tlačítko zamčené. Testy „R-25“ (3 výpočtové, 1 v prohlížeči). |
| R-26 | Opraveno | U typu transakce přibyla volba „Sloupec není: plus je nákup, minus prodej“. Nepředvybírá se (sloupec s typem se může jen jmenovat nezvykle a výběry by se načetly jako prodeje), ale průvodce na ni v hlášce ukáže. Řádek s nulovým množstvím je mezi nerozpoznanými. Když jsou všechna množství kladná, průvodce upozorní, že se vše načte jedním směrem. | Vstup G: nákup 10 kusů a prodej 10 kusů, zisk 124 900 Kč, daň 18 735 Kč. Testy „R-26“ (3 výpočtové, 1 v prohlížeči). |
| R-27 | Opraveno | Pole se jmenuje „Protihodnota celkem (… před poplatkem)“. Když je přiřazená protihodnota i poplatek a ve výpisu nějaký poplatek je, průvodce se zeptá, jestli je v částce už započítaný, a bez odpovědi mapování nepustí. Po odpovědi „ano“ se částka vrátí na hodnotu před poplatkem (u prodeje se o poplatek zvýší, u nákupu sníží). Ve vzorové šabloně se neptá, tam je protihodnota před poplatkem podle návodu. | Vstup H: s odpovědí „ano“ příjem 100 400 Kč, zisk 49 900 Kč, daň 7 485 Kč; s odpovědí „ne“ 99 900 Kč a daň 0 Kč. Testy „R-27“ (5 výpočtových, 1 v prohlížeči). |
| R-28 | Opraveno | Druh se slovem ETP, ETN nebo „exchange traded“ je cenný papír, i když obsahuje „crypto“. Samotné „ETC“ se neodhaduje (může to být burzovní produkt i Ethereum Classic), takový řádek je mezi nerozpoznanými. Tím zůstává v platnosti i rozhodnutí z kola 1 (test R-04). | Vstup I: produkt má vlastní limit, daň 0 Kč, v DAC8 zrcadle není. Testy „R-28“ (2 výpočtové, 1 v prohlížeči). |
| R-29 | Opraveno | Měna pro celý soubor rozumí i slovům (korun, Kč, euro, dolary). Co není kód ani známé slovo, průvodce odmítne s radou napsat CZK, EUR nebo USD. Když je zadaný kód krypta (například USDT), průvodce upozorní, že ho bere jako kryptoaktivum. | „korun“: nákup 1 ETH za 50 000 Kč místo směny bez ocenění. Testy „R-29“ (1 výpočtový, 1 v prohlížeči). |
| R-15 | Opraveno | Slovo „ukázka“ je na začátku popisku („ukázka: úřad uvidí za 2026“), takže se na úzkém displeji neořízne. | Test v prohlížeči na šířce 375 px měří, že se slovo vejde do lišty. |
| R-19 | Neopraveno | Test patří kalkulačce Slevy 2027 a s tímto krokem nesouvisí. | V bězích po opravách prošel. |
| R-20 | Neopraveno, čeká na rozhodnutí | Délka stránek je rozhodnutí o návrhu, ne chyba. Průvodce je po opravách delší nejvýš o jednu otázku. | – |

### Změněná očekávání v dřívějších testech

Žádný test se nevypnul ani nesmazal. U tří se změnilo očekávání, všechna kvůli R-15:

| Test | Změna | Důvod |
|---|---|---|
| `dac8.test.js`: R-15 | „úřad uvidí za rok 2026 (ukázka)“ → „ukázka: úřad uvidí za 2026“ | slovo „ukázka“ muselo na začátek, popisek je proto i kratší |
| `hlidac.test.js`: R-15 | popisek má „ukázka:“ na začátku místo „(ukázka)“ na konci | totéž |
| `vypisy.test.js`: R-15 | totéž, navíc se měří, že je slovo na šířce 375 px celé vidět | totéž |

### Výsledky kontrol po opravách

| Kontrola | Výsledek |
|---|---|
| `npm test` (výpočty) | 976 z 976, před opravami jich bylo 962 |
| `npm run build` | v pořádku, 32 souborů |
| Testy v prohlížeči (s adresou `/ceske-kalkulacky/`) | 229 z 229, před opravami jich bylo 225 |
| Přístupnost, šířka 360 px, chyby v konzoli, cizí požadavky, ukázka bez JavaScriptu | 31 stránek bez chyby |
| Průvodce mapováním na šířce 375 px se vstupy F a G | prohlédnuto na snímcích, stránka nepřetéká |

Nekontrolovalo se: skutečné výpisy (žádné nemám) a rychlost stránek (Lighthouse) po opravách.

### Na co se zaměřit v dalším kole

- Pojistka proti opačnému směru (R-25) hledá sloupec, jehož všechny hodnoty znamenají nákup nebo prodej. Na skutečném výpisu může narazit na sloupec s poznámkami typu „Bought…“ a „Sold…“; pokud se zvoleným typem souhlasí, nic se neděje, ale stojí to za vyzkoušení.
- Otázka na poplatek (R-27) se ptá jednou pro celý soubor. Výpis, kde je poplatek v částce započítaný jen u některých řádků, správně načíst nejde.
- Čtení podle znaménka (R-26) umí jen nákup a prodej. Vklady, výběry a dividendy ve výpisu bez sloupce typu se načtou jako nákup nebo prodej; průvodce to u volby říká.

## Druhé opravy kola 2 a jejich spojení (2026-12-26)

Nálezy kola 2 opravovaly souběžně dvě session, aniž o sobě věděly. Předchozí část popisuje první opravu (`3144913`). Tahle část popisuje druhou a hlavně výsledek po spojení. **Platí stav popsaný tady.** Kde se obě části liší, je rozdíl v tabulce „Co se spojením změnilo“.

Text zadání `07-opravy-po-revizi` jsem ani tentokrát neměl, postup je stejný jako po kole 1. Verdikt **Pustit po opravách** platí dál, změnit ho může až další kolo revize.

### Co se spojením změnilo

Obě verze jsem pustil na stejných 17 vstupů. Každá měla díru, kterou druhá zavírala, proto jsem je spojil a nezahodil ani jednu.

| Vstup | První oprava | Druhá oprava | Po spojení |
|---|---|---|---|
| „Side“ zapsaný písmeny B a S, „MARKET = Nákup“ | pustí, prodej se načte jako nákup, daň 0 Kč místo 150 000 Kč | chce potvrdit, že jsou v souboru jen nákupy | jako druhá |
| „Type“ i „Side“ mají slova, ale odporují si | nepustí | pustí, daň 0 Kč místo 150 000 Kč | nepustí bez výslovné volby |
| Výpis bez typu, samé plus | upozorní, ale pustí | nepustí | chce potvrdit, že jsou v souboru jen nákupy |
| Výpis bez typu, minus jen u částky | pustí, daň 0 Kč místo 150 000 Kč | umí číst podle částky | jako druhá |
| Druh „Crypto trust“ nebo „Crypto tracker“ | krypto, daň 7 500 Kč | mezi nerozpoznanými | jako druhá |
| „korun“ nebo „euro“ ve sloupci s měnou | neznámé krypto | CZK a EUR | jako druhá |

Z první opravy je převzatá i pojistka, že se sporný řádek bez potvrzení nenačte, a upozornění, když je měnou souboru krypto. Měna celého souboru se teď vybírá ze seznamu, psát ji nejde. „dolar“ se neodhaduje, dolarů je víc druhů. Popisek v liště je kratší, aby se vešel celý.

### Stav nálezů

Opraveno je 6 z 8 nálezů (vysoký, všechny střední a dva nízké). Nesouhlas nemám s žádným. Zůstávají R-19 a R-20, důvod je v tabulce. Při opravách jsem našel další tři věci (R-30 až R-32). Dvě jsou opravené, třetí je kolísavý test cizí kalkulačky.

| ID | Stav | Co se změnilo | Jak ověřeno |
|---|---|---|---|
| R-25 | Opraveno | Jako typ průvodce navrhne sloupec, ve kterém jsou slova pro nákup a prodej, i když má neznámý název. Když člověk zvolí sloupec bez nich a jiný sloupec je má, nebo když si dva sloupce ve směru odporují, tlačítko zůstane zamčené, dokud nevybere, který platí. Totéž u souboru, kde by podle ručně určených hodnot byly jen nákupy, nebo jen prodeje: průvodce chce potvrzení. | Vstup F v prohlížeči: navržený je sloupec „Side“, zisk 1 000 000 Kč, daň 150 000 Kč. Po přepnutí na „Type“ a volbě „MARKET = Nákup“ nejde mapování bez další volby použít. Testy „R-25“ (9 výpočtových, 1 v prohlížeči). |
| R-26 | Opraveno | V poli „Typ transakce“ jde zvolit „Není, podle znaménka množství“ nebo „Není, podle znaménka částky“. Když ve zvoleném sloupci žádné minus není, průvodce to řekne a chce potvrdit, že jsou v souboru jen nákupy (u částky jen prodeje). Řádek s nulou nebo s rozporem mezi množstvím a částkou je mezi nerozpoznanými. | Vstup G v Hlídači: 2 transakce, prodáno za 150 000 Kč. Z obou znamének vychází stejná daň 18 735 Kč. Testy „R-26“ (5 výpočtových, 2 v prohlížeči). |
| R-27 | Opraveno | Pole se jmenuje „Protihodnota celkem (částka před odečtením poplatku)“. Když je přiřazená částka i poplatek, průvodce se zeptá, jestli je poplatek v částce už započítaný, a ukáže příklad ze souboru. U odpovědi Ano si částku před poplatkem dopočítá. Poplatek v jiné měně z částky neodděluje a řádek ukáže mezi nerozpoznanými. Význam sloupce je doplněný i u vzorové šablony. | Vstup H: příjem 100 400 Kč, zisk 49 900 Kč, daň 7 485 Kč. Testy „R-27“ (10 výpočtových, 1 v prohlížeči). |
| R-28 | Opraveno | ETP a ETN jsou cenný papír. Za krypto se bere jen druh, ve kterém kromě krypta nic dalšího není. „Crypto trust“, „Crypto tracker“, „Tokenized stock“ a podobné jsou mezi nerozpoznanými s radou, co do sloupce napsat. ETC zůstává mezi nerozpoznanými, protože je to i zkratka kryptoměny Ethereum Classic. | Vstup I: produkt i ETH mají vlastní limit, daň 0 Kč, v DAC8 zrcadle je jen ETH za 80 000 Kč. Testy „R-28“ (4 výpočtové, 1 v prohlížeči). |
| R-15 | Opraveno | Lišta u ukázky začíná slovem „Ukázka“ a popisek je kratší: „Ukázka: úřad uvidí“ a „Ukázka: do osvobození“. | Změřeno na šířkách 360, 375, 390 a 412 px, vejde se celý. Na 320 px se v Hlídači uřízne konec, slovo „Ukázka“ je vidět. Test v prohlížeči to hlídá na 360 a 375 px. |
| R-29 | Opraveno | Jedna měna pro celý soubor se vybírá ze seznamu. Slova „korun“ a „euro“ ve sloupci s měnou se čtou jako CZK a EUR. Nejasná měna („dolar“, „libra“, „zł“) je mezi nerozpoznanými s radou napsat zkratku. | Testy „R-29“ (3 výpočtové, 1 v prohlížeči). |
| R-19 | Neopraveno | Kolísavý test patří kalkulačce Slevy 2027 a s tímto krokem nesouvisí. Řešit zvlášť. | V běhu po spojení jednou neprošel (vypršelo čekání 30 s), samostatně prošel 11 z 11. Sestavené soubory té stránky jsou před opravami a po nich stejné na bajt. |
| R-20 | Neopraveno, čeká na rozhodnutí | Rozdělení stránek do kroků je změna návrhu. Rozhodnout má David, až stránky vyzkouší na mobilu. | – |

### Co se našlo při opravách

| ID | Závažnost | Co bylo špatně | Stav |
|---|---|---|---|
| R-30 | Střední | Sloupec s delším názvem, třeba „Transakční a/nebo poplatky třetích stran“ ze vstupu G, průvodce nenavrhl jako poplatek a neřekl to. Kdo si toho nevšiml, měl výpočet bez poplatků. | Opraveno. Stačí, když je v názvu slovo poplatek nebo fee. „Celkem včetně poplatků“, „Měna poplatku“ ani „Fee rate“ se za poplatek neberou. Test „R-27: sloupec s poplatkem…“. |
| R-31 | Nízká | Test „tentýž soubor podruhé se nenačte“ občas neprošel, i když stránka fungovala. Pomocná funkce testu čekala na hlášku, která tam zbyla z prvního nahrání. | Opraveno, funkce starou hlášku před nahráním smaže. |
| R-32 | Nízká | Testy kalkulačky Mám EET? (`test/e2e/mam-eet.test.js`) občas neprojdou, když je počítač zatížený. Jde o stejný druh kolísání jako R-19. | Neopraveno, s tímto krokem nesouvisí. Sestavené soubory té stránky jsou před opravami a po nich stejné na bajt a samostatně test prošel 19 z 19. |

### Změněná očekávání v dřívějších testech

Z testů, které v projektu byly před kolem 2, se žádný nevypnul ani nesmazal. Upravily se čtyři:

| Test | Změna | Důvod |
|---|---|---|
| `dac8.test.js`: R-15 | „úřad uvidí za rok 2026 (ukázka)“ → „Ukázka: úřad uvidí“ | R-15, slovo má být na začátku |
| `hlidac.test.js`: R-15 | „(ukázka)“ na konci → „Ukázka:“ na začátku | R-15 |
| `vypisy.test.js`: R-15 | totéž, navíc se měří, že se popisek na 360 a 375 px vejde celý | R-15 |
| `vypisy.test.js`: průvodce mapováním | měna se vybírá ze seznamu, dřív se psala | R-29 |

Vedle toho se změnila pomocná funkce `nahraj` ve `vypisy.test.js` (R-31).

Testy první opravy (`test/sdilene/vypisy/revize-02-kolo2.test.js`, 14 testů) zůstaly všechny, výpočty v nich se nezměnily. Upravené jsou texty hlášek a tři očekávání: u samých plus se čeká potvrzení místo upozornění, neznámá měna radí vybrat ze seznamu a slovo „dolary“ se z testu vypustilo. Její čtyři testy v prohlížeči používaly stejné vstupy F až I, proto jsou sloučené s testy druhé opravy.

### Výsledky kontrol po opravách

| Kontrola | Výsledek |
|---|---|
| `npm test` (výpočty) | 993 z 993, před opravami jich bylo 962 |
| `npm run build` | v pořádku, 32 souborů |
| Testy v prohlížeči | 230 z 231, před opravami jich bylo 225. Neprošel jeden test Slevy 2027 (R-19), samostatně hned potom prošel celý soubor, 11 z 11 |
| Přístupnost, šířka 360 px, chyby v konzoli, cizí požadavky, ukázka bez JavaScriptu | 31 stránek bez chyby |
| Vstupy F až I nahrané v prohlížeči na šířce 375 px | výsledky sedí s výpočty z kola 2, stránka nepřetéká |
| Vstupy A až E z kola 1 znovu | výsledky stejné jako po kole 1 |

Nekontrolovalo se: skutečné výpisy (žádné nemám) a rychlost stránek (Lighthouse). Jestli přesně takhle vypadají výpisy konkrétních brokerů bez sloupce s typem, jsem z jejich dokumentace neověřoval.

### Na co se zaměřit v kole 3

- Otázka na poplatek: jestli jí člověk porozumí a odpoví správně. Špatná odpověď posune příjem i zisk o výši poplatku.
- Výpis, ve kterém jsou vedle obchodů i vklady a výběry a směr je jen u obchodů. Vklady a výběry pak nemají typ a skončí mezi nerozpoznanými.
- Kolo 3 má dělat jiný model než ty, které opravovaly, a v nové session. Opravovaly dva modely, takže kolo 3 potřebuje třetí (názvy jsou v chatu).

## Kolo 3 – 2026-12-28
Kontroloval: Claude v nové session, která opravy nedělala, jiný model než oba opravující, effort high (přesný název modelu je v chatu) · Větev: `claude/wonderful-faraday-a3ye68` · Commit: `94901c5`

### Verdikt
**Pustit po opravách**

Daňová pravidla, sazby, limity, kurzy i stav zákona k DAC8 sedí s úředními zdroji. Opravy z kol 1 a 2 fungují a všechny testy procházejí. Průvodce importem ale pořád umí z běžně vypadajícího souboru udělat špatnou daň a přitom hlásit, že je vše v pořádku: zrušený pokyn počítá jako prodej (150 000 Kč z obchodu, který neproběhl), odkoupení podílových listů čte jako nákup (0 Kč místo 150 000 Kč) a tvrdí „Všechny řádky se podařilo přečíst“, i když druhý soubor vůbec není načtený.

Tyhle tři věci by šly zařadit i mezi kritické. Dal jsem je mezi vysoké, protože výsledek je špatný jen u některých souborů a přednastavené formáty Kraken a Interactive Brokers těmito slovy ani sloupci netrpí. **Zveřejnit až po jejich opravě.**

### Nálezy

Počty: 0 kritických, 4 vysoké, 4 střední, 3 nízké. Vstupy k zopakování jsou pod tabulkou.

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-33 | Vysoká | průvodce mapováním a vzorová šablona, `src/js/vypisy/formaty.js` (`prevedMapovanim`) | **Zrušený pokyn se počítá jako uskutečněný obchod.** Sloupec se stavem (Status, State, Stav) nástroj vůbec nečte a neupozorní na něj. Výpisy typu „historie pokynů“ obsahují i zrušené pokyny. | Vstup J v DAC8 zrcadle na šířce 375 px: „Všechny řádky se podařilo přečíst. Není co doplňovat.“, příjem 2 000 000 Kč a daň **150 000 Kč**. Nic se neprodalo, správně je **0 Kč**. Totéž se stavem „Zrušeno“. Opačně: zrušený nákup z roku 2022 se vezme jako nejstarší a skutečný prodej pak vyjde osvobozený (0 Kč místo 150 000 Kč). Když je ve výpisu „Amount“ (zadáno) i „Filled“ (provedeno), průvodce vezme „Amount“, takže i pokyn s provedeným množstvím 0 se započítá celý. | Sloupec se stavem rozpoznat. Zrušené a zamítnuté řádky dát mezi vynechané s důvodem, u neznámých hodnot se zeptat. „Filled“ a „Executed“ upřednostnit před „Amount“. Přidat testy. |
| R-34 | Vysoká | `src/js/vypisy/formaty.js`, `TYPY_PODLE_SLOV` | **„Odkoupení“ se čte jako nákup.** Je to běžné slovo pro zpětný prodej podílových listů fondu. Nástroj v něm najde „koup“. Stejně dopadnou „Zpětné odkoupení“, „Odkoupeno“, „Buyback“, „Cancel Buy“ a „Nákup - storno“. | Vstup K v Hlídači: průvodce sám nastaví „Odkoupení = Nákup“, po potvrzení „vše přečteno“, 2 000 držených kusů a daň **0 Kč**. Správně je prodej za 2 000 000 Kč, zisk 1 000 000 Kč a daň **150 000 Kč**. Soubor se sloupci jako ve vzorové šabloně se takhle načte **rovnou, bez jediné otázky**. Na mobilu je volba „co slovo znamená“ až úplně dole pod všemi poli pro sloupce. | „Odkoup“ a „odkup“ přiřadit k prodeji dřív, než se hledá „koup“. U slov storno, cancel a zrušení nic nenavrhovat a zeptat se. Přidat testy. |
| R-35 | Vysoká | kontrola a výsledek obou stránek, `src/js/vypisy/vystup-import.js` (`kontrolaHtml`) | **„Všechny řádky se podařilo přečíst“, i když jeden soubor načtený není.** Když jeden soubor čeká v průvodci, výsledek se spočítá bez něj a nikde u výsledku to nestojí. | Vstup L (dva soubory najednou): zelená hláška „Všechny řádky se podařilo přečíst. Není co doplňovat.“, DAC8 zrcadlo „za rok 2026 nic k hlášení“, daň 0 Kč, Hlídač „Letos jsme v nahraných datech nenašli žádný prodej“. Prodej za 2 000 000 Kč leží v nepotvrzeném souboru. Že není načtený, stojí jen u jeho názvu. Oznámení nahoře přitom začíná slovem „Načteno“. | Dokud nějaký soubor čeká, neukazovat zelenou hlášku a k výsledku i do spodní lišty napsat „bez souboru X“. Oznámení upravit na „1 soubor čeká na určení sloupců“. Přidat test. |
| R-36 | Vysoká | průvodce mapováním, návrh sloupce s měnou | **Celková částka dostane měnu ceny za kus.** Když má výpis „Price Currency“ i „Total Currency“, průvodce vezme částku „Total“ a k ní měnu z „Price Currency“. | Vstup M v Hlídači: částky v korunách se načtou jako dolary, „vše přečteno“, „Letos prodáno za 1 299 830 Kč“ a daň **19 705 Kč**. Správně je příjem 62 000 Kč, vejde se do limitu a daň **0 Kč**. Správná cesta existuje (vybrat „Total Currency“). Trading 212 s „Currency (Total)“ je v pořádku. | Měnu vybírat k tomu sloupci, ze kterého se bere částka. Když je ve výpisu víc sloupců s měnou a nejde to poznat, nepředvybrat a zeptat se. |
| R-37 | Střední | `src/js/vypisy/transakce.js` (`normalizujKod`) | **Britské pence se berou jako libry, částky jsou stokrát větší.** „GBp“ (pence) se po převodu na velká písmena změní na „GBP“. | Sloupce `Date,Type,Symbol,Quantity,Price,Currency`, nákup 1 000 ks po 70 GBp, prodej po 80 GBp: nástroj ukáže příjem 2 244 720 Kč a daň 21 950 Kč. Správně asi 22 000 Kč, pod limitem, daň 0 Kč. Zápis „GBX“ dopadne dobře („chybí ocenění“). | „GBp“ a „GBX“ buď dělit stem, nebo dát mezi nerozpoznané s vysvětlením. |
| R-38 | Střední | průvodce mapováním, návrh poplatku | **Sloupec „Currency conversion fee“ se jako poplatek nenavrhne**, protože má v názvu „currency“. Otázka, jestli je poplatek v částce, pak vůbec nepadne. Zbytek chyb R-27 a R-30. | Vstup N (rozložení připomíná Trading 212, je vymyšlené): prodej s částkou 99 900 Kč po odečtení poplatku 200 Kč. Nástroj: vejde se do limitu, daň **0 Kč**. Hrubý příjem 100 100 Kč je nad limitem, daň **7 485 Kč**. Jinde než u hranice limitu je dopad malý. | Sloupec s „fee“ a měnu poplatku rozlišovat podle celého názvu („Currency (…fee)“ je měna, „…conversion fee“ je poplatek). |
| R-39 | Střední | průvodce mapováním, návrh množství | **„Amount“ (peníze) má přednost před „Shares“ (kusy).** | Sloupce `Date,Type,Symbol,Shares,Price,Amount,Currency`, nákup 10 ks po 100 EUR (Amount 1000), prodej po 600 EUR (Amount 6000): množství se navrhne „Amount“, z 10 kusů je 1 000 a daň vyjde 1 801 200 Kč. Nesmysl je vidět a nástroj hlásí chybějící nákup, proto jen střední. | „Shares“, „Units“, „Počet“ upřednostnit před „Amount“ a „Částka“. |
| R-40 | Střední | `src/js/vypisy/kurzy-data.js`, `kurzy.js` | **Konec roku se přepočítá starým kurzem a nic to neřekne.** Kurzy končí 23. 12. 2026 a neaktualizují se samy. Obchod z 29. až 31. 12. dostane kurz z 23. 12., od 3. 1. 2027 kurz chybí úplně. Přitom právě tehdy budou lidé výpisy za rok 2026 nahrávat. | Přepočet pro 29. 12., 31. 12. a 2. 1. vrací kurz z 23. 12.; pro 4. 1. 2027 nic. | Před zveřejněním a znovu začátkem ledna spustit `node tools/vypisy/aktualizuj-kurzy.mjs`, lépe automaticky (web už podobné automaty má). Když je kurz starší kvůli konci dat, napsat to. |
| R-19 | Nízká | `test/e2e/slevy-2027.test.js` | Kolísavý test cizí kalkulačky, s tímto krokem nesouvisí. | V mém běhu prošel. | **Vyřešeno 28. 12. 2026**, viz pod tabulkou. |
| R-20 | Nízká | obě stránky na mobilu | Stránky jsou dál velmi dlouhé. Čeká na Davidovo rozhodnutí. | Výška 19 594 px (DAC8 zrcadlo) a 22 742 px (Hlídač) při šířce 375 px. | Zvážit rozdělení do kroků. |
| R-32 | Nízká | `test/e2e/mam-eet.test.js` | Kolísavý test cizí kalkulačky (našli ho opravující), s tímto krokem nesouvisí. | V mém běhu prošel. | **Vyřešeno 28. 12. 2026**, viz pod tabulkou. |

**Vyřešeno 28. 12. 2026: R-19 a R-32.** Opravil je [návrh 51](https://github.com/frankie851/ceske-kalkulacky/pull/51), který je sloučený do hlavní větve (`7cc99c1`). Oba měly stejnou příčinu: web po každém kroku plynule roluje a testovací prohlížeč si nejdřív změří polohu tlačítka a teprve pak klikne. Na zatíženém počítači se stránka mezitím posunula a klik dopadl vedle. Testy teď rolují skokem a nový test `test/e2e/pomocnik.test.js` to hlídá. Stránky kalkulaček se neměnily.

Pod zátěží prošly před opravou Slevy 2027 ve 4 z 10 běhů a Mám EET? v 0 ze 14, po opravě oba soubory 50krát z 50. Do této větve se oprava dostane až spojením s hlavní větví. Neopravený z těchto tří nízkých nálezů zůstává R-20.

#### Vstupy k zopakování

Každý blok ulož jako samostatný soubor `.csv`. Data jsou vymyšlená.

**J – zrušený prodej (R-33), DAC8 zrcadlo; v průvodci vyber kryptoaktiva**

```
Date,Asset,Type,Quantity,Total,Currency,Status
2025-02-01,BTC,BUY,1,1000000,CZK,FILLED
2026-02-01,BTC,SELL,1,2000000,CZK,CANCELED
```

**K – odkoupení (R-34), Hlídač; v průvodci vyber cenné papíry**

```
Datum;Typ;Aktivum;Množství;Celkem;Měna
10.01.2025;Nákup;FOND1;1000;1000000;CZK
10.06.2026;Odkoupení;FOND1;1000;2000000;CZK
```

**L – dva soubory najednou (R-35), kterákoli stránka**

```
datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;poplatek;mena_poplatku;hodnota;mena_hodnoty;platforma;poznamka
2025-02-01;nakup;krypto;BTC;1;1000000;CZK;;;;;A;
```

```
Kdy;Co;Mince;Kolik;Utrzeno
2026-02-01;Prodej;BTC;1;2000000
```

**M – dvě měny (R-36), Hlídač; v průvodci vyber cenné papíry**

```
Date,Type,Symbol,Quantity,Price,Price Currency,Total,Total Currency
2025-01-10,Buy,AAPL,10,200,USD,48000,CZK
2026-06-10,Sell,AAPL,10,300,USD,62000,CZK
```

**N – poplatek za směnu měny (R-38), Hlídač; v průvodci vyber cenné papíry**

```
Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Total,Currency (Total),Currency conversion fee,Currency (Currency conversion fee)
Market buy,2025-01-10 14:30:00,US0378331005,AAPL,Apple,10,200.00,USD,50000.00,CZK,75.00,CZK
Market sell,2026-06-10 15:30:00,US0378331005,AAPL,Apple,10,600.00,USD,99900.00,CZK,200.00,CZK
```

### Ověření oprav z kola 2

Vstupy A až I z kol 1 a 2 jsem přehrál vlastním skriptem mimo repozitář: všechny dávají správný výsledek. Šest sporných vstupů z tabulky „Co se spojením změnilo“ se chová tak, jak tabulka popisuje.

| ID | Stav po kole 3 | Jak ověřeno |
|---|---|---|
| R-25 | Opraveno, potvrzuji | Vstup F: navržený je sloupec „Side“, daň 150 000 Kč. Po přepnutí na „Type“ nejde mapování použít. |
| R-26 | Opraveno, potvrzuji | Vstup G: daň 18 735 Kč. Samé plus chce potvrzení, znaménko u částky funguje. |
| R-27 | Opraveno, potvrzuji; zbytek je R-38 | Vstup H: 7 485 Kč. Otázka na poplatek s příkladem ze souboru je na 375 px srozumitelná. |
| R-28 | Opraveno, potvrzuji | Vstup I: daň 0 Kč. „Crypto trust“ a „Crypto tracker“ jsou mezi nerozpoznanými. |
| R-29, R-30 | Opraveno, potvrzuji | Měna se vybírá ze seznamu, „korun“ a „euro“ se čtou správně, dlouhý název sloupce s poplatkem se navrhne. |
| R-15 | Opraveno, potvrzuji | Snímek obou stránek na 375 px: „Ukázka: úřad uvidí“ a „Ukázka: do osvobození“ jsou celé. |
| R-24 | Opraveno, potvrzuji | Na snímku průvodce je zamčené tlačítko vybledlé. |
| R-31 | Opraveno | Testy v prohlížeči prošly všechny. |
| R-19, R-20, R-32 | Trvají | Viz tabulka nálezů. |

### Ověřená fakta

Zdroje jsem si stáhl sám: zákony ze zakonyprolidi.cz, pokyny z financnisprava.gov.cz, kurzy z cnb.cz, směrnici z eur-lex.europa.eu, stav návrhu z psp.cz (přes pomocný nástroj pro čtení webu).

| Pravidlo nebo číslo | Hodnota v nástroji | Hodnota ve zdroji | Zdroj | Sedí |
|---|---|---|---|---|
| Roční limit, cenné papíry | 100 000 Kč včetně, z příjmů | „úhrn… nepřesáhne… 100000 Kč“ | [§ 4 odst. 1 písm. t) zákona o daních z příjmů](https://www.zakonyprolidi.cz/cs/1992-586#p4) | ano |
| Roční limit, krypto | 100 000 Kč zvlášť, bez elektronických peněžních tokenů | totéž | § 4 odst. 1 písm. zj) | ano |
| Časový test | déle než 3 roky | „přesáhne-li… dobu 3 let“ | § 4 odst. 1 písm. u) a zk) | ano |
| Strop 40 mil. Kč | jen krypto po časovém testu | totéž | § 4 odst. 3 | ano |
| Rok 2027 | stejná pravidla | § 4, § 10, § 16 a § 38 jsou v budoucím znění slovo od slova stejné | [znění od 1. 1. 2027](https://www.zakonyprolidi.cz/cs/1992-586/zneni-20270101) | ano |
| První osvobozený den | den po třetím výročí | doba končí ve výroční den a musí se přesáhnout | [§ 605 odst. 2 občanského zákoníku](https://www.zakonyprolidi.cz/cs/2012-89#p605) | ano |
| Sazba, hranice 23 % pro 2026 | 15 %; 1 762 812 Kč | 46 278 × 1,0581 = 48 967; × 36 = 1 762 812 | § 16; [nařízení vlády 365/2025 Sb.](https://www.zakonyprolidi.cz/cs/2025-365) | ano |
| Hranice 23 % pro 2027 | 1 859 868 Kč (dopočet) | 48 900 × 1,0565 = 51 663; × 36 = 1 859 868 | [nařízení vlády 177/2026 Sb.](https://www.zakonyprolidi.cz/cs/2026-177) | ano |
| Kurz pro přepočet | denní, nebo jednotný, ne obojí v jednom roce | totéž | § 38 odst. 1 písm. b) a odst. 7 | ano |
| Jednotný kurz 2025 | USD 21,84; EUR 24,66; GBP 28,80; CHF 26,33; CAD 15,61 | stejné | [Pokyn GFŘ-D-75](https://financnisprava.gov.cz/assets/cs/prilohy/d-sprava-dani-a-poplatku/Pokyn_GFR_D-75_podpis.pdf) | ano |
| Denní kurzy ČNB | přiložený soubor | 11 988 hodnot za roky 2023 až 2026 porovnáno, žádný rozdíl; končí 23. 12. 2026 (viz R-40) | [cnb.cz](https://www.cnb.cz/cs/financni-trhy/devizovy-trh/kurzy-devizoveho-trhu/kurzy-devizoveho-trhu/) | ano |
| Pro které krypto osvobození platí | výhrada o MiCA se štítkem „Nejasné“ | jen kryptoaktiva odpovídající rámci MiCA, GFŘ souhlasí | [KV KDP 04/26, 29. 4. 2026](https://financnisprava.gov.cz/assets/cs/prilohy/d-placeni-dani/Krypto-29_4_2026.pdf) | ano |
| Stav zákona k DAC8 | návrh, neplatí; Sněmovna schválila 18. 12. 2026 | stav k 28. 12.: třetí čtení 18. 12., usnesení č. 418; Senát, prezident ani Sbírka bez záznamu | [sněmovní tisk 98](https://www.psp.cz/sqw/historie.sqw?o=10&t=98) | ano |
| Co burza hlásí | osm kategorií ročních součtů, šest z nich zrcadlo ukazuje | stejných osm, body ii) až ix) | [směrnice (EU) 2023/2226](https://eur-lex.europa.eu/legal-content/CS/TXT/?uri=CELEX:32023L2226), čl. 8ad odst. 3 písm. c) | ano |
| Lhůta hlášení | do 30. 4. 2027 za rok 2026 | totéž (podle návrhu) | [finanční správa, DAC8](https://financnisprava.gov.cz/cs/mezinarodni-spoluprace/mezinarodni-zdanovani-prime-dane/dac8-carf/aktualni-informace-k-implementaci-dac8) | ano |

### Kontrolní příklady

Jiné než v testech stavitele a v předchozích kolech. Očekávání jsem počítal ručně podle zákona.

| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| 4 ETH za 8 000 EUR (sobota 15. 3. 2025, kurz 25,015), prodej za 12 000 EUR (sobota po svátku 9. 5. 2026, kurz 24,305), poplatky 20 a 30 EUR | zisk 90 310,55 Kč, daň 13 547 Kč | 13 547 Kč | ano |
| Totéž v roce 2025 jednotným kurzem 24,66 | zisk 97 407 Kč, daň 14 611 Kč | 14 611 Kč | ano |
| Akcie prodané přesně za 100 000 Kč, poplatek 500 Kč | 0 Kč | 0 Kč | ano |
| Totéž za 100 000,50 Kč | 7 425 Kč | 7 425 Kč | ano |
| Dva nákupy BTC (2022 a 2025), prodej 1,5 BTC v 11/2026, od nejstaršího | 0 Kč | 0 Kč | ano |
| Totéž průměrnou cenou | 60 000 Kč | 60 000 Kč | ano |
| Nákup 31. 12. 2023, prodej 31. 12. 2026 (výroční den) | 30 000 Kč | 30 000 Kč | ano |
| Totéž 1. 1. 2027 | 0 Kč | 0 Kč | ano |
| Ztráta 150 000 Kč z krypta a zisk 80 000 Kč z akcií | 12 000 Kč | 12 000 Kč | ano |
| Směna BTC za ETH v hodnotě 1,8 mil. Kč, pak prodej ETH za 2,1 mil. Kč | zisk 1 100 000 Kč, daň 165 000 Kč | 165 000 Kč | ano |
| Vstup J: zrušený prodej | 0 Kč | 150 000 Kč | **ne (R-33)** |
| Vstup K: odkoupení | 150 000 Kč | 0 Kč | **ne (R-34)** |
| Vstup M: dvě měny | 0 Kč | 19 705 Kč | **ne (R-36)** |
| Vstup N: poplatek za směnu měny | 7 485 Kč | 0 Kč | **ne (R-38)** |

### Definice hotovo

| Bod ze zadání | Stav | Jak ověřeno |
|---|---|---|
| Oba nástroje v navigaci, vzhled jako ostatní, odkazy se Zdaním to? oběma směry | splněno | Testy odkazů v prohlížeči, snímky stránek. Sloučení s hlavní větví nanečisto proběhlo bez konfliktu. |
| `02-zdroje.md` pokrývá všechny body „Co ověřit“ | splněno | Potvrzeno v kole 2, od té doby jen doplněná poznámka o směrnici. |
| Šablona a mapování fungují; aspoň 3 formáty, jinak vypsat, kde se hledalo | splněno zčásti | Formáty jsou 2 a hledání je vypsané, což zadání připouští. Mapování má chyby R-33, R-34, R-36 až R-39. |
| Aspoň 15 scénářů s ručně rozepsaným očekáváním | splněno | 27 scénářů a testy k nálezům. Pro R-33 až R-40 testy nejsou. |
| Součty v zrcadle souhlasí se součtem transakcí | splněno | Test prochází. |
| Nerozpoznané řádky se vždy ukážou | splněno | Co nástroj odmítne, to ukáže. Chybná hláška u nenačteného souboru je R-35. |
| Neodchází žádný síťový požadavek s daty | splněno | Zachyceno v prohlížeči: po nahrání jen stažení souboru kurzů z vlastního webu, úložiště i cookies prázdné. V kódu nástrojů jiné volání není. |
| Všechny testy procházejí, web jde sestavit | splněno | `npm test` 993 z 993, `npm run build` v pořádku, testy v prohlížeči 231 z 231, `npm run kontrola` 31 stránek bez chyby (spuštěno v kopii mimo repozitář). |
| Použitelné na šířce 375 px | splněno | Stránky s běžnými daty nepřetékají. Jsou dlouhé (R-20). |

Zásahy mimo úkol: od kola 2 se měnil jen import výpisů, oba nástroje, jejich testy a dokumenty kroku 02. Nepřibyly žádné knihovny, hesla ani klíče. Škodlivý kód vložený do souboru se nespustil. Na stránkách je datum ověření, věta „ne daňové poradenství“ i věta, že se soubory nikam neposílají.

### Co se nepodařilo zkontrolovat

- Skutečné výpisy z žádné burzy ani brokera. Všechny vstupy jsou vymyšlené, rozložení sloupců u J, M a N taky.
- Které konkrétní burzy mají ve výpisu zrušené pokyny s nenulovým množstvím (R-33). Našel jsem jen neoficiální popisy, že historie pokynů Binance zrušené pokyny obsahuje.
- Jak Interactive Brokers zapisuje zrušený obchod. Na vymyšleném řádku s kódem „Ca“ ho nástroj spočítá jako prodej; web ibkrguides.com se z tohoto prostředí neotevřel.
- Jestli Trading 212 uvádí „Total“ po odečtení poplatku (R-38).
- Znění českého návrhu zákona (§ 15zf a § 15zg) a stránky Senátu.
- Rychlost stránek (Lighthouse).

### Co má David vyzkoušet sám

Soubory nikam neposílej, stačí je nahrát ve svém prohlížeči.

- Vlastní výpis z Krakenu a Activity Statement z Interactive Brokers: sedí počet obchodů, data a zisk?
- Výpis z jiné burzy přes průvodce. Po načtení zkontroluj čtyři věci: že v něm nejsou zrušené pokyny, že prodeje jsou vedené jako prodeje, že počet držených kusů odpovídá skutečnosti a že měna je ta, ve které je částka.
- Projít obě stránky na vlastním mobilu a rozhodnout, jestli délka stránky vadí (R-20).
- Po zveřejnění začátkem ledna zkontrolovat, že jsou doplněné kurzy do 31. 12. 2026 (R-40).

## Stav oprav po kole 3 (2026-12-28)

Opravovala session, která opravovala i kola 1 a 2, na Davidův pokyn „Opravit nálezy“. Kolo 3 nekontrolovala. Verdikt **Pustit po opravách** platí dál, změnit ho může až další kolo revize.

Opravené jsou všechny čtyři vysoké a všechny čtyři střední nálezy. Nesouhlas nemám s žádným. R-19 a R-32 vyřešil [návrh 51](https://github.com/frankie851/ceske-kalkulacky/pull/51) a jeho oprava je teď i v této větvi. Otevřený zůstává jen R-20 (délka stránek na mobilu), o něm má rozhodnout David.

| ID | Stav | Co se změnilo | Jak ověřeno |
|---|---|---|---|
| R-33 | Opraveno | Průvodce pozná sloupec se stavem (i když se jmenuje nezvykle) a u každé hodnoty ukáže, jestli se obchod počítá. Zrušené, zamítnuté a prošlé pokyny jsou mezi vynechanými s důvodem. U „Pending“, „Partially filled“ nebo prázdného pole se nehádá, bez odpovědi je tlačítko zamčené. Místo zadaného množství se bere provedené („Filled“), nula znamená, že se pokyn neprovedl. Když částka patří k celému pokynu, ale provedla se část, je řádek mezi nerozpoznanými. Slovo „zrušeno“ nebo „storno“ v jiném sloupci řádek taky zastaví. Platí to i pro vzorovou šablonu. | Vstup J: 0 Kč. Zrušený nákup z roku 2022: 150 000 Kč. Testy „R-33“ (9 výpočtových, 1 v prohlížeči). |
| R-34 | Opraveno | Odkoupení, zpětné odkoupení a odkup jsou prodej. U slov storno, zrušení, cancel, reversed, „Buyback“, „Buy to cover“, „Short sell“ a „Vykoupení“ průvodce nic nenavrhne a zeptá se. „Buyback“ jsem mezi prodeje nedal, jak revize navrhovala: ve výpisu může znamenat i nákup zpět. | Vstup K: 150 000 Kč, nic nezbývá. Totéž v šabloně bez průvodce. Testy „R-34“ (2 výpočtové, 1 v prohlížeči). |
| R-35 | Opraveno | Dokud nějaký soubor čeká, zelená hláška se neukáže. Místo ní je blok „Soubor ještě není načtený“ se jménem souboru. Totéž stojí u výsledku, v daňové části, ve spodní liště („Bez 1 souboru:“) i v hlasovém oznámení. „Načteno“ počítá jen načtené soubory. | Vstup L na obou stránkách, šířka 375 px. Po odebrání souboru upozornění zmizí. Testy „R-35“ (1 výpočtový, 1 v prohlížeči). |
| R-36 | Opraveno | Měna se hledá k tomu sloupci, ze kterého se bere částka. Když je sloupců s měnou víc, měny v nich se liší a z názvu to nejde poznat, nic se nepředvybere a průvodce se zeptá. Zeptá se i tehdy, když množství × cena nevychází jako částka, a ukáže příklad ze souboru. | Vstup M: příjem 62 000 Kč, daň 0 Kč. Testy „R-36“ (5 výpočtových, 1 v prohlížeči). |
| R-37 | Opraveno | „GBp“, „GBX“ a „pence“ se dělí stem a jsou v librách. Průvodce to řekne. U poplatku bez vlastní měny se zeptá, jestli je v pencích, nebo v librách. Stejně se čtou jihoafrické centy (ZAc) a izraelské agory (ILA). | 1 000 ks po 80 pencích = 800 GBP, daň 0 Kč. Testy „R-37“ (2 výpočtové). |
| R-38 | Opraveno | „Currency conversion fee“ je poplatek, „Currency (Currency conversion fee)“ jeho měna. Otázka, jestli je poplatek v částce, tak padne. Když je ve výpisu sloupců s poplatky víc, průvodce na ostatní upozorní (počítat umí jeden). | Vstup N s odpovědí „ano“: 7 485 Kč. Testy „R-38“ (2 výpočtové). |
| R-39 | Opraveno | Shares, Units, Počet a Quantity mají přednost před Amount, Volume a Objem. Když názvy nestačí, rozhodne, co s cenou vychází jako množství a co jako částka. | Vstup z nálezu: 10 kusů, příjem 6 000 EUR. Testy „R-39“ (2 výpočtové). |
| R-40 | Opraveno, kurzy je potřeba v lednu doplnit | Když je obchod po konci přiložených kurzů a mezi tím byl pracovní den, stránka ukáže blok „Kurz z dřívějšího dne“ a zelenou hlášku ne. Přibyl automat `.github/workflows/aktualizace-kurzu.yml`: každé pondělí stáhne kurzy ČNB, pustí testy a otevře návrh ke sloučení. Sám nic nesloučí a začne běžet, až bude tahle větev v hlavní. Skript na kurzy zvládne i první dny ledna, kdy nový rok ještě žádný kurz nemá. | ČNB má 28. 12. 2026 poslední kurz z 23. 12., nové zatím nejsou. Testy „R-40“ (2 výpočtové). Testy kroku prošly i se zkušebními kurzy do 4. 1. 2027. Samotný automat neběžel, na GitHubu ho jde pustit až z hlavní větve. |
| R-20 | Neopraveno, čeká na rozhodnutí | Průvodce je po opravách delší o sekci se stavem a nejvýš o jednu otázku na měnu. | – |

### Co se našlo při opravách

| ID | Závažnost | Co bylo špatně | Stav |
|---|---|---|---|
| R-41 | Vysoká | Když měl výpis dva sloupce se stejným názvem (třeba dvakrát „Currency“), druhý nešel v průvodci vybrat ani přečíst. Částka tak mohla dostat měnu ceny za kus stejně jako u R-36. | Opraveno. Druhý se jmenuje „Currency (2)“. Sloupec s měnou bez názvu hned vedle částky se jmenuje podle ní, třeba „Celkem – měna“. |
| R-42 | Střední | Test č. 15 (jednotný kurz za rok, pro který ještě není) by začal padat, jakmile by přiložené kurzy sahaly do 31. 12. 2026. Lednové doplnění kurzů by se tím zastavilo. | Opraveno. Test má vlastní konec kurzů, co ověřuje, se nezměnilo. |
| R-43 | Střední, neověřeno | Výpis Interactive Brokers označuje zrušené obchody nejspíš kódem „Ca“ ve sloupci Code. Nástroj je počítal. Význam kódu znám jen z paměti, stránka brokera s vysvětlivkami z této session nešla otevřít. | Takový řádek se nepočítá a je mezi nerozpoznanými s vysvětlením, takže se neztratí. |

### Změněná očekávání v dřívějších testech

Žádný test se nevypnul ani nesmazal. Vstup testu č. 15 ve `scenare.test.js` má pevný konec kurzů (R-42), očekávaný výsledek je stejný. Pomocná funkce `nahraj` ve `vypisy.test.js` čeká i na nové oznámení „čeká na určení sloupců“ (R-35).

### Spojení s hlavní větví

V hlavní větvi mezitím přibyl krok 01 (Co se mi mění v roce 2027, Dohodář 2027). Je spojený do této větve, aby šla sloučit. Kolidovaly dva pomocné soubory pro testy a kontroly (`test/e2e/pomocnik.mjs`, `tools/kontroly/lighthouse.mjs`), v obou zůstaly obě úpravy.

### Výsledky kontrol po opravách

| Kontrola | Výsledek |
|---|---|
| `npm test` (výpočty, už i s krokem 01) | 1097 z 1097. Z toho krok 02: 166, před opravami 141 |
| `npm run build` | v pořádku, 34 souborů |
| Testy v prohlížeči (celý web) | 253 z 253, nové jsou 4 |
| Přístupnost, šířka 360 px, chyby v konzoli, cizí požadavky, ukázka bez JavaScriptu | 33 stránek bez chyby |
| Vstupy J až N | všechny daně sedí s ručním výpočtem z kola 3 |
| Vstupy A až E z kola 1 znovu v prohlížeči | výsledky stejné jako dřív |
| 6 000 náhodných souborů se stavem, provedeným množstvím, více měnami a pencemi | žádný řádek se neztratil, žádný zrušený se nezapočítal. U 4 237 souborů se průvodce na nic neptal a všechny částky v nich vyšly správně, u zbytku se zeptal |
| 4 000 náhodných souborů se směrem ve více sloupcích (pojistka z kola 2) | žádný řádek se neztratil |
| Průvodce a kontrola na šířce 375 px | prohlédnuto na snímcích, stránka nepřetéká |

Nekontrolovalo se: skutečné výpisy (žádné nemám), rychlost stránek (Lighthouse) a běh nového automatu.

### Souběžná druhá oprava

Stejně jako po kole 2 opravovaly nálezy kola 3 dvě session zároveň, aniž o sobě věděly: ta, která psala tento oddíl, a session, která krok původně stavěla. Druhá oprava se na GitHub nedostala, protože ta první už na větvi byla.

- **Platí zveřejněná oprava popsaná výše.** Druhá verze kódu se nepoužila. Míchat dvě různá řešení téhož v jednom souboru by přineslo víc rizika než užitku.
- **Druhá oprava posloužila jako nezávislá kontrola.** Její vstupy (J, K, M, N, pence, „Shares“ vedle „Amount“, zadané a provedené množství) prošly zveřejněným kódem se stejným výsledkem, jaký měla ručně spočítaný: daně 0, 150 000, 0, 7 485 a 0 Kč, u „Shares“ množství 10.
- **Z druhé opravy přibylo jen:** zápis nových pravidel do `docs/zdroje/02-zdroje.md` (setiny měny, stav pokynu, kód „Ca“, kurz po konci dat, automat na kurzy) a měření rychlosti: Lighthouse na obou stránkách dává výkon 99, přístupnost 100, doporučené postupy 100, SEO 100.
- **Význam kódu „Ca“ (R-43)** vyhledávač potvrdil: v příručce Interactive Brokers je to zrušený obchod. Samotná stránka se neotevřela ani tentokrát.
- **V čem se obě řešení lišila** a co může kolo 4 zvážit: druhá oprava brala „Redemption“ a „Buyback“ jako prodej (zveřejněná se u nich ptá, což je opatrnější) a pence přepočítávala jen u cenných papírů (u krypta může být „GBX“ kód mince).

Po spojení: `npm test` 1097 z 1097, sestavení v pořádku (34 souborů).

### Na co se zaměřit v kole 4

- Sekce „Co znamenají hodnoty ve sloupci…“: jestli jí člověk porozumí a jestli se neukáže u sloupce, který stav pokynu není.
- Otázka na měnu (R-36) porovnává množství × cena s částkou a snese rozdíl 5 % a k tomu poplatek. U drobných obchodů s vysokým poplatkem nebo u dluhopisů s cenou v procentech může padnout zbytečně, stačí ji potvrdit.
- Částečně provedené pokyny: výpis, kde má každý pokyn částku za celek, skončí v otázce na měnu, ne mezi nerozpoznanými.
- Automat na kurzy: po sloučení ho jednou pustit ručně a začátkem ledna zkontrolovat, že kurzy končí 31. 12. 2026.
- Kolo 4 má dělat jiný model než ten, který opravoval, a v nové session (názvy jsou v chatu).

## Kolo 4 – 2026-12-28
Kontroloval: Claude v nové session, která opravy nedělala, effort high (přesný název modelu je v chatu) · Větev: `claude/wonderful-faraday-a3ye68` · Commit: `9a572da`

### Verdikt
**Pustit**

Všech osm nálezů z kola 3 je na svých vstupech opravených, daně vychází stejně jako ruční výpočet a všechny testy procházejí. Kritickou ani vysokou chybu jsem nenašel. Nejvážnější zbývající věci jsou tři střední: simulace prodeje neupozorní na nenačtený soubor, u dvou sloupců s měnou stejného názvu nic nezachytí špatnou volbu a v některých vymyšlených zápisech se zrušený obchod započítá. U výpisu z jiné burzy než Kraken a Interactive Brokers si proto člověk musí výsledek průvodce zkontrolovat.

### Nálezy

Počty: 0 kritických, 0 vysokých, 4 střední, 3 nízké. Vstupy k zopakování jsou pod tabulkou.

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-35 (zbytek, dřív vysoká) | Střední | Hlídač, karta „Co když prodám?“ | **Simulace o nenačteném souboru neví a neřekne to.** Nahoře u výsledku, ve spodní liště a u ročního limitu upozornění je, v simulaci ne. | Vstup O: simulace prodeje 0,02 BTC za 2 000 000 Kč/kus píše „před prodejem 0 Kč, po něm 40 000 Kč. Do limitu se vejdeš, proto je prodej osvobozený celý“ a daň 0 Kč. V nenačteném souboru je letošní prodej za 100 000 Kč, takže správně je daň **3 000 Kč**. | Totéž upozornění dát i do karty simulace. Přidat test. |
| R-41 (zbytek) | Střední | průvodce mapováním, volba sloupce s měnou | **Dva sloupce „Currency“: kdo vybere ten první, dostane špatnou daň bez dalšího upozornění.** Nástroj správně nic nepředvybere a zeptá se. Po volbě už ale nezkontroluje, že množství × cena s částkou nesedí, ačkoli u jiných výpisů to dělá. Druhý sloupec se jmenuje „Currency (2)“, což vypadá jako kopie. | Vstup P: volba „Currency“ → daň **19 705 Kč** a žádná hláška. Volba „Currency (2)“ → 0 Kč (správně). Příčina: `otazkaNaMenu` v `src/js/vypisy/formaty.js` otázku schválně přeskočí, když si uživatel jeden ze dvou sloupců vybral sám. | Kontrolu množství × cena nechat i po ruční volbě. U názvů sloupců v nabídce ukázat příklad hodnoty („Currency (2) – CZK“). |
| R-45 | Střední | průvodce mapováním, rozpoznání zrušených obchodů | **Zrušený obchod se v některých zápisech započítá.** (a) Zrušení je poznat jen z data ve sloupci „Canceled At“. (b) Typ je „Failed buy“, „Declined purchase“ nebo „Pending buy“: nástroj navrhne „Nákup“. Neznám konkrétní burzu, která to tak zapisuje, proto jen střední. | Vstup Q: zrušený prodej → daň **150 000 Kč**, správně 0 Kč. Vstup R: nepovedený nákup z roku 2022 se vezme jako nejstarší → daň **0 Kč**, správně 150 000 Kč. U R je v průvodci vidět „‚Failed buy‘ znamená: Nákup“, u Q nic. | U slov failed, declined, pending nic nenavrhovat a zeptat se. Neprázdný sloupec „Canceled…“ / „Zrušeno…“ s datem brát jako důvod k otázce. Přidat testy. |
| R-44 | Střední | `src/_data/zmeny2027.json` a `src/nastroje/co-se-mi-meni-2027/rules.json` | **Stav zákona k DAC8 je po spojení s hlavní větví na webu na dvou místech.** Zadání chtělo jedno. Dnes si obě místa neodporují, ale až bude hlasovat Senát, snadno se opraví jen jedno. Vzniklo to spojením, ne opravami. Průvodce z kroku 01 navíc u DAC8 neodkazuje na DAC8 zrcadlo, ale na Zdaním to?. | DAC8 zrcadlo čte `zmeny2027.json` (ověřeno 25. 12.), „Co se mi mění v roce 2027“ má vlastní záznam s `"id": "dac8"`. | Při nejbližší úpravě nechat oba číst jeden záznam. Do té doby při každé změně stavu upravit obě místa. |
| R-46 | Nízká | obě stránky, spodní lišta na mobilu | Popisek se na šířce 375 px uřízne: „Bez 1 souboru: do dalšího …“. | Snímek obrazovky po nahrání vstupu O. | Zkrátit popisek. |
| R-47 | Nízká | průvodce mapováním, české názvy sloupců | Sloupec „Celkem měny“ nástroj nepozná jako měnu („měny“ místo „měna“) a předvybere „Měna ceny“. Potom se správně zeptá a tlačítko zamkne; kdo ale odpoví „Ano, je“, dostane 19 705 Kč místo 0 Kč. | Vstup S. | Rozpoznávat i tvar „měny“. |
| R-20 | Nízká | obě stránky na mobilu | Stránky jsou dál velmi dlouhé. Čeká na Davidovo rozhodnutí. | Výška 18 770 px (DAC8 zrcadlo) a 22 410 px (Hlídač) při šířce 375 px. | Zvážit rozdělení do kroků. |

#### Vstupy k zopakování

Každý blok ulož jako samostatný soubor `.csv`. Data jsou vymyšlená.

**O – simulace s nenačteným souborem (R-35), Hlídač; nahraj oba najednou, v simulaci zadej 0,02 kusu a cenu 2 000 000**

```
datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;poplatek;mena_poplatku;hodnota;mena_hodnoty;platforma;poznamka
2025-02-01;nakup;krypto;BTC;1;1000000;CZK;;;;;A;
```

```
Kdy;Co;Mince;Kolik;Utrzeno
2026-02-01;Prodej;BTC;0,05;100000
```

**P – dva sloupce „Currency“ (R-41), Hlídač; cenné papíry, měna = „Currency“**

```
Date,Type,Symbol,Quantity,Price,Currency,Total,Currency
2025-01-10,Buy,AAPL,10,200,USD,48000,CZK
2026-06-10,Sell,AAPL,10,300,USD,62000,CZK
```

**Q – zrušení jen datem (R-45), kryptoaktiva**

```
Date,Type,Asset,Quantity,Total,Currency,Canceled At
2025-02-01,BUY,BTC,1,1000000,CZK,
2026-02-01,SELL,BTC,1,2000000,CZK,2026-02-01 12:00
```

**R – nepovedený nákup (R-45), kryptoaktiva**

```
Date,Type,Asset,Quantity,Total,Currency
2022-01-10,Failed buy,BTC,1,100000,CZK
2025-02-01,Buy,BTC,1,1000000,CZK
2026-02-01,Sell,BTC,1,2000000,CZK
```

**S – „Celkem měny“ (R-47), cenné papíry**

```
Datum;Typ;Aktivum;Množství;Cena;Měna ceny;Celkem;Celkem měny
10.01.2025;Nákup;AAPL;10;200;USD;48000;CZK
10.06.2026;Prodej;AAPL;10;300;USD;62000;CZK
```

### Ověření oprav z kola 3

| ID | Stav po kole 4 | Jak ověřeno |
|---|---|---|
| R-33 | Opraveno, potvrzuji | Vstup J: 0 Kč. Stavy „cancelled“, „Failure“, „Ano“ a „1“ u stornovaných se nezapočítají; u „Deleted“, „Revoked“ a „Killed“ se průvodce zeptá. Platí i pro vzorovou šablonu. Jiné zápisy zrušení viz R-45. |
| R-34 | Opraveno, potvrzuji | Vstup K: 150 000 Kč. „Redemption“, „Buyback“, „Storno“, „Cancel Buy“ nic nenavrhnou a průvodce se zeptá. |
| R-35 | Opraveno zčásti | Vstup L na obou stránkách: zelená hláška není, upozornění je u výsledku, v daňové části, u limitu a v liště. Chybí v simulaci. |
| R-36 | Opraveno, potvrzuji | Vstup M: 0 Kč. Zkoušel jsem i pence s librami a rozložení podobné Trading 212. |
| R-37 | Opraveno, potvrzuji | 1 000 ks po 80 pencích = 800 GBP, daň 0 Kč, i ve vzorové šabloně. |
| R-38 | Opraveno, potvrzuji | Vstup N s odpovědí „ano“: 7 485 Kč. Bez odpovědi je tlačítko zamčené. |
| R-39 | Opraveno, potvrzuji | „Shares“ vedle „Amount“: množství 10. |
| R-40 | Opraveno, potvrzuji | Obchod z 24. 12. ukáže „Kurz z dřívějšího dne“. Skript automatu stáhl kurzy z ČNB (beze změny, do 23. 12.). Po doplnění zkušebních kurzů do 31. 12. i do 4. 1. 2027 prošlo všech 1097 testů. Samotný automat na GitHubu neběžel. |
| R-41 | Opraveno zčásti | Sloupec jde vybrat a nic se nepředvybere. Zbytek je v tabulce nálezů. |
| R-42 | Opraveno, potvrzuji | Testy se zkušebními kurzy, viz R-40. |
| R-43 | Opraveno, potvrzuji | Řádek s kódem „Ca“ se nepočítá a je vidět s vysvětlením. Že „Ca“ znamená zrušený obchod, potvrzuje vyhledávač (příručka IBKR); stránku samu jsem neotevřel. Původní obchod se počítá dál, dokud ho uživatel ze souboru nesmaže, a hláška to říká. |
| R-19, R-32 | Vyřešeno, potvrzuji | Testy v prohlížeči prošly všechny (253 z 253). |

### Ověřená fakta

Zdroje jsem si stáhl sám (zakonyprolidi.cz, financnisprava.gov.cz, cnb.cz, psp.cz). Daňová pravidla se od kola 3 neměnila.

| Pravidlo nebo číslo | Hodnota v nástroji | Hodnota ve zdroji | Zdroj | Sedí |
|---|---|---|---|---|
| Roční limit, cenné papíry | úhrn příjmů do 100 000 Kč včetně | „úhrn… nepřesáhne… 100000 Kč“ | [§ 4 odst. 1 písm. t) ZDP](https://www.zakonyprolidi.cz/cs/1992-586#p4) | ano |
| Roční limit, krypto | 100 000 Kč zvlášť, bez elektronických peněžních tokenů | totéž | § 4 odst. 1 písm. zj) | ano |
| Časový test, cenné papíry | déle než 3 roky | „přesáhne-li… dobu 3 let“ | § 4 odst. 1 písm. u) | ano |
| Časový test, krypto | déle než 3 roky | totéž | § 4 odst. 1 písm. zk) | ano |
| Strop 40 mil. Kč | jen krypto po časovém testu | totéž | § 4 odst. 3 | ano |
| Sazby a hranice 2026 | 15 % / 23 % nad 1 762 812 Kč | 46 278 × 1,0581 = 48 967; × 36 = 1 762 812 | § 16; [nařízení vlády 365/2025 Sb.](https://www.zakonyprolidi.cz/cs/2025-365) | ano |
| Rok 2027 | stejná pravidla | § 4 a § 16 v budoucím znění beze změny ve sledovaných bodech | [znění od 1. 1. 2027](https://www.zakonyprolidi.cz/cs/1992-586/zneni-20270101) | ano |
| První osvobozený den | den po třetím výročí | doba končí ve výroční den a musí se přesáhnout | [§ 605 odst. 2 občanského zákoníku](https://www.zakonyprolidi.cz/cs/2012-89#p605) | ano |
| Jednotný kurz 2025 | USD 21,84; EUR 24,66; GBP 28,80; CHF 26,33; CAD 15,61 | stejné | [Pokyn GFŘ-D-75](https://financnisprava.gov.cz/assets/cs/prilohy/d-sprava-dani-a-poplatku/Pokyn_GFR_D-75_podpis.pdf) | ano |
| Denní kurzy ČNB | přiložený soubor | 5 964 hodnot za roky 2025 a 2026, žádný rozdíl; poslední vyhlášený je z 23. 12. | [cnb.cz](https://www.cnb.cz/cs/financni-trhy/devizovy-trh/kurzy-devizoveho-trhu/kurzy-devizoveho-trhu/) | ano |
| Osvobození jen pro krypto podle MiCA | výhrada se štítkem „Nejasné“ | GFŘ se závěry souhlasí | [KV KDP, 29. 4. 2026](https://financnisprava.gov.cz/assets/cs/prilohy/d-placeni-dani/Krypto-29_4_2026.pdf) | ano |
| Stav zákona k DAC8 | návrh, neplatí; Sněmovna schválila 18. 12. 2026 | k 28. 12.: třetí čtení 18. 12., usnesení č. 418; krok v Senátu, podpis ani vyhlášení uvedené nejsou | [sněmovní tisk 98](https://www.psp.cz/sqw/historie.sqw?o=10&t=98) | ano |

### Kontrolní příklady

Jiné než v testech stavitele a v předchozích kolech. Očekávání jsem počítal ručně nebo vlastním skriptem z kurzů ČNB.

| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| Krypto koupené za 50 000 Kč, prodané za 99 999,99 Kč | 0 Kč | 0 Kč | ano |
| Dva prodeje na dvou burzách, dohromady přesně 100 000,00 Kč | 0 Kč | 0 Kč | ano |
| Totéž o 2 haléře víc (100 000,02 Kč) | 7 500 Kč | 7 500 Kč | ano |
| Nákup 28. 2. 2023 za 100 000 Kč, prodej 28. 2. 2026 za 300 000 Kč | 30 000 Kč | 30 000 Kč | ano |
| Totéž 1. 3. 2026 | 0 Kč | 0 Kč | ano |
| Prodej 4 ETH ze dvou nákupů, z toho 2 po časovém testu, poplatek 1 000 Kč | 8 925 Kč | 8 925 Kč | ano |
| Krypto za 100 000 Kč a akcie za 100 001 Kč (každý druh má svůj limit) | 7 500 Kč | 7 500 Kč | ano |
| 100 akcií za 5 000 USD (sobota 15. 6. 2024, kurz 23,154), prodej za 9 000 USD na Velikonoční pondělí 6. 4. 2026 (kurz z 2. 4., 21,291), poplatky 12 a 15 USD | zisk 75 251,79 Kč, daň 11 280 Kč po zaokrouhlení základu na stovky | 11 288 Kč | ano (rozdíl 8 Kč: nástroj základ nezaokrouhluje, jde o orientační částku) |
| Vstupy J, K, M, N z kola 3 | 0 / 150 000 / 0 / 7 485 Kč | totéž | ano |
| Vstup O: simulace s nenačteným souborem | 3 000 Kč | 0 Kč | **ne (R-35)** |
| Vstup Q: zrušení jen datem | 0 Kč | 150 000 Kč | **ne (R-45)** |
| Vstup R: nepovedený nákup | 150 000 Kč | 0 Kč | **ne (R-45)** |

### Definice hotovo

| Bod ze zadání | Stav | Jak ověřeno |
|---|---|---|
| Oba nástroje v navigaci, vzhled jako ostatní, odkazy se Zdaním to? oběma směry | splněno | Testy odkazů v prohlížeči, kontrola 33 stránek. |
| `02-zdroje.md` pokrývá všechny body „Co ověřit“ | splněno | Potvrzeno v kole 2 a 3, od té doby jen přibyly řádky k novým pravidlům; neověřené jsou tak označené. |
| Šablona a mapování fungují; aspoň 3 formáty, jinak vypsat, kde se hledalo | splněno zčásti | Formáty jsou 2 (Kraken, Interactive Brokers) a hledání je vypsané, což zadání připouští. Mapování má zbytky R-41, R-45, R-47. |
| Aspoň 15 scénářů s ručně rozepsaným očekáváním | splněno | 27 scénářů a testy k nálezům (25 pro kolo 3), očekávání mají rozepsaný výpočet. Chybí případy z R-35, R-41 a R-45. |
| Součty v zrcadle souhlasí se součtem transakcí | splněno | Test prochází. |
| Nerozpoznané řádky se vždy ukážou | splněno | U všech mých vstupů skončil odmítnutý řádek mezi nerozpoznanými nebo vynechanými. |
| Neodchází žádný síťový požadavek s daty | splněno | Zachyceno v prohlížeči: jen soubory z vlastního webu; úložiště a cookies po nahrání prázdné. V kódu nástrojů není odesílání dat. |
| Všechny testy procházejí, web jde sestavit | splněno | `npm test` 1097 z 1097, `npm run build` 34 souborů, testy v prohlížeči 253 z 253, `npm run kontrola` 33 stránek bez chyby (spuštěno v kopii mimo repozitář). |
| Použitelné na šířce 375 px | splněno | Stránky ani průvodce nepřetékají. Viz R-46 a R-20. |

Zásahy mimo úkol: od kola 3 se měnil import výpisů, oba nástroje, jejich testy, dokumenty kroku 02 a přibyl automat na kurzy. Automat nic neslučuje, jen otevře návrh. Spojením s hlavní větví (krok 01) se nic nerozbilo, všechny testy prošly. Nepřibyly žádné knihovny, hesla ani klíče. Na stránkách je datum ověření, věta „ne daňové poradenství“ i věta, že se soubory nikam neposílají.

### Co se nepodařilo zkontrolovat

- Skutečné výpisy z žádné burzy ani brokera. Všechny vstupy jsou vymyšlené.
- Stránky Senátu (odmítly požadavek) a e-Sbírka (spojení spadlo). Stav DAC8 vychází z webu Sněmovny.
- Příručka Interactive Brokers (síť této session ji nepouští).
- Znění návrhu zákona a směrnice DAC8 znovu; od kola 3 se ta část nástroje neměnila.
- Běh automatu na kurzy na GitHubu a jestli má repozitář povolené, aby automat otevíral návrhy.
- Rychlost stránek (Lighthouse) a náhodné zkoušky na tisících souborů, které popisuje opravující.

### Co má David vyzkoušet sám

Soubory nikam neposílej, stačí je nahrát ve svém prohlížeči.

- Vlastní výpis z Krakenu a Activity Statement z Interactive Brokers: sedí počet obchodů, data a zisk?
- Výpis z jiné burzy přes průvodce. Po načtení zkontroluj čtyři věci: že v něm nejsou zrušené nebo nepovedené pokyny, že prodeje jsou vedené jako prodeje, že počet držených kusů odpovídá skutečnosti a že měna je ta, ve které je částka.
- Po sloučení do hlavní větve zapnout na GitHubu Settings → Actions → General → „Allow GitHub Actions to create and approve pull requests“, automat na kurzy jednou pustit ručně a začátkem ledna zkontrolovat, že kurzy končí 31. 12. 2026.
- Až o DAC8 rozhodne Senát, upravit stav na obou místech (R-44).
- Projít obě stránky na vlastním mobilu a rozhodnout, jestli délka stránky vadí (R-20).

## Stav oprav po kole 4 (2026-12-28)

Opravovala stejná session jako po kole 3, na Davidův pokyn „Opravit střední nálezy“. Kolo 4 nekontrolovala. Verdikt **Pustit** platí dál, změnit ho může až další kontrola.

Opravené jsou všechny čtyři střední nálezy. Nízké nálezy R-46, R-47 a R-20 jsem podle zadání nechal být.

| ID | Stav | Co se změnilo | Jak ověřeno |
|---|---|---|---|
| R-35 (zbytek) | Opraveno | Když nějaký soubor čeká na určení sloupců, simulace „Co když prodám?“ to nahoře řekne se jménem souboru. U daně je „zatím“ a že může vyjít víc i míň. Větu „Do limitu se vejdeš, proto je prodej osvobozený celý“ ani „Čekáním nic neušetříš“ v tu chvíli neukáže. | Vstup O na šířce 375 px: „zatím 0 Kč“ s upozorněním, po načtení druhého souboru 10 500 Kč a upozornění zmizí. Testy „R-35“ (3 výpočtové, 1 v prohlížeči). |
| R-41 (zbytek) | Opraveno | Kontrola množství × cena běží i po ruční volbě měny. Otázka ukáže příklad ze souboru a řekne, jaká jiná měna je na stejném řádku a ve kterém sloupci. V nabídce sloupců s měnou je vidět, co v nich je: „Currency – USD“, „Currency (2) – CZK“. | Vstup P: „Currency“ drží tlačítko zamčené, „Currency (2)“ po potvrzení dá 0 Kč. Testy „R-41“ (4 výpočtové, 1 v prohlížeči). |
| R-45 | Opraveno | (a) Vyplněný sloupec jako „Canceled At“, „Cancel reason“, „Zrušeno dne“ nebo „Cancelled Qty“ vede k jedné otázce za celý soubor, i když je v něm každý údaj jiný. Bez odpovědi se řádek nepočítá. Vzorová šablona s takovým sloupcem jde taky do průvodce. Když uživatel použije jiný sloupec, průvodce na vyplněné zrušení aspoň upozorní. Poznámka, která začíná „Zrušeno…“ nebo „Cancelled…“, řádek zastaví. (b) U typů se slovy failed, declined, pending, partial, unsuccessful, invalid, čekající, neúspěšný, nevyřízený a podobných se nic nenavrhne a průvodce se zeptá. | Vstup Q: po odpovědi „Neproběhl“ 0 Kč. Vstup R: po odpovědi „Přeskočit“ 150 000 Kč. Testy „R-45“ (10 výpočtových, 1 v prohlížeči). |
| R-44 | Opraveno | Stav zákona k DAC8 je jen v záznamu `dac8` v `src/_data/zmeny2027.json`. Průvodce „Co se mi mění v roce 2027“ si z něj při sestavení webu bere stav, datum účinnosti, vysvětlení, zdroj i odkaz. Odkaz teď vede na DAC8 zrcadlo. | Stejná věta o stavu na obou stránkách, s JavaScriptem i bez něj. Testy „R-44“ (2 výpočtové, 1 v prohlížeči). |

### Co dělat, až o DAC8 rozhodne Senát

Stav se mění na jednom místě, v záznamu `dac8`. Až bude zákon vyhlášený, dostane `stav` hodnotu `schvaleno` (nebo `plati`) a přibude `platnostOd` s datem ve tvaru RRRR-MM-DD. Bez data se web nesestaví. Texty karty v průvodci, které mluví o návrhu, se musí přepsat ručně v `rules.json`. Test na ně upozorní, dokud tam slovo „návrh“ zůstane.

### Kde se výsledek liší od revize

U vstupu O revize čekala daň 3 000 Kč. To je daň jen ze simulovaného prodeje. Nástroj po načtení obou souborů ukáže 10 500 Kč a je to správně. Příjmy za rok jsou 140 000 Kč, tedy nad limitem, a zdaní se i dřívější prodej za 100 000 Kč, který limit do té chvíle osvobozoval: (40 000 − 20 000) × 15 % + (100 000 − 50 000) × 15 % = 3 000 + 7 500 Kč. Simulace to v upozornění píše.

### Změněná očekávání v dřívějších testech

Žádný test se nevypnul ani nesmazal. Dva testy k R-36 čekaly, že se průvodce po volbě „Currency (2)“ už na nic nezeptá. To je právě díra z R-41, proto teď čekají otázku a její potvrzení. Kontrola zdrojů v průvodci nově povoluje i web Sněmovny (`www.psp.cz`), odkud je stav DAC8.

### Co jsem si všiml a neopravil

| ID | Závažnost | Co je špatně |
|---|---|---|
| R-48 | Nízká | Typ „Unstake“ nebo „Unstaking“ (vrácení ze stakingu) průvodce navrhne jako odměnu, protože v něm vidí slovo „stak“. Návrh je v průvodci vidět a jde změnit. Lepší by bylo nic nenavrhnout a zeptat se. |

### Výsledky kontrol po opravách

| Kontrola | Výsledek |
|---|---|
| `npm test` (výpočty) | 1116 z 1116, nových je 19. Ze 17 testů k R-35, R-41 a R-45 jich na kódu před opravou 14 padá, zbylé tři hlídají, že se průvodce nezačal ptát zbytečně a že správný výpočet zůstal |
| `npm run build` | v pořádku, 34 souborů |
| Testy v prohlížeči (celý web) | 256 z 256, nové jsou 3 |
| Přístupnost, šířka 360 px, chyby v konzoli, cizí požadavky, ukázka bez JavaScriptu | 33 stránek bez chyby |
| 6 000 a 4 000 náhodných souborů (stejná zkouška jako po kole 3) | žádný řádek se neztratil, žádný zrušený se nezapočítal, žádná špatná částka. U 6 000 souborů se průvodce ptá stejně často jako předtím (1 763krát) |
| Změna stavu DAC8 na „schváleno“ zkusmo v kopii | bez data se web nesestaví; s datem má karta „Platí od…“ a test upozorní na texty, které ještě mluví o návrhu |
| Průvodce, simulace a karta DAC8 na šířce 375 px | prohlédnuto na snímcích, stránka nepřetéká |

Nekontrolovalo se: skutečné výpisy (žádné nemám), rychlost stránek (Lighthouse) a běh automatu na kurzy. Stav DAC8 jsem znovu neověřoval, platí ověření z 25. 12. 2026.

### Na co se zaměřit při příští kontrole

- Stačí projít změny z tohoto oddílu: vstupy O až R, sloupce se zrušením, typy, u kterých se průvodce nově ptá, a stav DAC8 na obou stránkách.
- Jestli se průvodce neptá zbytečně často u běžných výpisů.

## Kolo 5 (krátká kontrola oprav po kole 4) – 2026-12-31
Kontroloval: Claude v nové session, která opravy nedělala, effort high (přesný název modelu je v chatu) · Větev: `claude/wonderful-faraday-a3ye68` · Commit: `95ed3a9`

### Verdikt
**Pustit po opravách**

Čtyři opravy na vstupech O, P, Q a R fungují, všechny testy procházejí a opravy nic hotového nerozbily. Našel jsem ale vysokou chybu, která tu byla už před opravou: když má výpis jeden sloupec s měnou (měnu akcie), částku v korunách z účtu a obchodů v korunách je většina, nástroj se na nic nezeptá a daň spočítá tiše špatně, oběma směry. Před zveřejněním opravit R-49.

### Ověření oprav
| ID | Drží oprava? | Jak ověřeno |
|---|---|---|
| R-35 (zbytek) | Ano, s jednou větou navíc k opravě | Vstup O v prohlížeči na šířce 375 px: upozornění se jménem souboru, „zatím 0 Kč“, po načtení druhého souboru **10 500 Kč**. Jiné aktivum, prodej nad limit, prodej víc kusů než držím, žádný držený nákup, vše prodané, akcie po časovém testu i odebrání čekajícího souboru se chovají správně. Jedna věta o čekajícím souboru neví, viz níže. |
| R-41 (zbytek) | Ano pro dva sloupce s měnou, kde nesedí většina řádků | Vstup P: nic předvybraného, po „Currency“ i „Currency (2)“ otázka, po potvrzení správně 62 000 Kč a daň 0 Kč. Změna volby po potvrzení tlačítko znovu zamkne, i pro jednu měnu pro celý soubor. Když nesedí jen menšina řádků, otázka nepadne (R-49). |
| R-45 | Ano pro popsané zápisy, jiné dál procházejí | Vstup Q: otázka, „Neproběhl“ dá 0 Kč, „Proběhl“ 150 000 Kč. Vstup R: otázka, „Přeskočit“ dá 150 000 Kč. Sloupce „Datum zrušení“, „Cancellation time“ a „Zrušil“ se ptají (dřív tiše 150 000 Kč), i ve vzorové šabloně. Zbytek v nálezech. |
| R-44 | Ano dnes; po hlasování Senátu ne | DAC8 zrcadlo, `co-se-meni-2027` i průvodce ukazují stejný stav, s JavaScriptem i bez něj. Odkaz z průvodce otevře DAC8 zrcadlo. Zkusmá změna stavu v kopii ukázala rozpory, viz R-44 v nálezech. |

**Spor o vstup O: pravdu má opravující.** Příjmy za rok 2026 jsou 100 000 + 40 000 = 140 000 Kč, tedy nad limitem 100 000 Kč. Limit proto neosvobodí žádný z obou prodejů. Daň = ((100 000 − 50 000) + (40 000 − 20 000)) × 15 % = **10 500 Kč**. Částka 3 000 Kč z kola 4 je jen daň ze samotného simulovaného prodeje.

**Opačná chyba (zbytečné otázky):** na stejných souborech jsem porovnal `3820072` a `95ed3a9`. Běžná rozložení podobná Binance, Coinbase, Coinmate, Revolutu, Trading 212 a Degiru (vymyšlená) i vzorové soubory z repozitáře se chovají stejně. Nové otázky jsou jen u okrajových názvů a slov (R-51).

**Změna dvou starších očekávání je oprávněná.** Dřív testy čekaly, že se po ruční volbě „Currency (2)“ průvodce neptá, a právě to byla díra R-41. Očekávání v nových testech (0, 10 500 a 150 000 Kč) se shodují s mým výpočtem. Testy ale nezkouší větu o nejvyšší dani, smíšené měny ani jiná slova než ta z opravy. Ze 17 testů k R-35, R-41 a R-45 jich na kódu před opravou opravdu 14 padá a 3 procházejí.

**Spuštěné testy** (v kopii mimo repozitář): `npm test` 1116 z 1116, `npm run build` 34 souborů, testy v prohlížeči 256 z 256, kontrola webu s vypsanými stránkami 33 stránek bez chyby.

**Stav zákona DAC8 k 31. 12. 2026:** [sněmovní tisk 98](https://www.psp.cz/sqw/historie.sqw?o=10&t=98) končí třetím čtením 18. 12. 2026. Postoupení Senátu, podpis ani vyhlášení tam uvedené nejsou. Platné znění zákona č. 164/2013 Sb. na [zakonyprolidi.cz](https://www.zakonyprolidi.cz/cs/2013-164) je z 27. 9. 2024 a o kryptoaktivech v něm nic není. Od 25. 12. jsem tedy žádnou změnu nenašel.

### Nálezy

Počty: 0 kritických, 1 vysoký, 4 střední, 5 nízkých. Vstupy k R-49 jsou pod tabulkou.

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-49 (souvisí s R-36 a R-41; bylo už před opravou) | **Vysoká** | průvodce mapováním, `otazkaNaMenu` v `src/js/vypisy/formaty.js` | **Smíšené měny: částka v korunách se tiše přečte jako dolary.** Kontrola množství × cena se ozve, jen když nesedí víc než polovina řádků. Kdo má hlavně české akcie a pár amerických, otázku nedostane. Sloupec s měnou se přitom předvybere sám a tlačítko je odemčené. Přísně podle definice („špatný výsledek bez varování“) by šlo o kritickou chybu. Dávám vysokou jako u R-36, protože vyžaduje určité rozložení výpisu a neznám konkrétního brokera, který ho tak má. | Vstup T: nástroj píše „Letos prodáno za 1 310 830 Kč“, správně je 73 000 Kč; daň za rok 19 855 Kč, správně **0 Kč**. Vstup U, simulace: nákupní cena 1 168 464 Kč místo 48 000 Kč a daň **0 Kč**, správně **22 950 Kč**. Stejně to dopadne, když ze dvou sloupců „Currency“ někdo vybere ten špatný a většina řádků je v korunách. | Shodu množství × cena posuzovat **zvlášť pro každou měnu** ve sloupci: když nesedí většina dolarových řádků, zeptat se, i když korunové sedí. Přidat test se vstupy T a U. |
| R-35 (zbytek) | Střední | Hlídač, karta „Co když prodám?“ | **Dole zůstala věta, která o čekajícím souboru neví:** „Kdyby do vyšší sazby spadl celý tento zisk, byla by daň nejvýš … Kč.“ Vypadá jako strop, ale skutečná daň může být vyšší. Sloupec „Ušetříš“ také není označený jako „zatím“. | Vstup O: „byla by daň nejvýš **0 Kč**“, po načtení souboru je daň 10 500 Kč. | Když nějaký soubor čeká, tu větu o stropu neukazovat a u „Ušetříš“ psát „zatím“. |
| R-44 (zbytek) | Střední | `src/_data/zmeny2027.json`, `hlidac-casoveho-testu.11tydata.js` | **Po hlasování Senátu nestačí upravit dvě pole.** Hlídač má „(zatím návrh)“ napsané napevno a ze záznamu `dac8` ho nečte. V záznamu jsou navíc věty, které se musí přepsat ručně (`kratce`, `text`, `datum`, `titulek`, `zbyva`, `prubeh`). Dnes je všechno pravda. | V kopii jsem nastavil `stav: schvaleno` a `platnostOd` podle návodu. Zrcadlo psalo „zákon je vyhlášený“ a hned vedle „Čeká ho ještě Senát… Do té doby zákon neplatí“. `co-se-meni-2027` psal „Senát o něm ještě nejednal. Schváleno, platí od 1. 2. 2027“ a Hlídač dál „zatím návrh“. Testy upozornily jen na texty karty v průvodci. | Text v Hlídači brát ze záznamu a návod ve „Stavu oprav po kole 4“ doplnit o všechna pole, která se musí přepsat. |
| R-45 (zbytek) | Střední | průvodce mapováním a vzorová šablona | **Zrušený nebo nepovedený obchod se v jiných zápisech dál započítá.** (a) Vlastní sloupec „Provedeno = Ne“, „isCanceled = true“, „Success = false“, „Refunded = Yes“, „Result = Error“, „Výsledek = Neproběhl“ nebo poznámka „Obchod neproběhl“: bez jakékoli hlášky, v šabloně ani průvodce nenaskočí. (b) Typ „Nepovedený nákup“, „Nákup neproběhl“, „Neuskutečněný nákup“, „Buy denied“, „Buy timeout“, „Buy (open)“: navrhne se „Nákup“, návrh je v průvodci vidět. Neznám burzu, která to tak zapisuje, proto střední jako v kole 4. | Prodej, který neproběhl, v (a): daň **150 000 Kč** místo 0 Kč. Nepovedený nákup z roku 2022 v (b): daň **0 Kč** místo 150 000 Kč. Před opravou stejně. | Nejlevnější a nejúčinnější: stálá věta v průvodci „Zkontroluj, že v souboru nejsou zrušené nebo nepovedené pokyny.“ K tomu doplnit slova nepoved, neprob, neusk, denied, timeout a sloupce „Provedeno“, „isCanceled“, „Success“. |
| R-50 (bylo už před opravou) | Střední | průvodce mapováním, zčásti provedený pokyn | **Zrušený pokyn, který se zčásti provedl, se celý vynechá**, když se sloupec s provedeným množstvím jmenuje „Cum Filled Qty“, „Dealt Qty“ nebo „Skutečně provedeno“. Průvodce předvyplní „Neproběhl“ a píše, že 1 řádek nezapočítá, takže to není úplně tiché. | Koupený 1 BTC za 1 000 000 Kč, z prodejního pokynu provedeno 0,4 BTC za 800 000 Kč, stav CANCELED: daň **0 Kč** místo **60 000 Kč**. | Když je u zrušeného řádku v nějakém sloupci se slovem filled, dealt nebo provedeno číslo větší než nula, neodhadovat a zeptat se. |
| R-46 (trvá) | Nízká | spodní lišta na mobilu | Popisek se na šířce 375 px uřízne. | „Bez 1 souboru: do dalšího …“ (potřebuje 227 bodů, má 169). | Zkrátit popisek. |
| R-47 (trvá) | Nízká | průvodce mapováním, „Celkem měny“ | Nástroj tvar „měny“ nepozná a předvybere „Měna ceny“. Potom se správně zeptá a tlačítko zamkne. | Vstup S. | Rozpoznávat i tvar „měny“. |
| R-20 (trvá) | Nízká | obě stránky na mobilu | Stránky jsou velmi dlouhé. Čeká na Davidovo rozhodnutí. | Výška 19 594 px (DAC8 zrcadlo) a 22 629 px (Hlídač) při šířce 375 px. | Zvážit rozdělení do kroků. |
| R-48 (trvá) | Nízká | průvodce mapováním | „Unstake“ a „Unstaking“ se navrhnou jako odměna. | Ověřeno spuštěním. | Nic nenavrhnout a zeptat se. |
| R-51 (nové po opravě) | Nízká | průvodce mapováním | **Pár zbytečných nebo divných otázek.** Sloupce „Cancel After“, „Cancel policy“ (platnost pokynu) a „Cancellation fee“ (poplatek), a také hodnoty „nikdy“ nebo „0000-00-00“, vyvolají otázku, jestli se obchod provedl. Nově se ptá i na „Staking Returns“. Poznámka začínající „Expired…“ řádek nově nezapočítá (je vidět mezi nerozpoznanými). Nic z toho není tiché. | Porovnání `3820072` a `95ed3a9`. | Vyjmout „cancel after“, „policy“ a „fee“; „0000-00-00“ a „nikdy“ brát jako prázdné. |

#### Vstupy k zopakování R-49

Data jsou vymyšlená. Ulož jako `.csv`, nahraj do Hlídače a v průvodci vyber jen „cenné papíry“.

**T – tři české obchody, dva americké**

```
Date,Type,Symbol,Quantity,Price,Currency,Total
2025-01-05,Buy,CEZ,10,1000,CZK,10000
2025-01-10,Buy,AAPL,10,200,USD,48000
2025-01-20,Buy,KB,10,800,CZK,8000
2026-03-05,Sell,CEZ,10,1100,CZK,11000
2026-06-10,Sell,AAPL,10,300,USD,62000
```

**U – americká akcie se ještě drží; v simulaci zvol AAPL, 10 kusů po 20 000**

```
Date,Type,Symbol,Quantity,Price,Currency,Total
2025-01-05,Buy,CEZ,10,1000,CZK,10000
2025-01-10,Buy,AAPL,10,200,USD,48000
2025-01-20,Buy,KB,10,800,CZK,8000
2026-03-05,Sell,CEZ,10,1100,CZK,11000
```

### Kontrolní příklady
| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| O: simulace po načtení obou souborů | (50 000 + 20 000) × 15 % = 10 500 Kč | 10 500 Kč | ano |
| P: „Currency (2)“ a potvrzení | prodej 62 000 Kč je pod limitem, daň 0 Kč | 0 Kč | ano |
| Q: „Neproběhl“ / „Proběhl“ | 0 Kč / (2 000 000 − 1 000 000) × 15 % = 150 000 Kč | 0 / 150 000 Kč | ano |
| R: „Failed buy“ přeskočit | 150 000 Kč | 150 000 Kč | ano |
| Čeká soubor, po odebrání: 1 ETH za 200 000 Kč, koupen za 50 000 Kč | 150 000 × 15 % = 22 500 Kč | 22 500 Kč | ano |
| Čeká soubor: 4 ETH po 100 000 Kč | (400 000 − 200 000) × 15 % = 30 000 Kč | „zatím 30 000 Kč“ | ano |
| Čeká soubor: 20 ETH po 100 000 Kč, drženo 10 | ze známých 10 ks 75 000 Kč, u zbytku chybí nákup | „zatím 75 000 Kč“, chybějící nákup ohlášen | ano |
| T: smíšené měny | příjem 73 000 Kč, daň 0 Kč | 1 310 830 Kč, daň 19 855 Kč | **ne (R-49)** |
| U: smíšené měny, simulace | (152 000 + 1 000) × 15 % = 22 950 Kč | 0 Kč | **ne (R-49)** |
| U opravené (nákup AAPL jako 4 800 CZK za kus) | 22 950 Kč | 22 950 Kč | ano |
| Neprovedený prodej, sloupec „Provedeno = Ne“ | 0 Kč | 150 000 Kč | **ne (R-45)** |
| Typ „Nepovedený nákup“ z roku 2022 | 150 000 Kč | 0 Kč | **ne (R-45)** |
| Zčásti provedený prodej, „Cum Filled Qty“ | (800 000 − 400 000) × 15 % = 60 000 Kč | 0 Kč | **ne (R-50)** |

### Co se nepodařilo zkontrolovat
- Skutečné výpisy z žádné burzy ani brokera. Všechny soubory jsou vymyšlené, takže nevím, jak časté jsou zápisy z R-45, R-49 a R-50.
- Stránky Senátu požadavek odmítly. Stav DAC8 vychází z webu Sněmovny a z platného znění zákona; e-Sbírku se mi přečíst nepodařilo.
- Zkoušku na tisících náhodných souborů, kterou popisuje opravující, jsem neopakoval (skripty nejsou v repozitáři).
- Daňová pravidla a kurzy jsem znovu neověřoval, v této opravě se neměnily.
- Rychlost stránek (Lighthouse) a běh automatu na kurzy na GitHubu.

## Stav oprav po kole 5 (2026-12-31)

Opravovala stejná session, která dělala kolo 5, na Davidův pokyn „Opravit R-49“. **Tuhle opravu zatím nikdo nezávisle nezkontroloval.** Opravený je jen R-49, ostatní nálezy z kola 5 zůstávají otevřené.

| ID | Stav | Co se změnilo | Jak ověřeno |
|---|---|---|---|
| R-49 | Opraveno | Shoda množství × cena se posuzuje i **zvlášť pro každou měnu** ve sloupci. Když nesedí většina řádků v některé měně, průvodce se zeptá, i když je jich v celém souboru menšina. Dividendy a poplatky se do posouzení po měnách nepočítají. Když je v jednom sloupci víc měn a jiný sloupec s měnou není, otázka řekne, co dělat: je-li částka všude v jedné měně (třeba v korunách), vybrat „V souboru není“ a tu měnu. | Vstup T na šířce 375 px: tlačítko zamčené, po výběru korun „Letos prodáno za 73 000 Kč“ a daň 0 Kč (dřív 19 855 Kč). Vstup U: simulace 22 950 Kč (dřív 0 Kč). |

| Kontrola | Výsledek |
|---|---|
| `npm test` | 1123 z 1123, nových je 7. Z nich 4 na kódu před opravou padají, 3 hlídají, že se průvodce nezačal ptát zbytečně. Žádné starší očekávání se neměnilo |
| Testy v prohlížeči (celý web, v kopii mimo repozitář) | 257 z 257, nový je 1 |
| 6 000 náhodných souborů | částka v korunách a aspoň jeden obchod v cizí měně: bez otázky jich před opravou prošlo 871 z 2 202, po opravě 0. Částka v měně ceny a soubory jen v korunách: žádná otázka před ani po. Žádná dřívější otázka nezmizela |
| 25 vymyšlených výpisů běžného rozložení a 4 vzorové soubory | chovají se stejně jako před opravou |

Oprava nepomůže tam, kde kontrolu není z čeho udělat: ve výpisu bez ceny za kus, nebo když kurz mezi měnou ceny a měnou částky vychází do 5 % od jedné (třeba euro a dolar v době, kdy byly skoro stejné).

## Stav oprav po kole 5, druhá část: všechny střední nálezy a spojení obou oprav (2026-12-31)

Opravovala stejná session jako po kolech 3 a 4, na Davidův pokyn „Opravit vysoký & střední“. Kolo 5 nekontrolovala. Vysoký nález R-49 mezitím souběžně opravila i session z kola 5 (oddíl výše). Obě opravy dělají totéž a jsou spojené: v kódu zůstala tahle širší verze, texty rady i testy jsou z obou. Věta z oddílu výše, že ostatní nálezy zůstávají otevřené, tím už neplatí. Verdikt **Pustit po opravách** platí dál, změnit ho může až další kontrola.

Opravený je vysoký nález i všechny čtyři střední. Nízké nálezy R-20, R-46, R-47, R-48 a R-51 jsem podle zadání nechal být.

| ID | Stav | Co se změnilo | Jak ověřeno |
|---|---|---|---|
| R-49 | Opraveno | Jestli množství × cena vychází jako částka, se posuzuje pro každou měnu zvlášť, ne podle většiny řádků celého souboru. Když to u některé měny nevychází, průvodce se zeptá, ukáže příklad a poradí, jakou měnu nastavit pro celý soubor a kde. Jednotlivý nesedící řádek uvnitř jinak správné měny aspoň vypíše v poznámkách. Dividendy se do porovnání neberou. | Vstup T: průvodce je zamčený, po opravě podle rady příjem 73 000 Kč a daň 0 Kč. Vstup U: 22 950 Kč. Totéž u dvou sloupců „Currency“. Testy „R-49“ (8 výpočtových, 1 v prohlížeči). |
| R-50 | Opraveno | Skutečně provedené množství se pozná i ve sloupcích „Cum Filled Qty“, „Dealt Qty“, „Matched Qty“, „Traded Qty“, „Cum Qty“ a „Skutečně provedeno“. Zrušený pokyn se nevynechá bez otázky, když je u něj v jakémkoli sloupci o provedení číslo větší než nula, i kdyby to byla částka nebo procento. Když uživatel ručně vybere množství celého pokynu a jiný sloupec říká, že se provedla jen část, řádek se nezapočítá a nástroj řekne proč. | Vstup z revize: po odpovědi „Proběhl“ 60 000 Kč, vyzkoušeno na sedmi názvech sloupce. Testy „R-50“ (7 výpočtových, jeden společný s R-49, a 1 v prohlížeči). |
| R-45 (zbytek) | Opraveno | (a) Pozná se i vlastní sloupec ano/ne: „Provedeno = Ne“, „isCanceled = true“, „Success = false“, „Refunded = Yes“, „Result = Error“, „Výsledek = Neproběhl“. Platí to i pro vzorovou šablonu a pro poznámku „Obchod neproběhl“. (b) U typů „Nepovedený nákup“, „Nákup neproběhl“, „Neuskutečněný nákup“, „Buy denied“, „Buy timeout“ a „Buy (open)“ se průvodce zeptá. (c) V průvodci je nahoře vždy věta „Zkontroluj, že v souboru nejsou zrušené nebo nepovedené pokyny.“ s radou, co s nimi. | Neprovedený prodej 0 Kč, nepovedený nákup z roku 2022 po přeskočení 150 000 Kč. „Provedeno“ jako množství nebo datum žádnou otázku nepřidá. Testy „R-45“ (6 výpočtových, 1 v prohlížeči). |
| R-35 (zbytek) | Opraveno | Dokud nějaký soubor čeká nebo v datech chybí nákup, simulace neukazuje větu „byla by daň nejvýš …“ a ve sloupci „Ušetříš“ je „zatím“. | Test „R-35“ (1 výpočtový, 1 v prohlížeči doplněný). Po načtení všech souborů se věta i konečná úspora vrátí. |
| R-44 (zbytek) | Opraveno | „(zatím návrh)“ v tabulce Hlídače, „podle návrhu“ v DAC8 zrcadle a věta o účinnosti se řídí stavem záznamu `dac8`. Přibyl test, který po změně stavu vyjmenuje všechny texty, které ještě mluví o návrhu. | Celá změna vyzkoušená v kopii projektu, viz níže. Test „R-44“ (1 výpočtový). |

### Co dělat, až zákon k DAC8 vyjde ve Sbírce zákonů

Tohle nahrazuje stručnější návod ze „Stavu oprav po kole 4“.

1. V `src/_data/zmeny2027.json`, záznam `dac8`: `stav` na `schvaleno` (od účinnosti `plati`), přidat `platnostOd` ve tvaru RRRR-MM-DD, nové datum v `overeno`. Bez `platnostOd` se web nesestaví.
2. Ve stejném záznamu ručně přepsat `datum`, `text`, `kratce`, vyprázdnit `zbyva` a do `prubeh` doplnit Senát, podpis a vyhlášení. Zkontrolovat i `titulek`, `ucinnost`, `lhutaOznameni` a `prvniObdobi` podle vyhlášeného znění.
3. V `src/nastroje/co-se-mi-meni-2027/rules.json` přepsat texty karty `dac8` (`proMe`, `po`, `coUdelat`, případně `pred`) a větu o DAC8 v `meta.neovereno`.
4. V `src/nastroje/dac8-zrcadlo/rules.json` změnit `stav` u částí `hlaseni`, `rozdily`, `coUradNevidi`, `sdeleniUzivateli` a `kohoSeTyka` a přepsat texty, které mluví o návrhu. V `src/nastroje/dac8-zrcadlo/nastroj.json` přepsat `termin`.
5. Porovnat výčet hlášených údajů s vyhlášeným zněním a citace „návrh § …“ změnit na paragrafy zákona. Citace test nehlídá, protože jako odkaz na zdroj jsou správně.
6. Spustit `npm test`. Dokud něco z bodů 2 až 4 chybí, test „R-44“ neprojde a vypíše, co zbývá, takže se web s rozpornými texty nezveřejní.

V kopii projektu jsem to celé zkusil: po bodu 1 test vypsal 17 míst, po bodech 2 až 4 prošly všechny testy a na sestaveném webu zůstaly jen citace z bodu 5.

### Co jsem při opravě našel a rovnou opravil

- Při vlastní kontrole oprav: dolarový pokyn provedený z půlky, který má v částce cenu za celý pokyn, by po potvrzení měny prošel s dvojnásobnou částkou. Tuhle chybu udělala první verze opravy R-49, do repozitáře se nedostala a hlídá ji test.
- Sloupec „Filled %“ se bral jako počet kusů. Teď ne. Stejné místo jako R-50.
- Řádek s dividendou v jiné měně mohl vyvolat zbytečnou otázku na měnu částky.
- Slovo „Nepovedený“ ve sloupci se stavem nástroj neznal a ptal se na něj, i když je jeho význam jasný. Teď ho zná.

### Změněná očekávání v dřívějších testech

Žádný test se nevypnul, nesmazal ani nezměkčil. Test v prohlížeči k simulaci s čekajícím souborem navíc hlídá, že na stránce není slovo „nejvýš“.

### Výsledky kontrol po opravách

| Kontrola | Výsledek |
|---|---|
| `npm test` (výpočty) | 1146 z 1146, nových je 30 (7 ze session kola 5, 23 odsud). Z 22 zdejších testů k R-35, R-45, R-49 a R-50 jich na kódu před opravou 16 padá, zbylých šest hlídá, že se průvodce neptá zbytečně |
| `npm run build` | v pořádku, 34 souborů |
| Testy v prohlížeči (celý web) | 259 z 259, nové jsou 3 (jeden ze session kola 5) |
| Přístupnost, šířka 360 px, chyby v konzoli, cizí požadavky, ukázka bez JavaScriptu | 33 stránek bez chyby |
| Nová zkouška na 6 000 náhodných souborech: víc měn v jednom sloupci, částky někdy všechny v korunách, zčásti provedené pokyny, sloupce ano/ne | bez otázky a špatně prošlo 0 souborů, před opravou 2 410. Zbytečná otázka 0krát, před opravou 210krát (kvůli slovu „Nepovedený“). Žádný řádek se neztratil |
| Dřívější zkoušky na 6 000 a 4 000 náhodných souborech | beze změny: žádný ztracený řádek, žádný započítaný zrušený, žádná špatná částka, stejně otázek jako po kole 4 (1 763) |
| Průvodce se vstupem U na šířce 375 px | prohlédnuto na snímku, stránka nepřetéká |

Nekontrolovalo se: skutečné výpisy (žádné nemám), rychlost stránek (Lighthouse) a běh automatu na kurzy. Stav DAC8 jsem znovu neověřoval, stejný den ho ověřilo kolo 5.

### Co zůstává otevřené

- Nízké nálezy R-20, R-46, R-47, R-48 a R-51.
- Když v souboru není cena za kus, nejde poznat, že je částka v jiné měně, než jakou říká sloupec s měnou. Uživatel to musí zkontrolovat v průvodci.
- Když má soubor u provedených obchodů jen datum provedení a u neprovedených prázdné pole, průvodce se nezeptá. Upozorňuje na to obecná věta nahoře v průvodci.

### Na co se zaměřit při příští kontrole

- Stačí projít změny z tohoto oddílu: vstupy T a U, zčásti provedené pokyny, sloupce ano/ne a návod k DAC8.
- Jestli rada u otázky na měnu dává smysl člověku, který výpis vidí poprvé.

## Kontrola opravy R-49 – 2026-12-31
Kontroloval: samostatný agent, který opravu nepsal · Commit: `d487c5e`

Porovnával jsem se stavem před opravou (`1437601`). Zadání znělo nejdřív na `d941aab`; mezitím přibyly další commity, takže verdikt platí pro `d487c5e`. Ostatní opravy (R-50, R-45, R-35, R-44) jsem nekontroloval, jen jestli něco nerozbily.

### Verdikt
**Pustit po opravách**

Chyba popsaná v R-49 (vstupy T a U) je opravená a nic hotového se tím nerozbilo. Stejně špatná daň ale dál vyjde **bez jakéhokoli upozornění**, když se sloupec s cenou jmenuje třeba „Price per share“, „Unit price“ nebo „Cena za akcii“: nástroj ho nepozná a kontrolu vůbec nespustí (R-52). Podle doslovné definice (špatný výsledek bez varování) by to šlo brát jako kritickou chybu; dávám vysokou jako u R-36 a R-49, protože je potřeba určité rozložení výpisu a konkrétní burzu, která ho tak má, neznám. Chyba tu byla už před opravou.

### Drží oprava?

| Co | Výsledek | Jak ověřeno |
|---|---|---|
| Vstup T | Ano | Prohlížeč, šířka 375 px: tlačítko zamčené, po radě („V souboru není“ a CZK) „Letos prodáno za 73 000 Kč“, daň 0 Kč. Stránka nepřetéká, v konzoli nic, žádný cizí požadavek. |
| Vstup U | Ano | Prohlížeč: po téže radě simulace 22 950 Kč. |
| Dva sloupce „Currency“ | Ano | Se špatným sloupcem tlačítko zamčené, se správným daň 9 300 Kč. |
| Cizí obchody ve většině | Ano | Po volbě CZK se průvodce zeptá podruhé („opravdu v měně CZK?“), po „Ano, je“ vyjde správných 9 300 Kč. |
| 1 505 náhodných souborů, kde částka sedí s cenou v každé měně; 1 237 souborů s částkou v korunách a cizím obchodem | Ano | Vlastní zkouška: žádná zbytečná otázka, žádný cizí obchod bez otázky. Platí jen pro soubory, kde nástroj pozná sloupec s cenou. |
| Převod řádků | Nerozbito | Čtyři vzorové soubory dávají stejný výsledek jako před opravou. Vymyšlené výpisy po vzoru běžných burz a brokerů se neliší až na dva: u jednoho nová otázka právem chytá dolarový řádek s částkou v korunách, druhý má typ „OPEN BUY“ (R-58). |
| `npm test` | 1146 z 1146 | |
| `npm run build` | v pořádku, 34 souborů | |
| Testy v prohlížeči | 259 z 259 | |

**Nové testy:** očekávané částky 0, 9 300 a 22 950 Kč se shodují s mým ručním výpočtem. Na kódu před opravou padají 4 ze 7 testů v `revize-02-kolo5.test.js` a 16 z 22 v `revize-02-kolo5-dalsi.test.js`, jak píší autoři. Žádný test ale nezkouší jinak pojmenovanou cenu, přesnou polovinu nesedících řádků, prázdnou částku ani radu v situaci, kde neplatí.

**K tvrzení ve „Stavu oprav po kole 5“:** věta „když v souboru není cena za kus, nejde to poznat“ je neúplná. Nejde to poznat ani tehdy, když v souboru cena **je**, jen se jmenuje jinak (R-52).

### Nálezy

Počty: 0 kritických, 1 vysoký, 5 středních, 1 nízký. Vstupy jsou pod tabulkou.

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-52 (zbytek R-49; bylo už před opravou) | **Vysoká** | průvodce mapováním, rozpoznání sloupce „Cena za kus“ (`SYNONYMA` v `src/js/vypisy/formaty.js`) | **Jinak pojmenovaná cena vypne celou kontrolu měny.** Zkusil jsem „Price per share“, „Unit price“, „Price per unit“, „Price (USD)“, „Avg price“, „Execution price“, „Share price“, „Trade price“, „Cena za akcii“, „Cena za ks“, „Cena/ks“, „Jednotková cena“, „Nákupní cena“, „Cena za jednotku“. U všech zůstane pole „Cena za kus“ prázdné, tlačítko je odemčené a žádná otázka ani poznámka. Uživatel nemá důvod pole doplnit, protože se jmenuje „Cena za kus (když chybí protihodnota celkem)“. | Vstup V: daň **50 863 Kč** místo **9 300 Kč**. Když cenu v průvodci vyberu ručně, otázka se objeví. | Doplnit tyto názvy. A pro jistotu: když je ve sloupci s měnou víc měn a cenu za kus nástroj nemá, zeptat se, v jaké měně je částka. |
| R-53 | Střední | text rady u otázky na měnu (`otazkaMeny`) | **„Nejspíš CZK, tam to vychází“ může navádět špatně.** V korunových řádcích to vychází vždy. Když v dolarových nesedí částka z jiného důvodu (poplatek započítaný v částce), rada přesto ukazuje na koruny. Kdo ji poslechne, dostane jinou daň a žádné další upozornění. Správná odpověď „Ano, je“ v nabídce je, ale text k ní nevede. U ceny v pencích (GBX) s částkou v librách a korunovými obchody v témže souboru není správná žádná z nabízených cest. | Vstup N: s „Ano, je“ správně **11 353 Kč**, po radě **0 Kč**. Před opravou se na tento soubor nástroj neptal a počítal správně. Vstup G: správně 11 975 Kč, nástroj dá 0, 170 885 nebo 0 Kč. | „Nejspíš CZK“ psát jen tehdy, když se částka od ceny liší několikanásobně. Vždy doplnit: „Když je částka v měně ceny a liší se jen o poplatek, zvol Ano, je.“ |
| R-54 (nové po opravě) | Střední | kdy se otázka objeví (`porovnejSoucin`, `otazkaNaMenu`) | **Nové otázky u souborů, které dřív šly správně**, když v jedné měně nesedí většina řádků z jiného důvodu: opce (násobek 100) nebo dluhopis (cena v procentech), které nástroj ani nepočítá; drobné nákupy s poplatkem v částce; zaokrouhlená cena levné mince; směna s cenou v BTC. | Vstupy N a O: před opravou odemčeno, teď zamčeno. | Řádky, které nástroj nepočítá (opce, dluhopisy), z porovnání vyjmout. |
| R-55 | Střední | pravidlo „víc než polovina“ | **Přesně polovina nebo méně nesedících řádků v jedné měně průvodce nezamkne.** Objeví se jen poznámka v průvodci, která po potvrzení zmizí. Je to lepší než před opravou (tehdy nic), ale dá se přehlédnout. Takový soubor vznikne, jen když má část obchodů v jedné měně částku v dolarech a část v korunách. | Vstup P: daň **50 863 Kč** místo **9 300 Kč**, tlačítko odemčené. | Zamknout i tehdy, když se některý řádek liší několikanásobně, ne jen o pár procent. |
| R-56 | Střední | rada „vyber V souboru není“ | **Prázdná částka u některých řádků.** Rada platí („částka je všude v korunách“), ale řádky bez částky se po ní spočítají z dolarové ceny a označí jako koruny. Bez upozornění. Obchody s prázdnou částkou nejsou obvyklé. | Vstup E: před radou **96 691 Kč** (správně), po radě **0 Kč**. | Když je vybraná jedna měna pro celý soubor a sloupec s měnou říká u řádku bez částky jinou, řádek nezapočítat a říct proč. |
| R-57 | Střední | sloupec „Filled“ (provedené množství) | **Po radě s měnou se cizí obchody nezapočítají** s hláškou „částka je nejspíš za celý pokyn“, i když je správně. Vypíšou se mezi nerozpoznanými. Hláška radí zrušit cenu za kus, ale neříká, že je potřeba nechat i korunovou měnu. K mapování se navíc nedá vrátit, soubor se musí odebrat a nahrát znovu. Kdo pak udělá jen to, co hláška říká, dostane špatnou daň bez upozornění. | Vstup F: po radě s měnou **0 Kč** (2 řádky nerozpoznané), jen se zrušenou cenou **50 863 Kč**, s oběma **9 300 Kč**. | Řádky v jiné měně, než je částka, touto pojistkou neposuzovat většinou celého souboru, ale po měnách. Do hlášky doplnit měnu. |
| R-58 (z opravy R-45, ne R-49) | Nízká | návrh typu transakce | Nové otázky u typů se slovem na „ne“ nebo „open“: „Buy - NETFLIX“, „Buy (negotiated)“, „Nemecke akcie nakup“, „OPEN BUY“. Nic tichého, průvodce se jen zeptá. | Porovnání `1437601` a `d487c5e`. Běžné vzorové soubory se neliší. | Hledat jen konkrétní záporná slova. |

#### Vstupy k zopakování

Data jsou vymyšlená. Ulož jako `.csv`, nahraj do Hlídače a v průvodci vyber „Celý soubor: cenné papíry“.

**V – jako výše, jen jiný název sloupce s cenou (R-52).** Správně 9 300 Kč: (50 000 − 10 000 + 70 000 − 48 000) × 15 %. Stačí potvrdit.

```
Date,Type,Symbol,Quantity,Price per share,Currency,Total
2025-01-05,Buy,CEZ,10,1000,CZK,10000
2025-01-10,Buy,AAPL,10,200,USD,48000
2026-03-05,Sell,CEZ,10,5000,CZK,50000
2026-06-10,Sell,AAPL,10,300,USD,70000
```

**N – částka v měně ceny, tři drobné nákupy s poplatkem (R-53).** Správná odpověď je „Ano, je“; rada se zkouší volbou „V souboru není“ a CZK.

```
Date,Type,Symbol,Quantity,Price,Currency,Total
2025-01-05,Buy,CEZ,10,1000,CZK,10000
2025-01-06,Buy,MSFT,100,200,USD,20000
2025-02-03,Buy,KO,0.1,200,USD,21.50
2025-03-03,Buy,KO,0.1,210,USD,22.50
2025-04-03,Buy,KO,0.1,220,USD,23.50
2026-03-02,Sell,CEZ,10,5000,CZK,50000
2026-03-02,Sell,MSFT,100,250,USD,25000
```

**G – pence a libry (R-53).**

```
Date,Type,Symbol,Quantity,Price,Currency,Total
2025-01-05,Buy,CEZ,10,1000,CZK,10000
2025-02-01,Buy,VOD,10000,80,GBX,8000
2026-03-05,Sell,CEZ,10,5000,CZK,50000
2026-06-10,Sell,VOD,10000,100,GBX,10000
```

**O – opce, kterou nástroj nepočítá (R-54).** Druh nevybírej, je ve sloupci. Správná odpověď je „Ano, je“, daň 5 353 Kč.

```
Date,Type,Symbol,Asset Category,Quantity,Price,Currency,Total
2025-01-06,Buy,AAPL,Stock,100,200,USD,20000
2025-03-03,Buy,SAP C200,Stock Option,1,3.5,EUR,350
2026-03-02,Sell,AAPL,Stock,100,250,USD,25000
```

**P – polovina dolarových řádků sedí (R-55).**

```
Date,Type,Symbol,Quantity,Price,Currency,Total
2025-01-05,Buy,CEZ,10,1000,CZK,10000
2026-03-05,Sell,CEZ,10,5000,CZK,50000
2025-01-10,Buy,MSFT,1,400,USD,400
2025-02-10,Buy,KO,10,60,USD,600
2025-01-10,Buy,AAPL,10,200,USD,48000
2026-06-10,Sell,AAPL,10,300,USD,70000
```

**E – prázdná částka (R-56).** Po nahrání zvol „V souboru není“ a CZK.

```
Date,Type,Symbol,Quantity,Price,Currency,Total
2025-01-05,Buy,CEZ,10,1000,CZK,10000
2025-01-10,Buy,AAPL,10,200,USD,48000
2025-01-10,Buy,MSFT,10,100,USD,
2026-03-05,Sell,CEZ,10,5000,CZK,50000
2026-06-10,Sell,MSFT,10,3000,USD,
```

**F – sloupec „Filled“ (R-57).**

```
Date,Type,Symbol,Filled,Price,Currency,Total
2025-01-05,Buy,CEZ,10,1000,CZK,10000
2025-01-10,Buy,AAPL,10,200,USD,48000
2026-03-05,Sell,CEZ,10,5000,CZK,50000
2026-06-10,Sell,AAPL,10,300,USD,70000
```

### Kontrolní příklady
| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| T po radě (CZK) | příjem 73 000 Kč je pod limitem, daň 0 Kč | 73 000 Kč, 0 Kč | ano |
| U po radě, simulace 10 AAPL po 20 000 | (152 000 + 1 000) × 15 % = 22 950 Kč | 22 950 Kč | ano |
| Dva sloupce „Currency“, správný | (40 000 + 22 000) × 15 % = 9 300 Kč | 9 300 Kč | ano |
| O, „Ano, je“ | (25 000 × 20,737 − 20 000 × 24,137) × 15 % = 5 353 Kč | 5 353 Kč | ano |
| N, „Ano, je“ | (35 685 + 40 000) × 15 % = 11 353 Kč | 11 353 Kč | ano |
| N po radě (CZK) | 11 353 Kč | 0 Kč | **ne (R-53)** |
| V | 9 300 Kč | 50 863 Kč | **ne (R-52)** |
| G, kterákoli cesta | (39 830 + 40 000) × 15 % = 11 975 Kč | 0 / 170 885 / 0 Kč | **ne (R-53)** |
| P | 9 300 Kč | 50 863 Kč | **ne (R-55)** |
| E po radě | (628 950 − 24 343 + 40 000) × 15 % = 96 691 Kč | 0 Kč | **ne (R-56)** |
| F po radě s měnou | 9 300 Kč | 0 Kč | **ne (R-57)** |

### Co se nepodařilo zkontrolovat
- Skutečné výpisy z žádné burzy ani brokera. Všechny soubory jsou vymyšlené, takže nevím, jak časté jsou zápisy z R-52 až R-57.
- Zkoušky na 6 000 a 4 000 náhodných souborech, které popisují autoři oprav (skripty nejsou v repozitáři). Udělal jsem jen vlastní menší.
- Kontrolu přístupnosti a šířky 360 px na všech stránkách (`npm run kontrola`) a rychlost stránek.
- DAC8 zrcadlo jsem v prohlížeči neproklikával zvlášť; průvodce má společný s Hlídačem a jeho testy v prohlížeči prošly.
- Ostatní opravy z `ec3033f` (R-50, R-45, R-35, R-44) a stav zákona DAC8.

## Stav oprav po nezávislé kontrole R-49 (2026-12-31)

Na Davidův pokyn „Opravit R-52 a R-53“ opravovala session, která dělala kolo 5 a první opravu R-49. **Tuhle opravu zatím nikdo nezávisle nezkontroloval.** Nálezy R-54 až R-58 zůstávají otevřené.

| ID | Stav | Co se změnilo | Jak ověřeno |
|---|---|---|---|
| R-52 | Opraveno, s výhradou níže | Běžné názvy ceny za kus („Price per share“, „Unit price“, „Cena za akcii“, „Cena za ks“, „Jednotková cena“ a další) se přiřadí samy. Když průvodce cenu nepřiřadí, kontrola měny ji stejně hledá podle názvu („Kurs“, „Rate“, „Price (USD)“, „Avg price“…) a když žádný neodpovídá, podle toho, že množství × hodnota aspoň u dvou řádků vychází jako částka. Takto nalezený sloupec slouží jen ke kontrole, nic se z něj nepočítá. Kontrola tak běží i tehdy, když uživatel cenu za kus zruší. | Vstup V: tlačítko zamčené (dřív odemčené a tiše 50 863 Kč), po výběru korun 9 300 Kč. |
| R-53 | Opraveno | „Nejspíš CZK“ se píše jen tehdy, když se částka od ceny liší násobně. U malého rozdílu text říká, že to může být poplatek nebo zaokrouhlení (pak „Ano, je“), nebo jiná měna. Kdo vybere měnu, které odporuje jiný sloupec v souboru, dostane další otázku. Cena v pencích s částkou v librách se spočítá správně a průvodce to napíše. | Vstup N: s „Ano, je“ 11 353 Kč, po volbě korun tlačítko zamčené. Vstup G: 11 975 Kč bez otázky. |

| Kontrola | Výsledek |
|---|---|
| `npm test` | 1158 z 1158. Nové testy jsou v `revize-02-kolo6.test.js`, na kódu před opravou většina z nich padá. Žádné starší očekávání se neměnilo |
| Testy v prohlížeči (celý web, v kopii mimo repozitář) | 260 z 260, nový je 1 |
| Kontrola webu s vypsanými stránkami | 33 stránek bez chyby |
| 8 000 náhodných souborů s různými názvy ceny a matoucími sloupci | částka v korunách a cizí obchod: bez otázky jich před opravou prošlo 3 256 z 3 520, po opravě 0; po výběru korun zůstaly částky vždy jako v souboru. Částka v měně ceny: žádná otázka před ani po (3 530 souborů) |
| 25 vymyšlených výpisů běžného rozložení a 4 vzorové soubory | chovají se stejně jako před opravou |

**Kde to dál nepomůže.** Když se sloupec s cenou jmenuje tak, že ho nejde poznat, a v souboru není aspoň dvojice obchodů, u kterých množství × cena vychází (třeba všechny obchody v dolarech a částka v korunách), nástroj se na měnu nezeptá. Kdo na otázku odpoví „Ano, je“, i když to není pravda, dostane špatnou daň. Kontrola nově běží i na soubory s jinak pojmenovanou cenou, takže se na ně může vztahovat i nadbytečná otázka popsaná v R-54.

## Kontrola oprav R-52 a R-53 – 2026-12-31
Kontroloval: samostatný agent, který opravu nepsal · Commit: `8ee8850`

Porovnával jsem se stavem před opravou (`10ff101`). Všechny zkoušky běžely v kopii mimo repozitář, data jsou vymyšlená.

### Verdikt
**Pustit po opravách**

Vstupy V, N a G z minulé kontroly se teď chovají správně, v prohlížeči i v testech, a žádný z běžných výpisů, které jsem zkoušel, se nezhoršil. Stejně špatná daň jako u R-52 ale dál vyjde **bez jakéhokoli upozornění**, když má sloupec s cenou v názvu některé z asi čtyřiceti slov, která oprava schválně přeskakuje: například „Price excl. fees“, „Cena bez poplatku“, „Hodnota za kus“ nebo „Value per share“ (R-59). Popis opravy přitom tvrdí, že se taková cena pozná aspoň podle čísel; to pro tyto názvy neplatí. Oprava navíc přinesla tři nové, méně závažné potíže: zbytečnou otázku u správných souborů se sloupcem jako „Rate“ nebo „Kurz přepočtu“, radu, která u dvou sloupců s měnou posílá uživatele tam a zpět, a pence, které se spočítají správně jen tehdy, když nástroj cenu pozná sám.

### Drží opravy?

| ID | Drží? | Jak ověřeno |
|---|---|---|
| R-52 | **Zčásti** | Vstup V v prohlížeči na šířce 375 px: tlačítko zamčené, po radě (koruny) daň 9 300 Kč. Z 65 názvů sloupce, které jsem vymyslel, se průvodce před opravou zeptal u 1, po opravě u 43. U 22 zůstává ticho a špatná daň: 4 jsem zvolil schválně jako názvy, které cenou za kus nebývají (například „Target price“), zbylých 18 je v R-59. Když jsou v souboru jen cizí obchody a cena má název, který nic neříká („Fill“, „Unit“, „Quote“), ticho zůstává taky; to autor opravy sám uvádí. |
| R-53, rada (vstup N) | Ano | Prohlížeč, 375 px: text už nenavádí na koruny a říká, kdy zvolit „Ano, je“; po něm daň 11 353 Kč. Kdo přesto vybere koruny, dostane druhou otázku a tlačítko zůstane zamčené. Zpátky na sloupec „Currency“ a „Ano, je“ vede ke správným 11 353 Kč, slepá ulička tu není. |
| R-53, pence (vstup G) | **Zčásti** | Prohlížeč, 375 px: bez otázky 11 975 Kč. Částka opravdu v pencích dává stejných 11 975 Kč, zlomky akcií, smíšené řádky i poplatek ve vlastním sloupci vycházejí správně. Funguje to ale jen tehdy, když nástroj sloupec s cenou přiřadí sám, viz R-62. |
| Stránka | V pořádku | U všech zkoušek v prohlížeči stránka nepřetéká, v konzoli nic, žádný požadavek mimo stránku. |
| `npm test` | 1158 z 1158 | |
| `npm run build` | v pořádku, 34 souborů | |
| Testy v prohlížeči | 260 z 260 | |
| Kontrola webu (`npm run kontrola`) | 33 stránek bez chyby | |
| Čtyři vzorové soubory a 20 vymyšlených výpisů po vzoru běžných burz a brokerů | Nezhoršeno | 17 se chová stejně jako před opravou, 2 jsou lepší (cena „Price per share“ se nově použije), 1 má novou zbytečnou otázku (R-60). |

**Nové testy.** Očekávané částky 9 300, 11 353 a 11 975 Kč se shodují s mým výpočtem. Na kódu před opravou padá 8 z 12 nových testů a nový test v prohlížeči; zbylé 4 jsou pojistky, které mají procházet i dřív. Slabina je v R-63.

**Otevřené nálezy R-54 až R-58.** R-55 a R-58 se nezměnily. R-54 je širší (autor to uvádí; nový druh popisuji jako R-60). R-56 a R-57 se nově týkají i souborů s cenou pod nově poznanými názvy: vstup F s „Unit price“ dá po radě 0 Kč a dva řádky mezi nerozpoznanými, stejně jako dřív s „Price“.

### Nálezy

Počty: 0 kritických, 1 vysoký, 4 střední, 1 nízký. Vstupy jsou pod tabulkou.

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-59 (zbytek R-52; bylo už před opravou) | **Vysoká** | hledání ceny, kterou průvodce nepřiřadil (`NE_CENA` a `kandidatiCeny` v `src/js/vypisy/navrh-sloupcu.js`) | **Cena s „nevhodným“ slovem v názvu se nezkontroluje vůbec.** Seznam slov, podle kterých se má vyřadit kurz měny nebo poplatek, vyřadí i skutečnou cenu, a to i z druhé pojistky (porovnání čísel). Ticho zůstává u: „Price excl. fees“, „Price (excl. fee)“, „Cena bez poplatku“, „Hodnota za kus“, „Value per share“, „Unit value“, „Share value“, „Jednotková hodnota“, „Hodnota podílu“, „Amount per share“, „Price at time of trade“, „Close price“, „Market price“, „Limit price“, „Price in currency“, „Price (local currency)“, „Cena (měna)“, „Trade value per unit“. Podle definice je to špatný výsledek bez varování, tedy kritická chyba. Dávám vysokou jako u R-49 a R-52: musí se sejít takový název ceny, částka v korunách u cizího obchodu a obecný sloupec „Currency“, a burzu, která to tak má, neznám. Oproti stavu před opravou je to výrazně užší. | Vstup W: tlačítko odemčené, žádná otázka ani poznámka, daň **50 863 Kč** místo **9 300 Kč**. Krypto vstup K: **51 762 Kč** místo **3 675 Kč**. Stejně před opravou i po ní. | Seznam vyřazovacích slov používat jen při hledání podle názvu. Porovnání čísel (množství × hodnota = částka aspoň u dvou řádků) nechat běžet nad všemi číselnými sloupci. A jak už navrhla minulá kontrola: když je ve sloupci s měnou víc měn a cenu nástroj nenašel, zeptat se, v jaké měně je částka. |
| R-60 (nové po opravě) | Střední | tamtéž a `otazkaNaMenu` v `src/js/vypisy/formaty.js` | **Správný soubor, který se dřív načetl bez otázky, se zamkne kvůli sloupci, který cena není.** Stane se to, když průvodce cenu nepřiřadil a v souboru je jiný sloupec se slovem price, cena, kurz nebo rate: kurz měny („Rate“, „Kurz přepočtu“, „Přepočítací kurz“, „Kurz USD/CZK“), „Last price“, „Open price“, „Purchase price“, „Price change“ nebo cena přepočtená na koruny („Price in CZK“, „Cena v Kč“). Otázku spustí kterýkoli takový sloupec, i když jiný sedí přesně. Text pak ukazuje nesmyslný součin (počet kusů × kurz měny). U ceny v korunách navíc radí „nejspíš CZK, tam to vychází“, a kdo poslechne, dostane špatnou daň bez dalšího upozornění. Správná odpověď „Ano, je“ v nabídce je. Střední proto, že se nástroj ptá a běžné výpisy, které jsem zkoušel, cenu přiřazenou mají. | Vstup R1: před opravou bez otázky 11 353 Kč; po opravě zamčeno, „Na řádku 2 je 10 × 1 = 10, ale částka je 10 000“. Vstup R4: po radě **0 Kč** místo **11 353 Kč**. V mé náhodné zkoušce (1 200 správných souborů bez přiřazené ceny, do kterých jsem takové sloupce sám přidával) se nová otázka objevila u 366; u souborů s přiřazenou cenou u žádného ze 600. | Když aspoň jeden z nalezených sloupců sedí u všech měn, neptat se. Sloupec, kde je u korunových řádků samá jednička nebo všude stejné číslo, je kurz měny, ne cena. |
| R-61 (nové po opravě) | Střední | rada u otázky „v rozporu s jiným sloupcem“ (`rozporMeny`, `napovedaMeny`) | **U dvou sloupců s měnou posílá rada tam a zpět.** Když částka vychází jako množství × cena a v souboru je druhý sloupec s měnou (třeba „Payment currency“ nebo „Měna vypořádání“ s korunami), průvodce u správné volby napíše „částka pak nejspíš není v měně USD“ a doporučí druhý sloupec. Po jeho výběru napíše totéž obráceně. Tlačítko odemkne jen „Ano, je“, které text ani v jednom případě nedoporučuje. Před opravou stačilo vybrat sloupec. Nová otázka je přitom užitečná, když uživatel vybere sloupec špatný; vadí jen to, že tvrdí, co neví. | Vstup P1: se sloupcem „Currency“ správně 11 353 Kč; rada vede na „Payment currency“, tam by vyšlo 0 Kč, a odtud zase zpět. | Psát neutrálně: „U tohoto řádku jsou v souboru dvě měny. Částka vychází jako množství × cena, je tedy v měně ceny. Vyber sloupec, který říká měnu ceny, nebo potvrď.“ |
| R-62 (zbytek R-53) | Střední | pravidlo pro pence (`porovnejSoucin`, `prevedMapovanim`) | **Pence a libry se spočítají správně jen tehdy, když průvodce cenu přiřadil sám.** Když se sloupec jmenuje třeba „Price (GBX)“, „Price (pence)“ nebo „Avg price“, nástroj se sice nově zeptá (dřív mlčel a dal 0 Kč), ale žádná rada nevede ke správnému výsledku: „Ano, je“ dá 0 Kč, rada na koruny vede k druhé otázce a ta zpět k první. Správná cesta je vybrat ten sloupec ručně u pole „Cena za kus“; to text nikde neříká. | Vstup PC: „Ano, je“ **0 Kč** místo **11 975 Kč**; po ručním výběru ceny 11 975 Kč. | U měny v setinách (GBX, GBp) zkoušet stonásobek i u ceny nalezené jen ke kontrole, nebo v textu poradit: „Vyber tento sloupec u pole Cena za kus.“ |
| R-63 | Střední | `test/sdilene/vypisy/revize-02-kolo6.test.js` a oddíl „Stav oprav po nezávislé kontrole R-49“ | **Testy „zbytečná otázka nevznikne“ zkoušejí jen názvy, které jsou na seznamu výjimek** („Exchange rate“, „Kurz ČNB“, „Market price“…). Samotné „Rate“ je v témže souboru bráno jako cena. Chybí test dvou sloupců s měnou, pencí s nepřiřazenou cenou a ceny s vyřazeným slovem. Test v prohlížeči se jmenuje „neobvyklý název ceny“, ale zkouší běžný „Price per share“ a neověřuje daň, jen součet prodejů. Dvě tvrzení v popisu opravy neplatí obecně: že se nepojmenovaná cena pozná podle čísel (R-59) a že u správných souborů nepřibyla žádná otázka (R-60). | Vstupy W, R1, P1, PC níže. | Doplnit tyto čtyři vstupy jako testy a tvrzení v popisu opravit. |
| R-64 | Nízká | pravidlo pro pence, hraniční případy | Drobný obchod, kde je poplatek v částce větší než obchod sám (5 akcií po 80 pencích, zaplaceno 9 liber), se dál dělí stem; průvodce na ty řádky upozorní poznámkou. Cena v pencích, částka v eurech a poplatek přes 14 % obchodu u většiny řádků: dřív otázka, teď žádná a částka se vezme jako libry (velmi nepravděpodobné, jde o obchody za pár set korun). Hláška „Částky jsou v „GBX“… Vyber, v jaké měně je poplatek“ si protiřečí s novou poznámkou „částka už je v GBP“. | Vstup PD: 11 974 Kč místo 11 942 Kč. | U řádku s měnou v setinách, který nesedí ani jedním způsobem, se zeptat. Hlášku o poplatku přepsat. |

#### Vstupy k zopakování

Ulož jako `.csv`, nahraj do Hlídače a v průvodci vyber „Celý soubor: cenné papíry“ (u vstupu K kryptoaktiva).

**W – cena „Price excl. fees“ (R-59).** Stačí potvrdit. Správně 9 300 Kč: (50 000 − 10 000 + 70 000 − 48 000) × 15 %.

```
Date,Type,Symbol,Quantity,Price excl. fees,Currency,Total
2025-01-05,Buy,CEZ,10,1000,CZK,10000
2025-01-10,Buy,AAPL,10,200,USD,48000
2026-03-05,Sell,CEZ,10,5000,CZK,50000
2026-06-10,Sell,AAPL,10,300,USD,70000
```

**K – krypto, česky, „Cena bez poplatku“ (R-59).** Částka je v korunách. Správně 3 675 Kč: (170 100 − 150 600 + 25 000 − 20 000) × 15 %.

```
Datum,Typ,Kryptoměna,Množství,Cena bez poplatku,Měna,Celkem
2025-01-06,Nákup,ETH,2,3000,EUR,150600
2025-01-07,Nákup,ADA,1000,20,CZK,20000
2025-01-08,Nákup,SOL,10,4000,CZK,40000
2026-03-02,Prodej,ETH,2,3500,EUR,170100
2026-03-03,Prodej,ADA,1000,25,CZK,25000
```

**R1 – správný soubor bez ceny, sloupec „Rate“ je kurz měny (R-60).** Správně 11 353 Kč, před opravou bez otázky.

```
Date,Type,Symbol,Quantity,Currency,Total,Rate
2025-01-05,Buy,CEZ,10,CZK,10000,1
2025-01-06,Buy,MSFT,100,USD,20000,24.137
2026-03-02,Sell,CEZ,10,CZK,50000,1
2026-03-02,Sell,MSFT,100,USD,25000,20.737
```

**R4 – správný soubor, cena je jen přepočtená na koruny (R-60).** Správně 11 353 Kč. Rada se zkouší volbou „V souboru není“ a CZK.

```
Date,Type,Symbol,Quantity,Currency,Total,Price in CZK
2025-01-05,Buy,CEZ,10,CZK,10000,1000
2025-01-06,Buy,MSFT,100,USD,20000,4827.4
2026-03-02,Sell,CEZ,10,CZK,50000,5000
2026-03-02,Sell,MSFT,100,USD,25000,5184.25
```

**P1 – dva sloupce s měnou (R-61).** U pole Měna protihodnoty vyber „Currency“. Správně 11 353 Kč.

```
Date,Type,Symbol,Quantity,Price,Currency,Total,Payment currency
2025-01-05,Buy,CEZ,10,1000,CZK,10000,CZK
2025-01-06,Buy,MSFT,100,200,USD,20000,CZK
2026-03-02,Sell,CEZ,10,5000,CZK,50000,CZK
2026-03-02,Sell,MSFT,100,250,USD,25000,CZK
```

**PC – vstup G s cenou „Price (GBX)“ (R-62).** Správně 11 975 Kč.

```
Date,Type,Symbol,Quantity,Price (GBX),Currency,Total
2025-01-05,Buy,CEZ,10,1000,CZK,10000
2025-02-01,Buy,VOD,10000,80,GBX,8000
2026-03-05,Sell,CEZ,10,5000,CZK,50000
2026-06-10,Sell,VOD,10000,100,GBX,10000
```

**PD – vstup G a dva drobné obchody s poplatkem v částce (R-64).** Do vstupu G z minulé kontroly přidej řádky `2025-02-03,Buy,VOD,5,80,GBX,9` a `2026-06-11,Sell,VOD,5,100,GBX,2`.

### Kontrolní příklady
Očekávanou daň jsem spočítal ručně z kurzů ČNB přiložených v nástroji dřív, než jsem se podíval na výsledek. Kurzy: USD 6. 1. 2025 = 24,137 a 2. 3. 2026 = 20,737; GBP 31. 1. 2025 = 30,095 (platí pro sobotu 1. 2.) a 10. 6. 2026 = 28,059.

| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| V po radě (koruny), prohlížeč | 9 300 Kč | 9 300 Kč, „Letos prodáno za 120 000 Kč“ | ano |
| V s cenou „Fill price“ po radě, prohlížeč | 9 300 Kč | 9 300 Kč | ano |
| N, „Ano, je“, prohlížeč | (25 000 × 20,737 − 20 000 × 24,137 + 40 000) × 15 % = 11 353 Kč | 11 353 Kč | ano |
| N, koruny | má se zeptat znovu | zamčeno, druhá otázka | ano |
| G bez zásahu, prohlížeč | (10 000 × 28,059 − 8 000 × 30,095 + 40 000) × 15 % = 11 975 Kč | 11 975 Kč | ano |
| G s částkami v pencích (800 000 a 1 000 000) | 11 975 Kč | 11 975 Kč | ano |
| G s poplatkem 10 a 12 liber ve sloupci „Fee“, měna poplatku GBP | (9 988 × 28,059 − 8 010 × 30,095 + 40 000) × 15 % = 11 879 Kč | 11 879 Kč | ano |
| Jen dva řádky VOD ze vstupu G | 39 830 × 15 % = 5 975 Kč | 5 975 Kč | ano |
| Soubor bez částky, cena „Unit price“ (100 MSFT po 200 a 250 USD) | 35 685 × 15 % = 5 353 Kč | 5 353 Kč (před opravou částky chyběly) | ano |
| W | 9 300 Kč | 50 863 Kč bez otázky | **ne (R-59)** |
| K | 3 675 Kč | 51 762 Kč bez otázky | **ne (R-59)** |
| Jen cizí obchody, cena „Fill“, částka v korunách (AAPL 48 000 → 70 000, MSFT 49 000 → 55 000) | 28 000 × 15 % = 4 200 Kč | 39 442 Kč bez otázky | **ne** (autor uvádí jako známou mez) |
| R1 | 11 353 Kč bez otázky | zamčeno; po „Ano, je“ 11 353 Kč | otázka navíc (R-60) |
| R4 po radě | 11 353 Kč | 0 Kč | **ne (R-60)** |
| P1 se sloupcem „Currency“ | 11 353 Kč | zamčeno, rada vede na 0 Kč; po „Ano, je“ 11 353 Kč | matoucí rada (R-61) |
| PC, „Ano, je“ | 11 975 Kč | 0 Kč | **ne (R-62)** |
| PD | 11 942 Kč | 11 974 Kč | **ne (R-64)** |

### Co se nepodařilo zkontrolovat
- Skutečné výpisy z žádné burzy ani brokera. Všechno jsou vymyšlené soubory, takže nevím, jak často se názvy z R-59 a sloupce z R-60 v praxi vyskytují.
- Zkoušku na 8 000 náhodných souborech, kterou popisuje autor (skript není v repozitáři). Udělal jsem vlastní na 5 400 souborech s jinými názvy sloupců; jeho čísla proto nepotvrzuji ani nevyvracím, jen neplatí pro mé názvy.
- DAC8 zrcadlo jsem v prohlížeči neproklikával zvlášť. Průvodce má společný s Hlídačem a jeho testy v prohlížeči prošly.
- Jiné měny v setinách než GBX a GBp (ZAc, ILA) a jiné prohlížeče než Chromium.
- Šířku 360 px a rychlost stránek mimo to, co hlídá `npm run kontrola`.

## Stav oprav R-54 až R-57 (2026-12-31)

Na Davidův pokyn „Opravit R-54 až R-57“ opravovala stejná session jako po kolech 3, 4 a 5 (druhá část). **Tuhle opravu zatím nikdo nezávisle nezkontroloval.** Tím jsou opravené všechny střední nálezy z kontroly opravy R-49. Nízké nálezy R-20, R-46, R-47, R-48, R-51 a R-58 zůstávají otevřené.

Oprava vznikala souběžně s kontrolou oprav R-52 a R-53 (oddíl výše) a její nálezy neřeší. Vstupy W, K, R1, R4, P1 a PC z té kontroly dávají po téhle opravě stejný výsledek jako před ní, takže vysoký nález R-59 a střední R-60 až R-63 platí dál. U vstupu PD (R-64) se průvodce na drobné řádky nově zeptá, spočítaná daň se nezměnila.

| ID | Stav | Co se změnilo | Jak ověřeno |
|---|---|---|---|
| R-54 | Opraveno, s výhradou níže | Opce, dluhopisy a další druhy, které nástroj nepočítá, se do porovnání částky s cenou neberou, pokud je druh v souboru. Směna, u které je cena v kryptu a částka v běžné měně nebo naopak, taky ne. Na malý rozdíl se průvodce neptá, když ho jiná měna způsobit nemůže: nákupy vycházejí výš a prodeje níž, větší obchod v téže měně sedí přesně, nebo je cena levné mince hrubě zaokrouhlená. Tyhle řádky jen vypíše v poznámce. U stonásobného rozdílu otázka řekne, že to může být opce, dluhopis nebo cena v pencích. | Vstup O: bez otázky, daň 5 353 Kč. Vstup N: bez otázky, s poznámkou k řádkům 4, 5 a 6, daň 11 353 Kč. |
| R-55 | Opraveno | Průvodce se zeptá a zamkne tlačítko i tehdy, když se násobně liší jen některé řádky v jedné měně. Otázka vypíše čísla řádků a poradí opravit měnu v souboru. Neptá se na řádky, u kterých rozdíl vysvětluje jiný sloupec s měnou, ani na ty, které se stejně nezapočítají. Když nástroj cenu za kus nepřiřadil a nesedí jen prodeje (může to být průměrná nákupní cena), řádky jen vypíše. | Vstup P: tlačítko zamčené (dřív odemčené a 50 863 Kč), po opravě měny v souboru 9 300 Kč. |
| R-56 | Opraveno | Nákup, prodej nebo směna bez částky, u kterých je cena za kus podle jiného sloupce v jiné měně než vybraná měna částky, se nezapočítají. Průvodce to řekne předem a u řádku je důvod i s radou doplnit částku. Platí i pro výpis se dvěma sloupci s měnou a pro pence a libry. | Vstup E po volbě korun: řádky 4 a 6 mezi nerozpoznanými s důvodem (dřív tiše v korunách). Po doplnění částek 95 400 Kč. |
| R-57 | Opraveno | U výpisu s provedeným množstvím („Filled“) se cizí obchody s částkou v korunách neodmítají. Částka za celý pokyn se u nich pozná podle toho, že se od ceny liší jinak než u ostatních obchodů v téže měně, nebo podle sloupce se zadaným množstvím. Když to nejde ověřit, průvodce na řádek upozorní, nebo ho nezapočítá. Hláška nově říká i to, jakou měnu vybrat. | Vstup F po volbě korun: 9 300 Kč a žádný nerozpoznaný řádek (dřív 0 Kč a 2 nerozpoznané). |

### Co jsem při opravě našel a rovnou opravil

Tyhle chyby udělaly první verze oprav. Do repozitáře se nedostaly a hlídají je testy.

- Jediný cizí obchod ve výpisu s „Filled“ by se započítal bez upozornění, i když není s čím ověřit, že částka nepatří k celému pokynu.
- Výpis bez částky celkem se správně vybranou měnou ceny by řádky odmítal.
- Sloupec „Amount“ s penězi by se u výpisu s „Filled“ bral jako zadané množství.

### Změněná očekávání v dřívějších testech

Žádný test se nevypnul ani nesmazal. Změnila se tři místa, protože to nálezy přímo žádají:

- „R-49: jediný nesedící řádek“: dřív stačila poznámka, teď se čeká otázka (R-55).
- „R-53: u malého rozdílu průvodce nenavádí na koruny“: vstup N se už neptá (R-54). Znění otázky se proto zkouší na témže vstupu bez dvou velkých obchodů. Daň 11 353 Kč se kontroluje dál.
- Stejná úprava vstupu v testu v prohlížeči k R-52 a R-53.

### Výsledky kontrol po opravách

| Kontrola | Výsledek |
|---|---|
| `npm test` (výpočty) | 1182 z 1182, nových je 24. Na kódu před opravou jich 19 padá, zbylých pět hlídá, že se nezměnilo, co fungovalo |
| `npm run build` | v pořádku, 34 souborů |
| Testy v prohlížeči (celý web) | 261 z 261, nový je 1 |
| Přístupnost, šířka 360 px, chyby v konzoli, cizí požadavky, ukázka bez JavaScriptu | 33 stránek bez chyby |
| Nová zkouška na 6 000 náhodných souborech 11 druhů (poplatek v částce, opce, směny, levné mince, prázdné částky, „Filled“, částky zčásti v korunách, euro místo dolaru…) | Špatný výsledek bez otázky i bez poznámky: před opravou 94 souborů, po opravě 0. Jen s poznámkou: 134 → 18. Zbytečná otázka u opcí 298 → 0, u směn 543 → 0, u levných mincí 432 → 1, u poplatků 250 → 193. Euro místo dolaru se pozná stejně jako dřív |
| Dřívější zkoušky na 6 000, 6 000 a 4 000 náhodných souborech | beze změny: žádná špatná částka, žádný ztracený řádek, stejně otázek jako před opravou |
| Průvodce se vstupy P a E na šířce 375 px | prohlédnuto na snímku, stránka nepřetéká |

Nekontrolovalo se: skutečné výpisy (žádné nemám), rychlost stránek (Lighthouse) a běh automatu na kurzy.

### Co zůstává otevřené

- Zbytečná otázka zůstává tam, kde poplatek od jiné měny rozlišit nejde: třeba samé drobné nákupy s poplatkem a žádný větší obchod v téže měně. Stačí na ni odpovědět „Ano, je“.
- Opce bez sloupce s druhem vypadá jako akcie s částkou v jiné měně, průvodce se proto zeptá.
- Kdo má částky v korunách a většinu obchodů v cizí měně, potvrzuje měnu dvakrát: nejdřív vybere koruny a pak odpoví „Ano, je“. Bylo to tak i před touhle opravou.
- Když je ve výpisu s „Filled“ jediný obchod v cizí měně a zadané množství chybí, nejde ověřit, že částka je jen za provedenou část. Průvodce na to upozorní poznámkou.

### Na co se zaměřit při příští kontrole

- Vstupy N, O, P, E a F a soubory, které kombinují víc těchto situací najednou.
- Jestli pravidla pro malé rozdíly (R-54) nepustí bez otázky částku v podobné měně.
- Opravy R-50, R-45, R-35, R-44, R-52 a R-53, které taky zatím nikdo nezávisle neprošel.

## Pojistka k R-52 a R-59: otázka, když měnu částky není čím ověřit (2026-12-31)

Na Davidův pokyn „Opravit nálezy R-52 až R-57“ pracovala session, která stavěla krok 02 a opravovala kola 1 až 3. Žádnou z kontrol výše nedělala. **Tuhle změnu zatím nikdo nezávisle nezkontroloval.**

Než svou opravu odeslala, opravily tytéž nálezy dvě jiné session (oddíly „Stav oprav po nezávislé kontrole R-49“ a „Stav oprav R-54 až R-57“). Platí jejich verze, moje se do repozitáře nedostala. Z mé opravy je tu jen jedna věc, kterou jejich verze neměla: druhá půlka doporučení u R-52 („pro jistotu: když je ve sloupci s měnou víc měn a cenu za kus nástroj nemá, zeptat se“). Právě ta chybějící pojistka je příčina tichého špatného výsledku v R-59.

| ID | Stav | Co se změnilo | Jak ověřeno |
|---|---|---|---|
| R-52 (zbytek) a R-59 | Tichý špatný výsledek odstraněn, příčina R-59 ne | Když se v souboru nenajde cena za kus (ani jen ke kontrole) nebo u některé cizí měny nejde porovnat ani jeden řádek, průvodce zamkne tlačítko a zeptá se, jestli je částka opravdu v měnách ze sloupce. Text vysvětlí, že některé výpisy mají u obchodu měnu akcie a částku celkem v měně účtu, a poradí, kde vybrat jednu měnu pro celý soubor nebo sloupec s cenou. Ptá se, když je měn víc, a u cenných papírů i u jediné cizí měny. Neptá se u korun, u krypta s jedinou měnou, u směny krypta za krypto, u sloupce „Total Currency“, u vzorové šablony, když je cena přiřazená a když uživatel zvolil jednu měnu pro celý soubor. Seznam slov z R-59 (`NE_CENA`) jsem neměnil: cena „Price excl. fees“ se dál nepozná jako cena, jen už neprojde bez otázky. | Vstup W: zamčeno (dřív odemčeno a 50 863 Kč), po radě 9 300 Kč. Všech 18 názvů z R-59 stejně. Vstup K: zamčeno, po radě 3 675 Kč. Soubor úplně bez sloupce s cenou: zamčeno, po radě 9 300 Kč. |
| R-60 až R-64 | Neopraveno | V pokynu nebyly. Vstupy R1, R4, P1 a PC se chovají stejně jako před touhle změnou. | – |

**Změněná očekávání v dřívějších testech** (žádný test se nevypnul ani nesmazal):

- `formaty.test.js`, „číslo „45,000“ bez dalšího vodítka“: po výběru desetinné značky zbývá ještě otázka na měnu, protože soubor má dolary a žádnou cenu za kus.
- `revize-02-kolo6.test.js`, „kurz, limitní nebo tržní cena…“: soubor má dvě měny a žádnou cenu, test čekal „žádná otázka“, teď čeká otázku bez příkladu. Že se kurz 24,3 nebere jako cena za kus, hlídá dál.

**Výsledky kontrol:**

| Kontrola | Výsledek |
|---|---|
| `npm test` | 1189 z 1189, nových 7 (`revize-02-bez-ceny.test.js`). Na kódu před změnou jich 6 padá |
| `PATH_PREFIX=/ceske-kalkulacky/ npm run build` | bez chyby, 34 souborů |
| `npm run test:e2e` (celý web) | 262 z 262, nový je 1 (vstup W na šířce 375 px, stránka nepřetéká) |
| `npm run kontrola` | 33 stránek bez chyby |
| 1 200 náhodných souborů bez použitelné ceny, test je v repozitáři (poslední v `revize-02-bez-ceny.test.js`) | Když průvodce nezamkne, je každá částka ve správné měně |
| 18 000 náhodných souborů mimo repozitář (tři začátky po 6 000; cena přiřazená, cena jen ke kontrole, soubor bez ceny) | Soubor bez sloupce s cenou a s částkou v jiné měně, než říká sloupec: bez otázky před změnou 276 z 737, po změně 0. Soubor s cenou a částkou v měně ceny: žádná nová otázka |
| Rychlost stránek (Lighthouse) | neměřeno, měnil se jen kód průvodce |

**Co to stojí.** Otázka přibude i u souboru, který je v pořádku: výpis ve víc měnách (nebo cenné papíry v jedné cizí měně) bez ceny za kus. Stojí jedno kliknutí na „Ano, je“. V náhodné zkoušce to byla zhruba polovina takových souborů. Jestli má pojistka zůstat i u jediné cizí měny, může rozhodnout David; u víc měn ji doporučila revize.

**Co jsem při zkoušce viděl a neopravoval** (pravidlo z opravy R-54 a R-55, není to nový nález z kontroly): když cenu za kus průvodce nepřiřadil a má ji jen ke kontrole („Avg price“, „Px“, „Kurs“) a násobně nesedí jen prodeje, tlačítko zůstane odemčené a průvodce jen vypíše poznámku s čísly řádků. V náhodné zkoušce tak prošlo s poznámkou 75 z 6 000 souborů, u kterých byla část částek v korunách. Bez poznámky žádný.

**Na co se zaměřit při kontrole:** jestli nová otázka nepadá u běžných výpisů zbytečně (hlavně krypto se směnami a výpisy bez ceny za kus); jestli je text otázky srozumitelný; R-59 až R-64 zůstávají otevřené s výjimkou tichého výsledku u R-59.

## Stav oprav R-60 až R-63 (2026-12-31)

Na Davidův pokyn „Opravit R-60 až R-63“ je opravila session, která dělala i opravy R-54 až R-57. **Tuhle opravu zatím nikdo nezávisle nezkontroloval.** Oddíly výše jsem neměnil. Skutečné výpisy nemám, všechna data jsou vymyšlená.

| ID | Stav | Co se změnilo | Jak ověřeno |
|---|---|---|---|
| R-60 | Opraveno, čeká na kontrolu | Sloupec, který průvodce jako cenu nepřiřadil, se nejdřív posoudí pro každou měnu zvlášť. Kurz měny („Rate“, „Kurz“, „Kurz USD/CZK“), změna ceny a cena z jiného dne už otázku s nesmyslným součinem nevyvolají a nepřebijí skutečnou cenu, ze které částka vychází. U ceny přepočtené na koruny („Price in CZK“, „Cena v Kč“) se čte měna z názvu: když se částka liší právě o kurz, průvodce se neptá. „Nejspíš CZK“ radí jen tam, kde se částka liší správným směrem. | Vstup R4 bez otázky 11 353 Kč; po volbě CZK se zeptá (dřív 0 Kč). Vstup R1: otázka zůstává, protože cena za kus v souboru není (pojistka k R-52), ale bez „10 × 1 = 10“; po „Ano, je“ 11 353 Kč. |
| R-61 | Opraveno, čeká na kontrolu | Když částka vychází z ceny a řádek má v souboru dvě měny, text řekne jen to, co ze souboru plyne: částka je ve stejné měně jako cena za kus. Pak poradí, co vybrat, když je cena v jedné, a co, když je v druhé. Netvrdí už, která to nejspíš není. Když se druhý sloupec jmenuje „Price currency“, neptá se vůbec. | Vstup P1 u obou sloupců; po „Ano, je“ 11 353 Kč. |
| R-62 | Opraveno, čeká na kontrolu | Pravidlo „množství × cena ÷ 100 = částka, takže částka už je v librách“ platí i pro cenu, kterou průvodce nepřiřadil („Price (GBX)“, „Price (pence)“, „Avg price“). U sloupce, který cenou být nemusí, jen při shodě do 5 %. Rozumí i měně GBP s cenou „Price (GBX)“. | Vstup PC bez otázky 11 975 Kč. Částka opravdu v pencích dává totéž. |
| R-63 | Opraveno, čeká na kontrolu | Nový soubor `revize-02-kolo8.test.js` (15 testů): vstupy R1, R4, P1 a PC, názvy kurzu mimo seznam výjimek včetně samotného „Rate“, dva sloupce s měnou, pence a náhodné soubory. Vstup W hlídá `revize-02-bez-ceny.test.js`. Test v prohlížeči „neobvyklý název ceny“ teď zkouší „Fill price“ a přibyl test vstupů P1, PC, R1 a R4 na šířce 375 px. Daň u nich hlídají testy výpočtu, v prohlížeči se ověřuje součet prodejů, protože Hlídač roční daň neukazuje. | Na kódu před opravou padá 14 z 15. |

**Oprava dřívějších tvrzení (R-63).** V oddílu „Stav oprav po nezávislé kontrole R-49“ neplatí obecně dvě věci: že se cena s neznámým názvem pozná podle čísel (R-59: slova na seznamu výjimek ji vyřadí) a že u správných souborů nepřibyla žádná otázka (R-60).

**Kde jsem se odchýlil od doporučení.** U R-60 revize navrhla neptat se, když aspoň jeden sloupec sedí u všech měn. To by schovalo soubor s cenou v dolarech, cenou v korunách a částkou v korunách: sloupec „Price in CZK“ sedí všude, a přesto je částka v jiné měně, než říká „Currency“. Průvodce se tam proto ptá.

**Dvě starší tiché chyby, které jsem při tom našel a opravil** (v žádném nálezu nebyly, vznikly dřív než tahle oprava):

1. Cena „Price in CZK“ nebo „Cena v Kč“, částka taky v korunách, ale u obchodu měna USD. Bez otázky vyšlo 50 863 Kč místo 9 300 Kč. Teď se průvodce zeptá a poradí CZK.
2. Vedle „Currency“ je „Settlement currency“ (nebo „Net currency“) s korunami a částka je v dolarech. Průvodce sloupec s korunami vybral sám a bez otázky vyšlo 0 Kč místo 11 353 Kč. Teď měnu vypořádání sám nevybírá a u „Net currency“ se zeptá.

**Změněná očekávání v dřívějších testech** (žádný test se nevypnul ani nesmazal):

- `revize-02-kolo4.test.js`, dva testy k R-41: po výběru správného sloupce s korunami už druhá otázka nepřijde, protože rozdíl odpovídá kurzu. Výsledná daň je stejná. Že potvrzení platí jen pro jednu měnu, teď hlídá varianta s eurem.
- `revize-02-kolo3.test.js` a test v prohlížeči, oba k R-36: „Currency (2)“ s korunami nechce potvrzení, ze stejného důvodu. Špatně vybraný sloupec s dolary dál zamyká.

### Výsledky kontrol po opravách

| Kontrola | Výsledek |
|---|---|
| `npm test` (výpočty) | 1204 z 1204, nových 15 |
| `npm run build` | v pořádku, 34 souborů |
| Testy v prohlížeči (celý web) | 263 z 263, nový je 1 a dva mají změněný vstup nebo očekávání (R-52 a R-53, R-36) |
| Přístupnost, šířka 360 px, chyby v konzoli, cizí požadavky, ukázka bez JavaScriptu | 33 stránek bez chyby |
| Nová zkouška na 5 000 náhodných souborech, které jsem při ladění nepoužil (neobvyklé názvy ceny, kurz, cena z jiného dne, cena v korunách, druhý sloupec s měnou, pence) | Špatná měna bez otázky i bez poznámky: 340 → 6 souborů. Jen s poznámkou: 44 → 12. Správné soubory s neobvyklou cenou a dalším sloupcem navíc: zamčeno 800 → 250 z 1 282, tichá chyba 92 → 0. Ztracený řádek žádný |
| Zkouška na 6 000 náhodných souborech z opravy R-54 až R-57 | Zbytečná otázka 1 742 → 762, s poznámkou 17 → 4, tichá chyba 0 → 0 |
| Dřívější zkoušky na 6 000, 6 000 a 4 000 souborech | beze změny: žádná špatná částka, žádný ztracený řádek |
| Rychlost průvodce, soubor s 20 000 řádky a čtyřmi sloupci s cenou | kontrola nastavení 1,5 → 2,5 s, načtení 0,8 → 2,1 s. U běžného výpisu (stovky řádků) to jsou setiny sekundy |
| Nápovědy u P1 a u ceny v korunách na šířce 375 px | prohlédnuto na snímku, stránka nepřetéká |

### Co zůstává otevřené

- **Zbylých 6 tichých chyb** je jediný případ: krypto s jedinou cizí měnou, bez ceny za kus, a částka je přitom v korunách. Ze souboru to poznat nejde a ptát se u každého takového výpisu by obtěžovalo všechny ostatní. Je to vědomé rozhodnutí z pojistky k R-52.
- **Jediný nesedící řádek** u ceny s neobvyklým názvem tlačítko nezamkne, průvodce jen vypíše poznámku s číslem řádku. U ceny, kterou přiřadil sám, zamkne.
- **R-64** (drobné obchody v pencích s velkým poplatkem) a nízké R-20, R-46, R-47, R-48, R-51 a R-58: neopraveno, v pokynu nebyly.
- **R-59:** tichý špatný výsledek je pryč, příčina (seznam slov, která cenu vyřadí) zůstává. „Price excl. fees“ se proto dál nepoužije a průvodce se zeptá.
- Pravidlo pro kurz počítá s 12 až 42 korunami za dolar, euro, libru, frank a kanadský i australský dolar. U ostatních měn (zlotý, forint, jen) se cena v korunách pozná jen podle názvu sloupce nebo podle podobného násobku na víc řádcích, takže se průvodce může zeptat zbytečně.

### Na co se zaměřit při příští kontrole

- Vstupy R1, R4, P1 a PC a jejich kombinace s poplatkem, směnami a prázdnou částkou.
- Jestli pravidlo pro cenu v korunách nepustí bez otázky částku, která je ve skutečnosti v jiné měně.
- Dvě starší tiché chyby popsané výše: jestli nemají další podobu s jiným názvem sloupce.

## Kolo 6 (závěrečná kontrola před zveřejněním) – 2026-12-31
Kontroloval: Claude v nové session, která na nástroji ani opravách nepracovala, effort high (přesný název modelu je v chatu) · Větev: `claude/wonderful-faraday-a3ye68` · Commit: `660c238`

### Verdikt
**Nepouštět**

Opravy z posledních kol drží a všechny testy procházejí. Našel jsem ale dva soubory, jaké může mít běžný člověk, na kterých nástroj bez upozornění ukáže **daň 0 Kč, i když se platit má**: výpis, kde je nákup i prodej na jednom řádku (tak vypadají uzavřené pozice u XTB, prodeje z něj úplně zmizí), a obchodní historie Binance, kde je u čísel napsaná mince (poplatek v minci se vezme jako poplatek v eurech). Žádný z obou případů žádné dřívější kolo nezkoušelo; nejsou to chyby nových oprav.

### Ověření oprav
Vstupy W, R1, R4, P1, PC a po jednom ke každému z R-54 až R-57 jsem prošel v sestaveném webu na šířce 375 px, stránka nikde nepřetekla a v konzoli nic nebylo.

| ID | Drží oprava? | Jak ověřeno |
|---|---|---|
| R-35 (zbytek) | Ano | Simulace s čekajícím souborem: věta „daň nejvýš“ se neukazuje, u úspory je „zatím“. |
| R-44 (zbytek) | Ano | Dnes stejný stav zákona na všech třech stránkách, s JavaScriptem i bez. V kopii jsem přepnul stav na „schváleno“: 2 testy neprošly, takže by se web s rozpornými texty nenasadil. |
| R-45 (zbytek) | Ano | „Provedeno = Ne“: řádek je mezi vynechanými a v průvodci je o tom poznámka. |
| R-50 | Ano | „Cum Filled Qty“: průvodce se zeptá, po „Proběhl“ daň 60 000 Kč (nákup 2025 za 1 000 000, prodej 0,4 za 800 000). |
| R-54 | Ano | Vstup O s opcí: bez otázky, 5 353 Kč, opce vypsaná mezi nerozpoznanými. |
| R-55 | Ano | Vstup P: tlačítko zamčené, rada „oprav měnu v souboru“. Po opravě se ptá ještě jednou („Ano, je“) a vyjde 9 300 Kč. |
| R-56 | Ano, s výhradou R-69 | Vstup E po volbě korun: řádky bez částky se nezapočítají a je řečeno proč. Výsledek dole ale píše 0 Kč bez zmínky, že dva řádky chybí. |
| R-57 | Ano | Vstup F: rada „V souboru není“ a CZK vede na 9 300 Kč, nic se neztratí. |
| Pojistka k R-52 a R-59 | U akcií ano, u krypta s jedinou cizí měnou ne | Vstup W: zamčeno, po radě 9 300 Kč. Krypto viz R-59 níže. |
| R-60 | Ano | Vstup R4 bez otázky 11 353 Kč; vstup R1 se zeptá, „Ano, je“ dá 11 353 Kč. |
| R-61 | Ano | Vstup P1: otázka už netvrdí, co neví, po „Ano, je“ 11 353 Kč, netočí se dokola. |
| R-62 | Ano | Vstup PC: bez otázky 11 975 Kč, v průvodci je vysvětlení pencí. |
| R-63 | Ano | Nové testy na kódu před opravou opravdu padají: 14 z 15, u pojistky 6 ze 7, u R-54 až R-57 19 z 24. |
| Dvě starší tiché chyby z `660c238` | Ano | Zkusil jsem 9 názvů sloupce s cenou v korunách (pokaždé se zeptá) a 14 názvů druhého sloupce s měnou. Chyba v jiné podobě se neukázala. |

**Spuštěné kontroly** (v kopii mimo repozitář): `npm ci`, `npm test` 1204 z 1204, `npm run build` 34 souborů, testy v prohlížeči 263 z 263, kontrola webu s vypsanými stránkami 33 stránek bez chyby. Změněná očekávání ve starších testech jsou oprávněná: počítaná daň v nich zůstala stejná nebo test nově čeká otázku, kterou nález žádal.

**Soukromí a rozsah:** po nahrání souboru odešel jen požadavek na soubor s kurzy z téhož webu, žádná data, nic cizího a nic se neuložilo do prohlížeče. Proti hlavní větvi nepřibyla žádná závislost, heslo, klíč ani osobní údaj. Změny mimo oba nástroje ke kroku patří (odkazy, stav DAC8 na jednom místě, upozornění na MiCA ve Zdaním to?, automat na kurzy).

**Zbytečné otázky:** 16 vymyšlených výpisů po vzoru známých burz a brokerů na `95ed3a9` a `660c238`. 13 se chová stejně. U 3 přibyla jedna otázka (výpisy bez ceny za kus), viz R-71. Jiný správný soubor se nově nezamkl.

**Vlastní náhodná zkouška:** tři běhy po asi 7 800 různých souborech se známou pravdou. Špatná daň bez otázky i poznámky: vždy 35 až 37 souborů (asi 0,5 %), ve třech skupinách: krypto s jedinou cizí měnou a částkou v měně účtu (asi 22, z toho 4 až 8 se „zakázaným“ slovem v názvu ceny), podobné kurzy jako euro a dolar, kde vyjde jen malá odchylka (asi 10), a sloupec říká CZK, ale částka je v cizí měně (asi 5, velmi neobvyklé). Tvrzení, že zbývá jediný tichý případ, proto neplatí. Generátor nezkoušel rozložení z R-65 až R-68; ta jsem našel ručně.

### Nálezy
Počty: **2 kritické, 2 vysoké, 4 střední, 8 nízkých.** Vstupy ke kritickým a vysokým jsou pod tabulkou.

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-65 | **Kritická** | průvodce mapováním | **Nákup i prodej na jednom řádku: všechny prodeje zmizí.** Sloupec `Type = BUY` znamená směr pozice, průvodce ho čte jako nákup. Sloupce s uzavřením (čas, cena, hodnota prodeje) si nevšimne a na směr se nezeptá. Pravděpodobnost: **vysoká** u klientů XTB (v Česku rozšířený broker; podobu jeho exportu jsem složil z druhotných zdrojů, ne ze skutečného souboru). **Zdržet zveřejnění.** | Daň **0 Kč** a „Letos jsme v nahraných datech nenašli žádný prodej“, správně **11 091 Kč**. Nástroj navíc píše „Všechny řádky se podařilo přečíst“. | Když jsou v souboru sloupce o uzavření (Close time, Close price, Sale value, Date sold, Čas uzavření, Hodnota prodeje), soubor nenačíst a říct, že takové rozložení nástroj neumí. |
| R-66 | **Kritická** | čtení čísel (`hodnoty.js`), poplatek | **Mince napsaná u čísla se zahodí.** Poplatek `20000SHIB` se vezme jako 20 000 eur. Jediná otázka (je poplatek v částce?) se dá odpovědět pravdivě a nic nenapoví. Pravděpodobnost: **střední**; týká se Binance a podobných výpisů. Velká chyba je u velmi levných mincí (SHIB, PEPE), u mince za 0,02 € je to v řádu stovek korun, u dražších zanedbatelné. **Zdržet zveřejnění.** | Daň **0 Kč** („zisk z nich 0 Kč“ i v DAC8 zrcadle), správně **18 851 Kč**. | Když je u čísla zkratka mince nebo měny, která není měnou řádku, použít ji (poplatek v nakoupené minci snižuje množství), nebo řádek nezapočítat a říct proč. |
| R-67 | **Vysoká** | čtení čísel, všechny sloupce s částkou | **Měna napsaná v buňce se nečte ani neporovnává.** Když jsou v souboru `€` i `$` a žádný sloupec s měnou, uživatel musí vybrat jednu měnu pro celý soubor a druhá se tiše přepočte špatně. Když sloupec „Měna“ říká EUR, ale v buňce je „150 600 Kč“, věří se sloupci. Pravděpodobnost: **nižší** (výpisy se symboly v buňkách existují, míchání měn v jednom souboru je méně časté). **Opravit před zveřejněním**, je to stejná příčina jako R-66. | Vstup A: **40 244 Kč** místo **36 919 Kč**, po volbě CZK **0 Kč**. Vstup B: **51 012 Kč** místo **2 925 Kč**, bez otázky. | Totéž jako R-66: porovnat symbol nebo kód v buňce s vybranou měnou. |
| R-68 | **Vysoká** | průvodce mapováním, typ transakce | **Štěpení akcií: nabízí se „Přeskočit (na daň nemá vliv)“ a žádné varování.** Na daň vliv má. Zadání žádá upozornit, že štěpení nástroj nepočítá; v nápovědě to je, u rozhodnutí ne. Ve výpisu úplně bez řádku o štěpení to nástroj nepozná vůbec. Pravděpodobnost: **střední** (Nvidia, Tesla, Apple, Amazon a Google akcie štěpily). **Opravit před zveřejněním**, stačí varování. | Vstup C: daň **0 Kč** místo **39 170 Kč**. | U slov split a štěpení nepsat „na daň nemá vliv“, ukázat varování u výsledku a přidat stejnou větu k nahrávání. |
| R-69 | Střední | Hlídač (limit) a DAC8 zrcadlo (Výstup B) | **Nerozpoznaný řádek se ve výsledku neohlásí.** Kontrola v kroku 2 ho ukáže, ale výsledek dál tvrdí „Vejdeš se do ročního limitu“. Čekající soubor a chybějící ocenění přitom výhradu mají. Pravděpodobnost: **střední**. Doporučuji opravit zároveň, je to drobnost. | Prodej za 90 000 Kč a druhý za 500 000 Kč s datem `2.III.2026`: „Vejdeš se… osvobozené všechny“, správně je limit překročený a daň 82 500 Kč. | Když je aspoň jeden řádek nerozpoznaný, psát u výsledku „Bez N řádků“ a netvrdit „vejdeš se“. |
| R-70 | Střední | `dan.js`, `prodeje.js` (roční úhrn) | **Přesně 100 000 Kč rozdělených mezi víc nákupů vyjde jako přes limit.** Každý kus se zaokrouhlí zvlášť a součet je 100 000,02. Pravděpodobnost: **velmi malá** (přesná částka), ale pak v 14 až 28 % případů. Může počkat. | 6 nákupů po 1 kuse, prodej 6 kusů za 100 000 Kč: daň **6 000 Kč** místo **0 Kč**. Test „přesně na limitu“ zkouší jen jeden nákup. | Porovnávat zaokrouhlený součet a přidat test s více nákupy. |
| R-71 (nové po pojistce) | Střední | rada u otázky bez ceny za kus | **Rada neříká, kdy zvolit „Ano, je“.** U správného výpisu v dolarech i korunách nabízí jen jednu měnu pro celý soubor nebo sloupec s cenou. Pravděpodobnost: **střední**. Může počkat. | Řádky `…,Buy,AAPL,10,2000,USD` a `…,Buy,CEZ,10,10000,CZK` bez sloupce s cenou. | Doplnit „Když je částka opravdu v těchto měnách, zvol Ano, je.“ |
| R-59 (trvá) | Střední (dřív Vysoká) | hledání ceny, pojistka k R-52 | **U krypta s jedinou cizí měnou zůstává tichá chyba**, a to nejen bez ceny za kus, ale i s cenou pod názvy z R-59 (zkusil jsem „Cena bez poplatku“, „Price excl. fees“, „Market price“, „Hodnota za kus“ a „Value per share“, všech pět tiše). Snižuji proto, že se musí sejít čtyři věci a u částky v korunách vyjde nápadně velké „prodáno za“. Pravděpodobnost: **malá**. Nezdržuje; obecná věta „zkontroluj, že Prodáno za odpovídá výpisu“ by pomohla. | 2 ETH koupené a prodané, „Měna“ EUR, částka v Kč 150 600 a 170 100: **51 012 Kč** místo **2 925 Kč**, „prodáno za 4 129 178 Kč“. | Porovnání čísel pustit i nad vyřazenými názvy. |
| R-72 | Nízká | `loty.js`, typ Poplatek u akcií | Řádek s poplatkem, který má počet kusů, ty kusy odečte ze zásoby. Velmi neobvyklý zápis. | 10 ks z 2022, 10 ks z 2025, „Custody fee“ 10 ks, prodej 10 ks: **18 379 Kč** místo **0 Kč**. | U cenných papírů poplatkem kusy neodečítat. |
| R-20 (trvá) | Nízká | obě stránky na mobilu | Stránky jsou velmi dlouhé. | 22 742 a 19 594 bodů při šířce 375. | Rozdělit do kroků. |
| R-46 (trvá) | Nízká | spodní lišta na mobilu | Popisek se uřízne. | „Bez 1 souboru: do dalšího osvobození“: potřebuje 227 bodů, má 169. | Zkrátit. |
| R-47 (trvá) | Nízká | průvodce, „Celkem měny“ | Předvybere „Měna ceny“, pak se správně zeptá. | Tlačítko zamčené. | Rozpoznat tvar „měny“. |
| R-48 (trvá) | Nízká | průvodce | „Unstake“ a „Unstaking“ se navrhnou jako odměna. | Ověřeno spuštěním. | Nic nenavrhovat a zeptat se. |
| R-51 (trvá) | Nízká | průvodce | Zbytečná otázka u sloupce „Cancel After“. | Ověřeno spuštěním. | Vyjmout „after“, „policy“, „fee“. |
| R-58 (trvá) | Nízká | návrh typu | Otázka u „Buy - NETFLIX“, „OPEN BUY“ a podobných. Nic tichého. | Ověřeno spuštěním. | Hledat jen konkrétní záporná slova. |
| R-64 (trvá) | Nízká | pence | Na drobné řádky se už zeptá, po „Ano, je“ ale dál vyjde o 32 Kč víc. | Vstup PD: 11 974 místo 11 942 Kč. | Viz dřívější návrh. |

#### Vstupy k zopakování
Data jsou vymyšlená. Ulož jako `.csv` a nahraj do Hlídače časového testu.

**R-65.** V průvodci: Datum „Open time“, Protihodnota „Purchase value“, jedna měna CZK, cenné papíry. Žádná otázka. Správně: příjem 212 211, náklady 138 274, daň 11 091 Kč.

```
Position;Symbol;Type;Volume;Open time;Open price;Close time;Close price;Purchase value;Sale value;Commission;Gross P/L
900001;AAPL.US;BUY;10;16.01.2025 16:00:00;200;13.03.2026 16:00:00;300;48274;62211;0;13937
900002;CEZ.CZ;BUY;100;16.01.2025 10:00:00;900;13.03.2026 10:00:00;1500;90000;150000;0;60000
```

**R-66.** Aktivum „Pair“, Množství „Executed“, Protihodnota „Amount“, jedna měna EUR, kryptoaktiva, poplatek „Ne, poplatek se platil navíc“. Daň ukáže DAC8 zrcadlo.

```
Date(UTC),Pair,Side,Price,Executed,Amount,Fee
2025-02-03 10:00:00,SHIBEUR,BUY,0.000015,20000000SHIB,300.00EUR,20000SHIB
2026-03-02 10:00:00,SHIBEUR,SELL,0.000275,19980000SHIB,5494.50EUR,5.49EUR
```

**R-67, vstup A.** Kryptoaktiva, jedna měna EUR.

```
Symbol,Type,Quantity,Price,Value,Fees,Date
BTC,Buy,0.5,"€40,000.00","€20,000.00",€0.00,"Jan 6, 2025, 10:00:00 AM"
ETH,Buy,2,"$3,000.00","$6,000.00",$0.00,"Jan 6, 2025, 11:00:00 AM"
BTC,Sell,0.5,"€60,000.00","€30,000.00",€0.00,"Mar 2, 2026, 10:00:00 AM"
ETH,Sell,2,"$4,000.00","$8,000.00",$0.00,"Mar 2, 2026, 11:00:00 AM"
```

**R-67, vstup B.** Kryptoaktiva, jen potvrdit.

```
Datum,Typ,Kryptoměna,Množství,Měna,Celkem
6.1.2025,Nákup,ETH,2,EUR,150 600 Kč
2.3.2026,Prodej,ETH,2,EUR,170 100 Kč
```

**R-68, vstup C.** Cenné papíry, „Stock split“ → Přeskočit.

```
Date,Type,Symbol,Quantity,Price,Currency,Total
2024-01-10,Buy,NVDA,100,500,USD,50000
2024-06-10,Stock split,NVDA,900,,USD,0
2026-03-02,Sell,NVDA,100,180,USD,18000
```

### Kontrolní příklady
Očekávané částky jsem spočítal sám dřív, než jsem pustil nástroj.

| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| Limit: nákup za 60 000, prodej za 99 999 / 100 000 / 100 001 Kč | 0 / 0 / 6 000 Kč | 0 / 0 / 6 000 Kč | ano |
| Časový test: BTC z 15. 3. 2023 za 500 000, prodej za 900 000 dne 14. / 15. / 16. 3. 2026 (i simulace u akcií) | 60 000 / 60 000 / 0 Kč | 60 000 / 60 000 / 0 Kč | ano |
| ETH: 10 ks po 2 000 € a 10 ks po 3 000 €, prodej 10 ks po 3 500 €, denní kurz, od nejstaršího / průměr | 53 764 / 34 849 Kč | 53 764 / 34 849 Kč | ano |
| AAPL 100 ks, nákup 200 a prodej 250 USD v roce 2025, denní / jednotný kurz | 5 349 / 16 380 Kč | 5 349 / 16 380 Kč | ano |
| Akcie za 80 000 (v limitu) a krypto za 120 000 (nákup 100 000) | 3 000 Kč | 3 000 Kč | ano |
| Dva nákupy ETH (2022 a 2025), prodej obou za 240 000 | 6 000 Kč | 6 000 Kč | ano |
| Přesně 100 000 Kč ze 6 nákupů | 0 Kč | 6 000 Kč | **ne (R-70)** |
| R-65 | 11 091 Kč | 0 Kč | **ne** |
| R-66 | 18 851 Kč | 0 Kč | **ne** |
| R-67 A / B | 36 919 / 2 925 Kč | 40 244 / 51 012 Kč | **ne** |
| R-68 | 39 170 Kč | 0 Kč | **ne** |

### Ověřená fakta
| Pravidlo | Hodnota v nástroji | Hodnota ve zdroji | Zdroj | Sedí |
|---|---|---|---|---|
| Stav DAC8 | Sněmovna schválila 18. 12. 2026, Senát ne, zákon neplatí (ověřeno 25. 12.) | K 31. 12.: třetí čtení 18. 12., usnesení č. 418; žádný senátní krok; platné znění zákona o mezinárodní spolupráci o kryptu nic neobsahuje (přečtena část textu) | [psp.cz tisk 98](https://www.psp.cz/sqw/historie.sqw?o=10&t=98), [usnesení 418](https://www.psp.cz/sqw/text/orig2.sqw?idd=293341), [zakonyprolidi 164/2013](https://www.zakonyprolidi.cz/cs/2013-164) | ano |
| Účinnost, první rok, lhůta | den po vyhlášení, rok 2026, do 30. 4. 2027 | totéž (výjimka od 2028 se netýká krypta) | [vládní návrh, tisk 98/0](https://www.psp.cz/sqw/text/orig2.sqw?idd=267359) | ano |
| Co burza hlásí | roční úhrny podle druhu krypta | § 15zf odst. 1 písm. h) body 1 až 9 | tisk 98/0 | ano |
| Roční limit | 100 000 Kč, zvlášť cenné papíry a krypto, bez elektronických peněžních tokenů | § 4 odst. 1 písm. t) a zj) | [586/1992, znění do 31. 12. 2026](https://www.zakonyprolidi.cz/cs/1992-586) | ano |
| Časový test | déle než 3 roky | „přesáhne… dobu 3 let“, písm. u) a zk) | tamtéž | ano |
| Strop 40 mil. Kč | jen krypto po časovém testu | § 4 odst. 3 | tamtéž | ano |
| Sazby | 15 % a 23 % | § 16 odst. 1 | tamtéž | ano |
| Hranice 23 % pro 2026 | 1 762 812 Kč | 36 × 48 967 Kč (NV 365/2025) | jen druhotné zdroje | ano |
| Krypto a MiCA | osvobození jen pro krypto podle MiCA (nejasné) | totéž, stanovisko GFŘ „souhlas“ | [Koordinační výbor 04/26](https://financnisprava.gov.cz/assets/cs/prilohy/d-placeni-dani/Krypto-29_4_2026.pdf) | ano |
| Denní kurzy | přiložený soubor | 10 zkoušených dnů se shoduje | [ČNB, roční soubory](https://www.cnb.cz/cs/financni-trhy/devizovy-trh/kurzy-devizoveho-trhu/kurzy-devizoveho-trhu/) | ano |
| Jednotný kurz 2025 | USD 21,84, EUR 24,66, GBP 28,80 | totéž | GFŘ-D-75 podle [Sagit](https://www.sagit.cz/info/fz26003) (úřední text jsem neotevřel) | ano |
| Stejný stav na DAC8 zrcadle, v „Co se mění 2027“ a v průvodci | – | shodné, s JavaScriptem i bez | sestavený web | ano |

### Co se nepodařilo zkontrolovat
- Žádný skutečný výpis. Rozložení XTB, Binance, Revolutu, Degira, Fio, Coinbase a dalších jsem složil z veřejných popisů a znalosti; přesné hlavičky se mi v úředních nápovědách ověřit nepodařilo.
- Stránky Senátu požadavek odmítly, e-Sbírku jsem nečetl. Znění zákona po pozměňovacích návrzích jsem nečetl jako celek.
- Znění zákona o daních z příjmů účinné od 1. 1. 2027 (simulace prodeje ho od zítřka použije).
- Rychlost stránek (Lighthouse), jiné prohlížeče než Chromium, běh automatu na kurzy na GitHubu.

### Co má David vyzkoušet sám
1. Dokud nejsou opravené R-65 až R-68, nespoléhat na výsledek u exportu z XTB, Binance, se symboly měn v buňkách a u štěpených akcií.
2. Po opravě nahrát vlastní výpis a porovnat „Letos prodáno za“ a počet prodejů s tím, co ukazuje broker nebo burza. Tohle odhalí většinu chyb tohoto druhu.
3. Po sloučení spustit na GitHubu „Aktualizace kurzů ČNB“: kurzy na webu končí 23. 12. 2026, ČNB už má 31. 12.
4. Po hlasování Senátu a vyhlášení zákona upravit stav DAC8 podle návodu ve „Stavu oprav po kole 5, druhá část“.

O opravách a sloučení se rozhoduje v původní session „Pracuj od kontext. 02“.

## Stav oprav R-65 až R-71 (2026-12-31)

Na Davidův pokyn „Opravit R-65 až R-71“ je opravila session, která dělala i předchozí opravy. **Tuhle opravu zatím nikdo nezávisle nezkontroloval**, verdikt kola 6 proto platí dál, dokud ho nezmění další kolo. Oddíly výše jsem neměnil. Skutečné výpisy nemám, všechna data jsou vymyšlená.

| ID | Stav | Co se změnilo | Ověření |
|---|---|---|---|
| R-65 | Opraveno, čeká na kontrolu | Soubor, kde je nákup i prodej na jednom řádku (sloupce s otevřením a uzavřením, s nákupní a prodejní cenou nebo hodnotou, datum prodeje s pořizovací cenou), se nenačte. Místo formuláře je vysvětlení a rada, co stáhnout od brokera. Chybějící soubor hlásí i kontrola, výsledek a spodní lišta. Pojistka je i v převodu: řádky by skončily mezi nerozpoznanými. Nový modul `uzavrene-pozice.js`. | Vstup z revize: soubor zamčený, žádné „0 Kč“ ani „nenašli jsme prodej“. Pozná 7 dalších rozložení (eToro, „Date acquired / Date sold“, české názvy). 7 běžných výpisů s podobnými názvy (otevřené pozice, čas zadání a dokončení pokynu, denní ceny, IBKR Flex) se nezamkne. |
| R-66 | Opraveno, čeká na kontrolu | Mince nebo měna napsaná u čísla se čte. Poplatek „20000SHIB“ snižuje množství SHIB, „5.49EUR“ je v eurech. Z páru „SHIBEUR“ a množství „20000000SHIB“ se pozná aktivum SHIB. Když si aktivum a množství odporují, řádek se nezapočítá a je řečeno proč. Nový modul `jednotky.js`. | Vstup z revize **18 851 Kč**, i bez ruční změny sloupců. |
| R-67 | Opraveno, čeká na kontrolu | Průvodce nabídne „Value (měna u čísla)“ a měnu vezme z každého řádku zvlášť. Když značka u čísla odporuje vybrané měně, zeptá se a bez odpovědi řádek nezapočítá. Značka, u které nejde poznat, která měna to je („kr“, „¥“), se nehádá. Platí i pro cenu, poplatek a vzorovou šablonu. Násobky („1.5K“, „2 mil. Kč“) se nepřečtou jako malé číslo, ale ohlásí se. | Vstup A **36 919 Kč** bez otázky; s jednou měnou EUR se zeptá. Vstup B se zeptá, po volbě korun **2 925 Kč**. |
| R-68 | Opraveno, čeká na kontrolu | U štěpení je jediná volba „Nepočítat (nástroj to neumí)“ a text „Pozor, na daň to vliv má“. Řádek je mezi nerozpoznanými s návodem, jak upravit počty kusů, a u výsledku je varování. Totéž u sloučení, fúze a odštěpení. V Hlídači je věta o štěpení už u nahrávání. | Vstup C dá dál 0 Kč, protože štěpení nástroj neumí, ale u výsledku je napsáno, že počet kusů, cena ani daň nesedí. |
| R-69 | Opraveno, čeká na kontrolu | Nepřečtený řádek hlásí výsledek, limity, simulace i spodní lišta („Bez 1 řádku“). DAC8 zrcadlo místo „Vejdeš se“ píše „Zatím nejde určit“, Hlídač píše „nejvýš“. Řádek ze souboru, který je celý o akciích, nezpochybní výsledek o kryptu, a naopak. | Vstup z revize (prodej za 500 000 Kč s datem `2.III.2026`): žádné „Vejdeš se“. |
| R-70 | Opraveno, čeká na kontrolu | Sčítá se nezaokrouhleně, zaokrouhluje se až součet. Stejně se počítá i strop 40 milionů. | Přesně 100 000 Kč z 1, 3, 6, 7, 9, 11 a 13 nákupů: 0 Kč. O haléř víc: limit překročený. |
| R-71 | Opraveno, čeká na kontrolu | Rada u otázky bez ceny za kus říká i to, kdy zvolit „Ano, je“. | Text hlídá test. |

**Změněná ukázka a jeden dřívější test.** V ukázkových datech byl schválně řádek „futures“, kterému nástroj nerozumí. Od R-69 by kvůli němu ukázka hned po otevření psala „Zatím nejde určit“, proto jsem ho z ukázky vyjmul. Test ukázky teď hlídá, že se přečte celá, a neznámý typ „futures“ zkouší na řádku přidaném v testu.

**Dvě věci navíc, které s opravou souvisí:**

- Poplatek za vedení účtu nebo dividenda v běžné měně bez názvu titulu (například „CUSTODY FEE“) patří nově mezi vynechané řádky s důvodem. Jinak by kvůli R-69 zpochybnily každý takový výpis. Poplatek v kryptoměně zůstává mezi nerozpoznanými.
- Záporná částka se značkou měny („-$12.50“, „-€950.00“) se dřív nepřečetla vůbec, teď ano.

### Výsledky kontrol po opravách

| Kontrola | Výsledek |
|---|---|
| `npm test` (výpočty) | 1228 z 1228, nových 24. Na kódu před opravou jich z prvních 23 padá 21, zbylé dva hlídají, že se nezamkne nic běžného a nezmění se dosavadní texty |
| `npm run build` | v pořádku, 34 souborů |
| Testy v prohlížeči (celý web) | 267 z 267, nové 4 (R-65, R-66, R-67, R-68 s R-69), všechny na šířce 375 px |
| Přístupnost, šířka 360 px, chyby v konzoli, cizí požadavky, ukázka bez JavaScriptu | 33 stránek bez chyby |
| Nová náhodná zkouška: 7 049 souborů s měnou nebo mincí u čísla a se známou pravdou | Tichá špatná částka 766 → 0. Zamčeno s otázkou 4 099 → 1 804, z toho 1 063 souborů, kde sloupec s měnou opravdu odporuje značce u částky |
| Dřívější náhodné zkoušky (kola 3 až 6 a pojistka) | beze změny, jen jiný text rady k R-71 |
| Podoby výpisů Revolut, Trading 212, Coinbase, Degiro, Fio a Bitstamp, složené z veřejných popisů | Nic se nově nezamklo. Revolut krypto, Coinbase a Bitstamp se čtou lépe než dřív |
| Rychlost, soubor s 20 000 řádky | průvodce 2,7 → 3,0 s, načtení 2,2 → 2,7 s. U běžného výpisu to jsou setiny sekundy |

Náhodná zkouška má stejného autora jako oprava, takže neukáže rozložení, která autora nenapadla. Přesně tak vznikly R-65 až R-68.

### Co zůstává otevřené

- **Štěpení** nástroj dál nepočítá. Když ve výpisu řádek o štěpení není, pozná se to jen z věty u nahrávání.
- **Přehled uzavřených pozic** (R-65) se dá jen odmítnout, ne načíst. Kdo jiný výpis od brokera nedostane, musí obchody přepsat do šablony.
- Rozložení, kde má sloupec s uzavřením název, který nástroj nezná, se nepozná. Seznam názvů je v `uzavrene-pozice.js`.
- **R-59 (střední):** u krypta s jedinou cizí měnou a částkou v měně účtu zůstává tichá špatná daň, když cenu za kus nejde najít. V pokynu nebyl, neopraveno.
- Nízké R-20, R-46, R-47, R-48, R-51, R-58, R-64 a R-72: neopraveno, v pokynu nebyly.

### Na co se zaměřit při příští kontrole

- Vstupy R-65 až R-70 z kola 6 a jejich obměny s jinými názvy sloupců.
- Jestli se nezamkne běžný výpis, který má jen podobné názvy sloupců.
- Míchání značky u čísla, sloupce s měnou a měny poplatku na jednom řádku.

## Pravidlo „otázka vždy“ u cizí měny (2026-12-31)

Na Davidův pokyn „Zavést otázku vždy“ to udělala session, která dělala kolo 5 a opravy R-49, R-52 a R-53. **Tuhle změnu zatím nikdo nezávisle nezkontroloval.** Oddíly výše jsem neměnil. Všechna data jsou vymyšlená.

**Proč.** Tři kontroly po sobě našly tutéž chybu v jiné podobě: nástroj hádal, který sloupec je cena za kus, a když neuhodl, měnu částky neověřil. Pojistka z oddílu „Pojistka k R-52 a R-59“ to zúžila, ale nechala výjimky. David proto rozhodl, že se průvodce má zeptat vždy, i za cenu jedné otázky navíc.

**Co platí teď.** Když se měna částky bere ze sloupce, jehož název neříká, že k částce patří („Currency“, „Měna“, „Price currency“), a u některého obchodu je v souboru cizí měna, tlačítko je zamčené, dokud uživatel nepotvrdí „Ano, je“ nebo nezvolí jednu měnu pro celý soubor. Platí to i tam, kde se dřív neptalo:

- u krypta s jedinou cizí měnou a bez ceny za kus (R-59),
- když množství × cena vychází jako částka; otázka pak ukáže, že to vychází,
- když zvolený sloupec říká koruny, ale jiný sloupec s měnou má u obchodu cizí měnu,
- když soubor nemá částku celkem a počítá se z ceny za kus (ptá se na měnu ceny).

Otázky podložené čísly ze souboru (cena a částka nesedí, dvě měny u řádku, měna napsaná u čísla) zůstaly, jak byly, a mají přednost. Nová otázka přijde jen tam, kde žádná z nich není, takže se průvodce na měnu nikdy neptá dvakrát.

**Kde se neptá:** soubor jen v korunách; sloupec pojmenovaný podle částky („Total Currency“, „Měna celkem“); vzorová šablona (její sloupec „mena“ je měna částky z definice); jedna měna pro celý soubor, kterou uživatel sám vybral; směna krypta za krypto; řádky, kde je stejná měna napsaná přímo u částky („USD 2000“); dividendy a odměny, u kterých se částka k dani z prodeje nepoužije.

| Vstup | Před změnou (`c031fcd`) | Po změně |
|---|---|---|
| Krypto, sloupec „Měna“ = EUR, bez ceny za kus, částky 150 600 a 170 100 jsou ve skutečnosti v korunách | bez otázky, daň 55 273 Kč | zamčeno; po volbě korun **2 925 Kč** = (170 100 − 150 600) × 15 % |
| Totéž s cenou „Cena bez poplatku“, „Market price“, „Hodnota za kus“ | bez otázky, 55 273 Kč | zamčeno; po volbě korun 2 925 Kč |
| Akcie v dolarech, 100 × 200 = 20 000 a 100 × 250 = 25 000 | bez otázky, 5 353 Kč | zamčeno; po „Ano, je“ **5 353 Kč** = (25 000 × 20,737 − 20 000 × 24,137) × 15 % |

**Co to stojí.** U každého výpisu s cizí měnou v obecném sloupci jedno kliknutí navíc, i když je výpis v pořádku. Z mých 25 vymyšlených výpisů běžného rozložení otázka přibyla u 2 (rozložení podobné Coinbase a obecný výpis v dolarech); ostatní se chovají stejně, protože se ptaly už dřív nebo cizí měnu v obecném sloupci nemají. V náhodné zkoušce (6 000 souborů): ze souborů se špatnou měnou částky prošlo bez otázky i bez poznámky dřív 637 z 2 574, teď 0. Ze správných souborů s cizí měnou se průvodce dřív ptal u 1 115 z 2 584, teď u všech. U souborů jen v korunách se neptá (0 z 842).

**Změněná očekávání v dřívějších testech** (žádný test se nevypnul ani nesmazal):

- Bez úpravy by neprošlo 29 testů výpočtů. Všechny čekaly, že se průvodce u výpisu s cizí měnou „na nic neptá“. Místo přepisování každého z nich odpovídá na novou obecnou otázku pomocná funkce `potvrdOtazkuVzdy` v `test/sdilene/vypisy/pomocnik.mjs`, kterou volají pomocníci v osmi souborech (`revize-02-bez-ceny`, `kolo3` až `kolo8`). Otázky podložené čísly nepotvrzuje nikdy. Kde starší test píše „průvodce se neptá“, znamená to od teď „neptá se na nic dalšího“. Počítané daně se nezměnily nikde.
- Náhodná zkouška v `revize-02-kolo8.test.js` dělá totéž, jinak by bylo zamčeno všech 1 413 souborů.
- Tři testy v prohlížeči (R-36, R-60 až R-62, R-68 a R-69) mají o jedno potvrzení víc: u sloupce „Currency (2)“ s korunami vedle dolarového sloupce, u ceny v pencích, u ceny v korunách a u výpisu se štěpením v dolarech. Výsledné částky jsou stejné.
- Samotné pravidlo hlídá nový soubor `revize-02-otazka-vzdy.test.js` (9 testů, nic se v něm nepotvrzuje pomocníkem) a nový test v prohlížeči na šířce 375 px.

**Spojení se souběžnou opravou.** Než jsem změnu odeslal, přibyl na větvi commit `c031fcd` (opravy R-65 až R-71) od jiné session. Spojil jsem ho se svou změnou; konflikty byly tři a v každém zůstalo obojí. Jeden nový test té session v prohlížeči potřeboval potvrzení navíc (viz výše).

| Kontrola (po spojení) | Výsledek |
|---|---|
| `npm test` | 1237 z 1237 |
| `npm run build` | v pořádku, 34 souborů |
| Testy v prohlížeči (celý web, v kopii mimo repozitář) | 268 z 268 |
| Kontrola webu s vypsanými stránkami | 33 stránek bez chyby |
| Otázka na šířce 375 px (krypto v eurech, akcie v dolarech) | prohlédnuto na snímku, stránka nepřetéká, konzole čistá |

**Co to neřeší.**

- Kdo odpoví „Ano, je“, i když to není pravda, dostane špatnou daň. Otázka říká, co je v souboru vidět a co zkontrolovat, víc ze souboru poznat nejde.
- Soubor, kde sloupec s měnou říká všude koruny, žádný jiný sloupec s měnou v něm není a částka je přitom v cizí měně. To je třetí skupina z náhodné zkoušky kola 6.
- U ceny v pencích se otázka ptá na měnu „GBX“, i když nástroj částku v librách pozná sám. Odkazuje na poznámku, která to vysvětluje; „Ano, je“ vede ke správnému výsledku.
- Nálezů R-65 až R-72 jsem se nedotkl, opravovala je jiná session. Verdikt kola 6 může změnit jen další nezávislá kontrola.

**Na co se zaměřit při kontrole:** jestli existuje výpis s cizí měnou v obecném sloupci, který projde bez potvrzení; jestli text otázky nenavádí špatně; jestli pomocná funkce v testech neschovala něco, co starší testy měly hlídat.

## Kolo 7 (krátká kontrola oprav po kole 6) – 2026-12-31
Kontroloval: Claude v nové session, která na nástroji ani opravách nepracovala, effort high (přesný název modelu je v chatu) · Větev: `claude/wonderful-faraday-a3ye68` · Commit: `66ea541`

### Verdikt
**Nepouštět**

Opravy R-65 až R-71 i pravidlo „otázka vždy“ na svých vstupech drží, všechny testy procházejí a tichých chyb je výrazně méně než před opravami. Našel jsem ale jednu starší chybu, kterou žádné kolo nezkoušelo: **když je měna poplatku napsaná v názvu sloupce** („Poplatek (CZK)“, u novějšího exportu Degira „… poplatky třetích stran CZK“), nástroj ji nečte, počítá koruny jako dolary a **bez upozornění ukáže nižší daň** (R-73). Tahle chyba nevznikla opravami a rozdíl bývá ve stovkách až tisících korun, ne v celé dani; podle pravidel závažnosti je to přesto kritický nález.

### Ověření oprav
Vše v sestaveném webu na šířce 375 px, nikde nic nepřetékalo a v konzoli nebyla chyba. Očekávané daně jsem spočítal sám.

| ID | Drží oprava? | Jak ověřeno |
|---|---|---|
| R-65 | Na vstupu z kola 6 ano, **obecně jen zčásti** | Vstup i česká obměna: soubor se nenačte a stránka řekne proč. Anglické obměny (Entry/Exit, Opening/Closing, Bought/Sold, Acquisition/Disposal) taky. Jiná slova ale projdou, viz R-65 (zbytek). |
| R-66 | Na vstupu a obměnách ano, **u sloupce s mincí pod jiným názvem ne** | 18 851 Kč i s českými hlavičkami, mezerou, tisícovými čárkami a osmi desetinnými místy. Mince „2Z“, „0G“ a „M“ se nepřečtou a ohlásí se. Viz R-66 (zbytek). |
| R-67 | Ano | Vstup A 36 919 Kč, vstup B 2 925 Kč, obě otázky vedou k výsledku a netočí se dokola. Obměny s „Kč“, „US$“, „EUR“, „euro“ a poplatkem v korunách: správná částka, nebo otázka. |
| R-68 | Ano | „Stock split“, „Stock split open“, české a korporátní názvy: varování je u rozhodnutí i u výsledku. |
| R-69 | Na vstupu z kola 6 ano, **s dvěma výhradami** | „Zatím nejde určit“ místo „Vejdeš se“. Krok 3 ale dál píše daň 0 Kč bez výhrady (R-69, zbytek) a upozornění se nově objevuje i u běžných výpisů (R-74). |
| R-70 | Ano | Vstup z kola 6 a 1 500 náhodných souborů se součtem přesně 100 000 Kč nebo o haléř víc: 0 chyb (před opravou 408). |
| R-71 | Ano | Rada říká, kdy zvolit „Ano, je“. |
| R-59 (pravidlo „otázka vždy“) | **Ano v popsané podobě** | Ceny „Market price“ a další dřív neviditelné: průvodce se zeptá. Zbývá okrajová podoba, viz R-59 (zbytek). |

**Místo, kde se obě opravy potkaly:** když je měna napsaná u všech částek, průvodce se zbytečně neptá; když si sloupec a značka u čísla odporují, zeptá se a obě odpovědi vedou dál. Zacyklenou radu jsem nenašel.

**Testy:** `npm ci`, `npm test` 1237 z 1237, `npm run build` 34 souborů, testy v prohlížeči 268 z 268, kontrola webu s vypsanými stránkami 32 stránek bez chyby (spuštěno v kopii mimo repozitář).

**Změněná očekávání ve starších testech:** oprávněná, počítané daně se nezměnily. Bez pomocníka `potvrdOtazkuVzdy` neprojde 29 testů, přesně jak popis uvádí; pomocník potvrzuje jen obecnou otázku, nikdy tu podloženou čísly, a nenašel jsem, že by zakryl špatnou měnu. Z ukázky zmizel schválně nečitelný řádek „futures“, test ho zkouší jinde. Testy nehlídají R-73, R-74 ani R-65 (zbytek).

**Zbytečné otázky a zamykání:** 23 vymyšlených výpisů po vzoru XTB, Trading 212, Revolutu, Degira, Fio, Interactive Brokers, Binance, Coinbase, Krakenu, Bitstampu, Anycoinu a českých brokerů na `1ddd81b` a `66ea541`. Nově se nezamkl žádný. Jedna otázka navíc přibyla u 2 (výpis po vzoru Fio a vlastní tabulka v dolarech), otázce se dá rozumět. Revolut krypto, Binance a Bitstamp se nově čtou lépe. Kraken Trades, Anycoin, Degiro, IBKR Flex a Revolut účet vyžadují ruční zásah nebo nejdou načíst stejně jako dřív. Falešné zamčení viz R-78.

**Vlastní náhodná zkouška:** 20 000 souborů se známou pravdou (jeden řádek na obchod, dvojice řádků, pohyby na účtu, součtové řádky, prázdné částky, víc měn, ceny s jednotkou, poplatek v minci). Špatná daň bez upozornění: před opravami 282 souborů (1,4 %), teď **89 (0,45 %)**. Žádný soubor se opravami nově nepokazil. Zbytek tvoří hlavně R-66 (zbytek) a R-75.

**Soukromí:** nové části kódu nic neodesílají; testy soukromí v prohlížeči prošly.

### Nálezy
Počty: **1 kritický, 1 vysoký, 6 středních, 10 nízkých.** Vstupy ke kritickému a vysokému nálezu jsou pod tabulkou.

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-73 (nový, chyba starší než opravy) | **Kritická** | průvodce, měna poplatku | **Měna v názvu sloupce s poplatkem se nečte.** Poplatek v korunách se vezme v měně obchodu. Žádná otázka ani poznámka. Zkoušel jsem „Poplatek (CZK)“, „Poplatek v CZK“, „Fee (CZK)“, „Fee CZK“, „Commission (CZK)“ a další. Novější export Degira má měnu účtu v názvu sloupce (ověřeno na veřejných ukázkách pro EUR a CHF; pro korunový účet to odvozuji). Pravděpodobnost: **střední**. Chyba roste s výší poplatků: u Degira řádově 150 Kč daně na jeden poplatek 50 Kč, u poplatku 500 Kč kolem 1 500 Kč. **Zdržet zveřejnění.** | Vstup 1: daň **17 540 Kč** místo **20 756 Kč**. Vstup 2 (Degiro): **20 883 Kč** místo **21 543 Kč**. | Když má sloupec s poplatkem v názvu kód měny a sloupec s měnou poplatku chybí, použít ho (stejně jako u ceny). |
| R-65 (zbytek) | **Vysoká** | rozpoznání uzavřených pozic | **Nákup a prodej na jednom řádku pod jinými názvy projde a prodeje zmizí.** „Datum koupě / Cena koupě / Datum prodeje / Cena prodeje“, „Koupeno dne / Prodáno dne“, „Start date / End date“, a výpis z MetaTraderu 5 se dvěma sloupci „Time“ a „Price“. Stránka píše „nenašli žádný prodej“ a „Všechny řádky se podařilo přečíst“. Pravděpodobnost: **malá** (hlavně vlastní tabulka; kromě MetaTraderu musí člověk sloupce vybrat sám a věta o jednom řádku na obchod je jen ve sbalené nápovědě). **Opravit před zveřejněním**, jde o doplnění názvů. | Vstup 3: daň z prodejů **0 Kč** místo **18 000 Kč**. | Doplnit „koupě, koupeno, kupní, start, end“ a hlídat dva stejně pojmenované sloupce s časem a cenou. |
| R-74 (nový, následek R-69) | Střední | výsledek u běžného výpisu od brokera | **Vklad, výběr nebo úrok bez zkratky akcie dá „nerozpoznaný řádek“, a ten teď zpochybní celý výsledek.** U výpisu po vzoru Trading 212, Revolutu, XTB nebo Fio s vkladem stránka píše „Podle přečtených řádků… nejvýš“ a v simulaci má u částek „zatím“. Čísla jsou správná. Člověk se toho zbaví, jen když u „Deposit“ sám zvolí „Přeskočit“. Pravděpodobnost: **vysoká** u zákazníků brokerů. Zveřejnění to nutně nezdržuje, ale je to drobná oprava a doporučuji ji udělat zároveň. | Vstup 4 (Trading 212): „Výsledek je bez 1 řádku, kterému nástroj nerozumí“. | Vklad, výběr a úrok v běžných penězích bez názvu titulu zařadit mezi vynechané, jako poplatek za účet. |
| R-66 (zbytek, chyba starší než opravy) | Střední | sloupec s mincí poplatku | Když se sloupec s mincí jmenuje „Commission Asset“, „Mince poplatku“, „Poplatek mince“, „FeeCoin“, „feeCcy“ nebo „Coin“, nepozná se a 20 000 SHIB se vezme jako 20 000 eur. Tiché. Pravděpodobnost: **velmi malá** (známé exporty Binance píšou „Fee Coin“ nebo minci rovnou u čísla, to obojí funguje). Může počkat. | Řádky z R-66, mince v samostatném sloupci „Commission Asset“: daň **0 Kč** místo **18 851 Kč**. | Doplnit názvy; u sloupce se zkratkami mincí vedle poplatku se zeptat. |
| R-75 (nový, chyba starší než opravy) | Střední | rozpoznání sloupce s částkou | Sloupec s částkou „Amount“, „Total amount“, „Net amount“ nebo „Objem“ se někdy nevybere. Nástroj pak násobí množství × cenu a výsledku dá měnu ze sloupce „Currency“, i když v něm sloupec s částkou říká něco úplně jiného. Tiché. Pravděpodobnost: **velmi malá** (musí chybět jakýkoli údaj o měně ceny). Může počkat. | `Date,Type,Symbol,Quantity,Price,Amount,Currency` / `2025-01-06,Buy,MSFT,100,200,482740,CZK` / `2026-03-02,Sell,MSFT,100,300,622110,CZK`: daň **0 Kč** místo **20 906 Kč**. | Když nepřiřazený číselný sloupec neodpovídá množství × cena, zeptat se, co je částka. |
| R-76 (nový, stav starší než opravy) | Střední | XTB, rada u zamčeného souboru | Přehled uzavřených pozic se správně zamkne a rada posílá pro seznam obchodů. Výpis hotovostních operací XTB má ale počet kusů schovaný v komentáři; nástroj bez otázky vezme částku jako počet kusů (62 211 kusů). Výsledek pak hlásí „zatím nejde určit“, takže to tiché není, ale zbývá jen přepis do šablony. Rozložení jsem složil ze znalosti, ne ze skutečného souboru. Pravděpodobnost: **vysoká** u klientů XTB. Může počkat, pokud se to u XTB řekne rovnou. | `ID;Type;Time;Comment;Symbol;Amount` s řádky „OPEN BUY 10 @ 200.00“: odemčeno, prodej 62 211 kusů bez hodnoty. | Do rady u zamčeného souboru napsat, že u XTB je potřeba šablona; částku nebrat jako počet kusů bez otázky. |
| R-69 (zbytek) | Střední | krok 3 „Zvol, jak počítat“ | S nepřečteným řádkem nebo nenačteným souborem dál píše „orientační daň z prodejů za rok 2026 vyjde stejně: 0 Kč“ bez výhrady. Hlavní výsledek výhradu má. Pravděpodobnost: **střední**. Může počkat. | Vstup z kola 6 (datum `2.III.2026`): v kroku 3 „0 Kč“, správně 82 500 Kč. | U částky v kroku 3 psát „(neúplné)“ i při chybějícím řádku nebo souboru. |
| R-64 (trvá) | Nízká | pence | Po „Ano, je“ vyjde u drobných řádků o pár desítek korun víc. V tomto kole neověřováno. | Viz kolo 6. | Viz dřívější návrh. |
| R-59 (zbytek) | Nízká | pravidlo „otázka vždy“ | U sloupce „Value currency“, „Amount currency“, „Proceeds currency“, „Subtotal currency“ se průvodce nezeptá, i když bere částku z jiného sloupce („Total“). Velmi neobvyklé. Může počkat. | `…,Total,Value currency` s částkami v korunách a „USD“: daň 187 320 Kč bez otázky. | Výjimku dát jen sloupci pojmenovanému podle vybrané částky. |
| R-77 (nový, následek R-69) | Nízká | Kraken s akciemi | Nepřečtený řádek z výpisu Krakenu zpochybní i výsledek o akciích. Může počkat. | Řádek „margin“ z Krakenu + akcie: „Podle přečtených řádků“. | Krakenu nastavit druh „krypto“. |
| R-78 (nový, následek R-65) | Nízká | falešné zamčení | Výpis se sloupci „Kurz nákup“ a „Kurz prodej“ (kurzy měn) se zamkne jako uzavřené pozice. Může počkat. | `…;Částka;Kurz nákup;Kurz prodej;Měna`: nenačte se. | Slovo „kurz“ brát jako cenu jen s dalším znakem pozice. |
| R-20 (trvá) | Nízká | obě stránky na mobilu | Stránky jsou velmi dlouhé. | 19 082 a 22 374 bodů. | Rozdělit do kroků. |
| R-46 (trvá) | Nízká | spodní lišta | Popisek se uřízne. | „Bez 1 souboru: do dalšího osvobození“: potřebuje 227 bodů, má 169. | Zkrátit. |
| R-47 (trvá) | Nízká | „Celkem měny“ | Předvybere „Měna ceny“, pak se zeptá. | Tlačítko zamčené. | Rozpoznat tvar „měny“. |
| R-48 (trvá) | Nízká | „Unstake“ | Navrhne se jako odměna. | Ověřeno spuštěním. | Nic nenavrhovat. |
| R-51 (trvá) | Nízká | „Cancel After“ | Zbytečná otázka. | Ověřeno spuštěním. | Vyjmout „after“. |
| R-58 (trvá) | Nízká | „Buy - NETFLIX“, „OPEN BUY“ | Zbytečná otázka na typ. | Ověřeno spuštěním. | Hledat jen záporná slova. |
| R-72 (trvá) | Nízká | poplatek s počtem kusů | Poplatek u akcií odečte kusy. Velmi neobvyklé. | Daň **19 500 Kč** místo **0 Kč**. | U cenných papírů kusy neodečítat. |

#### Vstupy k zopakování
Data jsou vymyšlená. Ulož jako `.csv`, nahraj do Hlídače časového testu, druh „cenné papíry“.

**Vstup 1 (R-73).** Jen potvrdit otázku na měnu. Daň je v kroku 3.

```
Datum;Typ;Symbol;Počet;Cena;Měna;Poplatek (CZK)
6.1.2025;Nákup;AAPL;100;200;USD;500
2.3.2026;Prodej;AAPL;100;300;USD;500
```

**Vstup 2 (R-73, Degiro).** Typ transakce „Není, podle znaménka množství“.

```
Datum,Čas,Produkt,ISIN,Referenční burza,Venue,Počet,Cena,,Hodnota v domácí měně,,Hodnota CZK,Směnný kurz,Poplatek AutoFX,Transakční a/nebo poplatky třetích stran CZK,Celkem CZK,ID objednávky,
13-01-2025,15:00,APPLE INC,US0378331005,NDQ,XNAS,100,200.00,USD,-20000.00,USD,-482740.00,0.0414,0.00,-100.00,-482840.00,,a1
16-03-2026,15:00,APPLE INC,US0378331005,NDQ,XNAS,-100,300.00,USD,30000.00,USD,622110.00,0.0482,0.00,-100.00,622010.00,,a2
```

**Vstup 3 (R-65).** V průvodci: Datum „Datum koupě“, Aktivum „Titul“, Cena za kus „Cena koupě“.

```
Titul;Typ;Počet;Datum koupě;Cena koupě;Datum prodeje;Cena prodeje;Měna
CEZ;Nákup;100;6.1.2025;900;2.3.2026;1500;CZK
KB;Nákup;100;6.1.2025;900;2.3.2026;1500;CZK
```

**Vstup 4 (R-74).** Poplatek „už je započítaný“.

```
Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Exchange rate,Result,Currency (Result),Total,Currency (Total),Withholding tax,Currency (Withholding tax),Currency conversion fee,Currency (Currency conversion fee)
Deposit,2025-01-03 10:00:00,,,,,,,,,,100000,CZK,,,,
Market buy,2025-01-06 15:00:00,US0378331005,AAPL,"Apple",10,200,USD,0.0414,,,48346,CZK,,,72,CZK
Market sell,2026-03-02 15:00:00,US0378331005,AAPL,"Apple",10,300,USD,0.0482,13937,CZK,62118,CZK,,,93,CZK
```

### Kontrolní příklady

| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| R-66 (SHIB) a obměny s českými hlavičkami, mezerou, tisíci | 18 851 Kč | 18 851 Kč | ano |
| R-67 A (eura a dolary u čísel) a tři obměny | 36 919 Kč | 36 919 Kč | ano |
| R-67 B („150 600 Kč“ vedle sloupce s eury) | 2 925 Kč | 2 925 Kč | ano |
| 100 akcií za 200 a 300 USD, poplatek „100 Kč“ v buňce | 20 876 Kč | 20 876 Kč | ano |
| 1 500 náhodných souborů kolem limitu 100 000 Kč | správná strana limitu | ve všech | ano |
| Vstup 1 (R-73) | (622 110 − 482 740 − 1 000) × 15 % = 20 756 Kč | 17 540 Kč | **ne** |
| Vstup 2 (R-73) | (638 520 − 494 700 − 200) × 15 % = 21 543 Kč | 20 883 Kč | **ne** |
| Vstup 3 (R-65) | (300 000 − 180 000) × 15 % = 18 000 Kč | 0 Kč, „žádný prodej“ | **ne** |
| „Commission Asset“ (R-66) | 18 851 Kč | 0 Kč | **ne** |
| „Amount“ v korunách, ceny v dolarech (R-75) | 20 906 Kč | 0 Kč | **ne** |
| Poplatek s počtem kusů (R-72) | 0 Kč | 19 500 Kč | **ne** |

### Co se nepodařilo zkontrolovat
- Žádný skutečný výpis. Všechna rozložení jsem složil z veřejných popisů a znalosti.
- Přesné názvy sloupců novějšího exportu Degira pro korunový účet (R-73). Ve veřejných ukázkách jsem je našel pro EUR a CHF, korunovou podobu a to, že český účet je v CZK, odvozuji.
- R-64 (pence) a právní stav: v tomto kole neověřováno, pravidla se v kontrolovaných změnách neměnila.
- Rychlost stránek, jiné prohlížeče než Chromium, běh automatu na kurzy na GitHubu.

### Co má David vyzkoušet sám
1. Dokud není opravená R-73, u výpisu s poplatky v jiné měně než obchod zkontrolovat nákupní cenu v tabulce držených nákupů proti výpisu.
2. Po opravě nahrát vlastní výpis a porovnat „Letos prodáno za“, počet prodejů a poplatky s tím, co ukazuje broker nebo burza.
3. Máš-li Degiro, podívej se, jak se ve tvém exportu jmenují sloupce s poplatky a částkou.

O opravách a sloučení se rozhoduje v původní session „Pracuj od kontext. 02“.

## Stav oprav po kole 7 a náhled přečtených obchodů (2026-12-31)

Na Davidův pokyn „Opravit i s náhledem“ je opravila session, která dělala i většinu předchozích oprav. **Tuhle opravu zatím nikdo nezávisle nezkontroloval**, verdikt kola 7 proto platí dál, dokud ho nezmění další kolo. Oddíly výše jsem neměnil. Skutečné výpisy nemám, všechna data jsou vymyšlená.

### Náhled: jak nástroj soubor přečetl

Kontroly pořád nacházely další rozložení, u kterých průvodce něco vybral špatně a nikomu to neřekl. Průvodce proto před potvrzením nově ukáže, co ze souboru přečetl:

- kolik je nákupů a prodejů a za kolik celkem, zvlášť pro každou měnu, kolik jsou poplatky, jaké je období a co se obchodovalo,
- příklady celou větou („nákup 100 AAPL 6. 1. 2025 za 20 000 USD (200 USD za kus), poplatek 500 CZK“),
- upozornění, když v souboru nenašel žádný prodej, žádný nákup nebo částku,
- sloupce, které nepoužil, i s ukázkou hodnoty,
- řádky, které nepřečte nebo schválně vynechá, a proč.

Náhled se ukáže, až jsou zodpovězené všechny otázky, a po každé změně se přepočítá. Tlačítko se teď jmenuje „Sedí to, načíst soubor“ a použije přesně to, co je v náhledu. Náhled není u vzorové šablony ani u dvou přednastavených formátů, ty se načtou rovnou.

### Nálezy

| ID | Stav | Co se změnilo | Ověření |
|---|---|---|---|
| R-73 | Opraveno, čeká na kontrolu | Měna napsaná v názvu sloupce s poplatkem („Poplatek (CZK)“, „Fee EUR“, „CZK fee“, „Fee ($)“) se předvyplní a je v průvodci vidět. Totéž částka a cena: „Total (CZK)“, „Hodnota CZK“ a „Price USD“ se dřív jako částka nepoznaly vůbec. Když si název a sloupec s měnou odporují, průvodce se zeptá. | Vstup 1 **20 756 Kč**, vstup 2 (Degiro) **21 543 Kč**. |
| R-65 (zbytek) | Opraveno, čeká na kontrolu | Doplněné názvy (koupě, nabytí, zcizení, start, end, začátek, konec) a dvojice stejně pojmenovaných sloupců jako v MetaTraderu 5. Kde název nic neříká, ale druhé datum na řádku je dál než 14 dní, průvodce se zeptá, jestli je na řádku jen jeden obchod. | Vstup 3 zamčený. „Od / Do“, „Datum 1 / Datum 2“ a „In / Out“ vyvolají otázku. |
| R-74 | Opraveno, čeká na kontrolu | Vklad, výběr, převod a u cenných papírů i úrok v penězích bez názvu titulu jsou mezi vynechanými s důvodem. Výsledek kvůli nim není „neúplný“. „Cash top-up“ se pozná jako vklad. U krypta zůstává odměna bez názvu mince mezi nerozpoznanými, protože to může být mince. | Vstup 4 bez nerozpoznaného řádku. |
| R-66 (zbytek) | Opraveno, čeká na kontrolu | Poznají se další názvy („Commission Asset“, „Mince poplatku“, „FeeCoin“). U sloupce „Coin“ nebo sloupce bez názvu za poplatkem se průvodce zeptá. | Vstup z kola 7 **18 851 Kč**. |
| R-75 | Opraveno, čeká na kontrolu | Když nepoužitý sloupec s částkou říká aspoň dvakrát víc nebo míň než množství × cena, průvodce se zeptá a poradí, který sloupec vybrat. | Vstup z kola 7 se zeptá, po výběru sloupce „Amount“ **20 906 Kč**. |
| R-76 | Opraveno, čeká na kontrolu | Soubor, kde je počet kusů jen v komentáři („OPEN BUY 100 @ 900.00“), se nenačte a stránka poradí šablonu nebo doplnění sloupce s počtem. „Amount“ u akcií bez ceny a bez částky vyvolá otázku, jestli jsou to kusy. | S doplněným sloupcem vychází ruční výpočet 9 000 Kč. |
| R-69 (zbytek) | Opraveno, čeká na kontrolu | V kroku 3 je u daně „(neúplné)“ i při nepřečteném řádku nebo nenačteném souboru. | Test. |
| R-59 (zbytek) | Opraveno, čeká na kontrolu | Výjimku z otázky má už jen sloupec pojmenovaný podle vybrané částky nebo podle částky celkem. „Value currency“ u částky „Total“ se potvrzuje. | Test. |
| R-77, R-78 | Opraveno, čeká na kontrolu | Nepřečtený řádek z Krakenu patří ke kryptu. „Kurz nákup“ a „Kurz prodej“ soubor nezamknou, průvodce se jen zeptá. | Testy. |
| R-46, R-47, R-48, R-51, R-58, R-72 | Opraveno, čeká na kontrolu | Kratší popisek spodní lišty, tvar „měny“, „Unstake“ a „Close buy“ se nehádají, „Cancel After“ a „Cancelable“ nejsou zrušené pokyny, „Buy - NETFLIX“ a „OPEN BUY“ jsou nákup, poplatek u akcií neubírá kusy. | Testy, lišta změřená na 360 a 375 bodech. |
| R-20 | Neopraveno | Rozdělit dlouhé stránky do kroků je rozhodnutí o podobě stránek. Náhled průvodce ještě prodlužuje. | |
| R-64 | Neopraveno | Pence po „Ano, je“: rozdíl pár desítek korun. | |

### Výsledky kontrol po opravách

| Kontrola | Výsledek |
|---|---|
| `npm test` (výpočty) | 1267 z 1267, nových 30. Na kódu před opravou jich 28 padá, zbylé dva hlídají, že se nic nepokazilo |
| `npm run build` | v pořádku, 34 souborů |
| Testy v prohlížeči (celý web) | 275 z 275, nových 7, všechny na šířce 375 px |
| Přístupnost, šířka 360 px, chyby v konzoli, cizí požadavky, obsah bez JavaScriptu | 33 stránek bez chyby. Průvodce s otevřeným souborem i náhled zvlášť, světlý i tmavý režim: bez chyby |
| Nová náhodná zkouška: 12 000 souborů s měnou v názvu sloupce, mincí u poplatku nebo částkou v jiné měně než cena | Částka špatně nebo chybí bez otázky: 5 671 → 0. Poplatek ve špatné měně bez otázky: 1 684 → 66. Obecné potvrzení měny zkouška vždycky odklikla, takže se jako otázka nepočítá |
| Dřívější náhodná zkouška měn | 5 000 souborů, žádná tichá špatná částka |
| Běžná rozložení (Revolut, Trading 212, Coinbase, Degiro, Fio, Bitstamp), složená z veřejných popisů | Nic se nově nezamklo, „CASH TOP-UP“ už se neptá |
| Rychlost, soubor s 20 000 řádky | Překreslení průvodce 2,8 → 3,3 s, protože počítá i náhled. Načtení po potvrzení 3,4 s → hned. U 2 000 řádků trvá překreslení asi čtvrt sekundy |

Náhodná zkouška má stejného autora jako oprava, takže neukáže rozložení, která autora nenapadla.

**Navíc:** seznam „co ještě chybí“ v průvodci a u ručního zadání měl pro čtečky obrazovky chybně označenou roli. Opraveno, hlídá to nový test v prohlížeči.

### Co zůstává otevřené

- Zbylých 66 poplatků z náhodné zkoušky: mince napsaná v názvu bez závorky („SHIB fee“), kterou nástroj nezná a se kterou se v souboru neobchoduje. Průvodce ji vezme v měně obchodu. V náhledu je to vidět.
- Když je v souboru víc sloupců s poplatky, započítá se jeden. Ostatní jsou v náhledu mezi nepoužitými.
- Náhled pomůže jen tomu, kdo si ho přečte. Otázky a zámky proto zůstaly.

### Na co se zaměřit při příští kontrole

- Jestli je z náhledu špatné přečtení opravdu poznat, hlavně na mobilu a u dlouhého výpisu.
- Měna v názvu sloupce v podobách, které tu nejsou, a její spor se sloupcem „Měna“.
- Jestli nové otázky (jeden obchod na řádku, mince poplatku, jiná částka) nezdržují u běžných výpisů.

## Kolo 8 (krátká kontrola oprav po kole 7 a náhledu) – 2026-12-31
Kontroloval: Claude v nové session, která na nástroji ani opravách nepracovala, effort high (přesný název modelu je v chatu) · Větev: `claude/wonderful-faraday-a3ye68` · Commit: `5bb491a`

### Verdikt
**Nepouštět**

Opravy z kola 7 na svých vstupech drží, náhled ukazuje přesně to, co se po potvrzení načte, a všechny testy procházejí. Zbývá ale jedna kritická chyba: u novějšího výpisu po vzoru Degira s **nenulovým poplatkem AutoFX** (poplatek za převod měny) nástroj vezme koruny jako dolary a **bez otázky ukáže o hodně nižší daň** (12 130 Kč místo 21 129 Kč, v jiném příkladu 0 Kč místo 2 015 Kč). Chyba je starší než tyhle opravy, ale kolo 7 ani popis oprav ji neodhalily, protože zkušební soubor měl AutoFX 0,00 (R-79).

### Ověření oprav
Vstupy z kola 7 jsem nahrál do sestaveného webu na šířce 375 px, obměny jsem zkoušel hlavně přímo ve výpočtech. Očekávané daně jsem spočítal sám. V prohlížeči nic nepřetékalo, v konzoli nebyla chyba a neodešel žádný cizí požadavek.

| ID | Drží oprava? | Jak ověřeno |
|---|---|---|
| R-73 | **Na vstupech ano, u Degira jen zčásti** (viz R-79) | Vstup 1: 20 756 Kč. Vstup 2: 21 543 Kč. Obměny („Poplatek v Kč“, „CZK poplatek“, „Poplatky [CZK]“, „Fee ($)“, „Commission CZK“…): správně, kromě „FeeCZK“ a „Komise (CZK)“, které se jako poplatek nepoznají (daň vyjde vyšší a sloupec je v náhledu). Spor názvu se sloupcem vyvolá otázku. Po změně sloupce přednastavená měna nezůstane. |
| R-65 (zbytek) | Ano | 19 dvojic názvů s českými i anglickými hlavičkami: všechny se zamknou, nebo se průvodce zeptá. Bez otázky projde jen nezvyklý název a obchod kratší než 15 dní, náhled pak hlásí „žádný prodej“. |
| R-66 (zbytek) | Ano, okrajové názvy zbývají | „Commission Asset“, „Mince poplatku“, „FeeCoin“, „feeCcy“, „Coin“, sloupec bez názvu: správně, nebo otázka, která vede k výsledku. „Fee symbol“, „Symbol poplatku“ ne, viz R-66 níže. |
| R-74 | Ano | Vstup 4 a výpisy po vzoru Trading 212, Revolutu a vlastní tabulky s vkladem, úrokem, výběrem a převodem: nic nerozpoznaného. Vklad s kusy bez názvu titulu a nákup bez titulu dál hlásí chybu. |
| R-75 | **Jen zčásti** | Vstup: průvodce se zeptá, po výběru „Amount“ 20 906 Kč. U sloupců „Hodnota“, „Cena celkem“, „Market value“ se neptá (R-75, R-81). |
| R-76 | Ano | Vstup a české obměny se zamknou s pravdivým vysvětlením. Rada „doplň sloupec Počet kusů“ funguje. |
| R-69, R-59 (zbytky) | Ano | U daně v kroku 3 je „(neúplné)“; „Value currency“ se potvrzuje. |
| R-77, R-78 | Ano | Testy; „Kurz nákup / Kurz prodej“ vede jen k otázce. |
| R-47, R-48, R-51, R-58, R-72 | Ano | Ověřeno spuštěním. „Cancel After“ a „Cancelable“ se neptají, „Buy - NETFLIX“ je nákup, „Close buy“ a „Unstake“ se nehádají. |
| R-46 | **Ne úplně** | Na 360 px je popisek „Bez 1 souboru: osvoboz…“ uříznutý (160 bodů do 154). Test měří jen podobu „Bez 12 řádků“. |

**Náhled:** počty, součty po měnách, poplatky, období a příklady seděly s ručním výpočtem. Po potvrzení se použije totéž: 8 400 náhodných změn výběru sloupců bez jediného rozdílu mezi náhledem a čerstvým čtením, v prohlížeči se dvěma soubory, úvodním řádkem a potvrzením v opačném pořadí také. Text ze souboru se do stránky jako kód nevloží. Ze 12 a více souborů se špatným čtením jsou na pohled poznat chybějící prodeje, chybějící částky, nepoužité sloupce (kromě R-81) a nesmyslně velké poplatky. **Špatnou měnu pozná jen ten, kdo ví, co hledat** (R-79, R-75).

**Testy:** `npm ci`, `npm test` 1267 z 1267, `npm run build` 34 souborů, testy v prohlížeči 275 z 275, kontrola webu 33 stránek bez chyby. Nové testy zkoušejí to, co říká jejich název, a očekávané částky sedí. Chybí hlavně Degiro s nenulovým AutoFX (R-79), ID jako datum (R-80) a lišta při chybějícím souboru (R-46).

**Zbytečné otázky a zamykání:** 23 vymyšlených výpisů po vzoru XTB, Trading 212, Revolutu, Degira, Fio, Interactive Brokers, Binance, Coinbase, Krakenu, Bitstampu, Anycoinu, Coinmate a českých tabulek na `4734fd3` a `5bb491a`. Kromě výpisu hotovostních operací XTB (ten se teď zamkne správně) se nic nově nezamklo a žádná rada nevedla dokola. Revolut akcie, Anycoin historie, Coinmate a XTB se čtou lépe. IBKR Flex (datum „20250106“) a výpis účtu Revolut s kryptem se nepřečtou stejně jako dřív a stránka to ohlásí. Nová zbytečná otázka vzniká u desetimístných čísel (R-80).

**Vlastní náhodná zkouška:** asi 5 400 souborů se známou pravdou ve 14 rozloženích. Nižší daň bez otázky: 101 souborů. 89 z nich je jedno rozložení (cena bez měny a vedle ní částka v korunách pod názvem, který průvodce nehlídá, R-75), 12 je sloupec „Coin“ s měnou poplatku ve výpisu akcií, což skutečný výpis nejspíš nemá. Vyšší daň bez otázky: hlavně dva sloupce s poplatky (R-87). Degiro náhodná zkouška neobsahovala, R-79 jsem našel na vzorových výpisech.

### Nálezy
Počty: **1 kritický, 0 vysokých, 5 středních, 10 nízkých.**

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-79 (nový, chyba starší než opravy, souvisí s R-73) | **Kritická** | průvodce, měna poplatku | **Poplatek AutoFX u Degira se čte v měně akcie, ale je v měně účtu.** Sloupec „Poplatek AutoFX“ nemá měnu v názvu. Nástroj ho navíc upřednostní před sloupcem „… poplatky třetích stran CZK“, který měnu má. Bez otázky. Poznámka v průvodci upozorní jen na druhý sloupec s poplatkem, o měně neříká nic, a náhled ukáže „poplatek 1 206,85 USD“, což laik se souborem v ruce nejspíš nepozná (číslo sedí). Že je AutoFX v měně účtu, plyne ze stavby souboru (Celkem = Hodnota + AutoFX + poplatky), skutečný výpis jsem neměl. Pravděpodobnost: **vysoká u klientů Degira**, kterým Degiro účtuje AutoFX a mají tenhle formát exportu. **Zdržet zveřejnění.** | Vstup 1: daň **12 130 Kč** místo **21 129 Kč**. Vstup 2: **0 Kč** místo **2 015 Kč**. Na `4734fd3` stejně. | Sloupec AutoFX brát v měně účtu (podle „Celkem CZK“), nebo se na měnu poplatku zeptat, když jiný poplatek nebo částka v souboru mají jinou měnu. Sečíst oba sloupce. |
| R-80 (nový, z oprav) | Střední | otázka „jen jeden obchod na řádku?“ | **Desetimístné nebo třináctimístné číslo se čte jako datum.** „Order ID“, „Position ID“, „User_ID“, číslo účtu: průvodce se zeptá, jestli na řádku není nákup a prodej, a radí soubor odebrat. Po „Ano, každý má svůj řádek“ je výsledek správný. Pravděpodobnost: **střední** (záleží na tom, jak dlouhá čísla export má). Doporučuji opravit zároveň s R-79, je to malá věc. | `Date,Type,Symbol,Quantity,Price,Currency,Order ID` s ID `4829471532`: otázka. Na `4734fd3` bez otázky. | Při hledání druhého data nebrat holá čísla. |
| R-75 (zbytek) | Střední | jiná částka vedle množství × cena | U názvů „Hodnota“, „Cena celkem“, „Total price“, „Market value“, „Sum“, „Debit“, „Consideration“ se průvodce nezeptá. Nastane jen, když je cena v cizí měně a soubor to nikde neříká (sloupec „Měna“ patří k částce). Pravděpodobnost: **velmi malá**. Může počkat. | `…;Cena;Cena celkem;Měna` s cenou 200 a 300 a částkou 482740 a 622110 CZK: daň **0 Kč** místo **20 906 Kč**. | Doplnit názvy. |
| R-81 (nový, z náhledu) | Střední | náhled, nepoužité sloupce | Sloupec „Hodnota“ se přiřadí k poli pro směny krypta i u akcií. Náhled ho pak **neuvede mezi nepoužitými**, i když se nepoužil. Pravděpodobnost: **malá** („Hodnota“ je běžný český název, škodí ale jen spolu s R-75). Může počkat. | Totéž jako u R-75 se sloupcem „Hodnota“: v náhledu o „Hodnotě“ není ani slovo. | U souboru bez směn pole „hodnota“ nepočítat za použité. |
| R-82 (nový, z oprav) | Střední | otázka na měnu částky | Sloupec „Total (CZK)“ bez ceny za kus a vedle „Currency = USD“: otázka „Je částka opravdu v měně USD?“ nezmíní, že název říká CZK. Po „Ano, je“ vyjde částka asi 23× vyšší; náhled to ukáže („482 740 USD“). Pravděpodobnost: **velmi malá**. Může počkat. | `Date,Type,Symbol,Quantity,Total (CZK),Price currency`. | Doplnit větu o názvu jako u druhé podoby otázky. |
| R-87 (nový číslem, trvá od R-38) | Střední | víc sloupců s poplatky | Započítá se jen jeden sloupec (Fio „Poplatky v CZK / USD / EUR“, Degiro dva poplatky). Daň vyjde o něco vyšší. Náhled sloupec uvede mezi nepoužitými. Pravděpodobnost: **vysoká** u těchto brokerů, rozdíl obvykle desítky až stovky korun v tvůj neprospěch. Může počkat (u Degira řešit s R-79). | Fio se dvěma měnami: 29 780 Kč místo 29 726 Kč. | Sčítat sloupce s poplatky, každý ve své měně. |
| R-66 (zbytek) | Nízká | sloupec s mincí poplatku | „Fee symbol“, „Fee ticker“, „Symbol poplatku“, „Kryptoměna poplatku“: SHIB se vezme jako euro. Nově je to z náhledu vidět („Poplatky: celkem 40 000 EUR“). Pravděpodobnost: **velmi malá**. Může počkat. | 1 BTC za 20 000 a 25 000 EUR, poplatek 20 000 SHIB: daň **0 Kč** místo **asi 15 551 Kč**. | Doplnit názvy. |
| R-65 (zbytek) | Nízká | nezvyklé názvy a krátké držení | „Od / Do“ a dvě ceny, obchody do 14 dnů: bez otázky se načtou jen nákupy. Náhled hlásí „žádný prodej“. Pravděpodobnost: **velmi malá**. Může počkat. | `Titul;Typ;Počet;Od;Cena;Do;Výsledná cena`. | – |
| R-83 (nový, z oprav) | Nízká | zkratka v závorce u poplatku | „Fee (SEC)“, „Fee (TAF)“, „Fee (FX)“, „Fee (ALL)“: „Měnu SEC neznáme“. Po ručním výběru měny to jde dál. Pravděpodobnost: **velmi malá**. Může počkat. | Sloupec `Fee (SEC)`. | Neznámou zkratku nebrat jako minci u cenných papírů. |
| R-84 (nový, z oprav) | Nízká | falešné zamčení | „Start price / End price“ a „Begin value / End value“ na řádku s jedním obchodem soubor nově zamknou. Pravděpodobnost: **velmi malá**. Může počkat. | `Date,Symbol,Side,Quantity,Start price,End price,Currency`. | – |
| R-85 (nový, z oprav) | Nízká | typ obchodu | „Nákup neúspěch“ a „Nákup - nedostatek prostředků“ se nově navrhnou jako nákup (dřív se průvodce ptal). Návrh je v průvodci vidět. Pravděpodobnost: **velmi malá**. Může počkat. | Ověřeno spuštěním. | Doplnit slova „neúspěch“, „nedostatek“. |
| R-86 (nový) | Nízká | měna v názvu | „Fee (C$)“ se čte jako americký dolar, „Fee (USD in CZK)“ a „Fee USD/CZK“ jako měna obchodu. Bez otázky. Pravděpodobnost: **velmi malá**. Může počkat. | 100 akcií za 200 a 300 USD, poplatek 500 ve sloupci `Fee USD/CZK`: daň 17 540 Kč. | U dvou měn v názvu se zeptat. |
| R-88 (nový) | Nízká | rada u nepřečtených řádků | „Price (USD)“ vedle „Currency = CZK“: řádky se odmítnou s radou doplnit částku v CZK. Rada nezmíní, že jde vybrat měnu USD ručně. Pravděpodobnost: **malá**. Může počkat. | Po ruční volbě USD vyjde 20 906 Kč. | Doplnit větu do rady. |
| R-46 (trvá) | Nízká | spodní lišta, 360 px | Uříznutý popisek, viz výše. Může počkat. | 160 bodů do 154. | Zkrátit. |
| R-20 (trvá) | Nízká | obě stránky na mobilu | Stránky jsou velmi dlouhé, náhled je prodloužil. Může počkat. | Neměřeno znovu. | Rozdělit do kroků. |
| R-64 (trvá) | Nízká | pence | Neověřováno. Může počkat. | Viz kolo 6. | Viz dřívější návrh. |

#### Vstupy k zopakování (R-79)
Data jsou vymyšlená. Ulož jako `.csv`, nahraj do Hlídače časového testu, druh „cenné papíry“, typ transakce „podle znaménka množství“, pořadí v datu „den, měsíc“. Daň je v kroku 3.

**Vstup 1** – správně **21 129 Kč** (všechny poplatky jsou v korunách), nástroj ukáže **12 130 Kč**.

```
Datum,Čas,Produkt,ISIN,Referenční burza,Venue,Počet,Cena,,Hodnota v domácí měně,,Hodnota CZK,Směnný kurz,Poplatek AutoFX,Transakční a/nebo poplatky třetích stran CZK,Celkem CZK,ID objednávky,
13-01-2025,15:00,APPLE INC,US0378331005,NDQ,XNAS,100,200.00,USD,-20000.00,USD,-482740.00,0.0414,-1206.85,-100.00,-484046.85,,a1
16-03-2026,15:00,APPLE INC,US0378331005,NDQ,XNAS,-100,300.00,USD,30000.00,USD,622110.00,0.0482,-1555.28,-100.00,620454.72,,a2
```

**Vstup 2** – správně **2 015 Kč**, nástroj ukáže **0 Kč**. Stejný soubor, jen druhý řádek:

```
16-03-2026,15:00,APPLE INC,US0378331005,NDQ,XNAS,-100,240.00,USD,24000.00,USD,510816.00,0.0470,-1277.04,-100.00,509438.96,,a2
```

### Kontrolní příklady

| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| Kolo 7, vstup 1 (R-73) | 20 756 Kč | 20 756 Kč | ano |
| Kolo 7, vstup 2 (Degiro, AutoFX 0) | 21 543 Kč | 21 543 Kč | ano |
| Kolo 7, vstup 3 (R-65) | soubor nejde načíst | zamčeno s vysvětlením | ano |
| Kolo 7, vstup 4 (R-74): prodej 62 211 Kč, pod limitem | 0 Kč | 0 Kč | ano |
| R-75 po výběru „Amount“ | (622 110 − 482 740) × 15 % = 20 906 Kč | 20 906 Kč | ano |
| R-76 s doplněným počtem kusů | (150 000 − 90 000) × 15 % = 9 000 Kč | 9 000 Kč | ano |
| **R-79, vstup 1** | (30 000 × 21,284 − 20 000 × 24,735 − 2 962,13) × 15 % = 21 129 Kč | 12 130 Kč | **ne** |
| **R-79, vstup 2** | (24 000 × 21,284 − 20 000 × 24,735 − 2 683,89) × 15 % = 2 015 Kč | 0 Kč | **ne** |
| R-75 se sloupcem „Cena celkem“ | 20 906 Kč | 0 Kč | **ne** |

### Co se nepodařilo zkontrolovat
- Žádný skutečný výpis. Všechna rozložení jsem složil z veřejných popisů a znalosti.
- Měnu sloupce „Poplatek AutoFX“ v oficiální dokumentaci Degira (R-79). Stránky s ukázkami se z tohoto prostředí nepodařilo otevřít; opírám se o stavbu souboru a o popisy, podle kterých „Celkem“ obsahuje poplatky i AutoFX. Jak často je sloupec nenulový, nevím.
- Jak dlouhá čísla pokynů a účtů mají skutečné exporty (R-80).
- Rychlost u velkých souborů, jiné prohlížeče než Chromium, běh automatu na kurzy, právní stav (pravidla se v kontrolovaných změnách neměnila).
- Tvrzení, že na kódu před opravou padá 28 nových testů.

### Co má David vyzkoušet sám
1. Máš-li Degiro: otevři svůj export transakcí a podívej se, jestli je ve sloupci „Poplatek AutoFX“ (nebo „AutoFX Fee“) nenulové číslo a v jaké měně je na výpisu účtu. Dokud R-79 není opravená, u takového souboru vyber v průvodci u „Měna poplatku“ jednu měnu CZK (vstup 1 pak dá 21 159 Kč, o 30 Kč víc kvůli druhému poplatku).
2. Nahraj vlastní výpis a v náhledu porovnej počet nákupů a prodejů, částky, **měnu u poplatků** a seznam nepoužitých sloupců.
3. Zeptá-li se průvodce „Je na každém řádku jen jeden obchod?“ kvůli číslu pokynu nebo účtu, je správná odpověď „Ano“ (R-80).

O opravách a sloučení se rozhoduje v původní session „Pracuj od kontext. 02“.

## Stav oprav po kole 8 (2027-01-01)

Na Davidův pokyn „Opravit i střední nálezy“ je opravila session, která dělala i většinu předchozích oprav. **Tuhle opravu zatím nikdo nezávisle nezkontroloval**, verdikt kola 8 proto platí dál, dokud ho nezmění další kolo. Oddíly výše jsem neměnil. Skutečné výpisy nemám, všechna data jsou vymyšlená.

### Nálezy

| ID | Stav | Co se změnilo | Ověření |
|---|---|---|---|
| R-79 | Opraveno, čeká na kontrolu | Měnu poplatku, který ji nemá napsanou, průvodce zkusí doložit součtem: když se „Celkem CZK“ liší od „Hodnota CZK“ na každém řádku přesně o poplatky, jsou v korunách. Předvyplní to a napíše proč. Když to doložit nejde a v souboru je u obchodu i jiná měna, zeptá se. Měna patřící jinému poplatku („Currency (Commission)“) se už nepřebírá. | Vstup 1 **21 129 Kč**, vstup 2 **2 015 Kč**, bez jediné otázky navíc. |
| R-87 | Opraveno, čeká na kontrolu | Poplatky z víc sloupců se sčítají, v různých měnách každý svým kurzem. Samy od sebe jen tehdy, když na žádném řádku není víc než jeden, nebo když to dokládá součet. Jinak se průvodce zeptá, protože může jít o tentýž poplatek ve dvou měnách. Volba je vidět a jde změnit. | Fio se dvěma měnami: ruční výpočet 21 937 Kč sedí. „Fee (USD)“ vedle „Fee (CZK)“ vyvolá otázku. |
| R-80 | Opraveno, čeká na kontrolu | Dlouhé číslo se bere jako datum jen ve sloupci, který se tak jmenuje. | „Order ID“, „Position ID“, „User_ID“ a „Číslo účtu“ bez otázky. |
| R-75 (zbytek) | Opraveno, čeká na kontrolu | Kontrola částky zná i „Hodnota“, „Cena celkem“, „Celková cena“, „Total price“, „Market value“, „Sum“, „Debit“, „Consideration“ a další. | Všech osm názvů vyvolá otázku, po výběru sloupce **20 906 Kč**. |
| R-81 | Opraveno, čeká na kontrolu | „Hodnota“, kterou nástroj použije jen u směn krypta, je u ostatních souborů mezi nepoužitými sloupci. | Test. |
| R-82 | Opraveno, čeká na kontrolu | Otázka na měnu řekne, že sloupec „Total (CZK)“ má v názvu CZK, a co vybrat. | Podle rady vyjde 20 906 Kč. |
| „Datum obchodu“ | Opraveno, čeká na kontrolu | Průvodce pozná i další názvy data („Datum obchodu“ z výpisu Fio, „Transaction date“, „Execution time“). V kole 8 to nález nebyl, všiml jsem si toho při ověřování. | Test. |
| R-83 | Opraveno, čeká na kontrolu | „Fee (SEC)“, „Fee (TAF)“, „Fee (FX)“ a podobné zkratky se neberou jako mince. Bylo to potřeba ke sčítání. | Test. |
| R-86 | Zčásti | U dvou měn v názvu („Fee USD/CZK“) se průvodce zeptá. „Fee (C$)“ se pořád čte jako americký dolar. | Test. |
| R-20, R-64, R-84, R-85, R-88, zbytky R-46, R-65 a R-66 | Neopraveno | Nízké nálezy, které v zadání nebyly. | |

### Výsledky kontrol po opravách

| Kontrola | Výsledek |
|---|---|
| `npm test` (výpočty) | 1285 z 1285, nových 18. Dva starší testy jsem upravil, protože popisovaly staré chování: druhý poplatek byl jen v poznámce, a u poplatku bez měny vedle sloupce s jinou měnou se průvodce neptal |
| `npm run build` | v pořádku, 34 souborů |
| Testy v prohlížeči (celý web) | 278 z 278, nové 3, všechny na šířce 375 px, otázky na poplatky i v tmavém režimu |
| Přístupnost, šířka 360 px, chyby v konzoli, cizí požadavky, obsah bez JavaScriptu | 33 stránek bez chyby |
| Nová náhodná zkouška: 6 000 souborů s jedním až třemi poplatky v různých měnách, se známou pravdou, na otázky se odpovídá správně | Poplatek špatně bez otázky: 3 014 → 171. Zbylých 171 viz níže |
| Dřívější náhodná zkouška měn a částek | 2 500 souborů, žádná tichá špatná částka, poplatků ve špatné měně 13 → 11 |
| Běžná rozložení (Revolut, Trading 212, Coinbase, Degiro, Fio, Bitstamp), složená z veřejných popisů | Nic se nově neptá. Fio se „Datum obchodu“ se nově načte |
| Rychlost, soubor s 20 000 řádky a dvěma poplatky | Překreslení průvodce 1,4 → 1,6 s |

Náhodná zkouška má stejného autora jako oprava, takže neukáže rozložení, která autora nenapadla.

**Navíc:** prázdný nadpis sloupce v ukázce souboru (Degiro má na konci řádku čárku) hlásila kontrola přístupnosti jako chybu. Opraveno.

### Co zůstává otevřené

- Zbylých 171 poplatků z náhodné zkoušky: poplatek se platil v měně účtu, ale ta u žádného údaje toho obchodu není. Ze souboru to poznat nejde, průvodce bere měnu obchodu. V náhledu je měna poplatku vidět.
- Vrácený poplatek (opačné znaménko) se sčítá bez znaménka, tak jako dřív. Když je takový řádek mezi víc poplatky, průvodce na to upozorní.
- Soubor, kde jsou dva poplatky v různých měnách a jeden z nich je v měně obchodu už započítaný v částce: takové řádky se odmítnou s důvodem, jako dřív.

### Na co se zaměřit při příští kontrole

- Jestli důkaz součtem nemůže vyjít náhodou a předvyplnit špatnou měnu nebo sečíst, co se sčítat nemá.
- Víc poplatků, z nichž jeden je v minci a druhý v běžné měně, u nákupu, prodeje i směny.
- Jestli nové otázky nezdržují u běžných výpisů.

## Kolo 9 (krátká kontrola poplatků a oprav po kole 8) – 2027-01-01
Kontroloval: Claude v nové session, která na nástroji ani opravách nepracovala, effort high (přesný název modelu je v chatu) · Větev: `claude/wonderful-faraday-a3ye68` · Commit: `31f277a`

### Verdikt
**Pustit po opravách**

Opravy z kola 8 na svých vstupech drží, kritický nález s Degirem je pryč a tichou špatnou daň jsem u běžně vypadajících souborů s poplatky nenašel. Sčítání poplatků ale jednu věc rozbilo: když je jeden poplatek už započítaný v částce a druhý je v jiné měně, po poctivých odpovědích nástroj **odmítne celé prodeje**, i když před opravou stejný soubor načetl správně (R-89). Není to potichu (náhled ukáže „0 prodejů“ a výsledek „neúplné“) a nastane to jen u části výpisů, ale rada u odmítnutých řádků k nápravě nevede.

### Ověření oprav
Vstupy z kola 8 jsem nahrál do sestaveného webu na šířce 375 px (hodiny nastavené na 25. 12. 2026, ať je vidět daň za rok 2026). Obměny jsem zkoušel hlavně přímo ve výpočtech. Očekávané daně jsem spočítal ručně. Nic nepřetékalo, v konzoli nebyla chyba a stránka neposlala žádný cizí požadavek.

| ID | Drží oprava? | Jak ověřeno |
|---|---|---|
| R-79 | Ano | Oba vstupy: 21 129 a 2 015 Kč. Obměny: anglické hlavičky s korunovým obchodem navíc, přeházené sloupce s akcií v eurech, starší Degiro se sloupci měny bez názvu. Všude správně. |
| R-87 | **Zčásti** | Fio se dvěma i třemi měnami a poplatek v minci spolu s korunami u nákupu, prodeje i směny: sedí na haléř. Výjimky jsou R-89, R-90 a R-91. |
| R-80 | Ano | „Order ID“, „Position ID“, číslo účtu, 10 až 15 číslic: bez otázky. Ptá se jen u vymyšlených názvů jako „Time ID“. |
| R-75 | Ano, okrajové názvy zbývají | 18 názvů částky, 16 z nich vyvolá otázku a po výběru sloupce vyjde 20 906 Kč. „Obrat“ a „Vyúčtování“ ne. |
| R-81 | Ano | „Hodnota“, „Hodnota v Kč“, „Value CZK“ jsou v náhledu mezi nepoužitými. |
| R-82 | Ano | „Total CZK“, „Total [CZK]“, „Celkem Kč“, „Total (EUR)“: otázka zmíní název. Podle rady vyjde 20 906 Kč. |
| „Datum obchodu“ | Ano | „Datum obchodu“ i „Transaction date“ se poznají. |
| R-83 | Ano | „Fee (TAF)“, „(FX)“, „(ALL)“, „(FINRA)“, „(DPH)“: bez otázky, v měně obchodu. |
| R-86 | Zčásti, jak popis říká | „USD/CZK“ a „CZK/EUR“ se zeptají, „C$“ je pořád americký dolar. |

**Náhled a potvrzení:** součty a poplatky v náhledu seděly s tím, co se po potvrzení načetlo. DAC8 zrcadlo se souborem s poplatky v minci i v korunách ukázalo 82 305 Kč stejně jako můj výpočet. Export dat nástroj nemá. Vzorová šablona, ukázka, Kraken a Interactive Brokers dávají na `9c74be9` a `31f277a` **úplně stejný výsledek**.

**Testy:** `npm ci`, `npm test` 1285 z 1285, `npm run build` v pořádku, testy v prohlížeči 278 z 278, kontrola webu s vypsanými stránkami 32 stránek bez chyby. Testy v `revize-02-kolo11` a tři nové v prohlížeči zkoušejí to, co říká jejich název, a přepočítané očekávané částky sedí. Dva upravené starší testy nejsou oslabené, nově ověřují otázku místo poznámky. Chybí testy na R-89, R-90 a R-91.

**Zbytečné otázky a zamykání:** 21 vymyšlených výpisů po vzoru XTB, Trading 212, Revolutu, Degira, Fio, Interactive Brokers, Binance, Coinbase, Krakenu, Bitstampu, Anycoinu, Coinmate a českých tabulek. Žádný se nově nezamkl. Fio se nově načte (správně 8 869 Kč), u Bitstampu jedna zbytečná otázka zmizela, u výpisů s víc sloupci poplatků přibyla otázka na sečtení, která dává smysl.

**Vlastní náhodná zkouška:** asi 25 000 souborů se známou pravdou ve 14 rozloženích zaměřených na poplatky, na otázky se odpovídalo pravdivě. Ve 12 rozloženích nebyla žádná špatná částka, až na vymyšlené krajní soubory, kde byl poplatek vyšší než celý prodej. Chyby zůstaly u dvou: samostatný sloupec s vráceným poplatkem (nástroj vratku neodečte, stejně jako dřív, viz R-95) a sloupec „Fee Coin“ vedle druhého poplatku bez měny (R-91).

### Nálezy
Počty: **0 kritických, 1 vysoký, 3 střední, 14 nízkých.**

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-89 (nový, z oprav) | **Vysoká** | sčítání poplatků + „poplatek je už v částce“ | **Po odpovědích „Ano, sečíst“ a „Ano, je započítaný“ nástroj odmítne řádky**, když je některý z poplatků v jiné měně než částka (dolarový poplatek FINRA vedle korunového, poplatek v BNB vedle korunového). Na `9c74be9` se stejný soubor načetl. Náhled ukáže „0 prodejů“ a důvod, ale neporadí „Ne, nesčítat“; kdo místo toho odpoví „není započítaný“, dostane poplatek odečtený dvakrát. Popis oprav tvrdí, že se řádky odmítnou „jako dřív“, to neplatí. Pravděpodobnost: **malá až střední**; nevím, v jaké měně Trading 212 poplatek FINRA skutečně píše. Rozdíl: v dani chybí celé odmítnuté prodeje. **Opravit před zveřejněním**, je to úzká oprava. | Vstup 1: daň **0 Kč (neúplné)** místo **21 240 Kč**. Vstup 2: **0 Kč** místo **149 325 Kč**. | Z částky odečítat jen poplatky ve stejné měně, ostatní brát jako placené zvlášť. Řádek odmítnout, jen když v měně částky není žádný. Přidat test. |
| R-90 (nový, z oprav) | Střední | pence a dva poplatky | **Slepá ulička.** U ceny v pencích a druhého poplatku bez měny po „Ano, sečíst“ zůstane „Vyber, v jaké měně je poplatek“, ale žádné pole to nevyřeší. Pomůže jen „Ne“, což hláška neříká. Dřív se soubor načetl. Pravděpodobnost: **velmi malá**. Daň se neplete (nic se nenačte). Může počkat, ale hodí se opravit s R-89. | Vstup 3: tlačítko zamčené; s „Ne“ nebo na `9c74be9` daň 95 735 Kč. | U druhého poplatku bez měny v pencovém souboru ukázat otázku na jeho měnu; možnost „stejně jako obchod“ musí fungovat. |
| R-91 (nový, z oprav) | Střední | mince poplatku u dvou sloupců | **Druhý poplatek bez měny dostane minci z cizího sloupce** („Fee Coin“, „Fee Asset“, „Mince poplatku“), a to i když má vlastní („Mince síťového poplatku“). 50 Kč se přečte jako 50 BNB. Kdo tolik BNB drží, neuvidí žádné varování, jen v náhledu „Poplatky: 50,03 BNB“; v tabulce pak chybí polovina BNB. Jinak „chybí nákup“. Pravděpodobnost: **velmi malá** (takové rozložení u žádné burzy neznám). Daň se v příkladu liší o 8 Kč, ale držené množství je špatně. Může počkat. | Vstup 4: drženo **49,97 BNB** místo **99,97**. | Sloupec „X Coin / Asset“ přiřadit jen poplatku X; druhému bez vlastní měny se zeptat. |
| R-92 (nový číslem, není z oprav) | Střední | Hlídač po Novém roce | **Od 1. 1. 2027 Hlídač nikde neukáže daň za rok 2026.** Krok 3 i roční limit počítají rok 2027, takže po nahrání prodejů z roku 2026 stojí „daň z prodejů za rok 2027: 0 Kč“. Odpovídá to zadání („aktuální rok“) a text rok uvádí, ale lidé teď budou počítat přiznání za 2026. U akcií ho jinde v těchto dvou nástrojích nenajdou. Testy mají hodiny zastavené na 25. 12. 2026, proto to nikdo neviděl. Pravděpodobnost: **vysoká** od ledna. Zveřejnění podle mě zdržet nemusí, rozhodne David. | Prodej z 16. 3. 2026 se ziskem 140 000 Kč: s datem 25. 12. 2026 ukáže 21 000 Kč, s datem 1. 1. 2027 o roce 2026 nic. | Doplnit větu „Prodeje za rok 2026 spočítej v Zdaním to?“, nebo výběr roku. |
| R-93 (nový, z oprav) | Nízká | změna sloupce po odpovědi | Odpověď „V CZK“ na otázku o měně poplatku zůstane i po výběru jiného sloupce s poplatkem, přestože ten má v názvu USD. V náhledu je to vidět. Pravděpodobnost: **velmi malá**. Desítky až stovky korun. Může počkat. | `…,Currency,Fee,Commission USD,Hodnota CZK`: odpovědět „V CZK“, pak u Poplatku vybrat „Commission USD“: 10 USD se čte jako 10 Kč. | Při změně sloupce odpověď zahodit. |
| R-94 (nový) | Nízká | dva poplatky bez měny | Když jsou dva sloupce bez měny každý v jiné měně, otázka je jedna pro oba a správně odpovědět nejde. Pravděpodobnost: **velmi malá**. Desítky korun. Může počkat. | `Commission` (USD) a `AutoFX Fee` (EUR) vedle `Value EUR`: 21 076 nebo 21 116 Kč, správně 21 081 Kč. | Ptát se na každý sloupec zvlášť. |
| R-95 (nový) | Nízká | text otázky na sečtení | Neříká nic o vratkách a slevách: „Fee rebate“ se po „Ano“ přičte (a nikdy se neodečítá, ani dřív). U součtového sloupce s neznámým názvem („Celkové poplatky“) radí „vyber Ne“, jenže „Ne“ zahodí i ostatní poplatky. Pravděpodobnost: **velmi malá**. Desítky korun. Může počkat. | `Commission,Exchange fee,Celkové poplatky`. | Doplnit větu o vratkách; poznat i „celkové“. |
| R-96 (nový číslem, není z oprav) | Nízká | „Network fee“ | Sloupec „Network fee“ se nebere jako poplatek (kvůli slovu „net“), takže se nesečte. Náhled ho uvede mezi nepoužitými. Pravděpodobnost: **malá**. Daň vyjde o něco vyšší. Může počkat. | `…,Trading fee,Network fee`: započítá se jen první, stejně jako dřív. | Neplést „network“ s „net“. |
| R-20 (trvá) | Nízká | obě stránky na mobilu | Stránky jsou velmi dlouhé. Může počkat. | Hlídač se souborem v průvodci: 20 915 bodů při šířce 360. | Rozdělit do kroků. |
| R-46 (trvá) | Nízká | spodní lišta, 360 px | Popisek „Bez 1 souboru…“ se uřízne. Může počkat. | 161 bodů do 154. | Zkrátit. |
| R-64 (trvá) | Nízká | pence | Neověřováno. Může počkat. | Viz kolo 6. | Viz dřívější návrh. |
| R-65 (zbytek) | Nízká | nezvyklé názvy, držení do 14 dnů | „Od / Do“ a dvě ceny: načtou se jen nákupy, náhled hlásí „žádný prodej“. Může počkat. | Ověřeno spuštěním. | – |
| R-66 (zbytek) | Nízká | „Fee symbol“ | SHIB se vezme jako euro. Může počkat. | 1 BTC za 20 000 a 25 000 EUR, poplatek 20 000 SHIB: daň 0 Kč. | Doplnit názvy. |
| R-75 (zbytek) | Nízká | „Obrat“, „Vyúčtování“ | U těchto názvů se průvodce na částku nezeptá; nastane jen, když cena nemá nikde měnu. Může počkat. | Vstup z kola 8 s tímto názvem: 0 Kč bez otázky. | Doplnit názvy. |
| R-84 (trvá) | Nízká | falešné zamčení | „Start price / End price“ soubor zamkne. Může počkat. | Ověřeno spuštěním. | – |
| R-85 (trvá) | Nízká | typ obchodu | „Nákup neúspěch“ se navrhne jako nákup. Může počkat. | Ověřeno spuštěním. | Doplnit slova. |
| R-86 (zbytek) | Nízká | „Fee (C$)“ | Čte se jako americký dolar. Může počkat. | Ověřeno spuštěním. | – |
| R-88 (trvá) | Nízká | rada u nepřečtených řádků | U „Price (USD)“ vedle „Currency = CZK“ rada nezmíní ruční výběr měny. Může počkat. | Ověřeno spuštěním. | Doplnit větu. |

#### Vstupy k zopakování
Data jsou vymyšlená. Ulož jako `.csv` a nahraj do Hlídače časového testu. Daň za rok 2026 je v kroku 3 vidět jen s datem počítače v roce 2026 (viz R-92); po Novém roce ji ukáže DAC8 zrcadlo (u krypta).

**Vstup 1 (R-89)** – druh „cenné papíry“, „Ano, jsou to různé poplatky“, „Ano, je započítaný“. Správně 21 240 Kč.

```
Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Exchange rate,Result,Currency (Result),Total,Currency (Total),Withholding tax,Currency (Withholding tax),Currency conversion fee,Currency (Currency conversion fee),Finra fee,Currency (Finra fee)
Market buy,2025-01-13 15:00:00,US0378331005,AAPL,Apple,100,200,USD,0.0404,,,495743,CZK,,,743,CZK,,
Market sell,2026-03-16 15:00:00,US0378331005,AAPL,Apple,100,300,USD,0.047,140000,CZK,637343,CZK,,,957,CZK,0.17,USD
```

**Vstup 2 (R-89)** – druh „kryptoaktiva“, stejné dvě odpovědi. Správně 149 325 Kč.

```
Date,Type,Asset,Amount,Total,Currency,Fee,Fee BNB
2025-01-13,Buy,BTC,1,1001500,CZK,1500,0.01
2026-03-16,Sell,BTC,1,1997000,CZK,3000,0.02
```

**Vstup 3 (R-90)** – druh „cenné papíry“, „Ano, jsou to různé poplatky“.

```
Date,Type,Symbol,Quantity,Price,Currency,Fee (GBP),Exchange fee
2025-01-13,Buy,VOD,10000,70,GBX,5,2
2026-03-16,Sell,VOD,10000,300,GBX,5,2
```

**Vstup 4 (R-91)** – druh „kryptoaktiva“, „Ano, jsou to různé poplatky“, poplatek „není započítaný“.

```
Date,Type,Asset,Amount,Total,Currency,Fee,Fee Coin,Service fee
2025-01-01,Buy,BNB,100,1000000,CZK,,,
2025-02-01,Buy,BTC,1,1000000,CZK,0.01,BNB,
2026-03-01,Sell,BTC,1,2000000,CZK,0.02,BNB,50
```

### Kontrolní příklady

| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| Kolo 8, vstup 1 (R-79) | (638 520 − 494 700 − 2 962,13) × 15 % = 21 129 Kč | 21 129 Kč | ano |
| Kolo 8, vstup 2 (R-79) | (510 816 − 494 700 − 2 683,89) × 15 % = 2 015 Kč | 2 015 Kč | ano |
| Degiro anglicky, navíc korunový obchod s ČEZ | (140 857,87 + 29 890) × 15 % = 25 612 Kč | 25 612 Kč | ano |
| Degiro s přeházenými sloupci a akcií v eurech | (142 064,72 + 18 183,56) × 15 % = 24 037 Kč | 24 037 Kč | ano |
| Starší Degiro, částky v korunách, poplatek „v Celkem“ | (622 110 − 482 740 − 2 962,13) × 15 % = 20 461 Kč | 20 461 Kč | ano |
| Fio, akcie v korunách, dolarech a eurech | (71 452,11 + 8 692,51 + 2 890) × 15 % = 12 455 Kč | 12 455 Kč | ano |
| BTC a ETH: nákup, prodej, směna, poplatky v minci i korunách | 548 699,10 × 15 % = 82 305 Kč; zbývá 0,3985 BTC | 82 305 Kč; 0,3985 BTC | ano |
| Poplatek v BNB (třetí mince) a v korunách | 199 800 × 15 % = 29 970 Kč; zbývá 9,5 BNB | 29 970 Kč; 9,5 BNB | ano |
| **R-89, vstup 1** | (637 343 − 495 743) × 15 % = 21 240 Kč | 0 Kč (neúplné) | **ne** |
| **R-89, vstup 2** | (1 997 000 − 1 001 500) × 15 % = 149 325 Kč | 0 Kč | **ne** |
| R-91, vstup 4 | zbývá 99,97 BNB | 49,97 BNB | **ne** |

### Co se nepodařilo zkontrolovat
- Žádný skutečný výpis. Všechna rozložení jsem složil ze znalosti a z popisů v dřívějších kolech.
- V jaké měně píše Trading 212 poplatky „Finra fee“ a podobné (R-89). Vyhledávač sloupce nepotvrdil.
- Oficiální popis sloupce „AutoFX“ u Degira.
- R-64 (pence) a právní stav (pravidla se v kontrolovaných změnách neměnila).
- Čísla z náhodné zkoušky opravující session, jiné prohlížeče než Chromium, běh automatu na kurzy na GitHubu.

### Co má David vyzkoušet sám
1. Nahraj vlastní výpis a v náhledu porovnej s výpisem **počet prodejů**, částky a součet poplatků.
2. Dokud není opravená R-89: když náhled píše, že řádky nepřečte, protože „poplatek je v jiné měně“, zvol u sčítání „Ne, počítat jen …“ a zkontroluj, že prodeje přibyly.
3. Přiložené kurzy ČNB končí 23. 12. 2026. Po sloučení pustit automat na kurzy a ověřit, že končí 31. 12. 2026 (viz dřívější kola).
4. Rozhodni u R-92, jestli má Hlídač po Novém roce říct, kde spočítat rok 2026.

O opravách a sloučení se rozhoduje v původní session „Pracuj od kontext. 02“.

## Stav oprav po kole 9 (2027-01-01)

Na Davidův pokyn „Opravit vysoký & střední“ opravila R-89 až R-92 session, která dělala i většinu předchozích oprav. **Tuhle opravu zatím nikdo nezávisle nezkontroloval**, verdikt kola 9 proto platí dál, dokud ho nezmění další kolo. Oddíly výše jsem neměnil. Skutečné výpisy nemám, všechna data jsou vymyšlená.

**Oprava mého tvrzení z kola 8:** ve „Stavu oprav po kole 8“ stojí, že se řádky s poplatky ve dvou měnách po odpovědi „je započítaný“ odmítnou „jako dřív“. To nebyla pravda, dřív se načetly. Chybu zavedla moje oprava R-87.

### Nálezy

| ID | Stav | Co se změnilo | Ověření |
|---|---|---|---|
| R-89 | Opraveno, čeká na kontrolu | Řádky se kvůli druhé měně poplatku už neodmítají. Po odpovědi „Ano, částka je po poplatku“ se od částky oddělí poplatky v její měně i poplatky v jiné běžné měně, ty kurzem ČNB. Poplatek v minci se bere jako zaplacený zvlášť. Průvodce to u otázky napíše, jen když takové poplatky v souboru jsou. | Vstup 1 **21 240 Kč**, vstup 2 **149 325 Kč**. Hranice limitu: 99 900 Kč po poplatcích je 100 162,84 Kč hrubého, prodej se daní. |
| R-90 | Opraveno, čeká na kontrolu | U ceny v pencích se průvodce zeptá, jestli je druhý poplatek v librách, nebo v pencích. Obě odpovědi soubor pustí. | Vstup 3: v librách **95 718 Kč**, v pencích 95 735 Kč. |
| R-91 | Opraveno, čeká na kontrolu | Sloupec s mincí patří jen poplatku, o kterém mluví jeho název („Fee Coin“ k „Fee“, „Mince síťového poplatku“ k „Síťový poplatek“). Přesný název má přednost před podobným. Poplatku bez vlastní měny se cizí mince nepřiřadí a průvodce se zeptá, a to i u obchodů za stablecoin. Nabídne měnu obchodu, ostatní měny z toho řádku a „stejně jako“ vybraný poplatek, podle jeho sloupce. | Vstup 4: drženo **99,97 BNB**. |
| R-92 | Opraveno, čeká na kontrolu | Hlídač má u ročního limitu **výběr roku** a nově tam píše i orientační daň. Platí i pro porovnání voleb v kroku 3. Když letos v datech žádný prodej není, ukáže poslední rok, kde je, a napíše proč. Když je prodej i v jiném roce, upozorní na to. Simulace „Co když prodám?“ zůstává u dneška. | Prodej z 16. 3. 2026 s datem 5. 1. 2027: rok 2026, **21 000 Kč**. |
| R-20, R-46, R-64, R-84, R-85, R-88, R-93 až R-96, zbytky R-65, R-66, R-75 a R-86 | Neopraveno | Nízké nálezy, které v zadání nebyly. | |

**K R-92:** nabízejí se jen roky od 2026. Dnešní pravidla (osvobození krypta od 15. 2. 2025, limit 40 mil. Kč od 1. 1. 2026) na starší roky nesedí a výsledek by byl špatně. Když má soubor prodeje ze starších let, stránka napíše, že je nepočítá.

### Výsledky kontrol po opravách

| Kontrola | Výsledek |
|---|---|
| `npm test` (výpočty) | 1302 z 1302, nových 17 (`revize-02-kolo12`). Jeden starší test jsem upravil: popisoval odmítnutí řádku, které je nález R-89 |
| `npm run build` | v pořádku, 34 souborů |
| Testy v prohlížeči (celý web) | 282 z 282, nové 4. Hlídač s datem 20. 1. 2027 ve světlém i tmavém režimu na šířce 375 px |
| Přístupnost, šířka 360 px, chyby v konzoli, cizí požadavky, obsah bez JavaScriptu | 33 stránek bez chyby |
| Nová náhodná zkouška: 9 187 souborů s jedním až třemi poplatky v různých měnách a mincích, částka před poplatkem i po něm, pence, stablecoiny. Pravda je známá, na otázky se odpovídá správně | Žádná tichá chyba. Před opravou 436 z 1 551. U 480 souborů nástroj řádky viditelně odmítl („U poplatku chybí měna“, viz níže) |
| Dřívější náhodné zkoušky poplatků a měn | Stejné výsledky jako před opravou |
| Běžná rozložení (Revolut, Trading 212, Coinbase, Degiro, Fio, Bitstamp), složená z veřejných popisů | Stejný výsledek, nic se nově neptá |
| Rychlost, soubor s 20 000 řádky | Beze změny, překreslení průvodce asi 1,8 s |

Náhodná zkouška má stejného autora jako oprava, takže neukáže rozložení, která autora nenapadla.

### Co zůstává otevřené

- Když je v souboru jen poplatek v jiné měně, než je částka, průvodce se neptá, jestli je v ní započítaný, a bere ho jako zaplacený navíc (tak to bylo i dřív). Kdyby započítaný byl, odečte se dvakrát. Rozdíl je nejvýš 15 % z toho poplatku, a když jsou prodeje těsně pod limitem, může rozhodnout i o něm.
- Obchod za stablecoin s poplatkem, u kterého měna není: řádek se nenačte s důvodem „U poplatku chybí měna“, tak jako dřív. Pomůže vybrat měnu poplatku pro celý soubor.
- Dva poplatky bez měny, každý v jiné (R-94): odpověď je pořád jedna pro oba.

### Na co se zaměřit při příští kontrole

- Oddělení poplatku v cizí měně u nákupu, prodeje a směny a jeho vliv na limit 100 000 Kč.
- Přiřazení sloupců s mincí podle názvu, hlavně u podobných názvů poplatků.
- Hlídač s daty z let 2025, 2026 a 2027 najednou, s víc soubory a s nedokončeným souborem v průvodci.

## Kolo 10 (krátká kontrola čtyř oprav po kole 9) – 2027-01-01
Kontroloval: Claude v nové session, která na nástroji ani opravách nepracovala, effort high (přesný název modelu je v chatu) · Větev: `claude/wonderful-faraday-a3ye68` · Commit: `a1e79cc`

### Verdikt
**Pustit**

Všechny čtyři opravy na svých vstupech i obměnách drží a v náhodných zkouškách ubylo tichých chyb i odmítnutých řádků. Kritickou ani vysokou chybu jsem nenašel. Nejvážnější jsou dva střední nálezy u poplatku v jiné měně, než je částka: nově přibyl případ s prázdnou buňkou částky (R-97) a trvá dřív známá mezera (R-98). Oba potřebují neobvyklý soubor a zveřejnění podle mě zdržet nemusí.

### Ověření oprav
Vstupy z kola 9 jsem nahrál do sestaveného webu na šířce 375 px. Obměny jsem zkoušel ve výpočtech na starém (`d9d9b5b`) i novém stavu. Očekávané daně jsem spočítal ručně. Nic nepřetékalo, v konzoli nebyla chyba a stránka neposlala žádný cizí požadavek.

| ID | Drží oprava? | Jak ověřeno |
|---|---|---|
| R-89 | Ano, s výhradou R-97 | Vstup 1 **21 240 Kč**, vstup 2 **149 325 Kč** (i v DAC8 zrcadle). Tři poplatky (koruny, eura, BNB) s „Ano“ i „Ne“, obchod v eurech s poplatky v korunách a dolarech, směna, řádky jen s jedním z poplatků, limit přesně 100 000,00 Kč a o haléř víc: sedí na haléř. Uložení v prohlížeči a načtení zpět dá totéž. |
| R-90 | Ano | Vstup 3: 95 718 Kč v librách, 95 735 Kč v pencích. Obměna, kde je druhý poplatek na řádku sám: obě odpovědi fungují (před opravou „stejně jako obchod“ skončilo slepě). 6 000 náhodných souborů s akciemi v pencích, librách, eurech a korunách: jediná tichá chyba je stará (R-94). |
| R-91 | Ano, s nízkými R-101 až R-103 | Vstup 4: drženo **99,97 BNB**. „Fee Coin“, „Commission Asset“, „Fee Currency“, česká skloňovaná jména, přeházené sloupce, jeden společný sloupec s měnou pro víc poplatků, stablecoiny. Výsledky zkoušek jsou pod tabulkou. |
| R-92 | Ano | Data s prodeji 2024 až 2028, datum v prohlížeči v prosinci 2026, lednu 2027 a únoru 2028, tři soubory. Rok 2026: **10 500 Kč**, 2027: **97 500 Kč**, 2028: 0 Kč. Po přidání nedokončeného souboru vybraný rok vydrží a stránka řekne, že čeká na sloupce; po odebrání souboru se čísla přepočtou. Chybějící nákup se přizná („neúplné“). Ovládání klávesnicí i tmavý režim fungují. |

**K R-92:** rok je vždy vidět v nadpisu karty, u daně, v kroku 3 i v simulaci. Simulace zůstává u dneška a nic jiného netvrdí. Když už je v novém roce nějaký prodej, je výchozí nový rok, i když se přiznání dělá za loňsko; stránka na loňské prodeje tučně upozorní. Vysvětlení „známe jen pravidla platná od roku 2026“ odpovídá tomu, co nástroj umí; zákon jsem znovu neověřoval.

**Náhodné zkoušky** (vlastní generátory se známou pravdou, na otázky se odpovídalo pravdivě, celkem 21 000 souborů):

| Zaměření | Souborů | Tichá špatná částka před / po | Poznámka |
|---|---|---|---|
| 1 až 3 poplatky, měna ve vlastním sloupci, v názvu, nebo nikde | 5 000 | 573 / **0** | po opravě všechny správně |
| totéž, navíc dvojice „Burzovní poplatek“ a „Poplatek burzy“ | 5 000 | 596 / **53** | všech 53 je tahle dvojice (R-101) |
| jeden sloupec s měnou pro všechny poplatky | 2 000 | 0 / **0** | před opravou 676 s viditelnou chybou, po opravě žádná |
| akcie, 2 nákupy a 2 prodeje, pence a cizí měny | 6 000 | 1 / **1** | stará chyba R-94 |
| totéž s jednou prázdnou buňkou částky | 3 000 | 0 / **200** | R-97 |

Šlo to ze souboru poznat? U R-101 ano (názvy sloupců to říkají), u R-97 ano (částka se dopočítala z ceny), u R-94 ne.

**Běžné výpisy:** 22 vymyšlených výpisů po vzoru XTB, Trading 212, Revolutu (akcie i krypto), Degira, Fio, Interactive Brokers, Binance, Coinbase, Krakenu, Coinmate, Anycoinu, Bitstampu, české tabulky a vzorových souborů. S běžnými odpověďmi dávají oba stavy totéž: žádný se nově nezamkl a žádná otázka nepřibyla. Jediný rozdíl: u výpisů z Binance s poplatkem v minci se po odpovědi „je započítaný“ řádky dřív odmítly a teď se načtou, se správnou daní.

**Testy:** `npm ci`, `npm test` 1302 z 1302, `npm run build` v pořádku, testy v prohlížeči 282 z 282, kontrola webu s vypsanými stránkami 33 stránek bez chyby. Testy v `revize-02-kolo12` a čtyři nové v prohlížeči zkoušejí to, co říká jejich název; očekávané částky jsem přepočítal a sedí. Upravený test R-27 není oslabený, jen popisuje nové správné chování (řádek s poplatkem v BNB se neodmítne). Chybí test na R-97.

**Známá mezera ze „Stavu oprav po kole 9“:** popis je pravdivý. Stejně se chová i `d9d9b5b`, otázka se neptá a poplatek v cizí měně se bere jako zaplacený navíc. Vedu ji jako R-98, střední.

### Nálezy
Počty nových: **0 kritických, 0 vysokých, 2 střední, 6 nízkých.** Dřívějších nízkých trvá 14.

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-97 (nový, z opravy R-89) | Střední | „poplatek je už v částce“ a prázdná částka | **Když má řádek částku prázdnou, dopočte se z ceny × množství (tedy před poplatkem), ale poplatek v cizí měně se k ní po odpovědi „Ano“ stejně přičte.** Žádné upozornění, jen náhled ukazuje jinou částku než limit. Na `d9d9b5b` vyšel vstup správně. Pravděpodobnost: **velmi malá** (musí se sejít prázdná buňka, poplatek v jiné měně a jiný řádek s poplatkem ve stejné měně). Rozdíl: asi 15 % z poplatku, těsně u limitu celá daň z prodeje. Směr: daň vyjde **vyšší**, ne nižší. Zveřejnění nezdrží, oprava je drobná. | Vstup A: náhled „prodej za 99 500 CZK“, limit „prodáno za 100 477 Kč“, daň **7 410 Kč**, správně **0 Kč**. Ověřeno v prohlížeči. | Poplatek v cizí měně oddělovat jen u řádků, kde částka opravdu přišla ze sloupce. Přidat test. |
| R-98 (nové číslo, není z opravy) | Střední | otázka „je poplatek už v částce“ | **Když jsou v souboru poplatky jen v jiné měně, než je částka, průvodce se neptá** a bere je jako zaplacené navíc. Pokud je částka už po poplatku, odečte se dvakrát. Pravděpodobnost: **malá** (neznám burzu ani brokera, který to tak píše, skutečný výpis jsem neměl). Rozdíl: 15 % z poplatků, těsně u limitu celá daň z prodeje. Směr: daň vyjde **nižší**. Zveřejnění nezdrží. | Vstup B: nástroj „prodáno za 99 500 Kč“, daň **0 Kč**. Je-li částka po poplatku, správně 100 477 Kč a **7 425 Kč**. | Ptát se i tehdy, když je poplatek v jiné běžné měně než částka. |
| R-99 (nový, z opravy R-89) | Nízká | náhled | Částka v náhledu neobsahuje poplatek v cizí měně, který se oddělí až kurzem. Liší se pak od karty limitu. Pravděpodobnost: **střední** u souborů se dvěma měnami poplatku. Daň správně. Může počkat. | Vstup 1 z kola 9: náhled 638 300 Kč, limit 638 304 Kč. | Doplnit do náhledu větu. |
| R-100 (nový, z opravy R-89) | Nízká | poplatek bez kurzu ČNB | U měny, ke které web nemá kurz (například HKD), nebo u obchodů po konci kurzů se poplatek po „Ano“ potichu neoddělí, i když nápověda slibuje „oddělíme kurzem ČNB“. Dřív se řádek viditelně odmítl. Pravděpodobnost: **velmi malá**; roku 2026 se týká jen u neobvyklé měny. Rozhodne jen těsně u limitu. Může počkat. | Nákup i prodej v korunách, poplatek 40 EUR s datem v březnu 2027: „prodáno za 99 900 Kč“ bez poznámky, správně přes 100 000 Kč. | Takový řádek označit „chybí kurz“. |
| R-101 (nový, týká se opravy R-91) | Nízká | mince poplatku u českých názvů | U „Burzovní poplatek“ a „Poplatek burzy“ v jednom souboru dostane jeden z nich cizí měnu, protože názvy začínají stejně. Potichu. Špatně to bylo i před opravou. Pravděpodobnost: **velmi malá** (je to dvakrát totéž jméno). Stovky až tisíce korun. Může počkat. | Vstup C: daň **66 201 Kč**, správně 67 988 Kč. | Přesnější porovnání českých tvarů, při shodě se zeptat. |
| R-102 (nový, z opravy R-91; čtení „Fee %“ je starší) | Nízká | sloupec „Fee %“ | Průvodce vybere sloupec s procentem jako poplatek a dá mu i „Fee Coin“ (to bylo i dřív). Nově ale o minci přijde skutečný poplatek i tehdy, když ho člověk vybere ručně, a přibude otázka na měnu. Pravděpodobnost: **velmi malá**. Daň o koruny. Může počkat. | `…,Trading fee,Fee %,Fee Coin`: vybrat „Trading fee“. Na `d9d9b5b` dostane „Fee Coin“, teď se průvodce ptá „BNB, nebo CZK?“. Ověřeno ve výpočtech. | Sloupec s procentem za poplatek nepovažovat. |
| R-103 (nový, z opravy R-91) | Nízká | změna sloupce po odpovědi | Odpověď o měně druhého poplatku platí dál, i když po odebrání sloupce s měnou poplatku otázka zmizí. V náhledu je vidět. Pravděpodobnost: **velmi malá**. Asi 200 Kč. Může počkat (příbuzné s R-93). | `…,Price currency,Total,Currency,Fee,Fee currency,Service fee`: vybrat „V USD“, pak u Měny poplatku „V souboru není“; druhý poplatek zůstane v USD. Ověřeno ve výpočtech. | Při změně sloupce odpověď zahodit. |
| R-104 (nový, z opravy R-92) | Nízká | Hlídač bez JavaScriptu | Výběr roku u ukázky vypadá funkčně, ale nic nedělá a stránka to neříká. Týká se jen vymyšlené ukázky. Může počkat. | Bez JavaScriptu jsou v nabídce 2027 a 2026. | Bez JavaScriptu výběr vypnout nebo schovat. |

Z dřívějška trvají nízké R-20, R-46, R-64, R-65, R-66, R-75, R-84, R-85, R-86, R-88, R-93, R-94, R-95 a R-96; podle popisu oprav se neměnily a kromě R-94 jsem je znovu neověřoval.

#### Vstupy k zopakování
Data jsou vymyšlená. Ulož jako `.csv`, nahraj do Hlídače časového testu, druh „kryptoaktiva“.

**Vstup A (R-97)** – „Ano, částka je po poplatku“. Správně 0 Kč.

```
Date,Type,Asset,Amount,Price,Currency,Total,Fee,Fee currency
2026-01-13,Buy,BTC,1,50000,CZK,50100,100,CZK
2026-03-16,Sell,BTC,1,99500,CZK,,40,EUR
```

**Vstup B (R-98)** – průvodce se na poplatek neptá.

```
Date,Type,Asset,Amount,Total,Currency,Fee,Fee currency
2026-01-13,Buy,BTC,1,50000,CZK,,
2026-03-16,Sell,BTC,1,99500,CZK,40,EUR
```

**Vstup C (R-101)** – „Ano, sečíst“, poplatek „se platil navíc“. Správně 67 988 Kč.

```
Datum,Typ,Aktivum,Množství,Celkem,Měna,Burzovní poplatek,Měna burzovního poplatku,Poplatek burzy,Měna poplatku burzy
2025-01-01,Nákup,BNB,100,4000,USD,,,,
2025-01-13,Nákup,BTC,1,13600,USD,,,502,CZK
2026-03-16,Prodej,BTC,1,37284,USD,2659,CZK,743,CZK
```

### Kontrolní příklady

| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| Kolo 9, vstup 1 (R-89) | (637 343 − 495 743) × 15 % = 21 240 Kč | 21 240 Kč | ano |
| Kolo 9, vstup 2 (R-89) | (1 997 000 − 1 001 500) × 15 % = 149 325 Kč | 149 325 Kč | ano |
| Kolo 9, vstup 3 (R-90), libry / pence | 95 718 / 95 735 Kč | 95 718 / 95 735 Kč | ano |
| Kolo 9, vstup 4 (R-91) | zbývá 99,97 BNB; daň 149 993 Kč | 99,97 BNB; 149 993 Kč | ano |
| Prodej 16. 3. 2026, datum 5. 1. 2027 (R-92) | 140 000 × 15 % = 21 000 Kč | rok 2026, 21 000 Kč | ano |
| Poplatky v korunách, eurech a BNB, částka po poplatku | 150 000 Kč; příjem 2 001 433,05 Kč | totéž | ano |
| Totéž, poplatek navíc | 149 634 Kč | 149 634 Kč | ano |
| Obchod v eurech, poplatky v korunách a dolarech, po poplatku | 35 460 Kč | 35 460 Kč | ano |
| Hrubý příjem přesně 100 000,00 Kč po přičtení poplatků | 0 Kč | 0 Kč | ano |
| O haléř víc | 7 338 Kč | 7 338 Kč | ano |
| Hlídač, jeden soubor na každý rok | 2026: 10 500; 2027: 97 500; 2028: 0 Kč | totéž | ano |
| **Vstup A (R-97)** | 0 Kč | 7 410 Kč | **ne** |
| **Vstup B (R-98)**, částka po poplatku | 7 425 Kč | 0 Kč | **ne** |

### Co se nepodařilo zkontrolovat
- Žádný skutečný výpis. Všechna rozložení jsem složil ze znalosti a z popisů v dřívějších kolech, takže nevím, v jaké měně brokeři poplatky opravdu píšou.
- Náhodné zkoušky ukazují jen rozložení, která mě napadla.
- Právní stav a stav DAC8 (v kontrolovaných změnách se neměnily), jiné prohlížeče než Chromium, rychlost stránek, běh automatu na kurzy na GitHubu.
- Čísla z náhodné zkoušky opravující session; měřil jsem vlastními generátory.

### Co má David vyzkoušet sám
1. Nahraj vlastní výpis a v náhledu porovnej s výpisem počet prodejů, částky a poplatky. „Prodáno za“ v kartě limitu má s náhledem souhlasit, nanejvýš se liší o poplatek v cizí měně.
2. Když máš poplatek v jiné měně než částku, zkontroluj dvě věci: že v souboru nejsou řádky s prázdnou částkou (R-97) a jestli je částka před poplatkem, nebo po něm, když se průvodce nezeptá (R-98).
3. Pro přiznání za rok 2026 zkontroluj, že je v Hlídači u ročního limitu vybraný rok 2026.
4. Přiložené kurzy ČNB končí 23. 12. 2026. Po sloučení pustit automat na kurzy a ověřit, že končí 31. 12. 2026.

O opravách a sloučení se rozhoduje v původní session „Pracuj od kontext. 02“.

## Stav oprav po kole 10 (2027-01-01)

Kolo 10 skončilo verdiktem „Pustit“ a krok 02 se zveřejnil (návrh 48, kurzy do 31. 12. 2026 v návrhu 55). Na Davidův pokyn „Opravit R-97 & R-98“ je opravila session, která dělala i většinu předchozích oprav. **Tuhle opravu zatím nikdo nezávisle nezkontroloval.** Oddíly výše jsem neměnil. Skutečné výpisy nemám, všechna data jsou vymyšlená.

### Nálezy

| ID | Stav | Co se změnilo | Ověření |
|---|---|---|---|
| R-97 | Opraveno, čeká na kontrolu | Odpověď „je započítaný“ se použije jen na řádky, kde je částka ve sloupci opravdu vyplněná. K částce dopočítané z ceny se poplatek nepřičítá. | Vstup A: daň **0 Kč**, v limitu 99 500 Kč. |
| R-98 | Opraveno, čeká na kontrolu | Průvodce se ptá i tehdy, když je v souboru poplatek jen v jiné běžné měně, než je částka. Příklad v otázce uvádí i měny. Totéž platí pro částku v pencích a poplatek v librách. Na poplatek v minci se dál neptá, ten v částce být nemůže. | Vstup B: po „Ano“ **7 425 Kč**, po „Ne“ 0 Kč. |
| R-100 | Opraveno, čeká na kontrolu | V zadání nebyl, ale kvůli nové otázce by na něj narazilo víc lidí. Když je poplatek započítaný v částce a web k jeho měně nemá kurz, obchod se označí „chybí kurz“ a čeká na doplnění. Dřív se počítal s neočištěnou částkou a bez upozornění. | Poplatek v HKD: prodej je v seznamu „Chybí ocenění“. |
| Jednotný kurz | Doplněno | Pod volbou kurzu stojí, pro které roky a měny je jednotný kurz jen dopočtený, kolik je a že úřední má přednost. Nález to nebyl, přišlo se na to při doplnění kurzů. | Rok 2026: 1 USD = 21,33 Kč. |
| R-99, R-101 až R-104 a dřívější nízké nálezy | Neopraveno | V zadání nebyly. | |

### Výsledky kontrol po opravách

| Kontrola | Výsledek |
|---|---|
| `npm test` (výpočty) | 1310 z 1310, nových 8 (`revize-02-kolo13`). Dva starší testy jsem upravil: R-36 teď na novou otázku odpovídá, test chybějícího kurzu popisoval chování z R-100 |
| `npm run build` | v pořádku, 34 souborů |
| Testy v prohlížeči (celý web) | 284 z 284, nové 2 |
| Přístupnost, šířka 360 px, chyby v konzoli, cizí požadavky, obsah bez JavaScriptu | 33 stránek bez chyby |
| Náhodná zkouška poplatků, rozšířená o prázdné částky a o poplatky jen v jiné měně: 6 000 souborů | Žádná tichá chyba, před opravou 299 z 2 000. U 242 souborů nástroj řádky viditelně odmítl („U poplatku chybí měna“, stejně jako dřív) |
| Běžná rozložení (Revolut, Trading 212, Coinbase, Degiro, Fio, Bitstamp), složená z veřejných popisů | Stejný výsledek, nic se nově neptá |

Náhodná zkouška má stejného autora jako oprava, takže neukáže rozložení, která autora nenapadla.

### Co zůstává otevřené

- Náhled ukazuje částku ještě před oddělením poplatku v cizí měně, a proto se od karty limitu o tenhle poplatek liší (R-99). Že se poplatek oddělí kurzem ČNB, říká nápověda u otázky.
- Až finanční správa vyhlásí jednotný kurz za rok 2026, je potřeba ho doplnit do pravidel. Do té doby nástroj počítá s dopočteným.

### Na co se zaměřit při příští kontrole

- Jestli nová otázka nepřibyla u běžných výpisů, kde je odpověď jasná, a jestli je nápověda srozumitelná.
- Řádky, kde je částka vyplněná jen někde, v kombinaci s více poplatky, pencemi a směnami.
- Obchody s chybějícím kurzem poplatku po ručním doplnění hodnoty.

## Kolo 11 (krátká kontrola návrhu 56) – 2027-01-01
Kontroloval: Claude v nové session, která na nástroji ani opravách nepracovala, effort high (přesný název modelu je v chatu) · Větev: `claude/wonderful-faraday-a3ye68` · Commit: `6ba30b9`

### Verdikt
**Pustit po opravách**

Opravy R-97 a R-98 drží a v daňových číslech jsem nenašel nic, co by návrh 56 zhoršil potichu: v 8 000 náhodných souborech ubylo tichých chyb ze 726 a 758 na nulu. Dva vysoké nálezy jsou starší než návrh 56 a na webu už jsou: **jednotný kurz jenu a forintu je špatně zaokrouhlený** (R-105, nová věta o něm navíc tvrdí, že je spočítaný podle zákona) a **tlačítko „Ocenit stablecoiny 1 : 1“ u výpisu bez eur či dolarů nefunguje** (R-106). Před sloučením doporučuji opravit R-105; i kdyby se sloučilo hned, web tím nebude horší než dnes.

### Ověření oprav
Vstupy A a B z kola 10 jsem nahrál do sestaveného webu na šířce 375 px s oběma odpověďmi, ke každému i vlastní obměny (české hlavičky, eura, dolary, libry, víc obchodů, nákup i prodej, prázdné částky). Starý stav (`52d8eb6`) jsem sestavil zvlášť a pouštěl totéž. Nic nepřetékalo, v konzoli nebyla chyba, stránka neposlala cizí požadavek a kontrola přístupnosti nic nenašla.

| ID | Drží oprava? | Jak ověřeno |
|---|---|---|
| R-97 | Ano | Vstup A: před opravou 7 410 Kč, teď **0 Kč**. Prázdná buňka, pomlčka i dlouhá pomlčka se berou stejně. Vyplněná částka na stejném řádku se dál očistí. Poplatek ve stejné měně se neodečte ani nepřičte dvakrát. Směny a poplatky v kryptu vyšly na obou stavech stejně. Nula v buňce je jiný, starší případ (R-110). |
| R-98 | Ano | Vstup B: „Ano“ **7 425 Kč**, „Ne“ 0 Kč, před opravou se neptal. Libry a pence, tři měny, mince vedle eur: sedí. Příklad v otázce odpovídal svému řádku ve všech 2 547 otázkách z náhodné zkoušky. Po změně sloupce s částkou nebo s poplatkem se odpověď smaže. Po změně měny částky nebo poplatku zůstane, ale je v nabídce vidět a otázka znamená totéž. Výhrady k nápovědě v R-111. |
| R-100 | Jen zčásti | Obchod bez kurzu poplatku se v Hlídači i v zrcadle označí a není v součtech, nezmizí. Doplnění hodnoty ale svádí k chybě (R-107) a u nákupu oprava znejistí výsledek, který byl předtím správně (R-108). |
| Věta o jednotném kurzu | Zčásti | Pro USD, EUR, GBP, CHF, PLN, CAD, AUD, SEK, NOK a DKK za roky 2013 až 2026 sedí kurzy s mým vlastním výpočtem ze vzorce. Za rok 2025 se u pěti měn z pravidel neukazuje, správně. **Pro jen a forint sedí špatně (R-105).** U stablecoinů v ní chybí dolar (R-109). |

**Nápověda u nové otázky:** odpovědi Ano a Ne se vylučují a obě vedou k výsledku. Člověku, který neví, ale neřekne, kam se podívat (například kolik mu opravdu přišlo na účet).

**Běžné výpisy:** vymyslel jsem výpisy po vzoru XTB (dva), Trading 212 (tři), Revolutu (akcie a dvě krypto), Degira (tři), Fio (dva), Interactive Brokers (dva), Binance (dva), Coinbase, Krakenu, Bitstampu (dva), Anycoinu, Coinmate, eToro a českou tabulku. Nově se průvodce ptá (a bez odpovědi nepustí dál) jen tehdy, když je jako částka vybraný sloupec v jiné měně než poplatek: u Degira, když člověk sám vybere „Local value“ nebo „Hodnota v domácí měně“, u mé české tabulky (eura, poplatek v korunách) a u mé obměny Trading 212 (dolary, poplatek v eurech). Ostatní výpisy se chovají stejně jako dnes. S odpovědí „Ne“ vyšlo totéž jako dnes na webu. Otázka je tam namístě; u Degira je pravdivá odpověď „Ne“ a dá se na ni přijít porovnáním se sloupcem „Celkem“. Některá moje rozložení nešla načíst nebo část řádků odmítla, na obou stavech stejně a viditelně.

**Náhodné zkoušky** (vlastní generátor se známou pravdou: jeden až dva poplatky, koruny, eura, dolary, libry, pence a BNB, prázdné částky; na otázku se odpovídalo pravdivě; poplatek v cizí měně přepočtený kurzem ČNB):

| Sada | Souborů | Tichá špatná daň nebo příjem před / po | Otázka před / po |
|---|---|---|---|
| všechny částky vyplněné | 4 000 | 726 / **0** | 1 954 / 3 488 |
| část částek prázdná | 4 000 | 758 / **0** | 1 767 / 3 247 |

Na starém stavu ze souboru poznat nešlo, jestli je částka před poplatkem, nebo po něm. Pomůže jen otázka, a tu teď průvodce klade. Generátor má schválně hodně poplatků v jiné měně, takže počet otázek neříká nic o běžných výpisech.

**Testy:** `npm ci`, `npm test` 1310 z 1310, `npm run build` v pořádku, testy v prohlížeči 284 z 284, kontrola webu 33 stránek bez chyby. Osm nových testů v `revize-02-kolo13` zkouší to, co říkají jejich názvy; na starém stavu šest z nich spadne, dva jsou pojistky. Očekávané částky jsem přepočítal a sedí (jen v komentáři u pencí stojí 95 735,46 místo 95 735,20). Dva nové testy v prohlížeči odpovídají názvům. Upravené testy R-36 a R-89/R-100 nejsou oslabené. Chybí testy na ruční doplnění po „chybí kurz“, na nákup bez kurzu poplatku, na jen a forint a na stablecoiny bez cizí měny.

### Nálezy
Počty nových: **0 kritických, 2 vysoké, 2 střední, 3 nízké.**

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-105 (starší než 56, věta je nová) | Vysoká | `src/js/vypisy/kurzy.js` (`tabulkaJednotnych`) a věta pod volbou kurzu | **Jednotný kurz jenu a forintu je o 0 až 6,5 % vedle.** ČNB i finanční správa je uvádějí za 100 jednotek, nástroj zaokrouhlí kurz za 1 jednotku na dvě místa: 1 JPY = 0,15 místo 0,1459, 1 HUF = 0,07 místo 0,0662. Za rok 2025 to odporuje pokynu GFŘ-D-75 (100 JPY = 14,59; 100 HUF = 6,22). Nová věta tvrdí, že jde o průměr podle zákona. Totéž číslo používá i porovnání denního a jednotného kurzu. Pravděpodobnost: **velmi malá** (výpis v jenech nebo forintech a zároveň ručně zvolený jednotný kurz; předvolený je denní). Rozdíl: tisíce korun oběma směry. Na webu už je; návrh 56 čísla nemění, jen přidává větu s výzvou k ověření. **Sloučení:** doporučuji nejdřív opravit, je to drobnost. Přísně vzato je to i „nepravda o sobě“; kvůli vzácnosti to nevedu jako kritické. | Vstup D (jeny, 2026): nástroj **10 500 Kč**, správně **14 985 Kč**. Vstup E (forinty): **8 250 Kč**, správně **6 165 Kč**. Jeny celé v roce 2025: 22 500 Kč, podle pokynu 21 885 Kč. | Jen a forint zaokrouhlovat na dvě místa za 100 jednotek a tak je i vypsat. Přidat test s hodnotami z pokynu. |
| R-106 (starší než 56) | Vysoká | oba nástroje, `src/js/vypisy/ui.js` (`zajistiKurzy`) | **Když v souboru není žádná částka v eurech, dolarech apod. (jen koruny a USDT nebo USDC), tlačítko „Ocenit stablecoiny 1 : 1“ nenačte kurzy ČNB.** Každý obchod pak hlásí „Chybí kurz: pro měnu USD“ a daň ukazuje 0 Kč s poznámkou „neúplné“. Není to tiché. Obejít jde ručním doplněním v korunách. Pravděpodobnost: **střední u lidí, kteří obchodují krypto jen za USDT nebo USDC** a na tlačítko kliknou. Rozdíl: chybí celá daň. Na webu od začátku. **Sloučení nezdrží**, ale opravit brzy. | Vstup F: nástroj **0 Kč (neúplné)**, správně **241 067 Kč**. Po přidání jediného řádku v eurech se kurzy načtou. Ověřeno v prohlížeči na obou stavech. | Načíst kurzy i tehdy, když je zapnuté ocenění 1 : 1 a v datech je stablecoin. Přidat test v prohlížeči. |
| R-107 (nový, z opravy R-100) | Střední | okno „Chybí ocenění“ | **U obchodu „chybí kurz“ nástroj ukáže částku po poplatku a chce „hodnotu celého obchodu v korunách“.** Neřekne, že má být před poplatkem, a poplatek nezmíní. Kdo částku opíše, dostane nižší příjem a poplatek bez kurzu se nepočítá. Zrcadlo navíc píše „za kolik, ve výpisu není“, i když tam částka je. Pravděpodobnost: **velmi malá** (měna bez kurzu, například HKD, nebo obchod po konci kurzů, a částka po poplatku). Rozdíl: 15 % z poplatku, u limitu celá daň. Dnes na webu vyjde totéž potichu, takže **nezdrží**. | Vstup G: po opsání 99 600 vyjde **0 Kč**. Při poplatku 300 HKD (zhruba 800 Kč) je příjem přes 100 000 Kč a daň asi 7 400 Kč. | Napsat, že se zadává částka před poplatkem, a uvést poplatek. Přidat test. |
| R-108 (nový, zavedl ho návrh 56) | Střední | nákup s poplatkem bez kurzu, odpověď „Ano“ | **Nákup, u kterého je poplatek už v částce, se nově bere jako neznámý, i když dřív vycházel správně** (částka s poplatkem je přesně nákupní cena). Pozdější prodej skončí v „Prodej kusů bez nákupní ceny“ s vysvětlením „přišly jako odměna nebo směnou bez hodnoty“, což tu není pravda. Pravděpodobnost: **velmi malá**. Po doplnění zobrazené částky vyjde správně. Je to vidět, **nezdrží**. | Vstup H: před opravou **15 000 Kč** (správně), teď **0 Kč (neúplné)**, dokud se částka nedoplní. | U nákupu částku ponechat jako cenu včetně poplatku, nebo aspoň opravit text. |
| R-109 (starší výpočet, věta je nová) | Nízká | věta pod volbou kurzu | Při ocenění stablecoinů 1 : 1 jednotným kurzem se použije dopočtený kurz dolaru, ale věta dolar nezmíní. Pravděpodobnost: malá. Částku nemění. **Nezdrží.** | Soubor s USDC a jedním nákupem v eurech: věta uvádí jen „1 EUR = 24,34 Kč“. | Do věty zahrnout i měnu stablecoinu. |
| R-110 (starší) | Nízká | částka „0“ | Nula (ne prázdno) v částce při vyplněné ceně se vezme doslova: s „Ne“ je prodej za 0 Kč bez upozornění, s „Ano“ se z ní stane poplatek, nebo se řádek odmítne s matoucím textem. Pravděpodobnost: **velmi malá**, neznám export, který by tam psal nulu. Na webu stejně. **Nezdrží.** | Vstup A s částkou `0` místo prázdna a odpovědí „Ne“: prodej za 0 Kč. | Nulu při nenulové ceně brát jako nepřečtený řádek. |
| R-111 (zčásti nový) | Nízká | nápověda u otázky na poplatek | Nová otázka neříká, kam se podívat, když člověk neví. Starší: když má řádek z příkladu dva poplatky v různých měnách, číslo u „Ne“ počítá jen s jedním. Pravděpodobnost: velmi malá. **Nezdrží.** | Vstup B; dva sloupce s poplatkem (koruny a eura) na jednom řádku. | Dodat „porovnej s tím, co ti přišlo na účet“; při dvou měnách to v příkladu říct. |

Z dřívějška trvají nízké R-20, R-46, R-64, R-65, R-66, R-75, R-84, R-85, R-86, R-88, R-93, R-94, R-95, R-96, R-99 a R-101 až R-104; podle popisu oprav se neměnily a znovu jsem je neověřoval.

#### Vstupy k zopakování
Data jsou vymyšlená. Ulož jako `.csv` a nahraj do Hlídače časového testu.

**Vstup D (R-105, jeny)** – po načtení zvol „Jednotný kurz“.

```
datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;platforma
2025-03-03;nakup;cenny papir;SONY;1000;3000000;JPY;IBKR
2026-03-16;prodej;cenny papir;SONY;1000;4000000;JPY;IBKR
```

**Vstup E (R-105, forinty)** – po načtení zvol „Jednotný kurz“.

```
datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;platforma
2025-03-03;nakup;cenny papir;OTP;100;2000000;HUF;X
2026-03-16;prodej;cenny papir;OTP;100;2500000;HUF;X
```

**Vstup F (R-106)** – po načtení klikni na „Ocenit stablecoiny 1 : 1“ v části „Chybí ocenění“.

```
datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;platforma
2025-01-13;nakup;krypto;BTC;1;500000;CZK;X
2026-03-16;smena;krypto;BTC;1;99000;USDC;X
```

**Vstup G (R-107)** – druh „kryptoaktiva“, „Ano, částka je po poplatku“, pak do „Chybí ocenění“ opiš 99600.

```
Date,Type,Asset,Amount,Total,Currency,Fee,Fee currency
2026-01-13,Buy,BTC,1,50000,CZK,,
2026-03-16,Sell,BTC,1,99600,CZK,300,HKD
```

**Vstup H (R-108)** – druh „kryptoaktiva“, „Ano, částka je po poplatku“.

```
Date,Type,Asset,Amount,Total,Currency,Fee,Fee currency
2026-01-13,Buy,BTC,1,50000,CZK,300,HKD
2026-03-16,Sell,BTC,1,150000,CZK,,
```

### Kontrolní příklady

| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| Vstup A, „Ano“ i „Ne“ | 0 Kč | 0 Kč | ano |
| Vstup B, „Ano“ | (100 477,40 − 50 000 − 977,40) × 15 % = 7 425 Kč | 7 425 Kč | ano |
| Vstup B, „Ne“ | 0 Kč (99 500 Kč je pod limitem) | 0 Kč | ano |
| Obměna A: české hlavičky, poplatky v dolarech, dvě částky prázdné | příjem 99 800 Kč, 0 Kč | 0 Kč | ano |
| Obměna A: eura, poplatky v korunách a eurech, „Ano“ / „Ne“ | 183 736 / 183 700 Kč | 183 736 / 183 700 Kč | ano |
| Obměna B: eura s poplatkem v korunách, „Ano“ / „Ne“ | 7 716 / 0 Kč | 7 716 / 0 Kč | ano |
| Obměna B: dvě akcie, dolary a libry, poplatky v eurech a dolarech | 6 450 / 6 425 Kč | 6 450 / 6 425 Kč | ano |
| Nákup v pencích, poplatek v librách (test) | 95 735 Kč | 95 735 Kč | ano |
| **Vstup D** (jeny) | (537 600 − 437 700) × 15 % = 14 985 Kč | 10 500 Kč | **ne** |
| **Vstup E** (forinty) | (165 500 − 124 400) × 15 % = 6 165 Kč | 8 250 Kč | **ne** |
| **Vstup F** (USDC) | (99 000 × 21,284 − 500 000) × 15 % = 241 067 Kč | 0 Kč, neúplné | **ne** |
| **Vstup G** po opsání 99600 | asi 7 400 Kč | 0 Kč | **ne** |
| **Vstup H** | (150 000 − 50 000) × 15 % = 15 000 Kč | 0 Kč, neúplné | **ne** |

### Co se nepodařilo zkontrolovat
- Žádný skutečný výpis. Všechna rozložení jsem složil ze znalosti, takže nevím, v jaké měně brokeři poplatky opravdu píšou a jestli přepočítávají jako ČNB.
- Úřední jednotné kurzy jsem ověřil jen za rok 2025 (PDF pokynu GFŘ-D-75 z financnisprava.gov.cz). U ostatních let jsem „správnou“ hodnotu jenu a forintu spočítal ze zákonného vzorce za 100 jednotek.
- Právní stav a stav DAC8 (v kontrolovaných změnách se neměnily), jiné prohlížeče než Chromium, rychlost stránek, běh automatu na kurzy na GitHubu.
- Náhodná zkouška ukazuje jen rozložení, která mě napadla; čísla opravující session jsem nepřebíral.

### Co má David vyzkoušet sám
1. Nahraj vlastní výpis a v náhledu porovnej s výpisem počet prodejů, částky a poplatky. Když se průvodce ptá na poplatek, najdi ten obchod na účtu a podívej se, kolik ti opravdu přišlo.
2. Máš-li cokoli v jenech nebo forintech, nepoužívej zatím jednotný kurz z nástroje (R-105).
3. Obchoduješ-li krypto za USDT nebo USDC a tlačítko „Ocenit stablecoiny 1 : 1“ skončí hláškou „Chybí kurz“, doplň hodnoty ručně (R-106).
4. Kurzy ČNB teď sahají do 31. 12. 2026. Od ledna přijímej každotýdenní návrhy s novými kurzy.

O opravách a sloučení se rozhoduje v původní session „Pracuj od kontext. 02“.

## Stav oprav po kole 11 (2027-01-01)

Na Davidův pokyn „Opravit R-105 až R-108“ opravila nálezy session, která dělala i většinu předchozích oprav. Všechno je v návrhu 56. **Tuhle opravu zatím nikdo nezávisle nezkontroloval.** Oddíly výše jsem neměnil. Skutečné výpisy nemám, všechna data jsou vymyšlená.

### Nálezy

| ID | Stav | Co se změnilo | Ověření |
|---|---|---|---|
| R-105 | Opraveno, čeká na kontrolu | Jednotný kurz jenu a forintu se zaokrouhluje za 100 jednotek, jak ho uvádí ČNB i finanční správa. Věta pod volbou kurzu ho tak i píše (100 JPY = 13,44 Kč). | Vstup D: **14 985 Kč**, vstup E: **6 165 Kč**. Všech 12 měn za rok 2024 sedí s pokynem GFŘ-D-66. |
| R-106 | Opraveno, čeká na kontrolu | Kurzy ČNB se načtou i tehdy, když je ve výpisu jen stablecoin a člověk zapne ocenění 1 : 1. Ukáže se i volba denního a jednotného kurzu. | Vstup F: **241 067 Kč**, v prohlížeči v obou nástrojích. |
| R-107 | Opraveno, čeká na kontrolu | U prodeje s poplatkem bez kurzu stránka napíše, jaký poplatek je z částky odečtený a že se doplňuje částka před odečtením. Rozdíl proti výpisu započítá jako poplatek do výdajů. Opsanou částku po poplatku nevezme a řekne proč. Zrcadlo už netvrdí, že částka ve výpisu není. | Vstup G: po opsání 99 600 obchod dál čeká. Po doplnění 100 400 Kč (před poplatkem) vyjde 7 440 Kč. |
| R-108 | Opraveno, čeká na kontrolu | Nákup s poplatkem v částce se počítá i bez kurzu poplatku: nákupní cena je celá zaplacená částka. Opravený je i text, který tvrdil, že kusy přišly jako odměna nebo směnou. | Vstup H: **15 000 Kč**, nic se nedoplňuje. |
| R-109 | Vyřešeno spolu s R-106 | Věta o dopočteném kurzu zmíní i dolar, kterým se oceňují stablecoiny. | Test. |
| R-110, R-111 a dřívější nízké nálezy | Neopraveno | V zadání nebyly. | |

### Výsledky kontrol po opravách

| Kontrola | Výsledek |
|---|---|
| `npm test` (výpočty) | 1321 z 1321, nových 11 (`revize-02-kolo14`). Na stavu před opravou jich všech 11 spadne |
| `npm run build` | v pořádku, 34 souborů |
| Testy v prohlížeči (celý web) | 287 z 287, nové 3. U jednoho staršího testu jsem upravil očekávaný text: zrcadlo teď píše „bez hodnoty v korunách“ místo „bez hodnoty ve výpisu“ |
| Přístupnost, šířka 360 px, chyby v konzoli, cizí požadavky, obsah bez JavaScriptu | 33 stránek bez chyby |
| Náhodná zkouška poplatků bez kurzu, doplnění podle návodu: 3 832 souborů | Žádná chyba. Před opravou 698 z 1 909, na dnešním webu 165 z 1 909 |
| Totéž, když člověk místo návodu opíše částku po poplatku: 3 832 souborů | 1 176 souborů viditelně čeká na opravu čísla, 77 projde s chybou v řádu desetikorun. Jsou to jen obchody, kde chybí kurz i k měně samotné částky, a nástroj proto nemá doplněné číslo s čím porovnat |
| Náhodná zkouška poplatků v jiné měně z kola 10: 2 000 souborů | Žádná tichá chyba |
| Běžná rozložení (Revolut, Trading 212, Coinbase, Degiro, Fio, Bitstamp) | Stejný výsledek jako před opravou |

Náhodné zkoušky mají stejného autora jako oprava, takže neukážou rozložení, která autora nenapadla.

### Co zůstává otevřené

- **Poplatek zaplacený zvlášť v měně, ke které web nemá kurz, se do výdajů nezapočítá a stránka to neřekne.** Daň pak vyjde vyšší o 15 % z poplatku (u 300 HKD asi o 120 Kč). Našel jsem to při téhle zkoušce, na webu je to od začátku. Číslo nálezu to nemá a opravené to není.
- U nákupu s poplatkem bez kurzu ukáže zrcadlo celou zaplacenou částku i s poplatkem, protože ho nejde oddělit. Daň to nemění.
- Úřední hodnoty jenu a forintu za rok 2025 (pokyn GFŘ-D-75) jsem sám nedohledal, beru je z kola 11. Nástroj dává stejná čísla.
- Až finanční správa vyhlásí jednotný kurz za rok 2026, je potřeba ho doplnit do pravidel.

### Na co se zaměřit při příští kontrole

- Ruční doplnění obchodu s poplatkem v částce: prodej i nákup, jeden i dva poplatky, denní i jednotný kurz, přepnutí kurzu po doplnění.
- Ocenění stablecoinů 1 : 1 u výpisu bez cizí měny, zapnutí a vypnutí volby, uložená rozdělaná práce.

## Kolo 12 (krátká kontrola oprav R-105 až R-108) – 2027-01-01
Kontroloval: Claude v nové session, která na nástroji ani opravách nepracovala, effort high (přesný název modelu je v chatu) · Větev: `claude/wonderful-faraday-a3ye68` · Commit: `a049b98`

### Verdikt
**Pustit**

Všechny čtyři opravy drží a nenašel jsem nic, co by zhoršily na běžných výpisech. Nejvážnější zbytek je starý a návrhem 56 nevzniklý: **poplatek v měně, ke které web nemá kurz (například HKD nebo SGD), se nezapočítá do výdajů a stránka to neřekne** (R-112), takže daň vyjde o desítky až stovky korun vyšší. Ve srovnání s tím, co je teď na webu, je po sloučení líp.

Počty nových nálezů: **0 kritických, 0 vysokých, 1 střední, 2 nízké.**

### Ověření oprav
Vstupy D až H a ke každému dvě vlastní obměny jsem nahrál do sestaveného webu na šířce 375 px, a to na třech stavech: web (`52d8eb6`), před opravou (`ef908b1`) a po opravě (`a049b98`). Na stavu po opravě nic nepřetékalo, v konzoli nebyla chyba a stránka neposlala cizí požadavek.

| ID | Drží oprava? | Jak ověřeno |
|---|---|---|
| R-105 (jen a forint) | Ano | Všech 12 měn za roky 2013 až 2026 (168 kurzů) sedí s mým vlastním výpočtem z kurzů ČNB, které jsem stáhl zvlášť; data přiložená k webu se s nimi shodují ve všech 42 192 hodnotách. S úředními pokyny finanční správy sedí roky 2016, 2017, 2019, 2022, 2023, 2024 a 2025 celé a rok 2018 až na jednu hodnotu (kanadský dolar: pokyn GFŘ-D-39 má 14,27, výpočet i nástroj 16,74; nákupy z roku 2018 jsou dnes po časovém testu, takže na daň to nemá vliv). Množství 100 mají ze dvanácti měn jen jen a forint, ve všech letech. Věta pod volbou kurzu píše totéž číslo, se kterým se počítá. Zdaním to? se nezměnilo: v jeho stránkách se liší jen vložený text pravidel, který nikde nezobrazuje, a jeho testy prošly. |
| R-106 (stablecoiny) | Ano | Tlačítko i zaškrtávátko, vypnutí a znovu zapnutí, směna oběma směry, stablecoin navázaný na euro, přidání a odebrání souboru po zapnutí, uložení a obnovení. Velký soubor s kurzy se stáhne až po zapnutí a jen jednou. Volba denního a jednotného kurzu se při nákupu USDT za koruny neukáže, po vypnutí zmizí. |
| R-107 (prodej s poplatkem bez kurzu) | Ano, počítání; texty jen zčásti | Jeden i dva poplatky, kurz chybí u jednoho, u obou i u částky, denní i jednotný kurz, přepnutí po doplnění, obnovená práce, zrcadlo. Nula, prázdno, „abc“, záporné číslo a opsaná částka po poplatku neprojdou. Daň, limit 100 000 Kč i součty ve zrcadle sedí. Tři jiné věty ale pořád tvrdí, že částka ve výpisu není (R-113), a dvě meze doplnění jsou v R-114. |
| R-108 (nákup s poplatkem bez kurzu) | Ano | Jeden i dva poplatky, částečný prodej, od nejstaršího i průměrováním, nákup s ručně doplněnou částkou. Nákupní cena je celá zaplacená částka. |
| R-109 | Ano | Při ocenění 1 : 1 jednotným kurzem věta uvádí i „1 USD = 21,33 Kč“. |

**Běžné výpisy:** na všech třech stavech jsem pustil vymyšlené výpisy po vzoru XTB, Trading 212 (dva), Revolutu (akcie a krypto), Degira, Fio, Interactive Brokers (dolary a jeny), Binance (dva), Coinbase, Krakenu, Bitstampu (dva), Anycoinu, vzorové soubory z repozitáře a ruční doplnění obyčejné směny. Výsledky jsou na všech třech stejné, jediný rozdíl je jednotný kurz u jenů (10 500 → 14 985 Kč), a ten je správně. Některá moje rozložení (XTB s kusy v textu, Kraken trades, Anycoin) nástroj sám nenačte, na všech stavech stejně a viditelně.

**Náhodná zkouška se známou pravdou** (vlastní generátor; koruny, eura, dolary, HKD, jeny, forinty, stablecoiny, poplatky v částce i zvlášť, denní i jednotný kurz; na otázky se odpovídalo pravdivě a chybějící hodnoty se doplňovaly podle návodu stránky). „Tichá chyba“ je jiná daň bez jakéhokoli označení, že výsledek není úplný.

| Sada (po 3 000 souborech) | Tiché chyby web / před / po |
|---|---|
| s poplatky v různých měnách | 287 / 352 / **199** |
| bez poplatků | 47 / 47 / **0** |
| prodej za stablecoin, ocenění 1 : 1 | 210 / 279 / **137** |

Všechny tiché chyby po opravě pocházejí z poplatku v měně bez kurzu (R-112), největší rozdíl byl 1 032 Kč. Ze souboru to poznat šlo: poplatek i jeho měna v něm jsou. U jednoho souboru z 9 000 vyšel stav po opravě o pár set korun dál od pravdy než web: na webu chyba v zaokrouhlení jenu náhodou zakryla část chybějícího poplatku. Žádný soubor se z dřív správného nestal chybným ani neúplným. Poplatek placený přímo ve získaném stablecoinu jsem ze zkoušky vyřadil: nástroj ho od začátku neodečítá hned, ale sníží o něj počet získaných mincí, a to tato oprava neměnila.

**Testy:** `npm ci`, `npm test` 1321 z 1321, `npm run build` v pořádku, testy v prohlížeči 287 z 287, kontrola webu 33 stránek bez chyby. Všech 11 testů v `revize-02-kolo14` zkouší to, co říkají jejich názvy, očekávané částky jsem přepočítal a sedí. Na starém stavu spadne všech 11 (i když nechybějící funkci nahradím, aby se soubor vůbec spustil) a spadnou i tři nové testy v prohlížeči. Upravený text ve starším testu je jen záměrná změna věty a test je o něco přísnější. Chybí test v prohlížeči na zaškrtávátko stablecoinů a na obnovení uložené práce; obojí jsem vyzkoušel ručně a funguje.

### Nálezy

| ID | Závažnost | Kde | Co je špatně | Důkaz | Navržená oprava |
|---|---|---|---|---|---|
| R-112 (starší než 56, na webu od začátku) | Střední | oba nástroje, `src/js/vypisy/loty.js` (`poplatkyKc`), u stablecoinu `src/js/vypisy/ui.js` (`maStablecoin`) | **Poplatek v měně, ke které web nemá kurz (HKD, SGD a další mimo dvanáct přiložených), se do výdajů nezapočítá a stránka o poplatku nepíše nic.** Popis oprav mluví o poplatku „zaplaceném zvlášť“, ale stane se to i tehdy, když je poplatek v téže měně jako obchod, například obchod celý v HKD. Totéž potká poplatek v USDT nebo USDC u obchodu za koruny: bez ocenění 1 : 1 se nepočítá a zaškrtávátko se u takového souboru ani neukáže. Pravděpodobnost: **malá** (akcie v Hongkongu nebo Singapuru, vzácné měny). Rozdíl: 15 % z poplatku, obvykle desítky až stovky korun, **vždy v neprospěch člověka** (daň vyjde vyšší, ne nižší). Přísně podle stupnice je to špatné číslo bez varování; vedu ho jako střední kvůli velikosti, směru a vzácnosti. **Sloučení nezdrží.** | Soubor níže, po doplnění 125 000 a 163 000 Kč: nástroj **5 700 Kč**, s poplatky **asi 5 570 Kč** (kurz HKD jsem odhadl). Na všech třech stavech stejně. | Do „Chybí ocenění“, nebo do upozornění napsat, který poplatek se nezapočítal, a dát ho doplnit v korunách. |
| R-113 (zbytek po R-107) | Nízká | `src/nastroje/hlidac-casoveho-testu/vystup.js` (řádky 95 a 106), `src/nastroje/dac8-zrcadlo/vystup.js` (řádek 145) | Hlídač píše „1 prodej nemá ve výpisu hodnotu“ a zrcadlo „1 obchod ale nemá ve výpisu hodnotu“, i když částka ve výpisu je a chybí jen kurz. Pravděpodobnost: velmi malá. Daň nemění, správný návod je hned vedle. Na webu se dnes u tohoto souboru neukazuje nic. **Nezdrží.** | Vstup G, před doplněním. | Stejná změna jako u opravených vět: „neznáme hodnotu v korunách“. |
| R-114 (z opravy R-107) | Nízká | `src/js/vypisy/oceneni.js`, doplnění prodeje s poplatkem bez kurzu | Dvě meze kontroly. (a) Hranice se ukazuje zaokrouhlená na koruny; u částky v cizí měně ji nástroj po opsání někdy přijme, ačkoli píše „víc než“. (b) Nesmyslně vysoké číslo (překlep o řád) se přijme a rozdíl se potichu stane poplatkem. Pravděpodobnost: velmi malá. Rozdíl: (a) nezapočte se poplatek, totéž jako dnes na webu; (b) daň se nezmění, ale špatný je příjem do limitu, vidět je v „Prodáno za“. **Nezdrží.** | (a) Nákup `2000 EUR`, prodej `3990 EUR`, poplatek `2000 HKD`: „víc než 97 496 Kč“, po opsání 97 496 je přijato. (b) Vstup G a doplnění `1004000`: poplatek 904 400 Kč bez upozornění. | Porovnávat se zaokrouhlenou hranicí; při rozdílu nad pár procent se zeptat, jestli je částka správně. |

Z dřívějška trvají nízké R-20, R-46, R-64, R-65, R-66, R-75, R-84, R-85, R-86, R-88, R-93, R-94, R-95, R-96, R-99, R-101 až R-104, R-110 a R-111; podle popisu oprav se neměnily a znovu jsem je neověřoval.

#### Vstup k R-112
Data jsou vymyšlená. Ulož jako `.csv`, nahraj do Hlídače a v „Chybí ocenění“ doplň k nákupu 125000 a k prodeji 163000.

```
datum;typ;druh;aktivum;mnozstvi;protihodnota;mena;poplatek;mena_poplatku;platforma
2025-01-13;nakup;cenny papir;TENCENT;100;40000;HKD;100;HKD;IBKR
2026-03-16;prodej;cenny papir;TENCENT;100;60000;HKD;200;HKD;IBKR
```

### Kontrolní příklady

| Vstup | Můj výpočet | Výsledek nástroje | Sedí |
|---|---|---|---|
| D (jeny) | (537 600 − 437 700) × 15 % = 14 985 Kč | 14 985 Kč | ano |
| D, obměna: čtvrtina kusů z roku 2024 | (282 240 − 237 925) × 15 % = 6 647 Kč | 6 647 Kč | ano |
| D, obměna: nákup i prodej 2026 | (416 640 − 322 560) × 15 % = 14 112 Kč | 14 112 Kč | ano |
| E (forinty) | (165 500 − 124 400) × 15 % = 6 165 Kč | 6 165 Kč | ano |
| E, obměna: nákup 2024 | (238 320 − 183 860) × 15 % = 8 169 Kč | 8 169 Kč | ano |
| E, obměna: polovina kusů | (172 120 − 124 400) × 15 % = 7 158 Kč | 7 158 Kč | ano |
| F (USDC) | (2 107 116 − 500 000) × 15 % = 241 067 Kč | 241 067 Kč | ano |
| F, obměna: ETH za 12 000 USDT | (255 408 − 200 000) × 15 % = 8 311 Kč | 8 311 Kč | ano |
| F, obměna: oba směry a EURC | (1 948 000 − 300 000) × 15 % = 247 200 Kč, neúplné (USDC bez nákupu) | 247 200 Kč, neúplné | ano |
| G, opsáno 99600 | obchod čeká | 0 Kč, neúplné, „moc nízká“ | ano |
| G, doplněno 100400 | (100 400 − 800 − 50 000) × 15 % = 7 440 Kč | 7 440 Kč | ano |
| G, obměna: prodej 120 000, doplněno 121 000 | (121 000 − 1 000 − 40 000) × 15 % = 12 000 Kč | 12 000 Kč | ano |
| G, obměna: polovina kusů, doplněno 100 500 | (100 500 − 600 − 30 000) × 15 % = 10 485 Kč | 10 485 Kč | ano |
| H | (150 000 − 50 000) × 15 % = 15 000 Kč | 15 000 Kč | ano |
| H, obměna: půlka nákupu, poplatek v SGD | (130 000 − 45 000) × 15 % = 12 750 Kč | 12 750 Kč | ano |
| H, obměna: dva nákupy, prodej 1,5 kusu | od nejstaršího 18 750 Kč, průměr 18 000 Kč | 18 750 / 18 000 Kč | ano |
| Směna BTC za ETH doplněná 800 000, pak prodej ETH | (300 000 + 100 000) × 15 % = 60 000 Kč | 60 000 Kč | ano |
| R-112 (HKD s poplatky) | asi 5 570 Kč | 5 700 Kč | **ne** |

### Co se nepodařilo zkontrolovat
- Žádný skutečný výpis. Všechna rozložení jsem složil ze znalosti, takže nevím, jestli burzy přepočítávají poplatek v částce stejným kurzem jako ČNB.
- Úřední jednotné kurzy za roky 2013 až 2015, 2020 a 2021 jsem nedohledal; tam mám jen svůj výpočet ze vzorce. U rozdílu u kanadského dolaru za rok 2018 nevím, jestli finanční správa pokyn později opravila.
- Právní stav a stav DAC8 (v kontrolovaných změnách se neměnily), jiné prohlížeče než Chromium, rychlost stránek.
- Náhodná zkouška ukazuje jen rozložení, která mě napadla.

### Co má David vyzkoušet sám
1. Nahraj vlastní výpis a v náhledu porovnej počet prodejů, částky a poplatky s výpisem.
2. Objeví-li se „Chybí ocenění“ u prodeje s poplatkem, doplň částku **před** odečtením poplatku a po doplnění ji zkontroluj v „Prodáno za“.
3. Máš-li obchody v měně, kterou web nepřepočítá (třeba HKD), nástroj poplatky do výdajů nezapočítá (R-112). Doplňovanou částku kvůli nim neupravuj, podle příjmu se posuzuje limit 100 000 Kč; poplatky si při vyplňování přiznání přičti k výdajům sám.

O opravách a sloučení se rozhoduje v původní session „Pracuj od kontext. 02“.
