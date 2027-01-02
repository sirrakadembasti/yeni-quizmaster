import { beforeEach, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({ lines: [] as string[], sendMail: vi.fn(), claim: vi.fn(), update: vi.fn(async () => null) }));
vi.mock('pino-pretty', () => ({ default: () => ({ write: (line: string) => { fake.lines.push(line); } }) }));
vi.mock('nodemailer', () => ({ default: { createTransport: () => ({ sendMail: fake.sendMail }) } }));
vi.mock('../../storage', () => ({ storage: { claimPendingEmails: fake.claim, updateEmailStatus: fake.update } }));

import { processEmailQueue } from '../../utils/email';

const message = { id: 'email-1', to: 'veli.ornek@example.com', subject: 'test', body: 'test', attempts: 0, maxAttempts: 3, processingUntil: new Date() };

beforeEach(() => {
  vi.clearAllMocks();
  fake.lines.length = 0;
  fake.claim.mockResolvedValueOnce([message]).mockResolvedValue([]);
});

it('başarılı gönderimde günlüğe alıcı adresi yerine kayıt kimliği yazar', async () => {
  fake.sendMail.mockResolvedValueOnce({});
  await processEmailQueue();
  const output = fake.lines.join('');
  expect(output).toContain('email-1');
  expect(output).not.toContain(message.to);
});

it('SMTP hata metnindeki adresi günlükte gizler, kuyruk kaydında korur', async () => {
  const error = `550 5.1.1 <${message.to}>: Recipient address rejected`;
  fake.sendMail.mockRejectedValueOnce(new Error(error));
  await processEmailQueue();
  const output = fake.lines.join('');
  expect(output).toContain('email-1');
  expect(output).toContain('550 5.1.1');
  expect(output).not.toContain(message.to);
  expect(fake.update).toHaveBeenCalledWith('email-1', 'pending', error, message.processingUntil, false);
});
