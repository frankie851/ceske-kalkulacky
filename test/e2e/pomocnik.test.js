// E2E: pojistka testovacího prostředí. Kdyby se v testech vrátilo plynulé rolování, kliky by na
// zatíženém počítači občas dopadly vedle tlačítka a testy by nahodile neprošly (nálezy R-19 a R-32).
// Spuštění: npx eleventy && node --test test/e2e/pomocnik.test.js
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { otevri, zavri } from './pomocnik.mjs';

after(zavri);

test('stránka v testech roluje skokem, i po změně barevného režimu; animace zůstávají zapnuté', async () => {
  const { page, chyby } = await otevri('dane-podnikani/slevy-2027/');
  for (const rezim of ['light', 'dark']) {
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: rezim }]);
    const r = await page.evaluate(async () => {
      window.scrollTo({ top: 0, behavior: 'instant' });
      const tlacitko = document.querySelector('.quiz button[type="submit"]');
      tlacitko.scrollIntoView({ block: 'start' });
      const hned = window.scrollY;
      await new Promise((hotovo) => setTimeout(hotovo, 700));
      return {
        hned,
        pozdeji: window.scrollY,
        plynuleVCss: getComputedStyle(document.documentElement).scrollBehavior,
        omezenyPohyb: matchMedia('(prefers-reduced-motion: reduce)').matches,
      };
    });
    assert.equal(r.plynuleVCss, 'smooth', 'web sám roluje plynule, jinak by test nic neověřoval');
    assert.ok(r.hned > 0, `${rezim}: stránka se posunula hned`);
    assert.equal(r.pozdeji, r.hned, `${rezim}: posun neběží dál`);
    assert.equal(r.omezenyPohyb, false, `${rezim}: animace se nevypínají`);
  }
  assert.deepEqual(chyby, []);
  await page.close();
});
