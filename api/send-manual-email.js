// api/send-manual-email.js
import { resendKey, fromEmail, missingConfig, fetchPeople, esc, requireAllowedUser } from "./_config.js";
import { newYearEmail } from "./_newYearEmail.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const missing = missingConfig();
  if (missing.length) {
    return res.status(500).json({ error: `Mangler miljøvariabler: ${missing.join(", ")}` });
  }

  let auth;
  try {
    auth = await requireAllowedUser(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
  } catch (e) {
    return res.status(500).json({ error: "Kunne ikke sjekke innlogging" });
  }

  const { name, message, type, style, test, scheduledAt } = req.body || {};
  // En test går alltid til den som er innlogget, uansett hva som sendes inn.
  const email = test === true ? auth.email : req.body?.email;
  const isNewYear = type === "nyttar";
  if (!name || !email || !message) {
    return res.status(400).json({ error: "Mangler navn, e-post eller melding" });
  }
  if (String(message).length > 2000 || String(name).length > 120) {
    return res.status(400).json({ error: "Meldingen er for lang" });
  }

  // Planlagt sending: Resend tar imot tidspunkter opptil 30 dager fram i tid.
  let sendAt = null;
  if (scheduledAt && test !== true) {
    sendAt = new Date(scheduledAt);
    const inMs = sendAt.getTime() - Date.now();
    if (!(inMs > 0 && inMs <= 30 * 86400000)) {
      return res.status(400).json({ error: "Tidspunktet må være fram i tid, og innen 30 dager" });
    }
  }

  // Send bare til personer som faktisk står i bursdagslisten.
  // Det hindrer at fremmede bruker endepunktet til å sende e-post til hvem som helst.
  if (test !== true) try {
    const match = await fetchPeople(`select=id&email=eq.${encodeURIComponent(String(email).trim())}&limit=1`);
    if (!Array.isArray(match) || match.length === 0) {
      return res.status(403).json({ error: "Mottakeren finnes ikke i listen" });
    }
  } catch (e) {
    return res.status(500).json({ error: "Kunne ikke sjekke mottakeren" });
  }

  try {
    const newYear = isNewYear ? newYearEmail({ name, message, style }) : null;
    const emailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail(),
        to: [String(email).trim()],
        ...(sendAt && { scheduled_at: sendAt.toISOString() }),
        subject: newYear ? newYear.subject : `En hilsen til deg, ${String(name).replace(/[\r\n]/g, " ")}!`,
        html: newYear ? newYear.html : `
          <!DOCTYPE html>
          <html lang="no">
          <head><meta charset="UTF-8"></head>
          <body style="margin:0;padding:0;background:#F4F5F7;font-family:'Helvetica Neue',Arial,sans-serif;">
            <table width="100%" cellpadding="0" cellspacing="0" style="background:#F4F5F7;padding:40px 20px;">
              <tr><td align="center">
                <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
                  <tr>
                    <td style="background:#1D4ED8;padding:36px 40px;text-align:center;">
                      <div style="font-size:48px;margin-bottom:12px;">✉️</div>
                      <h1 style="margin:0;color:#fff;font-size:26px;font-weight:700;">En hilsen til deg</h1>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:36px 40px;">
                      <p style="margin:0 0 16px;font-size:16px;color:#1F2933;">Hei <strong>${esc(name)}</strong>! 👋</p>
                      <table width="100%" cellpadding="0" cellspacing="0">
                        <tr>
                          <td style="background:#F4F5F7;border-left:4px solid #1D4ED8;border-radius:0 8px 8px 0;padding:16px 20px;">
                            <p style="margin:0;font-size:15px;color:#1F2933;line-height:1.8;white-space:pre-line;">${esc(message)}</p>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td style="background:#F4F5F7;padding:20px 40px;text-align:center;border-top:1px solid #E4E7EB;">
                      <p style="margin:0;font-size:12px;color:#9AA5B4;">Sendt via Bursdagstracker</p>
                    </td>
                  </tr>
                </table>
              </td></tr>
            </table>
          </body>
          </html>
        `,
      }),
    });

    if (!emailRes.ok) {
      const err = await emailRes.json();
      return res.status(500).json({ error: err.message || "Kunne ikke sende e-post" });
    }

    const { id } = await emailRes.json().catch(() => ({}));
    return res.status(200).json({ message: sendAt ? `E-post planlagt til ${email}` : `E-post sendt til ${email}`, id });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
