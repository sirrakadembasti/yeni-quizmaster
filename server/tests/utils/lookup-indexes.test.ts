import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// V-3: sık çalışan sorgular tabloyu baştan sona taramamalı. Göçler bellekteki boş bir veritabanına uygulanır.
const migrations = join(__dirname, '../../prisma/migrations');
let db: InstanceType<typeof Database>;
beforeAll(() => {
  db = new Database(':memory:');
  for (const name of readdirSync(migrations).filter(entry => /^\d/.test(entry)).sort()) {
    db.exec(readFileSync(join(migrations, name, 'migration.sql'), 'utf8'));
  }
});
afterAll(() => { db.close(); });
const plan = (sql: string) => (db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all() as Array<{ detail: string }>).map(row => row.detail).join(' | ');

describe('V-3: arama dizinleri', () => {
  it('sınavın soruları taramasız ve ayrıca sıralanmadan okunur', () => {
    const detail = plan(`SELECT * FROM "Question" WHERE "quizId" = 'x' ORDER BY "order" ASC`);
    expect(detail).toContain('Question_quizId_order_idx');
    expect(detail).not.toMatch(/SCAN|TEMP B-TREE/);
  });

  it('öğretmenin sınavları dizinle ve tarih sırasıyla okunur', () => {
    const detail = plan(`SELECT * FROM "Quiz" WHERE "createdBy" = 'x' AND "status" <> 'archived' ORDER BY "createdAt" DESC`);
    expect(detail).toContain('Quiz_createdBy_createdAt_idx');
    expect(detail).not.toMatch(/SCAN|TEMP B-TREE/);
  });

  it.each([
    ['dersin sınavları', `SELECT "id" FROM "Quiz" WHERE "categoryId" = 'x'`, 'Quiz_categoryId_idx'],
    ['öğretmenin sınıf-ders atamaları', `SELECT "id" FROM "ClassTeacherCourse" WHERE "teacherId" = 'x'`, 'ClassTeacherCourse_teacherId_idx'],
  ])('%s dizinle bulunur', (_name, sql, index) => {
    expect(plan(sql)).toContain(index);
    expect(plan(sql)).not.toContain('SCAN');
  });
});
