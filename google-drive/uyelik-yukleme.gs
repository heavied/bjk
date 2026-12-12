/**
 * Beşiktaşlı Hukukçular Derneği — üyelik formu yükleme aktarımı
 *
 * Bu betik, sitedeki "Formu yükle" adımından gelen dosyayı derneğin
 * Google Drive hesabındaki bir klasöre kaydeder. Sunucu (Cloudflare Worker)
 * dosyayı bu betiğe gönderir; betik dosyayı Drive'a yazar.
 *
 * Kurulum (tek seferlik, tarayıcıdan):
 *  1. drive.google.com → Yeni → Daha fazla → Google Apps Script.
 *  2. Bu dosyanın içeriğini editöre yapıştırın.
 *  3. ANAHTAR değerini uzun, rastgele bir metinle değiştirin (en az 32 karakter).
 *  4. Dağıt → Yeni dağıtım → Tür: Web uygulaması.
 *     - Şu kişi olarak çalıştır: kendi hesabınız.
 *     - Erişim: Herkes.
 *  5. Çıkan web uygulaması adresini (…/exec ile biten) kopyalayın.
 *  6. Sitede (Sites → Secrets) iki değeri girin:
 *       YUKLEME_ADRESI  = kopyaladığınız adres
 *       YUKLEME_ANAHTARI = 3. adımdaki anahtarın aynısı
 *  7. Dosyalar KLASOR_ID ile verilen klasöre yazılır. Betiği çalıştıran hesabın
 *     bu klasöre düzenleme yetkisi olmalıdır; yoksa yükleme hata verir.
 *     KLASOR_ID boş bırakılırsa betik KLASOR_ADI adlı klasörü kullanır,
 *     yoksa oluşturur.
 */

var ANAHTAR = "BURAYA-EN-AZ-32-KARAKTERLIK-RASTGELE-ANAHTAR";

// Derneğin paylaşılan üyelik formları klasörü:
// https://drive.google.com/drive/folders/18zUpG3axc68NBg-Sdf4bX6hbCLhJ8pK6
var KLASOR_ID = "18zUpG3axc68NBg-Sdf4bX6hbCLhJ8pK6";
var KLASOR_ADI = "BHD Üyelik Formları";
var MAKS_BAYT = 12 * 1024 * 1024;

// Formlar kişisel veri taşır. Bu erişimlerde klasör bağlantıya/İnternete açıktır.
var ERISIM_ACIK = [DriveApp.Access.ANYONE, DriveApp.Access.ANYONE_WITH_LINK];

function klasorAcikMi_(klasor) {
  return ERISIM_ACIK.indexOf(klasor.getSharingAccess()) !== -1;
}

function klasorGetir_() {
  if (KLASOR_ID) {
    try {
      return DriveApp.getFolderById(KLASOR_ID);
    } catch (hata) {
      throw new Error(
        "Klasör açılamadı (" + KLASOR_ID + "): " + hata + ". Betiği çalıştıran hesaba klasörde düzenleme yetkisi verin.",
      );
    }
  }
  var klasorler = DriveApp.getFoldersByName(KLASOR_ADI);
  if (klasorler.hasNext()) return klasorler.next();
  return DriveApp.createFolder(KLASOR_ADI);
}

function cevap_(govde) {
  return ContentService.createTextOutput(JSON.stringify(govde)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

/** Dağıtımın açık olduğunu ve klasör erişimini tarayıcıdan kontrol etmek için. */
function doGet() {
  var acik = null;
  try {
    acik = klasorAcikMi_(klasorGetir_());
  } catch (hata) {
    acik = null;
  }
  return cevap_({ ok: true, servis: "bhd-uyelik-yukleme", klasorAcik: acik });
}

function doPost(olay) {
  try {
    if (!olay || !olay.postData || !olay.postData.contents) {
      return cevap_({ ok: false, mesaj: "govde-yok" });
    }

    var govde = JSON.parse(olay.postData.contents);
    if (!govde || govde.anahtar !== ANAHTAR) {
      return cevap_({ ok: false, mesaj: "yetkisiz" });
    }

    var ad = String(govde.ad || "uyelik-formu")
      .replace(/[^A-Za-z0-9._-]/g, "_")
      .slice(0, 120);
    if (!ad) ad = "uyelik-formu";

    var baytlar = Utilities.base64Decode(String(govde.veri || ""));
    if (!baytlar.length) return cevap_({ ok: false, mesaj: "bos-dosya" });
    if (baytlar.length > MAKS_BAYT) return cevap_({ ok: false, mesaj: "dosya-cok-buyuk" });

    var klasor = klasorGetir_();
    if (klasorAcikMi_(klasor)) {
      return cevap_({
        ok: false,
        kod: "klasor-acik",
        mesaj:
          "Form şu an kaydedilemiyor. Lütfen daha sonra tekrar deneyin; sorun sürerse 0531 394 14 61 numarasını arayın.",
      });
    }

    var blob = Utilities.newBlob(baytlar, "application/octet-stream", ad);
    var dosya = klasor.createFile(blob);

    return cevap_({ ok: true, kimlik: dosya.getId(), ad: dosya.getName() });
  } catch (hata) {
    return cevap_({ ok: false, mesaj: String(hata).slice(0, 200) });
  }
}
