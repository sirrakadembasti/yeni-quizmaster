import { isRetryableError } from '@/lib/http-error';
import { useEffect, useRef, useState } from 'react';
import { useParams, useLocation } from 'wouter';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { quizApi, refreshCsrfToken } from '@/lib/api';
import { useAuth } from '@/context/auth-context';
import { ChevronLeft, ChevronRight, AlertCircle, CheckCircle2, Eye, WifiOff, CloudUpload } from 'lucide-react';
import {
  acknowledgeOfflineAnswer,
  cacheOfflineCompletion,
  getOfflineSession,
  getOfflineRemainingSeconds,
  markOfflineSubmit,
  normalizeOfflineQuestions,
  reconcileOfflineSession,
  orderQuizQuestions,
  removeOfflineSession,
  saveOfflineSession,
  updateOfflineAnswers,
} from '@/lib/offline-quiz';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Question {
  id: string;
  text: string;
  type: string;
  options?: string[];
  imageUrl?: string | null;
}

export default function StudentQuiz() {
  const [, setLocation] = useLocation();
  const { quizId } = useParams<{ quizId: string }>();
  const { role, user } = useAuth();
  const isPreviewMode = role === 'teacher' || role === 'admin';
  const quizListPath = isPreviewMode ? '/quizzes' : '/student/quizzes';

  const [loading, setLoading] = useState(true);
  const [quiz, setQuiz] = useState<any>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [resultId, setResultId] = useState<string | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  // 'idle' | 'saving' | 'saved' | 'error'
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [offlineMode, setOfflineMode] = useState(false);
  const [submissionQueued, setSubmissionQueued] = useState(false);
  const answerSaveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const deadlineRef = useRef<number | null>(null);
  const autoSubmittedRef = useRef(false);
  const submittingRef = useRef(false);
  const saveAnswer = (attemptId: string, questionId: string, answer: string) => {
    const request = answerSaveQueue.current.catch(() => {}).then(() => quizApi.submitAnswer(attemptId, questionId, answer));
    answerSaveQueue.current = request;
    return request;
  };
  // Sunucuya ulaşmamış cevap kalmış olabilir; sonraki başarılı kayıt onları da gönderir.
  const hasUnsyncedRef = useRef(false);
  const showSaved = () => {
    setSaveStatus('saved');
    // 2 sn sonra göstergeyi gizle; bu arada oluşan hatayı silme
    setTimeout(() => setSaveStatus(status => status === 'saved' ? 'idle' : status), 2000);
  };
  const syncPendingAnswers = async (attemptId: string) => {
    if (!user) return;
    const initial = getOfflineSession(user.id, quizId);
    if (initial?.pendingSubmit) return; // Teslim kuyruğu bütün cevapları gönderir.
    const pendingIds = Object.keys(initial?.pendingAnswers || {});
    hasUnsyncedRef.current = false;
    try {
      if (pendingIds.length > 0) setSaveStatus('saving');
      for (const questionId of pendingIds) {
        // Beklerken cevap değişmiş olabilir: eski değeri değil, kayıttaki güncel değeri gönder.
        const session = getOfflineSession(user.id, quizId);
        if (session?.resultId !== attemptId || session.pendingSubmit) return setSaveStatus('idle');
        const answer = session.pendingAnswers?.[questionId];
        if (answer === undefined) continue;
        await saveAnswer(attemptId, questionId, answer);
        acknowledgeOfflineAnswer(user.id, quizId, attemptId, questionId, answer, session.answerRevisions?.[questionId]);
      }
      if (hasUnsyncedRef.current) return; // Bu sırada başka bir cevap kaydedilemedi; uyarısı kalsın.
      setOfflineMode(false);
      if (pendingIds.length > 0) showSaved();
    } catch (err) {
      hasUnsyncedRef.current = true;
      setOfflineMode(isRetryableError(err));
      setSaveStatus('error');
    }
  };

  // Start quiz on mount
  useEffect(() => {
    const initQuiz = async () => {
      try {
        setLoading(true);
        setError(null);

        // Pre-emptive CSRF refresh for previews to prevent 403 race conditions
        if (isPreviewMode) {
          await refreshCsrfToken();
        }

        const data: any = await quizApi.startQuiz(quizId);

        if (!data || !data.quiz) {
          throw new Error('Sınav bilgisi alınamadı');
        }

        setQuiz(data.quiz);
        setOfflineMode(false);

        // Normalize questions - ensure options is always an array
        const normalizedQuestions = orderQuizQuestions(normalizeOfflineQuestions(data.questions || []), Boolean(data.quiz.shuffleQuestions) && !isPreviewMode, data.resultId);

        setQuestions(normalizedQuestions);
        setResultId(data.resultId);
        setAnswers(data.existingAnswers || {});
        // Convert minutes from DB to seconds for the timer
        const fallbackLimit = data.quiz?.timeLimit ? data.quiz.timeLimit * 60 : null;
        const seconds = data.remainingSeconds !== undefined
          ? data.remainingSeconds
          : fallbackLimit;
        setTimeLeft(seconds);
        deadlineRef.current = typeof seconds === 'number' ? Date.now() + seconds * 1000 : null;
        if (!isPreviewMode && user) {
          const capturedAt = new Date().toISOString();
          const session = reconcileOfflineSession({
            version: 1,
            userId: user.id,
            quizId,
            resultId: data.resultId,
            quiz: data.quiz,
            questions: normalizedQuestions,
            answers: data.existingAnswers || {},
            remainingSeconds: data.remainingSeconds ?? fallbackLimit,
            timerCapturedAt: capturedAt,
            cachedAt: capturedAt,
            pendingSubmit: false,
            started: true,
          }, getOfflineSession(user.id, quizId));
          setAnswers(session.answers);
          setSubmissionQueued(session.pendingSubmit);
          saveOfflineSession(session);
          await syncPendingAnswers(data.resultId);
        }
      } catch (err) {
        const cached = user ? getOfflineSession(user.id, quizId) : null;
        if (!isPreviewMode && cached && isRetryableError(err)) {
          if(cached.questions.some(question=>question.imageUrl&&!question.imageUrl.startsWith('data:image/'))) {
            setError('Soru görselleri bu cihazda çevrimdışı kullanım için hazır değil. İnternet bağlantısıyla Sınavlarım sayfasından yeniden hazırlayın.');
            return;
          }
          saveOfflineSession({ ...cached, started: true });
          setQuiz(cached.quiz);
          setQuestions(cached.questions);
          setResultId(cached.resultId);
          setAnswers(cached.answers);
          const seconds = getOfflineRemainingSeconds(cached);
          setTimeLeft(seconds);
          deadlineRef.current = typeof seconds === 'number' ? Date.now() + seconds * 1000 : null;
          setOfflineMode(true);
          hasUnsyncedRef.current = true;
          setSubmissionQueued(cached.pendingSubmit);
        } else {
          setError(err instanceof Error ? err.message : 'Sınav başlatılamadı');
        }
      } finally {
        setLoading(false);
      }
    };

    if (quizId) {
      void initQuiz();
    } else {
      setError('Sınav kimliği bulunamadı');
      setLoading(false);
    }
  }, [quizId, role, user, isPreviewMode]);

  // Timer countdown
  useEffect(() => {
    if (!resultId || submitted || submissionQueued || deadlineRef.current === null) return;

    const timer = setInterval(() => {
      setTimeLeft(Math.max(0, Math.ceil((deadlineRef.current! - Date.now()) / 1000)));
    }, 1000);

    return () => clearInterval(timer);
  }, [resultId, submitted, submissionQueued]);

  // Auto-submit once when time's up
  useEffect(() => {
    if (timeLeft === 0 && !submitted && !submissionQueued && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      void handleSubmit();
    }
  }, [timeLeft, submitted, submissionQueued]);

  // Auto-save answer when changed
  const handleAnswerChange = async (questionId: string, option: string) => {
    if (submissionQueued) return;
    // Optimistic update: seçim anında UI'ya yansır
    const nextAnswers = { ...answers, [questionId]: option };
    setAnswers(nextAnswers);

    // In preview mode, don't save answers to server
    if (isPreviewMode) return;
    const revision = user ? updateOfflineAnswers(user.id, quizId, nextAnswers)?.[questionId] : undefined;
    if (!navigator.onLine) {
      hasUnsyncedRef.current = true;
      setOfflineMode(true);
      setSaveStatus('saved');
      return;
    }

    setSaveStatus('saving');
    try {
      await saveAnswer(resultId!, questionId, option);
      if (user) acknowledgeOfflineAnswer(user.id, quizId, resultId!, questionId, option, revision);
      setOfflineMode(false);
      showSaved();
      if (hasUnsyncedRef.current) await syncPendingAnswers(resultId!);
    } catch (err) {
      hasUnsyncedRef.current = true;
      setOfflineMode(isRetryableError(err));
      setSaveStatus('error');
    }
  };

  // Hata durumunda "Yeniden Dene": mevcut sorunun cevabını, ardından bekleyen diğerlerini gönder
  const retryLastSave = async () => {
    const currentQuestion = questions[currentQuestionIndex];
    const currentAnswer = answers[currentQuestion?.id];
    if (!currentQuestion || !resultId) return;
    if (!currentAnswer) return syncPendingAnswers(resultId);
    const revision = user ? getOfflineSession(user.id, quizId)?.answerRevisions?.[currentQuestion.id] : undefined;
    setSaveStatus('saving');
    try {
      await saveAnswer(resultId, currentQuestion.id, currentAnswer);
      if (user) acknowledgeOfflineAnswer(user.id, quizId, resultId, currentQuestion.id, currentAnswer, revision);
      setOfflineMode(false);
      showSaved();
      await syncPendingAnswers(resultId);
    } catch {
      setSaveStatus('error');
    }
  };

  const handleSubmit = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    // In preview mode, just show a message instead of submitting
    if (isPreviewMode) {
      setSubmitted(true);
      return;
    }

    try {
      if (!navigator.onLine) {
        if (user) markOfflineSubmit(user.id, quizId, true);
        setOfflineMode(true);
        setSubmissionQueued(true);
        setShowConfirmDialog(false);
        return;
      }

      await quizApi.submitQuiz(resultId!, answers);
      if (user) { cacheOfflineCompletion(user.id, quizId, resultId!); removeOfflineSession(user.id, quizId); }
      setSubmitted(true);
      
      // Show result
      setTimeout(() => {
        setLocation(`/student/result/${resultId}`);
      }, 2000);
    } catch (err) {
      if (!isRetryableError(err)) {
        if (user) { markOfflineSubmit(user.id, quizId, false); removeOfflineSession(user.id, quizId); }
        setSubmissionQueued(false);
        setError(err instanceof Error ? err.message : 'Sınav teslim edilemedi.');
        return;
      }
      if (user) markOfflineSubmit(user.id, quizId, true);
      setOfflineMode(true);
      setSubmissionQueued(true);
      setShowConfirmDialog(false);
    } finally {
      submittingRef.current = false;
    }
  };

  // Bağlantı gelince bekleyen cevapları teslim beklemeden gönder
  useEffect(() => {
    if (submissionQueued || submitted || !resultId || !user || isPreviewMode) return;

    const onOnline = () => { void syncPendingAnswers(resultId); };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [submissionQueued, submitted, resultId, user, quizId, isPreviewMode]);

  useEffect(() => {
    if (!submissionQueued || !resultId || !user || isPreviewMode) return;

    const syncSubmission = async () => {
      if (!navigator.onLine) return;
      const cached = getOfflineSession(user.id, quizId);
      try {
        await quizApi.submitQuiz(resultId, cached?.answers || answers);
        cacheOfflineCompletion(user.id, quizId, resultId);
        removeOfflineSession(user.id, quizId);
        setSubmissionQueued(false);
        setSubmitted(true);
        setTimeout(() => setLocation(`/student/result/${resultId}`), 1000);
      } catch (err) {
        if (!isRetryableError(err)) {
          markOfflineSubmit(user.id, quizId, false);
          removeOfflineSession(user.id, quizId);
          setSubmissionQueued(false);
          setError(err instanceof Error ? err.message : 'Teslim reddedildi.');
        } else setSubmissionQueued(true);
      }
    };

    const onOnline = () => { void syncSubmission(); };
    window.addEventListener('online', onOnline);
    void syncSubmission();
    return () => window.removeEventListener('online', onOnline);
  }, [submissionQueued, resultId, user, quizId, answers, isPreviewMode, setLocation]);

  if (loading) {
    return (
      <DashboardLayout hideNavigation>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Sınav yükleniyor...</p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (error) {
    return (
      <DashboardLayout hideNavigation>
        <div className="max-w-2xl mx-auto mt-8">
          <Card className="border-destructive">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-destructive">
                <AlertCircle className="h-5 w-5" />
                Hata Oluştu
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">{error}</p>
              <div className="flex gap-2">
                <Button onClick={() => setLocation(quizListPath)}>
                  Sınavlara Dön
                </Button>
                <Button variant="outline" onClick={() => window.location.reload()}>
                  Yeniden Dene
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  if (submitted) {
    return (
      <DashboardLayout hideNavigation>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center space-y-4 max-w-md">
            <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto" />
            <h2 className="text-2xl font-bold">
              {isPreviewMode ? 'Önizleme Tamamlandı!' : 'Sınav Tamamlandı!'}
            </h2>
            <p className="text-muted-foreground">
              {isPreviewMode 
                ? 'Bu bir önizleme idi. Sonuçlar kaydedilmedi.' 
                : 'Sonucunuza yönlendiriliyorsunuz...'}
            </p>
            {isPreviewMode && (
              <Button onClick={() => setLocation(quizListPath)} className="mt-4">
                Sınavlara Dön
              </Button>
            )}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (!quiz || questions.length === 0) {
    const isNoQuestions = quiz && questions.length === 0;

    return (
      <DashboardLayout hideNavigation>
        <div className="max-w-2xl mx-auto mt-12">
          <Card className={isNoQuestions ? "border-blue-200 bg-blue-50" : "border-amber-200 bg-amber-50"}>
            <CardHeader>
              <CardTitle className={isNoQuestions ? "text-blue-900 flex items-center gap-2" : "text-amber-900 flex items-center gap-2"}>
                <AlertCircle className="h-5 w-5" />
                {isNoQuestions ? 'Sınavda Soru Yok' : 'Sınav Bilgileri Yüklenemedi'}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className={isNoQuestions ? "text-sm text-blue-800" : "text-sm text-amber-800"}>
                {!quiz 
                  ? 'Sınav bilgileri alınamadı.'
                  : isPreviewMode 
                    ? 'Bu sınavda henüz hiç soru bulunmuyor. Önizleme yapabilmek için lütfen sınava soru ekleyin.'
                    : 'Bu sınavda henüz soru bulunmuyor.'}
              </p>
              <div className="flex gap-2">
                <Button 
                  onClick={() => setLocation(quizListPath)}
                  className={isNoQuestions ? "bg-blue-600 hover:bg-blue-700" : "bg-amber-600 hover:bg-amber-700"}
                >
                  Sınavlara Geri Dön
                </Button>
                {!isNoQuestions && (
                  <Button 
                    variant="outline"
                    onClick={() => window.location.reload()}
                  >
                    Yeniden Dene
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  const currentQuestion = questions[currentQuestionIndex];
  const progress = ((currentQuestionIndex + 1) / questions.length) * 100;
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <DashboardLayout hideNavigation>
      <div className="max-w-4xl mx-auto space-y-6">
        {(offlineMode || submissionQueued) && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            {submissionQueued ? <CloudUpload className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
            {submissionQueued
              ? "Teslim yerel olarak kaydedildi. İnternet gelince otomatik gönderilecek."
              : "Çevrimdışı çalışıyorsunuz. Cevaplar bu cihazda saklanıyor."}
          </div>
        )}
        {/* Preview Banner for Teachers */}
        {isPreviewMode && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
            <Eye className="h-5 w-5 text-amber-600 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <h3 className="font-semibold text-amber-900">Önizleme Modu</h3>
              <p className="text-sm text-amber-800 mt-1">
                Bu quiz'i önizleme modunda görüntülüyorsunuz. Sonuçlar kaydedilmeyecektir.
              </p>
            </div>
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => setLocation(quizListPath)}
            >
              Sınavlara Dön
            </Button>
          </div>
        )}

        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">{quiz.title}</h1>
            <p className="text-muted-foreground mt-1">{quiz.description}</p>
          </div>
          <div className={`text-2xl font-bold ${timeLeft !== null && timeLeft <= 60 ? 'text-red-500' : 'text-foreground'}`}>
            {timeLeft !== null ? formatTime(timeLeft) : '--:--'}
          </div>
        </div>

        {/* Timer warning */}
        {timeLeft !== null && timeLeft <= 60 && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2">
            <AlertCircle className="h-5 w-5 text-red-600 mt-0.5 flex-shrink-0" />
            <p className="text-sm text-red-800">Zamanın bitmek üzere. Acele et!</p>
          </div>
        )}

        {/* Save status banner — cevap kaydetme durumu */}
        {saveStatus === 'error' && (
          <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-amber-600 flex-shrink-0" />
              <p className="text-sm text-amber-800">
                Cevap bu cihazda saklandı; sunucuya henüz aktarılamadı.
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => void retryLastSave()} className="shrink-0 border-amber-400 text-amber-800 hover:bg-amber-100">
              Yeniden Dene
            </Button>
          </div>
        )}
        {saveStatus === 'saving' && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground px-1">
            <div className="h-3 w-3 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            Kaydediliyor...
          </div>
        )}
        {saveStatus === 'saved' && (
          <div className="flex items-center gap-2 text-xs text-emerald-600 px-1">
            <CheckCircle2 className="h-3 w-3" />
            Cevap kaydedildi
          </div>
        )}

        {/* Progress */}
        <div className="space-y-2">
          <div className="flex justify-between items-center text-sm">
            <span className="text-muted-foreground">
              Soru {currentQuestionIndex + 1} / {questions.length}
            </span>
            <Badge variant="outline">
              {Object.keys(answers).length} cevaplandı
            </Badge>
          </div>
          <Progress value={progress} />
        </div>

        {/* Question Card */}
        <Card className="border-2">
          <CardHeader>
            <CardTitle className="text-xl">{currentQuestion.text}</CardTitle>
              {currentQuestion?.imageUrl && <img src={currentQuestion.imageUrl} alt="Soru görseli" className="my-4 max-h-96 max-w-full rounded-lg object-contain" />}

            {currentQuestion.type === 'multiple-choice' && (
              <CardDescription>Doğru seçeneği seçin</CardDescription>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {currentQuestion.options && currentQuestion.options.length > 0 ? (
              <div className="space-y-3">
                {currentQuestion.options.map((option, idx) => (
                  <button
                    key={idx}
                    aria-pressed={answers[currentQuestion.id] === option}
                    disabled={submissionQueued}
                    onClick={() => void handleAnswerChange(currentQuestion.id, option)}
                    className={`w-full p-4 text-left rounded-lg border-2 transition-all ${
                      answers[currentQuestion.id] === option
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:border-primary/50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                          answers[currentQuestion.id] === option
                            ? 'border-primary bg-primary'
                            : 'border-border'
                        }`}
                      >
                        {answers[currentQuestion.id] === option && (
                          <div className="w-2 h-2 bg-primary-foreground rounded-full" />
                        )}
                      </div>
                      <span className="font-bold text-muted-foreground min-w-[20px]">
                        {String.fromCharCode(65 + idx)})
                      </span>
                      <span className="text-sm font-medium">{option}</span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground">Bu soru için seçenek bulunmuyor.</p>
            )}
          </CardContent>
        </Card>

        {/* Navigation */}
        <div className="flex justify-between items-center pt-4">
          <Button
            variant="outline"
            onClick={() => setCurrentQuestionIndex(prev => Math.max(0, prev - 1))}
            disabled={currentQuestionIndex === 0}
          >
            <ChevronLeft className="h-4 w-4 mr-2" />
            Önceki
          </Button>

          {currentQuestionIndex === questions.length - 1 ? (
            <Button
              onClick={() => setShowConfirmDialog(true)}
              disabled={submissionQueued}
              size="lg"
              className={isPreviewMode ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-600 hover:bg-emerald-700'}
            >
              {isPreviewMode ? 'Önizlemeyi Bitir' : 'Sınavı Bitir'}
            </Button>
          ) : (
            <Button
              onClick={() => setCurrentQuestionIndex(prev => prev + 1)}
            >
              Sonraki
              <ChevronRight className="h-4 w-4 ml-2" />
            </Button>
          )}
        </div>

        {/* Question Navigator */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sorular</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-6 sm:grid-cols-8 gap-2">
              {questions.map((q, idx) => (
                <button
                  key={q.id}
                  aria-current={idx === currentQuestionIndex ? 'step' : undefined}
                  aria-label={`Soru ${idx + 1}, ${answers[q.id] ? 'cevaplandı' : 'cevaplanmadı'}`}
                  onClick={() => setCurrentQuestionIndex(idx)}
                  className={`w-full aspect-square rounded-lg font-medium text-sm transition-all ${
                    idx === currentQuestionIndex
                      ? 'bg-primary text-primary-foreground ring-2 ring-primary'
                      : answers[q.id]
                      ? 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                      : 'bg-muted hover:bg-muted/80'
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Confirmation Dialog */}
        <AlertDialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{isPreviewMode ? 'Önizlemeyi Bitirmek İstiyor musunuz?' : 'Sınavı Bitirmek İstiyor musunuz?'}</AlertDialogTitle>
              <AlertDialogDescription>
                {isPreviewMode ? 'Önizleme tamamlanacak. Cevaplarınız ve sonuçlarınız kaydedilmeyecek.' : 'Sınavı bitirdiğinizde cevaplarınız kaydedilecek ve sonuç sayfasına yönlendirileceksiniz.'}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="bg-primary text-primary-foreground hover:bg-primary/90">
                Hayır, Devam Et
              </AlertDialogCancel>
              <AlertDialogAction 
                onClick={() => void handleSubmit()}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                Evet, Bitir
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </DashboardLayout>
  );
}
