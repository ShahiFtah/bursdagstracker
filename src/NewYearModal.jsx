import { useState } from "react";
import { authHeaders } from "./auth.js";
import { newYear, loadSent, markSent } from "./newYearStatus.js";

// Pause mellom hver e-post, så vi holder oss under fartsgrensen til Resend.
const PAUSE_MS = 700;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const fmtTime = (iso) => new Date(iso).toLocaleString("nb-NO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const BADGE = {
  sent: { background: "#ECFDF5", color: "#065F46" },
  busy: { background: "#EFF6FF", color: "#1D4ED8" },
  failed: { background: "#FEF2F2", color: "#B91C1C" },
  none: { background: "#F4F5F7", color: "#52606D" },
};

export default function NewYearModal({ people, onClose }) {
  const [message, setMessage] = useState(
    `Godt nytt år! 🎆\n\nTusen takk for året som har gått. Jeg håper ${newYear()} blir et år fylt med god helse, glede og mange fine øyeblikk.\n\nBeste hilsen\nShahi`
  );
  const [sent, setSent] = useState(loadSent); // id -> tidspunkt
  const [selected, setSelected] = useState(() => new Set(people.filter((p) => !sent[p.id]).map((p) => p.id)));
  const [current, setCurrent] = useState(null); // id som sendes nå
  const [failed, setFailed] = useState({}); // id -> feilmelding
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  // De som allerede har fått e-posten, kan ikke velges på nytt.
  const unsent = people.filter((p) => !sent[p.id]);
  const recipients = unsent.filter((p) => selected.has(p.id));
  const sentCount = people.length - unsent.length;
  const failedCount = unsent.filter((p) => failed[p.id]).length;
  const allSelected = unsent.length > 0 && recipients.length === unsent.length;
  const toggleAll = () => setSelected(new Set(allSelected ? [] : unsent.map((p) => p.id)));
  const badge = (p) => {
    if (sent[p.id]) return ["sent", `✓ Sendt ${fmtTime(sent[p.id])}`];
    if (current === p.id) return ["busy", "Sender…"];
    if (failed[p.id]) return ["failed", "✕ Feilet"];
    return ["none", "Ikke sendt"];
  };
  const close = () => { if (!sending) onClose(); };

  const toggle = (id) => setSelected((old) => {
    const next = new Set(old);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const sendAll = async () => {
    if (!message.trim()) { setError("Skriv en melding før du sender"); return; }
    if (!window.confirm(`Sende nyttårshilsen til ${recipients.length} person(er)?`)) return;
    setSending(true); setError("");
    setFailed({});
    for (const [i, person] of recipients.entries()) {
      if (i > 0) await wait(PAUSE_MS);
      setCurrent(person.id);
      try {
        const res = await fetch("/api/send-manual-email", {
          method: "POST",
          headers: await authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ name: person.name, email: person.email, message: message.trim(), type: "nyttar" }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Kunne ikke sende");
        }
        const at = markSent(person.id);
        setSent((s) => ({ ...s, [person.id]: at }));
      } catch (err) {
        setFailed((f) => ({ ...f, [person.id]: err.message || "Kunne ikke sende" }));
      }
    }
    setCurrent(null);
    setSending(false);
  };

  return (
    <div className="bt-overlay" role="dialog" aria-modal="true" aria-labelledby="ny-heading"
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="bt-modal" style={{ fontFamily: "'Outfit', sans-serif", maxHeight: "calc(100vh - 40px)", overflowY: "auto" }}>
        <h2 className="bt-modal-title" id="ny-heading">Send nyttårshilsen 🎆</h2>
        <p className="bt-modal-sub">Alle får hver sin e-post, som starter med «Hei» og navnet deres.</p>

        <fieldset style={{ border: "none", marginBottom: 16, minWidth: 0 }} disabled={sending}>
          <legend className="bt-label">Mottakere ({recipients.length} valgt)</legend>
          <div style={{ border: "1px solid #E4E7EB", borderRadius: 9, overflow: "hidden" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", fontSize: 13, fontWeight: 600, background: "#F4F5F7", borderBottom: "1px solid #E4E7EB" }}>
              <input type="checkbox" checked={allSelected} disabled={unsent.length === 0} onChange={toggleAll} /> Velg alle
            </label>
            <div style={{ maxHeight: 240, overflowY: "auto" }}>
              {people.map((p) => {
                const [kind, text] = badge(p);
                return (
                  <label key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 14px", borderBottom: "1px solid #F4F5F7" }}>
                    <input type="checkbox" checked={!sent[p.id] && selected.has(p.id)} disabled={!!sent[p.id]} onChange={() => toggle(p.id)} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>{p.name}</span>
                      <span style={{ display: "block", fontSize: 12, color: "#52606D", overflowWrap: "anywhere" }}>{p.email}</span>
                      {failed[p.id] && !sent[p.id] && <span style={{ display: "block", fontSize: 12, color: "#B91C1C" }}>{failed[p.id]}</span>}
                    </span>
                    <span style={{ ...BADGE[kind], fontSize: 11, fontWeight: 600, padding: "3px 9px", borderRadius: 20, maxWidth: 110, textAlign: "center" }}>{text}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </fieldset>

        <div className="bt-field">
          <label className="bt-label" htmlFor="ny-message">Din melding</label>
          <textarea id="ny-message" className="bt-textarea" rows={7} maxLength={1000} disabled={sending}
            value={message} onChange={(e) => { setMessage(e.target.value); setError(""); }} />
          <div className="bt-char-count">{message.length}/1000</div>
        </div>

        <div role="status" aria-live="polite">
          {!sending && (sentCount > 0 || failedCount > 0) && (
            <div style={{ ...BADGE[failedCount ? "failed" : "sent"], borderRadius: 9, padding: "10px 14px", fontSize: 13, fontWeight: 600 }}>
              {failedCount
                ? `Sendt til ${sentCount} av ${people.length}. ${failedCount} feilet – trykk send for å prøve på nytt.`
                : `✓ Sendt til ${sentCount} av ${people.length}${unsent.length ? `. ${unsent.length} har ikke fått hilsenen.` : ". Alle har fått hilsenen!"}`}
            </div>
          )}
        </div>
        {error && <span className="bt-error" role="alert">{error}</span>}

        <div className="bt-modal-actions">
          <button className="bt-btn-ghost" onClick={close} disabled={sending}>{sentCount > 0 ? "Lukk" : "Avbryt"}</button>
          <button className="bt-btn-submit" onClick={sendAll} disabled={sending || recipients.length === 0}>
            {sending ? "Sender…" : unsent.length === 0 ? "Ferdig ✓" : `Send til ${recipients.length}`}
          </button>
        </div>
      </div>
    </div>
  );
}
