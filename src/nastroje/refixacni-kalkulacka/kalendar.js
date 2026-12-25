// Refixační kalkulačka – soubor .ics s termíny ze zákona (RFC 5545, celodenní události s připomenutím).
// Escapování, dělení dlouhých řádků a stažení souboru sdílíme s Přijímačkami.
import { escapeText, foldLine } from '../prijimacky/ics.js';

const ymd = (iso) => iso.replace(/-/g, '');
function dalsiDen(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}
const razitko = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** Připomenutí vůči půlnoci na začátku dne: v daný den v `hodina` a `dni` dní předem ve stejnou hodinu. */
const vDen = (hodina) => `PT${hodina}H`;
const predem = (dni, hodina) => `-P${dni - 1}DT${24 - hodina}H`;

/**
 * @param {{ id: string, nazev: string, datum: string, popis: string, urls: string[] }[]} udalosti
 * @param {{ pripomenoutDniPredem: number, hodina: number }} nastaveni
 */
export function vytvorIcs(udalosti, nastaveni, { ted = new Date() } = {}) {
  const radky = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Spocitano//Refixacni kalkulacka//CS',
    'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Konec fixace hypotéky',
  ];
  for (const u of udalosti) {
    radky.push(
      'BEGIN:VEVENT',
      `UID:refixace-${u.id}-${ymd(u.datum)}@spocitano`,
      `DTSTAMP:${razitko(ted)}`,
      `DTSTART;VALUE=DATE:${ymd(u.datum)}`,
      `DTEND;VALUE=DATE:${ymd(dalsiDen(u.datum))}`,
      `SUMMARY:${escapeText(u.nazev)}`,
      `DESCRIPTION:${escapeText(`${[u.popis, ...u.urls.map((x) => `Zdroj: ${x}`)].join('\n')}`)}`,
      `URL:${u.urls[0]}`,
      'TRANSP:TRANSPARENT',
    );
    for (const spoustec of [predem(nastaveni.pripomenoutDniPredem, nastaveni.hodina), vDen(nastaveni.hodina)]) {
      radky.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(u.nazev)}`, `TRIGGER:${spoustec}`, 'END:VALARM');
    }
    radky.push('END:VEVENT');
  }
  radky.push('END:VCALENDAR');
  return `${radky.map(foldLine).join('\r\n')}\r\n`;
}
