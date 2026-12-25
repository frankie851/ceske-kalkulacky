// Posuvník pod číselným polem (makro pole, parametr posuvnik). Pole a posuvník ukazují stejnou hodnotu:
// tah posuvníkem přepíše pole a pošle z něj událost input (nástroj se přepočítá jako při psaní),
// psaní do pole posune posuvník. Hodnotu mimo rozsah jde dál napsat ručně, posuvník pak stojí na kraji.
// Bez JavaScriptu zůstává posuvník skrytý (atribut hidden) a formulář funguje jen s polem.
import { prectiCislo } from './cislo-vstup.js';

/** Zápis čísla do pole: celé číslo s mezerou po tisících („1 700“), desetinné s čárkou. */
export function hodnotaDoPole(n) {
  const [cele, des] = String(n).split('.');
  return cele.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (des ? `,${des}` : '');
}

/** Hodnota posuvníku pro text pole: číslo oříznuté do rozsahu; prázdné nebo nečitelné pole = null. */
export function hodnotaProPosuvnik(text, min, max) {
  const n = prectiCislo(text);
  if (n === null || Number.isNaN(n)) return null;
  return Math.min(max, Math.max(min, n));
}

export function pripojPosuvniky(koren = document) {
  for (const posuvnik of koren.querySelectorAll('input[type="range"][data-posuvnik-pro]')) {
    const pole = koren.getElementById?.(posuvnik.dataset.posuvnikPro) || document.getElementById(posuvnik.dataset.posuvnikPro);
    if (!pole) continue;
    const zPole = () => {
      const h = hodnotaProPosuvnik(pole.value, Number(posuvnik.min), Number(posuvnik.max));
      if (h !== null) posuvnik.value = String(h);
    };
    posuvnik.addEventListener('input', (e) => {
      e.stopPropagation();
      pole.value = hodnotaDoPole(posuvnik.value);
      pole.dispatchEvent(new Event('input', { bubbles: true }));
    });
    posuvnik.addEventListener('change', (e) => e.stopPropagation());
    pole.addEventListener('input', zPole);
    pole.addEventListener('change', zPole);
    zPole();
    posuvnik.hidden = false;
  }
}

if (typeof document !== 'undefined') pripojPosuvniky();
