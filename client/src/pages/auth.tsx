import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Mail, Lock, User, ArrowRight, Home, Eye, Sparkles, ShieldAlert, CheckCircle2, BarChart3, Users, Trophy } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { authApi } from "@/lib/api";
import {
  DEFAULT_DEMO_SHOWCASE_ACCOUNTS,
  enterDemoNamespace,
  exitDemoNamespace,
  getAccountDemoPassword,
  getAppBasePath,
  isBrowserOnDemoPath,
  isClientDemoMode,
  isDemoShowcaseUserEmail,
  notifyDemoReadOnly,
  type DemoRoleKey,
  type DemoShowcaseAccount,
} from "@/lib/demo-mode";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

export default function AuthPage() {
  const [location, setLocation] = useLocation();
  const { login, demoLogin, register } = useAuth();
  const { toast } = useToast();
  const reduceMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<"login" | "register">("login");
  const [isLoading, setIsLoading] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<DemoRoleKey | null>(null);
  const [isForgotLoading, setIsForgotLoading] = useState(false);
  const [isForgotOpen, setIsForgotOpen] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<readonly DemoShowcaseAccount[]>(DEFAULT_DEMO_SHOWCASE_ACCOUNTS);
  const [isServerDemoInstance, setIsServerDemoInstance] = useState<boolean>(() => isClientDemoMode());

  useEffect(() => {
    let active = true;
    authApi
      .getDemoInfo()
      .then((info) => {
        if (!active) return;
        if (Array.isArray(info.accounts) && info.accounts.length > 0) {
          setDemoAccounts(info.accounts);
        }
        if (info.enabled) {
          setIsServerDemoInstance(true);
        }
      })
      .catch(() => {
        // Fallback to DEFAULT_DEMO_SHOWCASE_ACCOUNTS
      });
    return () => {
      active = false;
    };
  }, []);

  // Sunucu kendi kendine kaydı kapattıysa (ALLOW_SELF_REGISTRATION=false) kayıt sekmesi gizlenir.
  const [registrationEnabled, setRegistrationEnabled] = useState(true);
  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(() => authApi.getRegistrationInfo())
      .then((info) => {
        if (active && info.enabled === false) setRegistrationEnabled(false);
      })
      .catch(() => {
        // Bilgi alınamazsa mevcut davranış (sekme görünür) korunur.
      });
    return () => {
      active = false;
    };
  }, []);

  const showDemoShowcase = isServerDemoInstance || isClientDemoMode() || location === "/demo";

  // Login State
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Register State
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");

  // Forgot Password State
  const [forgotEmail, setForgotEmail] = useState("");

  /**
   * Reads the URL the user originally intended to visit (saved by RedirectToAuth
   * in App.tsx before redirecting them to /auth). Clears it from storage after
   * reading so it does not persist across unrelated sessions.
   */
  const consumeReturnUrl = (): string => {
    const url = sessionStorage.getItem('returnUrl') || '/';
    sessionStorage.removeItem('returnUrl');
    return url;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (showDemoShowcase && !isDemoShowcaseUserEmail(loginEmail)) {
      notifyDemoReadOnly(
        "Demo ekranında yalnızca hazır demo hesaplarıyla (demo-admin, demo-ogretmen, demo-ogrenci, demo-veli) giriş yapılabilir.",
      );
      toast({
        variant: "destructive",
        title: "Demo Modu Kısıtlaması",
        description: "Demo ekranında yalnızca hazır vitrin hesaplarıyla giriş yapılabilir.",
      });
      return;
    }
    setIsLoading(true);

    try {
      const success = await login(loginEmail, loginPassword);

      if (success) {
        toast({
          title: "Giriş Başarılı",
          description: "Yönlendiriliyorsunuz...",
          className: "bg-emerald-50 border-emerald-200 text-emerald-800"
        });
        const destination = consumeReturnUrl();
        setTimeout(() => setLocation(destination), 500);
      } else {
        toast({
          variant: "destructive",
          title: "Giriş Başarısız",
          description: "E-posta veya şifre hatalı.",
        });
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Hata",
        description: "Bir sorun oluştu, lütfen tekrar deneyin.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (showDemoShowcase) {
      notifyDemoReadOnly(
        "Demo modundasınız: Yeni kullanıcı kaydı yapılamaz, lütfen sağdaki hazır demo hesaplarını kullanın.",
      );
      toast({
        variant: "destructive",
        title: "Demo Modu (Salt Okunur)",
        description: "Demo modunda yeni kullanıcı kaydı kapalıdır. Hazır demo hesaplarını kullanabilirsiniz.",
      });
      return;
    }
    setIsLoading(true);

    // Şifre doğrulama
    if (regPassword !== regConfirmPassword) {
      toast({
        variant: "destructive",
        title: "Şifreler Uyuşmuyor",
        description: "Şifreleriniz eşleşmiyor, lütfen kontrol edin.",
      });
      setIsLoading(false);
      return;
    }

    if (regPassword.length < 8) {
      toast({
        variant: "destructive",
        title: "Zayıf Şifre",
        description: "Şifreniz en az 8 karakter olmalıdır.",
      });
      setIsLoading(false);
      return;
    }

    try {
      const result = await register(regName, regEmail, regPassword);

      if (result === 'pending') {
        toast({
          title: "Kaydınız Alındı",
          description: "Hesabınız yönetici onayından sonra kullanılabilir. Onaylandığında bu e-posta ve şifrenizle giriş yapabilirsiniz.",
          className: "bg-emerald-50 border-emerald-200 text-emerald-800"
        });
        setRegPassword("");
        setRegConfirmPassword("");
        setActiveTab("login");
      } else if (result === true) {
        toast({
          title: "Kayıt Başarılı",
          description: "Hesabınız oluşturuldu, yönlendiriliyorsunuz...",
          className: "bg-emerald-50 border-emerald-200 text-emerald-800"
        });
        const destination = consumeReturnUrl();
        setTimeout(() => setLocation(destination), 500);
      } else {
        toast({
          variant: "destructive",
          title: "Kayıt Başarısız",
          description: typeof result === 'string' ? result : "Kayıt işlemi gerçekleştirilemedi.",
        });
      }
    } catch (error) {
      console.error("Register error:", error);
      toast({
        variant: "destructive",
        title: "Hata",
        description: "Bir sorun oluştu, lütfen tekrar deneyin.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    // Pencere giriş formunun React ağacı içindedir (portal olsa da olay üst forma kabarcıklanır); giriş denemesi tetiklenmesin.
    e.stopPropagation();
    if (showDemoShowcase) {
      notifyDemoReadOnly(
        "Demo modundasınız: Şifre sıfırlama işlemi kapalıdır, kartlardaki hazır şifreleri (demo123456) kullanabilirsiniz.",
      );
      setIsForgotOpen(false);
      return;
    }
    setIsForgotLoading(true);

    try {
      await authApi.forgotPassword(forgotEmail);
      
      toast({
        title: "E-posta Gönderildi",
        description: "Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.",
        className: "bg-emerald-50 border-emerald-200 text-emerald-800"
      });
      setIsForgotOpen(false);
      setForgotEmail("");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Hata",
        description: error.message || "E-posta gönderilirken bir sorun oluştu.",
      });
    } finally {
      setIsForgotLoading(false);
    }
  };

  const handleDemoQuickLogin = async (account: DemoShowcaseAccount) => {
    setDemoLoadingRole(account.key);
    try {
      const user = await demoLogin(account.key);
      if (user) {
        toast({
          title: `${account.label} Girişi Başarılı`,
          description: "Salt-okunur demo görünümüne yönlendiriliyorsunuz...",
          className: "bg-emerald-50 border-emerald-200 text-emerald-800",
        });
        const target =
          user.role === "student"
            ? "/student/dashboard"
            : user.role === "parent"
              ? "/parent/dashboard"
              : "/";
        setTimeout(() => setLocation(target), 200);
      } else {
        toast({
          variant: "destructive",
          title: "Demo Girişi Başarısız",
          description: "Demo hesabı bulunamadı veya sunucuya ulaşılamadı.",
        });
      }
    } finally {
      setDemoLoadingRole(null);
    }
  };

  const handleFillDemoCredentials = (account: DemoShowcaseAccount) => {
    const pwd = getAccountDemoPassword(account);
    setActiveTab("login");
    setLoginEmail(account.email);
    setLoginPassword(pwd);
    toast({
      title: `${account.label} Bilgileri Dolduruldu`,
      description: `${account.email} / ${pwd} giriş formuna aktarıldı.`,
    });
  };

  const handleNavigateHome = () => {
    if (isBrowserOnDemoPath() && getAppBasePath() !== "/demo") {
      exitDemoNamespace();
      return;
    }
    setLocation("/");
  };

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-[1.05fr_1fr] bg-background relative">
      {/* Navigation Controls */}
      <div className="absolute top-4 right-4 flex items-center gap-2 z-50">
        <ThemeToggle />
        <Button variant="ghost" size="icon" onClick={handleNavigateHome} className="rounded-full" title="Anasayfaya Dön">
          <Home className="h-5 w-5" />
        </Button>
      </div>

      {/* Marka paneli (yalnızca geniş ekranlarda) */}
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden p-12 text-white bg-[radial-gradient(120%_90%_at_0%_0%,hsl(255_80%_52%)_0%,hsl(240_60%_22%)_55%,hsl(235_55%_10%)_100%)]">
        <div
          aria-hidden
          className="absolute inset-0 opacity-30 [background-image:radial-gradient(rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(135deg,black,transparent_70%)]"
        />
        <div aria-hidden className="absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-fuchsia-500/30 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-white/15 ring-1 ring-white/30 backdrop-blur flex items-center justify-center">
            <span className="font-heading font-bold text-xl">Q</span>
          </div>
          <span className="font-heading text-xl font-semibold tracking-tight">QuizMaster</span>
        </div>

        <div className="relative max-w-lg space-y-8">
          <div className="space-y-4">
            <h1 className="font-heading text-5xl font-semibold leading-[1.05] tracking-tight">
              Ölçmek değil,
              <br />
              <span className="bg-gradient-to-r from-amber-200 via-pink-200 to-indigo-200 bg-clip-text text-transparent">
                öğrenmeyi görmek.
              </span>
            </h1>
            <p className="text-base text-white/70 leading-relaxed">
              Sınav hazırlayın, sonuçları sınıf ve öğrenci bazında izleyin, gelişimi tek ekrandan takip edin.
            </p>
          </div>

          <ul className="space-y-3 text-sm text-white/85">
            {[
              { icon: BarChart3, text: "Sınıf ve öğrenci bazlı anlık analiz" },
              { icon: Users, text: "Öğretmen, öğrenci ve veli için ayrı paneller" },
              { icon: Trophy, text: "Başarıyı görünür kılan sonuç raporları" },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="h-8 w-8 rounded-lg bg-white/10 ring-1 ring-white/20 flex items-center justify-center">
                  <Icon className="h-4 w-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        {/* Süs amaçlı örnek soru kartı */}
        <motion.div
          aria-hidden
          animate={reduceMotion ? undefined : { y: [0, -8, 0] }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          className="relative w-full max-w-sm rounded-2xl bg-white/10 ring-1 ring-white/25 backdrop-blur-md p-5 shadow-2xl"
        >
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-white/60">
            <span>Soru 4 / 10</span>
            <span>00:42</span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full w-[40%] rounded-full bg-gradient-to-r from-amber-300 to-pink-300" />
          </div>
          <p className="mt-4 font-medium">Işığın boşluktaki yaklaşık hızı kaçtır?</p>
          <div className="mt-3 space-y-2 text-sm">
            <div className="rounded-lg bg-white/5 ring-1 ring-white/10 px-3 py-2 text-white/75">3 × 10⁶ m/s</div>
            <div className="flex items-center justify-between rounded-lg bg-emerald-400/20 ring-1 ring-emerald-300/50 px-3 py-2">
              <span>3 × 10⁸ m/s</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
            </div>
          </div>
        </motion.div>
      </aside>

      {/* Form sütunu */}
      <main className="relative flex flex-col items-center justify-center gap-6 px-4 py-16 overflow-hidden">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 [background-image:radial-gradient(hsl(var(--border))_1px,transparent_1px)] [background-size:24px_24px] [mask-image:radial-gradient(60%_60%_at_50%_40%,black,transparent)]"
        />
      <Card className="w-full max-w-md border-border/60 shadow-xl shadow-primary/5 bg-card">
        <CardHeader className="space-y-1.5 pb-2">
          <div className="lg:hidden mb-2 h-11 w-11 rounded-xl bg-primary flex items-center justify-center text-primary-foreground shadow-lg shadow-primary/30">
            <span className="font-heading font-bold text-xl">Q</span>
          </div>
          <CardTitle className="text-3xl font-semibold font-heading tracking-tight">
            {activeTab === "register" ? "Hesap oluşturun" : "Tekrar hoş geldiniz"}
          </CardTitle>
          <CardDescription>
            {activeTab === "register"
              ? "Birkaç adımda öğrenme platformuna katılın."
              : "Devam etmek için hesabınızla giriş yapın."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "login" | "register")} className="w-full">
            <TabsList className={`grid w-full mb-6 ${registrationEnabled ? "grid-cols-2" : "grid-cols-1"}`}>
              <TabsTrigger value="login">Giriş Yap</TabsTrigger>
              {registrationEnabled && (
                <TabsTrigger value="register">
                  {showDemoShowcase ? "Kayıt Ol (Demo Kapalı)" : "Kayıt Ol"}
                </TabsTrigger>
              )}
            </TabsList>
            
            <TabsContent value="login">
              <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">E-posta</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input 
                      id="email" 
                      type="text" 
                      placeholder="ad@ornek.com" 
                      className="pl-9" 
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">Şifre</Label>
                    
                    <Dialog open={isForgotOpen} onOpenChange={setIsForgotOpen}>
                      <DialogTrigger asChild>
                        <button type="button" className="text-xs text-primary hover:underline">Unuttum?</button>
                      </DialogTrigger>
                      <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                          <DialogTitle>Şifremi Unuttum</DialogTitle>
                          <DialogDescription>
                            E-posta adresinizi girin, size şifre sıfırlama bağlantısı gönderelim.
                          </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={(e) => void handleForgotPassword(e)} className="space-y-4">
                          <div className="space-y-2">
                            <Label htmlFor="forgot-email">E-posta Adresi</Label>
                            <div className="relative">
                              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                              <Input 
                                id="forgot-email" 
                                type="email" 
                                placeholder="ad@ornek.com" 
                                className="pl-9"
                                value={forgotEmail}
                                onChange={(e) => setForgotEmail(e.target.value)}
                                required 
                              />
                            </div>
                          </div>
                          <DialogFooter>
                            <Button className="w-full" type="submit" disabled={isForgotLoading}>
                              {isForgotLoading ? (
                                <>
                                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                  Gönderiliyor...
                                </>
                              ) : (
                                "Sıfırlama Bağlantısı Gönder"
                              )}
                            </Button>
                          </DialogFooter>
                        </form>
                      </DialogContent>
                    </Dialog>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input 
                      id="password" 
                      type="password" 
                      placeholder="••••••••" 
                      className="pl-9"
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      required 
                    />
                  </div>
                </div>
                <Button className="w-full" type="submit" disabled={isLoading}>
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Giriş Yapılıyor...
                    </>
                  ) : (
                    <>
                      Giriş Yap <ArrowRight className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
                {!showDemoShowcase && (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full text-xs"
                    onClick={() => enterDemoNamespace()}
                  >
                    <Sparkles className="mr-2 h-3.5 w-3.5 text-indigo-600" />
                    Canlı Demo Hesaplarını Göster (4 Rol)
                  </Button>
                )}
                </form>
                </TabsContent>            
            <TabsContent value="register">
              <form onSubmit={(e) => void handleRegister(e)} className="space-y-4">
                {showDemoShowcase && (
                  <div
                    data-testid="demo-register-blocked-banner"
                    className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50/90 dark:border-amber-800 dark:bg-amber-950/60 p-3 text-xs text-amber-950 dark:text-amber-100"
                  >
                    <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                    <div>
                      <p className="font-bold">Demo Modunda Yeni Kayıt Kapalıdır</p>
                      <p className="mt-0.5 text-[11px] opacity-90">
                        Demo vitrin ortamında veritabanına yeni kullanıcı eklenemez. Uygulamayı incelemek için sağdaki 4 hazır demo rol hesabını kullanabilirsiniz.
                      </p>
                    </div>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="reg-name">Ad Soyad</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input 
                      id="reg-name" 
                      placeholder="Adınız Soyadınız" 
                      className="pl-9" 
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      disabled={showDemoShowcase}
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reg-email">E-posta</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input 
                      id="reg-email" 
                      type="email" 
                      placeholder="ad@ornek.com" 
                      className="pl-9" 
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      disabled={showDemoShowcase}
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reg-password">Şifre</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input 
                      id="reg-password" 
                      type="password" 
                      placeholder="••••••••" 
                      className="pl-9"
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      disabled={showDemoShowcase}
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reg-confirm-password">Şifreyi Onayla</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input 
                      id="reg-confirm-password" 
                      type="password" 
                      placeholder="••••••••" 
                      className="pl-9"
                      autoComplete="new-password"
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      disabled={showDemoShowcase}
                      required
                    />
                  </div>
                </div>

                <div className="p-3 bg-muted/50 rounded-lg text-xs text-muted-foreground text-center">
                  <p>Kayıt olduktan sonra <strong>Öğrenci</strong> rolüyle başlayacaksınız.</p>
                  <p className="mt-1">Rol değişikliği sadece yönetici tarafından yapılabilir.</p>
                </div>
                <div className="pt-2">
                  <Button
                    className="w-full"
                    type={showDemoShowcase ? "button" : "submit"}
                    disabled={isLoading}
                    data-testid="register-submit-button"
                    onClick={
                      showDemoShowcase
                        ? () =>
                            notifyDemoReadOnly(
                              "Demo modundasınız: Yeni kullanıcı kaydı yapılamaz, lütfen sağdaki hazır demo hesaplarını kullanın.",
                            )
                        : undefined
                    }
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Hesap Oluşturuluyor...
                      </>
                    ) : showDemoShowcase ? (
                      "Demo Modunda Kayıt Kapalıdır"
                    ) : (
                      "Kayıt Ol ve Başla"
                    )}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground text-center mt-2">
                  Kayıt olarak Kullanım Koşulları ve Gizlilik Politikasını kabul etmiş olursunuz.
                </p>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {showDemoShowcase && (
        <Card
          data-testid="demo-showcase-panel"
          className="w-full max-w-xl shadow-2xl border-indigo-200/70 dark:border-indigo-900/60 backdrop-blur-sm bg-card/95"
        >
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <Eye className="h-4 w-4" />
              <span>Canlı Demo Vitrin Modu (Salt Okunur)</span>
            </div>
            <CardTitle className="text-xl font-bold">
              Hazır Rol Hesaplarıyla Uygulamayı İnceleyin
            </CardTitle>
            <CardDescription className="text-xs leading-relaxed">
              Aşağıdaki 4 hazır demo hesabından birini seçerek ilgili rolün tüm dashboard, analiz ve rapor ekranlarını gerçek okul verileriyle gezebilirsiniz. Demo modunda veri değiştirme ve silme işlemleri simülasyon amaçlı engellenir.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid sm:grid-cols-2 gap-3">
            {demoAccounts.map((account) => {
              const isBusy = demoLoadingRole === account.key;
              return (
                <div
                  key={account.key}
                  data-testid={`demo-card-${account.key}`}
                  className="flex flex-col justify-between rounded-xl border border-border/80 bg-muted/30 p-3.5 space-y-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-foreground">{account.label}</span>
                      <span className="rounded-md bg-indigo-100 dark:bg-indigo-950 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
                        {account.key}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-snug">
                      {account.description}
                    </p>
                    <div className="rounded-lg bg-background/90 border border-border/60 px-2.5 py-1.5 text-[11px] font-mono space-y-0.5">
                      <div className="truncate" title={account.email}>
                        <span className="text-muted-foreground">E-posta: </span>
                        <span className="font-semibold">{account.email}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Şifre: </span>
                        <span className="font-semibold" data-testid={`demo-password-${account.key}`}>
                          {getAccountDemoPassword(account)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      className="flex-1 h-8 text-xs font-bold"
                      disabled={Boolean(demoLoadingRole)}
                      data-testid={`demo-login-${account.key}`}
                      onClick={() => void handleDemoQuickLogin(account)}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        "Hemen İncele"
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 text-xs"
                      disabled={Boolean(demoLoadingRole)}
                      data-testid={`demo-fill-${account.key}`}
                      onClick={() => handleFillDemoCredentials(account)}
                    >
                      Forma Doldur
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
      </main>
    </div>
  );
}
