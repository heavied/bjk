# Beşiktaşlı Hukukçular Derneği — Teslim Notu

Kurumsal ana sayfa ve ayrı üyelik başvuru sayfası ile başvuru altyapısı. Siyah–beyaz–kırmızı tasarım; ana sayfada Hakkımızda, Üyelik çağrısı ve İletişim bölümleri, iletişim alanında gömülü Google Haritalar görünümü.

## 1. Teslim edilenler

| Bileşen | Konum |
| --- | --- |
| Ana sayfa (HTML/CSS/JS) | `public/index.html`, `public/styles.css`, `public/app.js` |
| Üyelik başvuru sayfası | `public/uyelik.html` — `/uyelik` adresinde yayımlanır |
| Logo ve görseller | `public/assets/` (logo: `logo-bhd.png`, `logo-bhd-256.png`, `favicon.png`; görseller: `assets/img/`) |
| Sunucu API'si (Cloudflare Worker) | `src/worker.js` |
| Veritabanı şeması | `migrations/0001_init.sql` |
| Başvuru inceleme sayfası | `public/basvuru-inceleme.html`, `public/basvuru-inceleme.js` |
| Yönetim paneli | `public/yonetim.html`, `public/yonetim.css`, `public/yonetim.js` |
| Yerel/üretim yapılandırması | `wrangler.jsonc`, `deploy.json` |
| Örnek ortam ayarları | `.dev.vars.example` |
| API sınama betiği | `scripts/api-test.mjs` |

Çalışma biçimi: statik dosyalar Cloudflare Assets üzerinden sunulur, `/api/*` yollarını Worker karşılar. Başvurular D1 veritabanına, fotoğraflar R2 kovasına yazılır; bildirim Resend üzerinden e-posta ile gönderilir.

## 2. Yerel kurulum

Gereksinim: Node.js 20 veya üzeri.

```bash
npm install
cp .dev.vars.example .dev.vars     # değerleri doldurun
npm run db:local                   # yerel D1 tablosunu oluşturur
npm run dev                        # http://127.0.0.1:8787
npm run test:api                   # ayrı bir terminalde, sunucu açıkken
```

- `npm run db:reset` yerel veritabanını silip yeniden kurar.
- `.dev.vars` sürüm kontrolüne girmez. E-posta anahtarı boş bırakılırsa başvurular kaydedilir, bildirim `yapilandirilmadi` durumunda kuyrukta bekler.
- Yerel `.dev.vars` içine `RESEND_API_KEY` **bilerek konmamıştır**: sınama betiği başvuru başına gerçek e-posta gönderdiği için anahtarsız yerel çalışma, testlerin canlı e-posta üretmesini engeller. Yerelde gerçek gönderim denenecekse anahtar geçici olarak eklenip test sonrası kaldırılmalıdır.
- İnceleme bağlantısı, API yanıtında yalnızca `x-yonetim-anahtari` başlığı `YONETIM_ANAHTARI` ile eşleşen doğrulama isteklerinde döner. Sınama betiği bu başlığı kullanır; herkese açık yanıtlarda bağlantı yer almaz.

### Sürüm kontrolü

Proje artık bir git deposudur (`git init -b main`). Sunucu tarafı uzak depo (remote) tanımlı değildir; geçmiş yalnızca bu makinede tutulur.

```bash
git log --oneline
git status
```

- `.gitignore`; `node_modules/`, `.wrangler/`, `.tools/`, `.dev.vars`, `.env`, `.secrets/`, `.cloud-attachments/` ve `*.log` yollarını dışlar. Gizli değerler ve yerel araç zinciri sürüm kontrolüne girmez.
- İlk commit `6d8c214` (27 dosya) tüm site, Worker, şema ve betikleri içerir. Yeni bir uzak depoya gönderilecekse `git remote add origin …` sonrası `git push -u origin main`.

## 3. Ortam değişkenleri

| Değişken | Zorunlu | Açıklama |
| --- | --- | --- |
| `RESEND_API_KEY` | Bildirim için | Resend API anahtarı; **iki ortamda da tanımlıdır** (yalnızca gönderme yetkili kısıtlı anahtar). Tanımlı değilse başvuru yine kaydedilir, bildirim `yapilandirilmadi` olarak kuyrukta bekler. |
| `BILDIRIM_ALICI` | Evet | Başvuru bildirimlerinin gideceği adres (`heavie@gmail.com`). |
| `GONDEREN_ADRES` | Evet | Resend'de doğrulanmış gönderen. **Şu an geçici:** `BHD Başvuru <onboarding@resend.dev>`; ayrıntı ve kalıcı çözüm için bkz. bölüm 4. |
| `INCELEME_ANAHTARI` | Evet | İnceleme bağlantısı imza anahtarı (en az 32 karakter rastgele değer). |
| `INCELEME_BAGLANTI_TTL_SANIYE` | Hayır | Bağlantı ömrü; varsayılan 604800 (7 gün). |
| `YONETIM_ANAHTARI` | Hayır | Başarısız bildirimleri elle tekrar denemek için taşıyıcı anahtar. |
| `SITE_URL` | Hayır | Sitenin herkese açık adresi; e-posta bağlantıları bu adresten üretilir. Tanımlı değilse istek adresi (`url.origin`) kullanılır — üretimde tanımlı değildir, önizlemede tanımlıdır. |

Sağlayıcı anahtarları yalnızca ortam değişkenlerinde tutulur; kaynak kodda, istemcide ve loglarda yer almaz.

## 4. E-posta gönderimi (Resend)

**Durum (25 Kasım 2026): çalışıyor.** Resend hesabı açıldı, yalnızca e-posta gönderme yetkisi olan kısıtlı bir API anahtarı üretildi ve `RESEND_API_KEY` olarak hem üretim hem önizleme ortamına eklendi. Üretimde gerçek bir başvuruyla uçtan uca doğrulandı (bkz. aşağıdaki “Doğrulama”).

**Gönderen adresi geçicidir.** Dernek alan adı Resend'de DNS kayıtlarıyla doğrulanmadığı için alan adına ait bir gönderen kullanılamıyor. `heavie@gmail.com` gönderen olarak denendi ve Resend isteği reddetti:

```
403 The gmail.com domain is not verified. Please add and verify your domain on https://resend.com/domains
```

Bu nedenle `GONDEREN_ADRES` şu an Resend'in test göndereni `BHD Başvuru <onboarding@resend.dev>` değerindedir. Bu gönderen **yalnızca Resend hesabının sahibi olan adrese** teslim eder; `BILDIRIM_ALICI` (`heavie@gmail.com`) hesabın kendi adresi olduğu için gönderim çalışır, alıcı başka bir adrese çevrilirse Resend isteği reddeder. Kalıcı çözüm üç adımdır:

1. Dernek alan adını Resend'de SPF/DKIM kayıtlarıyla doğrulayın.
2. `GONDEREN_ADRES` değerini doğrulanmış alan adından bir adres yapın, ör. `BHD Başvuru <basvuru@alanadi.org>` (Sites → Secrets, iki ortam ayrı ayrı).
3. Yeni gönderenle bir başvuru gönderip `bildirim_durumu = gonderildi` olduğunu doğrulayın.

Yayındaki anahtar yalnızca gönderme yetkisi taşıdığı için `/domains` gibi yönetim uçları `401` döner; bu beklenen davranıştır, anahtarın gönderme dışında yetkisi yoktur.

E-posta konusu yalnızca `Başvuru BHD-YYYY-XXXXXX` biçimindedir. Gövdede kişisel veri bulunmaz; yalnızca referans, alınma zamanı ve süreli inceleme bağlantısı yer alır. Sağlayıcı yoksa/başarısız olursa kayıt korunur, `bildirim_durumu` alanı `yapilandirilmadi` veya `basarisiz` olarak ayrı izlenir. Gönderim başarısız olduğunda 3 kez otomatik denenir.

**Doğrulama (üretim).** İki gerçek başvuru gönderildi:

- Geçersiz gönderenle (`heavie@gmail.com`) yapılan deneme `basarisiz` olarak kaydedildi, hata `resend-403` (beklenen).
- Geçici test göndereniyle yapılan deneme `BHD-2026-9NSY4X` referansıyla `201`, yanıt `bildirimDurumu: "gonderildi"`, tek deneme, hata yok.

Her iki test kaydı silindi, üretim veritabanı boş bırakıldı. Gönderim “gelen kutusuna düştü” diye değil, Resend API’sinin kabul yanıtı (`200`) ve kaydın `gonderildi` durumuyla doğrulanmıştır.

Başarısız bildirimleri toplu tekrar denemek için:

```bash
curl -X POST https://SITE_ADRESI/api/yonetim/bildirim-tekrar \
  -H "Authorization: Bearer $YONETIM_ANAHTARI"
```

Betik en fazla 25 kaydı dener ve sonucu döndürür.

## 5. Yayına alma

### Seçenek A — Freebuff Sites (önerilen)

1. Site oluşturulur, önizleme ortamına D1 (`DB`) ve R2 (`FILES`) eklenir.
2. `deploy.json` manifesti ile `src/worker.js` ve `public/` yüklenir.
3. Gizli değişkenler platformun Secrets bölümünden girilir: `RESEND_API_KEY`, `INCELEME_ANAHTARI`, `YONETIM_ANAHTARI`, `BILDIRIM_ALICI`, `GONDEREN_ADRES`. `SITE_URL` isteğe bağlıdır; tanımlı değilse istek adresinden üretilir.
4. İlk yayından sonra D1 şeması uygulanır (Sites panelindeki D1 konsolu veya `wrangler d1 execute`).
5. Başvuru formu bir kez gerçek gönderimle denenir, bildirim e-postası ve inceleme bağlantısı kontrol edilir.

### Seçenek B — Cloudflare Workers

```bash
npx wrangler d1 create bhd-basvuru         # database_id değerini wrangler.jsonc'ye yazın
npx wrangler r2 bucket create bhd-basvuru-fotograf
npx wrangler d1 execute DB --remote --file=migrations/0001_init.sql
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put INCELEME_ANAHTARI
npx wrangler secret put YONETIM_ANAHTARI
npx wrangler deploy
```

`SITE_URL` ve `GONDEREN_ADRES` değerlerini `wrangler.jsonc` içindeki `vars` bölümünde güncelleyin. Özel alan adı bağlandıktan sonra `SITE_URL` değerini o adres yapın.

### Yayındaki ortamlar (25 Kasım 2026)

**Üretim (asıl adres)**

- Adres: https://besiktasli-hukukcular-dernegi-pj10u7.freebuff.site
- Durum: yayında (production, `published: true`). Son dağıtım 11 Aralık 2026 10:23 UTC, istek `bhd-production-deploy-slogan-001` → `succeeded`. Bu sürüm kaldırılmış form açıklamasını ve marka alt sloganını içermez; ilk slaytın ana başlığı “Beşiktaşlı Hukukçular Derneği”dir.
- Bağlı kaynaklar: üretim için ayrı D1 `DB` ve R2 `FILES`; üretim veritabanı boş başlar, şema ilk API isteğinde kurulur.
- Tanımlı gizli değişkenler (5/25): `INCELEME_ANAHTARI`, `YONETIM_ANAHTARI`, `BILDIRIM_ALICI`, `GONDEREN_ADRES`, `RESEND_API_KEY`. `SITE_URL` tanımlı değildir; e-posta bağlantıları istek adresinden (üretim alan adı) üretilir.
- E-posta bildirimi çalışır durumda: uçtan uca doğrulandı (`gonderildi`), test kayıtları silindi, veritabanı boş.
- Canlı API testi: `scripts/api-test.mjs` üretim adresine karşı 72/72 geçti (anahtar eklenmeden önceki sürüm). Betik artık 73 kontrol içerir; `RESEND_API_KEY` tanımlı olduğu için “sağlayıcı yokken durum `yapilandirilmadi`” kontrolü tasarım gereği başarısız olur. Bu betik üretime karşı çalıştırılırsa gerçek e-posta gönderir (bkz. bölüm 10).

**Önizleme**

- Adres: https://besiktasli-hukukcular-dernegi-pj10u7-preview.freebuff.site
- Durum: yayında (preview). Son dağıtım 11 Aralık 2026 10:23 UTC, istek `bhd-preview-deploy-slogan-001` → `succeeded`; aynı sürüm canlıda doğrulandı.
- Bağlı kaynaklar: D1 `DB`, R2 `FILES`. Şema ilk API isteğinde otomatik kurulur (idempotent).
- Tanımlı gizli değişkenler (6/25): `INCELEME_ANAHTARI`, `YONETIM_ANAHTARI`, `SITE_URL`, `BILDIRIM_ALICI`, `GONDEREN_ADRES`, `RESEND_API_KEY`.
- `GONDEREN_ADRES` üretimle aynı geçici değerdir (`BHD Başvuru <onboarding@resend.dev>`); alan adı doğrulanınca iki ortamda birlikte değiştirilmelidir.
- Önizleme ve üretim ortamları herkese açıktır; formu gerçek kişisel verilerle denemeyin. Her iki ortamın veritabanındaki test kayıtları silindi.

## 6. İçerik nereden güncellenir?

| İçerik | Dosya / yer |
| --- | --- |
| İletişim bilgileri | `public/index.html` içindeki `#iletisim` bölümü ve alt bilgi |
| Hakkımızda metni ve yönetim bilgileri | `public/index.html` içindeki `#hakkimizda` bölümü |
| Ana slider görselleri ve metinleri | `index.html` içindeki `[data-slayt]` blokları; 2. ve 3. slayt `hero-2.jpg`, `hero-3.jpg` kullanır, 1. slayt fotoğraf yerine `logo-bhd-512.png` amblemini gösterir (`hero-1.jpg` artık kullanılmıyor) |
| Logo | `public/assets/logo-bhd.png` (512×512), `logo-bhd-256.png`, `favicon.png` |
| X akışı (ana sayfa) | `GET /api/x-akisi` → `src/worker.js` içindeki `xAkisi`; `x.com/bhd1903` sayfasından son 6 gönderiyi okur, 15 dakika önbellekler. Kartlar `public/app.js` ve `public/styles.css` içinde (`.x-kart`). |
| Üyelik formu alanları ve form adımları | `public/uyelik.html` |
| KVKK aydınlatma metni | `public/uyelik.html` içindeki “Kişisel veriler” bilgi kutusu (onaylı metin gelince değiştirilecek) |
| Başvuru alıcısı | `BILDIRIM_ALICI` ortam değişkeni |


## 7. Yönetim paneli

Adres: `/yonetim.html` (site alt bilgisinde “Yönetim paneli” bağlantısı). E-posta bağlantısına ihtiyaç duymadan başvuruları görmek için.

- Giriş: `YONETIM_ANAHTARI` değeri. Anahtar yalnızca sekme oturumunda (`sessionStorage`) tutulur, çıkışta silinir; çerez veya kalıcı depolama kullanılmaz.
- Liste: referans, tarih, ad soyad, bildirim durumu (gönderildi / başarısız / yapılandırılmadı / beklemede), fotoğraf var/yok, “Ayrıntılar” bağlantısı ve kayıt başına “Düzenle” / “Sil” düğmeleri.
- Ayrıntılar bağlantısı her kayıt için sunucuda imzalanır (7 gün) ve mevcut inceleme sayfasını açar; T.C. kimlik numarası ve diğer hassas alanlar listede gösterilmez, yalnızca bu bağlantının arkasındadır.
- Durum filtresi, sayfalama (“Daha fazla göster”, 50’şer) ve “Bildirimleri yeniden dene” düğmesi (başarısız/kuyruktaki bildirimler için mevcut yönetim uç noktasını kullanır).
- CSV indirme: “CSV indir” düğmesi, o an seçili durum filtresiyle tüm kayıtları `basvurular-YYYY-AA-GG.csv` olarak indirir. Dosyada yalnızca referans, tarih, ad soyad ve bildirim durumu bulunur; T.C. kimlik numarası, telefon, adres ve fotoğraf dosyaya yazılmaz. Dosya Excel’de Türkçe karakterlerin bozulmaması için UTF-8 BOM ve `;` ayracıyla üretilir; hücreler tırnaklanır ve `=`, `+`, `-`, `@` ile başlayan değerler formül olarak çalışmasın diye etkisizleştirilir.
- Düzenleme: satırdaki “Düzenle” düğmesi pencereyi açar; ad soyad, T.C. kimlik numarası, doğum tarihi/yeri, baba ve ana adı, cep telefonu, meslek, medeni hâl, ikametgâh adresi, yasal engel ve açıklaması değiştirilebilir. Kaydetmeden önce alanlar sunucuda başvuru formuyla aynı kurallarla yeniden doğrulanır; hata varsa alanlar işaretlenir ve kayıt yazılmaz. Referans, kayıt tarihi, bildirim durumu ve fotoğraf bu ekrandan değişmez.
- Silme: “Sil” düğmesi onay penceresi açar. Onaylanınca D1 kaydı ve varsa R2 fotoğrafı kalıcı olarak silinir; işlem geri alınamaz.
- Mobilde tablo yerine kart düzeni; tüm hedefler en az 44 px, sayfa `noindex`.

Uç noktalar: `GET /api/yonetim/basvurular?limit=&offset=&durum=`, `GET /api/yonetim/basvurular.csv?durum=`, `GET /api/yonetim/basvuru?id=`, `POST /api/yonetim/basvuru-guncelle` (`{ id, veri }`), `POST /api/yonetim/basvuru-sil` (`{ id }`) ve `POST /api/yonetim/bildirim-tekrar`; hepsi `Authorization: Bearer $YONETIM_ANAHTARI` ister. Anahtar tanımlı değilse 503, yanlışsa 401 döner. Güncelleme ve silme istekleri farklı kaynaktan gelirse 403 ile reddedilir; doğrulama başarısız alanlar güncellemede 422 ile döner.

## 8. Üyelik formunun davranışı

- Form ayrı bir sayfadadır (`/uyelik`); ana sayfadaki üyelik çağrısı ve menü bağlantıları bu sayfaya gider.
- Üç adım: kimlik/nüfus, meslek/iletişim, beyan ve gönderim. Tek sütun, mobil öncelikli.
- Geri dönüşte girilen yanıtlar korunur; üçüncü adımda düzenlenebilir özet gösterilir.
- Zorunlu alanlar yalnızca kâğıt formdaki temel alanlardır. Eski nüfus cüzdanı alanları (cilt, sayfa, kütük sıra no, veriliş bilgileri), baba adı, ana adı, nüfusa kayıt bilgileri, medeni hâl, meslek ve iş adresi isteğe bağlıdır.
- “Tüzüğü okudum” beyanı, onaylı tüzük yayımlanana kadar **alınmaz**. Form yan panelinde imza adımının dernek yönetimince yürütüleceği açıkça belirtilir; onay kutuları imza yerine sunulmaz.
- Her geçerli başvuru D1'e yazılır, referans üretir ve `heavie@gmail.com` adresine bildirilir.
- Aynı başvuru anahtarıyla ikinci gönderim yeni kayıt oluşturmaz; aynı referans döner (çift tıklama koruması).
- Sunucu taraflı doğrulama: zorunlu alanlar, T.C. kimlik numarası algoritması, telefon, tarihler, uzunluklar, fotoğraf türü (JPEG/PNG/WebP, sihirli bayt kontrolü) ve 2 MB boyut sınırı.
- Kişiye özel inceleme bağlantısı HMAC ile imzalanır, varsayılan 7 gün geçerlidir; belirteç URL sorgu dizesinde değil `#` bölümünde taşınır ve sunucuya POST gövdesiyle gönderilir.
- Başarı mesajı gerçek kayıt sonucuna göre gösterilir; e-posta durumu ayrıca belirtilir.

## 9. Bekleyen resmî belgeler ve servis ayarları

1. **Onaylı tüzük metni** — sitede yayımlanmıyor; metin iletildiğinde talep edilirse ayrı bir bölüm olarak eklenir.
2. **Onaylı KVKK aydınlatma metni** — formun başında yer alacak; şu anda bilgilendirme notu taslak niteliğindedir.
3. **İmza adımı** — ıslak imza mı, e-imza mı kullanılacağı ve nasıl tamamlanacağı dernek yönetimince belirlenmeli.
4. **Resend alan adı doğrulaması** — API anahtarı tanımlı ve gönderim uçtan uca çalışıyor; ancak dernek alan adı DNS ile doğrulanmadığı için gönderen geçici `BHD Başvuru <onboarding@resend.dev>` değerinde. Bu gönderen yalnızca `heavie@gmail.com` adresine teslim eder. Alan adı doğrulanıp `GONDEREN_ADRES` kalıcı adrese çevrilmeli (bölüm 4).
5. **Telefon ve e-posta bilgileri** — siteye eklenecek kurumsal iletişim bilgileri iletilmedi.
6. **Yönetim listesi ve unvanlar** — mevcut başkan bilgisi kaynak rapora dayanır; dernek onayı alınmalı.
7. **Görseller** — slider ve hakkımızda görselleri yapay üretim yer tutuculardır; derneğin kendi arşivinden lisanslı fotoğraflarla değiştirilmelidir.
8. **Veri saklama süresi ve başvuru arşivi** — kabul/ret sonrası saklama ve silme politikası belirlenmeli; D1 yedeği alınmalı.
9. **Alan adı ve SSL** — yayın adresi kesinleşince `SITE_URL` güncellenmeli.
10. **Trafik koruması** — istek hızı sınırlandırması (rate limit) eklenmedi; yayın öncesi değerlendirilmelidir.

## 10. Yapılan kontroller

`scripts/api-test.mjs` şu anda 73 kontrol içerir. Yerel Wrangler (workerd) ortamında ve yayındaki adreslerde `npm run test:api` ile çalıştırıldı; aşağıdaki davranışlar doğrulandı. Setin bir kontrolü (“E-posta sağlayıcısı yokken bildirim durumu ayrı izleniyor”) yalnızca `RESEND_API_KEY` tanımsızken geçer; anahtar tanımlı ortamda bu kontrol başarısız olur ve bu beklenen durumdur.

- Sayfa, stil ve logo 200 döndü.
- Geçerli başvuru 201 ile kaydedildi, referans üretildi, yanıtta kişisel veri yok.
- Aynı anahtarla yinelenen gönderim ikinci kayıt oluşturmadı.
- Geçersiz T.C. kimlik numarası, boş ad soyad ve geçersiz telefon 422 ile reddedildi.
- Yanlış fotoğraf türü ve 2 MB üzeri fotoğraf reddedildi.
- Farklı kaynaktan (Origin) gelen istek 403 döndü.
- Geçersiz/süresi dolmuş inceleme belirteci 401 döndü; geçerli bağlantı bilgileri ve fotoğrafı `no-store` ile sundu.
- Bildirim tekrar denemesi yetkisiz istekte 401, yetkili istekte 200 döndü.
- Yönetim paneli: anahtarsız ve yanlış anahtarla 401; doğru anahtarla liste, toplam, kayıt bağlantısı ve durum filtresi; sayfalama sınırı; liste yanıtında T.C. kimlik numarası yok.
- CSV indirme: anahtarsız 401; yetkili istekte `text/csv`, `attachment` ve `no-store`; UTF-8 BOM; dört sütunlu başlık; yeni kayıt dosyada; T.C. kimlik numarası, telefon, adres ve fotoğraf bilgisi dosyada yok; durum filtresi uygulanıyor.
- Panel arayüzü yerelde tarayıcıda açıldı: anahtarla giriş, 6 kayıt, durum rozetleri, ayrıntı bağlantısı; 360 px’te kart düzeni, yatay taşma yok, 44 px altı hedef yok.
- Canlı önizlemede panel sayfası ve yanlış anahtar yolu tarayıcıda doğrulandı: 401 sonrası “Anahtar geçersiz” mesajı göründü, anahtar oturumdan silindi. Canlıda doğru anahtarla liste görünümü, gizli anahtar sohbete yazılmadığı için yalnızca API testleriyle doğrulandı.

Yayındaki önizlemede ayrıca: HTML/CSS/JS/JSON içerik türleri doğru sunuldu; form gerçek uç noktaya gönderilerek `BHD-2026-L937GM` referansıyla kaydedildi; inceleme bağlantısı tarayıcıda açıldı ve fotoğraf R2'den geldi; boş hata mesajlarının görünmediği (25 gizli hata alanı) doğrulandı.

Tarayıcıda (Chromium, 1440×900, 768×900 ve 360×780) yapılan kontroller:

- Her üç genişlikte `scrollWidth` görüntü alanına eşit; yatay taşma yok.
- Görünür tüm bağlantı, düğme, sekme ve form alanları en az 44 px yüksekliğinde.
- Mobil menü açılıp kapanıyor, `aria-expanded` güncelleniyor, odak ilk bağlantıya taşınıyor, bağlantılar 60 px yüksekliğinde.
- Slider okları, noktaları ve sayaç elle ilerliyor; otomatik geçiş yok.
- Boş form gönderiminde 4 alan hatası, `aria-invalid`, görünür hata özeti ve ilk hatalı alana odak doğrulandı.
- Adım 1'den adım 2'ye geçip geri dönüldüğünde girilen ad soyad korunuyor; 3. adımda üç gruplu özet oluşuyor.
- Form arayüzden doldurulup gönderildi; kayıt `BHD-2026-B475KW` referansıyla oluştu ve başarı paneli gerçek kayıt sonucunu gösterdi.
- Üretilen inceleme bağlantısı tarayıcıda açıldı; başvuru bilgileri görüntülendi, fotoğraf alanı ve bildirim durumu yerinde.

**E-posta anahtarı eklendikten sonra yapılan doğrulamalar (üretim):**

- Gönderen testi: `onboarding@resend.dev` ile doğrudan Resend isteği `200`; `heavie@gmail.com` gönderenle `403` (`The gmail.com domain is not verified`).
- Uçtan uca başvuru: `201`, `bildirimDurumu: "gonderildi"`, tek deneme, hata yok (`BHD-2026-9NSY4X`).
- Son sürümün canlı kontrolü (önizleme ve üretim): `/`, `/uyelik`, `/styles.css` `200`; kaldırılan form açıklaması, `marka__alt` sloganı ve “Hukuk · Dayanışma · Camia” satırı `0`; `marka__ad` ve `adim-listesi` yerinde.
- Ana başlık değişikliği (11 Aralık 2026): her iki ortamda `/` `200`; `<h2 class="vitrin__baslik">Beşiktaşlı Hukukçular Derneği</h2>` var, “ortak sesi” metni `0`.

Test edilmeyenler: bildirim e-postasının gelen kutusunda gözle görülmesi (yalnızca Resend API yanıtı ve kayıttaki `gonderildi` durumu doğrulandı), gerçek cihaz/Safari-Firefox matrisi, ekran okuyucu ile uçtan uca oturum. Görsel slider kırpımları 1440 px'te gözlendi; 360/768 px'te taşma ve ölçüler sayısal olarak doğrulandı, ancak bu iki genişlikte slider'ın görsel kırpımı ekran görüntüsüyle ayrıca incelenmedi.
