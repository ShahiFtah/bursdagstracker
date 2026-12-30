// api/cancel-email.js
// Avbryter en planlagt e-post hos Resend, før den er sendt.
import { resendKey, missingConfig, requireAllowedUser } from "./_config.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const missing = missingConfig();
  if (missing.length) return res.status(500).json({ error: `Mangler miljøvariabler: ${missing.join(", ")}` });

  try {
    const auth = await requireAllowedUser(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const id = String(req.body?.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "Ugyldig e-post-id" });

    const r = await fetch(`https://api.resend.com/emails/${id}/cancel`, {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey()}` },
    });
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      return res.status(502).json({ error: err.message || "Kunne ikke avbryte e-posten" });
    }
    return res.status(200).json({ message: "Avbrutt" });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
