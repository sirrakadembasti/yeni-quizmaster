import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { storage, closeStorage } from '../../storage';
import classRouter from '../../api-routes/class';
import { secureJsonReplacer } from '../../utils/json-security';

vi.mock('../../socket', () => ({ disconnectUserSockets: vi.fn() }));

// Vitest yapılandırması göçleri uygulanmış, tek kullanımlık bir veritabanı sağlar.
const base = { password: 'test-hash' };
let admin: any, teacher: any, colleague: any, student: any, classmate: any, cls: any;

function appFor(user: any) {
  const app = express();
  app.set('json replacer', secureJsonReplacer);
  app.use((req, _res, next) => {
    (req as any).session = { userId: user.id, sessionVersion: 0, destroy: () => undefined };
    next();
  });
  app.use('/api/classes', classRouter);
  return app;
}
const get = (user: any, path: string) => request(appFor(user)).get(`/api/classes${path}`);

const contact = (name: string) => ({
  name, email: `${name}@test.invalid`, phoneNumber: `tel-${name}`, address: `adres-${name}`,
});

beforeAll(async () => {
  admin = await storage.createUser({ ...base, ...contact('yonetici'), role: 'admin' });
  teacher = await storage.createUser({ ...base, ...contact('sorumlu'), role: 'teacher' });
  colleague = await storage.createUser({ ...base, ...contact('brans'), role: 'teacher' });
  cls = await storage.createClass({ name: 'Alan Testi 9-A', classTeacherId: teacher.id });
  await storage.assignTeacherToClass(colleague.id, cls.id);
  const course = await storage.createCategory({ name: 'Alan Testi Dersi' });
  await storage.assignTeacherToClassWithCourse(cls.id, colleague.id, course.id);
  student = await storage.createUser({ ...base, ...contact('ogrenci'), role: 'student', classId: cls.id });
  classmate = await storage.createUser({ ...base, ...contact('arkadas'), role: 'student', classId: cls.id });
});
afterAll(async () => { await closeStorage(); });

describe('sınıf yanıtlarında kişisel alanlar', () => {
  it.each([['liste', () => ''], ['ayrıntı', () => `/${cls.id}`], ['öğrenci listesi', () => `/${cls.id}/students`]])(
    'öğrenci %s yanıtında başkasının iletişim bilgisini görmez', async (_name, path) => {
      const res = await get(student, path());
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toMatch(/@test\.invalid|tel-|adres-/);
    });

  it('öğrenci sınıfının adını, öğretmenini ve arkadaşlarının adını görür', async () => {
    const res = await get(student, `/${cls.id}`);
    expect(res.body.class).toMatchObject({ id: cls.id, name: 'Alan Testi 9-A', classTeacher: { id: teacher.id, name: 'sorumlu' } });
    expect(res.body.students).toHaveLength(2);
    for (const row of res.body.students) expect(Object.keys(row).sort()).toEqual(['id', 'name']);
  });

  it('öğretmen meslektaşının telefon ve adresini görmez, e-postasını görür', async () => {
    for (const path of ['', `/${cls.id}`]) {
      const res = await get(teacher, path);
      expect(res.status).toBe(200);
      const body = JSON.stringify(path ? res.body.class : res.body);
      expect(body).not.toMatch(/tel-|adres-/);
      expect(body).toContain('sorumlu@test.invalid');
    }
  });

  it('öğretmen kendi sınıfındaki öğrencinin iletişim bilgisini görmeye devam eder', async () => {
    const res = await get(teacher, `/${cls.id}/students`);
    expect(res.body.students.find((row: any) => row.id === classmate.id)).toMatchObject({ phoneNumber: 'tel-arkadas' });
  });

  it('yönetici sınıf yanıtında öğretmen adı, e-postası ve ders ataması korunur', async () => {
    const res = await get(admin, `/${cls.id}`);
    expect(res.body.class.classTeacher).toMatchObject({ id: teacher.id, name: 'sorumlu', email: 'sorumlu@test.invalid' });
    expect(res.body.class.teacherAssignments[0]).toMatchObject({ teacher: { name: 'brans' }, category: { name: 'Alan Testi Dersi' } });
  });
});
