# Beşiktaşlı Hukukçular Derneği — Teslim Notu

Kurumsal ana sayfa ve ayrı üyelik sayfası. Siyah–beyaz–kırmızı tasarım; ana sayfa “kapı” tasarımıdır: Hakkımızda, Üyelik çağrısı ve İletişim bölümleri tek sayfada. Tasarım kuralları `public/styles.css` içinde `body.kapi` altında durur.

## 1. Teslim edilenler

| Bileşen | Konum |
| --- | --- |
| Ana sayfa (HTML/CSS) | `public/index.html`, `public/styles.css` |
| Üyelik sayfası | `public/uyelik.html` — `/uyelik`: formu indirme ve Google Drive'a yükleme |
| Tarayıcı betiği | `public/app.js` — yıl ve form yükleme |
| Google Drive aktarım betiği | `google-drive/uyelik-yukleme.gs` (Apps Script; dosyayı Drive klasörüne yazar) |
| Sunucu API'si (Cloudflare Worker) | `src/worker.js` — `GET /api/uyelik-durumu`, `POST /api/uyelik-formu` |
| Logo ve görseller | `public/assets/logo-bhd.png`, `public/assets/logo-bhd-256.png`, `public/assets/logo-bhd-beyaz.png`, `public/assets/favicon.png`, `public/assets/img/` |
| Yerel/üretim yapılandırması | `wrangler.jsonc`, `deploy.json` |
| Örnek ortam ayarları | `.dev.vars.example` |

Çalışma biçimi: statik dosyalar Cloudflare Assets üzerinden sunulur, `/api/*` yollarını Worker karşılar. Üyelik formu sitede doldurulmaz: başvuru sahibi formu indirip doldurur, siteye yükler; Worker dosyayı Google Drive klasörüne aktarır.

## 2. Yerel kurulum

Gereksinim: Node.js 20 veya üzeri.

```bash
npm install
cp .dev.vars.example .dev.vars     # YUKLEME_* değerlerini doldurun
npm run dev                        # http://127.0.0.1:8787
```

`.dev.vars` sürüm kontrolüne girmez. `YUKLEME_ADRESI` ve `YUKLEME_ANAHTARI` boşsa sayfa açılır, yükleme `503` döner.

### Sürüm kontrolü

Proje bir git deposudur. Asıl dal `main`'dir. Uzak depo `origin` GitHub'dadır: https://github.com/heavied/bjk.git . `main` dalı `origin/main` dalını izler; commit'ler `git push` ile GitHub'a gönderilir.

```bash
git log --oneline
git status
git push
```

`.gitignore`; `node_modules/`, `.wrangler/`, `.tools/`, `.dev.vars`, `.env`, `.secrets/`, `.cloud-attachments/`, `karsilastirma/`, `kaynak/`, `.DS_Store` ve `*.log` yollarını dışlar.

## 3. Ortam değişkenleri

| Değişken | Zorunlu | Açıklama |
| --- | --- | --- |
| `YUKLEME_ADRESI` | Form yüklemesi için | `google-drive/uyelik-yukleme.gs` dağıtımının web uygulaması adresi (…/exec ile biter). Boşsa `/api/uyelik-formu` 503 döner. |
| `YUKLEME_ANAHTARI` | Form yüklemesi için | Aynı betikteki `ANAHTAR` değeri (en az 32 karakter). Worker her yükleme isteğinde bu değeri gönderir. |
| `RESEND_API_KEY` | Yönetim e-postası için | Resend API anahtarı. |
| `GONDEREN_ADRES` | Yönetim e-postası için | Resend'de alan adı doğrulanmış bir gönderen adresi. |
| `BILDIRIM_ALICI` | Yönetim e-postası için | Yönetim adresleri; virgülle birden çok adres yazılabilir. |

Form yüklemesi için başka ortam değişkeni gerekmez. Yönetim e-postası yalnızca üç Resend değişkeni de tanımlıysa gönderilir.

Resend, gönderen alan adının doğrulanmış olmasını ister. Resend → Domains bölümünde `GONDEREN_ADRES` alan adı `verified` olmalıdır; değilse board maili gönderilemez. Doğrulanmamış gönderen 403 döndürür; worker bunu `bildirim-hatasi` olarak günlüğe yazar, yükleme yine `201` döner. Değerler yalnızca ortam değişkenlerinde tutulur; kaynak kodda, istemcide ve loglarda yer almaz.

## 4. Yayına alma

### Seçenek A — Freebuff Sites (kullanılan yol)

1. `deploy.json` manifesti ile `src/worker.js` ve `public/` yüklenir. Yalnızca `public/` klasörü siteye çıkar; yayına girmeyecek görseller `kaynak/` altında tutulur ve git'e eklenmez.
2. Gizli değişkenler Sites → Secrets bölümünden girilir; üretim ve önizleme için ayrı ayrı tanımlanır: `YUKLEME_ADRESI`, `YUKLEME_ANAHTARI` (form yüklemesi); `RESEND_API_KEY`, `GONDEREN_ADRES`, `BILDIRIM_ALICI` (yönetim e-postası); `TWITTERAPI_KEY`, `TWITTERAPI_KEY_2`, `TWITTERAPI_KEY_3` (X akışı).
3. Değişiklikler önce `main` dalına commit edilir ve GitHub'a gönderilir; sonra üretim ortamına dağıtım yapılır. Her dağıtım bir istek kimliği (`requestId`) ile izlenir; `succeeded` sonucu dağıtımın yapıldığını gösterir; sitenin yayında olduğu dağıtım kaydındaki `published: true` değerinden kontrol edilir.
4. Bir kez gerçek dosyayla yüklenir; dosya Drive klasöründe görünmelidir.
5. Dağıtımdan sonra canlı sayfalar ve stil dosyası sürümü kontrol edilir.

### Seçenek B — Cloudflare Workers

```bash
npx wrangler secret put YUKLEME_ADRESI
npx wrangler secret put YUKLEME_ANAHTARI
npx wrangler deploy
```

### Yayındaki ortamlar (19 Aralık 2026)

**Üretim (asıl adres)**

- Adres: https://www.besiktaslihukukculardernegi.com (asıl adres; kök adres ve HTTP buraya yönlendirilir). Platform adresi https://besiktasli-hukukcular-dernegi-pj10u7.freebuff.site de açıktır.
- Alan adı 15 Aralık 2026'da bağlandı. Cloudflare DNS'te `www` CNAME kaydı Freebuff Sites hedefine yönlendirilir (DNS only). `info@besiktaslihukukculardernegi.com` adresi Cloudflare Email Routing ile yönetim Gmail'ine iletilir.
- Durum: yayında (production, `published: true`). Son dağıtım 19 Aralık 2026 11:55 UTC, istek `bhd-deploy-kvkk-metni-061` → `succeeded`.
- Son dağıtım `main` dalındaki `d21ad7f` commit'ini içerir: `/kvkk` sayfasında avukatın verdiği yeni KVKK aydınlatma metni ve açık rıza metni yayındadır; `/uyelik` sayfasındaki zorunlu onay kutusu etiketi yeni metne göre güncellenmiştir. `/`, `/uyelik` ve `/kvkk` sayfaları `styles.css?v=20261218-4` sürümünü yükler; canlı CSS yerel `public/styles.css` ile aynıdır.
- Telefonda vitrin ilk ekrana sığar; üyelik düğmeleri 360×640 ekranda görünür.
- Eski forma ait D1/R2 bağlantıları ve `INCELEME_ANAHTARI`, `YONETIM_ANAHTARI`, önizlemede `SITE_URL` gibi gizli değişkenler platformda tanımlı kalabilir; kod bunları kullanmaz. Sites panelinden silinebilir.

**Önizleme**

- Adres: https://besiktasli-hukukcular-dernegi-pj10u7-preview.freebuff.site
- Durum: yayında (preview, `published: true`). Son dağıtım 19 Aralık 2026 10:44 UTC, istek `bhd-preview-baslik-bosluk-060` → `succeeded`.
- Önizleme, `styles.css?v=20261218-4` sürümünü ve üyelik sayfasındaki yeni onay kutusu etiketini içerir; ancak `/kvkk` sayfası eski metni gösterir. `d21ad7f` commit'i (yeni KVKK aydınlatma metni ve açık rıza metni) önizlemeye dağıtılmadı. Güncel KVKK metnini görmek için üretim adresini kullanın.
- Önizleme ve üretim herkese açıktır; formu gerçek kişisel verilerle denemeyin.

## 5. İçerik nereden güncellenir?

| İçerik | Dosya / yer |
| --- | --- |
| Ana sayfa metinleri | `public/index.html` — `#hakkimizda`, `#uyelik`, `#iletisim` |
| Kapı tasarımı stilleri | `public/styles.css` içindeki “Kapı tasarımı (ana sayfa)” bölümü; seçiciler `.kapi` ile sınırlı |
| Logo | `public/assets/logo-bhd-beyaz.png` (beyaz, koyu zemin), `public/assets/logo-bhd.png`, `public/assets/logo-bhd-256.png`, `public/assets/favicon.png` |
| X hesabı | `x.com/bhd1903` — ana sayfadaki İletişim bölümünde bağlantı olarak yer alır. |
| Instagram hesabı | `instagram.com/besiktaslihukukculardernegibhd` — ana sayfadaki İletişim bölümünde X'in yanında yer alır. |
| X akışı | `#x` bölümü. Sayfa açılınca `public/app.js` `/api/x-akis` ucundan son üç gönderiyi ister; Worker twitterapi.io'dan okur ve 6 saat önbellekle cevap verir. Anahtarlar `TWITTERAPI_KEY`, `TWITTERAPI_KEY_2` ve `TWITTERAPI_KEY_3` sırlarındadır; her istek önce `TWITTERAPI_KEY` ile yapılır, o hata verirse sıradaki anahtarlar denenir. Hiçbiri yoksa uç 503 döner. Akış alınamazsa `public/index.html` içindeki sabit kartlar görünür. |
| X görselleri | Kart görselleri `/api/x-gorsel?u=…` üzerinden gelir. Worker yalnızca `pbs.twimg.com/media` adreslerine izin verir ve görseli bir hafta önbelleğe alır. |
| X kartlarını yenileme | `npm run x:kartlar` (`scripts/x-kartlari-yenile.mjs`). Son üç gönderiyi ve görselleri çeker, `public/index.html` içindeki kartları “x-kartlari:basla” / “x-kartlari:bitir” işaretleri arasında yeniden yazar. `TWITTERAPI_KEY` varsa twitterapi.io'yu, yoksa r.jina.ai'yi kullanır. |
| Üyelik formu bağlantıları | `public/uyelik.html` (indirme dosya kimliği `1hcJBPWFuBkXR2d1VK68Nnfr5r4M74px4`) |
| KVKK aydınlatma metni | `public/kvkk.html` (`/kvkk` sayfası). Dernek avukatı onayından geçmiştir (yürürlük tarihi 15.12.2026). Metin değiştirilirse yeniden onay alınmalıdır. |
| Hakkımızda hizası | 900 px altında `.kapi .metin` ve `.kapi .hakkimizda-gorsel` en fazla `35rem`. 768 px ölçümü: ikisi de sol 38 px, 560 px genişlik. |

## 6. Üyelik formu: indir ve yükle (Google Drive)

- Form sayfası `/uyelik`tir; ana sayfadaki üyelik çağrısı ve menü bağlantıları bu sayfaya gider.
- 1. adım “Formu indirin”: düğme, derneğin Google Drive dosyasını indirir (“BHD_FORM.udf”). İndirme başlamazsa “dosyayı Google Drive'da açın” bağlantısı görünür.
- 2. adım “Formu yükleyin”: dosya seçilir, “Formu yükle” düğmesi `/api/uyelik-formu` ucuna gönderir. Dosya Worker'da saklanmaz; base64 olarak Apps Script aktarımına iletilir ve Drive klasörüne yazılır.
- 2. adımda zorunlu KVKK onay kutusu vardır. Onay verilmezse form gönderilmez; sunucu da `kvkk=1` alanı olmayan isteği 400 ve `onay-yok` koduyla reddeder. Aydınlatma metni `/kvkk` sayfasındadır.
- **Avukat onayı:** KVKK aydınlatma metni ve açık rıza metni dernek avukatı onayından geçti (yürürlük tarihi 15.12.2026). Metin değiştirildiğinde yayına almadan önce yeniden onay alınmalıdır.
- Kabul edilen türler: `udf`, `pdf`, `doc`, `docx`; en fazla 12 MB. İstemci ve sunucu aynı sınırları uygular.
- Sunucu dosya adını kendisi üretir: `uyelik-YYYY-AA-GG-HHMM-xxx.<uzantı>`. Başvuru sahibinin adı dosya adına yazılmaz.
- Başarı durumunda form gizlenir; “Form alındı” paneli dosya adı ve tarihle görünür. Hata durumunda Türkçe mesaj gösterilir.
- Sayfa açılırken `/api/uyelik-durumu` sorulur. Klasör bağlantıya açıksa form hiç gösterilmez; kırmızı uyarı çıkar ve doğrudan klasör bağlantısı gizlenir. Böylece kullanıcı boşuna form doldurmaz.
- `YUKLEME_ADRESI` ve `YUKLEME_ANAHTARI` tanımlı değilken `/api/uyelik-durumu` ve `/api/uyelik-formu` 503 döner; sayfa açılışta “yükleme açılmadı” kutusunu gösterir. Sayfa formu gizler; kutu, telefon (0531 394 14 61) ve dernek adresine elden teslim yedeğini gösterir. Drive klasörü bağlantısı verilmez.
- Farklı kaynaktan gelen istek 403 ile reddedilir.

### Google Drive aktarımının kurulumu

1. drive.google.com → Yeni → Daha fazla → Google Apps Script; `google-drive/uyelik-yukleme.gs` içeriğini yapıştırın.
2. Betikteki `ANAHTAR` değerini en az 32 karakterlik rastgele bir metinle değiştirin.
3. `KLASOR_ID` derneğin paylaşılan klasörüdür (`18zUpG3axc68NBg-Sdf4bX6hbCLhJ8pK6`). Betiği çalıştıracak hesaba bu klasörde düzenleme yetkisi verin.
4. Dağıt → Yeni dağıtım → Web uygulaması; “Şu kişi olarak çalıştır: ben”, “Erişim: herkes”. Çıkan `…/exec` adresini kopyalayın.
5. Sitede (Sites → Secrets) `YUKLEME_ADRESI` ve `YUKLEME_ANAHTARI` değerlerini girin; iki ortam için ayrı ayrı.
6. Bir kez gerçek dosyayla deneyin: dosya `KLASOR_ID` klasöründe görünmelidir.
7. Bekçi e-postası için `BILDIRIM_ALICILARI` değişkenine yönetim adreslerini yazın (virgülle). Boş bırakılırsa betiği çalıştıran hesabın adresine gider.
8. `kurWatchdog` işlevini Apps Script editöründe bir kez çalıştırın ve izinleri onaylayın. Bu, saatlik tetikleyiciyi kurar; ilk taramayı da yapar.

### Bekçi kurulumu — kısa liste

- [ ] **Alıcılar:** Apps Script editöründe üstteki `BILDIRIM_ALICILARI` satırına yönetim adreslerini yazın: `"a@ornek.com, b@ornek.com"`. Boş bırakırsanız mail, betiği çalıştıran hesabın adresine gider. Bu ayar sitedeki Secrets bölümünde değil, betiğin içindedir.
- [ ] **Tetikleyici:** Kaydedin; işlev listesinden `kurWatchdog` seçip **Run** (Çalıştır) düğmesine basın. Drive, Gmail ve tetikleyici izinlerini onaylayın.
- [ ] **Kontrol:** **Triggers** (Tetikleyiciler) sayfasında `kontrolEt` işlevinin saatlik çalıştığını görün.
- [ ] **İlk test:** Klasöre küçük bir deneme dosyası koyun veya gerçek bir yükleme bekleyin. En geç bir saat içinde tek bir özet maili gelmelidir. Mailde şunlar olmalı:
  - Konu: `Drive'da 1 yeni üyelik formu`
  - Dosya adı (ör. `uyelik-2026-12-12-1524-xeq.pdf`)
  - Tarih ve saat (İstanbul) ile Drive bağlantısı
- [ ] **Temizlik:** Deneme dosyasını Drive'dan silin.

Mail gelmezse Apps Script → **Executions** (Yürütmeler) sayfasında `kontrolEt` kaydındaki hatayı okuyun.

Notlar:

- Betik, klasörün paylaşımını her yüklemede kontrol eder. Klasör "Bağlantıya sahip olan herkes" veya "Herkes" erişimindeyse dosya kaydedilmez; yanıt `klasor-acik` koduyla döner; sayfa kırmızı uyarı kutusunu gösterir ve doğrudan Drive klasörü bağlantısını gizler. Klasör yalnızca yönetim hesaplarına açıksa uyarı çıkmaz.
- Yüklenen dosyalar `KLASOR_ID` klasörüne yazılır: https://drive.google.com/drive/folders/18zUpG3axc68NBg-Sdf4bX6hbCLhJ8pK6 . `KLASOR_ID` boş bırakılırsa betik `KLASOR_ADI` adlı klasörü kullanır; yoksa oluşturur.
- Klasörün erişimi daraltılmalı ve yalnızca yönetime açık olmalıdır. Bağlantıya açık klasörde betik yüklemeyi reddeder; form kişisel veri taşır.
- Bekçi (`kontrolEt`) saatte bir klasörü tarar; son taramadan sonra eklenen dosyaları tek e-postada toplar. Google'ın kendi posta servisini kullanır, bu yüzden Resend ya da site çalışmasa da yeni formlar görülür. Günlük gönderim sınırı Google'ın kotasına bağlıdır (tüketici hesaplarında günde 100 alıcı).
- Bekçi zamanı Script Properties içinde `sonKontrol` olarak tutulur. E-posta gönderilemezse zaman güncellenmez ve bir sonraki saat yeniden denenir.
- Resend bildirimi başarısız olursa worker, Apps Script'e `resend-hatasi` bildirimi gönderir; Apps Script, worker'ın gönderdiği site alıcılarına (`BILDIRIM_ALICI`) Google postasıyla “UYARI: yönetim e-postası gönderilemedi” maili atar; Apps Script'teki `BILDIRIM_ALICILARI` yalnızca yedek olarak kullanılır. Başvuru sahibinin yanıtı değişmez; yükleme yine `201` döner.
- Üyelik sayfasında yükleme çalışmazsa aynı klasöre doğrudan yükleme bağlantısı görünür. Klasör bağlantıya açık olduğu için kayıt reddedildiyse bu bağlantı gizlenir.
- Dosyalar derneğin kendi Drive hesabında kalır; site dosyayı saklamaz.
- Apps Script adresini ve anahtarı sohbete veya depoya yazmayın; yalnızca ortam değişkenlerinde tutun.

## 7. Kaldırılan eski akış

Yeni akışa geçilince eski çok adımlı form makinesi kaldırıldı:

- `public/app.js` içindeki çok adımlı form bloğu.
- Worker uçları: `/api/basvuru`, `/api/inceleme`, `/api/inceleme/foto`, `/api/yonetim/*`.
- Yönetim paneli (`public/yonetim.html`, `yonetim.css`, `yonetim.js`) ve inceleme sayfası (`public/basvuru-inceleme.html`, `basvuru-inceleme.js`).
- Alt bilgideki “Yönetim paneli” bağlantısı.
- D1 şeması (`migrations/`), API sınama betiği (`scripts/api-test.mjs`), D1/R2 bağlantıları ve Resend e-posta ayarları.

## 8. Bekleyen işler

1. **Onaylı tüzük metni** — sitede yayımlanmıyor; metin iletildiğinde talep edilirse eklenir.
2. **İmza adımı** — ıslak imza mı, e-imza mı kullanılacağı dernek yönetimince belirlenmeli.
3. **Görseller** — Hakkımızda bölümünde BJK amblemi kullanılıyor (168×198 px kaynak); yüksek çözünürlüklü dosyayla değiştirilmelidir.
4. **Trafik koruması** — istek hızı sınırlandırması (rate limit) eklenmedi.
5. **Drive klasörü erişimi** — klasör bağlantısıyla dosya yüklenebiliyor; erişim yalnızca yönetime açılmalı.

Derneğin e-posta adresi `info@besiktaslihukukculardernegi.com` olarak KVKK metnine ve iletişim bölümüne eklendi.

## 9. Yapılan kontroller

- Sayfalar: `/`, `/uyelik`, `/styles.css`, `/app.js` ve logo dosyaları `200` döndü.
- Yatay taşma: 360, 768 ve 1440 px'te `scrollWidth` görüntü alanına eşit.
- Telefon (360×640): vitrin metni tam, “Üyelik başvurusu” düğmesi ilk ekranda (alt kenar 563 px).
- Üyelik yüklemesi: `.udf` dosyası `201` ile alındı ve Drive aktarımına iletildi; `.exe` `415`, boş dosya `400`, `GET` `405`; ayarlar boşken `503` ve Türkçe uyarı.
- Farklı kaynaktan gelen yükleme isteği `403` döndü.
- Drive betiği sahte Drive ile denendi: dosya `KLASOR_ID` klasörüne yazıldı, yeni klasör oluşturulmadı.
- Eski uçlar kaldırıldıktan sonra `/api/basvuru` ve `/api/yonetim/*` `404` döndü.
- Sayfa açılış kontrolü: klasör kapalıyken form görünür; klasör açıkken uyarı görünür, form ve klasör bağlantısı gizlenir. 360 ve 768 px'te taşma yok.

Test edilmeyenler: gerçek cihaz/Safari-Firefox matrisi, ekran okuyucu ile uçtan uca oturum.

## 10. Sürüm geçmişi (bu notun yazıldığı sıradaki son commit'ler)

- `4e80746` — Üyelik sayfası kapı düzenine geçti; ana sayfa metinleri, amblem ve iletişim bilgileri güncellendi; TESLIM.md kodla eşlendi.
- `7e2a16c` — Eski çok adımlı form makinesi kaldırıldı; yönetim paneli, inceleme sayfaları, migrations ve test betiği silindi.
- `58e0f7a` — Hakkımızda bölümünde metin ve değer listesi 900 px altında aynı ölçüye alındı.
