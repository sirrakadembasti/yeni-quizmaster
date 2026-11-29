# QuizMaster Üretim, Bakım, Yedekleme ve Yükseltme Kılavuzu

## 1. Güncel Bakım Özeti (5 Kasım 2026)

- **`domain/demo` Salt-Okunur İkinci Kopya:** Bağımsız `server/data/demo.db` veritabanı `npm run db:prepare-demo` ile hazırlanır (kaynak veritabanı yalnız okunur; vitrin hesapları yalnız demo kopyasına eklenir; kaynakta gerçek yönetici varsa `--allow-real-data` verilmedikçe komut hata verir) ve `npm run start:demo` (`PORT=5001`, `APP_DEMO_MODE=true`, `APP_BASE_PATH=/demo`) ile çalıştırılır. Ayrıntılar [`demo-vitrin-hesaplari.md`](demo-vitrin-hesaplari.md) belgesindedir.
- **SMTP'siz Parola Kurtarma:** E-posta erişimi olmayan kurulumlarda yönetici şifresi `npm run db:reset-admin --workspace=server` komutuyla veya yönetici panelindeki **Şifre Talepleri > Bağlantı Üret (SMTP'siz)** seçeneğiyle sıfırlanabilir.
- **İstemci Paket Bölme:** `client/vite.config.ts` içinde `manualChunks` (`vendor-react`, `vendor-ui`) ile 500 kB üzeri paket uyarısı giderilmiştir.
- **Yapay Zeka Şifreleme Anahtarı:** AI yönetimi için `20261015000100_ai_management` ve öğretmen tüketim kaydı için `20261015000200_ai_usage` migration'ları dahil toplam 25 migration uygulanmıştır. Profil kayıtlarıyla `server/data/ai-encryption.key` dosyasını birlikte koruyun; yerel yedekleme/geri yükleme (`backup`/`restore`) anahtarın kayıtları çözebildiğini de doğrular. Ayrıntılar [Yapay Zeka Yönetimi](yapay-zeka-yonetimi.md) kılavuzundadır.

## 2. Veritabanı ve Sürücü Yapısı

Uygulama Prisma 7.10.1 ve `better-sqlite3` 12.8.0 (SQLite 3.51.3) kullanır; uygulama, oturum, arşiv ve yedek bağlantıları aynı sürücüdedir. WAL ve `synchronous=FULL` dayanıklılığı korunur. Güncellemeden önce bütün uygulama ve işçi (worker) süreçlerini durdurun, doğrulanmış yedek alın ve ayrı kurulumda yükseltmeyi prova edin.

**Düzgün kapanış:** Sunucu `SIGTERM` veya `SIGINT` aldığında (`systemctl stop`, `npm run app:stop`, Ctrl+C) yeni bağlantı kabul etmeyi bırakır, sürmekte olan istekleri (ör. sınav teslimi) tamamlar, e-posta ve arşiv işçilerini durdurur, Socket.IO'yu ve veritabanı bağlantılarını kapatıp çıkış kodu 0 ile sonlanır. Kapanış 10 saniyede bitmezse süreç çıkış kodu 1 ile zorla sonlandırılır. Windows `SIGTERM` göndermediği için orada süreç doğrudan sonlandırılır. systemd kullanıyorsanız `TimeoutStopSec` değerini 10 saniyeden büyük tutun.

## 3. Tam Yedekleme (`backup`) ve Geri Yükleme (`restore`)

Uygulamanın ve arka plan işçilerinin bütün süreçlerini durdurun; bakım boyunca yeniden başlatmayın. Komut efektif `.env` `HOST`/`PORT` adresinde dinleyici varsa işlemi reddeder. Açık SQLite WAL verisi SQLite backup API ile tutarlı, bağımsız veritabanı dosyasına alınır.

```powershell
npm run maintenance -- backup --project F:\kurulumlar\quizmaster --name yukseltme-oncesi
npm run maintenance -- restore --backup F:\kurulumlar\quizmaster\server\backups\yukseltme-oncesi --project F:\kurulumlar\quizmaster-geri-yuklenen
```

Linux/terminal eşdeğeri:
```bash
node scripts/maintenance.mjs backup --project /opt/quizmaster --name yukseltme-oncesi
node scripts/maintenance.mjs restore --backup /opt/quizmaster/server/backups/yukseltme-oncesi --project /opt/quizmaster-geri-yuklenen
```

Hedef dizin bağımsız olmalıdır; kök `.env`, `server/.env`, `server/data` veya `server/uploads` mevcutsa geri yükleme reddedilir. Boş veri alanına geri yükleyin, aynı sürümün uygulama kodunu ve bağımlılıklarını bu hedefe yerleştirin. Çalışan kuruluma geri yükleme veya mevcut yedek üzerine tekrar yazma yapılmaz.

### Kapsam ve Bütünlük
- **`server/data/quiz.db` ve varsa `sessions.db`:** Yerel SQLite anlık görüntüsü (snapshot), bütünlük (`integrity_check`) ve yabancı anahtar (`foreign_key_check`) kontrolü yapılır.
- **Yapılandırma ve Dosyalar:** Varsa kök `.env` ve `server/.env`, kurulum kilidi (`installation.lock`), dağıtım yapılandırması, `setup-artifacts`, yüklenen görseller (`uploads`), `ai-encryption.key` ve `ARCHIVE_BACKUP_ROOT` dosya uzunluğu ile SHA-256 manifesti üzerinden doğrulanır.
- **Yedek Dizinleri:** Yedek dizini `server/backups/<ad>`; akademik paketlerin varsayılan kaynak dizini `server/data/backups` altındadır.
- **Güvenlik:** Eksik, fazladan veya bozuk dosya, hatalı manifest, dizin aşımı (path traversal), sembolik bağlantı (symlink/junction) ve dolu hedef dizin reddedilir. Yedek gizli `.env` ayarlarını ve iş verilerini içerdiğinden sunucu dışında erişimi sınırlı özel depoda saklanmalıdır.

### Otomatik Günlük Yedek (uygulama çalışırken)

Uygulama çalışırken, ana süreç içinde günde bir kez `server/data/quiz.db` veritabanının tutarlı bir anlık görüntüsünü `server/backups/auto/quiz-YYYYMMDD.db` olarak alır. Uygulamayı durdurmak gerekmez (SQLite çevrimiçi `backup()` API'si WAL modunda güvenlidir).

- **Varsayılan:** Açık, günlük, son **7** kopya tutulur, yüklenen dosyalar (`uploads`) dahildir. Bugünün yedeği yoksa her saat denenir; sunucu kapalı kalan günlerden sonra ilk fırsatta yedek alınır.
- **Ayar:** `server/data/deployment-config.json` içindeki `backup` bölümü: `{ "enabled": true, "keep": 7, "includeUploads": true }` (`keep` 1–60). Kapatmak için `enabled: false`.
- **Doğrulama:** Her yedek bağımsız (WAL yan dosyasız) bir veritabanıdır ve `integrity_check` ile `foreign_key_check` geçmeden kabul edilmez. Yarım kalan yazım `*.tmp` olarak kalır ve sonraki çalıştırmada silinir.
- **Yüklenen dosyalar:** `server/backups/auto/uploads/` altına artımlı yansıtılır (yalnız yeni/değişen dosya kopyalanır). Kaynakta silinen bir dosya yansıdan **silinmez**; bu nedenle yansı zamanla büyüyebilir ve bir geri yükleme noktası değil "son bilinen dosyalar" kopyasıdır.
- **Kapsam dışı:** `sessions.db`, `.env`, `ai-encryption.key` ve yapılandırma dosyaları bu yedeğe dahil değildir; bunlar için yukarıdaki tam yedekleme (`backup`) komutunu kullanın.
- **Önemli:** Bu yedek aynı diskte durur ve disk arızasına karşı **tek başına yeterli değildir**. Aşağıdaki dış kopyayı açın ya da `server/backups/auto/` dizinini düzenli olarak sunucu dışındaki erişimi sınırlı bir alana kopyalayın.
- **Dış kopya (ağ paylaşımı / harici disk):** `server/.env` içine `BACKUP_OFFSITE_DIR=\\nas\quiz-yedek\quizmaster` (ve isteğe bağlı `BACKUP_OFFSITE_KEEP`, varsayılan 14) yazıp sunucuyu yeniden başlatın. Uygulama her saatlik denetimde hedefte eksik olan `quiz-*.db` dosyalarını ve `uploads` yansısını kopyalar, hedefte son 14 yedeği tutar. Paylaşımın **kendisi** (üst dizin) önceden bağlı ve uygulamanın çalıştığı hesapla yazılabilir olmalıdır; yoksa klasör oluşturulmaz ve hata günlüğe `[Backup] Dış kopya başarısız` olarak yazılır, paylaşım düzelince bir sonraki denetimde eksikler tamamlanır. Yerel yedek bu hatadan etkilenmez. Hedefteki dosyalar SQLite dosyasıdır; ağ paylaşımı üzerinde açıp kullanmayın, geri yüklemek için önce yerel bir diske kopyalayın.
- **Çalışma koşulu:** Yedekleyici yalnız **sunucu çalışırken** çalışır (başlangıçtan 2 dakika sonra ilk denetim, sonra saatlik); sunucu kapalıyken ne yerel yedek ne dış kopya alınır. Eski yedeklerin silinmesi (`keep`) ancak `keep`'ten fazla günlük dosya biriktiğinde görülür, yani 7 günlük varsayılanda 8. günde. Günlükte beklenen satırlar: `[Backup] Günlük yedek alındı` ve (dış kopya açıksa) `[Backup] Dış kopya alındı`.
- **Dış hedef henüz ayrı bir makinede değilse:** `BACKUP_OFFSITE_DIR` ayrı bir **fiziksel** diske işaret etmelidir (aynı diskin başka bölümü, örneğin `F:` ve `E:` aynı disktir, disk arızasına karşı koruma sağlamaz). Ayrı disk yalnız tek disk arızasına karşı korur; çalınma, yangın ve fidye yazılımı için ağ paylaşımı ya da başka bir yer gerekir. Geçici bir hedeften kalıcı bir ağ paylaşımına geçmek için yalnız `.env`'deki bu satırı değiştirip sunucuyu yeniden başlatmak yeterlidir.
- **Geri yükleme:** `restore-auto` komutu en yeni (ya da `--date` ile seçilen) `quiz-YYYYMMDD.db` dosyasını bütünlük denetiminden geçirip **boş** bir hedef projeye yazar ve `uploads/` yansısını `server/uploads/` altına kopyalar. Yedek dizini proje dışına kopyalanmış olabilir (harici disk, ağ paylaşımı).
  ```bash
  node scripts/maintenance.mjs restore-auto --auto-backup <server/backups/auto veya dış kopya> --project <boş hedef proje> [--date YYYYMMDD]
  ```
  Komut mevcut verinin üzerine yazmaz; hedefte `server/data` ya da `server/uploads` varsa reddeder. Yalnız veritabanı ve yüklenen dosyalar gelir: `.env`, `ai-encryption.key` ve `installation.lock` otomatik yedekte yoktur, bunları eski kurulumdan ya da tam yedekten (`backup`) hedefe kopyalayın. Mevcut kurulumun yerini alacaksa: uygulamayı durdurun, yedeği yeni bir boş dizine geri yükleyin, gerekli yapılandırma dosyalarını taşıyıp hedefi doğrulayın, ardından eski `server/data` ve `server/uploads` dizinlerini silmek yerine başka yere taşıyarak yerine geçirin.

### E-posta Büyük/Küçük Harf Düzeltmesi

Giriş, kayıt, şifre sıfırlama ve profil güncelleme e-postayı küçük harfe çevirerek karşılaştırır. `20261118090000_normalize_user_email` göçü mevcut büyük harfli e-postaları küçültür. Aynı adresin iki yazımı varsa (ör. `Ali@x.com` ve `ali@x.com`) çakışan satırlar değiştirilmez. Bunları listelemek için (uygulama durdurulmuşken, yedek aldıktan sonra):

```sql
SELECT lower("email") AS adres, group_concat("id") AS kimlikler, count(*) AS adet
FROM "User" GROUP BY lower("email") HAVING count(*) > 1;
```

Çakışan hesaplardan biri yönetici panelinden pasife alınmalı ya da e-postası değiştirilmelidir.

## 4. Veri Koruyan Sürüm Yükseltme (`upgrade`)

Onayladığınız yeni sürüm kodunu `.env`, `server/data`, `server/uploads` ve arşiv paketlerini ezmeden yerleştirin. Uygulama ve bütün işçileri durdurun.

```powershell
npm run upgrade -- --project F:\kurulumlar\quizmaster
```

Linux eşdeğeri `node scripts/upgrade.mjs --project /opt/quizmaster` komutudur. `kurulum.bat` veya `./kurulum.sh` ile açılan yerel başlangıç ekranındaki **Mevcut Kurulumu Güncelle** seçeneği de aynı çevrimdışı motoru çalıştırır:

1. Doğrulanmış yerel SQLite ve dosya yedeği alınır.
2. `npm ci` etkileşimsiz (`CI=true`) çalıştırılır (üretim derlemesi için gerekli `esbuild`/`Vite` araçları korunur).
3. Sunucu ve istemci üretim derlemesi (`build`) alınır.
4. `prisma migrate deploy` ve `prisma migrate status` çalıştırılır.

Başarıdan sonra resmi `npm run start --workspace=server` komutuyla veya servis yöneticisiyle başlatın; giriş, **Sunucu Durumu** ve kayıt/görselleri kontrol edin.

## 5. Hibrit Yükseltme ve Geri Dönüş (Rollback) Prova Sonuçları

### Hibrit Yükseltme Kabulü (Windows Terminal, BAT+Web ve Linux/WSL2 SH+Web)
- **Windows Terminal & BAT + Web:** Eski sürüm (`1298cf8`, 17 migration) üzerinden gerçek `kurulum.bat --no-open` ve tarayıcıdan yükseltme ile 22 migration'a geçiş doğrulandı. İlk sürümün özgün oturumu yeniden giriş yapılmadan çalıştı; kullanıcı, parola, `sessionVersion`, veli/öğretmen ilişkileri, sınav/anket cevapları, üretilmiş Prisma şeması, `integrity_check=ok` ve görsel SHA özetleri korundu.
- **Ubuntu 22.04 / WSL2 SH + Web:** `sh kurulum.sh --no-open` ile tarayıcı üzerinden güncelleme, üretim derlemesi, migration dağıtımı ve süreç/port temizliği hatasız tamamlandı (Windows bakım/yükseltme regresyonu **20/20**, Linux bakım turu **7/7** geçti).

### Hatalı Yükseltmeden Geri Dönüş (Rollback) Kabulü
Otomatik geri dönüş (auto-rollback) yoktur; yükseltme sırasında hata oluşursa uygulama ve işçiler durdurulup yükseltme öncesi alınan doğrulanmış yedek, **eski sürümün uygulama koduyla** bağımsız boş hedefe geri yüklenir. Doğrulanan dört hata senaryosu (`scripts/production-rollback-rehearsal.mjs`):

| Hata Senaryosu | Windows | Linux (WSL2) | Sonuç |
| --- | --- | --- | --- |
| Frozen lockfile uyuşmazlığı | Geçti | — | Migration öncesi reddedildi; eski kod, veri ve arayüz doğrulandı |
| `App.tsx` sözdizimi (derleme) hatası | Geçti | — | Derleme reddedildi; eski kod, veri ve arayüz doğrulandı |
| Geçersiz SQL migration hatası | Geçti | Geçti | Başarısız migration sonrası eski 17-migration yedek ve kod ile tam geri dönüş doğrulandı |
| Bozuk sunucu başlangıç dosyası | Geçti | — | Başlangıç reddedildi; eski sürüm ve yedekle tam geri dönüş doğrulandı |

Tüm geri dönüş senaryolarında yedi iş koleksiyonu, parola ve `sessionVersion` alanları, veli/ders/sonuç/anket ilişkileri, SQLite bütünlüğü ve ilk yönetici oturumu kayıpsız korundu. Performans, paket boyutu ve 80 öğrencilik sınav kapasite ölçümleri için [Performans ve Kapasite Raporuna](performans-ve-kapasite-raporu.md) bakın.
