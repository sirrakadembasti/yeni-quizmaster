import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { storage, closeStorage } from '../../storage';
import userRouter from '../../api-routes/user';
import { secureJsonReplacer } from '../../utils/json-security';

vi.mock('../../socket', () => ({ disconnectUserSockets: vi.fn() }));
vi.mock('../../utils/email', () => ({ sendRegistrationSuccessEmail: vi.fn(async () => ({ id: 'email-1' })) }));

// Gerçek (tek kullanımlık) veritabanı: bekleyen kayıt = isActive=false ve deactivatedAt boş öğrenci.
let admin: any, teacher: any, pending: any, deactivated: any;
const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
function appFor(user: any) {
  const app = express();
  app.set('json replacer', secureJsonReplacer);
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as any).session = { userId: user.id, sessionVersion: 0, destroy: () => undefined };
    next();
  });
  app.use('/api/users', userRouter);
  return app;
}

beforeAll(async () => {
  const base = { password: 'approval-password-hash' };
  admin = await storage.createUser({ ...base, name: 'Onay Admin', email: `admin-${suffix}@test.invalid`, role: 'admin' });
  teacher = await storage.createUser({ ...base, name: 'Onay Öğretmen', email: `teacher-${suffix}@test.invalid`, role: 'teacher' });
  pending = await storage.createUser({ ...base, name: 'Bekleyen Öğrenci', email: `pending-${suffix}@test.invalid`, role: 'student', isActive: false });
  deactivated = await storage.createUser({ ...base, name: 'Pasif Öğrenci', email: `old-${suffix}@test.invalid`, role: 'student' });
  await storage.deactivateStudent(deactivated.id);
});
afterAll(async () => { await closeStorage(); });

describe('Bekleyen kayıtlar', () => {
  it('yalnız yönetici listeler; öğretmen 403 alır', async () => {
    expect((await request(appFor(teacher)).get('/api/users/pending-registrations')).status).toBe(403);
    const res = await request(appFor(admin)).get('/api/users/pending-registrations');
    expect(res.status).toBe(200);
    const ids = res.body.users.map((u: any) => u.id);
    expect(ids).toContain(pending.id);
    expect(ids).not.toContain(deactivated.id);
    expect(res.body.users[0]).not.toHaveProperty('password');
  });

  it('bekleyen hesap normal kullanıcı listesinde görünmez', async () => {
    const res = await request(appFor(admin)).get('/api/users');
    expect(res.body.users.map((u: any) => u.id)).not.toContain(pending.id);
  });

  it('pasife alınmış öğrenci onaylanamaz ve reddedilemez (404)', async () => {
    expect((await request(appFor(admin)).post(`/api/users/pending-registrations/${deactivated.id}/approve`)).status).toBe(404);
    expect((await request(appFor(admin)).post(`/api/users/pending-registrations/${deactivated.id}/reject`)).status).toBe(404);
    expect(await storage.getUser(deactivated.id)).toBeTruthy();
  });

  it('öğretmen onaylayamaz (403)', async () => {
    expect((await request(appFor(teacher)).post(`/api/users/pending-registrations/${pending.id}/approve`)).status).toBe(403);
  });

  it('onay hesabı etkinleştirir ve listeden düşer', async () => {
    const res = await request(appFor(admin)).post(`/api/users/pending-registrations/${pending.id}/approve`);
    expect(res.status).toBe(200);
    expect((await storage.getUser(pending.id) as any).isActive).toBe(true);
    const list = await request(appFor(admin)).get('/api/users/pending-registrations');
    expect(list.body.users.map((u: any) => u.id)).not.toContain(pending.id);
    // etkin hesap bir daha onaylanamaz
    expect((await request(appFor(admin)).post(`/api/users/pending-registrations/${pending.id}/approve`)).status).toBe(404);
  });

  it('ret hesabı siler ve e-posta yeniden kullanılabilir olur', async () => {
    const other = await storage.createUser({ password: 'x', name: 'Reddedilecek', email: `rej-${suffix}@test.invalid`, role: 'student', isActive: false });
    const res = await request(appFor(admin)).post(`/api/users/pending-registrations/${other.id}/reject`);
    expect(res.status).toBe(200);
    expect(await storage.getUser(other.id)).toBeUndefined();
  });
});
