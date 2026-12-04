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
});
