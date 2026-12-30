import { useState, useRef, useEffect } from "react";
import { authHeaders } from "./auth.js";
import { newYear, loadSent, markSent, loadDraft, saveDraft } from "./newYearStatus.js";
import { newYearEmail, COLORS, FONTS, SIZES, ALIGNS, DEFAULT_STYLE } from "../api/_newYearEmail.js";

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

async function sendEmail(body) {
  const res = await fetch("/api/send-manual-email", {
    method: "POST",
    headers: await authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ ...body, type: "nyttar" }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Kunne ikke sende");
  }
}

function Choice({ legend, options, value, onChange }) {
  return (
    <fieldset className="ny-choice">
      <legend className="bt-label">{legend}</legend>
      {Object.entries(options).map(([id, o]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>
          {legend === "Farge" && <span className="ny-dot" style={{ background: o.value }} aria-hidden="true" />}
          {o.label}
        </button>
      ))}
    </fieldset>
  );
}

const nyCss = `
  .ny-grid { display: grid; gap: 24px; }
  .ny-grid > * { min-width: 0; }
  .ny-choice { border: none; margin-bottom: 14px; min-width: 0; }
  .ny-choice button, .ny-tool { display: inline-flex; align-items: center; gap: 7px; min-height: 36px; padding: 6px 12px; margin: 0 6px 6px 0; border: 1px solid #CBD2D9; border-radius: 9px; background: #fff; color: #1F2933; font: inherit; font-size: 13px; cursor: pointer; }
  .ny-choice button[aria-pressed="true"] { border-color: #1D4ED8; background: #EFF6FF; color: #1D4ED8; font-weight: 600; box-shadow: inset 0 0 0 1px #1D4ED8; }
  .ny-choice button:focus-visible, .ny-tool:focus-visible { outline: 3px solid #93C5FD; outline-offset: 2px; }
  .ny-choice:disabled button, .ny-tool:disabled { opacity: .6; cursor: not-allowed; }
  .ny-dot { width: 14px; height: 14px; border-radius: 50%; }
  .ny-preview { border: 1px solid #CBD2D9; border-radius: 12px; overflow: hidden; }
  .ny-subject { padding: 10px 14px; font-size: 13px; border-bottom: 1px solid #E4E7EB; overflow-wrap: anywhere; }
  .ny-preview iframe { display: block; width: 100%; height: 480px; border: 0; }
  @media (min-width: 820px) { .ny-grid { grid-template-columns: 1fr 1fr; } .ny-side { position: sticky; top: 0; align-self: start; } }
`;

export default function NewYearModal({ people, user, onClose }) {
  const [message, setMessage] = useState(() => loadDraft().message ??
    `Godt nytt år! 🎆\n\nTusen takk for året som har gått. Jeg håper ${newYear()} blir et år fylt med god helse, glede og mange fine øyeblikk.\n\nBeste hilsen\nShahi`
  );
  const [style, setStyle] = useState(() => ({ ...DEFAULT_STYLE, ...loadDraft().style }));
  const change = (field) => (value) => setStyle((s) => ({ ...s, [field]: value }));
  const textRef = useRef(null);
  const [testStatus, setTestStatus] = useState({ kind: "", text: "" });
  const [testing, setTesting] = useState(false);
  useEffect(() => saveDraft({ message, style }), [message, style]);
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
  const preview = newYearEmail({ name: (recipients[0] || people[0])?.name || "Ola", message: message.trim(), style });

  // Setter ** eller __ rundt teksten som er markert.
  const wrap = (mark) => {
    const el = textRef.current;
    const { selectionStart: a, selectionEnd: b } = el;
    const text = message.slice(a, b);
    if (!text.trim() || text.includes("\n")) { setError("Marker noen ord på én linje først, og trykk så på knappen"); return; }
    const next = message.slice(0, a) + mark + text + mark + message.slice(b);
    if (next.length > 1000) { setError("Meldingen er for lang"); return; }
    setError("");
    setMessage(next);
    el.focus();
  };

  const sendTest = async () => {
    if (!message.trim()) { setError("Skriv en melding før du sender"); return; }
    setTesting(true); setTestStatus({ kind: "", text: "" });
    try {
      const me = people.find((p) => p.email.toLowerCase() === user?.email?.toLowerCase());
      await sendEmail({ name: me?.name || "du", message: message.trim(), style, test: true });
      setTestStatus({ kind: "sent", text: `✓ Test sendt til ${user?.email}` });
    } catch (err) {
      setTestStatus({ kind: "failed", text: `Testen ble ikke sendt: ${err.message}` });
    }
    setTesting(false);
  };

  const close = () => { if (!sending && !testing) onClose(); };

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
        await sendEmail({ name: person.name, email: person.email, message: message.trim(), style });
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
      <div className="bt-modal" style={{ fontFamily: "'Outfit', sans-serif", maxWidth: 940, maxHeight: "calc(100vh - 40px)", overflowY: "auto" }}>
        <style>{nyCss}</style>
        <h2 className="bt-modal-title" id="ny-heading">Send nyttårshilsen 🎆</h2>
        <p className="bt-modal-sub">Alle får hver sin e-post, som starter med «Hei» og navnet deres.</p>

        <div className="ny-grid">
        <div>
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
          <div>
            <button type="button" className="ny-tool" disabled={sending} onClick={() => wrap("**")}><strong>Fet</strong></button>
            <button type="button" className="ny-tool" disabled={sending} onClick={() => wrap("__")}><em>Kursiv</em></button>
          </div>
          <textarea id="ny-message" ref={textRef} className="bt-textarea" rows={7} maxLength={1000} disabled={sending}
            value={message} onChange={(e) => { setMessage(e.target.value); setError(""); }} />
          <div className="bt-char-count">{message.length}/1000</div>
        </div>

        <fieldset style={{ border: "none", minWidth: 0 }} disabled={sending}>
          <div className="bt-field">
            <label className="bt-label" htmlFor="ny-title">Overskrift</label>
            <input id="ny-title" className="bt-input" maxLength={60} value={style.heading} onChange={(e) => change("heading")(e.target.value)} />
          </div>
          <div className="bt-field">
            <label className="bt-label" htmlFor="ny-emoji">Emoji øverst</label>
            <input id="ny-emoji" className="bt-input" maxLength={16} value={style.emoji} onChange={(e) => change("emoji")(e.target.value)} />
          </div>
          <Choice legend="Farge" options={COLORS} value={style.color} onChange={change("color")} />
          <Choice legend="Skrift" options={FONTS} value={style.font} onChange={change("font")} />
          <Choice legend="Tekststørrelse" options={SIZES} value={style.size} onChange={change("size")} />
          <Choice legend="Plassering" options={ALIGNS} value={style.align} onChange={change("align")} />
        </fieldset>
        </div>

        <div className="ny-side">
          <div className="bt-label">Slik blir e-posten</div>
          <div className="ny-preview">
            <div className="ny-subject"><strong>Emne:</strong> {preview.subject}</div>
            <iframe title="Forhåndsvisning av e-posten" sandbox="" srcDoc={preview.html} />
          </div>
          <button type="button" className="ny-tool" style={{ marginTop: 12 }} onClick={sendTest} disabled={sending || testing}>
            {testing ? "Sender test…" : "Send test til meg"}
          </button>
          <div role="status" aria-live="polite">
            {testStatus.text && <div style={{ ...BADGE[testStatus.kind], borderRadius: 9, padding: "10px 14px", fontSize: 13, overflowWrap: "anywhere" }}>{testStatus.text}</div>}
          </div>
        </div>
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
          <button className="bt-btn-submit" onClick={sendAll} disabled={sending || testing || recipients.length === 0}>
            {sending ? "Sender…" : unsent.length === 0 ? "Ferdig ✓" : `Send til ${recipients.length}`}
          </button>
        </div>
      </div>
    </div>
  );
}
