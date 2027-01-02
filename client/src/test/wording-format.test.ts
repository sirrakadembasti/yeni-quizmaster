import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';

const root = resolve(__dirname, '../../..');
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'test' ? [] : files(join(dir, e.name))) : /(?<!\.test)\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []);
}
const lines = [...files(join(root, 'client/src')), ...files(join(root, 'server/api-routes'))].flatMap(file =>
  readFileSync(file, 'utf8').split('\n').map((text, i) => ({ at: `${file.slice(root.length + 1)}:${i + 1}`, text: text.trim().replace(/\b(width|height|left): `[^`]*`/g, '') })))
  .filter(({ text }) => !/logger\.|^(\/\/|\/?\*|\{\/\*|import )/.test(text));
const hits = (...patterns: RegExp[]) => lines.filter(({ text }) => patterns.some(p => p.test(text))).map(({ at, text }) => `${at} ${text.slice(0, 90)}`);

// T-5: kullanıcıya görünen metinde tek dil ve tek biçim.
it('"Dashboard" yerine "Ana Sayfa" yazar', () => {
  expect(hits(/["'`>]Dashboard(["'`\\]| y)/)).toEqual([]);
});
it('"Quiz" yerine "Sınav", marka adı olarak yalnız "QuizMaster" yazar', () => {
  expect(hits(/\bquiz(ler|lere|lerin|de|e|i)\b/i, /(^|["'`>\s])Quiz [A-ZÇĞİÖŞÜa-zçğıöşü&$]/, /\s Quiz</, /[a-zçğıöşü] Quiz</)).toEqual([]);
});
it('yüzde işareti sayıdan önce gelir', () => {
  expect(hits(/\}%(<|`|$)/)).toEqual([]);
});
it('kısa tarihlerde tek biçim (gg.aa.yyyy) kullanılır', () => {
  expect(hits(/"d{1,2} MMM yyyy"/)).toEqual([]);
});
