/* Beşiktaşlı Hukukçular Derneği — tek sayfa davranışları */
(function () {
  "use strict";

  var $ = function (secici, kok) {
    return (kok || document).querySelector(secici);
  };
  var $$ = function (secici, kok) {
    return Array.prototype.slice.call((kok || document).querySelectorAll(secici));
  };

  /* ------------------------------------------------------------------
     Üst menü
     ------------------------------------------------------------------ */

  var menuDugmesi = $("[data-menu-dugmesi]");
  var anaMenu = $("[data-ana-menu]");
  var siteBasligi = $("[data-site-basligi]");

  function menuyuKapat(odakDon) {
    if (!anaMenu || !menuDugmesi) return;
    anaMenu.classList.remove("is-acik");
    document.body.classList.remove("menu-acik");
    menuDugmesi.setAttribute("aria-expanded", "false");
    if (odakDon) menuDugmesi.focus();
  }

  if (menuDugmesi && anaMenu) {
    menuDugmesi.addEventListener("click", function () {
      var acik = menuDugmesi.getAttribute("aria-expanded") === "true";
      if (acik) {
        menuyuKapat(false);
      } else {
        anaMenu.classList.add("is-acik");
        document.body.classList.add("menu-acik");
        menuDugmesi.setAttribute("aria-expanded", "true");
        var ilkBaglanti = anaMenu.querySelector("a");
        if (ilkBaglanti) ilkBaglanti.focus();
      }
    });

    anaMenu.addEventListener("click", function (olay) {
      if (olay.target.closest("a")) menuyuKapat(false);
    });

    document.addEventListener("keydown", function (olay) {
      if (olay.key === "Escape" && menuDugmesi.getAttribute("aria-expanded") === "true") {
        menuyuKapat(true);
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 900) menuyuKapat(false);
    });
  }

  if (siteBasligi) {
    var kaydirmaDurumu = function () {
      siteBasligi.classList.toggle("is-kaydirildi", window.scrollY > 12);
    };
    kaydirmaDurumu();
    window.addEventListener("scroll", kaydirmaDurumu, { passive: true });
  }

  var yil = $("[data-yil]");
  if (yil) yil.textContent = String(new Date().getFullYear());

  /* ------------------------------------------------------------------
     Vitrin slaytları (yalnızca elle)
     ------------------------------------------------------------------ */

  var slider = $("[data-slider]");

  if (slider) {
    var slaytlar = $$("[data-slayt]", slider);
    var noktalar = $$("[data-nokta]", slider);
    var sayac = $("[data-sayac]", slider);
    var aktifSlayt = 0;

    var slaytGoster = function (hedef, odakla) {
      if (!slaytlar.length) return;
      aktifSlayt = (hedef + slaytlar.length) % slaytlar.length;

      slaytlar.forEach(function (slayt, sira) {
        var secili = sira === aktifSlayt;
        slayt.classList.toggle("is-aktif", secili);
        slayt.setAttribute("aria-hidden", secili ? "false" : "true");
        if ("inert" in slayt) slayt.inert = !secili;
      });

      noktalar.forEach(function (nokta, sira) {
        var secili = sira === aktifSlayt;
        nokta.classList.toggle("is-aktif", secili);
        nokta.setAttribute("aria-selected", secili ? "true" : "false");
        nokta.tabIndex = secili ? 0 : -1;
      });

      if (sayac) sayac.textContent = String(aktifSlayt + 1).padStart(2, "0");
      if (odakla) {
        var baslik = slaytlar[aktifSlayt].querySelector("h2");
        if (baslik) {
          baslik.setAttribute("tabindex", "-1");
          baslik.focus({ preventScroll: true });
        }
      }
    };

    var ileriDugmesi = $("[data-ileri]", slider);
    var geriDugmesi = $("[data-geri]", slider);

    if (ileriDugmesi) {
      ileriDugmesi.addEventListener("click", function () {
        slaytGoster(aktifSlayt + 1, false);
      });
    }
    if (geriDugmesi) {
      geriDugmesi.addEventListener("click", function () {
        slaytGoster(aktifSlayt - 1, false);
      });
    }

    noktalar.forEach(function (nokta) {
      nokta.addEventListener("click", function () {
        slaytGoster(Number(nokta.getAttribute("data-nokta")), false);
      });
      nokta.addEventListener("keydown", function (olay) {
        if (olay.key === "ArrowRight" || olay.key === "ArrowLeft") {
          olay.preventDefault();
          var yon = olay.key === "ArrowRight" ? 1 : -1;
          slaytGoster(aktifSlayt + yon, false);
          var yeni = noktalar[aktifSlayt];
          if (yeni) yeni.focus();
        }
      });
    });

    slider.addEventListener("keydown", function (olay) {
      if (olay.key === "ArrowRight") {
        olay.preventDefault();
        slaytGoster(aktifSlayt + 1, false);
      } else if (olay.key === "ArrowLeft") {
        olay.preventDefault();
        slaytGoster(aktifSlayt - 1, false);
      }
    });

    slaytGoster(0, false);
  }

  /* ------------------------------------------------------------------
     X akışı (derneğin son gönderileri)
     ------------------------------------------------------------------ */

  var xAkis = $("[data-x-akis]");

  if (xAkis) {
    var xZaman = function (ms) {
      var fark = Math.max(0, Date.now() - ms);
      var dakika = Math.round(fark / 60000);
      if (dakika < 1) return "az önce";
      if (dakika < 60) return dakika + " dakika önce";
      var saat = Math.round(dakika / 60);
      if (saat < 24) return saat + " saat önce";
      var gun = Math.round(saat / 24);
      if (gun < 7) return gun + " gün önce";
      if (gun < 30) return Math.round(gun / 7) + " hafta önce";
      var ay = Math.round(gun / 30);
      if (ay < 12) return ay + " ay önce";
      return Math.round(ay / 12) + " yıl önce";
    };

    var xKart = function (gonderi) {
      var kart = document.createElement("article");
      kart.className = "x-kart";

      var baglanti = document.createElement("a");
      baglanti.className = "x-kart__govde";
      baglanti.href = gonderi.baglanti;
      baglanti.target = "_blank";
      baglanti.rel = "noopener";

      if (gonderi.gorsel) {
        var gorsel = document.createElement("img");
        gorsel.className = "x-kart__gorsel";
        gorsel.src = gonderi.gorsel + "?name=small";
        gorsel.alt = "";
        gorsel.loading = "lazy";
        gorsel.decoding = "async";
        baglanti.appendChild(gorsel);
      }

      var ust = document.createElement("div");
      ust.className = "x-kart__ust";

      var avatar = document.createElement("img");
      avatar.className = "x-kart__avatar";
      avatar.src = "/assets/logo-bhd-256.png";
      avatar.alt = "";
      avatar.width = 36;
      avatar.height = 36;
      avatar.loading = "lazy";

      var kimlik = document.createElement("span");
      kimlik.className = "x-kart__kimlik";

      var ad = document.createElement("span");
      ad.className = "x-kart__ad";
      ad.textContent = "Beşiktaşlı Hukukçular Derneği";

      var kullanici = document.createElement("span");
      kullanici.className = "x-kart__kullanici";
      kullanici.textContent = "@bhd1903 · " + xZaman(gonderi.zaman);

      kimlik.appendChild(ad);
      kimlik.appendChild(kullanici);

      var simge = document.createElement("span");
      simge.className = "x-kart__simge";
      simge.setAttribute("aria-hidden", "true");
      simge.innerHTML =
        '<svg viewBox="0 0 24 24" width="18" height="18" focusable="false" aria-hidden="true"><path fill="currentColor" d="M18.9 2H22l-7 8 8.2 12h-6.4l-5-7.3L5.9 22H2.8l7.5-8.6L2.3 2h6.6l4.5 6.6L18.9 2Zm-1.1 18h1.7L7.3 3.8H5.5L17.8 20Z"/></svg>';

      ust.appendChild(avatar);
      ust.appendChild(kimlik);
      ust.appendChild(simge);
      baglanti.appendChild(ust);

      if (gonderi.metin) {
        var metin = document.createElement("p");
        metin.className = "x-kart__metin";
        metin.textContent = gonderi.metin;
        baglanti.appendChild(metin);
      }

      kart.appendChild(baglanti);
      return kart;
    };

    fetch("/api/x-akisi", { headers: { accept: "application/json" } })
      .then(function (yanit) {
        return yanit.json();
      })
      .then(function (veri) {
        if (!veri || !veri.ok || !veri.gonderiler || !veri.gonderiler.length) return;
        var parca = document.createDocumentFragment();
        veri.gonderiler.slice(0, 6).forEach(function (gonderi) {
          parca.appendChild(xKart(gonderi));
        });
        xAkis.textContent = "";
        xAkis.appendChild(parca);
      })
      .catch(function () {
        /* Akış gelmezse yedek bağlantı görünür kalır. */
      });
  }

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
          return yanit.json().catch(function () {
            return { ok: false, mesaj: "Sunucu yanıtı okunamadı." };
          });
        })
        .then(function (sonuc) {
          yuklemeDugmeDurumu(false, "Formu yükle");
          if (sonuc && sonuc.ok) {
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
          yuklemeUyar((sonuc && sonuc.mesaj) || "Form yüklenemedi. Lütfen tekrar deneyin.");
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
        yuklemeFormu.hidden = false;
        yuklemeDugmeDurumu(false, "Formu yükle");
        if (yuklemeGirdisi) yuklemeGirdisi.focus();
      });
    }
  }

})();
