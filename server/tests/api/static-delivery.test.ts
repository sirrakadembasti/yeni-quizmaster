import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';

const root = vi.hoisted(() => ({ dir: '' }));
vi.mock('../../utils/project-paths', () => ({ getProjectRoot: () => root.dir }));

import { serveStatic } from '../../static';

const IMMUTABLE = 'public, max-age=31536000, immutable';
const js = `console.log("${'şğı'.repeat(2000)}");`;

beforeAll(() => {
  root.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quizmaster-static-'));
  const dist = path.join(root.dir, 'client/dist');
  fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(dist, 'index.html'), '<html><head></head><body>kabuk</body></html>');
  fs.writeFileSync(path.join(dist, 'sw.js'), '/* sw */');
  fs.writeFileSync(path.join(dist, 'assets/app-AbC123.js'), js);
  fs.writeFileSync(path.join(dist, 'assets/app-AbC123.css'), 'a{color:red}'.repeat(500));
  fs.writeFileSync(path.join(dist, 'assets/font-AbC123.woff2'), Buffer.alloc(3000, 7));
  fs.writeFileSync(path.join(root.dir, 'gizli.js'), 'gizli');
});
afterAll(() => fs.rmSync(root.dir, { recursive: true, force: true }));

function app(basePath = '/') {
  const a = express();
  a.use((_req, res, next) => { res.vary('Origin'); next(); });
  serveStatic(a, basePath);
  return a;
}
const raw = (res: any, done: any) => { const parts: Buffer[] = []; res.on('data', (c: Buffer) => parts.push(c)); res.on('end', () => done(null, Buffer.concat(parts))); };

describe.each(['/', '/demo'])('V-4: statik dosya sunumu (%s)', basePath => {
  const url = (p: string) => (basePath === '/' ? p : basePath + p);

  it('JS ve CSS gzip ile, kalıcı önbellekle gider', async () => {
    const a = app(basePath);
    for (let i = 0; i < 2; i++) {
      const res = await request(a).get(url('/assets/app-AbC123.js')).set('Accept-Encoding', 'gzip, deflate, br');
      expect(res.status).toBe(200);
      expect(res.headers['content-encoding']).toBe('gzip');
      expect(Number(res.headers['content-length'])).toBeLessThan(js.length / 5);
      expect(res.headers['content-type']).toMatch(/^(application|text)\/javascript/);
      expect(res.headers['cache-control']).toBe(IMMUTABLE);
      expect(res.headers.vary).toMatch(/Origin/);
      expect(res.headers.vary).toMatch(/Accept-Encoding/);
      expect(res.text).toBe(js);
    }
    const css = await request(a).get(url('/assets/app-AbC123.css')).set('Accept-Encoding', 'gzip');
    expect([css.headers['content-encoding'], css.headers['content-type'].split(';')[0]]).toEqual(['gzip', 'text/css']);
  });

  it('gzip istemeyen istemci ham dosyayı alır', async () => {
    const res = await request(app(basePath)).get(url('/assets/app-AbC123.js')).set('Accept-Encoding', 'identity').buffer(true).parse(raw);
    expect(res.headers['content-encoding']).toBeUndefined();
    expect(res.headers['cache-control']).toBe(IMMUTABLE);
    expect(res.headers.vary).toMatch(/Accept-Encoding/);
    expect(res.body.toString('utf8')).toBe(js);
  });

  it('yazı tipi sıkıştırılmadan, kalıcı önbellekle gider', async () => {
    const res = await request(app(basePath)).get(url('/assets/font-AbC123.woff2')).set('Accept-Encoding', 'gzip');
    expect(res.headers['content-encoding']).toBeUndefined();
    expect(res.headers['cache-control']).toBe(IMMUTABLE);
  });

  it('sayfa ve servis çalışanı her seferinde doğrulanır', async () => {
    for (const p of ['/', '/quizzes', '/index.html', '/sw.js']) {
      const res = await request(app(basePath)).get(url(p));
      expect([p, res.status, res.headers['cache-control']]).toEqual([p, 200, 'no-cache']);
    }
  });

  it('olmayan dosya kalıcı önbelleğe alınmaz, klasör dışına çıkılamaz', async () => {
    const missing = await request(app(basePath)).get(url('/assets/eski-XyZ.js')).set('Accept-Encoding', 'gzip');
    expect(missing.headers['cache-control']).toBe('no-cache');
    for (const p of ['/assets/..%2f..%2f..%2fgizli.js', '/assets/..%5c..%5c..%5cgizli.js']) {
      const res = await request(app(basePath)).get(url(p)).set('Accept-Encoding', 'gzip');
      expect(res.text ?? '').not.toBe('gizli');
    }
  });
});
