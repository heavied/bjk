/**
 * Yerel API sınaması: geçerli, hatalı, yinelenen başvurular ve inceleme bağlantısı.
 * Kullanım: npm run dev (ayrı terminalde) → npm run test:api
 */

const TABAN = process.env.TABAN_URL || "http://127.0.0.1:8787";
const YONETIM_ANAHTARI = process.env.YONETIM_ANAHTARI || "yerel-yonetim-anahtari";

let basarili = 0;
let basarisiz = 0;

function kontrol(ad, kosul, ek) {
  if (kosul) {
    basarili++;
    console.log(`  ✓ ${ad}`);
  } else {
    basarisiz++;
    console.log(`  ✗ ${ad}${ek ? ` — ${ek}` : ""}`);
  }
}

function tcknUret() {
  const d = "123456789".split("").map(Number);
  const tek = d[0] + d[2] + d[4] + d[6] + d[8];
  const cift = d[1] + d[3] + d[5] + d[7];
  const onuncu = (((tek * 7 - cift) % 10) + 10) % 10;
  const ilkOn = d.concat([onuncu]).reduce((a, b) => a + b, 0);
  return d.concat([onuncu, ilkOn % 10]).join("");
}

function anahtar() {
  return `test-${crypto.randomUUID()}`;
}

function gecerliVeri(ek = {}) {
  return {
    tekillikAnahtari: anahtar(),
    adSoyad: "Deneme Başvuru",
    tckn: tcknUret(),
    dogumTarihi: "1985-04-12",
    dogumYeri: "Ankara",
    babaAdi: "Mehmet",
    anaAdi: "Ayşe",
    nufusIl: "Ankara",
    nufusIlce: "Çankaya",
    nufusMahalle: "Gaziosmanpaşa",
    ciltNo: "",
    sayfaNo: "",
    kutukSiraNo: "",
    cuzdanVerilisNedeni: "",
    cuzdanVerilisTarihi: "",
    medeniHal: "Evli",
    meslek: "Avukat",
    ikametAdresi: "Gaziosmanpaşa Mah. Arjantin Cad. No: 5/6, Çankaya / Ankara",
    isAdresi: "",
    cepTelefonu: "05320000000",
    yasalEngel: "yok",
    yasalEngelAciklama: "",
    beyan: true,
    iletisimOnayi: true,
    beyanAdSoyad: "Deneme Başvuru",
    ...ek,
  };
}

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  "base64",
);

function govdeOlustur(veri, foto) {
  const form = new FormData();
  form.append("veri", JSON.stringify(veri));
  if (foto) form.append("foto", new Blob([foto.icerik], { type: foto.tur }), "foto.png");
  else form.append("foto", new Blob([], { type: "" }), "");
  form.append("website", "");
  return form;
}

async function basvuruGonder(veri, { foto, basliklar } = {}) {
  const yanit = await fetch(`${TABAN}/api/basvuru`, {
    method: "POST",
    body: govdeOlustur(veri, foto),
    headers: basliklar || {},
  });
  const govde = await yanit.json().catch(() => ({}));
  return { durum: yanit.status, govde };
}

async function incelemeIstek(yol, referans, belirtec) {
  const yanit = await fetch(`${TABAN}${yol}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ referans, belirtec }),
  });
  return yanit;
}

async function calistir() {
  console.log(`\nBHD üyelik API sınaması — ${TABAN}\n`);

  console.log("Sayfa ve statik dosyalar");
  const sayfa = await fetch(TABAN + "/");
  const html = await sayfa.text();
  kontrol("Ana sayfa 200 döndü", sayfa.status === 200, `durum ${sayfa.status}`);
  kontrol("Sayfada dernek adı var", html.includes("Beşiktaşlı Hukukçular Derneği"));
  kontrol("Stil dosyası sunuldu", (await fetch(TABAN + "/styles.css")).status === 200);
  kontrol("Logo sunuldu", (await fetch(TABAN + "/assets/logo-bhd-256.png")).status === 200);
  kontrol("Üyelik sayfası sunuldu", (await fetch(TABAN + "/uyelik")).status === 200);

  console.log("\nGeçerli başvuru");
  const veri = gecerliVeri();
  const gecerli = await basvuruGonder(veri, {
    foto: { icerik: PNG, tur: "image/png" },
    basliklar: { "x-yonetim-anahtari": YONETIM_ANAHTARI },
  });
  kontrol("Geçerli başvuru 201 ile kaydedildi", gecerli.durum === 201, JSON.stringify(gecerli.govde));
  kontrol("Kayıt sonucu bildirildi", gecerli.govde.kayit === true);
  kontrol("Referans üretildi", /^BHD-\d{4}-[A-Z0-9]{6}$/.test(gecerli.govde.referans || ""), gecerli.govde.referans);
  kontrol("Yanıtta kişisel veri yok", !JSON.stringify(gecerli.govde).includes(veri.tckn));
  kontrol(
    "E-posta sağlayıcısı yokken bildirim durumu ayrı izleniyor",
    gecerli.govde.bildirimDurumu === "yapilandirilmadi",
    gecerli.govde.bildirimDurumu,
  );

  console.log("\nYinelenen başvuru");
  const yinelenen = await basvuruGonder(veri, { foto: { icerik: PNG, tur: "image/png" } });
  kontrol("Aynı anahtar ikinci kayıt oluşturmadı", yinelenen.durum === 200 && yinelenen.govde.yinelenen === true);
  kontrol("Aynı referans döndü", yinelenen.govde.referans === gecerli.govde.referans);

  console.log("\nHatalı başvurular");
  const hataliVeri = gecerliVeri({ tckn: "12345678901", adSoyad: "", cepTelefonu: "123" });
  const hatali = await basvuruGonder(hataliVeri);
  kontrol("Hatalı başvuru 422 ile reddedildi", hatali.durum === 422, `durum ${hatali.durum}`);
  kontrol("Geçersiz T.C. kimlik numarası yakalandı", Boolean(hatali.govde.hatalar && hatali.govde.hatalar.tckn));
  kontrol("Boş ad soyad yakalandı", Boolean(hatali.govde.hatalar && hatali.govde.hatalar.adSoyad));
  kontrol("Geçersiz telefon yakalandı", Boolean(hatali.govde.hatalar && hatali.govde.hatalar.cepTelefonu));

  const yanlisTipo = await basvuruGonder(gecerliVeri(), {
    foto: { icerik: Buffer.from("merhaba"), tur: "text/plain" },
  });
  kontrol("Yanlış fotoğraf türü reddedildi", yanlisTipo.durum === 422 && Boolean(yanlisTipo.govde.hatalar.foto));

  const buyuk = Buffer.alloc(2 * 1024 * 1024 + 100);
  PNG.copy(buyuk, 0);
  const buyukCevap = await basvuruGonder(gecerliVeri(), { foto: { icerik: buyuk, tur: "image/png" } });
  kontrol("2 MB üzeri fotoğraf reddedildi", buyukCevap.durum === 422 && Boolean(buyukCevap.govde.hatalar.foto));

  const capraz = await basvuruGonder(gecerliVeri(), { basliklar: { origin: "https://kotu-ornek.example" } });
  kontrol("Farklı kaynaktan gelen istek reddedildi", capraz.durum === 403, `durum ${capraz.durum}`);

  console.log("\nİnceleme bağlantısı");
  const baglanti = gecerli.govde.incelemeBaglantisi || "";
  const hash = baglanti.split("#")[1] || "";
  const parametreler = new URLSearchParams(hash);
  const referans = parametreler.get("r");
  const belirtec = parametreler.get("t");
  kontrol("Süreli inceleme bağlantısı üretildi", Boolean(referans && belirtec), baglanti);

  const kotuToken = await incelemeIstek("/api/inceleme", referans, "0000000000.gecersiz");
  kontrol("Geçersiz belirteç 401 döndü", kotuToken.status === 401, `durum ${kotuToken.status}`);

  const inceleme = await incelemeIstek("/api/inceleme", referans, belirtec);
  const incelemeGovde = await inceleme.json().catch(() => ({}));
  kontrol("Geçerli bağlantı 200 döndü", inceleme.status === 200, `durum ${inceleme.status}`);
  kontrol("Kimlik bilgileri yalnızca bağlantıyla görüntülenebiliyor", incelemeGovde.basvuru?.adSoyad === veri.adSoyad);
  kontrol("Fotoğraf bağlantıda işaretlendi", incelemeGovde.fotoVar === true);

  const fotoCevap = await incelemeIstek("/api/inceleme/foto", referans, belirtec);
  kontrol("Fotoğraf yetkili bağlantıyla sunuldu", fotoCevap.status === 200 && fotoCevap.headers.get("content-type") === "image/png");
  kontrol("Fotoğraf önbelleğe alınmıyor", fotoCevap.headers.get("cache-control") === "no-store");

  console.log("\nBildirim tekrar denemesi");
  const yetkisiz = await fetch(`${TABAN}/api/yonetim/bildirim-tekrar`, { method: "POST" });
  kontrol("Yetkisiz tekrar denemesi 401", yetkisiz.status === 401, `durum ${yetkisiz.status}`);
  const yetkili = await fetch(`${TABAN}/api/yonetim/bildirim-tekrar`, {
    method: "POST",
    headers: { authorization: `Bearer ${YONETIM_ANAHTARI}` },
  });
  const tekrarGovde = await yetkili.json().catch(() => ({}));
  kontrol("Yetkili tekrar denemesi çalıştı", yetkili.status === 200 && tekrarGovde.ok === true, JSON.stringify(tekrarGovde));

  console.log("\nYönetim paneli");
  const panelSayfa = await fetch(`${TABAN}/yonetim.html`);
  kontrol("Panel sayfası sunuldu", panelSayfa.status === 200);

  const anahtarsiz = await fetch(`${TABAN}/api/yonetim/basvurular`);
  kontrol("Anahtarsız liste 401 döndü", anahtarsiz.status === 401, `durum ${anahtarsiz.status}`);

  const yanlisAnahtar = await fetch(`${TABAN}/api/yonetim/basvurular`, {
    headers: { authorization: "Bearer yanlis-anahtar" },
  });
  kontrol("Yanlış anahtar 401 döndü", yanlisAnahtar.status === 401, `durum ${yanlisAnahtar.status}`);

  const listeCevap = await fetch(`${TABAN}/api/yonetim/basvurular?limit=10`, {
    headers: { authorization: `Bearer ${YONETIM_ANAHTARI}` },
  });
  const liste = await listeCevap.json();
  kontrol("Anahtarla liste döndü", listeCevap.status === 200 && liste.ok === true, `durum ${listeCevap.status}`);
  kontrol("Toplam sayısı ve kayıtlar var", Number(liste.toplam) >= 1 && Array.isArray(liste.kayitlar) && liste.kayitlar.length >= 1);

  const ilkKayit = (liste.kayitlar && liste.kayitlar[0]) || {};
  kontrol("Kayıtta referans, tarih ve bildirim durumu var", Boolean(ilkKayit.referans && ilkKayit.olusturmaTarihi && ilkKayit.bildirimDurumu));
  kontrol("Ayrıntı bağlantısı üretildi", typeof ilkKayit.ayrintiBaglantisi === "string" && ilkKayit.ayrintiBaglantisi.includes("basvuru-inceleme"));
  kontrol("Liste yanıtı T.C. kimlik numarası içermiyor", !JSON.stringify(liste).includes(veri.tckn));

  const filtreliCevap = await fetch(`${TABAN}/api/yonetim/basvurular?durum=yapilandirilmadi`, {
    headers: { authorization: `Bearer ${YONETIM_ANAHTARI}` },
  });
  const filtreli = await filtreliCevap.json();
  kontrol(
    "Durum filtresi yalnızca eşleşen kayıtları getirdi",
    filtreliCevap.status === 200 && Array.isArray(filtreli.kayitlar) && filtreli.kayitlar.every((k) => k.bildirimDurumu === "yapilandirilmadi"),
  );

  const tekKayit = await fetch(`${TABAN}/api/yonetim/basvurular?limit=1`, {
    headers: { authorization: `Bearer ${YONETIM_ANAHTARI}` },
  });
  const tekKayitVeri = await tekKayit.json();
  kontrol("Sayfalama sınırı uygulandı", Array.isArray(tekKayitVeri.kayitlar) && tekKayitVeri.kayitlar.length <= 1);

  console.log("\nCSV indirme");
  const csvAnahtarsiz = await fetch(`${TABAN}/api/yonetim/basvurular.csv`);
  kontrol("Anahtarsız CSV isteği 401 döndü", csvAnahtarsiz.status === 401, `durum ${csvAnahtarsiz.status}`);

  const csvCevap = await fetch(`${TABAN}/api/yonetim/basvurular.csv`, {
    headers: { authorization: `Bearer ${YONETIM_ANAHTARI}` },
  });
  // text() BOM'u ayıkladığı için ham bayt kontrol edilir.
  const csvBayt = new Uint8Array(await csvCevap.arrayBuffer());
  const csv = new TextDecoder("utf-8", { ignoreBOM: true }).decode(csvBayt);
  kontrol("Yetkili CSV isteği 200 döndü", csvCevap.status === 200, `durum ${csvCevap.status}`);
  kontrol("İçerik türü CSV", (csvCevap.headers.get("content-type") || "").startsWith("text/csv"));
  kontrol("Dosya indirme olarak sunuldu", (csvCevap.headers.get("content-disposition") || "").includes("attachment"));
  kontrol("CSV önbelleğe alınmıyor", csvCevap.headers.get("cache-control") === "no-store");

  const csvSatirlar = csv.replace(/^\uFEFF/, "").trim().split("\r\n");
  kontrol(
    "Excel uyumlu BOM eklendi",
    csvBayt[0] === 0xef && csvBayt[1] === 0xbb && csvBayt[2] === 0xbf,
    Array.from(csvBayt.slice(0, 3)).join(","),
  );
  kontrol("Başlık satırı yalnızca dört sütun", csvSatirlar[0] === "Referans;Tarih;Ad soyad;Bildirim durumu", csvSatirlar[0]);
  kontrol("CSV kayıtları içeriyor", csvSatirlar.length >= 2 && csvSatirlar[1].startsWith("BHD-"));
  kontrol("Yeni başvuru CSV'de var", csv.includes(gecerli.govde.referans));
  kontrol("CSV T.C. kimlik numarası içermiyor", !csv.includes(veri.tckn));
  kontrol("CSV telefon numarası içermiyor", !csv.includes(veri.cepTelefonu));
  kontrol("CSV adres ve fotoğraf bilgisi içermiyor", !/adres|fotoğraf|foto/i.test(csv));
  kontrol(
    "CSV satırlarında dört alan var",
    csvSatirlar.slice(1).every((satir) => satir.split(";").length === 4),
  );

  const csvFiltreli = await fetch(`${TABAN}/api/yonetim/basvurular.csv?durum=yapilandirilmadi`, {
    headers: { authorization: `Bearer ${YONETIM_ANAHTARI}` },
  });
  const csvFiltreliMetin = (await csvFiltreli.text()).replace(/^\uFEFF/, "").trim().split("\r\n");
  kontrol(
    "CSV durum filtresi uygulandı",
    csvFiltreli.status === 200 && csvFiltreliMetin.slice(1).every((satir) => satir.endsWith(";yapilandirilmadi")),
  );

  console.log("\nBaşvuru düzenleme");
  const yoneticiBaslik = { authorization: `Bearer ${YONETIM_ANAHTARI}` };
  const jsonBaslik = { ...yoneticiBaslik, "content-type": "application/json" };

  const tumListe = await (await fetch(`${TABAN}/api/yonetim/basvurular?limit=100`, { headers: yoneticiBaslik })).json();
  const hedef = (tumListe.kayitlar || []).find((k) => k.referans === gecerli.govde.referans) || {};
  kontrol("Liste kayıt kimliği döndürdü", typeof hedef.id === "string" && hedef.id.length === 36, String(hedef.id));

  const detayAnahtarsiz = await fetch(`${TABAN}/api/yonetim/basvuru?id=${hedef.id}`);
  kontrol("Anahtarsız kayıt ayrıntısı 401 döndü", detayAnahtarsiz.status === 401, `durum ${detayAnahtarsiz.status}`);

  const detayCevap = await fetch(`${TABAN}/api/yonetim/basvuru?id=${hedef.id}`, { headers: yoneticiBaslik });
  const detay = await detayCevap.json().catch(() => ({}));
  kontrol("Yetkili kayıt ayrıntısı 200 döndü", detayCevap.status === 200 && detay.ok === true, `durum ${detayCevap.status}`);
  kontrol(
    "Ayrıntı başvuru alanlarını içeriyor",
    Boolean(detay.kayit && detay.kayit.basvuru && detay.kayit.basvuru.adSoyad === veri.adSoyad),
  );

  const guncelleAnahtarsiz = await fetch(`${TABAN}/api/yonetim/basvuru-guncelle`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: hedef.id, veri: { adSoyad: "Yetkisiz Deneme" } }),
  });
  kontrol("Anahtarsız güncelleme 401 döndü", guncelleAnahtarsiz.status === 401, `durum ${guncelleAnahtarsiz.status}`);

  const guncelleCapraz = await fetch(`${TABAN}/api/yonetim/basvuru-guncelle`, {
    method: "POST",
    headers: { ...jsonBaslik, origin: "https://kotu-ornek.example" },
    body: JSON.stringify({ id: hedef.id, veri: { adSoyad: "Çapraz Deneme" } }),
  });
  kontrol("Farklı kaynaktan güncelleme reddedildi", guncelleCapraz.status === 403, `durum ${guncelleCapraz.status}`);

  const gecersizGuncelleme = await fetch(`${TABAN}/api/yonetim/basvuru-guncelle`, {
    method: "POST",
    headers: jsonBaslik,
    body: JSON.stringify({ id: hedef.id, veri: { adSoyad: "", tckn: "12345678901" } }),
  });
  const gecersizGovde = await gecersizGuncelleme.json().catch(() => ({}));
  kontrol("Geçersiz güncelleme 422 ile reddedildi", gecersizGuncelleme.status === 422, `durum ${gecersizGuncelleme.status}`);
  kontrol("Güncelleme alan hatalarını döndürdü", Boolean(gecersizGovde.hatalar && gecersizGovde.hatalar.adSoyad));

  const guncelleme = await fetch(`${TABAN}/api/yonetim/basvuru-guncelle`, {
    method: "POST",
    headers: jsonBaslik,
    body: JSON.stringify({
      id: hedef.id,
      veri: { adSoyad: "Deneme Başvuru Düzeltildi", cepTelefonu: "0532 111 22 33", meslek: "Avukat (güncel)" },
    }),
  });
  const guncellemeGovde = await guncelleme.json().catch(() => ({}));
  kontrol("Geçerli güncelleme 200 döndü", guncelleme.status === 200 && guncellemeGovde.ok === true, JSON.stringify(guncellemeGovde));
  kontrol("Güncelleme referansı korudu", guncellemeGovde.kayit && guncellemeGovde.kayit.referans === gecerli.govde.referans);

  const guncelDetay = await (await fetch(`${TABAN}/api/yonetim/basvuru?id=${hedef.id}`, { headers: yoneticiBaslik })).json();
  const guncelVeri = (guncelDetay.kayit && guncelDetay.kayit.basvuru) || {};
  kontrol("Ad soyad güncellendi", guncelVeri.adSoyad === "Deneme Başvuru Düzeltildi", guncelVeri.adSoyad);
  kontrol("Telefon normalleştirilerek yazıldı", guncelVeri.cepTelefonu === "05321112233", guncelVeri.cepTelefonu);
  kontrol("Gönderilmeyen alanlar korundu", guncelVeri.tckn === veri.tckn && guncelVeri.beyan === true);

  console.log("\nBaşvuru silme");
  const silinecekVeri = gecerliVeri({ adSoyad: "Silinecek Başvuru" });
  const silinecekCevap = await basvuruGonder(silinecekVeri, { foto: { icerik: PNG, tur: "image/png" } });
  kontrol("Silme sınaması için başvuru oluşturuldu", silinecekCevap.durum === 201, `durum ${silinecekCevap.durum}`);

  const silmeListe = await (await fetch(`${TABAN}/api/yonetim/basvurular?limit=100`, { headers: yoneticiBaslik })).json();
  const silinecek = (silmeListe.kayitlar || []).find((k) => k.referans === silinecekCevap.govde.referans) || {};
  kontrol("Silinecek kayıt listede bulundu", Boolean(silinecek.id));

  const silmeAnahtarsiz = await fetch(`${TABAN}/api/yonetim/basvuru-sil`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: silinecek.id }),
  });
  kontrol("Anahtarsız silme 401 döndü", silmeAnahtarsiz.status === 401, `durum ${silmeAnahtarsiz.status}`);

  const silme = await fetch(`${TABAN}/api/yonetim/basvuru-sil`, {
    method: "POST",
    headers: jsonBaslik,
    body: JSON.stringify({ id: silinecek.id }),
  });
  const silmeGovde = await silme.json().catch(() => ({}));
  kontrol("Yetkili silme 200 döndü", silme.status === 200 && silmeGovde.ok === true, JSON.stringify(silmeGovde));
  kontrol("Silme yanıtı referansı bildirdi", silmeGovde.referans === silinecekCevap.govde.referans);

  const silmeSonrasi = await (await fetch(`${TABAN}/api/yonetim/basvurular?limit=100`, { headers: yoneticiBaslik })).json();
  kontrol(
    "Silinen kayıt listede yok",
    !(silmeSonrasi.kayitlar || []).some((k) => k.referans === silinecekCevap.govde.referans),
  );
  kontrol(
    "Silinen kaydın ayrıntısı 404 döndü",
    (await fetch(`${TABAN}/api/yonetim/basvuru?id=${silinecek.id}`, { headers: yoneticiBaslik })).status === 404,
  );
  kontrol(
    "Aynı kayıt ikinci kez silinemedi",
    (
      await fetch(`${TABAN}/api/yonetim/basvuru-sil`, {
        method: "POST",
        headers: jsonBaslik,
        body: JSON.stringify({ id: silinecek.id }),
      })
    ).status === 404,
  );

  console.log(`\nSonuç: ${basarili} başarılı, ${basarisiz} başarısız\n`);
  process.exit(basarisiz === 0 ? 0 : 1);
}

calistir().catch((hata) => {
  console.error("Sınama çalıştırılamadı:", hata.message);
  process.exit(1);
});
