import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Sabit sekme başlığı giriş sayfasında da görünür; yöneticiye özgü olmamalı.
describe("client/index.html sekme başlığı", () => {
  const html = readFileSync(resolve(__dirname, "../../index.html"), "utf8");

  it("<title> yönetici paneline özgü değildir", () => {
    const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
    expect(title).toBe("QuizMaster");
  });

  // Arayüz Türkçe; ekran okuyucu ve tarayıcı çevirisi doğru dili kullansın.
  it("<html lang> Türkçedir", () => {
    expect(html.match(/<html[^>]*\blang="([^"]*)"/)?.[1]).toBe("tr");
  });
});

// Bağlantı paylaşım önizlemesi (Open Graph / Twitter kartı): Türkçe, QuizMaster'a özgü ve üçüncü tarafa ait varlık içermez.
describe("client/index.html paylaşım önizleme etiketleri", () => {
  const html = readFileSync(resolve(__dirname, "../../index.html"), "utf8");
  const meta = (attr: "property" | "name", key: string) =>
    html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`))?.[1];

  it("başlıklar sekme başlığıyla aynıdır, yöneticiye özgü değildir", () => {
    expect(meta("property", "og:title")).toBe("QuizMaster");
    expect(meta("name", "twitter:title")).toBe("QuizMaster");
  });

  it("açıklamalar Türkçedir ve iki etikette aynıdır", () => {
    const description = meta("property", "og:description");
    expect(description).toMatch(/sınav/i);
    expect(meta("name", "twitter:description")).toBe(description);
  });

  it("Replit'e ait site, görsel ve hesap etiketi yoktur", () => {
    expect(html).not.toMatch(/replit/i);
  });

  it("görsel olmadığından Twitter kartı büyük görselli değildir", () => {
    expect(meta("name", "twitter:card")).toBe("summary");
  });
});
