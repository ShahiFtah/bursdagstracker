// Utseendet på nyttårshilsenen. Brukes både av serveren som sender e-posten og av
// forhåndsvisningen i appen, så det du ser er det samme som blir sendt.

export const COLORS = {
  blaa: { label: "Blå", value: "#1D4ED8" },
  natt: { label: "Nattsvart", value: "#111827" },
  gronn: { label: "Grønn", value: "#047857" },
  rod: { label: "Rød", value: "#B91C1C" },
  lilla: { label: "Lilla", value: "#6D28D9" },
};
// Bare skrifter som finnes på de fleste telefoner og PC-er. Andre skrifter vises ofte ikke i e-post.
export const FONTS = {
  moderne: { label: "Moderne", value: "'Helvetica Neue',Arial,sans-serif" },
  klassisk: { label: "Klassisk", value: "Georgia,'Times New Roman',serif" },
  rund: { label: "Rund", value: "'Trebuchet MS',Verdana,sans-serif" },
};
export const SIZES = {
  liten: { label: "Liten", value: 14 },
  vanlig: { label: "Vanlig", value: 16 },
  stor: { label: "Stor", value: 20 },
};
export const ALIGNS = {
  left: { label: "Venstre", value: "left" },
  center: { label: "Midtstilt", value: "center" },
};
export const DEFAULT_STYLE = { heading: "Godt nytt år!", emoji: "🎆", color: "blaa", font: "moderne", size: "vanlig", align: "left" };

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const oneLine = (s, max) => String(s ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);
// Ukjente valg blir til standardvalget, så ingen kan sende inn egen kode.
const pick = (list, key, fallback) => (Object.hasOwn(list, String(key)) ? list[key] : list[fallback]).value;

// **fet** og __kursiv__. Teksten gjøres trygg først.
const format = (s) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
  .replace(/__(.+?)__/g, "<em>$1</em>")
  .replace(/\r?\n/g, "<br>");

export function newYearEmail({ name, message, style }) {
  const s = { ...DEFAULT_STYLE, ...(style && typeof style === "object" ? style : {}) };
  const color = pick(COLORS, s.color, DEFAULT_STYLE.color);
  const font = pick(FONTS, s.font, DEFAULT_STYLE.font);
  const size = pick(SIZES, s.size, DEFAULT_STYLE.size);
  const align = pick(ALIGNS, s.align, DEFAULT_STYLE.align);
  const heading = oneLine(s.heading, 60) || DEFAULT_STYLE.heading;
  const emoji = oneLine(s.emoji, 16);

  return {
    subject: `${emoji ? `${emoji} ` : ""}Godt nytt år, ${oneLine(name, 120)}!`,
    html: `<!DOCTYPE html>
<html lang="no">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#F4F5F7;font-family:${font};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F5F7;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;">
        <tr><td style="background:${color};padding:36px 32px;text-align:center;">
          ${emoji ? `<div style="font-size:48px;line-height:1.2;margin-bottom:12px;">${esc(emoji)}</div>` : ""}
          <h1 style="margin:0;color:#ffffff;font-family:${font};font-size:26px;line-height:1.3;font-weight:700;">${esc(heading)}</h1>
        </td></tr>
        <tr><td style="padding:32px;text-align:${align};font-family:${font};font-size:${size}px;line-height:1.7;color:#1F2933;">
          <p style="margin:0 0 16px;">Hei <strong>${esc(name)}</strong>! 👋</p>
          <p style="margin:0;">${format(message)}</p>
        </td></tr>
        <tr><td style="background:#F4F5F7;padding:20px 32px;text-align:center;border-top:1px solid #E4E7EB;">
          <p style="margin:0;font-family:${font};font-size:12px;color:#52606D;">Sendt via Bursdagstracker</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  };
}
