import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import Quiz from '@/pages/student-quiz';
import { getOfflineSession } from '@/lib/offline-quiz';

const api = vi.hoisted(() => ({ startQuiz: vi.fn(), submitAnswer: vi.fn(), submitQuiz: vi.fn() }));
const identity = vi.hoisted(() => ({ id: 'student-1' }));

vi.mock('@/components/layout/DashboardLayout', () => ({ DashboardLayout: ({ children }: any) => <main>{children}</main> }));
vi.mock('@/context/auth-context', () => ({ useAuth: () => ({ role: 'student', user: identity }) }));
vi.mock('wouter', () => ({ useParams: () => ({ quizId: 'quiz' }), useLocation: () => ['', vi.fn()] }));
vi.mock('@/lib/api', () => ({ refreshCsrfToken: async () => {}, quizApi: api }));

let online = true;
const pending = () => getOfflineSession('student-1', 'quiz')?.pendingAnswers;
const choose = async (option: string) => { await act(async () => { fireEvent.click(screen.getByText(option)); }); };
const goTo = (number: number) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Soru ${number},`) }));
const reconnect = async () => { online = true; await act(async () => { window.dispatchEvent(new Event('online')); }); };

beforeEach(async () => {
  online = true;
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  localStorage.clear();
  api.startQuiz.mockReset().mockResolvedValue({
    quiz: { title: 'Sınav' },
    resultId: 'r1',
    existingAnswers: {},
    questions: [1, 2, 3].map(n => ({ id: `q${n}`, text: `Soru metni ${n}`, options: [`A${n}`, `B${n}`] })),
    remainingSeconds: null,
  });
  api.submitAnswer.mockReset().mockResolvedValue({});
  api.submitQuiz.mockReset();
  render(<Quiz />);
  await screen.findByText('Soru metni 1');
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('bağlantı gelince çevrimdışı cevapları sayfa yenilenmeden gönderir', async () => {
  online = false;
  await choose('A1');
  goTo(2);
  await choose('B2');
  expect(api.submitAnswer).not.toHaveBeenCalled();
  expect(pending()).toEqual({ q1: 'A1', q2: 'B2' });

  await reconnect();

  await waitFor(() => expect(pending()).toEqual({}));
  expect(api.submitAnswer.mock.calls).toEqual([['r1', 'q1', 'A1'], ['r1', 'q2', 'B2']]);
  expect(screen.queryByText(/Çevrimdışı çalışıyorsunuz/)).not.toBeInTheDocument();
  expect(api.submitQuiz).not.toHaveBeenCalled();
});

it('gönderim sürerken değişen cevabın eski hâlini sonradan göndermez', async () => {
  online = false;
  await choose('A1');
  goTo(2);
  await choose('A2');
  let release!: () => void;
  api.submitAnswer.mockImplementationOnce(() => new Promise<void>(resolve => { release = resolve; }));

  await reconnect();
  await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(1));
  await choose('B2');
  await act(async () => { release(); });

  await waitFor(() => expect(pending()).toEqual({}));
  const secondQuestion = api.submitAnswer.mock.calls.filter(call => call[1] === 'q2').map(call => call[2]);
  expect(new Set(secondQuestion)).toEqual(new Set(['B2']));
});

it('sunucu kesintisinden sonraki ilk başarılı kayıtta bekleyen cevabı da gönderir', async () => {
  api.submitAnswer.mockRejectedValueOnce(new Error('ağ hatası'));
  await choose('A1');
  expect(pending()).toEqual({ q1: 'A1' });
  goTo(2);
  await choose('A2');

  await waitFor(() => expect(pending()).toEqual({}));
  expect(api.submitAnswer.mock.calls.at(-1)).toEqual(['r1', 'q1', 'A1']);
});

it('Yeniden Dene, başka soruda verilmiş bekleyen cevabı gönderir', async () => {
  api.submitAnswer.mockRejectedValueOnce(new Error('ağ hatası'));
  await choose('A1');
  goTo(2);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Yeniden Dene' })); });

  await waitFor(() => expect(pending()).toEqual({}));
  expect(api.submitAnswer).toHaveBeenCalledTimes(2);
});

it('bağlantı gelip sunucu hâlâ yanıt vermezse cevabı saklar ve uyarır', async () => {
  online = false;
  await choose('A1');
  api.submitAnswer.mockRejectedValue(new Error('ağ hatası'));

  await reconnect();

  await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(1));
  expect(await screen.findByText(/sunucuya henüz aktarılamadı/)).toBeInTheDocument();
  expect(pending()).toEqual({ q1: 'A1' });
});

it('bağlantı varken her cevap yalnız bir kez gönderilir', async () => {
  await choose('A1');
  goTo(2);
  await choose('A2');
  await reconnect();
  expect(api.submitAnswer.mock.calls).toEqual([['r1', 'q1', 'A1'], ['r1', 'q2', 'A2']]);
});

it('gönderim sürerken kaydedilemeyen yeni cevabı unutmaz ve kaydedildi demez', async () => {
  online = false;
  await choose('A1');
  goTo(2);
  await choose('A2');
  let release!: () => void;
  api.submitAnswer
    .mockImplementationOnce(() => new Promise<void>(resolve => { release = resolve; }))
    .mockRejectedValueOnce(new Error('ağ hatası'));
  await reconnect();
  goTo(3);
  await choose('A3');
  await act(async () => { release(); });
  await waitFor(() => expect(pending()).toEqual({ q3: 'A3' }));
  expect(screen.getByText(/sunucuya henüz aktarılamadı/)).toBeInTheDocument();

  goTo(1);
  await choose('B1');
  await waitFor(() => expect(pending()).toEqual({}));
});
