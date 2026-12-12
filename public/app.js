/* Beşiktaşlı Hukukçular Derneği — üyelik formu davranışları */
(function () {
  "use strict";

  var $ = function (secici, kok) {
    return (kok || document).querySelector(secici);
  };

  var yil = $("[data-yil]");
  if (yil) yil.textContent = String(new Date().getFullYear());

  /* ------------------------------------------------------------------
     Üyelik formu yükleme (Google Drive)
     ------------------------------------------------------------------ */

  var yuklemeFormu = $("[data-yukleme]");
  if (yuklemeFormu) {
    var yuklemeUyarisi = $("[data-yukleme-uyari]", yuklemeFormu);
    var yuklemeDugmesi = $("[data-yukle-gonder]", yuklemeFormu);
    var yuklemeSonucu = $("[data-yukleme-basari]");
    var yuklemeOzeti = $("[data-yukleme-ozet]", yuklemeSonucu);
    var yuklemeGirdisi = $("#uyelikDosya");
    var yuklemeYeniden = $("[data-yukle-yeni]");
    var yuklemeKapali = $("[data-yukleme-kapali]");
    var yuklemeRiski = $("[data-yukleme-risk]");
    var yuklemeRiskMetni = $("[data-yukleme-risk-metin]");
    var driveNotu = $("[data-drive-notu]");
    var IZINLI_UZANTILAR = ["udf", "pdf", "doc", "docx"];
    var MAKS_FORM_BAYT = 12 * 1024 * 1024;
    var yukleniyor = false;

    var yuklemeUyar = function (metin) {
      if (!yuklemeUyarisi) return;
      yuklemeUyarisi.textContent = metin || "";
      yuklemeUyarisi.hidden = !metin;
    };

    var yuklemeDugmeDurumu = function (mesgul, etiket) {
      if (!yuklemeDugmesi) return;
      yukleniyor = mesgul;
      yuklemeDugmesi.disabled = mesgul;
      yuklemeDugmesi.textContent = etiket;
    };

    var KLASOR_ACIK_METNI =
      "Yükleme klasörü bağlantıya açık olduğu için form kaydedilmiyor. Klasör erişimi yalnızca yönetime açık olmalı.";

    var riskiGoster = function (metin) {
      yuklemeFormu.hidden = true;
      if (driveNotu) driveNotu.hidden = true;
      if (!yuklemeRiski) return;
      if (yuklemeRiskMetni) yuklemeRiskMetni.textContent = metin || KLASOR_ACIK_METNI;
      yuklemeRiski.hidden = false;
    };

    var kapaliyiGoster = function () {
      yuklemeFormu.hidden = true;
      if (yuklemeKapali) yuklemeKapali.hidden = false;
    };

    var kutuyaGit = function (kutu) {
      if (!kutu) return;
      kutu.focus({ preventScroll: true });
      kutu.scrollIntoView({ behavior: "smooth", block: "center" });
    };

    // Sayfa açılırken klasörün paylaşım durumunu sor; açıksa formu hiç gösterme.
    fetch("/api/uyelik-durumu", { headers: { accept: "application/json" } })
      .then(function (yanit) {
        return yanit
          .json()
          .catch(function () {
            return {};
          })
          .then(function (veri) {
            return { durum: yanit.status, veri: veri };
          });
      })
      .then(function (sonuc) {
        if (sonuc.durum === 503) {
          kapaliyiGoster();
          return;
        }
        if (sonuc.veri && sonuc.veri.ok && sonuc.veri.klasorAcik === true) {
          riskiGoster(sonuc.veri.mesaj);
        }
      })
      .catch(function () {
        /* Durum alınamazsa form görünür kalır; gönderimdeki 409 kontrolü yine korur. */
      });

    yuklemeFormu.addEventListener("submit", function (olay) {
      olay.preventDefault();
      if (yukleniyor) return;

      var dosya = yuklemeGirdisi && yuklemeGirdisi.files ? yuklemeGirdisi.files[0] : null;
      if (!dosya) {
        yuklemeUyar("Lütfen form dosyasını seçin.");
        return;
      }

      var parcalar = dosya.name.split(".");
      var uzanti = parcalar.length > 1 ? parcalar.pop().toLowerCase() : "";
      if (IZINLI_UZANTILAR.indexOf(uzanti) === -1) {
        yuklemeUyar("Dosya UDF, PDF, DOC veya DOCX olmalıdır.");
        return;
      }
      if (dosya.size > MAKS_FORM_BAYT) {
        yuklemeUyar("Dosya 12 MB'tan büyük olamaz.");
        return;
      }

      yuklemeUyar("");
      yuklemeDugmeDurumu(true, "Yükleniyor…");

      var govde = new FormData();
      govde.append("dosya", dosya, dosya.name);

      fetch("/api/uyelik-formu", { method: "POST", body: govde })
        .then(function (yanit) {
          return yanit
            .json()
            .catch(function () {
              return { ok: false, mesaj: "Sunucu yanıtı okunamadı." };
            })
            .then(function (govde) {
              return { durum: yanit.status, govde: govde };
            });
        })
        .then(function (sonuc) {
          var govde = sonuc.govde;
          yuklemeDugmeDurumu(false, "Formu yükle");
          if (govde && govde.ok) {
            if (yuklemeOzeti) {
              yuklemeOzeti.textContent =
                dosya.name +
                " dosyası " +
                new Date().toLocaleDateString("tr-TR", { day: "2-digit", month: "long", year: "numeric" }) +
                " tarihinde alındı.";
            }
            yuklemeFormu.hidden = true;
            if (yuklemeSonucu) {
              yuklemeSonucu.hidden = false;
              yuklemeSonucu.focus({ preventScroll: true });
              yuklemeSonucu.scrollIntoView({ behavior: "smooth", block: "center" });
            }
            return;
          }
          if (govde && govde.kod === "klasor-acik") {
            yuklemeUyar("");
            riskiGoster(govde.mesaj);
            kutuyaGit(yuklemeRiski);
            return;
          }
          if (sonuc.durum === 503) {
            yuklemeUyar("");
            kapaliyiGoster();
            kutuyaGit(yuklemeKapali);
            return;
          }
          yuklemeUyar((govde && govde.mesaj) || "Form yüklenemedi. Lütfen tekrar deneyin.");
        })
        .catch(function () {
          yuklemeDugmeDurumu(false, "Formu yükle");
          yuklemeUyar("Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.");
        });
    });

    if (yuklemeYeniden) {
      yuklemeYeniden.addEventListener("click", function () {
        yuklemeFormu.reset();
        yuklemeUyar("");
        if (yuklemeSonucu) yuklemeSonucu.hidden = true;
        if (yuklemeKapali) yuklemeKapali.hidden = true;
        if (yuklemeRiski) yuklemeRiski.hidden = true;
        if (driveNotu) driveNotu.hidden = false;
        yuklemeFormu.hidden = false;
        yuklemeDugmeDurumu(false, "Formu yükle");
        if (yuklemeGirdisi) yuklemeGirdisi.focus();
      });
    }
  }
})();
