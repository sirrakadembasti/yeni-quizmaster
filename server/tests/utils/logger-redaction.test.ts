import { beforeEach, expect, it, vi } from 'vitest';
import express from 'express';
import pinoHttp from 'pino-http';
import request from 'supertest';

// Geliştirme günlük akışını bellekte tut; üretimle aynı pino seçenekleri geçerlidir.
const lines = vi.hoisted(() => [] as string[]);
vi.mock('pino-pretty', () => ({ default: () => ({ write: (line: string) => { lines.push(line); } }) }));

import { logger } from '../../utils/logger';

beforeEach(() => { lines.length = 0; });

it('istek günlüğüne çerez, CSRF anahtarı ve yetki başlığı yazmaz', async () => {
  const app = express();
  app.use(pinoHttp({ logger }));
  app.get('/ornek', (_req, res) => { res.setHeader('Set-Cookie', 'quizmaster.sid=gizli-yeni'); res.json({ ok: true }); });
  await request(app).get('/ornek?sayfa=2')
    .set('User-Agent', 'test-tarayici').set('Cookie', 'quizmaster.sid=gizli-oturum').set('x-csrf-token', 'gizli-csrf').set('Authorization', 'Bearer gizli-yetki');
  const output = lines.join('');
  expect(output).toContain('/ornek?sayfa=2');
  expect(output).toContain('test-tarayici');
  expect(output).not.toContain('gizli-');
});

it('parola sıfırlama bağlantısındaki tek kullanımlık anahtarı yazmaz', async () => {
  const app = express();
  app.use(pinoHttp({ logger }));
  app.get('/reset-password', (_req, res) => { res.json({ ok: true }); });
  await request(app).get('/reset-password?dil=tr&token=gizli-anahtar')
    .set('Referer', 'http://127.0.0.1/reset-password?token=gizli-anahtar');
  const output = lines.join('');
  expect(output).toContain('/reset-password?dil=tr');
  expect(output).not.toContain('gizli-anahtar');
});
