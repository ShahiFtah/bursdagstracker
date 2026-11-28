// api/_config.js
// Hemmelige nøkler leses fra miljøvariabler i Vercel (Settings → Environment Variables),
// aldri fra koden. Se README for oppsett.

const env = () => ({
  url: process.env.SUPABASE_URL || "https://dkmdgrfvzdgnzylhqcko.supabase.co",
  service: process.env.SUPABASE_SERVICE_ROLE_KEY,
  resend: process.env.RESEND_API_KEY,
  from: process.env.FROM_EMAIL || "Bursdagstracker <noreply@shahiftah.me>",
});
export const resendKey = () => env().resend;
export const fromEmail = () => env().from;

export function missingConfig() {
  const e = env(), missing = [];
  if (!e.service) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  if (!e.resend) missing.push("RESEND_API_KEY");
  return missing;
}

// Henter personer med servernøkkelen. Den fungerer også når Row Level Security er slått på.
export async function fetchPeople(query = "select=*") {
  const { url, service } = env();
  const r = await fetch(`${url}/rest/v1/people?${query}`, {
    // Nye nøkler (sb_secret_…) er ikke JWT-er og skal bare stå i «apikey».
    // Gamle service_role-nøkler (eyJ…) trenger også «Authorization».
    headers: service.startsWith("sb_") ? { apikey: service } : { apikey: service, Authorization: `Bearer ${service}` },
  });
  if (!r.ok) throw new Error(`Supabase svarte ${r.status}`);
  return r.json();
}

// Gjør tekst trygg å sette inn i HTML-e-post.
export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
