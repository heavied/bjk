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
            yuklemeFormu.hidden = true;
            if (yuklemeRiski) {
              if (yuklemeRiskMetni) yuklemeRiskMetni.textContent = govde.mesaj || "";
              yuklemeRiski.hidden = false;
              yuklemeRiski.focus({ preventScroll: true });
              yuklemeRiski.scrollIntoView({ behavior: "smooth", block: "center" });
            }
            return;
          }
          if (sonuc.durum === 503) {
            yuklemeUyar("");
            yuklemeFormu.hidden = true;
            if (yuklemeKapali) {
              yuklemeKapali.hidden = false;
              yuklemeKapali.focus({ preventScroll: true });
              yuklemeKapali.scrollIntoView({ behavior: "smooth", block: "center" });
            }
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
        yuklemeFormu.hidden = false;
        yuklemeDugmeDurumu(false, "Formu yükle");
        if (yuklemeGirdisi) yuklemeGirdisi.focus();
      });
    }
  }
})();
