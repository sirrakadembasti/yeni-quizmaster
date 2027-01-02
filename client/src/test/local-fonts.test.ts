import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Üretimdeki CSP (script-src 'self') satır içi betiği engeller; yazı tipleri dış istek olmadan kendi sunucumuzdan gelmeli.
describe("yazı tipleri", () => {
  const src = resolve(__dirname, "..");
  const html = readFileSync(resolve(src, "../index.html"), "utf8");
  const css = readFileSync(resolve(src, "index.css"), "utf8");

  it("index.html satır içi betik ve Google Fonts isteği içermez", () => {
    expect(html.match(/<script(?![^>]*\bsrc=)[^>]*>/g)).toBeNull();
    expect(html + css).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
  });

  it.each(["Inter", "Outfit"])("%s, Türkçe harflerle birlikte yerel woff2 dosyalarından yüklenir", (family) => {
    const faces = (css.match(/@font-face\s*\{[^}]*\}/g) ?? []).filter((face) => face.includes(`"${family}"`));
    expect(faces).toHaveLength(2);
    // ğ, İ, ş latin-ext aralığındadır
    expect(faces.some((face) => face.includes("U+0100-02BA"))).toBe(true);
    for (const face of faces) {
      const file = face.match(/url\("(\.\/fonts\/[^"]+\.woff2)"\)/)?.[1];
      expect(readFileSync(resolve(src, file!)).subarray(0, 4).toString()).toBe("wOF2");
    }
  });
});
