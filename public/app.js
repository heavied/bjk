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
     Üyelik formu
     ------------------------------------------------------------------ */

  var form = $("[data-form]");
  if (!form) return;

  var formKarti = form.closest(".form-kart");
  var adimlar = $$("[data-adim]", form);
  var ilerleme = $("[data-ilerleme]");
  var adimEtiket = $("[data-adim-etiket]");
  var adimBaslik = $("[data-adim-baslik]");
  var geriDugme = $("[data-geri-adim]");
  var ileriDugme = $("[data-ileri-adim]");
  var gonderDugme = $("[data-gonder]");
  var uyariKutusu = $("[data-form-uyari]");
  var basariPaneli = $("[data-basari]");
  var ozetAlani = $("[data-ozet]");
  var tarihAlani = $("[data-tarih]");

  var ADIM_ADLARI = {
    1: "Kimlik ve nüfus bilgileri",
    2: "Meslek ve iletişim bilgileri",
    3: "Beyan ve gönderim",
  };

  var durum = {
    adim: 1,
    foto: null,
    fotoUrl: null,
    anahtar: anahtarUret(),
    gonderiliyor: false,
  };

  var canli = document.createElement("p");
  canli.className = "gizli";
  canli.setAttribute("aria-live", "polite");
  formKarti.appendChild(canli);

  if (tarihAlani) {
    tarihAlani.value = new Date().toLocaleDateString("tr-TR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  }

  function anahtarUret() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    var parcalar = [];
    for (var i = 0; i < 4; i++) parcalar.push(Math.random().toString(36).slice(2, 8));
    return parcalar.join("-");
  }

  function alanGetir(ad) {
    return form.elements[ad];
  }

  function deger(ad) {
    var alan = alanGetir(ad);
    if (!alan) return "";
    if (alan instanceof RadioNodeList || (alan.length && !alan.tagName)) {
      return alan.value || "";
    }
    if (alan.type === "checkbox") return alan.checked;
    return String(alan.value || "").trim();
  }

  function alanKabi(ad) {
    return form.querySelector('[data-alan="' + ad + '"]');
  }

  function alanHatasiniTemizle(ad) {
    var kap = alanKabi(ad);
    if (!kap) return;
    kap.classList.remove("is-hatali");
    var mesaj = kap.querySelector("[data-hata]");
    if (mesaj) {
      mesaj.hidden = true;
      mesaj.textContent = "";
    }
    $$("input, select, textarea", kap).forEach(function (alan) {
      alan.removeAttribute("aria-invalid");
    });
  }

  function alanHatasi(ad, mesaj) {
    var kap = alanKabi(ad);
    if (!kap) return;
    kap.classList.add("is-hatali");
    var hedef = kap.querySelector("[data-hata]");
    if (hedef) {
      hedef.textContent = mesaj;
      hedef.hidden = false;
    }
    $$("input, select, textarea", kap).forEach(function (alan) {
      alan.setAttribute("aria-invalid", "true");
    });
  }

  function tcknGecerliMi(degerMetni) {
    if (!/^[1-9][0-9]{10}$/.test(degerMetni)) return false;
    var d = degerMetni.split("").map(Number);
    var tek = d[0] + d[2] + d[4] + d[6] + d[8];
    var cift = d[1] + d[3] + d[5] + d[7];
    var onuncu = (((tek * 7 - cift) % 10) + 10) % 10;
    if (onuncu !== d[9]) return false;
    var ilkOn = d.slice(0, 10).reduce(function (a, b) {
      return a + b;
    }, 0);
    return ilkOn % 10 === d[10];
  }

  function telefonGecerliMi(ham) {
    var rakam = String(ham).replace(/\D/g, "");
    if (rakam.indexOf("90") === 0 && rakam.length === 12) rakam = rakam.slice(2);
    if (rakam.length === 10 && /^[3-5]/.test(rakam)) return true;
    return rakam.length === 11 && /^0[3-5]/.test(rakam);
  }

  function tarihGecerliMi(ham) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ham)) return false;
    var tarih = new Date(ham + "T00:00:00");
    if (Number.isNaN(tarih.getTime())) return false;
    return tarih.getTime() <= Date.now();
  }

  var ZORUNLU_METIN = {
    adSoyad: "Ad soyad",
    dogumYeri: "Doğum yeri",
    ikametAdresi: "İkametgâh adresi",
    cepTelefonu: "Cep telefonu",
    beyanAdSoyad: "Ad soyad",
  };

  function adimiDogrula(adimNo) {
    var hatalar = [];

    var ekle = function (alan, mesaj) {
      alanHatasi(alan, mesaj);
      hatalar.push({ alan: alan, mesaj: mesaj });
    };

    Object.keys(ZORUNLU_METIN).forEach(function (alan) {
      var kap = alanKabi(alan);
      if (!kap || kap.hidden) return;
      var bolum = kap.closest("[data-adim]");
      if (!bolum || Number(bolum.getAttribute("data-adim")) !== adimNo) return;
      var degerMetni = deger(alan);
      if (!degerMetni) {
        ekle(alan, "Bu alan zorunludur.");
      } else if (alan === "adSoyad" || alan === "beyanAdSoyad") {
        if (degerMetni.length < 3) ekle(alan, "En az 3 karakter giriniz.");
      } else if (alan === "ikametAdresi") {
        if (degerMetni.length < 10) ekle(alan, "Adresi en az 10 karakter olacak şekilde giriniz.");
      }
    });

    if (adimNo === 1) {
      var tckn = deger("tckn");
      if (!tckn) ekle("tckn", "Bu alan zorunludur.");
      else if (!tcknGecerliMi(tckn)) ekle("tckn", "Geçerli bir T.C. kimlik numarası giriniz.");

      var dogum = deger("dogumTarihi");
      if (!dogum) ekle("dogumTarihi", "Bu alan zorunludur.");
      else if (!tarihGecerliMi(dogum)) ekle("dogumTarihi", "Geçerli bir doğum tarihi giriniz.");

      var cuzdanTarihi = deger("cuzdanVerilisTarihi");
      if (cuzdanTarihi && !tarihGecerliMi(cuzdanTarihi)) {
        ekle("cuzdanVerilisTarihi", "Geçerli bir tarih giriniz.");
      }

      if (durum.foto) {
        if (["image/jpeg", "image/png", "image/webp"].indexOf(durum.foto.type) === -1) {
          ekle("foto", "Fotoğraf JPEG, PNG veya WebP olmalıdır.");
        } else if (durum.foto.size > 2 * 1024 * 1024) {
          ekle("foto", "Fotoğraf 2 MB'tan büyük olamaz.");
        }
      }
    }

    if (adimNo === 2) {
      var telefon = deger("cepTelefonu");
      if (!telefon) ekle("cepTelefonu", "Bu alan zorunludur.");
      else if (!telefonGecerliMi(telefon)) ekle("cepTelefonu", "Geçerli bir cep telefonu numarası giriniz (ör. 0532 000 00 00).");
    }

    if (adimNo === 3) {
      if (!deger("yasalEngel")) ekle("yasalEngel", "Bu soruyu yanıtlayın.");
      if (deger("yasalEngel") === "var") {
        var aciklama = deger("yasalEngelAciklama");
        if (aciklama.length < 10) ekle("yasalEngelAciklama", "Lütfen kısa bir açıklama yazın (en az 10 karakter).");
      }
      if (deger("beyan") !== true) ekle("beyan", "Bilgilerin doğruluğunu beyan etmeniz gerekir.");
      if (deger("iletisimOnayi") !== true) ekle("iletisimOnayi", "Başvurunun değerlendirilmesi için onay vermeniz gerekir.");
    }

    return hatalar;
  }

  function uyariyiGoster(hatalar) {
    if (!uyariKutusu) return;
    if (!hatalar.length) {
      uyariKutusu.hidden = true;
      uyariKutusu.textContent = "";
      return;
    }
    uyariKutusu.textContent = "";
    var baslik = document.createElement("strong");
    baslik.textContent = hatalar.length + " alan kontrol edilmeli:";
    var liste = document.createElement("ul");
    hatalar.forEach(function (hata) {
      var li = document.createElement("li");
      var baglanti = document.createElement("a");
      baglanti.href = "#" + hata.alan;
      baglanti.textContent = alanEtiketi(hata.alan) + ": " + hata.mesaj;
      baglanti.addEventListener("click", function (olay) {
        olay.preventDefault();
        var kap = alanKabi(hata.alan);
        var alan = kap && kap.querySelector("input, select, textarea");
        if (alan) alan.focus();
      });
      li.appendChild(baglanti);
      liste.appendChild(li);
    });
    uyariKutusu.appendChild(baslik);
    uyariKutusu.appendChild(liste);
    uyariKutusu.hidden = false;
  }

  var hareketAz = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var kaydirmaDavranisi = hareketAz ? "auto" : "smooth";

  function alanEtiketi(alan) {
    var kap = alanKabi(alan);
    if (!kap) return ALAN_ADLARI[alan] || alan;
    var etiket = kap.querySelector("label, legend");
    if (!etiket) return ALAN_ADLARI[alan] || alan;
    return etiket.textContent.replace(/\*/g, "").replace(/\s+/g, " ").trim();
  }

  var ALAN_ADLARI = {
    adSoyad: "Ad soyad",
    tckn: "T.C. kimlik numarası",
    dogumTarihi: "Doğum tarihi",
    dogumYeri: "Doğum yeri",
    cepTelefonu: "Cep telefonu",
    ikametAdresi: "İkametgâh adresi",
    yasalEngel: "Üyeliğe yasal engel",
    yasalEngelAciklama: "Açıklama",
    beyan: "Beyan",
    iletisimOnayi: "Veri işleme onayı",
    beyanAdSoyad: "Beyan eden ad soyad",
    foto: "Fotoğraf",
  };

  function adimGoster(hedef, ilkYukleme) {
    durum.adim = hedef;
    uyariyiGoster([]);

    adimlar.forEach(function (bolum) {
      var sira = Number(bolum.getAttribute("data-adim"));
      var secili = sira === hedef;
      bolum.hidden = !secili;
      bolum.classList.toggle("is-aktif", secili);
    });

    if (adimEtiket) adimEtiket.textContent = hedef + ". adım / 3";
    if (adimBaslik) {
      adimBaslik.textContent = ADIM_ADLARI[hedef];
      adimBaslik.setAttribute("tabindex", "-1");
      if (!ilkYukleme) adimBaslik.focus({ preventScroll: true });
    }
    if (ilerleme) ilerleme.style.width = Math.round((hedef / 3) * 100) + "%";
    if (geriDugme) geriDugme.hidden = hedef === 1;
    if (ileriDugme) ileriDugme.hidden = hedef === 3;
    if (gonderDugme) gonderDugme.hidden = hedef !== 3;
    if (hedef === 3) ozetOlustur();

    canli.textContent = hedef + ". adım: " + ADIM_ADLARI[hedef];

    if (formKarti && !ilkYukleme) {
      var ust = formKarti.getBoundingClientRect().top + window.scrollY - 90;
      window.scrollTo({ top: ust, behavior: kaydirmaDavranisi });
    }
  }

  if (ileriDugme) {
    ileriDugme.addEventListener("click", function () {
      var hatalar = adimiDogrula(durum.adim);
      if (hatalar.length) {
        uyariyiGoster(hatalar);
        odakIlkHata();
        return;
      }
      adimGoster(Math.min(durum.adim + 1, 3));
    });
  }

  if (geriDugme) {
    geriDugme.addEventListener("click", function () {
      adimGoster(Math.max(durum.adim - 1, 1));
    });
  }

  function odakIlkHata() {
    var hatali = form.querySelector(".is-hatali");
    if (!hatali) return;
    var alan = hatali.querySelector("input, select, textarea");
    if (alan) alan.focus();
  }

  form.addEventListener("input", function (olay) {
    var kap = olay.target.closest("[data-alan]");
    if (kap) alanHatasiniTemizle(kap.getAttribute("data-alan"));
  });

  form.addEventListener("change", function (olay) {
    var kap = olay.target.closest("[data-alan]");
    if (kap) alanHatasiniTemizle(kap.getAttribute("data-alan"));

    if (olay.target.name === "yasalEngel") {
      var aciklamaAlani = $("[data-aciklama-alani]", form);
      if (aciklamaAlani) {
        var varMi = deger("yasalEngel") === "var";
        aciklamaAlani.hidden = !varMi;
        if (!varMi) {
          var metin = $("[name='yasalEngelAciklama']", form);
          if (metin) metin.value = "";
          alanHatasiniTemizle("yasalEngelAciklama");
        }
      }
    }
  });

  /* Fotoğraf seçimi */

  var fotoAlani = form.querySelector("#foto");
  var fotoOnizleme = $("[data-foto-onizleme]");
  var fotoGorsel = $("[data-foto-gorsel]");
  var fotoKaldir = $("[data-foto-kaldir]");

  function fotoTemizle() {
    if (durum.fotoUrl) URL.revokeObjectURL(durum.fotoUrl);
    durum.foto = null;
    durum.fotoUrl = null;
    if (fotoAlani) fotoAlani.value = "";
    if (fotoOnizleme) fotoOnizleme.hidden = true;
    if (fotoGorsel) fotoGorsel.removeAttribute("src");
  }

  if (fotoAlani) {
    fotoAlani.addEventListener("change", function () {
      alanHatasiniTemizle("foto");
      if (durum.fotoUrl) URL.revokeObjectURL(durum.fotoUrl);
      durum.fotoUrl = null;
      var dosya = fotoAlani.files && fotoAlani.files[0] ? fotoAlani.files[0] : null;
      durum.foto = dosya;
      if (!dosya || !fotoOnizleme || !fotoGorsel) {
        if (fotoOnizleme) fotoOnizleme.hidden = true;
        return;
      }
      if (["image/jpeg", "image/png", "image/webp"].indexOf(dosya.type) === -1) {
        alanHatasi("foto", "Fotoğraf JPEG, PNG veya WebP olmalıdır.");
        fotoTemizle();
        return;
      }
      if (dosya.size > 2 * 1024 * 1024) {
        alanHatasi("foto", "Fotoğraf 2 MB'tan büyük olamaz.");
        fotoTemizle();
        return;
      }
      durum.fotoUrl = URL.createObjectURL(dosya);
      fotoGorsel.src = durum.fotoUrl;
      fotoOnizleme.hidden = false;
    });
  }

  if (fotoKaldir) {
    fotoKaldir.addEventListener("click", function () {
      fotoTemizle();
      alanHatasiniTemizle("foto");
    });
  }

  /* Özet */

  function tarihGoster(ham) {
    if (!ham) return "";
    var parcalar = String(ham).split("-");
    if (parcalar.length !== 3) return ham;
    return parcalar[2] + "." + parcalar[1] + "." + parcalar[0];
  }

  function ozetGruplari() {
    return [
      {
        adim: 1,
        baslik: "Kimlik ve nüfus bilgileri",
        alanlar: [
          ["Ad soyad", deger("adSoyad")],
          ["T.C. kimlik numarası", deger("tckn")],
          ["Doğum tarihi", tarihGoster(deger("dogumTarihi"))],
          ["Doğum yeri", deger("dogumYeri")],
          ["Baba adı", deger("babaAdi")],
          ["Ana adı", deger("anaAdi")],
          ["Nüfusa kayıtlı il / ilçe", [deger("nufusIl"), deger("nufusIlce")].filter(Boolean).join(" / ")],
          ["Mahalle / köy", deger("nufusMahalle")],
          ["Cilt / sayfa / kütük sıra no", [deger("ciltNo"), deger("sayfaNo"), deger("kutukSiraNo")].filter(Boolean).join(" / ")],
          ["Cüzdan veriliş nedeni", deger("cuzdanVerilisNedeni")],
          ["Cüzdan veriliş tarihi", tarihGoster(deger("cuzdanVerilisTarihi"))],
          ["Fotoğraf", durum.foto ? "Eklendi (" + Math.round(durum.foto.size / 1024) + " KB)" : "Eklenmedi"],
        ],
      },
      {
        adim: 2,
        baslik: "Meslek ve iletişim",
        alanlar: [
          ["Medeni hâl", deger("medeniHal")],
          ["İş / meslek", deger("meslek")],
          ["Cep telefonu", deger("cepTelefonu")],
          ["İkametgâh adresi", deger("ikametAdresi")],
          ["İş adresi", deger("isAdresi")],
        ],
      },
      {
        adim: 3,
        baslik: "Beyan",
        alanlar: [
          ["Üyeliğe yasal engel", deger("yasalEngel") === "var" ? "Var" : "Yok"],
          ["Açıklama", deger("yasalEngelAciklama")],
          ["Beyan eden ad soyad", deger("beyanAdSoyad")],
        ],
      },
    ];
  }

  function ozetOlustur() {
    if (!ozetAlani) return;
    ozetAlani.textContent = "";

    ozetGruplari().forEach(function (grup) {
      var kutu = document.createElement("div");
      kutu.className = "ozet__grup";

      var ust = document.createElement("div");
      ust.className = "ozet__grup-ust";

      var baslik = document.createElement("h4");
      baslik.textContent = grup.baslik;

      var duzenle = document.createElement("button");
      duzenle.type = "button";
      duzenle.className = "ozet__duzenle";
      duzenle.textContent = "Düzenle";
      duzenle.setAttribute("aria-label", grup.baslik + " bilgilerini düzenle");
      duzenle.addEventListener("click", function () {
        adimGoster(grup.adim);
      });

      ust.appendChild(baslik);
      ust.appendChild(duzenle);

      var dl = document.createElement("dl");
      grup.alanlar.forEach(function (alan) {
        var satir = document.createElement("div");
        var dt = document.createElement("dt");
        dt.textContent = alan[0];
        var dd = document.createElement("dd");
        dd.textContent = alan[1] || "—";
        satir.appendChild(dt);
        satir.appendChild(dd);
        dl.appendChild(satir);
      });

      kutu.appendChild(ust);
      kutu.appendChild(dl);
      ozetAlani.appendChild(kutu);
    });
  }

  /* Gönderim */

  form.addEventListener("submit", function (olay) {
    olay.preventDefault();
    if (durum.gonderiliyor) return;

    var hatalar = [];
    for (var adim = 1; adim <= 3; adim++) {
      var adimHatalari = adimiDogrula(adim);
      if (adimHatalari.length) {
        hatalar = hatalar.concat(adimHatalari.map(function (hata) {
          return { alan: hata.alan, mesaj: hata.mesaj, adim: adim };
        }));
      }
    }

    if (hatalar.length) {
      var ilkAdim = hatalar[0].adim;
      if (ilkAdim !== durum.adim) adimGoster(ilkAdim);
      uyariyiGoster(hatalar);
      odakIlkHata();
      return;
    }

    uyariyiGoster([]);
    gonder();
  });

  function gonder() {
    durum.gonderiliyor = true;
    gonderDugme.disabled = true;
    gonderDugme.textContent = "Gönderiliyor…";

    var veri = {
      tekillikAnahtari: durum.anahtar,
      adSoyad: deger("adSoyad"),
      tckn: deger("tckn"),
      dogumTarihi: deger("dogumTarihi"),
      dogumYeri: deger("dogumYeri"),
      babaAdi: deger("babaAdi"),
      anaAdi: deger("anaAdi"),
      nufusIl: deger("nufusIl"),
      nufusIlce: deger("nufusIlce"),
      nufusMahalle: deger("nufusMahalle"),
      ciltNo: deger("ciltNo"),
      sayfaNo: deger("sayfaNo"),
      kutukSiraNo: deger("kutukSiraNo"),
      cuzdanVerilisNedeni: deger("cuzdanVerilisNedeni"),
      cuzdanVerilisTarihi: deger("cuzdanVerilisTarihi"),
      medeniHal: deger("medeniHal"),
      meslek: deger("meslek"),
      ikametAdresi: deger("ikametAdresi"),
      isAdresi: deger("isAdresi"),
      cepTelefonu: deger("cepTelefonu"),
      yasalEngel: deger("yasalEngel"),
      yasalEngelAciklama: deger("yasalEngelAciklama"),
      beyan: deger("beyan") === true,
      iletisimOnayi: deger("iletisimOnayi") === true,
      beyanAdSoyad: deger("beyanAdSoyad"),
    };

    var govde = new FormData();
    govde.append("veri", JSON.stringify(veri));
    if (durum.foto) govde.append("foto", durum.foto, durum.foto.name || "fotograf.jpg");
    govde.append("website", "");

    fetch("/api/basvuru", { method: "POST", body: govde })
      .then(function (yanit) {
        return yanit
          .json()
          .catch(function () {
            return { ok: false, mesaj: "Sunucu yanıtı okunamadı." };
          })
          .then(function (sonuc) {
            return { durum: yanit.status, sonuc: sonuc };
          });
      })
      .then(function (sonuc) {
        if (sonuc.sonuc && sonuc.sonuc.ok && sonuc.sonuc.kayit) {
          basarili(sonuc.sonuc);
          return;
        }
        if (sonuc.durum === 422 && sonuc.sonuc.hatalar) {
          sunucuHatalari(sonuc.sonuc.hatalar);
          return;
        }
        gonderimiBitir();
        uyariyiGoster([
          {
            alan: "adSoyad",
            mesaj:
              (sonuc.sonuc && sonuc.sonuc.mesaj) ||
              "Başvuru gönderilemedi. Lütfen bağlantınızı kontrol edip tekrar deneyin.",
          },
        ]);
      })
      .catch(function () {
        gonderimiBitir();
        uyariyiGoster([
          {
            alan: "adSoyad",
            mesaj: "Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.",
          },
        ]);
      });
  }

  function gonderimiBitir() {
    durum.gonderiliyor = false;
    gonderDugme.disabled = false;
    gonderDugme.textContent = "Başvuruyu gönder";
  }

  function sunucuHatalari(hatalar) {
    gonderimiBitir();
    var adimSirasi = { adSoyad: 1, tckn: 1, dogumTarihi: 1, dogumYeri: 1, foto: 1, cepTelefonu: 2, ikametAdresi: 2, yasalEngel: 3, yasalEngelAciklama: 3, beyan: 3, iletisimOnayi: 3, beyanAdSoyad: 3 };
    var liste = [];
    Object.keys(hatalar).forEach(function (alan) {
      alanHatasi(alan, hatalar[alan]);
      liste.push({ alan: alan, mesaj: hatalar[alan], adim: adimSirasi[alan] || 1 });
    });
    var ilkAdim = liste.length ? liste[0].adim : 1;
    if (ilkAdim !== durum.adim) adimGoster(ilkAdim);
    uyariyiGoster(liste);
    odakIlkHata();
  }

  function basarili(sonuc) {
    durum.gonderiliyor = false;
    if (basariPaneli) {
      var referans = $("[data-basari-referans]", basariPaneli);
      if (referans) referans.textContent = sonuc.referans || "—";
      var bildirim = $("[data-basari-bildirim]", basariPaneli);
      if (bildirim) {
        if (sonuc.yinelenen) {
          bildirim.textContent = "Bu başvuru daha önce kaydedilmişti; aynı referans numarası gösteriliyor. Yeni bir kayıt oluşturulmadı.";
        } else if (sonuc.bildirimDurumu === "gonderildi") {
          bildirim.textContent = "Başvurunuz kaydedildi ve dernek yönetimine bildirildi.";
        } else {
          bildirim.textContent = "Başvurunuz kaydedildi. E-posta bildirimi dernek yönetimi tarafından takip edilecek.";
        }
      }
      form.hidden = true;
      basariPaneli.hidden = false;
      basariPaneli.focus({ preventScroll: true });
      basariPaneli.scrollIntoView({ behavior: kaydirmaDavranisi, block: "center" });
    }
  }

  var yeniBasvuru = $("[data-yeni-basvuru]");
  if (yeniBasvuru) {
    yeniBasvuru.addEventListener("click", function () {
      form.reset();
      fotoTemizle();
      durum.anahtar = anahtarUret();
      if (tarihAlani) {
        tarihAlani.value = new Date().toLocaleDateString("tr-TR", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });
      }
      $$("[data-hata]", form).forEach(function (n) {
        n.hidden = true;
        n.textContent = "";
      });
      $$(".is-hatali", form).forEach(function (n) {
        n.classList.remove("is-hatali");
      });
      var aciklamaAlani = $("[data-aciklama-alani]", form);
      if (aciklamaAlani) aciklamaAlani.hidden = true;
      if (basariPaneli) basariPaneli.hidden = true;
      form.hidden = false;
      gonderimiBitir();
      adimGoster(1);
    });
  }

  adimGoster(1, true);
})();
