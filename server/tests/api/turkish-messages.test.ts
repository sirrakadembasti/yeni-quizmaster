import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// H-5/H-6: kullanıcıya dönen iletiler eksiksiz Türkçe olmalı (bozuk kodlama, ASCII Türkçe, İngilizce yok).
const serverDir = path.resolve(__dirname, '../..');
const routesDir = path.join(serverDir, 'api-routes');
const files = [
  ...fs.readdirSync(routesDir).filter(name => name.endsWith('.ts')).map(name => path.join(routesDir, name)),
  path.join(serverDir, 'index.ts'),
];
const lines = files.flatMap(file => fs.readFileSync(file, 'utf8').split(/\r?\n/)
  .map((text, index) => ({ text, place: `${path.basename(file)}:${index + 1}` })));
const messages = lines.flatMap(({ text, place }) =>
  [...text.matchAll(/\bmessage: ?(["'`])(.+?)\1/g)].map(match => ({ place, message: match[2] })));

const ASCII_TURKISH = /\b(ac|bagl|bolum|cevrim|cikar|cozum|degis|duzen|eris|gecer|gecmis|gonder|goruntu|guncel|icer|icin|kayit|kullanici|ogren|ogret|olustur|ozet|sifre|sinav|sinif|suresi|tarih araligi|yalniz|yanit|yayim|yayin|yukle)/i;
const ENGLISH = /\b(failed|too many|please|unauthorized|forbidden|not found|invalid|server error)\b/i;

describe('istemciye dönen iletiler', () => {
  it('iletileri bulur', () => { expect(messages.length).toBeGreaterThan(100); });

  it('bozuk karakter içermez', () => {
    const broken = lines.filter(({ text }) => /\uFFFD/.test(text) || (/["'`]|\/\//.test(text) && /\p{L}\?\p{L}+\?|\p{L}\?\?\p{L}|S\?n/u.test(text)));
    expect(broken.map(({ place }) => place)).toEqual([]);
  });

  it('Türkçe karaktersiz yazılmaz', () => {
    expect(messages.filter(({ message }) => ASCII_TURKISH.test(message.replace(/\bdemo-[a-z]+/g, ''))).map(({ place, message }) => `${place} ${message}`)).toEqual([]);
  });

  it('İngilizce değildir', () => {
    expect(messages.filter(({ message }) => ENGLISH.test(message)).map(({ place, message }) => `${place} ${message}`)).toEqual([]);
  });
});
