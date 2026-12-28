import { readFileSync, writeFileSync } from "node:fs";
// Regenerates src/app/dark-theme.css: node scripts/gen-dark-theme.mjs node_modules/tailwindcss/theme.css src/app/dark-theme.css /dev/null
// (the third file gets the banyan scale, which globals.css also defines for light mode).
const [themePath, outDark, outBrand] = process.argv.slice(2);
const css = readFileSync(themePath, "utf8");
const v = {}; for (const m of css.matchAll(/--color-([a-z]+)-(\d+):\s*([^;]+);/g)) (v[m[1]] ??= {})[m[2]] = m[3].trim();
// "Banyan": the logo's leaf green, deeper and calmer than Tailwind's emerald. Replaces emerald everywhere.
const banyan = {
  50: "oklch(97.6% 0.014 158)", 100: "oklch(94.6% 0.03 158)", 200: "oklch(89.2% 0.054 158)",
  300: "oklch(81.5% 0.078 159)", 400: "oklch(70.5% 0.096 160)", 500: "oklch(59.5% 0.1 161)",
  600: "oklch(50.5% 0.092 162)", 700: "oklch(42.5% 0.08 163)", 800: "oklch(36% 0.067 164)",
  900: "oklch(30.5% 0.055 165)", 950: "oklch(21% 0.038 166)",
};
v.emerald = banyan;
const mix = (a, b) => `color-mix(in oklab, ${a} 50%, ${b})`;
const neutral = (f) => ({ 50: f[950], 100: mix(f[900], f[800]), 200: f[800], 300: f[700], 400: f[500], 500: f[400], 600: mix(f[300], f[400]), 700: f[300], 800: f[200], 900: f[100], 950: f[50] });
const accent = (f) => ({ 50: mix(f[950], v.stone[950]), 100: f[900], 200: f[800], 300: f[700], 400: f[500], 500: f[400], 600: f[400], 700: f[400], 800: f[300], 900: f[200], 950: f[100] });
const fam = { stone: neutral, slate: neutral, emerald: accent, red: accent, amber: accent, sky: accent, rose: accent, violet: accent };
let dark = "", keep = "";
for (const [name, fn] of Object.entries(fam)) {
  const map = fn(v[name]);
  for (const s of Object.keys(map)) { dark += `  --color-${name}-${s}: ${map[s]};\n`; keep += `  --color-${name}-${s}: ${v[name][s]};\n`; }
}
dark += `  --color-white: ${v.stone[900]};\n`; keep += `  --color-white: #fff;\n`;
writeFileSync(outDark, `/* Generated: dark mode swaps the palette, so every page follows without dark: classes. */
[data-theme="dark"] {
  color-scheme: dark;
${dark}}

/* Parts that keep their light-mode colours in dark mode (photo viewer, overlays on photos, the admin sidebar). */
[data-theme="dark"] .keep-colors {
  color-scheme: light;
${keep}}
`);
writeFileSync(outBrand, Object.entries(banyan).map(([s, c]) => `  --color-emerald-${s}: ${c};`).join("\n") + "\n");
