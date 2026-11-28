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

// Sjekker innloggingen til den som kaller, og at e-posten står i «allowed_emails».
// Finnes ikke tabellen ennå (før databasen er låst), holder det å være innlogget.
export async function requireAllowedUser(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || "");
  if (!m) return { ok: false, status: 401, error: "Du må være logget inn" };
  const { url, service } = env();
  const u = await fetch(`${url}/auth/v1/user`, { headers: { apikey: service, Authorization: `Bearer ${m[1]}` } });
  if (!u.ok) return { ok: false, status: 401, error: "Innloggingen er utløpt. Logg inn på nytt." };
  const user = await u.json();
  const email = String(user.email || "").toLowerCase();
  const headers = service.startsWith("sb_") ? { apikey: service } : { apikey: service, Authorization: `Bearer ${service}` };
  const a = await fetch(`${url}/rest/v1/allowed_emails?select=email&email=ilike.${encodeURIComponent(email)}&limit=1`, { headers });
  if (a.status === 404) return { ok: true, email }; // tabellen er ikke laget ennå
  if (!a.ok) {
    const body = await a.json().catch(() => ({}));
    if (body.code === "PGRST205" || body.code === "42P01") return { ok: true, email };
    return { ok: false, status: 500, error: "Kunne ikke sjekke tilgang" };
  }
  const rows = await a.json();
  return rows.length ? { ok: true, email } : { ok: false, status: 403, error: "E-posten din har ikke tilgang" };
}
