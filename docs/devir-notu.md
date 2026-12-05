# QuizMaster — Devir Notu (29 Kasım 2026)

Bu not, projede sonradan çalışacak kişi ya da yapay zekâ ajanı içindir. Ajan için proje düzeyi yönergeler (komutlar, kod kuralları, git/PR akışı, dokunulmayanlar) kökteki [`CLAUDE.md`](../CLAUDE.md) dosyasındadır; her oturum önce onu ve bu notu okumalıdır. Okuma sırası: **bu not** (güncel durum ve açık işler) → [`gelistirme-gecmisi.md`](gelistirme-gecmisi.md) (alınan kararlar, tuzaklar, silinen belgeler) → [`guvenlik-ve-bakim.md`](guvenlik-ve-bakim.md) (güvenlik düzeltmeleri ve görev/PR tablosu).

> Doğrulama notu: Bilgiler kod okunarak, testlerle ve gerçek çalıştırmalarla doğrulandı. Arşiv/akademik yıl, AI yönetimi ve istemci sayfalarının çoğu ayrıntılı incelenmedi; oralar için kodu ve ilgili kılavuzu okuyun.

## 1. Durum

- Depoda **tek dal (`main`)** vardır; yerel ve uzak aynıdır. Açık PR yok. Yol haritasındaki bütün görevler (G, S, P, T) ve sonrasındaki işler (#67–#86) birleşiktir.
- 29 Kasım'da depo temizlendi: eski dallar, graphify çıktıları, tarihsel tasarım belgeleri, 37 ölü betik ve `demo/` kaldırıldı (neden ve geri alma komutları için [gelistirme-gecmisi.md](gelistirme-gecmisi.md) bölüm 5).
- Uygulama yalnız geliştirici makinesinden erişilebilir (`mode: localhost`, `HOST=127.0.0.1`); okul ağına/internete açılmadı.

Kullanıcının verdiği kararlar:

| Konu | Karar |
|---|---|
| Açık kayıt (S-03) | `ALLOW_SELF_REGISTRATION`, varsayılan **açık**; kurulum sihirbazı ve CLI de sorar |
| Parola (S-04) | Herkes için en az **8** karakter (`reset-admin` dahil) |
| Yedek (S-09) | Varsayılan **açık**, günlük, son **7**, `uploads` dahil (artımlı yansı), hedef `server/backups/auto/`. Dış kopya: günlük, son **14** (`BACKUP_OFFSITE_DIR`); kalıcı hedef NAS, **geçici** `C:\quizmaster-yedek` |
| Doğru sayısı (P-01) | Cevap kaydında hesaplanmaz; devam eden sınavda CSV'de `-`, listede `—` |
| Çevrimdışı görseller (P-04) | IndexedDB'ye **taşınmaz**, yalnız belgelenir |
| T-01 | CSV dışa aktarma, canlı sonuç ve soru havuzu rotaları silindi; `POST/PATCH /api/quizzes` **bilinçli bırakıldı** (arayüz kullanmıyor, kaydetme `PUT /api/quizzes/:id/content`; ama sunucu testleri, `teacher-quizzes-audit` e2e testi ve `production-performance-archive.mjs` kullanıyor) |
| ESLint (T-02) | Yalnız uyarı düzeyi; E2E CI'a **eklenmedi** |

## 2. Açık işler

| # | İş | Önem | Ne yapılacak |
|---|---|---|---|
| 1 | Yedeği kalıcı olarak sunucu dışına kopyalama (NAS) | **5** | NAS gelince `server/.env` içindeki `BACKUP_OFFSITE_DIR` satırını `\\sunucu\paylasim\quizmaster` ile değiştirin (kod değişmez) ve sunucuyu yeniden başlatın. Paylaşım, uygulamayı çalıştıran hesapla **yazılabilir** olmalıdır; yoksa klasör oluşturulmaz ve günlüğe `[Backup] Dış kopya başarısız` yazılır. Gerçek bir SMB paylaşımında henüz denenmedi: ilk kopyadan sonra günlükte `[Backup] Dış kopya alındı` satırını doğrulayın. **Geçici durum:** bu makinede `F:` (proje, dizüstü HDD) ve `E:` aynı fiziksel diskte; `C:` ayrı SSD. `C:` kopyası yalnız tek disk arızasına karşı korur, çalınma/yangın/fidye yazılımına karşı korumaz. |
| 2 | Açık kayıt kararı | **8** internete açıksa, **2** yalnız okul ağında | Uygulama okul ağına/internete açıldığında tek soru: **hesapları kim açabilmeli?** (A) yalnız yönetici: `.env`'e `ALLOW_SELF_REGISTRATION=false` — önerilen, kod gerekmez; (B) okul e-posta alan adı kısıtı; (C) yönetici onayı; (D) e-posta doğrulama (çalışan e-posta ayarı gerekir); (E) CAPTCHA (dış hizmet, KVKK onayı). B–E kod gerektirir. Hazır olanlar (#67): herkese açık adreste açık kayıt ve `TRUST_PROXY_HOPS=0` için başlangıç günlüğü ve "Sunucu Durumu" uyarısı, kayıt IP sınırı (15 dk'da 10 deneme). |
| 3 | Yük provasını hedef donanımda, makine boşken yeniden ölç | **6** | [`performans-ve-kapasite-raporu.md`](performans-ve-kapasite-raporu.md) bölüm 3.2: 80 öğrenci, 4.334 istek, 0 hata; cevap kaydı p95 11,04 sn, teslim p95 16,26 sn. Ölçüm yoğun kullanılan 4 çekirdekli dizüstünde, aynı anda başka işler koşarken alındı: **yorumlanamaz**. Hedef donanımda `scripts/production-performance-rehearsal.mjs` ile tekrarlayıp raporu güncelleyin. |
| 4 | Otomatik yedeğin temizliğini canlıda doğrula | **4** | "7'den fazlasını silme" canlıda hiç görülmedi (yalnız birim testi). Sunucunun **8 ayrı gün** çalışması gerekir; sonra `server/backups/auto/` içinde 7 dosya kaldığını kontrol edin. **Yedekleyici yalnız sunucu çalışırken çalışır**: sunucu kapalıysa yedek de alınmaz (21 Kasım'dan 29 Kasım'a kadar sunucu kapalıydı, hata değil). 29 Kasım 20:54'te sunucu açılınca `[Backup] Günlük yedek alındı` ve `[Backup] Dış kopya alındı` günlükte görüldü. |
| 5 | Sunucu ESLint uyarıları (~111, hepsi `warn`) | **2** | Hepsi sunucuda, çoğu `no-misused-promises` (satır içi `async` Express işleyicisi). **Gerçek hata değil:** 92 işleyicinin 86'sı `try/catch` ile başlar; kalan 6'sı eşzamanlı ya da korumadan sonra `try` açar, `ai.ts` işleyicisi `withAIOperation` içinde yakalanır; `index.ts`'te genel `unhandledRejection` günlüğü var. Seçenekler: hepsini `asyncRoute` ile sarmak (mekanik, güvenliği artırmaz), kuralı sunucu rotalarında gevşetmek (gelecekteki sarılmamış işleyiciyi yakalamayı kaybettirir) veya uyarı olarak bırakmak (**önerilen**). Yer tutucu `react-hooks` eklentisi `eslint.config.mjs` içinde; gerçek `eslint-plugin-react-hooks` kurulursa kaldırılabilir. |
| 6 | Paylaşım önizleme etiketleri | **1** | Sekme başlığı düzeltildi (`<title>` artık "QuizMaster"). `client/index.html` içindeki `og:title`/`twitter:title` hâlâ "QuizMaster - Admin Dashboard", açıklamalar İngilizce, görsel ve `twitter:site` Replit'e ait. Yalnız bağlantı paylaşım önizlemesini etkiler; okul içi kullanımda önemsiz, kullanıcı isterse ayrı iş. |
| 8 | Yüksek önemli bağımlılık uyarıları (`npm audit`) | **3** | CI yalnız `critical` seviyesinde düşer (`npm audit --omit=dev --audit-level=critical`); 3 Aralık'ta çıkan `cross-spawn` kritik uyarısı 7.1.2'ye güncellenerek kapandı. Sunucu tarafındaki `ws` uyarısı `engine.io` 6.6.13, `socket.io-adapter` 2.5.9 ve `ws` 8.23.1'e güncellenerek kapandı (yalnız kilit dosyası; yüksek uyarı 9 → 7). **Kalan 7 yüksek uyarı kapıyı düşürmez ve şimdilik düzeltilemez:** `engine.io-client` (en son 6.6.8) kendi `ws`'ini `~8.21.0`'a sabitliyor, ama `ws` yalnız Node'da kullanılır, tarayıcı paketine girmez; `tar` yalnız `sqlite3` → `node-gyp` derleme zincirinde (isteğe bağlı) ve oradaki `tar ^6`'yı yukarı çekecek yayın yok; `effect`'i `@prisma/config` 7.10.1 (en son kararlı) `3.20.0`'a sabitliyor. **`npm audit fix` kullanmayın:** `tar`'ı 6.2.1'e düşürüp yeni bir **kritik** uyarı üretiyor; `--force` ise `prisma`'yı 6.12'ye, `socket.io-client`'ı 4.2'ye düşürür. Prisma ve `sqlite3` zincirinin yeni sürümlerini zaman zaman `npm audit` ile yeniden bakın; kapı yeni bir kritik uyarıyla yeniden düşebilir. |
| 7 | Küçük notlar | **1** | `scripts/production-performance-prisma-env.test.mjs` yalnız tek kullanımlık `quizmaster-test-performance-*` kopyasında çalışacak biçimde yazıldı, CI'a bağlı değil (bilerek). `scripts/academic-migration-template.test.py` Python testi, bağlı değil. `tests/denetim-kanitlari/` (39 MB) e2e testlerinin yazdığı/okuduğu tasarlanmış kanıt klasörüdür, silmeyin. |

## 3. Öğrenilen, kodda görünmeyen şeyler

- **`getUser(id, { relations: false })`:** `requireAuth` ilişkisiz sorgu kullanır; `req.user` ilişki alanlarını (`class`, `assignedCategories`, `classes`…) **taşımaz**. Gerekiyorsa `storage.getUser(id)` ile ayrıca okuyun (`/api/auth/me` böyle yapar).
- **`requireAuth` ve `authenticate`:** Mantık beklenebilir `authenticate` fonksiyonundadır (testler bunu `await` eder); `requireAuth` onu `void` ile çağıran ince sarmalayıcıdır. `requireAuth`'u `await` eden test yazmayın.
- **Soru kimliği önbelleği (`questionIdCache`, `server/storage.ts`):** `saveResultAnswer` sınavın soru kimliklerini bellekte tutar (en çok 200 sınav). Soru yazan yeni bir yol eklerseniz `invalidateAnswerKey` çağırın.
- **Doğru sayısı:** `StudentResult.correctAnswersCount` yalnız `completeResult`'ta (teslimde) hesaplanır; devam eden sınavda 0'dır.
- **CSV hücreleri:** `-`, `=`, `+`, `@` ile başlayan hücrelere formül enjeksiyonuna karşı `'` eklenir. İstemci CSV'yi kendisi üretir (`downloadCsv`); sunucuda CSV rotası yok.
- **Otomatik yedek (`server/services/auto-backup.ts`):** better-sqlite3 çevrimiçi `backup()`; `*.tmp` + `rename` ile atomik; `uploads` yansısı artımlıdır ve kaynakta silinen dosyaları **silmez**; zaman damgası karşılaştırmasında 2 sn tolerans vardır. Ayar: `deployment-config.json` içindeki `backup` bölümü. **Dış kopya** (`syncOffsiteBackups`) yerel yedekten bağımsızdır: paylaşım o gün erişilemediyse sonraki saatlik denetimde eksikler tamamlanır; hedefin üst dizini yoksa klasör oluşturulmaz.
- **Parola kuralı:** tek kaynak `server/utils/password-policy.ts`.
- **Hata iletileri:** istemciye ham `error.message` dönmez; ayrıntı `logger.error` ile yazılır. Rotalarda `console.*` yasak (bekçi testi `no-console-in-routes.test.ts`). Sınıf hata kodları `respondToClassError` içinde toplanmıştır (`code` ve `message` ikisini de okur).
- **Prova betikleri:** `scripts/school-exam-rehearsal.mjs` ve `scripts/production-performance-rehearsal.mjs` koşu öncesi/sonrası özet karşılaştırması kullanır; silinen rotalara (`/live`, CSV) ve yazılmayan `correctAnswersCount`'a bağlı olmamalıdır.
- **Windows:** Sinyal işleyicileri (SIGTERM/SIGINT) çalışmaz; düzgün kapanış testi yalnız Linux CI'da koşar. `Stop-Process -Force` SQLite WAL kipinde veritabanını bozmaz (denendi).
- **Giriş sayfası (`client/src/pages/auth.tsx`, #80):** Sayfa testleri `client/src/test/auth-page.test.tsx` (11 test). "Şifremi unuttum" penceresi giriş formunun React ağacı içindedir; portal olsa da olay üst forma kabarcıklanır, bu yüzden `handleForgotPassword` `e.stopPropagation()` çağırır (aksi hâlde arka planda boş bilgiyle giriş denemesi yapılır ve giriş hız sınırı tüketilirdi). Form içine gömülü yeni bir diyalog eklenirse aynı kalıp gerekir. Tasarım tarayıcıda doğrulandı (masaüstü koyu/açık, mobil 375×812, kayıt sekmesi, `fetch` gözlemcisiyle "şifremi unuttum"); giriş animasyonu ilk ~1 sn metni soluk gösterir. Sunucu kapalıyken Vite proxy'si `/api/*` için 500 döner, sayfa varsayılanlarla yine açılır.
- **Yerel test zaman aşımı:** `client/src/test/admin-results.test.tsx` (ve `academic-archive-remount.test.tsx`) bu makinede ~5 sn zaman aşımıyla aralıklı düşer; `main`'de de aynı, CI'da geçer. Yalnız o düşerse CI `gh run rerun <id> --failed` ile yeniden koşturulur.
- **CI'a bağlanan eski testler:** 19 test (`test:tools`, `test:maintenance`, `test:build-startup`) daha önce hiç koşmuyordu; `vite-proxy-config.test.mjs` eski pnpm düzenini varsayıyordu ve onarıldı.

## 4. Çalışma biçimi (önceki oturumlarda geçerli olanlar; yeni oturumda kullanıcıyla teyit edin)

- Her iş ayrı dal ve ayrı PR; önce başarısız test, sonra düzeltme; Türkçe commit/PR (`fix(server): …`); commit sonuna `Co-Authored-By`, PR gövdesine `🤖 Generated with [Claude Code]`. Birleştirmeden sonra dal silinir; depoda yalnız `main` kalır.
- Birleştirme **yalnız kullanıcı onayıyla**, `--squash`. CI geçmeden birleştirilmez. Birleştirme commit'ine `[skip ci]` yazılmaz.
- **Birleştirme ve dal silmeyi zincirlemeyin:** birleştirme ağ hatasıyla düşerse silme adımı yine de çalışır ve açık PR kapanır (yaşandı). Önce `gh pr view --json state` ile `MERGED` doğrulayın, sonra dalı silin.
- **Aynı çalışma klasöründe dalı başka bir şey değiştirebilir** (editör, başka oturum). Her commit'ten önce `git branch --show-current` kontrol edin; mümkünse işi ayrı bir `git worktree` içinde yapın (Windows'ta `node_modules` için junction verin ve worktree'yi silmeden önce bağlantıyı `cmd /c rmdir` ile çözün).
- `main`'e doğrudan itme, `--force`, `git reset --hard`, `git clean -fdx` yok. Çakışmada `main` dala **merge** edilir.
- Dokunulmayanlar: `server/data/*`, `server/.env`, `server/uploads/`, `server/backups/` (kullanıcı açıkça yetki verirse ilgili ayar yazılabilir; gizli değerler okunmaz/yazdırılmaz; `data/` ve `backups/` içeriği yalnız salt okunur incelenir). `server/backups/reinstall-2026-11-07…/` içinde eski `.env` ve veritabanı vardır, silmeyin. Çalıştırılmayanlar: `db:seed`, `db:migrate`, `prisma migrate dev/reset`, `db push`, `db:reset-admin`, `db:create-admin`, `setup*`, `app:start`/`app:stop`, `maintenance`, `upgrade` (kullanıcı özel olarak izin vermedikçe). Yalnız npm; `package-lock.json` elle düzenlenmez.
- Biten yol haritası belgesi depoda yoktur; yerel arşivi `C:\quizmaster-yedek\arsiv\yol-haritasi.md` (repo dışı, commit edilmez).

## 5. Pratik notlar

- Makine yavaş: tek vitest dosyası 2–5 dk sürer. Uzun komutları arka planda çalıştırın; vitest çıktısını `head` ile kesmeyin (süreç öldürülür, özet satırı kaybolur).
- Kırık koşulardan `server/data/quizmaster-test-*` dizinleri kalabilir; testlerin kendi geçici dizinleridir, elle silinebilir. `server/data` içindeki başka dosyaya dokunmayın. `server/data/app.pid` artık `.gitignore`'dadır.
- Windows'ta `git add` silinmiş dosyanın yolunu verirseniz tüm ekleme iptal olur; silme zaten `git rm` ile hazırdır. Windows kabuğunda `git ls-files ':!yol'` gibi yol filtreleri bozulur; filtreyi betikte yapın.
- Geliştirme sunucusu kullanıcının terminalinde 5000 (API) ve 5173 (arayüz) portlarında çalışıyor olabilir; durdurmayın, bu portları testlerde kullanmayın. Yedekleyicinin çalışması için sunucunun açık olması gerekir.
