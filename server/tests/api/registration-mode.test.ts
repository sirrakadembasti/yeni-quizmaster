import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import session from 'express-session';
import request from 'supertest';

vi.mock('../../storage', () => {
  const fns: Record<string, any> = {};
  return { storage: new Proxy(fns, { get: (target, key: string | symbol) => (typeof key === 'symbol' || key === 'then' ? undefined : (target[key] ??= vi.fn())) }) };
});
vi.mock('../../utils/email', () => ({ sendRegistrationSuccessEmail: vi.fn(async () => ({ id: 'email-1' })) }));

import { storage } from '../../storage';
import authRouter from '../../api-routes/auth';
import { apiErrorHandler } from '../../middleware/error-handler';

const s = storage as any;
const KEYS = ['ALLOW_SELF_REGISTRATION', 'REGISTRATION_MODE', 'REGISTRATION_ALLOWED_DOMAINS'] as const;
const saved: Record<string, string | undefined> = {};

function app() {
  const a = express();
  a.use(express.json());
  a.use(session({ secret: 'kayit-modu-test', resave: false, saveUninitialized: false }));
  a.use('/api/auth', authRouter);
  a.use(apiErrorHandler);
  return a;
}

const body = (email: string) => ({ name: 'Öğrenci Bir', email, password: 'Parola123' });

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of KEYS) { saved[key] = process.env[key]; delete process.env[key]; }
  s.getUserByEmail.mockResolvedValue(undefined);
  s.createUser.mockImplementation(async (d: any) => ({ id: 'new', createdAt: new Date(), isActive: true, ...d }));
  s.getAllUsers.mockResolvedValue([]);
  s.createLog.mockResolvedValue(undefined);
});
afterEach(() => {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe('kayıt modu: REGISTRATION_MODE', () => {
  it('closed iken register → 403 ve kullanıcı oluşturulmaz', async () => {
    process.env.REGISTRATION_MODE = 'closed';
    const res = await request(app()).post('/api/auth/register').send(body('a@example.com')).timeout(5000);
    expect(res.status).toBe(403);
    expect(s.createUser).not.toHaveBeenCalled();
  });

  it('registration-info closed iken enabled:false döner', async () => {
    process.env.REGISTRATION_MODE = 'closed';
    expect((await request(app()).get('/api/auth/registration-info').timeout(5000)).body).toEqual({ enabled: false });
  });
});

describe('kayıt modu: REGISTRATION_ALLOWED_DOMAINS', () => {
  it('listede olmayan alan adı → 403 ve kullanıcı oluşturulmaz', async () => {
    process.env.REGISTRATION_ALLOWED_DOMAINS = 'okul.k12.tr';
    const res = await request(app()).post('/api/auth/register').send(body('a@example.com')).timeout(5000);
    expect(res.status).toBe(403);
    expect(res.body.message).toContain('okul.k12.tr');
    expect(s.createUser).not.toHaveBeenCalled();
  });

  it('listedeki alan adı kayıt olabilir', async () => {
    process.env.REGISTRATION_ALLOWED_DOMAINS = 'okul.k12.tr';
    const res = await request(app()).post('/api/auth/register').send(body('ali@okul.k12.tr')).timeout(5000);
    expect(res.status).toBe(200);
    expect(s.createUser).toHaveBeenCalled();
  });

  it('kısıt tanımsızken herkes kayıt olabilir (mevcut davranış)', async () => {
    const res = await request(app()).post('/api/auth/register').send(body('a@example.com')).timeout(5000);
    expect(res.status).toBe(200);
  });
});

describe('kayıt modu: REGISTRATION_MODE=approval', () => {
  beforeEach(() => {
    process.env.REGISTRATION_MODE = 'approval';
    s.getAllUsers.mockResolvedValue([{ id: 'adm', role: 'admin' }]);
    s.createNotification.mockImplementation(async (n: any) => ({ id: 'n1', ...n }));
  });

  it('hesap pasif oluşturulur; oturum açılmaz, günlük ve e-posta yazılmaz', async () => {
    const res = await request(app()).post('/api/auth/register').send(body('ali@example.com')).timeout(5000);
    expect(res.status).toBe(202);
    expect(res.body.pending).toBe(true);
    expect(res.body).not.toHaveProperty('user');
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(s.createUser).toHaveBeenCalledWith(expect.objectContaining({ role: 'student', isActive: false }));
    expect(s.createLog).not.toHaveBeenCalled();
  });

  it('yöneticiye onay bekleyen kayıt bildirimi gider', async () => {
    await request(app()).post('/api/auth/register').send(body('ali@example.com')).timeout(5000);
    expect(s.createNotification).toHaveBeenCalledWith(expect.objectContaining({ userId: 'adm', type: 'registration' }));
    expect(s.createNotification.mock.calls[0][0].message).toContain('onay');
  });

  it('alan adı kısıtı onaylı modda da uygulanır', async () => {
    process.env.REGISTRATION_ALLOWED_DOMAINS = 'okul.k12.tr';
    const res = await request(app()).post('/api/auth/register').send(body('ali@example.com')).timeout(5000);
    expect(res.status).toBe(403);
    expect(s.createUser).not.toHaveBeenCalled();
  });

  it('registration-info onay gerektiğini bildirir', async () => {
    expect((await request(app()).get('/api/auth/registration-info').timeout(5000)).body).toEqual({ enabled: true, approvalRequired: true });
  });
});
