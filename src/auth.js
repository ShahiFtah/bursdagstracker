// src/auth.js
// Innlogging uten passord: Supabase sender en engangslenke på e-post.
// Ingen ekstra pakker – vi snakker direkte med Supabase Auth sitt REST-API.

export const SUPABASE_URL = "https://dkmdgrfvzdgnzylhqcko.supabase.co";
// Offentlig nøkkel (trygg i nettleseren når Row Level Security er på).
export const SUPABASE_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRrbWRncmZ2emRnbnp5bGhxY2tvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI5Njg3ODIsImV4cCI6MjA4ODU0NDc4Mn0.YktstZkUdegC9Xtj4VHylZFjHavoGQXVSrgsmU43Od0";

const KEY = "bt-session";
const now = () => Math.floor(Date.now() / 1000);

function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* privat modus */ } }
export function getSession() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
export function clearSession() { try { localStorage.removeItem(KEY); } catch { /* ignorer */ } }

// Når du trykker på lenken i e-posten, kommer du tilbake hit med nøkler i adressen (#access_token=…).
export function readSessionFromUrl() {
  const h = new URLSearchParams(window.location.hash.slice(1));
  const clean = () => window.history.replaceState(null, "", window.location.pathname + window.location.search);
  if (h.get("access_token")) {
    const s = {
      access_token: h.get("access_token"),
      refresh_token: h.get("refresh_token"),
      expires_at: now() + Number(h.get("expires_in") || 3600),
    };
    save(s); clean();
    return { session: s };
  }
  if (h.get("error_description")) {
    clean();
    return { error: h.get("error_description").replace(/\+/g, " ") };
  }
  return {};
}

export async function sendLoginLink(email) {
  const redirect = encodeURIComponent(window.location.origin);
  const res = await fetch(`${SUPABASE_URL}/auth/v1/otp?redirect_to=${redirect}`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON, "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), create_user: true }),
  });
  if (res.status === 429) throw new Error("For mange forsøk. Vent noen minutter og prøv igjen.");
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw new Error(e.msg || e.error_description || "Kunne ikke sende innloggingslenke");
  }
}

// Gir et gyldig tilgangstoken, og fornyer det automatisk når det er i ferd med å gå ut.
export async function getAccessToken() {
  const s = getSession();
  if (!s) return null;
  if (s.expires_at - 60 > now()) return s.access_token;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: s.refresh_token }),
  });
  if (!res.ok) { clearSession(); return null; }
  const d = await res.json();
  save({ access_token: d.access_token, refresh_token: d.refresh_token, expires_at: now() + Number(d.expires_in || 3600) });
  return d.access_token;
}

export async function getUser() {
  const token = await getAccessToken();
  if (!token) return null;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}` } });
  if (!res.ok) { clearSession(); return null; }
  return res.json();
}

export async function signOut() {
  const token = await getAccessToken();
  if (token) await fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: "POST", headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}` } }).catch(() => {});
  clearSession();
}

export async function authHeaders(extra = {}) {
  const token = await getAccessToken();
  if (!token) throw new Error("Du er logget ut. Last siden på nytt og logg inn.");
  return { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}`, ...extra };
}
