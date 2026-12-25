// Dohodář 2027 – čistý výpočet (bez DOM). Všechny sazby a limity přicházejí v parametru `p`
// (jeden rok ze src/_data/parametry.json), tady žádné číslo podle zákona není.
//
// vstup: { typ: 'dpp' | 'dpc', odmena, prohlaseni, student, pojisteni, mesice }
//   pojisteni – kdo za člověka řeší zdravotní pojištění mimo tuto dohodu:
//     'nikdo'    – nikdo; musí mít zaplacené pojistné aspoň z minimální mzdy
//     'jinde'    – jiné zaměstnání nebo podnikání s pojistným aspoň z minima
//     'stat'     – stát (student, rodič na rodičovské, evidence na úřadu práce…)
//     'duchodce' – stát, a navíc sleva na pojistném: starobní důchod v plné výši po dosažení důchodového věku (§ 7d)
//     'jiny-duchod' – stát, bez slevy: předčasný důchod před důchodovým věkem, invalidní, vdovský…

/** základ × sazba v %, zaokrouhleno na celé koruny. Počítá v celých číslech, aby se nepřidal haléř z desetinných chyb. */
export function podil(zaklad, sazba, smer = 'nahoru') {
  const tisiciny = Math.round(zaklad * sazba * 1000); // koruny × 100 000
  return smer === 'nahoru' ? Math.ceil(tisiciny / 100000) : Math.floor(tisiciny / 100000);
}

export const hranicePojisteni = (typ, p) => (typ === 'dpp' ? p.dppHranice : p.dpcHranice);

/** Za studenta do 26 let platí zdravotní pojištění stát (otázka se neklade), stejně tak za důchodce bez nároku na slevu. */
export const pojisteniVstupu = (vstup) => (vstup.student || vstup.pojisteni === 'jiny-duchod' ? 'stat' : vstup.pojisteni);

/** Základ pro zálohu: do 100 Kč na celé koruny nahoru, nad 100 Kč na celá sta nahoru (§ 38h odst. 1). */
const zakladZalohy = (prijem) => (prijem <= 100 ? Math.ceil(prijem) : Math.ceil(prijem / 100) * 100);

/** Daň ze dvou pásem; `hranice` = odkdy platí zvýšená sazba. */
function danZPasem(zaklad, hranice, p) {
  const dolni = Math.min(zaklad, hranice);
  const horni = Math.max(0, zaklad - hranice);
  const tisiciny = Math.round(dolni * p.danZakladni * 1000) + Math.round(horni * p.danZvysena * 1000);
  return Math.ceil(tisiciny / 100000);
}

/** Jeden měsíc: pojistné, daň, čistá odměna a náklad zaměstnavatele. */
export function spocitejMesic(vstup, p) {
  const { typ, odmena, prohlaseni, student } = vstup;
  const pojisteni = pojisteniVstupu(vstup);
  const hranice = hranicePojisteni(typ, p);
  const plati = odmena >= hranice;

  // Pojistné
  const socialniPlne = plati ? podil(odmena, p.socialniZamestnanec) : 0;
  const slevaDuchodce = plati && pojisteni === 'duchodce' ? Math.min(socialniPlne, podil(odmena, p.slevaDuchodce)) : 0;
  const socialni = socialniPlne - slevaDuchodce;
  const zdravotni = plati ? podil(odmena, p.zdravotniZamestnanec) : 0;
  const doplatek = plati && pojisteni === 'nikdo' && odmena < p.minimalniMzda
    ? podil(p.minimalniMzda - odmena, p.zdravotniCelkem) : 0;
  const pojistne = socialni + zdravotni + doplatek;

  // Daň
  const mala = !prohlaseni && !plati; // dohoda pod hranicí bez prohlášení (§ 6 odst. 4)
  const slevaPoplatnik = prohlaseni ? p.slevaPoplatnik / 12 : 0;
  const slevaStudent = prohlaseni && student ? p.slevaStudent / 12 : 0;
  let druhDane = 'zaloha';
  let zaklad;
  let danPred;
  if (mala && p.malaDohodaDan === 'srazka') {
    druhDane = 'srazka';
    zaklad = Math.floor(odmena);
    danPred = podil(zaklad, p.danZakladni, 'dolu');
  } else {
    zaklad = mala ? Math.ceil(odmena) : zakladZalohy(odmena);
    danPred = danZPasem(zaklad, p.zvysenaDanMesicneNasobek * p.prumernaMzda, p);
  }
  const dan = Math.max(0, danPred - slevaPoplatnik - slevaStudent);
  const cista = odmena - pojistne - dan;

  // Kdo není pojištěný nikde jinde a dohoda pojištění nezakládá, platí zdravotní pojištění ze svého.
  const vlastniZdravotni = !plati && pojisteni === 'nikdo' ? podil(p.minimalniMzda, p.zdravotniCelkem) : 0;

  // Zaměstnavatel
  const firmaSocialni = plati ? podil(odmena, p.socialniZamestnavatel) : 0;
  const firmaZdravotni = plati ? podil(odmena, p.zdravotniCelkem) - zdravotni : 0;

  return {
    odmena, hranice, plati, pojisteni,
    socialni, slevaDuchodce, zdravotni, doplatek, pojistne,
    mala, druhDane, zaklad, danPred, slevaPoplatnik, slevaStudent, dan,
    cista, vlastniZdravotni, zbude: cista - vlastniZdravotni,
    firmaSocialni, firmaZdravotni, naklad: odmena + firmaSocialni + firmaZdravotni,
  };
}

/** Rok bez jiných příjmů: roční daň po slevách a kolik se z měsíčních plateb vrátí. */
export function spocitejRok(vstup, p) {
  const mesic = spocitejMesic(vstup, p);
  const prijem = vstup.odmena * vstup.mesice;
  const zaklad = Math.floor(prijem / 100) * 100;
  const danPred = danZPasem(zaklad, p.zvysenaDanRocneNasobek * p.prumernaMzda, p);
  // Sleva na poplatníka patří každému za celý rok, i když pracuje jen část roku. Prohlášení jde doplnit po skončení roku.
  const slevy = p.slevaPoplatnik + (vstup.student ? p.slevaStudent : 0);
  const dan = Math.max(0, danPred - slevy);
  const zaplaceno = mesic.dan * vstup.mesice;
  return { prijem, zaklad, danPred, slevy, dan, zaplaceno, preplatek: zaplaceno - dan };
}

/** Upozornění „kousek nad hranicí“: o kolik by stačilo méně a co to udělá s penězi, které zbudou. */
export function kousekNadHranici(vstup, p, rozsah) {
  const mesic = spocitejMesic(vstup, p);
  const nad = vstup.odmena - mesic.hranice;
  if (nad < 0 || nad > rozsah) return null;
  const nizsi = spocitejMesic({ ...vstup, odmena: mesic.hranice - 1 }, p);
  return { nad, stacilo: nizsi.odmena, oKolik: vstup.odmena - nizsi.odmena, rozdil: nizsi.zbude - mesic.zbude, nizsi };
}
