// Hlídač časového testu – ukázka spočítaná při sestavení webu stejnými moduly jako v prohlížeči.
// Stránka bez JavaScriptu ukáže výsledek pro vymyšlená data ze src/js/vypisy/vzory/ukazka.csv.
import fs from 'node:fs';
import { pripravUkazku } from '../../../tools/vypisy/ukazka.mjs';
import { vysledekHlidace, limityHtml, simulaceHtml, moznostiSimulace, vychoziSimulace, napovedaCeny, doPole } from './vystup.js';
import { rozdilyVoleb, rozdilyHtml } from '../../js/vypisy/vystup-import.js';
import { rokyPrehledu } from './hlidac.js';
import { datum, kc } from '../../js/format.js';
import { stavPravidla, jeStav } from '../../js/stav-pravidel.js';

const pravidla = JSON.parse(fs.readFileSync(new URL('./rules.json', import.meta.url), 'utf8'));
const u = pripravUkazku();
const { dane, vypisy } = u;
const ctx = { v: u.v, stav: u.stav, dane, vypisy, pravidla, dnes: u.dnes, ukazka: true, zdanimTo: u.spolecne.zdanimTo };
const { roky, vychozi: rok } = rokyPrehledu(u.v.realizace, u.dnes, dane);
const vysledek = vysledekHlidace(ctx);
const moznosti = moznostiSimulace(ctx);
const vstup = vychoziSimulace(ctx);
const zvolena = moznosti.find((m) => m.aktivum === vstup?.aktivum && m.druh === vstup?.druh);

const stav = (s, p = {}) => { const x = stavPravidla({ ...p, stav: jeStav(s) ? s : 'neovereno' }); return { typ: x.typ, text: x.text }; };
const pr = dane.prodeje;
const ct = pr.casovyTest;
const ht = pr.hodnotovyTest;
const limit = kc(ht.limity.kryptoaktivum);

export default {
  patickaPoznamka: `Nejde o daňové poradenství. Pravidla ověřena k ${datum(pravidla.meta.overeno)}.`,
  hc: {
    overeno: pravidla.meta.overeno,
    rok,
    roky,
    vy: u.spolecne,
    rozdily: rozdilyHtml(rozdilyVoleb(u.stav, u.prostredi, rok, dane), rok),
    vysledek: { nadpis: vysledek.nadpis, cislo: vysledek.cislo, popis: vysledek.popis, vysvetleni: vysledek.vysvetleni, lista: vysledek.lista, detail: vysledek.detail },
    limity: limityHtml(ctx, rok),
    simulace: {
      moznosti: moznosti.map((m) => ({ hodnota: m.hodnota, text: m.nazev, vybrano: m === zvolena })),
      mnozstvi: vstup ? doPole(vstup.mnozstvi) : '',
      cena: vstup ? doPole(vstup.cenaZaKus, 2) : '',
      datum: u.dnes,
      napovedaCeny: napovedaCeny(zvolena),
      html: simulaceHtml(vstup, ctx),
    },
    kroky: [
      { stav: stav(ct.stav), zdroj: ct.zdroj, text: `Časový test: prodej je osvobozený, když mezi nákupem a prodejem uplyne víc než ${ct.let} roky. Platí pro akcie, ETF i kryptoaktiva a na částce nezáleží.` },
      { stav: stav(ct.pocitani.stav, ct.pocitani), zdroj: ct.pocitani.zdroj, text: `${ct.pocitani.text} ${ct.pocitani.poznamka}` },
      { stav: stav(ct.denNabyti.stav), zdroj: ct.denNabyti.zdroj, text: ct.denNabyti.text },
      { stav: stav(ct.denNabyti.nejasne.stav), zdroj: null, text: `${ct.denNabyti.nejasne.text} Bereme den z výpisu.` },
      { stav: stav(pr.prirazeni.stav), zdroj: pr.prirazeni.zdroj, text: `Jeden konkrétní nákup je jedna položka tabulky. ${pr.prirazeni.text} ${pr.prirazeni.lifo}` },
      { stav: stav(ht.stav), zdroj: ht.zdroj, text: `Roční limit: když příjmy z prodejů za rok nepřesáhnou ${limit}, jsou osvobozené všechny, i ty před časovým testem. Počítá se z příjmů, ne ze zisku. Přesně ${limit} je ještě v limitu.` },
      { stav: stav(pr.zapocteni.stav), zdroj: { ...pr.zapocteni.zdroj, citace: null }, text: 'Zisky a ztráty ze zdanitelných prodejů se započítají jen uvnitř druhu (cenné papíry zvlášť, kryptoaktiva zvlášť). Ztráta se nepřevádí do dalších let ani proti jiným příjmům.' },
      { stav: stav(pr.naklady.stav), zdroj: { ...pr.naklady.zdroj, citace: null }, text: `${pr.naklady.text} Poplatky z výpisu k nákupní ceně přičítáme a poplatek za prodej odečítáme.` },
      { stav: stav(pr.krypto.stav), zdroj: pr.krypto.zdroj, text: `Kryptoaktiva: osvobození platí od ${datum(pr.krypto.ucinnostOd)}, ${pr.krypto.plati}.` },
      { stav: stav(pr.krypto.rozsahOsvobozeni.stav), zdroj: pr.krypto.rozsahOsvobozeni.zdroj, text: pr.krypto.rozsahOsvobozeni.text },
      { stav: stav('plati'), zdroj: { pravniZaklad: 'Informace GFŘ ke zdanění kryptoměn', url: pravidla.meta.zdroje.find((z) => z.url.includes('Info_kryptomeny')).url }, text: 'Směna krypta za jiné krypto je prodej. Získané kryptoaktivum má nové datum nákupu, den směny, a tříletá lhůta mu běží znovu.' },
      { stav: stav('plati'), zdroj: null, text: 'Převod mezi vlastními účty není prodej. Datum nákupu i nákupní cena zůstávají, kusy vedeme v jedné zásobě přes všechny burzy.' },
      { stav: stav(dane.kurzy.stav), zdroj: dane.kurzy.zdroj, text: `Cizí měny přepočítáváme kurzem ČNB: ${dane.kurzy.volba}. ${vypisy.kurzy.poznamka}` },
      { stav: stav(dane.dane.sazba.stav), zdroj: dane.dane.sazba.zdroj, text: `Orientační daň počítáme sazbou ${Math.round(dane.dane.sazba.hodnota * 100)} %. O vyšší sazbě píšeme u výsledku simulace.` },
    ],
    rozdilyDruhu: {
      sloupce: ['Pravidlo', 'Akcie a ETF', 'Kryptoaktiva'],
      radky: [
        ['Časový test', `déle než ${ct.let} roky`, `déle než ${ct.let} roky, počítá se i držba před ${datum(pr.krypto.ucinnostOd)}`],
        ['Roční limit', `${kc(ht.limity['cenny-papir'])}, vlastní limit`, `${kc(ht.limity.kryptoaktivum)}, vlastní limit; stablecoiny typu elektronický peněžní token do něj nepatří`],
        ['Den nákupu a prodeje', 'den připsání na účet (vypořádání), bývá o den až dva později než obchod', 'úřad neřeší, bereme den z výpisu'],
        ['Směna za jiné aktivum', 'běžně se nedělá', 'je to prodej, získané kryptoaktivum má nové datum nákupu'],
        ['Horní strop osvobození', pr.limit40mil.cennePapiryAPodily, `časově osvobozené příjmy nad ${kc(pr.limit40mil.limity.kryptoaktivum)} za rok se osvobodí jen zčásti`],
        ['Kdo to hlásí úřadu', 'broker nebo banka (už roky, pravidla CRS)', 'burza podle DAC8, poprvé za rok ' + u.stavZakona.prvniObdobi + (u.stavZakona.stav === 'navrh' ? ' (zatím návrh)' : '')],
      ],
    },
  },
};
