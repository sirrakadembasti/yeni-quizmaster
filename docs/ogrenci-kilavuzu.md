# QuizMaster Öğrenci Kullanıcı Kılavuzu

> Sınıf numaranız sınıfa atandığınızda sistem tarafından otomatik verilir. Bu numara kullanıcılar tarafından değiştirilemez. Hesabınız yönetici tarafından pasife alınırsa giriş yapamazsınız; önceki sınav ve sınıf kayıtlarınız silinmez.

Bu kılavuz `student` rolündeki kullanıcıların sınav, anket, sonuç, duyuru ve hesap işlemleri içindir.

Güncel onarımların kabul kapsamı ve kanıtları: [Entegrasyon onarımları](denetim-raporlari/entegrasyon-denetim-raporu.md).

## 1. Kayıt ve giriş

Yeni hesap oluştururken adınızı, geçerli e-posta adresinizi ve şifrenizi girin. Kayıt tamamlandığında kayıtlı e-posta adresinize otomatik olarak **Kayıt işleminiz başarıyla gerçekleştirilmiştir** bilgilendirme e-postası (`registration_welcome`) gönderilir. Açık kayıt yalnız öğrenci hesabı oluşturur; sınıfınızı kendiniz seçemezsiniz. Sınıf atamasını okul yönetimi yapar (salt-okunur `/demo` vitrin modunda kayıt kapalıdır; `demo-ogrenci@quizmaster.com` / `demo123456` vitrin hesabıyla inceleme yapılabilir; bkz. [vitrin hesapları](demo-vitrin-hesaplari.md)).

Şifrenizi unuttuysanız **Şifremi Unuttum** seçeneğini kullanın. Gmail üzerinden gelen bağlantı tek kullanımlıktır ve bir saat geçerlidir (SMTP yapılandırılmamışsa okul yönetiminden **Bağlantı Üret (SMTP'siz)** ile tek kullanımlık sıfırlama bağlantısı isteyebilirsiniz).

## 2. Öğrenci menüsü

- **Ana Sayfa:** Yaklaşan sınavlar ve son sonuç özeti.
- **Sınavlarım:** Yapılacak/tamamlanan sınavlar ve çevrimdışı hazırlama.
- **Anketlerim:** Yayınlanmış ve sınıfınıza atanmış anketler.
- **Sonuçlarım:** Tamamlanan sınavların ayrıntıları.
- **İstatistiklerim:** Ortalama, geçme oranı, süre ve ders performansı.
- **Duyurular:** Size, öğrencilere veya sınıfınıza gönderilen duyurular.
- **Ayarlar:** Salt okunur profil, veli bilgileri, bildirimler ve parola.

## 3. Sınavı başlatmadan önce

1. Sınav süresini ve soru sayısını okuyun.
2. Süreli sınavda internet bağlantınızı ve cihaz şarjını kontrol edin.
3. Süresiz sınavı internetsiz çözmek istiyorsanız bağlantı varken **Çevrimdışı Hazırla** işlemini tamamlayın.
4. **Sınavlarım** ekranından sınavı başlatın.

Yalnız yayınlanmış ve sınıfınıza atanmış sınavları görebilirsiniz.

## 4. Sınavı çözme ve teslim

- Seçtiğiniz cevap bağlantı varsa sunucuya, yoksa uygun çevrimdışı kayda yazılır.
- Cevabın doğru/yanlış olduğu sınav sürerken gösterilmez.
- Önceki/sonraki düğmeleri ve soru numaralarıyla gezinebilirsiniz.
- Soruya eklenmiş görsel varsa soru metniyle birlikte gösterilir.
- Sayfayı yenilemek süreyi baştan başlatmaz.
- Süreli sınavda süre dolduğunda teslim etmeseniz bile (ör. tarayıcıyı kapatsanız) sistem yaklaşık bir dakika sonra sınavı sizin yerinize teslim eder; o ana dek kaydedilen cevaplarınız puanlanır.
- **Sınavı Bitir/Teslim Et** öncesi boş soruları kontrol edin.
- Sunucu teslimi tamamladıktan sonra cevaplar değiştirilemez.

## 5. Anketlerim

**Anketlerim** ekranında sınıfınıza atanmış yayınlanmış anketleri görürsünüz. Tek seçim, çoklu seçim, açık uçlu, derecelendirme ve Likert sorularını cevaplayabilirsiniz.

Anketlerde doğru/yanlış cevap ve puan yoktur. Gönderdiğiniz anket ikinci kez gönderilemez; durum **Tamamlandı/Gönderildi** olarak gösterilir.

Açık uçlu soruda yalnız boşluk yazmak cevap sayılmaz. Anket yüklenemediğinde ekrandaki açıklama erişim, bulunamama veya sunucu hatasını belirtir; yeniden deneme sunulan hatalarda **Yeniden dene** ile tekrar yükleyin.

## 6. Sonuçlar ve istatistikler

- **Sonuçlarım:** Sınav adı, ders, puan ve tarih listesi.
- Sonuç detayında puan, süre ve soru incelemesi bulunur.
- **İstatistiklerim:** Genel ortalama ve ders/sınav performansı.
- Uygun sonuç ve istatistik ekranlarındaki **Excel** düğmesi `.xlsx`, **Yazdır / PDF** A4 uyumlu çıktı üretir.

**İstatistiklerim > Yazdır / PDF olarak kaydet** tarayıcının yazdırma penceresini açar. PDF dosyası için bu pencerede PDF olarak kaydetmeyi seçin.

Anket yanıtları sınav sonucu/puan ekranına eklenmez.

## 7. Duyurular ve bildirimler

Duyuruda gönderen kişinin adı ve rolü açıkça gösterilir. Başka sınıfa hedeflenen duyurular hesabınızda görünmez.

- Üst menü en fazla son 5 bildirimi gösterir.
- **Tüm Bildirimleri Gör** ile Ayarlar bildirim sekmesi açılır.
- Bildirimi yanındaki silme düğmesiyle kaldırabilirsiniz.
- Bildirim sesini üst menüden veya **Ayarlar > Bildirimler** alanından kapatıp açabilirsiniz.
- Bildirimler yüklenirken yükleme mesajı görünür. Yükleme hatasında **Yeniden dene** seçeneğini kullanın; **Henüz bildirim yok** yalnız başarılı boş liste için gösterilir.
- **Hepsini Oku** işlemi başarısız olursa hata mesajı görünür ve bildirimler okunmuş sayılmaz; işlemi tekrar deneyebilirsiniz.

## 8. Profil, sınıf numarası ve veli bilgileri

**Ayarlar > Profil** alanında kişisel bilgileriniz, **Sınıf No** ve kayıtlı veli iletişim bilgileri gösterilir. Bu bilgiler öğrenci için salt okunurdur. Hata veya değişiklik varsa okul yönetimiyle iletişime geçin.

Giriş yapabilen veli hesabı ayrı bir hesaptır. Yönetici veli hesabını sizinle ilişkilendirdiyse veli yalnız sınav özetlerinizi kendi panelinden görebilir.

## 9. Çevrimdışı kullanım

Süresiz sınav için:

1. İnternet varken **Çevrimdışı Hazırla** düğmesine basın.
2. **Çevrimdışı Hazır** durumunu gördükten sonra aynı cihaz ve tarayıcıda sınavı internetsiz açın.
3. Cevaplayın ve teslim edin; bağlantı geldiğinde bekleyen teslim otomatik gönderilir.

**Sınavlarım > Sınav durumu** filtresinde **Yapılacak**, **Tamamlanan**, **Devam Ediyor** ve **Teslim Bekliyor** ayrı seçeneklerdir. Başladığınız sınav için **Devam Et**, bekleyen teslim için **Teslim Durumu** düğmesini kullanın. Önceden bu tarayıcıda kaydedilmiş tamamlanma bilgisi, bağlantı kesildiğinde sınavı yeniden yapılacak olarak göstermez; puan önbellekte yoksa çevrimiçi görüntülenebileceği belirtilir.

Aynı süresiz sınavı yeniden çevrimdışı hazırlamak, gönderilmemiş yerel cevapları veya bekleyen teslimi sıfırlamaz. Hazırlama başarısız olursa mevcut yerel kayıt korunur; bağlantıyı kontrol edip tekrar deneyin.

Önemli sınırlar:

- Doğru cevaplar çevrimdışı pakette bulunmaz.
- Tarayıcı verisini temizlemek, gizli pencere veya başka cihaz kullanmak cevapları kaybettirebilir.
- Süreli sınav çevrimdışı hazırlanamaz veya başlatılamaz.
- Sınav açıkken bağlantı geri gelirse gönderilmemiş cevaplar kendiliğinden sunucuya aktarılır; "sunucuya henüz aktarılamadı" uyarısı kalırsa **Yeniden Dene** düğmesine basın. Sayfayı kapattıysanız bağlantı varken aynı sınavı yeniden açın. Tam teslim kuyruğu da bağlantı geldiğinde gönderilir. Sonucu gördüğünüzden emin olmadan tarayıcı verisini temizlemeyin. [Onarım doğrulaması](denetim-raporlari/ogrenci-denetim-raporu.md).
- Çevrimiçi başlayan süreli sınavda bağlantı kesilirse sunucu süresi işlemeye devam eder.

## 10. Hesap güvenliği

- Şifrenizi ve parola sıfırlama bağlantısını paylaşmayın.
- Ortak cihazda **Güvenli Çıkış** yapın.
- Tanımadığınız sınav, duyuru veya bildirim görürseniz öğretmeninize/yöneticinize bildirin.

## 11. Sorun giderme

- **Sınav/anket görünmüyor:** Sınıf atamasını ve yayın durumunu öğretmeninizle kontrol edin.
- **Çevrimdışı sınav açılmıyor:** Aynı cihaz/tarayıcıda önceden hazırladığınızdan emin olun.
- **Cevap aktarılmıyor:** Bağlantınızı ve aynı açık sınavdaki kayıt/teslim durumunu kontrol edin; kayıt hatasında yeniden dene işlemini kullanın. Bağlantı dönünce tamamlanmış sonucu görmeden tarayıcı verisini temizlemeyin.
- **Ana sayfa/anket verisi yüklenemiyor:** Hata kartındaki **Tekrar dene** düğmesiyle yeniden yükleyin; veri hatası artık tamamlanmış sınav veya boş anket listesi olarak gösterilmez.
- **Süre az görünüyor:** Süre ilk sunucu başlangıcından beri devam eder; yenileme sıfırlamaz.
- **Profil bilgisi yanlış:** Kendiniz değiştiremezsiniz; okul yönetimine başvurun.
- **E-posta gelmedi:** Spam klasörünü kontrol edin ve yöneticiden Şifre Talepleri/E-posta Loglarını incelemesini isteyin.

## Cevap kaydı ve ortak cihaz

Sınav sürerken skor/doğru cevap sayısı gönderilmez. Eşzamanlı cevap kayıtları birbirini silmez; tekrar teslim aynı tamamlanmış sonucu döndürür. Karıştırma açıkken oturumun soru sırası yenilemede korunur.

Çevrimdışı kuyruk bağlantı kesintisi, geçici sunucu hatası veya hız sınırı için yeniden dener. Oturum/yetki/geçersiz veri hataları döngüye alınmaz.

**Çıkış cihazdaki soruları, cevapları ve gönderilmemiş teslimleri temizler.** Çıkmadan önce varsa bekleyen teslimin sunucuya ulaştığını kontrol edin. Parola sıfırlanınca eski oturumlar yeniden giriş gerektirir.
