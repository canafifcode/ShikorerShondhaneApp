// Phone numbers, stored in international (E.164) form, e.g. +8801712345678.

/** Spaces, dashes, dots and brackets are ignored; "00" means "+"; Bangla digits (০–৯) count as 0–9. */
export function normalizePhone(input: string): string | null {
  let s = input
    .trim()
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/[\s\-().]/g, "");
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  // Bangladeshi numbers as people usually write them: 01712345678 or 8801712345678.
  if (/^01[3-9]\d{8}$/.test(s)) s = `+88${s}`;
  else if (/^8801[3-9]\d{8}$/.test(s)) s = `+${s}`;
  if (!/^\+[1-9]\d{7,14}$/.test(s)) return null;
  // A Bangladeshi number must be a real mobile or landline length.
  if (s.startsWith("+880") && !/^\+880\d{9,10}$/.test(s)) return null;
  return s;
}

/** +8801712345678 → "+880 1712-345678"; other countries are shown as stored. */
export function formatPhone(phone: string | null | undefined) {
  if (!phone) return null;
  const bd = /^\+880(1\d{3})(\d{6})$/.exec(phone);
  return bd ? `+880 ${bd[1]}-${bd[2]}` : phone;
}

