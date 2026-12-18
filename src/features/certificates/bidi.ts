// Minimal bidi for one-line RTL labels drawn as glyph paths (certificate PDF).
// Strong Arabic and strong LTR (Latin letters, digits) runs are kept; neutrals (spaces, punctuation) join the
// surrounding direction: LTR only when both neighbours are LTR, otherwise RTL. Runs come back in visual order
// (left → right) for an RTL paragraph. fontkit shapes and orders the glyphs inside an Arabic run itself.

const AR = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LTR = /[A-Za-z0-9\u0660-\u0669\u06F0-\u06F9]/;

// Paired punctuation is mirrored inside RTL runs (Unicode Bidi_Mirrored), as browsers do.
const MIRROR: Record<string, string> = { "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "«": "»", "»": "«", "<": ">", ">": "<" };

export type Run = { text: string; rtl: boolean };

export function visualRuns(text: string): Run[] {
  const chars = Array.from(text);
  const cls = chars.map((c) => (AR.test(c) ? "R" : LTR.test(c) ? "L" : "N"));
  const resolved = cls.map((c, i) => {
    if (c !== "N") return c;
    let prev = "R";
    for (let j = i - 1; j >= 0; j--) if (cls[j] !== "N") { prev = cls[j]; break; }
    let next = "R";
    for (let j = i + 1; j < cls.length; j++) if (cls[j] !== "N") { next = cls[j]; break; }
    return prev === "L" && next === "L" ? "L" : "R";
  });
  const runs: Run[] = [];
  chars.forEach((ch, i) => {
    let c = ch;
    const rtl = resolved[i] === "R";
    if (rtl && MIRROR[c]) c = MIRROR[c];
    const last = runs[runs.length - 1];
    if (last && last.rtl === rtl) last.text += c;
    else runs.push({ text: c, rtl });
  });
  // fontkit reverses Arabic runs itself; an RTL run of punctuation only is not Arabic script, so reverse it here.
  for (const r of runs) if (r.rtl && !AR.test(r.text)) r.text = Array.from(r.text).reverse().join("");
  return runs.reverse();
}
