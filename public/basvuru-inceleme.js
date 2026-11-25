/* Başvuru inceleme sayfası — yetkili kişiye özel, süreli bağlantı.
   Belirteç adres çubuğunun hash bölümünde taşınır; sunucuya sorgu dizesi olarak gitmez. */

(function () {
  "use strict";

  var icerik = document.getElementById("inceleme-icerik");
  var durum = document.getElementById("inceleme-durum");

  function metin(etiket, deger) {
    var div = document.createElement("div");
    var dt = document.createElement("dt");
    var dd = document.createElement("dd");
    dt.textContent = etiket;
    dd.textContent = deger && String(deger).trim() ? String(deger) : "—";
    div.appendChild(dt);
    div.appendChild(dd);
    return div;
  }

  function grup(baslik, alanlar) {
    var bolum = document.createElement("section");
    bolum.className = "grup";
    var h = document.createElement("h2");
    h.textContent = baslik;
    bolum.appendChild(h);
    var dl = document.createElement("dl");
    alanlar.forEach(function (alan) {
      dl.appendChild(metin(alan[0], alan[1]));
    });
    bolum.appendChild(dl);
    return bolum;
  }

  function hataGoster(mesaj) {
    durum.textContent = mesaj;
    durum.hidden = false;
  }

  function hashOku() {
    var hash = String(location.hash || "").replace(/^#/, "");
    var parametreler = {};
    hash.split("&").forEach(function (parca) {
      var esit = parca.indexOf("=");
      if (esit > 0) {
        parametreler[parca.slice(0, esit)] = decodeURIComponent(parca.slice(esit + 1));
      }
    });
    return { referans: parametreler.r || "", belirtec: parametreler.t || "" };
  }

  var bilgi = hashOku();
  if (!bilgi.referans || !bilgi.belirtec) {
    hataGoster("Bağlantı eksik veya bozuk. Dernek yönetiminden yeni bir bağlantı isteyin.");
    return;
  }

  function istek(yol, ek) {
    return fetch(yol, {
      method: "POST",
      headers: Object.assign({ "content-type": "application/json" }, ek || {}),
      body: JSON.stringify({ referans: bilgi.referans, belirtec: bilgi.belirtec }),
      cache: "no-store",
    });
  }

  istek("/api/inceleme")
    .then(function (yanit) {
      return yanit.json().then(function (veri) {
        return { durum: yanit.status, veri: veri };
      });
    })
    .then(function (sonuc) {
      if (!sonuc.veri || !sonuc.veri.ok) {
        hataGoster(sonuc.veri && sonuc.veri.mesaj ? sonuc.veri.mesaj : "Bağlantı geçersiz veya süresi dolmuş.");
        return;
      }

      var veri = sonuc.veri;
      var b = veri.basvuru || {};
      durum.hidden = true;
      icerik.hidden = false;

      var ust = document.createElement("div");
      ust.className = "ust";
      var h1 = document.createElement("h1");
      h1.textContent = "Başvuru " + veri.referans;
      var tarih = document.createElement("p");
      tarih.textContent = new Date(veri.olusturmaTarihi).toLocaleString("tr-TR", {
        dateStyle: "long",
        timeStyle: "short",
      });
      ust.appendChild(h1);
      ust.appendChild(tarih);
      icerik.appendChild(ust);

      if (veri.fotoVar) {
        var fotoKutu = document.createElement("figure");
        fotoKutu.className = "foto";
        var img = document.createElement("img");
        img.alt = "Başvuru sahibinin fotoğrafı";
        img.hidden = true;
        istek("/api/inceleme/foto")
          .then(function (y) {
            if (!y.ok) throw new Error("foto");
            return y.blob();
          })
          .then(function (blob) {
            img.src = URL.createObjectURL(blob);
            img.hidden = false;
          })
          .catch(function () {
            var p = document.createElement("p");
            p.className = "foto-hata";
            p.textContent = "Fotoğraf görüntülenemedi.";
            fotoKutu.appendChild(p);
          });
        fotoKutu.appendChild(img);
        icerik.appendChild(fotoKutu);
      }

      icerik.appendChild(
        grup("Kimlik ve nüfus bilgileri", [
          ["Ad soyad", b.adSoyad],
          ["T.C. kimlik numarası", b.tckn],
          ["Doğum tarihi", b.dogumTarihi],
          ["Doğum yeri", b.dogumYeri],
          ["Baba adı", b.babaAdi],
          ["Ana adı", b.anaAdi],
          ["Nüfusa kayıtlı il / ilçe", [b.nufusIl, b.nufusIlce].filter(Boolean).join(" / ")],
          ["Mahalle / köy", b.nufusMahalle],
          ["Cilt / sayfa / kütük sıra no", [b.ciltNo, b.sayfaNo, b.kutukSiraNo].filter(Boolean).join(" / ")],
          ["Cüzdan veriliş nedeni", b.cuzdanVerilisNedeni],
          ["Cüzdan veriliş tarihi", b.cuzdanVerilisTarihi],
        ]),
      );

      icerik.appendChild(
        grup("Meslek ve iletişim", [
          ["Medeni hâl", b.medeniHal],
          ["İş / meslek", b.meslek],
          ["Cep telefonu", b.cepTelefonu],
          ["İkametgâh adresi", b.ikametAdresi],
          ["İş adresi", b.isAdresi],
        ]),
      );

      icerik.appendChild(
        grup("Beyan", [
          ["Üyeliğe yasal engel", b.yasalEngel === "var" ? "Var" : "Yok"],
          ["Açıklama", b.yasalEngelAciklama],
          ["Bilgilerin doğruluğu beyanı", b.beyan ? "Beyan edildi" : "—"],
          ["Veri işleme onayı", b.iletisimOnayi ? "Verildi" : "—"],
          ["Beyan eden ad soyad", b.beyanAdSoyad],
        ]),
      );

      var bildirim = document.createElement("p");
      bildirim.className = "bildirim";
      bildirim.textContent =
        "E-posta bildirimi: " +
        (veri.bildirimDurumu === "gonderildi" ? "gönderildi" : "gönderilemedi / beklemede") +
        ". Bu sayfa kişisel veri içerir; yazdırmayın veya paylaşmayın.";
      icerik.appendChild(bildirim);

      document.title = "Başvuru " + veri.referans + " — BHD";
    })
    .catch(function () {
      hataGoster("Bağlantı doğrulanamadı. İnternet bağlantınızı kontrol edip sayfayı yenileyin.");
    });
})();
