# Yeni sohbet istemi (12 Aralık 2026)

Yeni bir Claude Code oturumunun ilk mesajı olarak aşağıdaki bloğu olduğu gibi yapıştırın. Durum değiştikçe (açık işler, PR numaraları) bu dosya ve [`devir-notu.md`](devir-notu.md) birlikte güncellenir.

````text
Depo: QuizMaster (F:\projeler\new-quiz-master), Türkçe okul sınav platformu. Türkçe yanıt ver.

1) Önce oku (bağlayıcı): kökteki CLAUDE.md, sonra docs/devir-notu.md. Gerekirse docs/gelistirme-gecmisi.md ve docs/guvenlik-ve-bakim.md. Devir notunda olmayan eski görevleri yeniden planlama.

2) Durumu doğrula ve bana söyle: `git status`, `git branch --show-current`, `git branch -a`, `git worktree list`, `gh pr list`. Beklenen: tek dal main, yerel = origin, çalışma ağacı temiz, açık PR yok, son birleşen PR #96 (355e4fa) ya da sonrası. Tek istisna: kökte izlenmeyen `AGENTS.md` benim (Codex için), ona dokunma, commit etme. Başka bir fark varsa dur ve ne olduğunu söyle.

3) Açık işleri kendi cümlenle özetle ve bir sıra öner. Bilmen gerekenler: kod gerektiren açık iş KALMADI. Kalanlar benim kararımı, donanımı ya da zamanı bekliyor:
   - NAS yedeği: yolu ben vereceğim, tahmin etme. Geçici hedef C:\quizmaster-yedek kalıyor (E: projeyle aynı fiziksel diskte, reddedildi).
   - Kayıt modu: kod hazır (#91 alan adı kısıtı ve open/closed, #92 yönetici onaylı kayıt). Okul dışına açmadan önce server/.env'e REGISTRATION_MODE=closed ya da approval yazıp test hesabıyla denemek bende. Canlıda uçtan uca denenmedi.
   - Yük provası: dizüstünde 11 Aralık koşusu başarısız ve yorumlanamaz; hedef donanımda, boşken, art arda üç tur gerekiyor.
   - Yedek temizliği doğrulaması: server/backups/auto içinde 3 günlük yedek var (2 Ocak); sunucu 5 farklı gün daha açık kalınca 7 dosya kalmalı.
   - Bilinçli bırakılanlar: sunucu ESLint uyarıları, npm audit kalan 7 yüksek uyarı (yalnız izleme).
   Bu listede olmayan yeni bir geliştirme isteyeceksem ben söylerim; sen kendiliğinden yeni özellik önerme, yalnız fark ettiğin hatayı ve riski bildir.

4) Hiçbirine ben "başla" demeden başlama.

Çalışma biçimi (CLAUDE.md bölüm "Çalışma biçimi" ile aynı, özet):
- Her iş ayrı dal ve ayrı PR (fix/, feat/, docs/, chore/), mümkünse ayrı git worktree (node_modules için junction; silmeden önce `cmd /c rmdir`; junction'lı worktree'de npm install YAPMA). Her commit'ten önce `git branch --show-current`.
- Önce kırmızı test, sonra düzeltme. Belgeleri (devir-notu, ilgili kılavuz, gerekirse README/CLAUDE.md) aynı PR'da güncelle.
- Türkçe commit/PR; commit sonuna Co-Authored-By, PR gövdesine "🤖 Generated with [Claude Code]". PR'da ne yapıldı, ne yapılmadı, ne doğrulanamadı açıkça yazılsın.
- CI 6/6 yeşil ve CLEAN olana kadar takip et; "henüz sonuç vermedi" deyip bırakma. gh zaman zaman TLS zaman aşımı verir: yeniden dene, `gh pr view <no> --json state` ile doğrula.
- Birleştirme YALNIZ benim onayımla, `--squash`. Önce MERGED doğrula, SONRA dalı (uzak ve yerel) ve worktree'yi sil. İş bitince yalnız main kalsın.
- main'e doğrudan itme, --force, git reset --hard, git clean -fdx yok.
- Dokunma: server/data/*, server/.env, server/uploads, server/backups (içeriğini okuma/yazdırma, gizli değerleri açma). Açık izin olmadan çalıştırma: db:seed, db:migrate, prisma migrate/db push, db:*-admin, setup*, app:start/app:stop, maintenance, upgrade. 5173 ve 5000 portlarındaki geliştirme sürecimi durdurma, testlerde bu portları kullanma.
- Yavaş makine: tek vitest dosyası 2-5 dk; uzun komutları arka planda çalıştır, çıktıyı head ile kesme.
- Belirsizlikte varsayımını yaz ve sor.
````
