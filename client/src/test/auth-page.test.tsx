import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AuthPage from '@/pages/auth';

// Giriş sayfası: giriş, kayıt ve "şifremi unuttum" akışları. Formlar `onSubmit={(e) => void handleX(e)}` ile
// bağlıdır; olay nesnesinin işleyiciye ulaştığı (preventDefault çalışır) ayrıca doğrulanır.
const mocks = vi.hoisted(() => ({
  login: vi.fn(), register: vi.fn(), demoLogin: vi.fn(), toast: vi.fn(), navigate: vi.fn(),
  getDemoInfo: vi.fn(), getRegistrationInfo: vi.fn(), forgotPassword: vi.fn(),
}));
vi.mock('@/context/auth-context', () => ({ useAuth: () => ({ login: mocks.login, register: mocks.register, demoLogin: mocks.demoLogin }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock('wouter', () => ({ useLocation: () => ['/auth', mocks.navigate] }));
vi.mock('@/components/layout/ThemeToggle', () => ({ ThemeToggle: () => null }));
vi.mock('@/lib/api', () => ({
  authApi: { getDemoInfo: mocks.getDemoInfo, getRegistrationInfo: mocks.getRegistrationInfo, forgotPassword: mocks.forgotPassword },
}));

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  mocks.getDemoInfo.mockResolvedValue({ enabled: false, accounts: [] });
  mocks.getRegistrationInfo.mockResolvedValue({ enabled: true });
  sessionStorage.clear();
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

const lastToast = () => mocks.toast.mock.calls.at(-1)?.[0];

it('giriş: bilgileri gönderir, başarıda toast gösterir ve kaydedilmiş adrese yönlendirir', async () => {
  sessionStorage.setItem('returnUrl', '/student/quizzes');
  mocks.login.mockResolvedValue(true);
  render(<AuthPage />);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('E-posta'), 'ogrenci@example.com');
  await user.type(screen.getByLabelText('Şifre'), 'Parola1234');
  await user.click(screen.getByRole('button', { name: 'Giriş Yap' }));
  await waitFor(() => expect(mocks.login).toHaveBeenCalledWith('ogrenci@example.com', 'Parola1234'));
  await waitFor(() => expect(lastToast()).toMatchObject({ title: 'Giriş Başarılı' }));
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/student/quizzes'), { timeout: 2000 });
  expect(sessionStorage.getItem('returnUrl')).toBeNull();
});

it('giriş formu gönderimi sayfa yenilemesini engeller (olay nesnesi işleyiciye ulaşır)', async () => {
  mocks.login.mockResolvedValue(false);
  render(<AuthPage />);
  const form = screen.getByLabelText('E-posta').closest('form')!;
  // fireEvent.submit, preventDefault çağrıldıysa false döner.
  expect(fireEvent.submit(form)).toBe(false);
  await waitFor(() => expect(mocks.login).toHaveBeenCalled());
});

it('giriş: hatalı bilgide hata toastı gösterir, yönlendirmez ve düğme yeniden etkinleşir', async () => {
  mocks.login.mockResolvedValue(false);
  render(<AuthPage />);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('E-posta'), 'x@example.com');
  await user.type(screen.getByLabelText('Şifre'), 'yanlis-parola');
  const button = screen.getByRole('button', { name: 'Giriş Yap' });
  await user.click(button);
  await waitFor(() => expect(lastToast()).toMatchObject({ variant: 'destructive', title: 'Giriş Başarısız' }));
  expect(mocks.navigate).not.toHaveBeenCalled();
  await waitFor(() => expect(button).toBeEnabled());
});

it('giriş: istek hata fırlatırsa genel hata toastı gösterir', async () => {
  mocks.login.mockRejectedValue(new Error('ağ hatası'));
  render(<AuthPage />);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('E-posta'), 'x@example.com');
  await user.type(screen.getByLabelText('Şifre'), 'Parola1234');
  await user.click(screen.getByRole('button', { name: 'Giriş Yap' }));
  await waitFor(() => expect(lastToast()).toMatchObject({ variant: 'destructive', title: 'Hata' }));
  expect(mocks.navigate).not.toHaveBeenCalled();
});

async function openRegister() {
  const user = userEvent.setup();
  render(<AuthPage />);
  await user.click(await screen.findByRole('tab', { name: 'Kayıt Ol' }));
  return user;
}
async function fillRegister(user: ReturnType<typeof userEvent.setup>, password: string, confirm: string) {
  await user.type(screen.getByLabelText('Ad Soyad'), 'Ayşe Yılmaz');
  await user.type(screen.getByLabelText('E-posta'), 'ayse@example.com');
  await user.type(screen.getByLabelText('Şifre'), password);
  await user.type(screen.getByLabelText('Şifreyi Onayla'), confirm);
  await user.click(screen.getByTestId('register-submit-button'));
}

it('kayıt: bilgileri gönderir, başarıda toast gösterir ve yönlendirir', async () => {
  mocks.register.mockResolvedValue(true);
  const user = await openRegister();
  await fillRegister(user, 'Parola1234', 'Parola1234');
  await waitFor(() => expect(mocks.register).toHaveBeenCalledWith('Ayşe Yılmaz', 'ayse@example.com', 'Parola1234'));
  await waitFor(() => expect(lastToast()).toMatchObject({ title: 'Kayıt Başarılı' }));
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/'), { timeout: 2000 });
});

it('kayıt: şifreler uyuşmazsa istek göndermez', async () => {
  const user = await openRegister();
  await fillRegister(user, 'Parola1234', 'Baska12345');
  await waitFor(() => expect(lastToast()).toMatchObject({ variant: 'destructive', title: 'Şifreler Uyuşmuyor' }));
  expect(mocks.register).not.toHaveBeenCalled();
});

it('kayıt: 8 karakterden kısa şifreyi istemcide reddeder', async () => {
  const user = await openRegister();
  await fillRegister(user, 'Kisa123', 'Kisa123');
  await waitFor(() => expect(lastToast()).toMatchObject({ variant: 'destructive', title: 'Zayıf Şifre' }));
  expect(mocks.register).not.toHaveBeenCalled();
});

it('kayıt: sunucunun ilettiği hata iletisini gösterir', async () => {
  mocks.register.mockResolvedValue('Bu e-posta zaten kayıtlı.');
  const user = await openRegister();
  await fillRegister(user, 'Parola1234', 'Parola1234');
  await waitFor(() => expect(lastToast()).toMatchObject({ title: 'Kayıt Başarısız', description: 'Bu e-posta zaten kayıtlı.' }));
  expect(mocks.navigate).not.toHaveBeenCalled();
});

it('sunucu açık kaydı kapattıysa kayıt sekmesi gizlenir (S-03)', async () => {
  mocks.getRegistrationInfo.mockResolvedValue({ enabled: false });
  render(<AuthPage />);
  await waitFor(() => expect(screen.queryByRole('tab', { name: 'Kayıt Ol' })).not.toBeInTheDocument());
  expect(screen.getByRole('tab', { name: 'Giriş Yap' })).toBeInTheDocument();
});

it('şifremi unuttum: e-posta gönderir, toast gösterir ve pencereyi kapatır', async () => {
  mocks.forgotPassword.mockResolvedValue({});
  render(<AuthPage />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Unuttum?' }));
  await user.type(await screen.findByLabelText('E-posta Adresi'), 'unutan@example.com');
  await user.click(screen.getByRole('button', { name: 'Sıfırlama Bağlantısı Gönder' }));
  await waitFor(() => expect(mocks.forgotPassword).toHaveBeenCalledWith('unutan@example.com'));
  await waitFor(() => expect(lastToast()).toMatchObject({ title: 'E-posta Gönderildi' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  // Pencere giriş formunun React ağacı içindedir; gönderim olayı kabarcıklanıp giriş formunu da tetiklememeli.
  expect(mocks.login).not.toHaveBeenCalled();
  expect(mocks.toast.mock.calls.map(([t]) => t.title)).toEqual(['E-posta Gönderildi']);
});

it('şifremi unuttum: hata iletisini gösterir ve pencere açık kalır', async () => {
  mocks.forgotPassword.mockRejectedValue(new Error('Çok fazla deneme.'));
  render(<AuthPage />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Unuttum?' }));
  await user.type(await screen.findByLabelText('E-posta Adresi'), 'unutan@example.com');
  await user.click(screen.getByRole('button', { name: 'Sıfırlama Bağlantısı Gönder' }));
  await waitFor(() => expect(lastToast()).toMatchObject({ variant: 'destructive', description: 'Çok fazla deneme.' }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});

it('kayıt: onaylı modda "kaydınız alındı" gösterir, yönlendirmez ve giriş sekmesine döner', async () => {
  mocks.register.mockResolvedValue('pending');
  const user = await openRegister();
  await fillRegister(user, 'Parola1234', 'Parola1234');
  await waitFor(() => expect(lastToast()).toMatchObject({ title: 'Kaydınız Alındı' }));
  expect(mocks.navigate).not.toHaveBeenCalled();
  expect(await screen.findByRole('button', { name: 'Giriş Yap' })).toBeTruthy();
});
