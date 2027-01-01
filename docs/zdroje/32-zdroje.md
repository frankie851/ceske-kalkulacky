# Zdroje 32: Sdílet, nebo nesdílet?

Ověřeno 1. 1. 2027. Právní texty jsou čtené z e-Sbírky ve znění účinném k 1. 1. 2027 (zákon č. 155/1995 Sb. má toto znění označené platností 1. 1. 2027 až 30. 6. 2027). Kde cituji doslova, je text v uvozovkách. Všechny hodnoty použité ve výpočtu jsou v `src/nastroje/sdilet-nebo-nesdilet/rules.json` se zdrojem a stavem.

## Použité zdroje

| Zdroj | Adresa | K čemu |
| --- | --- | --- |
| Zákon č. 155/1995 Sb., o důchodovém pojištění, znění od 1. 1. 2027 | https://e-sbirka.gov.cz/sb/1995/155/2027-01-01 | Sdílení (§ 18a, § 18b, § 16 odst. 2), výpočet důchodu (§ 15 až 18, § 29, § 32 až 34a, příloha č. 1), pozůstalostní důchody (§ 49 až 51, § 59) |
| Zákon č. 417/2024 Sb. (důchodová reforma) | https://e-sbirka.gov.cz/sb/2024/417 | Čl. I body 9 a 14 vkládají sdílení do zákona, čl. XVI písm. f) stanoví účinnost 1. 1. 2027. Přechodná ustanovení sdílení neomezují na roky po roce 2026. |
| Nařízení vlády č. 177/2026 Sb. | https://e-sbirka.gov.cz/sb/2026/177 | Parametry pro rok 2027: všeobecný vyměřovací základ za rok 2025, přepočítací koeficient, redukční hranice, základní výměra, nejnižší procentní výměry |
| ČSSZ, Důchodová reforma, část „Sdílený vyměřovací základ manželů / (registrovaných) partnerů / (registrovaných) partnerek“ | https://www.cssz.gov.cz/web/cz/duchodova-reforma | Úřední výklad sdílení |
| ČSSZ, Přehled nejdůležitějších údajů pro sociální zabezpečení v roce 2027 (PDF) | https://www.cssz.gov.cz/documents/20143/3256204/tz-prehled-nejdulezitejsich-udaju-pro-socialni-zabezpeceni-v-roce-2027.pdf/e52d1b99-8543-f0bb-e445-dc322c0ef6e9 | Průměrná mzda 51 663 Kč, maximální vyměřovací základ 2 479 824 Kč, zápočet 98 %, sazba 1,490 % |
| ČSSZ, Důchodová kalkulačka (soubor `Duchodova_kalkulacka_261021.xls`, uložený 10. 11. 2026) | https://www.cssz.gov.cz/web/cz/duchodova-kalkulacka | Řada všeobecných vyměřovacích základů 1986–2025, maximální vyměřovací základy 2008–2027, úřední postup výpočtu pro srovnání |
| ČSSZ, Informativní výpis konta – přehled dob důchodového pojištění | https://www.cssz.gov.cz/web/cz/informativni-osobni-list-duchodoveho-pojisteni | Kde vzít výdělky a vyloučené doby po letech (ePortál ČSSZ, služby Moje konto a Informativní důchodová aplikace; na papíře na kterékoli správě sociálního zabezpečení) |

Jen jako pozadí, ne jako zdroj pravidel: MPSV, „Principy sdílení důchodových nároků“ (starší návrh, od schváleného zákona se liší).

## Krok A: pravidla sdílení

### 1. Kdo žádá, jak, kde, od kdy a do kdy

- **Oba manželé společně.** § 18b odst. 1: „Společné prohlášení o sdílení vyměřovacích základů mohou učinit jen manželé v době trvání manželství, nejpozději však v den, kdy některý z manželů jako první podal žádost o přiznání starobního důchodu. Společné prohlášení o sdílení vyměřovacích základů lze učinit jen na předepsaném tiskopise, který obsahuje též poučení o důsledcích tohoto sdílení a o možnostech jeho zrušení a důsledcích tohoto zrušení.“
- **Ověřené podpisy.** § 18b odst. 3: podpisy „musí být úředně ověřeny nebo ověřeny územní správou sociálního zabezpečení“. Prohlášení je učiněno dnem ověření na správě, nebo dnem, kdy s úředně ověřenými podpisy dojde „kterékoliv územní správě sociálního zabezpečení nebo orgánu sociálního zabezpečení příslušnému k rozhodování o přiznání důchodů“. K prohlášení bez náležitostí se nepřihlíží.
- **Od kdy.** Ustanovení jsou účinná od 1. 1. 2027 (čl. XVI písm. f) zákona č. 417/2024 Sb.). § 18a odst. 5: „Sdílený vyměřovací základ za kalendářní rok se stanoví jen, pokud den, od něhož se starobní důchod přiznává každému z manželů, spadá do období po roce 2026.“
- **Do kdy.** Nejpozději v den první žádosti o starobní důchod a jen za trvání manželství (§ 18b odst. 1). ČSSZ: „nejpozději v den sepsání žádosti o starobní důchod toho z vás, který o něj žádá dříve, anebo poslední den trvání manželství“.
- Stav v `rules.json`: `plati` (pravidla `kdo`, `lhuta`).
- **Registrovaní partneři:** zákon v § 18a a § 18b mluví jen o manželích, ČSSZ na webu uvádí i registrované partnery a partnerky. Stav `nejasne` (pravidlo `partneri`), nástroj na to upozorňuje.

### 2. Které roky se sdílejí

- **Celé trvání manželství včetně let před rokem 2027.** § 18a odst. 4 věta první: „Sdílený vyměřovací základ se stanoví za kalendářní rok následující po kalendářním roce, ve kterém došlo k uzavření manželství, a za další kalendářní roky.“ Zákon č. 417/2024 Sb. nemá přechodné ustanovení, které by sdílení omezilo na roky od roku 2027. ČSSZ to potvrzuje příkladem: „Manželé uzavřeli manželství 1. února 1990. Své vyměřovací základy mohou sdílet nejdříve za rok 1991. Manžel stále pracuje, ale manželka odejde 12. března 2027 do starobního důchodu. Posledním rokem, za který mohou manželé své vyměřovací základy sdílet, je rok 2026.“
- **Rok sňatku se nesdílí**, první je rok po něm. Na dni a měsíci sňatku proto nezáleží a nástroj se ptá jen na rok.
- **Poslední sdílený rok.** § 18a odst. 4 věta třetí: naposledy „za kalendářní rok, který předchází kalendářnímu roku, do kterého spadá den, a) od něhož byl přiznán starobní důchod některému z manželů, b) v němž zaniklo manželství, c) v němž orgánu sociálního zabezpečení podle § 18b odst. 3 došlo společné prohlášení o zrušení sdílení vyměřovacích základů nebo prohlášení manžela o zrušení sdílení vyměřovacích základů.“ Rok, kdy manželství skončilo, se tedy nesdílí.
- **Roky si vybírat nejde.** Zákon žádnou volbu let nezná. ČSSZ: „Sdílet lze pouze příjmy za celé kalendářní roky v době trvání vašeho svazku. Nelze sdílet příjmy pouze za vybrané měsíce ani za vybrané kalendářní roky.“
- **Výjimky.** Nesdílí se rok, kdy jeden z manželů neměl žádný vyměřovací základ (§ 18a odst. 1), a roky s invalidním důchodem (§ 18a odst. 4 věta druhá). ČSSZ navíc uvádí přerušení v době, kdy jeden z manželů pracuje v cizině a nemá celý rok příjmy v ČR. To v § 18a výslovně není a nástroj to nepočítá (je to v seznamu „Co výpočet nezohledňuje“).
- Stav: `plati` (pravidlo `roky`).

### 3. Co přesně se dělí

- **Roční úhrn vyměřovacích základů, a to přes denní průměr.** § 16 odst. 2 věta třetí: u toho, kdo učinil společné prohlášení, se úhrn vyměřovacích základů za kalendářní rok, jehož se prohlášení týká, „stanoví podle § 18a jako sdílený vyměřovací základ za kalendářní rok“.
- § 18a odst. 2: sdílený vyměřovací základ se u každého manžela stanoví „jako úhrn vyměřovacích základů pojištěnce za kalendářní rok upravený o částku stanovenou jako součin počtu kalendářních dnů, za které v tomto kalendářním roce dochází ke sdílení vyměřovacích základů, a rozdílu mezi sdíleným denním vyměřovacím základem a skutečně dosaženým denním vyměřovacím základem“.
- § 18a odst. 3: počet dnů je stejný jako počet dnů, za které vyměřovací základ náleží, a při různém počtu se bere nižší z obou. „Sdílený denní vyměřovací základ se stanoví ve výši poloviny součtu skutečně dosažených denních vyměřovacích základů obou manželů.“ Skutečný denní základ je úhrn za rok dělený počtem dnů, za které náleží.
- **Vzorec v nástroji:** nový základ = základ + d × (sdílený denní − vlastní denní), kde d je nižší z obou počtů dnů. Dělí se nepřepočtené základy. Koeficientem nárůstu se násobí až potom (§ 16 odst. 2 věta první). Strop ročního úhrnu (maximální vyměřovací základ) se uplatní před sdílením.
- **Vyloučené doby** samy se nesdílejí. Zkracují ale počet dnů, za které základ náleží, a tím i sdílenou část roku. Předpoklad nástroje: výdělek náleží za všechny dny roku kromě vyloučených.
- **Náhradní doby pojištění** nemají vyměřovací základ, takže se nesdílejí. Doba pojištění se nesdílí vůbec, každému zůstává jeho vlastní.
- **Podnikání a dobrovolné pojištění** jsou součástí ročního úhrnu vyměřovacích základů, sdílejí se tedy také. Vyměřovací základy z dobrovolného pojištění se jen nepočítají do stropu (§ 16 odst. 2 věta druhá).
- **Ocenění doby péče (§ 19a)** je od roku 2027 zvláštní srovnávací výpočet. § 19a odst. 4 ocenění přičítá k úhrnu, ale neříká, jestli před rozdělením, nebo po něm. Stav `nejasne` (pravidlo `pece`), nástroj ocenění nepočítá a říká to.
- Stav: `plati` (pravidla `co`, `osvc`), `nejasne` (`pece`).

### 4. Lze sdílení ukončit a co s rozdělenými roky

- **Ano, společně i jednostranně.** § 18b odst. 2: „Sdílení vyměřovacích základů zaniká, učiní-li manželé společné prohlášení o zrušení sdílení vyměřovacích základů nebo některý z manželů prohlášení manžela o zrušení sdílení vyměřovacích základů. Sdílení vyměřovacích základů lze zrušit jen v době trvání manželství, a to nejpozději v den, kdy některý z manželů jako první podal žádost o přiznání starobního důchodu.“ Úřad o jednostranném zrušení informuje druhého manžela. Nové společné prohlášení je možné.
- **Rozdělené roky zůstávají rozdělené.** Podle § 18a odst. 4 písm. c) se naposledy sdílí rok před rokem, kdy zrušení úřadu došlo. ČSSZ: sdílení „nelze zrušit zpětně, ale pouze do budoucnosti (do minulosti je nevratné, tj. za období od počátku manželství či partnerství do doby, kdy bude sdílení zrušeno, se sdílení provede)“.
- Po podání první žádosti o starobní důchod už zrušit nejde.
- Stav: `plati` (pravidlo `zruseni`).

### 5. Rozvod, úmrtí, dřívější odchod jednoho z manželů

- **Rozvod.** Manželství zaniká, sdílení končí rokem před rokem rozvodu (§ 18a odst. 4 písm. b)). Roky do té doby zůstávají rozdělené. Po rozvodu už prohlášení nejde podat ani zrušit (§ 18b odst. 1 a 2: „jen v době trvání manželství“). Stav `plati` (pravidlo `rozvod`). Nástroj po zadání roku konce manželství ukáže oba důchody zvlášť.
- **Úmrtí, když už oba pobírají starobní důchod.** § 50 odst. 1: „Vdovský důchod náleží po dobu jednoho roku od smrti manžela.“ Potom jen při splnění podmínek § 50 odst. 2. § 51 odst. 2: procentní výměra vdovského a vdoveckého důchodu „činí 50 % procentní výměry starobního důchodu nebo invalidního důchodu pro invaliditu třetího stupně, na který měl nebo by měl nárok manžel (manželka) v době smrti“. Sdílení mění procentní výměru zemřelého, tedy i vdovský důchod. Souběh podle § 59 odst. 1: vyplácí se vyšší důchod celý a z ostatních polovina procentní výměry. Stav `plati` (pravidlo `umrti-duchodce`). Nástroj tuhle situaci počítá pro obě varianty.
- **Úmrtí dřív, než oba odejdou do důchodu.** Smrtí manželství zaniká, sdílení tedy končí rokem před úmrtím. § 18a odst. 5 ale váže sdílení na to, že starobní důchod bude přiznán „každému z manželů“. Jak se počítá důchod pozůstalého a vdovský důchod, když jeden zemře před přiznáním, zákon výslovně neříká a ČSSZ to na webu nerozvádí. Stav `nejasne` (pravidlo `umrti-pred`). Nástroj tuhle situaci nepočítá a říká proč.
- **Jeden odchází do důchodu dřív.** Poslední sdílený rok je rok před rokem přiznání prvního starobního důchodu (§ 18a odst. 4 písm. a)). Druhému se z rozdělených let spočítá důchod později. Kdo už starobní důchod pobírá (nebo o něj požádal), prohlášení podat nemůže (§ 18b odst. 1). Stav `plati` (pravidlo `drive`).

### 6. Jiné nároky

- **Předčasný důchod** je starobní důchod (§ 31), sdílené základy se u něj použijí také (§ 16 odst. 2 mluví o „starobním důchodu“). Přiznání předčasného důchodu ukončuje sdílení stejně jako přiznání řádného.
- **Invalidní důchod** se ze sdílených základů nepočítá (§ 16 odst. 2 věta třetí se týká jen starobního důchodu). V letech s invalidním důchodem se nesdílí (§ 18a odst. 4 věta druhá).
- **Výchovné** (§ 34a) je pevná částka za dítě, na výdělcích nezávisí, sdílení ho nemění. Nástroj ho nepočítá, protože je v obou variantách stejné.
- **Nejnižší výměra** (§ 33 odst. 2 věta třetí a nařízení vlády) zůstává stejná. Kdo se sdílením dostane pod ni, dostane nejnižší procentní výměru. Nástroj to počítá.
- Stav: `plati` (pravidlo `jine`).

## Krok B: výpočet starobního důchodu

| Krok | Pravidlo | Ustanovení | V nástroji |
| --- | --- | --- | --- |
| Rozhodné období | Od roku po roce, kdy člověk dosáhl 18 let, nejdřív od roku 1986, do roku před přiznáním | § 18 | `vypocet.prvniRokObdobi`, `vekZacatkuObdobi` |
| Roční vyměřovací základ | Úhrn za rok × koeficient nárůstu | § 16 odst. 2 | `duchod()` |
| Strop ročního úhrnu | Maximální vyměřovací základ pro daný rok (od roku 2008) | § 16 odst. 2 věta druhá | `maximalniVymerovaciZaklad.roky` |
| Koeficient nárůstu | (všeobecný základ za rok R−2 × přepočítací koeficient) ÷ všeobecný základ roku; na 4 desetinná místa; nejméně 1; pro rok před přiznáním 1 | § 17 odst. 1 | `koeficient()` |
| Osobní vyměřovací základ | 30,4167 × úhrn ročních základů ÷ (dny období − vyloučené dny), nahoru na koruny | § 16 odst. 1 a 8 | `vypocet.koeficientMesic` |
| Redukční hranice | 44 % a 400 % průměrné mzdy, nahoru na koruny | § 15 odst. 4 | 22 732 Kč a 206 652 Kč pro 2027 |
| Zápočet do první hranice | 99 % (2026), 98 % (2027), dál o bod ročně až 91 % (2034), od 2035 90 % | § 15 odst. 3 | `vypocet.zapocetPrvniPasmo` po rocích |
| Zápočet mezi hranicemi | 26 %, nad druhou hranicí nic | § 15 odst. 3 | `vypocet.zapocetDruhePasmo` |
| Procentní výměra | 1,495 % (2026), 1,49 % (2027), dál o 0,005 bodu ročně až 1,455 % (2034), od 2035 1,45 % výpočtového základu za rok pojištění | § 34 odst. 1 | `vypocet.sazbaZaRok` po rocích |
| Základní výměra | 10 % průměrné mzdy | § 33 odst. 1 | 5 170 Kč pro 2027 |
| Nejnižší procentní výměra | Starobní důchod 5 170 Kč, vdovský 2 585 Kč | § 33 odst. 2, nařízení vlády č. 177/2026 Sb. | `parametryRoku.2027` |
| Potřebná doba pojištění | 35 let | § 29 | `vypocet.potrebnaDoba` (jen upozornění) |
| Důchodový věk | Do ročníku 1973 tabulka v příloze č. 1; 1974–1988: 65 let a 8 měsíců + 1 měsíc za každý rok narození po roce 1973; od ročníku 1989 67 let | § 32 a příloha č. 1 | `duchodovyVek` |
| Výchovné | 500 Kč za dítě | § 34a | Nepočítá se, sdílení ho nemění |

### Parametry roku 2027 (nařízení vlády č. 177/2026 Sb.)

- Všeobecný vyměřovací základ za rok 2025: 48 900 Kč. Přepočítací koeficient: 1,0565. Průměrná mzda = 48 900 × 1,0565 = 51 662,85, nahoru 51 663 Kč.
- První redukční hranice 22 732 Kč (44 %), druhá 206 652 Kč (400 %).
- Základní výměra 5 170 Kč. Nejnižší procentní výměra starobního důchodu 5 170 Kč, vdovského a vdoveckého 2 585 Kč.
- Kontrola proti přehledu ČSSZ pro rok 2027: průměrná mzda 51 663 Kč, zápočet 98 %, sazba 1,490 %, maximální vyměřovací základ 2 479 824 Kč. Sedí.

### Co se bere z roku odchodu a co z roku 2027

- Z roku odchodu do důchodu: procento zápočtu v prvním pásmu, procento za rok pojištění, důchodový věk. Zákon je stanoví dopředu.
- Z roku 2027 (poslední vyhlášené): redukční hranice, průměrná mzda, základní a nejnižší výměry, přepočítací koeficient. Pro pozdější roky je nikdo nezná. Výsledek proto říká, že jde o odhad v dnešních cenách. Budoucí hodnoty nástroj neodhaduje.

## Co se nepodařilo ověřit

- **Kalkulačka MPSV** (`duchodovakalkulacka.mpsv.cz`) nebyla z pracovního prostředí dostupná. Srovnání je proto jen s kalkulačkou ČSSZ.
- **Tiskopis společného prohlášení:** přímý odkaz na tiskopis jsem neověřil. Nástroj proto na konkrétní tiskopis neodkazuje, jen říká, že je předepsaný.
- **Úřední modelový příklad výše důchodů se sdílením** (s částkami) jsem u ČSSZ ani MPSV nenašel. Sdílení samotné je proto ověřené proti textu zákona, ručním výpočtům a příkladům Banky.cz (viz zpráva).
- Tři pravidla mají stav `nejasne`: ocenění doby péče, úmrtí před přiznáním důchodů a registrovaní partneři.
