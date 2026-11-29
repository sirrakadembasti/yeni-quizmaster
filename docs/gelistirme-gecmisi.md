# Geliştirme geçmişi ve alınan kararlar

Bu belge, tamamlanmış büyük işlerin **kalıcı bilgisini** tek yerde toplar: neyin neden öyle yapıldığı, ölçümler ve ileride tekrar yanılınmaması gereken tuzaklar. Güncel açık işler için [`devir-notu.md`](devir-notu.md), güvenlik düzeltmelerinin görev/PR tablosu için [`guvenlik-ve-bakim.md`](guvenlik-ve-bakim.md) dosyasına bakın. Ayrıntılı eski tasarım metinleri git geçmişindedir (bkz. "Silinen belgeleri geri alma").

## 1. Kurulum akışı yenileme (8 Kasım 2026, PR #4–#11)

`kurulum.bat` / `kurulum.sh` → `scripts/setup-bootstrap.mjs` → kurulum sihirbazı akışı yenilendi.

| Adım | Sonuç |
|---|---|
| Adım durumu (`installation.state.json`) | Yarıda kesilen kurulum kaldığı yerden devam eder (#4) |
| Arayüzsüz CLI (`setup:cli --yes`) | CI'da duman testi olarak koşar (#5). `--resume` ayrı bayrak olarak yapılmadı: aynı komut yeniden çalıştırılınca devam eder |
| İşlemsel yazım | Veritabanı geçici dosyada hazırlanır, `.env` geçici dosya + `rename` ile yazılır (#6) |
| Yaşam döngüsü (`app:start/stop/status/logs`) | `scripts/app.mjs` (#7) |
| Tek port | **Ters vekil** olarak yapıldı (#10): tek süreç mümkün değildi, tek port/URL/oturum sağlandı |
| Küçük kusurlar | UTC yedek adı yerel saate çevrildi; yanıltıcı yönlendirme metni düzeltildi (#8) |

## 2. Paket yöneticisi katmanı ve npm geçişi (8–16 Kasım 2026, PR #12–#34)

**Karar:** varsayılan paket yöneticisi **npm 11+**; **pnpm kaldırıldı** (#21), **Bun** doğrulandı (#24–#26: bağımlılık algısı, yükseltme, CI'da Bun işi). Tek kilit dosyası `package-lock.json`; elle düzenlenmez.

- Katman: `scripts/package-manager.mjs` ve `scripts/pm.mjs`; başlatıcı, sihirbaz, yükseltme ve CLI buna bağlıdır.
- Ölçümler: npm ağacı sıfırdan çözümlemede 12 açık (1 kritik) veriyordu; `overrides` ile 5 yüksek, 0 kritik; Zod 4 ve Prisma 7 sonrası **0 açık**. Eski pnpm kilidi 18 açık gösteriyordu. `npm ci` CI'da ≈ 30 sn.
- CI'a ilk kez sunucu ve istemci testleri girdi (#17); `npm audit --omit=dev --audit-level=critical` kapısı vardır.

**Bilinmesi gerekenler**
- **`npm exec` desteklenmez.** Yerel bin yoksa kayıt defterinden aynı adlı alakasız bir paketi (`tsc`) indirip çalıştırabildiği ölçüldü. Yerine `resolveLocalBin` (bin dosyasını bulup Node ile çalıştırır) ve `package.json` betikleri kullanılır.
- Eski pnpm kurulumları: `node_modules/.pnpm` "legacy" sayılır ve npm'e geçilir (`npm ci` yeniden kurar).
- Birleştirme commit'lerine **`[skip ci]` yazılmaz**: bu ifade squash gövdesinde bile CI'yı atlatır (PR #28'de yaşandı). Depo özelken Actions kotası bitmişti (9 Kasım'a kadar); depo herkese açık olunca kota sorunu kalktı ve her PR CI'dan geçer.

## 3. Bağımlılık yükseltmeleri: Zod 4 (#31) ve Prisma 7 (#32)

Zod 4.6.7 / `zod-validation-error` 5.0.0 ve Prisma 7.10.1 ile açık kalan yüksek güvenlik bulgusu kapandı (16 Kasım 2026). Prisma 7'de bilinmesi gerekenler:

- `schema.prisma` içindeki `datasource.url` kalktı; bağlantı adresi `server/prisma.config.ts` içindedir. İstemci çalışma zamanında `utils/sqlite-runtime.ts` içindeki bağdaştırıcıyla bağlanır.
- **Göreli SQLite yolu:** Prisma 6, `file:../data/quiz.db` gibi yolları `schema.prisma` dizinine (`server/prisma`) göreli çözerdi; Prisma 7 yapılandırma dosyasının dizinine (`server`) göreli çözer. Düzeltilmeseydi `db:deploy` mevcut kurulumlarda yanlış bir dosyayı (`<kök>/data/quiz.db`) migrate ederdi. `prisma.config.ts` yolu eski kurala göre mutlak hâle getirir; çalışma zamanı çözümleyicisi (`utils/sqlite-runtime-config.ts`) ile aynı kuraldır.
- `DATABASE_URL` yoksa `generate` (temiz kurulumdaki postinstall) çalışır; `migrate`/`db` komutları açık bir hatayla durur, sessizce varsayılan dosya yaratmaz.
- İstemci yerel sorgu motoru indirmez (WASM sorgu derleyicisi); `@prisma/engines` postinstall indirmesi ve `PRISMA_QUERY_ENGINE_LIBRARY` gerekmez.
- İstemci `$transaction` için `maxWait` değerini kendisi uygular (varsayılan 2 sn, aşılırsa P2028). Tek yazıcılı SQLite bağlantısında uzun arşiv işlemleri bunu aşabileceğinden varsayılan `maxWait` 130 sn'dir; çağrı başına verilen `maxWait` geçerlidir.

## 4. Yol haritası görevleri ve sonrası (20–29 Kasım 2026)

Güvenlik (G), sağlamlaştırma (S), performans (P) ve temizlik (T) görevleri tamamlandı; görev başına PR numaraları [`guvenlik-ve-bakim.md`](guvenlik-ve-bakim.md) tablosundadır. Sonrasında:

| Konu | Sonuç | PR |
|---|---|---|
| Açık kayıt | Herkese açık adreste açık kayıt ve `TRUST_PROXY_HOPS=0` için başlangıç günlüğü ve "Sunucu Durumu" uyarısı; kayıt IP sınırı için proxy/`X-Forwarded-For` testleri | #67 |
| `reset-admin` parolası | Alt sınır ortak politikadan (8 karakter) | #68 |
| Duyuru silme | Öğretmen kendi duyurusunu arayüzden silebilir | #70 |
| Dış yedek | `BACKUP_OFFSITE_DIR` ile yedek ağ paylaşımına/ayrı diske kopyalanır, hedefte son 14 | #71 |
| Soru havuzu | Arayüzün kullanmadığı `/api/question-bank` rotaları silindi (`QuestionBank` tablosu yıllık arşivde kullanıldığı için kaldı) | #76 |
| ESLint | `requireAuth` `void` döndüren sarmalayıcı (`authenticate` beklenebilir mantık); istemci `void` düzeltmeleri; uyarılar 302 → ~111 | #79, #81 |
| Giriş sayfası | Yeniden tasarım, ilk 11 sayfa testi; "şifremi unuttum" penceresinin giriş formunu da tetiklemesi hatası düzeltildi (`e.stopPropagation()`) | #80 |

## 5. Depo temizliği (29 Kasım 2026)

Amaç: işlevsiz ve kafa karıştıran dosya/dizinleri ve eski dalları kaldırıp tek dalda (`main`) güncel bir depo bırakmak.

**Silinenler ve nedenleri** (hepsi git geçmişinde; son commit'i `081df30`):

| Silinen | Neden |
|---|---|
| `graphify-out/` (11 MB), `docs/graphify-mimari-haritasi.md`, 3 `scripts/graphify-*-visual.mjs` | 17 Kasım'dan kalma üretilmiş harita; sonraki değişikliklerle eskidi, `.gitignore` artık `graphify-out/` yok sayar |
| `docs/npm-gecis-tasarimi.md`, `docs/kurulum-yenileme-tasarimi.md`, `docs/dokumantasyon-inceleme.md` | Uygulanmış tasarım kayıtları ve bir güncellik denetim raporu; kalıcı bilgileri yukarıda |
| 37 betik ve 6 test (`scripts/`): `teacher-audit-*`, `student-audit-*`, `parent-audit-*`, `integration-*`, `ai-upgrade-*`, `production-performance-*` (yalnız `-rehearsal`, `-archive`, `-browser`, `-browser-api`, `-bundle`, `-guard`, `-http`, `-seed` kalır), `sqlite-*-probe`, `*.py` doğrulayıcılar | Ekim–Kasım denetim kampanyalarının tek kullanımlık araçları; `package.json`, CI, kod ve belgelerden hiçbir canlı giriş noktasından erişilemiyordu |
| `demo/` (10 dosya) | Kod bu dizini okumuyordu; yalnız `demo/demo-vitrin-hesaplari.md` (4 vitrin hesabı) kaldı |

**Korunanlar:** `tests/denetim-kanitlari/` (39 MB, e2e testlerinin ve betiklerin yazdığı/okuduğu tasarlanmış kanıt klasörü) ve `docs/denetim-raporlari/`.

**Test bağlama:** CI'da hiç koşmayan ama canlı kodu sınayan 19 test `npm run test:tools`, `test:maintenance` ve `test:build-startup` komutlarına bağlandı. `vite-proxy-config.test.mjs` eski pnpm düzenini (`client/node_modules/vite`) varsayıyordu; onarıldı. `production-performance-prisma-env.test.mjs` yalnız tek kullanımlık `quizmaster-test-performance-*` dışa aktarma kopyasında çalışacak biçimde yazıldığından bağlanmadı; `academic-migration-template.test.py` Python testi olduğundan bağlanmadı.

**Dallar:** 37 yerel ve 31 uzak dal (hepsi birleşmiş PR dalları) ile iki terk edilmiş oturum worktree'si kaldırıldı. Hiçbirinde birleşmemiş iş yoktu (her dal ucu kendi PR'ının atasıydı). Depoda yalnız `main` vardır.

**Silinen belgeleri/betikleri geri alma:**

```powershell
git show 081df30:docs/npm-gecis-tasarimi.md
git show 081df30:scripts/teacher-audit-runner.mjs
git checkout 081df30 -- demo/
```
