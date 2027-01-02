# Son yol haritam (2 Ocak 2027 incelemesi)

Mimari, performans, tasarım, API ve test incelemesinin sonucu. **Bu belge bir bulgu listesidir, onay değildir:** kullanıcı "başla" demeden başlanmaz. Biten maddeler "bitti (#PR)" diye işaretlenir; şimdiye kadar G-1, G-2, G-3, G-4, H-1, H-2, H-4–H-9, V-2, V-4 ve T-1–T-4 bitti, V-3'ün kodu bitti. İncelenen sürüm: `main` `331f428`.

**Kanıt etiketleri:** **[D]** yalıtılmış kopyada denendi ya da ölçüldü · **[K]** kod okundu, çalıştırılmadı · **[H]** hipotez, önce doğrulanmalı.

Öncelik: **P0** güvenlik/kişisel veri · **P1** kullanıcının gördüğü hata ya da belirgin yavaşlık · **P2** iyileştirme · **P3** temizlik.

> **Yayın kuralı:** Depo herkese açık. Açık güvenlik maddeleri burada bilerek kısa yazılır; düzeltilmeden ayrıntısı PR, issue ya da commit metnine konmaz.

## 1. Kısa sonuç

- Temel sağlam: sınav kaydı ve teslimi tek işlemde, süre ve sahiplik sunucuda denetleniyor; okuma/yazma bağlantıları ayrı; CSRF, rol denetimi ve sayfa bazlı tembel yükleme var. **Yeniden yazma gerekmez.**
- En önemli iki kişisel veri/güvenlik sorunu kapatıldı (G-1, G-2); düşük önemdeki G-3 ve G-4 de bitti.
- En büyük performans kazancı koddan çok **diskten** gelir: veritabanının durduğu HDD'de her kayıt yaklaşık 109 ms sürüyor, SSD'de 0,8 ms (V-1).
- Testler **azaltılmamalı**; süreyi bir tek dosya uzatıyor (bölüm 6).

## 2. P0: güvenlik ve kişisel veri

| No | Bulgu | Kanıt | Öneri | Bitti ölçütü |
|---|---|---|---|---|
| G-1 | **Bitti (#99).** Sınıf yanıtları role göre sınırlandı; öğrenciye izin listesiyle yalnız gereken alanlar dönüyor | [D] | Yeni uçlarda da izin listesi kullan | `class-response-fields.test.ts` |
| G-2 | **Bitti (#100).** İstek günlüğünde çerez, yetki başlıkları ve tek kullanımlık anahtarlar maskeleniyor | [D] | Yükseltmeden önceki günlükleri temizle (kullanıcı) | `logger-redaction.test.ts` |
| G-3 | **Bitti (#102).** E-posta kuyruğu günlüğe alıcı adresi yerine kayıt kimliği yazıyor; SMTP hata metnindeki adres maskeleniyor | [D] | Yeni günlük satırlarında da kimlik kullan | `email-log-privacy.test.ts` |
| G-4 | **Bitti (#103).** Giriş ucunda parola doğrulaması her denemede yapılıyor; başarısız girişlerin yanıtı aynı | [D] | Giriş koşulu eklerken parola doğrulamasından önce dönme | `login-response.test.ts` |

## 3. P1: görünür hatalar

| No | Bulgu | Kanıt | Öneri |
|---|---|---|---|
| H-1 | **Bitti (#104).** Inter ve Outfit `client/src/fonts` altından, kendi sunucumuzdan yükleniyor; satır içi betik kalktı, CSP değişmedi. Hizmet çalışanı fontları önbelleğe almaz: bağlantı tamamen kesilirse yedek yazı tipi görünebilir | [D] `local-fonts.test.ts`, üretim derlemesi | `index.html`'e satır içi betik ekleme |
| H-2 | **Bitti (#105).** Alt yol ve demo kipi betik yerine `<meta>` ile aktarılıyor; standart derlemede de `/demo/api/…` çağrılıyor, CSP değişmedi. Kalan: soru görselleri `/demo` altında da `/uploads/…` adresinden isteniyor (`student-quiz.tsx`, `parent-results.tsx`, `image-upload.tsx`) [K] | [D] `demo-mode.test.ts(x)`, üretim derlemesi. Gerçek API ve Nginx ile denenmedi | Sunucudan istemciye değer aktarırken satır içi betik kullanma |
| H-3 | Normal kurulumda "Canlı Demo" düğmeleri görünüyor, ama sunucu demo hesaplarını 403 ile reddediyor | [D] `home.tsx:61`, `auth.tsx:516` | Yalnız sunucu demo kipindeyse ya da demo adresi ayarlıysa göster |
| H-4 | **Bitti (#110).** 100 KB'yi aşan sınav kaydı **413** ve İngilizce "request entity too large" ile düşüyor. Tahmini sınır, orta uzunlukta metinle 140 soru civarı | [D] 90 KB geçti, 110 KB 413; `server/index.ts:129` | Yalnız içerik kaydetme yoluna ölçülü bir sınır (ör. 1 MB) ver, 413 için Türkçe ileti yaz |
| H-5 | **Bitti (#107).** Bozuk "Sınav bulunamadı." iletisi ve `user.ts`'teki yorum düzeltildi | [D] `turkish-messages.test.ts` | Bekçi testi rota iletilerinde bozuk karakteri yakalar |
| H-6 | **Bitti (#107).** Listedeki iletiler ve incelemede bulunan `analytics.ts`'teki dört ileti Türkçeleştirildi | [D] `turkish-messages.test.ts` | Bekçi testi yaygın ASCII Türkçe ve İngilizce kalıpları arar; her sözcüğü kapsamaz |
| H-7 | **Bitti (#107).** Süresiz sınavda sayaç artık kırmızı değil | [D] `student-quiz-timer.test.tsx` | - |
| H-8 | **Bitti (#106).** Bağlantı gelince bekleyen cevaplar teslim ya da yenileme beklemeden sırayla gönderiliyor; kesintiden sonraki ilk başarılı kayıt ve **Yeniden Dene** de bekleyenlerin tümünü gönderiyor | [D] `student-quiz-reconnect.test.tsx`. Gerçek tarayıcı ve sunucuyla denenmedi | Bağlantı gelip sunucu yanıt vermezse zamanlayıcıyla yeniden denenmez; öğrenci uyarı ve **Yeniden Dene** görür |
| H-9 | **Bitti (#107).** Yönetici ana sayfası ve öğrenci sonuçları başlığı dar ekranda alt satıra geçiyor | [D] 375 px ve 1280 px'te taklit API ile tarayıcıda ölçüldü | Başka sayfalar bu kapsamda taranmadı |
| H-10 | Sınav yönetiminde öğretmen adı, liste yüklenene kadar "Bilinmeyen" yazıyor | [D] `admin-quizzes.tsx:158` | Yüklenirken iskelet göster ya da adı API ile dön |
| H-11 | `PUT /api/parents/guardian/:id/students` bütün yakınlıkları "Diğer" yapıyor (Anne → Diğer) | [D] `storage.ts:645`. **Arayüz bu ucu çağırmıyor**, etkisi şimdilik yalnız API'de | Var olan bağı koru ya da kullanılmayan ucu kaldır |

## 4. Performans

| No | Öncelik | Bulgu ve ölçüm | Öneri |
|---|---|---|---|
| V-1 | **P1** | Tek kayıt (WAL, `synchronous=FULL`): `F:` HDD p50 **109 ms**, p95 225 ms; `C:` SSD p50 **0,8 ms**, p95 1,8 ms [D]. Sıralı 80 kayıt: HDD 9,9 sn, SSD 0,09 sn. 11 Aralık yük provasının yavaşlığını büyük olasılıkla bu açıklıyor [H] | Veritabanını SSD'de tut. Bu makinede `C:`'ye taşınırsa `C:\quizmaster-yedek` aynı diskte kalır, yedek hedefi de değişmeli. `synchronous=NORMAL` HDD'de 0,09 ms verdi ama elektrik kesintisinde son cevaplar kaybolabilir: **kullanıcı kararı**, önerilmez |
| V-2 | **P1** | **Bitti (#108).** Duyuru bildirimi alıcı başına ayrı kayıt açıyor ve yanıt bunu bekliyordu; şimdi tek işlemde yazılıyor. HDD'de 300 alıcı **97,7 sn**, hazır toplu işlevle **0,59 sn**; SSD'de 1000 alıcı 3,0 → 0,35 sn [D] | `announcement.ts:123` içinde `storage.createNotifications` kullan; canlı bildirimi kayıttan sonra yayınla |
| V-3 | **P1** | **Kod bitti (#109), canlı göç bekliyor.** `Question.quizId` dizinsizdi. 20.000 soruda sınavın sorularını okumak 8,66 → **0,12 ms** [D]; başlatma, teslim ve sonuç ayrıntısı bunu kullanıyor | `@@index([quizId, order])`. Aynı göçte `Quiz(createdBy, createdAt)` (0,74 → 0,18 ms), `Quiz(categoryId)` (0,62 → 0,05), `ClassTeacherCourse(teacherId)` (0,08 → 0,02). Göç: `20270102120000_add_lookup_indexes`; canlıya `npm run upgrade` ile, kullanıcı izniyle uygulanır |
| V-4 | **P1** | **Bitti (#111).** Sıkıştırma ve kalıcı önbellek yoktu: ilk açılış yaklaşık **1.055 KB**, gzip ile 294 KB olurdu; `/assets` `max-age=0` [D] | Tercihen Nginx'te gzip/brotli ve kılavuza örnek; Nginx yoksa `compression`. Özetli `/assets` için `immutable, max-age=1y`; `index.html` ve `sw.js` için `no-cache` |
| V-5 | P2 | `bcryptjs`: bir giriş 244 ms işlemci. 30 eşzamanlı giriş 6,5 sn sürdü ve sunucuyu en çok **3,1 sn** duraklattı [D] | Parola doğrulamayı iş parçacığına al ya da yerel `bcrypt`'e geç (kurulum zincirini etkiler, CI ×3 ile dene). Özet maliyetini düşürme |
| V-6 | P2 | Her açık sayfa 10 sn'de bir bildirim soruyor, oysa Socket.IO bağlı (`DashboardLayout.tsx:157`). 500 açık sayfa ≈ 50 istek/sn [K] | Socket olayında yenile; yoklamayı 60 sn'ye çıkar ya da yalnız bağlantı kopukken çalıştır |
| V-7 | P2 | Gereğinden çok veri okunuyor [K]: öğrenci sınav listesi bütün sınavları çekip bellekte süzüyor (`quiz.ts:106`; `parent.ts:56`, `survey.ts:83`); yönetici bulmak için bütün kullanıcılar okunuyor (`quiz.ts:27`, `content-save.ts:36`, `auth.ts:167`, `parent.ts:86`) | Sorguda süz; `getUsersByRole('admin')` gibi dar bir okuma ekle |
| V-8 | P2 | Socket her pakette ve 30 sn'de bir kullanıcıyı ilişkileriyle okuyor (`socket.ts:17`); öğrenci anket listesi N+1; `getQuizStats` ortalama için bütün satırları yüklüyor [K] | `{ relations: false }`, tek sorgu, `aggregate` |
| V-9 | P2 | Grafik kitaplığı 387 KB ama zaten yalnız grafikli sayfalarda yükleniyor [D] | Şimdilik dokunma |

## 5. Tasarım, mimari ve API

**Tasarım** (34 ekran görüntüsü: dört rol, masaüstü, mobil, koyu; `axe` kurulu değildi, kontrastı kendi betiğim ölçtü)

| No | Öncelik | Bulgu | Öneri |
|---|---|---|---|
| T-1 | P2 | **Bitti (#112).** Soluk metin kontrastı sınırın hemen altında: 4,3-4,4 (WCAG AA 4,5). Neredeyse her sayfada, tek değişkenden [D] | `index.css` `--muted-foreground` parlaklığını %46,9'dan yaklaşık %43'e indir, yeniden ölç |
| T-2 | P2 | **Bitti (#112).** Yeşil metinler 2,5; koyu temada "Master" logosu 2,5 ve "Tümünü Gör" 2,8 [D] | Açıkta `emerald-700`, koyuda `primary` değişkeni |
| T-3 | P2 | **Bitti (#112).** Başlıksız kartlarda içerik üst kenara yapışık [D]. `index.css:213` `!important` ile üst boşluğu sıfırlıyor | Üst boşluğu yalnız başlıktan sonra gelen içerikte sıfırla |
| T-4 | P2 | **Bitti (#112);** kutuların adı güncel kodda zaten vardı, testle sabitlendi. Yakınlaştırma kısıtlı (`index.html:5`, `maximum-scale=1`); sınav oluşturmadaki sınıf kutularının erişilebilir adı yok [D] | Kısıtı kaldır; kutuları `label`/`aria-label` ile bağla |
| T-5 | P2 | Dil ve biçim karışık: "Dashboard", "Quiz" ve "Sınav"; `80%` ve `%80`; `02 Jan 2027` ve `02.01.2027` [D] | "Ana Sayfa", "Sınav", `%80`; tek tarih/yüzde yardımcısı |
| T-6 | P3 | 15 renk ailesi, 147 yerde 8-11 px yazı [D]. Yönetici panelindeki `slate-400` küçük yazılar 2,4-2,6 kontrastta [D] | Renkleri anlamlı değişkenlere topla, en küçük yazı 12 px; dokunulan sayfada yap |
| T-7 | P3 | Yönetici menüsü 768 px yükseklikte sığmıyor [D] | "Sınav", "Kişiler", "Sistem" diye grupla (ürün kararı) |

**Mimari ve API** [K]

| No | Öncelik | Bulgu | Öneri |
|---|---|---|---|
| M-1 | P2 | Rotalarda 27 `catch` hatayı günlüğe yazmadan 500 dönüyor (`class`, `quiz`, `survey`, `admin`, `announcement`, `parent`, `result`, `student`, `auth`); üretimde arıza nedeni görünmez | `logger.error({ err }, …)` ekle; bekçi testiyle koru |
| M-2 | P2 | `apiFetch` ve `queryClient` iki ayrı istek yolu. Altı sayfa veriyi `useEffect` ile çekiyor: `results`, `student-dashboard`, `student-quizzes`, `student-stats`, `quiz-result-detail`, `auth` | Tek istek yolu; sayfalara dokunuldukça `useQuery`'ye geçir |
| M-3 | P2 | `staleTime: Infinity` varsayılan: başka oturumdaki değişiklik yenilenmeden görünmeyebilir [H] | Sayfa bazında doğrula, 30-60 sn'yi değerlendir |
| M-4 | P2 | İstemcide 259, sunucuda 249 `any` [D] | Ortak Zod şemalarından tip üret; önce sınav ve sonuç uçları |
| M-5 | P2 | Liste uçlarının bir kısmı sayfasız ve ham cevap JSON'u taşıyor | Ortak `limit/cursor` biçimi, listede yalnız gereken alanlar |
| M-6 | P3 | `storage.ts` 2.053, `admin-management.tsx` 1.453, `api.ts` 1.334 satır | Davranış değiştirmeden, konu konu böl; **tek büyük refactor PR'ı açma** |
| M-7 | P3 | İstemcide kaynakta kullanılmadığı görülen 24 paket: `@hookform/resolvers`, `react-hook-form`, `zod`, `zod-validation-error`, `cmdk`, `embla-carousel-react`, `html2canvas`, `input-otp`, `react-day-picker`, `react-resizable-panels`, `tailwindcss-animate`, `vaul` ve Radix `accordion, aspect-ratio, avatar, context-menu, hover-card, menubar, navigation-menu, radio-group, separator, slider, toggle, toggle-group`; ayrıca `components/ui/alert.tsx` | Kaldırmadan önce yapılandırma ve testlerde de ara. Kurulumu hafifletir, paket boyutunu **değiştirmez** |

**Ürün kararı isteyen iki nokta:** (1) Öğrenci teslimden hemen sonra doğru cevapları görüyor; sınav başkaları için sürüyorsa kopya riski var. (2) Soru görselleri `/uploads` altında oturumsuz açılıyor; adlar tahmin edilemez, ama bağlantıyı alan görür.

## 6. Testler: azaltmalı mıyız?

**Hayır, sayıyı azaltma.** PR #98 CI ölçümü:

| Takım | Test | Süre |
|---|---|---|
| Sunucu (105 dosya) | 815 | 138 sn |
| İstemci (50 dosya) | 359 | 34 sn |
| Derleme/başlatma | 11 | 14 sn |
| Araç betikleri | 46 (45 geçti, 1 atlandı, 0 kaldı) | 1,4 sn |

- Sunucu testlerinin yaklaşık yarısını **tek dosya** alıyor: `academic-archive-volume.test.ts` 56 sn, 6 test. Öneri: her PR'da küçük veriyle, tam hacimle haftalık ya da arşiv kodu değişince koş. Kazanç yaklaşık 50 sn; hacim denetimi silinmez.
- Aynı adlı 8 dosya çifti farklı katmanları sınıyor gibi görünüyor; içerikleri satır satır karşılaştırılmadı, bu yüzden silme önerilmiyor.
- Kaynak metnini okuyan yalnız 3 test bulundu; bekçi görevi görüyorlar, kalsın.
- **Silinebilir aday:** `server/tests/yapilandirma/` altındaki 19 Vitest ayarı. Kodda ve belgelerde adları geçmiyor; elle kullanılıp kullanılmadığını kullanıcıya sor.
- **44 E2E dosyası CI'da koşmuyor** (kullanıcı kararı). Bu incelemedeki H-1, H-2 ve H-9 birim testlerinden kaçtı, çünkü yalnız gerçek tarayıcıda görünüyor. Öneri: bütün E2E'yi değil, üretim derlemesiyle 3-5 dakikalık bir duman testi ekle (giriş, sınav çöz, teslim, CSP hatası yok, mobil taşma yok). Karar değişikliği olduğu için onay ister.

## 7. Önerilen sıra

Her satır ayrı dal ve PR; önce kırmızı test.

1. ~~G-1 ve G-2~~ bitti (#99, #100)
2. ~~G-3 ve G-4~~ bitti (#102, #103)
3. ~~H-1 ve H-2~~ bitti (#104, #105)
4. ~~H-5, H-6, H-7, H-9~~ bitti (#107)
5. ~~V-2~~ bitti (#108)
6. V-3: kod bitti (#109); canlı göç için ayrıca izin
7. ~~H-8~~ bitti (#106)
8. ~~H-4 ve V-4~~ bitti (#110, #111)
9. ~~T-1–T-4~~ bitti (#112); T-5: dil ve biçim
10. M-1, V-6, V-7, V-8; sonra kalanlar

V-1 kod değil, kurulum kararıdır; hedef donanımdaki yük provasından **önce** verilmeli.

## 8. Yöntem önerileri

- **Sunucu:** yanıtı izin listesiyle kur (`select`), alan silerek değil; G-1 bu yüzden oluştu. Yeni sorguda `EXPLAIN QUERY PLAN` ile tarama olmadığını gör. Döngü içinde veritabanı yazma yok.
- **İstemci:** sunucu verisi `useQuery`, form durumu `useState`. Her yeni sayfayı 375 px'te ve koyu temada, **üretim derlemesiyle** de aç; geliştirme kipinde CSP farkı görünmez.
- **API:** tek hata biçimi (`message`, gerekiyorsa `code`), iletiler Türkçe, girdiler Zod ile; listeler sayfalı.
- **Ölçüm:** SSD ve HDD sonucu yüz kat farklı olabilir; performans sonucunda diski de yaz.

## 9. İncelenmeyen ve doğrulanmayanlar

- AI ve arşiv servisleri, `analytics.ts`, `notification.ts`, `deployment.ts` ile kurulum sihirbazı ayrıntılı okunmadı; "sorunsuz" sayılmamalı.
- Sınav çözme ve anket ekranları ile yaklaşık 20 sayfa görüntülenmedi. Görüntüler küçük örnek veriyle alındı.
- Ölçümler geliştirme sunucusu açıkken bu dizüstünde, sentetik veriyle yapıldı; mutlak süreler hedef donanımda değişir. Yük provası koşulmadı.
- Gerçek veritabanı, `.env`, yedekler ve yüklemeler okunmadı.
- Tam bir güvenlik denetimi değildir.
