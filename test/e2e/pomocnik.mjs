// Pomocník pro e2e testy (node:test + Puppeteer) nad sestaveným webem v _site.
// Předpoklad: npm run build (případně s PATH_PREFIX). Testy spouští `npm run test:e2e`.
//
//   import { otevri, zavri } from './pomocnik.mjs';
//   const { page, url } = await otevri('penize/plan48/');
//   ...
//   after(zavri);
import { spustitProhlizec } from '../../tools/kontroly/prohlizec.mjs';
import { spustitServer } from '../../tools/kontroly/server.mjs';

// Web roluje plynule (scroll-behavior: smooth v main.css). Puppeteer při page.click() nejdřív změří
// polohu prvku a teprve pak klikne; na zatíženém počítači se stránka mezitím posune a klik dopadne
// vedle. Testy proto rolují skokem. Přepínač nemění prefers-reduced-motion (animace se testují dál)
// a na rozdíl od emulateMediaFeatures ho nepřepíše test, který si nastaví jen barevný režim.
const BEZ_PLYNULEHO_ROLOVANI = '--disable-smooth-scrolling';

let sdilene = null;

async function pripravit() {
  if (!sdilene) {
    const srv = await spustitServer({ prefix: process.env.PATH_PREFIX || '/' });
    const browser = await spustitProhlizec({ args: [BEZ_PLYNULEHO_ROLOVANI] });
    sdilene = { srv, browser };
  }
  return sdilene;
}

// Otevře stránku (cesta relativní k prefixu) a vrátí page + seznam chyb z konzole.
// cas: ISO čas, na který se v prohlížeči posunou hodiny (new Date() a Date.now()), aby testy závislé
// na dnešním datu dávaly stále stejný výsledek.
export async function otevri(cesta, { sirka = 390, vyska = 844, js = true, cas = null } = {}) {
  const { srv, browser } = await pripravit();
  const page = await browser.newPage();
  await page.setJavaScriptEnabled(js);
  await page.setViewport({ width: sirka, height: vyska });
  if (cas) {
    await page.evaluateOnNewDocument((cil) => {
      const Puvodni = Date;
      const posun = cil - Puvodni.now();
      // eslint-disable-next-line no-global-assign
      Date = class extends Puvodni {
        constructor(...a) { if (a.length) super(...a); else super(Puvodni.now() + posun); }
        static now() { return Puvodni.now() + posun; }
      };
    }, Date.parse(cas));
  }
  // Plynulé rolování by tlačítko posunulo mezi zaměřením a kliknutím (občasné selhání testů).
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const chyby = [];
  page.on('pageerror', (e) => chyby.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') chyby.push(m.text()); });
  await page.goto(srv.zaklad + cesta, { waitUntil: 'networkidle0' });
  return { page, chyby, url: srv.zaklad + cesta };
}

// Vyplní pole (smaže obsah a napíše hodnotu) a vyvolá input/change.
export async function vypln(page, selektor, hodnota) {
  await page.$eval(selektor, (el, h) => {
    el.value = String(h);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, hodnota);
}

// Text prvku s normalizovanými mezerami (pevné mezery → běžné).
export async function text(page, selektor) {
  const t = await page.$eval(selektor, (el) => el.textContent);
  return t.replace(/[   ]/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function zavri() {
  if (!sdilene) return;
  await sdilene.browser.close();
  await sdilene.srv.zavrit();
  sdilene = null;
}
