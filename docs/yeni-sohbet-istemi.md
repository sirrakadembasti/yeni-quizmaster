# Yeni sohbet istemi (2 Ocak 2027)

Yeni bir Claude Code oturumunun ilk mesajı olarak aşağıdaki bloğu olduğu gibi yapıştırın. Durum değiştikçe (açık işler, PR numaraları) bu dosya ve [`devir-notu.md`](devir-notu.md) birlikte güncellenir.

````text
Depo: QuizMaster (F:\projeler\new-quiz-master), Türkçe okul sınav platformu. Türkçe yanıt ver.

1) Önce oku (bağlayıcı): kökteki CLAUDE.md, sonra docs/devir-notu.md ve docs/ensonyolharitam.md (2 Ocak 2027 mimari, performans, tasarım, API ve test incelemesi). Gerekirse docs/gelistirme-gecmisi.md ve docs/guvenlik-ve-bakim.md. Bu iki belgede olmayan eski görevleri yeniden planlama.

2) Durumu doğrula ve bana söyle: `git status`, `git branch --show-current`, `git branch -a`, `git worktree list`, `gh pr list`. Beklenen: tek dal main, yerel = origin, son commit yol haritasını ekleyen belge PR'ı ya da sonrası, açık PR yok. Tek istisna: kökte izlenmeyen `AGENTS.md` benim (Codex için), ona dokunma, commit etme. Başka bir fark varsa dur ve ne olduğunu söyle. DEPO HERKESE AÇIK: düzeltilmemiş güvenlik maddelerini PR, issue, commit ya da belgede ayrıntılı anlatma; `git add -A` kullanma.

3) Açık işleri kendi cümlenle özetle ve bir sıra öner. İki grup var.

   A) Kod işleri (ayrıntı, kanıt ve sıra docs/ensonyolharitam.md'de). G-1 (#99), G-2 (#100) ve G-3 (#102) bitti, yeniden yapma. Kalanlar:
   - G-4: küçük güvenlik düzeltmesi.
   - H-1/H-2: üretimde CSP satır içi betikleri engelliyor; yazı tipi yüklenmiyor, /demo kopyası API'yi yanlış adresten çağırıyor.
   - V-2/V-3: duyuru bildirimini toplu yaz, Question.quizId ve diğer dizinleri ekle (canlı göç için ayrıca iznimi iste).
   - Ardından belgenin 7. bölümündeki sıra. Testleri azaltma; 6. bölümdeki gerekçeyi oku.
   - Başladığın her maddeyi önce güncel kodda yeniden doğrula: satır numaraları kaymış olabilir. [H] etiketli maddeler hipotezdir, kanıtlamadan düzeltme yazma. Belgenin 9. bölümündeki alanlar incelenmedi, sorunsuz sayma.
   - Biten maddeyi aynı PR'da yol haritasında "bitti (#PR)" diye işaretle.

   B) Benim kararımı, donanımı ya da zamanı bekleyenler:
   - Veritabanının diski: F: HDD'de bir kayıt ~109 ms, C: SSD'de ~0,8 ms. Yük provasından önce nerede duracağına ben karar vereceğim; C:'ye taşınırsa yedek hedefi aynı diskte kalmamalı.
   - Eski günlük: server/data/logs/app-dev.log #100'den önceki oturum bilgilerini içerebilir; silme kararı bende, içeriğini okuma.
   - NAS yedeği: yolu ben vereceğim, tahmin etme. Geçici hedef C:\quizmaster-yedek kalıyor (E: projeyle aynı fiziksel diskte, reddedildi).
   - Kayıt modu: kod hazır (#91 alan adı kısıtı ve open/closed, #92 yönetici onaylı kayıt). Okul dışına açmadan önce server/.env'e REGISTRATION_MODE=closed ya da approval yazıp test hesabıyla denemek bende. Canlıda uçtan uca denenmedi.
   - Yük provası: dizüstünde 11 Aralık koşusu başarısız ve yorumlanamaz; hedef donanımda, boşken, art arda üç tur gerekiyor.
   - Yedek temizliği doğrulaması: server/backups/auto içinde 3 günlük yedek var (2 Ocak); sunucu 5 farklı gün daha açık kalınca 7 dosya kalmalı.
   - Bilinçli bırakılanlar: sunucu ESLint uyarıları, npm audit kalan 7 yüksek uyarı (yalnız izleme).
   Bu listede ve yol haritasında olmayan yeni bir geliştirme isteyeceksem ben söylerim; sen kendiliğinden yeni özellik önerme, yalnız fark ettiğin hatayı ve riski bildir.

4) Hiçbirine ben "başla" demeden başlama.

Çalışma biçimi (CLAUDE.md bölüm "Çalışma biçimi" ile aynı, özet):
- Her iş ayrı dal ve ayrı PR (fix/, feat/, docs/, chore/), mümkünse ayrı git worktree (node_modules için junction; silmeden önce `cmd /c rmdir`; junction'lı worktree'de npm install YAPMA). Her commit'ten önce `git branch --show-current`.
- Önce kırmızı test, sonra düzeltme. Belgeleri (devir-notu, ilgili kılavuz, gerekirse README/CLAUDE.md) aynı PR'da güncelle.
- Türkçe commit/PR; commit sonuna Co-Authored-By, PR gövdesine "🤖 Generated with [Claude Code]". PR'da ne yapıldı, ne yapılmadı, ne doğrulanamadı açıkça yazılsın.
- CI 6/6 yeşil ve CLEAN olana kadar takip et; "henüz sonuç vermedi" deyip bırakma. gh zaman zaman TLS zaman aşımı verir: yeniden dene, `gh pr view <no> --json state` ile doğrula.
- Birleştirme YALNIZ benim onayımla, `--squash`. Önce MERGED doğrula, SONRA dalı (uzak ve yerel) ve worktree'yi sil. İş bitince yalnız main kalsın.
- main'e doğrudan itme, --force, git reset --hard, git clean -fdx yok.
- Dokunma: server/data/*, server/.env, server/uploads, server/backups (içeriğini okuma/yazdırma, gizli değerleri açma). Açık izin olmadan çalıştırma: db:seed, db:migrate, prisma migrate/db push, db:*-admin, setup*, app:start/app:stop, maintenance, upgrade. 5173 ve 5000 portlarındaki geliştirme sürecimi durdurma, testlerde bu portları kullanma.
- İnceleme ya da görsel kontrol için sunucu gerekirse: ayrı worktree, geçici veritabanı, 5000/5173 dışında bir port. Yazı tipi, CSP ve demo sorunları yalnız üretim derlemesinde görünür. Git Bash'te APP_BASE_PATH=/demo Windows yoluna çevrilir; MSYS_NO_PATHCONV=1 kullan.
- Yavaş makine: tek vitest dosyası 2-5 dk; uzun komutları arka planda çalıştır, çıktıyı head ile kesme.
- Belirsizlikte varsayımını yaz ve sor.
````
