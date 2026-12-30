// Husker i denne nettleseren hvem som har fått nyttårshilsenen: { personId: status }.

// I desember ønsker vi godt nytt år for året som kommer, ellers for året vi er i.
export function newYear() {
  const d = new Date();
  return d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
}

// Knappen vises bare fra og med 25. desember til og med 3. januar.
export function isNewYearSeason(d = new Date()) {
  return (d.getMonth() === 11 && d.getDate() >= 25) || (d.getMonth() === 0 && d.getDate() <= 3);
}
const key = () => `bt-nyttar-${newYear()}`;

export function loadSent() {
  try { return JSON.parse(localStorage.getItem(key())) || {}; } catch { return {}; }
}
// Teksten og utseendet du har valgt, så det er der neste gang du åpner vinduet.
export function loadDraft() {
  try { return JSON.parse(localStorage.getItem(`${key()}-utkast`)) || {}; } catch { return {}; }
}
export function saveDraft(draft) {
  try { localStorage.setItem(`${key()}-utkast`, JSON.stringify(draft)); } catch { /* privat modus */ }
}
// En verdi er enten et tidspunkt (sendt nå) eller { emailId, at } (planlagt).
export function markSent(id, value) {
  try { localStorage.setItem(key(), JSON.stringify({ ...loadSent(), [id]: value })); } catch { /* privat modus */ }
}
export function unmark(id) {
  const all = loadSent();
  delete all[id];
  try { localStorage.setItem(key(), JSON.stringify(all)); } catch { /* privat modus */ }
}
export const timeOf = (v) => (typeof v === "string" ? v : v.at);
export const isPlanned = (v) => !!v && typeof v === "object" && new Date(v.at) > new Date();
