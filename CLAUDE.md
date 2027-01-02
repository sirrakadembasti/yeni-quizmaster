# QuizMaster: Claude için proje yönergeleri

Bu dosya, bu depoda çalışan yapay zekâ ajanı içindir. Kullanıcının genel kuralları (`~/.claude/CLAUDE.md`: kodlamadan önce düşün, önce sadelik, cerrahi değişiklik, hedef odaklı yürütme) burada da geçerlidir ve burada tekrarlanmaz.

**Her oturumun ilk işi:** [`docs/devir-notu.md`](docs/devir-notu.md) dosyasını oku. Güncel durum, **açık işler** (önem puanlı), kullanıcı kararları, öğrenilmiş tuzaklar ve çalışma kuralları orada. Kararların gerekçesi ve silinen belgelerin geri alınışı için [`docs/gelistirme-gecmisi.md`](docs/gelistirme-gecmisi.md); güvenlik düzeltmelerinin görev/PR tablosu için [`docs/guvenlik-ve-bakim.md`](docs/guvenlik-ve-bakim.md). Devir notunda olmayan eski görevleri yeniden planlama.

## Proje

Türkçe bir okul sınav platformu: dört rol (`admin`, `teacher`, `student`, `parent`), sınav/anket, sonuç raporları, akademik yıl arşivi, AI destekli soru üretimi, çevrimdışı sınav, salt okunur demo vitrini. npm workspaces: `client/` ve `server/`.

- **İstemci:** React 19, Vite 7, TanStack Query, Wouter, Tailwind/shadcn bileşenleri; testler Vitest + Testing Library. Geliştirmede `http://127.0.0.1:5173`.
- **Sunucu:** Express 4 (async hatalar **otomatik yakalanmaz**), Socket.IO, Prisma 7 + better-sqlite3 (SQLite, WAL), Zod 4. Geliştirmede `http://127.0.0.1:5000`. Vite `/api` isteklerini sunucuya vekiller; sunucu kapalıyken `/api/*` 500 döner.
- **Dil:** Arayüz, hata iletileri, yorumlar, belgeler ve commit/PR metinleri **Türkçe**, tanımlayıcılar İngilizce. Türkçe karakterleri (ç ğ ı İ ö ş ü) eksiksiz yaz; ASCII'ye çevirme.
- **Gereksinim:** Node 22.18+ veya 24.11+, npm 11+. Yalnız npm kullan; `package-lock.json` elle düzenlenmez. `npm exec` kullanma (alakasız paket indirebilir).

## Dizin haritası

| Yol | İçerik |
|---|---|
| `server/index.ts`, `socket.ts`, `storage.ts` | Giriş noktası, canlı bağlantı, tüm veri erişimi (`storage`, çok büyük dosya) |
| `server/api-routes/` | Rota grupları (`auth`, `quiz`, `user`, `class`, `admin`, `archive` …); `routes.ts` bağlar |
| `server/middleware/` | `auth` (`requireAuth`/`authenticate`/`requireRole`), `csrf`, `demo-guard`, `annual-capture-guard` … |
| `server/services/` | İş mantığı: otomatik yedek, AI, arşiv, parola sıfırlama, e-posta kuyruğu |
| `server/utils/` | `logger`, `password-policy`, `async-route`, `class-errors`, `registration`, `deployment-config` … |
| `server/prisma/` | Şema, migrasyonlar, `create-admin`, `reset-admin`, demo hazırlama |
| `server/setup-wizard/` | Kurulum sihirbazı ve arayüzsüz CLI |
| `client/src/pages/`, `components/`, `lib/`, `context/` | Rol bazlı sayfalar, ortak bileşenler, API istemcisi ve çevrimdışı sınav, kimlik bağlamı |
| `scripts/` | Kurulum, yaşam döngüsü (`app.mjs`), bakım/yükseltme, derleme, sınav provası betikleri ve testleri |
| `tests/e2e/`, `tests/denetim-kanitlari/` | Playwright testleri ve bunların yazdığı kanıt çıktıları (**silme**, tasarlanmış kanıt klasörü) |
| `docs/` | Kılavuzlar, işletim belgeleri, devir notu, geliştirme geçmişi, `denetim-raporlari/` |

## Doğrulama komutları

Değişikliğin türüne göre ilgili olanları çalıştır; CI altı kontrol koşar (kurulum testleri ×3 işletim sistemi, tip denetimi + ESLint, birim testleri, Bun).

```powershell
npm run type-check --workspace=server        # tsc --noEmit
npm run type-check --workspace=client
npm run test --workspace=server -- <dosya>   # vitest; TEK dosya 2-5 dk sürebilir, tümünü yerelde koşma
npm run test --workspace=client -- --run <dosya>
npm run lint                                 # ESLint, yalnız uyarı; hata yok, ~111 sunucu uyarısı bilinen/zararsız
npm run test:setup; npm run test:upgrade; npm run test:maintenance; npm run test:build-startup; npm run test:tools
```

Yavaş makine: uzun komutları arka planda çalıştır, vitest çıktısını `head` ile kesme (süreç ölür, özet satırı kaybolur). `client/src/test/admin-results.test.tsx` ve `academic-archive-remount.test.tsx` yerelde zaman aşımıyla aralıklı düşer; `main`'de de aynı, CI'da geçer. GitHub (`gh`) zaman zaman `TLS handshake timeout` verir: birleştirme/CI sorgusunu yeniden dene, sonucu `gh pr view <no> --json state` ile doğrula.

Yük provası (yalnız kullanıcı isterse; makineyi yükler): `npm run build --workspace=client`, sonra argümansız `node scripts/school-exam-rehearsal.mjs` (arka planda). Bıraktığı `server/data/quizmaster-test-academic-performance-*` klasörünü (yalnız onu, kullanıcıya sorarak) sil. Anlamlı sonuç yalnız hedef donanımda, makine boşken alınır.

## Kod kuralları ve tuzaklar (ayrıntı: devir notu bölüm 3)

- Rotalarda `console.*` yasak, `logger` kullan (bekçi testi var). İstemciye ham `error.message` dönme.
- Yeni `async` rota işleyicisi `try/catch` ile ya da `asyncRoute(...)` ile sarılı olmalı (Express 4).
- `requireAuth` ilişkisiz kullanıcı yükler: `req.user` `class`, `assignedCategories` gibi alanları **taşımaz**; gerekirse `storage.getUser(id)`. `requireAuth`'u `await` eden test yazma; `authenticate` beklenebilir sürümdür.
- Parola alt sınırı tek kaynak `server/utils/password-policy.ts` (8 karakter).
- Soru yazan yeni bir yol eklersen `invalidateAnswerKey` çağır. Doğru sayısı yalnız teslimde (`completeResult`) hesaplanır.
- Form içine gömülü diyalogda olay üst forma kabarcıklanır (`e.stopPropagation()`; bkz. `auth.tsx`).
- Prisma 7: SQLite yolu `prisma.config.ts` dizinine göreli çözülür; `DATABASE_URL` yoksa `migrate` açık hatayla durur (`gelistirme-gecmisi.md` bölüm 3).
- Kayıt modu: `server/utils/registration.ts`. `REGISTRATION_MODE=open|closed|approval` tanımlıysa `ALLOW_SELF_REGISTRATION`'a üstün gelir, tanınmayan değer kaydı kapatır; `REGISTRATION_ALLOWED_DOMAINS` tam eşleşmeli alan adı kısıtıdır (e-posta sahipliğini doğrulamaz). Onaylı modda "bekleyen kayıt" = `isActive=false` ve `deactivatedAt` boş öğrenci (şema değişmedi); bekleyen hesap `getAllUsers`'ta görünmez, onay/ret `/api/users/pending-registrations` uçlarından.
- Yedekleyici yalnız sunucu çalışırken çalışır. Birleştirme commit'ine `[skip ci]` yazma.

## Çalışma biçimi

1. **Başlamadan:** `git status` ve `git branch --show-current` bak; devir notundaki ilgili açık işi oku. Belirsizse varsayımı yaz, sor.
2. **Ayrı dal ve ayrı PR** (`fix/…`, `feat/…`, `docs/…`, `chore/…`), `main`'den. Aynı klasörde dalı başka şey (editör, başka oturum) değiştirebilir: commit'ten önce dalı yeniden kontrol et; mümkünse işi ayrı `git worktree` içinde yap (Windows'ta `node_modules` için junction ver, worktree'yi silmeden önce bağlantıyı `cmd /c rmdir` ile çöz).
3. **Önce kırmızı test, sonra düzeltme:** hatayı yeniden üreten test yaz, başarısızlığını gör, düzelt, geçtiğini gör. Değişen her satır isteğe dayanmalı; bozuk olmayanı refactor etme.
4. **Belgeleri aynı PR'da güncelle:** davranış değişirse ilgili kılavuzu, açık iş değişirse `docs/devir-notu.md`'yi (ve gerekirse `README.md`) güncelle; bağlantılar kopmasın.
5. **PR:** Türkçe başlık/açıklama (`fix(server): …`), commit sonuna `Co-Authored-By`, PR gövdesine `🤖 Generated with [Claude Code]`. Ne yapıldı, **ne yapılmadı, ne doğrulanamadı** açıkça yazılır ("denetlenmedi", "canlıda denenmedi" gibi). CI 6/6 yeşil ve `CLEAN` olmadan birleştirme istenmez; CI'ı bitene kadar takip et, "henüz sonuç vermedi" deyip bırakma.
6. **Birleştirme yalnız kullanıcı onayıyla**, `--squash`. Birleştirme ile dal silmeyi **zincirleme:** önce `gh pr view <no> --json state` ile `MERGED` doğrula, sonra dalı (uzak ve yerel) sil. Açık PR'ın dalını silmek PR'ı kapatır.
7. **Bitince:** depoda yalnız `main` kalır, yerel = `origin`. Geçici worktree'leri kaldır.
8. Çakışmada `main` dala **merge** edilir. `main`'e doğrudan itme, `--force`, `git reset --hard`, `git clean -fdx` yok.

## Dokunulmayanlar ve izin gerektirenler

- `server/data/*`, `server/.env`, `server/uploads/`, `server/backups/` (içinde eski `.env` ve veritabanı olan `reinstall-…/` dahil): salt okunur incele, **gizli değerleri okuma/yazdırma**. Kullanıcı açıkça yetki verirse ilgili ayar yazılabilir.
- Kullanıcı özel olarak izin vermedikçe çalıştırma: `db:seed`, `db:migrate`, `prisma migrate dev/reset`, `db push`, `db:reset-admin`, `db:create-admin`, `setup*`, `app:start`/`app:stop`, `maintenance`, `upgrade`. Sunucuyu başlatmak canlı veritabanında e-posta/saklama işçilerini de çalıştırır.
- Kullanıcının 5173 (arayüz) ve 5000 (API) portlarındaki geliştirme sürecini durdurma, testlerde bu portları kullanma.
- Git'te olmayan dosyaları silmeden önce sor ya da arşivle. Başkasının PR'ına, dalına, yayınlanmamış çalışmasına dokunma; gerekiyorsa yorum ekle.

## Açık işler (kısa özet; güncel ve ayrıntılı liste devir notunda)

**2 Ocak 2027 incelemesinin bulguları** (güvenlik, hata, performans, tasarım, test) ve önerilen sıra: [`docs/ensonyolharitam.md`](docs/ensonyolharitam.md). G-1 (#99), G-2 (#100), G-3 (#102), G-4 (#103), H-1 (#104), H-2 (#105), H-8 (#106), H-5/H-6/H-7/H-9 (#107), V-2 (#108), V-3'ün kodu (#109; canlı göç bekliyor), H-4 (#110), V-4 (#111) ve T-1–T-4 (#112) bitti; kalanlar onay bekler. Aşağıdakiler kullanıcı kararı, donanım ya da zaman bekler. Kullanıcı istemeden hiçbirini başlatma, önce sor:

1. **NAS:** gelince `.env`'deki `BACKUP_OFFSITE_DIR` satırını değiştir (geçici hedef `C:\quizmaster-yedek` **kalıyor**; `E:` projeyle aynı fiziksel diskte, bu yüzden reddedildi). Yolu kullanıcı verir, tahmin etme.
2. **Kayıt modu kararı:** okul ağı dışına açmadan önce kullanıcı `server/.env`'e `REGISTRATION_MODE=closed` ya da `approval` yazar ve bir test hesabıyla dener (kod hazır, #91/#92; canlıda uçtan uca denenmedi).
3. **Yük provası:** dizüstündeki 11 Aralık koşusu başarısız ve yorumlanamaz (teslim aşamasında 17/80 istek 30 sn sınırını aştı). Hedef donanımda, boşken, art arda üç tur gerekir.
4. **Yedek temizliği doğrulaması:** `server/backups/auto` içinde şu an 3 günlük yedek var (2 Ocak); sunucu 5 farklı gün daha açık kalınca 7 dosya kaldığı görülmeli.
5. Bilinçli bırakılanlar: sunucu ESLint uyarıları, `npm audit` kalan 7 yüksek uyarı (izleme), `AGENTS.md` (Codex için kullanıcının kendi dosyası, izlenmiyor, dokunma).
