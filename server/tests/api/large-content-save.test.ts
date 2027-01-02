import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import session from 'express-session';
import request from 'supertest';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

vi.mock('../../storage', () => {
  const fns: Record<string, any> = {};
  return { storage: new Proxy(fns, { get: (target, key: string | symbol) => (typeof key === 'symbol' || key === 'then' ? undefined : (target[key] ??= vi.fn())) }) };
});
vi.mock('../../middleware/archive-readonly', () => ({
  archiveContentGuard: (_req: any, _res: any, next: any) => next(),
  archiveResultGuard: (_req: any, _res: any, next: any) => next(),
}));
vi.mock('../../socket', () => ({ getIO: () => ({ to: () => ({ emit: () => undefined }) }) }));
vi.mock('../../utils/class-authorization', () => ({ canAssignClasses: vi.fn(async () => true) }));

import { storage } from '../../storage';
import { jsonBody } from '../../middleware/json-body';
import { apiErrorHandler } from '../../middleware/error-handler';
import quizRouter from '../../api-routes/quiz';
import surveyRouter from '../../api-routes/survey';

const s = storage as any;
const id = '11111111-1111-4111-8111-111111111111';
const TOO_LARGE = 'Gönderilen içerik izin verilen boyuttan büyük. Kısaltıp ya da bölüp yeniden deneyin.';

// server/index.ts sırası: önce gövde, sonra oturum ve rotalar.
function app(userId?: string) {
  const a = express();
  a.use(jsonBody);
  a.use(session({ secret: 'h4-test', resave: false, saveUninitialized: false }));
  a.use((req, _res, next) => { if (userId) req.session.userId = userId; next(); });
  a.use('/api/quizzes', quizRouter);
  a.use('/api/surveys', surveyRouter);
  a.post('/api/other', (req, res) => { res.json({ size: JSON.stringify(req.body).length }); });
  a.use(apiErrorHandler);
  return a;
}
const content = (kilobytes: number, type = 'multiple-choice') => ({
  title: 'Büyük içerik',
  questions: Array.from({ length: kilobytes }, (_, i) => ({ text: `${i} `.padEnd(900, 'ş').slice(0, 480), type, options: ['A', 'B'], correctAnswer: 'A' })),
});
const size = (body: unknown) => Buffer.byteLength(JSON.stringify(body));

beforeEach(() => {
  vi.clearAllMocks();
  s.getUser.mockImplementation(async (userId: string) => ({ id: userId, role: userId, isActive: true, sessionVersion: 0 }));
  s.saveContent.mockImplementation(async (quizId: string, settings: any, questions: any[]) => ({ quiz: { id: quizId, ...settings }, questions, created: false, published: false }));
  s.createNotifications.mockResolvedValue([]);
});

describe('H-4: büyük içerik kaydı', () => {
  it.each([['quizzes', 'multiple-choice'], ['surveys', 'single-choice']])('100 KB üstündeki %s kaydını kabul eder', async (route, type) => {
    const body = content(300, type);
    expect(size(body)).toBeGreaterThan(250 * 1024);
    const res = await request(app('teacher')).put(`/api/${route}/${id}/content`).send(body);
    expect(res.status).toBe(200);
    expect(s.saveContent.mock.calls[0][2]).toHaveLength(300);
  });

  it('1 MB üstündeki kaydı Türkçe iletiyle 413 reddeder', async () => {
    const body = content(1200);
    expect(size(body)).toBeGreaterThan(1024 * 1024);
    const res = await request(app('teacher')).put(`/api/quizzes/${id}/content`).send(body);
    expect(res.status).toBe(413);
    expect(res.body.message).toBe(TOO_LARGE);
    expect(s.saveContent).not.toHaveBeenCalled();
  });

  it.each([[undefined, 401], ['student', 403]])('yetkisiz istekte (%s) büyük gövde ayrıştırılmadan reddedilir ve bağlantı kopmaz', async (userId, status) => {
    // supertest yanıttan hemen sonra sunucuyu kapatıp gönderimi keser; gerçek sunucu gibi açık kalan bir sunucu gerekir.
    const server = app(userId).listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/quizzes/${id}/content`;
      const res = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(content(1200)) });
      expect(res.status).toBe(status);
      expect(typeof (await res.json()).message).toBe('string');
      expect(s.saveContent).not.toHaveBeenCalled();
    } finally { server.closeAllConnections(); server.close(); }
  });

  it('diğer uçlarda sınır 100 KB kalır', async () => {
    expect((await request(app('teacher')).post('/api/other').send({ a: 'x'.repeat(50_000) })).status).toBe(200);
    const res = await request(app('teacher')).post('/api/other').send({ a: 'x'.repeat(110_000) });
    expect(res.status).toBe(413);
    expect(res.body.message).toBe(TOO_LARGE);
  });
});
