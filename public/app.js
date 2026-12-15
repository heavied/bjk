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
    var kvkkOnayi = $("#kvkkOnay");
    var yuklemeYeniden = $("[data-yukle-yeni]");
    var yuklemeKapali = $("[data-yukleme-kapali]");
    var yuklemeRiski = $("[data-yukleme-risk]");
    var yuklemeRiskMetni = $("[data-yukleme-risk-metin]");
    var yardimNotu = $("[data-yardim-notu]");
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

    var riskiGoster = function (metin) {
      yuklemeFormu.hidden = true;
      if (yardimNotu) yardimNotu.hidden = true;
      if (!yuklemeRiski) return;
      if (yuklemeRiskMetni) yuklemeRiskMetni.textContent = metin || "";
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
        } else if (sonuc.durum === 200 && sonuc.veri.klasorAcik === true) {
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
      if (kvkkOnayi && !kvkkOnayi.checked) {
        yuklemeUyar("Formu göndermek için KVKK aydınlatma metnini kabul edin.");
        kvkkOnayi.focus();
        return;
      }

      yuklemeUyar("");
      yuklemeDugmeDurumu(true, "Yükleniyor…");

      var govde = new FormData();
      govde.append("dosya", dosya, dosya.name);
      govde.append("kvkk", "1");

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
        if (yardimNotu) yardimNotu.hidden = false;
        yuklemeFormu.hidden = false;
        yuklemeDugmeDurumu(false, "Formu yükle");
        if (yuklemeGirdisi) yuklemeGirdisi.focus();
      });
    }
  }

  /* ------------------------------------------------------------------
     X (Twitter) akışı: son üç gönderiyi tazele
     ------------------------------------------------------------------ */

  var xAkis = $("[data-x-akis]");
  if (xAkis) {
    fetch("/api/x-akis?v=3", { headers: { accept: "application/json" }, cache: "no-store" })
      .then(function (yanit) {
        return yanit.json().catch(function () {
          return {};
        });
      })
      .then(function (veri) {
        if (!veri || veri.ok !== true || !Array.isArray(veri.gonderiler) || !veri.gonderiler.length) {
          return;
        }
        var parca = document.createDocumentFragment();
        veri.gonderiler.forEach(function (gonderi) {
          parca.appendChild(xKarti(gonderi));
        });
        xAkis.textContent = "";
        xAkis.appendChild(parca);
      })
      .catch(function () {
        /* Akış alınamazsa sayfadaki sabit kartlar kalır. */
      });
  }

  function xKarti(gonderi) {
    var kart = document.createElement("article");
    kart.className = "x-kart";
    kart.innerHTML =
      '<a class="x-kart__gorsel" target="_blank" rel="noopener"><img alt="" loading="lazy" width="960" height="720"></a>' +
      '<div class="x-kart__govde">' +
      '<div class="x-kart__ust">' +
      '<img class="x-kart__avatar" src="/assets/logo-bhd-beyaz.png" alt="" width="34" height="34">' +
      '<div class="x-kart__kim"><strong>Beşiktaşlı Hukukçular Derneği</strong><span>@bhd1903 · <time></time></span></div>' +
      '<svg class="x-kart__isaret" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>' +
      '</div>' +
      '<p class="x-kart__metin"></p>' +
      '<a class="x-kart__baglanti" target="_blank" rel="noopener">X\'te aç</a>' +
      '</div>';

    var adres = String(gonderi.adres || "https://x.com/bhd1903");
    var gorselKutu = $(".x-kart__gorsel", kart);
    if (gonderi.gorsel) {
      gorselKutu.href = adres;
      $("img", gorselKutu).src = String(gonderi.gorsel);
    } else if (gorselKutu) {
      gorselKutu.parentNode.removeChild(gorselKutu);
    }

    $(".x-kart__metin", kart).textContent = String(gonderi.metin || "");
    $(".x-kart__baglanti", kart).href = adres;

    var zaman = $("time", kart);
    var tarih = gonderi.tarih ? new Date(gonderi.tarih) : null;
    if (tarih && !isNaN(tarih.getTime())) {
      zaman.dateTime = tarih.toISOString();
      zaman.textContent = tarih.toLocaleDateString("tr-TR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    } else if (zaman) {
      zaman.parentNode.removeChild(zaman);
    }

    return kart;
  }
})();
