import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuizSettings } from '@/components/quiz/QuizSettings';

const client = resolve(__dirname, '../..');
const css = readFileSync(join(client, 'src/index.css'), 'utf8');

function variables(selector: string) {
  const block = css.slice(css.indexOf(`\n${selector} {`)).split('}')[0];
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([\d.]+) ([\d.]+)% ([\d.]+)%/g)].map(m => [m[1], [m[2], m[3], m[4]].map(Number)]));
}
function luminance([h, s, l]: number[]) {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const [r, g, b] = [0, 8, 4].map(n => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: number[], b: number[]) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'test' ? [] : sources(join(dir, e.name))) : /(?<!\.test)\.tsx$/.test(e.name) ? [join(dir, e.name)] : []);
}

describe('T-1 ve T-2: metin kontrastı en az 4,5', () => {
  it.each([':root', '.dark'])('%s: soluk ve ana renk metinler', selector => {
    const v = variables(selector);
    for (const surface of ['background', 'card', 'muted', 'secondary']) expect(contrast(v['muted-foreground'], v[surface]), `muted-foreground / ${surface}`).toBeGreaterThanOrEqual(4.5);
    for (const surface of ['background', 'card']) expect(contrast(v.primary, v[surface]), `primary / ${surface}`).toBeGreaterThanOrEqual(4.5);
  });

  it('metinde açık yeşil tonlar kullanılmaz (simgeler hariç)', () => {
    const found = sources(join(client, 'src')).flatMap(file => readFileSync(file, 'utf8')
      .replace(/<[A-Z]\w*[^<>]*\/>/g, tag => tag.replace(/[^\n]/g, ''))
      .split('\n').flatMap((line, i) => !line.includes('icon: ') && /(?<!dark:)(?<!dark:group-hover:)\btext-(emerald|green)-(400|500|600)\b/.test(line) ? [`${file.slice(client.length)}:${i + 1}`] : []));
    expect(found).toEqual([]);
  });

  it('logo ve "Tümünü Gör" tema rengini kullanır', () => {
    expect(readFileSync(join(client, 'src/components/layout/DashboardLayout.tsx'), 'utf8')).toContain('Quiz<span className="text-primary">Master</span>');
    const dashboard = readFileSync(join(client, 'src/pages/dashboard.tsx'), 'utf8');
    expect(dashboard.slice(0, dashboard.indexOf('Tümünü Gör')).split('<Button').pop()).toContain('"text-primary ');
  });
});

describe('T-3: kart boşluğu', () => {
  afterEach(() => { document.head.innerHTML = ''; document.body.innerHTML = ''; });
  it('üst boşluk yalnız başlıktan sonra gelen ve tablo saran içerikte sıfırlanır', () => {
    const style = document.createElement('style');
    style.textContent = [...css.matchAll(/^\.dashboard-page \[data-slot="card-[^{]*\{[^}]*\}/gm)].map(m => m[0]).join('\n');
    document.head.append(style);
    document.body.innerHTML = `<div class="dashboard-page">
      <div data-slot="card"><div data-slot="card-content" id="basliksiz"></div></div>
      <div data-slot="card"><div data-slot="card-header"></div><div data-slot="card-content" id="baslikli"></div></div>
      <div data-slot="card"><div data-slot="card-content" class="p-0" id="tablo"></div></div></div>`;
    const top = (id: string) => getComputedStyle(document.getElementById(id)!).paddingTop;
    expect([top('basliksiz'), top('baslikli'), top('tablo')].map(parseFloat)).toEqual([0.5, 0, 0]);
  });
});

describe('T-4: erişilebilirlik', () => {
  it('sayfa yakınlaştırılabilir', () => {
    expect(readFileSync(join(client, 'index.html'), 'utf8')).not.toMatch(/maximum-scale|user-scalable/);
  });
  it('sınıf kutularının erişilebilir adı vardır', () => {
    const noop = vi.fn();
    const props: any = { contentType: 'exam', title: '', description: '', category: '', difficulty: 'medium', timeLimit: '', dbCategories: [], teacherClasses: [{ id: 'c1', name: '5-A' }], assignedClassIds: [], toggleClass: noop, setTitle: noop, setDescription: noop, setCategory: noop, setDifficulty: noop, setTimeLimit: noop, setTimeLimitEnabled: noop, setShuffleQuestions: noop };
    render(<QuizSettings {...props} />);
    screen.getByRole('checkbox', { name: '5-A' }).click();
    expect(noop).toHaveBeenCalledWith('c1');
  });
});
