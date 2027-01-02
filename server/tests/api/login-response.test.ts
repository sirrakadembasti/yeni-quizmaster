import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import session from 'express-session';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import authRouter from '../../api-routes/auth';
import { storage } from '../../storage';

vi.mock('../../storage', () => ({ storage: { getUserByEmail: vi.fn(), createLog: vi.fn() } }));

const app = express();
app.use(express.json());
app.use(session({ secret: 'test-secret', resave: false, saveUninitialized: false }));
app.use('/auth', authRouter);

const passwordHash = bcrypt.hashSync('Password123', 10);
const user = { id: 'user-1', email: 'ogrenci@example.com', password: passwordHash, role: 'student', isActive: true };
const login = (password: string) => request(app).post('/auth/login').send({ email: user.email, password });

afterEach(() => { vi.restoreAllMocks(); });

describe('Giriş yanıtı', () => {
  it.each([
    ['kayıtlı hesap, yanlış şifre', user, 'YanlisSifre1'],
    ['kayıtsız adres', undefined, 'Password123'],
    ['pasif hesap, doğru şifre', { ...user, isActive: false }, 'Password123'],
  ])('%s: aynı yanıt ve aynı maliyette parola doğrulaması', async (_name, found, password) => {
    vi.mocked(storage.getUserByEmail).mockResolvedValue(found as any);
    const compare = vi.spyOn(bcrypt, 'compare');
    const response = await login(password);
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ message: 'Geçersiz e-posta veya şifre.' });
    expect(compare).toHaveBeenCalledTimes(1);
    expect(bcrypt.getRounds(compare.mock.calls[0][1])).toBe(bcrypt.getRounds(passwordHash));
  });

  it('etkin hesap doğru şifreyle giriş yapar', async () => {
    vi.mocked(storage.getUserByEmail).mockResolvedValue(user as any);
    const response = await login('Password123');
    expect(response.status).toBe(200);
    expect(response.body.user.id).toBe('user-1');
  });
});
