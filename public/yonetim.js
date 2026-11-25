/* Başvuru paneli — yönetim anahtarıyla korunan liste ekranı */
(function () {
  "use strict";

  var ANAHTAR_DEPOSU = "bhd-yonetim-anahtari";
  var SAYFA_BOYUTU = 50;

  var giris = document.getElementById("giris");
  var girisForm = document.getElementById("giris-form");
  var girisHata = document.getElementById("giris-hata");
  var listeBolumu = document.getElementById("liste-bolumu");
  var satirlar = document.querySelector("[data-satirlar]");
  var kartlar = document.querySelector("[data-kartlar]");
  var tabloSar = document.querySelector("[data-tablo-sar]");
  var ozet = document.querySelector("[data-ozet]");
  var durumMetni = document.querySelector("[data-durum]");
  var listeUyari = document.querySelector("[data-liste-uyari]");
  var filtre = document.querySelector("[data-filtre]");
  var dahaFazla = document.querySelector("[data-daha-fazla]");

  var duzenleDialog = document.getElementById("duzenle-dialog");
  var duzenleForm = document.getElementById("duzenle-form");
  var duzenleRef = document.querySelector("[data-duzenle-ref]");
  var duzenleHata = document.querySelector("[data-duzenle-hata]");
  var duzenleDurum = document.querySelector("[data-duzenle-durum]");
  var silDialog = document.getElementById("sil-dialog");
  var silMetin = document.querySelector("[data-sil-metin]");
  var silHata = document.querySelector("[data-sil-hata]");
  var silOnayla = document.querySelector("[data-sil-onayla]");

  var secili = { id: "", referans: "" };

  var durum = {
    anahtar: sessionStorage.getItem(ANAHTAR_DEPOSU) || "",
    kayitlar: [],
    toplam: 0,
    offset: 0,
    yukleniyor: false,
    mesaj: "",
  };

  var DURUM_ADLARI = {
    gonderildi: "Gönderildi",
    basarisiz: "Başarısız",
    yapilandirilmadi: "Yapılandırılmadı",
    beklemede: "Beklemede",
  };

  function tarihYaz(deger) {
    var tarih = new Date(deger);
    if (Number.isNaN(tarih.getTime())) return deger || "—";
    return tarih.toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" });
  }

  function rozet(yoneticiDurumu) {
    var ad = DURUM_ADLARI[yoneticiDurumu] || "Bilinmiyor";
    var span = document.createElement("span");
    span.className = "rozet rozet--" + (DURUM_ADLARI[yoneticiDurumu] ? yoneticiDurumu : "beklemede");
    span.textContent = ad;
    return span;
  }

  function uyariyiGoster(metin) {
    if (!metin) {
      listeUyari.hidden = true;
      listeUyari.textContent = "";
      return;
    }
    listeUyari.textContent = metin;
    listeUyari.hidden = false;
  }

  function girisiGoster(mesaj) {
    listeBolumu.hidden = true;
    giris.hidden = false;
    if (mesaj) {
      girisHata.textContent = mesaj;
      girisHata.hidden = false;
    }
    var alan = document.getElementById("anahtar");
    if (alan) alan.focus();
  }

  function listeyiGoster() {
    giris.hidden = true;
    listeBolumu.hidden = false;
    girisHata.hidden = true;
  }

  function satirOlustur(kayit) {
    var tr = document.createElement("tr");

    var ref = document.createElement("td");
    ref.className = "ref";
    ref.textContent = kayit.referans;

    var tarih = document.createElement("td");
    tarih.className = "tarih";
    tarih.textContent = tarihYaz(kayit.olusturmaTarihi);

    var ad = document.createElement("td");
    ad.textContent = kayit.adSoyad || "—";

    var bildirim = document.createElement("td");
    bildirim.appendChild(rozet(kayit.bildirimDurumu));

    var foto = document.createElement("td");
    foto.textContent = kayit.fotoVar ? "Var" : "Yok";

    var islem = document.createElement("td");
    islem.appendChild(islemGrubu(kayit));

    tr.appendChild(ref);
    tr.appendChild(tarih);
    tr.appendChild(ad);
    tr.appendChild(bildirim);
    tr.appendChild(foto);
    tr.appendChild(islem);
    return tr;
  }

  function kartOlustur(kayit) {
    var kart = document.createElement("article");
    kart.className = "kart";

    var ust = document.createElement("div");
    ust.className = "kart__ust";
    var ref = document.createElement("span");
    ref.className = "kart__ref";
    ref.textContent = kayit.referans;
    ust.appendChild(ref);
    ust.appendChild(rozet(kayit.bildirimDurumu));

    var tarihSatiri = document.createElement("div");
    tarihSatiri.className = "kart__satir";
    tarihSatiri.appendChild(etiketiyle("Tarih", tarihYaz(kayit.olusturmaTarihi)));

    var adSatiri = document.createElement("div");
    adSatiri.className = "kart__satir";
    adSatiri.appendChild(etiketiyle("Ad soyad", kayit.adSoyad || "—"));

    var fotoSatiri = document.createElement("div");
    fotoSatiri.className = "kart__satir";
    fotoSatiri.appendChild(etiketiyle("Fotoğraf", kayit.fotoVar ? "Var" : "Yok"));

    kart.appendChild(ust);
    kart.appendChild(tarihSatiri);
    kart.appendChild(adSatiri);
    kart.appendChild(fotoSatiri);

    var eylem = document.createElement("div");
    eylem.className = "kart__eylem";
    if (kayit.ayrintiBaglantisi) {
      var baglanti = document.createElement("a");
      baglanti.href = kayit.ayrintiBaglantisi;
      baglanti.target = "_blank";
      baglanti.rel = "noopener noreferrer";
      baglanti.textContent = "Ayrıntıları aç";
      eylem.appendChild(baglanti);
    }
    eylem.appendChild(islemDugmesi("Düzenle", "duzenle", kayit));
    eylem.appendChild(islemDugmesi("Sil", "sil", kayit));
    kart.appendChild(eylem);

    return kart;
  }

  function islemGrubu(kayit) {
    var grup = document.createElement("div");
    grup.className = "islem-grubu";
    if (kayit.ayrintiBaglantisi) {
      var baglanti = document.createElement("a");
      baglanti.href = kayit.ayrintiBaglantisi;
      baglanti.target = "_blank";
      baglanti.rel = "noopener noreferrer";
      baglanti.textContent = "Ayrıntılar";
      grup.appendChild(baglanti);
    }
    grup.appendChild(islemDugmesi("Düzenle", "duzenle", kayit));
    grup.appendChild(islemDugmesi("Sil", "sil", kayit));
    return grup;
  }

  function islemDugmesi(etiket, tur, kayit) {
    var dugme = document.createElement("button");
    dugme.type = "button";
    dugme.className = "dugme dugme--kucuk dugme--cizgi";
    if (tur === "sil") dugme.classList.add("dugme--tehlike");
    dugme.setAttribute("data-" + tur + "-id", kayit.id || "");
    dugme.setAttribute("data-referans", kayit.referans || "");
    dugme.textContent = etiket;
    dugme.setAttribute("aria-label", etiket + " — " + (kayit.referans || ""));
    return dugme;
  }

  function etiketiyle(etiket, deger) {
    var sol = document.createElement("span");
    sol.textContent = etiket;
    var sag = document.createElement("span");
    sag.textContent = deger;
    var parca = document.createDocumentFragment();
    parca.appendChild(sol);
    parca.appendChild(sag);
    return parca;
  }

  function listeyiCiz(ekle) {
    if (!ekle) {
      satirlar.textContent = "";
      kartlar.textContent = "";
    }
    durum.kayitlar.forEach(function (kayit) {
      satirlar.appendChild(satirOlustur(kayit));
      kartlar.appendChild(kartOlustur(kayit));
    });

    var bos = durum.kayitlar.length === 0;
    tabloSar.hidden = bos;
    kartlar.hidden = bos;

    if (bos) {
      durumMetni.textContent = filtre.value
        ? "Bu durumda başvuru bulunmuyor."
        : "Henüz başvuru yok.";
    } else {
      durumMetni.textContent = "";
    }

    ozet.textContent = durum.toplam + " başvuru" + (durum.kayitlar.length < durum.toplam ? " · " + durum.kayitlar.length + " tanesi gösteriliyor" : "");
    dahaFazla.hidden = durum.kayitlar.length >= durum.toplam;

    if (durum.mesaj) {
      durumMetni.textContent = durum.mesaj;
      durum.mesaj = "";
    }
  }

  function iste(yol, secenekler) {
    var ayarlar = secenekler || {};
    ayarlar.headers = Object.assign({ authorization: "Bearer " + durum.anahtar }, ayarlar.headers || {});
    ayarlar.cache = "no-store";
    return fetch(yol, ayarlar);
  }

  function yukle(ekle) {
    if (durum.yukleniyor) return;
    durum.yukleniyor = true;
    dahaFazla.disabled = true;
    if (!ekle) {
      durum.kayitlar = [];
      durum.offset = 0;
      durumMetni.textContent = "Yükleniyor…";
    }
    uyariyiGoster("");

    var parametreler = new URLSearchParams();
    parametreler.set("limit", String(SAYFA_BOYUTU));
    parametreler.set("offset", String(durum.offset));
    if (filtre.value) parametreler.set("durum", filtre.value);

    iste("/api/yonetim/basvurular?" + parametreler.toString())
      .then(function (yanit) {
        return yanit.json().then(function (veri) {
          return { durum: yanit.status, veri: veri };
        });
      })
      .then(function (sonuc) {
        if (sonuc.durum === 401) {
          sessionStorage.removeItem(ANAHTAR_DEPOSU);
          durum.anahtar = "";
          girisiGoster("Anahtar geçersiz. Lütfen yeniden girin.");
          return;
        }
        if (!sonuc.veri || !sonuc.veri.ok) {
          uyariyiGoster((sonuc.veri && sonuc.veri.mesaj) || "Liste yüklenemedi.");
          durumMetni.textContent = "";
          return;
        }
        listeyiGoster();
        durum.toplam = sonuc.veri.toplam || 0;
        durum.kayitlar = ekle ? durum.kayitlar.concat(sonuc.veri.kayitlar || []) : sonuc.veri.kayitlar || [];
        durum.offset = durum.kayitlar.length;
        listeyiCiz(ekle);
      })
      .catch(function () {
        uyariyiGoster("Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.");
        durumMetni.textContent = "";
      })
      .then(function () {
        durum.yukleniyor = false;
        dahaFazla.disabled = false;
      });
  }

  girisForm.addEventListener("submit", function (olay) {
    olay.preventDefault();
    var alan = document.getElementById("anahtar");
    var deger = alan ? alan.value.trim() : "";
    if (!deger) {
      girisHata.textContent = "Anahtarı girin.";
      girisHata.hidden = false;
      if (alan) alan.focus();
      return;
    }
    girisHata.hidden = true;
    durum.anahtar = deger;
    sessionStorage.setItem(ANAHTAR_DEPOSU, deger);
    if (alan) alan.value = "";
    yukle(false);
  });

  filtre.addEventListener("change", function () {
    yukle(false);
  });

  document.querySelector("[data-yenile]").addEventListener("click", function () {
    yukle(false);
  });

  document.querySelector("[data-daha-fazla]").addEventListener("click", function () {
    yukle(true);
  });

  document.querySelector("[data-cikis]").addEventListener("click", function () {
    sessionStorage.removeItem(ANAHTAR_DEPOSU);
    durum.anahtar = "";
    durum.kayitlar = [];
    filtre.value = "";
    ozet.textContent = "";
    girisiGoster("");
    girisHata.hidden = true;
  });

  document.querySelector("[data-csv]").addEventListener("click", function (olay) {
    var dugme = olay.currentTarget;
    dugme.disabled = true;
    uyariyiGoster("");

    var parametreler = new URLSearchParams();
    if (filtre.value) parametreler.set("durum", filtre.value);
    var sorgu = parametreler.toString();

    iste("/api/yonetim/basvurular.csv" + (sorgu ? "?" + sorgu : ""))
      .then(function (yanit) {
        if (yanit.status === 401) {
          sessionStorage.removeItem(ANAHTAR_DEPOSU);
          durum.anahtar = "";
          girisiGoster("Anahtar geçersiz. Lütfen yeniden girin.");
          return null;
        }
        if (!yanit.ok) {
          return yanit.json().then(function (veri) {
            uyariyiGoster((veri && veri.mesaj) || "CSV indirilemedi.");
            return null;
          });
        }
        var ad = "basvurular.csv";
        var baslik = yanit.headers.get("content-disposition") || "";
        var eslesme = baslik.match(/filename="([^"]+)"/);
        if (eslesme) ad = eslesme[1];
        return yanit.blob().then(function (blob) {
          var adres = URL.createObjectURL(blob);
          var baglanti = document.createElement("a");
          baglanti.href = adres;
          baglanti.download = ad;
          document.body.appendChild(baglanti);
          baglanti.click();
          baglanti.remove();
          setTimeout(function () {
            URL.revokeObjectURL(adres);
          }, 1000);
          durumMetni.textContent = "CSV indirildi: " + ad;
        });
      })
      .catch(function () {
        uyariyiGoster("Sunucuya ulaşılamadı. CSV indirilemedi.");
      })
      .then(function () {
        dugme.disabled = false;
      });
  });

  document.querySelector("[data-tekrar]").addEventListener("click", function (olay) {
    var dugme = olay.currentTarget;
    dugme.disabled = true;
    uyariyiGoster("");
    durumMetni.textContent = "Bildirimler yeniden deneniyor…";
    iste("/api/yonetim/bildirim-tekrar", { method: "POST" })
      .then(function (yanit) {
        return yanit.json().then(function (veri) {
          return { durum: yanit.status, veri: veri };
        });
      })
      .then(function (sonuc) {
        if (sonuc.durum === 401) {
          sessionStorage.removeItem(ANAHTAR_DEPOSU);
          girisiGoster("Anahtar geçersiz. Lütfen yeniden girin.");
          return;
        }
        if (!sonuc.veri || !sonuc.veri.ok) {
          uyariyiGoster((sonuc.veri && sonuc.veri.mesaj) || "Bildirimler yeniden denenemedi.");
          return;
        }
        uyariyiGoster("");
        durumMetni.textContent =
          sonuc.veri.denenen === 0
            ? "Yeniden denenecek bildirim yok."
            : sonuc.veri.denenen + " bildirim denendi: " + sonuc.veri.gonderildi + " gönderildi, " + sonuc.veri.basarisiz + " başarısız.";
        yukle(false);
      })
      .catch(function () {
        uyariyiGoster("Sunucuya ulaşılamadı.");
      })
      .then(function () {
        dugme.disabled = false;
      });
  });

  /* ---------------------------------------------------------------- */
  /* Düzenleme                                                         */
  /* ---------------------------------------------------------------- */

  function alanElemanlari() {
    return Array.prototype.slice.call(duzenleForm.querySelectorAll("[data-alan]"));
  }

  function alanlariDoldur(veri) {
    alanElemanlari().forEach(function (eleman) {
      var deger = veri[eleman.getAttribute("data-alan")];
      eleman.value = deger == null ? "" : String(deger);
      eleman.removeAttribute("aria-invalid");
    });
  }

  function alanlariOku() {
    var veri = {};
    alanElemanlari().forEach(function (eleman) {
      veri[eleman.getAttribute("data-alan")] = eleman.value.trim();
    });
    return veri;
  }

  function duzenlemesiTemizle() {
    uyariyiDuzelt("");
    duzenleDurum.textContent = "";
    alanElemanlari().forEach(function (eleman) {
      eleman.removeAttribute("aria-invalid");
    });
  }

  function uyariyiDuzelt(metin) {
    duzenleHata.textContent = metin || "";
    duzenleHata.hidden = !metin;
  }

  var ALAN_ADLARI = {
    adSoyad: "Ad soyad",
    tckn: "T.C. kimlik numarası",
    dogumTarihi: "Doğum tarihi",
    dogumYeri: "Doğum yeri",
    babaAdi: "Baba adı",
    anaAdi: "Ana adı",
    cepTelefonu: "Cep telefonu",
    meslek: "İş / meslek",
    medeniHal: "Medeni hâl",
    ikametAdresi: "İkametgâh adresi",
    yasalEngel: "Üyeliğe yasal engel",
    yasalEngelAciklama: "Açıklama",
  };

  function hatalariGoster(hatalar) {
    var parcalar = [];
    Object.keys(hatalar || {}).forEach(function (alan) {
      var eleman = duzenleForm.querySelector('[data-alan="' + alan + '"]');
      if (eleman) eleman.setAttribute("aria-invalid", "true");
      parcalar.push((ALAN_ADLARI[alan] || alan) + ": " + hatalar[alan]);
    });
    uyariyiDuzelt(parcalar.length ? parcalar.join(" ") : "Güncelleme yapılamadı.");
  }

  function oturumKapandi() {
    sessionStorage.removeItem(ANAHTAR_DEPOSU);
    durum.anahtar = "";
    if (duzenleDialog.open) duzenleDialog.close();
    if (silDialog.open) silDialog.close();
    girisiGoster("Anahtar geçersiz. Lütfen yeniden girin.");
  }

  function duzenlemeyiAc(id, referans) {
    if (!id) return;
    secili = { id: id, referans: referans };
    duzenlemesiTemizle();
    alanlariDoldur({});
    duzenleRef.textContent = referans ? referans + " numaralı başvuru" : "Başvuru";
    if (!duzenleDialog.open) duzenleDialog.showModal();
    var ilkAlan = duzenleForm.querySelector('[data-alan="adSoyad"]');
    if (ilkAlan) ilkAlan.focus();

    iste("/api/yonetim/basvuru?id=" + encodeURIComponent(id))
      .then(function (yanit) {
        return yanit.json().then(function (veri) {
          return { durum: yanit.status, veri: veri };
        });
      })
      .then(function (sonuc) {
        if (sonuc.durum === 401) {
          oturumKapandi();
          return;
        }
        if (!sonuc.veri || !sonuc.veri.ok || !sonuc.veri.kayit) {
          uyariyiDuzelt((sonuc.veri && sonuc.veri.mesaj) || "Başvuru yüklenemedi.");
          return;
        }
        var kayit = sonuc.veri.kayit;
        alanlariDoldur(kayit.basvuru || {});
        duzenleRef.textContent =
          kayit.referans + " numaralı başvuru · " + tarihYaz(kayit.olusturmaTarihi);
      })
      .catch(function () {
        uyariyiDuzelt("Sunucuya ulaşılamadı. Başvuru yüklenemedi.");
      });
  }

  if (duzenleForm) {
    duzenleForm.addEventListener("submit", function (olay) {
      olay.preventDefault();
      if (!secili.id) return;
      duzenlemesiTemizle();
      var kaydet = duzenleForm.querySelector('button[type="submit"]');
      if (kaydet) kaydet.disabled = true;
      duzenleDurum.textContent = "Kaydediliyor…";

      iste("/api/yonetim/basvuru-guncelle", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: secili.id, veri: alanlariOku() }),
      })
        .then(function (yanit) {
          return yanit.json().then(function (veri) {
            return { durum: yanit.status, veri: veri };
          });
        })
        .then(function (sonuc) {
          if (sonuc.durum === 401) {
            oturumKapandi();
            return;
          }
          if (sonuc.durum === 422) {
            duzenleDurum.textContent = "";
            hatalariGoster(sonuc.veri && sonuc.veri.hatalar);
            return;
          }
          if (!sonuc.veri || !sonuc.veri.ok) {
            duzenleDurum.textContent = "";
            uyariyiDuzelt((sonuc.veri && sonuc.veri.mesaj) || "Güncelleme yapılamadı.");
            return;
          }
          duzenleDialog.close();
          uyariyiGoster("");
          durum.mesaj =
            (sonuc.veri.kayit ? sonuc.veri.kayit.referans : secili.referans) + " numaralı başvuru güncellendi.";
          yukle(false);
        })
        .catch(function () {
          duzenleDurum.textContent = "";
          uyariyiDuzelt("Sunucuya ulaşılamadı. Güncelleme yapılamadı.");
        })
        .then(function () {
          if (kaydet) kaydet.disabled = false;
        });
    });
  }

  /* ---------------------------------------------------------------- */
  /* Silme                                                             */
  /* ---------------------------------------------------------------- */

  function silmeyiAc(id, referans) {
    if (!id) return;
    secili = { id: id, referans: referans };
    silHata.hidden = true;
    silHata.textContent = "";
    silMetin.textContent = (referans ? referans + " numaralı başvuru" : "Seçilen başvuru") + " silinecek.";
    silOnayla.disabled = false;
    if (!silDialog.open) silDialog.showModal();
    silOnayla.focus();
  }

  if (silOnayla) {
    silOnayla.addEventListener("click", function () {
      if (!secili.id) return;
      silOnayla.disabled = true;
      silHata.hidden = true;
      durumMetni.textContent = "Başvuru siliniyor…";

      iste("/api/yonetim/basvuru-sil", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: secili.id }),
      })
        .then(function (yanit) {
          return yanit.json().then(function (veri) {
            return { durum: yanit.status, veri: veri };
          });
        })
        .then(function (sonuc) {
          if (sonuc.durum === 401) {
            oturumKapandi();
            return;
          }
          if (!sonuc.veri || !sonuc.veri.ok) {
            silHata.textContent = (sonuc.veri && sonuc.veri.mesaj) || "Başvuru silinemedi.";
            silHata.hidden = false;
            durumMetni.textContent = "";
            return;
          }
          silDialog.close();
          uyariyiGoster("");
          durum.mesaj = sonuc.veri.mesaj || "Başvuru silindi.";
          secili = { id: "", referans: "" };
          yukle(false);
        })
        .catch(function () {
          silHata.textContent = "Sunucuya ulaşılamadı. Başvuru silinemedi.";
          silHata.hidden = false;
          durumMetni.textContent = "";
        })
        .then(function () {
          silOnayla.disabled = false;
        });
    });
  }

  document.addEventListener("click", function (olay) {
    var hedef = olay.target;
    if (!(hedef instanceof Element)) return;
    var eleman = hedef.closest("button[data-duzenle-id], button[data-sil-id], [data-kapat]");
    if (!eleman) return;
    if (eleman.hasAttribute("data-duzenle-id")) {
      duzenlemeyiAc(eleman.getAttribute("data-duzenle-id"), eleman.getAttribute("data-referans") || "");
      return;
    }
    if (eleman.hasAttribute("data-sil-id")) {
      silmeyiAc(eleman.getAttribute("data-sil-id"), eleman.getAttribute("data-referans") || "");
      return;
    }
    var pencere = eleman.closest("dialog");
    if (pencere) pencere.close();
  });

  if (durum.anahtar) {
    yukle(false);
  } else {
    girisiGoster("");
  }
})();
