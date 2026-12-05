import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PendingRegistrationsCard } from '@/components/management/PendingRegistrationsCard';

const mocks = vi.hoisted(() => ({ list: vi.fn(), approve: vi.fn(), reject: vi.fn(), toast: vi.fn() }));
vi.mock('@/lib/api', () => ({
  userApi: { getPendingRegistrations: mocks.list, approvePendingRegistration: mocks.approve, rejectPendingRegistration: mocks.reject },
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><PendingRegistrationsCard /></QueryClientProvider>);
}

beforeEach(() => {
  mocks.list.mockResolvedValue({ users: [{ id: 'u1', name: 'Ayşe Yılmaz', email: 'ayse@example.com', createdAt: '2026-12-01' }] });
  mocks.approve.mockResolvedValue({ message: 'Kayıt onaylandı.' });
  mocks.reject.mockResolvedValue({ message: 'Kayıt reddedildi.' });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('bekleyen kayıtları listeler ve Onayla uç noktasını çağırır', async () => {
  renderCard();
  expect(await screen.findByText('Ayşe Yılmaz')).toBeTruthy();
  await userEvent.setup().click(screen.getByRole('button', { name: 'Onayla' }));
  await waitFor(() => expect(mocks.approve).toHaveBeenCalledWith('u1'));
});

it('Reddet uç noktasını çağırır', async () => {
  renderCard();
  await userEvent.setup().click(await screen.findByRole('button', { name: 'Reddet' }));
  await waitFor(() => expect(mocks.reject).toHaveBeenCalledWith('u1'));
});

it('bekleyen kayıt yoksa hiçbir şey çizmez', async () => {
  mocks.list.mockResolvedValue({ users: [] });
  const { container } = renderCard();
  await waitFor(() => expect(mocks.list).toHaveBeenCalled());
  expect(container.innerHTML).toBe('');
});
