/**
 * Beşiktaşlı Hukukçular Derneği — üyelik başvurusu API'si
 *
 * Cloudflare Workers (fetch) + D1 (başvuru kaydı) + R2 (fotoğraf) + Resend (e-posta).
 * Statik dosyalar ASSETS binding'i üzerinden sunulur.
 */

const JSON_BASLIKLARI = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};

const MAKS_FOTO_BAYT = 2 * 1024 * 1024; // 2 MB
const MAKS_GOVDE_BAYT = 3 * 1024 * 1024;
const IZINLI_FOTO_TURLERI = new Set(["image/jpeg", "image/png", "image/webp"]);
const VARSAYILAN_BAGLANTI_OMRU = 7 * 24 * 60 * 60; // 7 gün

const MEDENI_HALLER = ["Bekâr", "Evli", "Boşanmış", "Eşi vefat etmiş", "Belirtmek istemiyorum"];

/** migrations/0001_init.sql ile aynı şema. Yeni bir ortamda ilk istekte bir kez uygulanır. */
const SEMA_IFADELERI = [
  `CREATE TABLE IF NOT EXISTS basvurular (
  id TEXT PRIMARY KEY,
  referans TEXT NOT NULL UNIQUE,
  tekillik_anahtari TEXT NOT NULL UNIQUE,
  olusturma_tarihi TEXT NOT NULL,
  veri TEXT NOT NULL,
  foto_anahtari TEXT,
  foto_turu TEXT,
  foto_boyut INTEGER,
  bildirim_durumu TEXT NOT NULL DEFAULT 'beklemede',
  bildirim_denemesi INTEGER NOT NULL DEFAULT 0,
  bildirim_hatasi TEXT,
  bildirim_tarihi TEXT
)`,
  "CREATE INDEX IF NOT EXISTS idx_basvurular_bildirim ON basvurular (bildirim_durumu)",
  "CREATE INDEX IF NOT EXISTS idx_basvurular_tarih ON basvurular (olusturma_tarihi)",
];

const semaSozu = new WeakMap();

async function semaHazir(env) {
  if (!env.DB) throw new Error("DB binding yok");
  if (!semaSozu.has(env)) {
    const soz = env.DB.batch(SEMA_IFADELERI.map((sql) => env.DB.prepare(sql))).catch((hata) => {
      semaSozu.delete(env);
      throw hata;
    });
    semaSozu.set(env, soz);
  }
  return semaSozu.get(env);
}

/** Metin alanları: min/max uzunluk ve zorunluluk. Kâğıt formda zorunlu olmayan alanlar zorunlu tutulmaz. */
const METIN_ALANLARI = {
  adSoyad: { min: 3, max: 120, zorunlu: true },
  tckn: { min: 11, max: 11, zorunlu: true },
  dogumYeri: { min: 2, max: 120, zorunlu: true },
  babaAdi: { min: 0, max: 120 },
  anaAdi: { min: 0, max: 120 },
  nufusIl: { min: 0, max: 80 },
  nufusIlce: { min: 0, max: 80 },
  nufusMahalle: { min: 0, max: 120 },
  ciltNo: { min: 0, max: 20 },
  sayfaNo: { min: 0, max: 20 },
  kutukSiraNo: { min: 0, max: 20 },
  cuzdanVerilisNedeni: { min: 0, max: 120 },
  medeniHal: { min: 0, max: 40 },
  meslek: { min: 0, max: 120 },
  ikametAdresi: { min: 10, max: 500, zorunlu: true },
  isAdresi: { min: 0, max: 500 },
  cepTelefonu: { min: 10, max: 20, zorunlu: true },
  yasalEngelAciklama: { min: 0, max: 500 },
  beyanAdSoyad: { min: 3, max: 120, zorunlu: true },
};

const TARIH_ALANLARI = {
  dogumTarihi: { zorunlu: true, etiket: "Doğum tarihi" },
  cuzdanVerilisTarihi: { zorunlu: false, etiket: "Nüfus cüzdanının veriliş tarihi" },
};

const ALAN_ETIKETLERI = {
  adSoyad: "Ad soyad",
  tckn: "T.C. kimlik numarası",
  dogumTarihi: "Doğum tarihi",
  dogumYeri: "Doğum yeri",
  babaAdi: "Baba adı",
  anaAdi: "Ana adı",
  nufusIl: "Nüfusa kayıtlı il",
  nufusIlce: "Nüfusa kayıtlı ilçe",
  nufusMahalle: "Mahalle / köy",
  ciltNo: "Cilt no",
  sayfaNo: "Sayfa no",
  kutukSiraNo: "Kütük sıra no",
  cuzdanVerilisNedeni: "Veriliş nedeni",
  cuzdanVerilisTarihi: "Veriliş tarihi",
  medeniHal: "Medeni hâl",
  meslek: "İş / meslek",
  ikametAdresi: "İkametgâh adresi",
  isAdresi: "İş adresi",
  cepTelefonu: "Cep telefonu",
  yasalEngel: "Üyeliğe yasal engel",
  yasalEngelAciklama: "Açıklama",
  beyan: "Beyan",
  iletisimOnayi: "Veri işleme onayı",
  beyanAdSoyad: "Beyan eden ad soyad",
  foto: "Fotoğraf",
  tekillikAnahtari: "Başvuru anahtarı",
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    try {
      if (url.pathname === "/api/basvuru") {
        if (request.method !== "POST") return yontemIzinliDegil("POST");
        return await basvuruAl(request, env);
      }
      if (url.pathname === "/api/inceleme") {
        if (request.method !== "POST") return yontemIzinliDegil("POST");
        return await incelemeGetir(request, env);
      }
      if (url.pathname === "/api/inceleme/foto") {
        if (request.method !== "POST") return yontemIzinliDegil("POST");
        return await incelemeFotografi(request, env);
      }
      if (url.pathname === "/api/yonetim/bildirim-tekrar") {
        if (request.method !== "POST") return yontemIzinliDegil("POST");
        return await bildirimleriTekrarla(request, env);
      }
      if (url.pathname === "/api/yonetim/basvurular") {
        if (request.method !== "GET") return yontemIzinliDegil("GET");
        return await basvuruListesi(request, env);
      }
      if (url.pathname === "/api/yonetim/basvurular.csv") {
        if (request.method !== "GET") return yontemIzinliDegil("GET");
        return await basvuruCsv(request, env);
      }
      if (url.pathname === "/api/yonetim/basvuru") {
        if (request.method !== "GET") return yontemIzinliDegil("GET");
        return await yonetimBasvuru(request, env);
      }
      if (url.pathname === "/api/yonetim/basvuru-guncelle") {
        if (request.method !== "POST") return yontemIzinliDegil("POST");
        return await basvuruGuncelle(request, env);
      }
      if (url.pathname === "/api/yonetim/basvuru-sil") {
        if (request.method !== "POST") return yontemIzinliDegil("POST");
        return await basvuruSil(request, env);
      }
      if (url.pathname === "/api/x-akisi") {
        if (request.method !== "GET") return yontemIzinliDegil("GET");
        return await xAkisi();
      }
      if (url.pathname.startsWith("/api/")) {
        return jsonCevap({ ok: false, mesaj: "Uç nokta bulunamadı." }, 404);
      }
    } catch (hata) {
      // Kişisel veri yazılmaz; yalnızca hata türü kaydedilir.
      console.error("api-hatasi", hata && hata.name ? hata.name : "bilinmeyen", hata && hata.message ? String(hata.message).slice(0, 200) : "");
      return jsonCevap({ ok: false, mesaj: "Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin." }, 500);
    }

    return env.ASSETS.fetch(request);
  },
};

/* ------------------------------------------------------------------ */
/* Başvuru                                                             */
/* ------------------------------------------------------------------ */

async function basvuruAl(request, env) {
  if (!ayniKaynakMi(request)) {
    return jsonCevap({ ok: false, mesaj: "İstek reddedildi." }, 403);
  }

  await semaHazir(env);

  const boyut = Number(request.headers.get("content-length") || 0);
  if (boyut > MAKS_GOVDE_BAYT) {
    return jsonCevap({ ok: false, mesaj: "Gönderilen veri çok büyük." }, 413);
  }

  const form = await request.formData().catch(() => null);
  if (!form) {
    return jsonCevap({ ok: false, mesaj: "Form verisi okunamadı." }, 400);
  }

  // Basit bot tuzağı: bu alan gerçek kullanıcıda boş kalır.
  if (String(form.get("website") || "").trim() !== "") {
    return jsonCevap({ ok: true, kayit: false, mesaj: "Başvuru alındı." }, 200);
  }

  let hamVeri;
  try {
    hamVeri = JSON.parse(String(form.get("veri") || "{}"));
  } catch {
    return jsonCevap({ ok: false, mesaj: "Başvuru verisi geçersiz." }, 400);
  }
  if (!hamVeri || typeof hamVeri !== "object") {
    return jsonCevap({ ok: false, mesaj: "Başvuru verisi geçersiz." }, 400);
  }

  const foto = form.get("foto");
  const fotografDosyasi = foto && typeof foto === "object" && typeof foto.arrayBuffer === "function" ? foto : null;
  const fotoDenetimi = await fotografiDenetle(fotografDosyasi);

  const { temiz, hatalar } = basvuruDogrula(hamVeri);
  if (fotoDenetimi.hata) hatalar.foto = fotoDenetimi.hata;

  if (Object.keys(hatalar).length > 0) {
    return jsonCevap({ ok: false, kayit: false, hatalar, mesaj: "Lütfen işaretli alanları kontrol edin." }, 422);
  }

  const mevcut = await env.DB.prepare(
    "SELECT referans, olusturma_tarihi, bildirim_durumu FROM basvurular WHERE tekillik_anahtari = ?",
  )
    .bind(temiz.tekillikAnahtari)
    .first();

  if (mevcut) {
    return jsonCevap(
      {
        ok: true,
        kayit: true,
        yinelenen: true,
        referans: mevcut.referans,
        olusturmaTarihi: mevcut.olusturma_tarihi,
        bildirimDurumu: mevcut.bildirim_durumu,
        mesaj: "Bu başvuru daha önce alınmış.",
      },
      200,
    );
  }

  const id = crypto.randomUUID();
  const simdi = new Date();
  const olusturmaTarihi = simdi.toISOString();
  const referans = referansUret(simdi);
  const fotoAnahtari = fotoDenetimi.dosya ? `basvurular/${id}` : null;

  try {
    await env.DB.prepare(
      `INSERT INTO basvurular
        (id, referans, tekillik_anahtari, olusturma_tarihi, veri, foto_anahtari, foto_turu, foto_boyut, bildirim_durumu, bildirim_denemesi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'beklemede', 0)`,
    )
      .bind(
        id,
        referans,
        temiz.tekillikAnahtari,
        olusturmaTarihi,
        JSON.stringify(temiz),
        fotoAnahtari,
        fotoDenetimi.dosya ? fotoDenetimi.tur : null,
        fotoDenetimi.dosya ? fotoDenetimi.boyut : null,
      )
      .run();
  } catch (hata) {
    // Aynı anahtarla eşzamanlı iki istek gelirse tekrar kontrol edilir.
    const yarisan = await env.DB.prepare(
      "SELECT referans, olusturma_tarihi, bildirim_durumu FROM basvurular WHERE tekillik_anahtari = ?",
    )
      .bind(temiz.tekillikAnahtari)
      .first();
    if (yarisan) {
      return jsonCevap(
        {
          ok: true,
          kayit: true,
          yinelenen: true,
          referans: yarisan.referans,
          olusturmaTarihi: yarisan.olusturma_tarihi,
          bildirimDurumu: yarisan.bildirim_durumu,
          mesaj: "Bu başvuru daha önce alınmış.",
        },
        200,
      );
    }
    throw hata;
  }

  if (fotoAnahtari) {
    await env.FILES.put(fotoAnahtari, fotoDenetimi.icerik, {
      httpMetadata: { contentType: fotoDenetimi.tur },
    });
  }

  const bildirim = await bildirimGonder(env, {
    referans,
    id,
    olusturmaTarihi,
    adSoyad: temiz.adSoyad,
    istekAdresi: new URL(request.url).origin,
  });

  await env.DB.prepare(
    `UPDATE basvurular
        SET bildirim_durumu = ?, bildirim_denemesi = ?, bildirim_hatasi = ?, bildirim_tarihi = ?
      WHERE id = ?`,
  )
    .bind(
      bildirim.durum,
      bildirim.deneme,
      bildirim.hata,
      bildirim.durum === "gonderildi" ? new Date().toISOString() : null,
      id,
    )
    .run();

  const cevap = {
    ok: true,
    kayit: true,
    yinelenen: false,
    referans,
    olusturmaTarihi,
    bildirimDurumu: bildirim.durum,
    mesaj: "Başvurunuz kaydedildi.",
  };

  // İnceleme bağlantısı yalnızca yönetim anahtarıyla yapılan doğrulama isteklerinde döner.
  const yoneticiIstegi = Boolean(env.YONETIM_ANAHTARI) && esitMi(request.headers.get("x-yonetim-anahtari") || "", env.YONETIM_ANAHTARI);
  if (yoneticiIstegi) {
    cevap.incelemeBaglantisi = await incelemeBaglantisi(env, id, referans, new URL(request.url).origin);
  }

  return jsonCevap(cevap, 201);
}

async function fotografiDenetle(dosya) {
  if (!dosya || dosya.size === 0) return { dosya: null };
  if (dosya.size > MAKS_FOTO_BAYT) {
    return { hata: "Fotoğraf 2 MB'tan büyük olamaz." };
  }
  const tur = String(dosya.type || "").toLowerCase();
  if (!IZINLI_FOTO_TURLERI.has(tur)) {
    return { hata: "Fotoğraf JPEG, PNG veya WebP olmalıdır." };
  }
  const icerik = new Uint8Array(await dosya.arrayBuffer());
  if (!dosyaImzasiGecerliMi(icerik, tur)) {
    return { hata: "Fotoğraf dosyası tanınmadı. Lütfen JPEG, PNG veya WebP yükleyin." };
  }
  return { dosya: true, tur, boyut: icerik.byteLength, icerik };
}

function dosyaImzasiGecerliMi(baytlar, tur) {
  if (!baytlar || baytlar.length < 12) return false;
  if (tur === "image/jpeg") return baytlar[0] === 0xff && baytlar[1] === 0xd8 && baytlar[2] === 0xff;
  if (tur === "image/png") {
    const imza = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    return imza.every((b, i) => baytlar[i] === b);
  }
  if (tur === "image/webp") {
    const riff = String.fromCharCode(...baytlar.slice(0, 4));
    const webp = String.fromCharCode(...baytlar.slice(8, 12));
    return riff === "RIFF" && webp === "WEBP";
  }
  return false;
}

function basvuruDogrula(ham) {
  const hatalar = {};
  const temiz = {};

  for (const [alan, kural] of Object.entries(METIN_ALANLARI)) {
    const deger = typeof ham[alan] === "string" ? ham[alan].trim() : "";
    temiz[alan] = deger;
    if (kural.zorunlu && deger === "") {
      hatalar[alan] = "Bu alan zorunludur.";
      continue;
    }
    if (deger === "") continue;
    if (deger.length > kural.max) {
      hatalar[alan] = `En fazla ${kural.max} karakter olabilir.`;
    } else if (kural.min > 0 && deger.length < kural.min) {
      hatalar[alan] = `En az ${kural.min} karakter giriniz.`;
    }
  }

  if (!hatalar.tckn && !tcknGecerliMi(temiz.tckn)) {
    hatalar.tckn = "Geçerli bir T.C. kimlik numarası giriniz.";
  }

  for (const [alan, kural] of Object.entries(TARIH_ALANLARI)) {
    const deger = typeof ham[alan] === "string" ? ham[alan].trim() : "";
    temiz[alan] = deger;
    if (!deger) {
      if (kural.zorunlu) hatalar[alan] = "Bu alan zorunludur.";
      continue;
    }
    if (!tarihGecerliMi(deger)) hatalar[alan] = "Geçerli bir tarih giriniz (GG.AA.YYYY).";
  }

  if (temiz.cepTelefonu && !hatalar.cepTelefonu) {
    const telefon = telefonuNormallestir(temiz.cepTelefonu);
    if (!telefon) hatalar.cepTelefonu = "Geçerli bir cep telefonu numarası giriniz.";
    else temiz.cepTelefonu = telefon;
  }

  if (temiz.medeniHal && !MEDENI_HALLER.includes(temiz.medeniHal)) {
    hatalar.medeniHal = "Listeden bir seçenek belirleyin.";
  }

  if (!["yok", "var"].includes(ham.yasalEngel)) {
    hatalar.yasalEngel = "Bu soruyu yanıtlayın.";
  } else {
    temiz.yasalEngel = ham.yasalEngel;
    if (ham.yasalEngel === "var" && temiz.yasalEngelAciklama.trim().length < 10) {
      hatalar.yasalEngelAciklama = "Lütfen kısa bir açıklama yazın (en az 10 karakter).";
    }
  }

  temiz.beyan = ham.beyan === true;
  if (!temiz.beyan) hatalar.beyan = "Bilgilerin doğruluğunu beyan etmeniz gerekir.";

  temiz.iletisimOnayi = ham.iletisimOnayi === true;
  if (!temiz.iletisimOnayi) hatalar.iletisimOnayi = "Başvurunun değerlendirilmesi için onay vermeniz gerekir.";

  const anahtar = typeof ham.tekillikAnahtari === "string" ? ham.tekillikAnahtari.trim() : "";
  if (!/^[A-Za-z0-9._-]{8,64}$/.test(anahtar)) {
    hatalar.tekillikAnahtari = "Başvuru anahtarı geçersiz.";
  }
  temiz.tekillikAnahtari = anahtar;

  return { temiz, hatalar };
}

function tcknGecerliMi(deger) {
  if (!/^[1-9][0-9]{10}$/.test(deger)) return false;
  const d = deger.split("").map(Number);
  const tekToplam = d[0] + d[2] + d[4] + d[6] + d[8];
  const ciftToplam = d[1] + d[3] + d[5] + d[7];
  const onuncu = (((tekToplam * 7 - ciftToplam) % 10) + 10) % 10;
  if (onuncu !== d[9]) return false;
  const ilkOn = d.slice(0, 10).reduce((a, b) => a + b, 0);
  return ilkOn % 10 === d[10];
}

function tarihGecerliMi(deger) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deger)) return false;
  const tarih = new Date(`${deger}T00:00:00Z`);
  if (Number.isNaN(tarih.getTime())) return false;
  if (tarih.toISOString().slice(0, 10) !== deger) return false;
  const yil = tarih.getUTCFullYear();
  if (yil < 1900) return false;
  return tarih.getTime() <= Date.now();
}

function telefonuNormallestir(deger) {
  let rakam = String(deger).replace(/\D/g, "");
  if (rakam.startsWith("90") && rakam.length === 12) rakam = rakam.slice(2);
  if (rakam.length === 10 && /^[3-5]/.test(rakam)) return `0${rakam}`;
  if (rakam.length === 11 && rakam.startsWith("0") && /^0[3-5]/.test(rakam)) return rakam;
  return null;
}

function referansUret(tarih) {
  const alfabe = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const baytlar = crypto.getRandomValues(new Uint8Array(6));
  let kod = "";
  for (const b of baytlar) kod += alfabe[b % alfabe.length];
  return `BHD-${tarih.getUTCFullYear()}-${kod}`;
}

/* ------------------------------------------------------------------ */
/* Bildirim (Resend)                                                   */
/* ------------------------------------------------------------------ */

async function bildirimGonder(env, bilgi) {
  if (!env.RESEND_API_KEY) {
    return { durum: "yapilandirilmadi", deneme: 0, hata: "RESEND_API_KEY tanımlı değil." };
  }
  const alici = env.BILDIRIM_ALICI;
  const gonderen = env.GONDEREN_ADRES;
  if (!alici || !gonderen) {
    return { durum: "yapilandirilmadi", deneme: 0, hata: "BILDIRIM_ALICI veya GONDEREN_ADRES tanımlı değil." };
  }

  const baglanti = await incelemeBaglantisi(env, bilgi.id, bilgi.referans, bilgi.istekAdresi);
  const tarih = trTarih(bilgi.olusturmaTarihi);
  const metin = [
    `Başvuru referansı: ${bilgi.referans}`,
    `Alınma zamanı: ${tarih}`,
    "",
    "Başvurunun ayrıntıları ve fotoğrafı aşağıdaki kişiye özel bağlantıda yer alır.",
    "Bağlantı sürelidir ve yalnızca yetkili kişilerle paylaşılmalıdır.",
    "",
    baglanti,
    "",
    "Konu satırında yalnızca referans bulunur; başvuru sahibinin kimlik bilgileri e-postaya yazılmaz.",
  ].join("\n");

  let sonHata = null;
  for (let deneme = 1; deneme <= 3; deneme++) {
    try {
      const yanit = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          authorization: `Bearer ${env.RESEND_API_KEY}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          from: gonderen,
          to: [alici],
          subject: `Başvuru ${bilgi.referans}`,
          text: metin,
        }),
      });
      if (yanit.ok) return { durum: "gonderildi", deneme, hata: null };
      sonHata = `resend-${yanit.status}`;
      if (yanit.status >= 400 && yanit.status < 500 && yanit.status !== 429) break;
    } catch (hata) {
      sonHata = hata && hata.name ? hata.name : "ag-hatasi";
    }
    await bekle(250 * deneme);
  }

  return { durum: "basarisiz", deneme: 3, hata: sonHata };
}

function yonetimYetkisi(request, env) {
  if (!env.YONETIM_ANAHTARI) return false;
  const yetki = request.headers.get("authorization") || "";
  return esitMi(yetki, `Bearer ${env.YONETIM_ANAHTARI}`);
}

/** Yönetim paneli: başvuru listesi, bildirim durumları ve kayıt bağlantıları. */
async function basvuruListesi(request, env) {
  if (!yonetimYetkisi(request, env)) {
    return jsonCevap({ ok: false, mesaj: "Yetkisiz. Yönetim anahtarını kontrol edin." }, 401);
  }

  await semaHazir(env);

  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 50, 1), 100);
  const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0);
  const durum = String(url.searchParams.get("durum") || "");
  const izinliDurumlar = ["gonderildi", "basarisiz", "yapilandirilmadi", "beklemede"];
  const filtre = izinliDurumlar.includes(durum);

  const kosul = filtre ? "WHERE bildirim_durumu = ?" : "";
  const sayim = filtre
    ? env.DB.prepare(`SELECT COUNT(*) AS toplam FROM basvurular ${kosul}`).bind(durum)
    : env.DB.prepare("SELECT COUNT(*) AS toplam FROM basvurular");
  const listeSorgusu = filtre
    ? env.DB.prepare(
        `SELECT id, referans, olusturma_tarihi, veri, foto_anahtari, bildirim_durumu, bildirim_denemesi, bildirim_hatasi
           FROM basvurular ${kosul} ORDER BY olusturma_tarihi DESC LIMIT ? OFFSET ?`,
      ).bind(durum, limit, offset)
    : env.DB.prepare(
        `SELECT id, referans, olusturma_tarihi, veri, foto_anahtari, bildirim_durumu, bildirim_denemesi, bildirim_hatasi
           FROM basvurular ORDER BY olusturma_tarihi DESC LIMIT ? OFFSET ?`,
      ).bind(limit, offset);

  const [sayimSonucu, listeSonucu] = await env.DB.batch([sayim, listeSorgusu]);
  const toplam = (sayimSonucu.results && sayimSonucu.results[0] && sayimSonucu.results[0].toplam) || 0;
  const satirlar = listeSonucu.results || [];
  const kaynak = env.SITE_URL || url.origin;

  const kayitlar = [];
  for (const satir of satirlar) {
    let veri = {};
    try {
      veri = JSON.parse(satir.veri);
    } catch {
      veri = {};
    }
    kayitlar.push({
      id: satir.id,
      referans: satir.referans,
      olusturmaTarihi: satir.olusturma_tarihi,
      adSoyad: veri.adSoyad || "",
      bildirimDurumu: satir.bildirim_durumu,
      bildirimDenemesi: satir.bildirim_denemesi,
      bildirimHatasi: satir.bildirim_hatasi || "",
      fotoVar: Boolean(satir.foto_anahtari),
      ayrintiBaglantisi: await incelemeBaglantisi(env, satir.id || "", satir.referans, kaynak),
    });
  }

  return jsonCevap({ ok: true, toplam, limit, offset, kayitlar }, 200);
}

/** Yönetim paneli: tek bir başvurunun düzenlenebilir alanları (yetkili anahtarla). */
async function yonetimBasvuru(request, env) {
  if (!yonetimYetkisi(request, env)) {
    return jsonCevap({ ok: false, mesaj: "Yetkisiz. Yönetim anahtarını kontrol edin." }, 401);
  }

  await semaHazir(env);

  const id = String(new URL(request.url).searchParams.get("id") || "").trim();
  const kayit = id ? await env.DB.prepare("SELECT * FROM basvurular WHERE id = ?").bind(id).first() : null;
  if (!kayit) {
    return jsonCevap({ ok: false, mesaj: "Başvuru bulunamadı." }, 404);
  }

  let veri = {};
  try {
    veri = JSON.parse(kayit.veri);
  } catch {
    veri = {};
  }

  return jsonCevap(
    {
      ok: true,
      kayit: {
        id: kayit.id,
        referans: kayit.referans,
        olusturmaTarihi: kayit.olusturma_tarihi,
        bildirimDurumu: kayit.bildirim_durumu,
        fotoVar: Boolean(kayit.foto_anahtari),
        basvuru: veri,
      },
    },
    200,
  );
}

/** Panelden düzenlenebilen alanlar. Kimlik ve iletişim bilgileri dışındaki alanlar değiştirilemez. */
const DUZENLENEBILIR_ALANLAR = new Set([
  "adSoyad",
  "tckn",
  "dogumTarihi",
  "dogumYeri",
  "babaAdi",
  "anaAdi",
  "cepTelefonu",
  "meslek",
  "medeniHal",
  "ikametAdresi",
  "yasalEngel",
  "yasalEngelAciklama",
]);

/** Yönetim paneli: başvuru alanlarını günceller. Kayıt ve referans değişmez. */
async function basvuruGuncelle(request, env) {
  if (!ayniKaynakMi(request)) {
    return jsonCevap({ ok: false, mesaj: "İstek reddedildi." }, 403);
  }
  if (!yonetimYetkisi(request, env)) {
    return jsonCevap({ ok: false, mesaj: "Yetkisiz. Yönetim anahtarını kontrol edin." }, 401);
  }

  await semaHazir(env);

  const govde = await guvenliJson(request);
  const id = govde && typeof govde.id === "string" ? govde.id.trim() : "";
  const gelen = govde && govde.veri && typeof govde.veri === "object" && !Array.isArray(govde.veri) ? govde.veri : null;
  if (!id || !gelen) {
    return jsonCevap({ ok: false, mesaj: "Düzenlenecek başvuru belirtilmedi." }, 400);
  }

  const kayit = await env.DB.prepare("SELECT * FROM basvurular WHERE id = ?").bind(id).first();
  if (!kayit) {
    return jsonCevap({ ok: false, mesaj: "Başvuru bulunamadı." }, 404);
  }

  let mevcut = {};
  try {
    mevcut = JSON.parse(kayit.veri);
  } catch {
    mevcut = {};
  }

  // Yalnızca izinli alanlar birleştirilir; beyan ve onay kayıttaki hâliyle korunur.
  const birlesik = Object.assign({}, mevcut);
  for (const alan of DUZENLENEBILIR_ALANLAR) {
    if (!Object.prototype.hasOwnProperty.call(gelen, alan)) continue;
    birlesik[alan] = typeof gelen[alan] === "string" ? gelen[alan] : "";
  }

  const { temiz, hatalar } = basvuruDogrula(birlesik);
  if (Object.keys(hatalar).length > 0) {
    return jsonCevap({ ok: false, hatalar, mesaj: "Lütfen işaretli alanları kontrol edin." }, 422);
  }

  await env.DB.prepare("UPDATE basvurular SET veri = ? WHERE id = ?").bind(JSON.stringify(temiz), id).run();

  return jsonCevap(
    {
      ok: true,
      mesaj: "Başvuru güncellendi.",
      kayit: {
        id: kayit.id,
        referans: kayit.referans,
        olusturmaTarihi: kayit.olusturma_tarihi,
        adSoyad: temiz.adSoyad,
        bildirimDurumu: kayit.bildirim_durumu,
        fotoVar: Boolean(kayit.foto_anahtari),
      },
    },
    200,
  );
}

/** Yönetim paneli: başvuruyu ve varsa fotoğrafını kalıcı olarak siler. */
async function basvuruSil(request, env) {
  if (!ayniKaynakMi(request)) {
    return jsonCevap({ ok: false, mesaj: "İstek reddedildi." }, 403);
  }
  if (!yonetimYetkisi(request, env)) {
    return jsonCevap({ ok: false, mesaj: "Yetkisiz. Yönetim anahtarını kontrol edin." }, 401);
  }

  await semaHazir(env);

  const govde = await guvenliJson(request);
  const id = govde && typeof govde.id === "string" ? govde.id.trim() : "";
  if (!id) {
    return jsonCevap({ ok: false, mesaj: "Silinecek başvuru belirtilmedi." }, 400);
  }

  const kayit = await env.DB.prepare("SELECT id, referans, foto_anahtari FROM basvurular WHERE id = ?").bind(id).first();
  if (!kayit) {
    return jsonCevap({ ok: false, mesaj: "Başvuru bulunamadı veya daha önce silindi." }, 404);
  }

  if (kayit.foto_anahtari) {
    await env.FILES.delete(kayit.foto_anahtari);
  }
  await env.DB.prepare("DELETE FROM basvurular WHERE id = ?").bind(kayit.id).run();

  return jsonCevap({ ok: true, referans: kayit.referans, mesaj: `${kayit.referans} numaralı başvuru silindi.` }, 200);
}

/** Yönetim paneli: yalnızca referans, tarih, ad soyad ve bildirim durumu içeren CSV. */
async function basvuruCsv(request, env) {
  if (!yonetimYetkisi(request, env)) {
    return jsonCevap({ ok: false, mesaj: "Yetkisiz. Yönetim anahtarını kontrol edin." }, 401);
  }

  await semaHazir(env);

  const url = new URL(request.url);
  const durum = String(url.searchParams.get("durum") || "");
  const izinliDurumlar = ["gonderildi", "basarisiz", "yapilandirilmadi", "beklemede"];
  const filtre = izinliDurumlar.includes(durum);

  // Kimlik numarası, fotoğraf ve diğer alanlar hiç seçilmez.
  const sorgu = filtre
    ? env.DB.prepare(
        `SELECT referans, olusturma_tarihi, veri, bildirim_durumu
           FROM basvurular WHERE bildirim_durumu = ? ORDER BY olusturma_tarihi DESC`,
      ).bind(durum)
    : env.DB.prepare(
        `SELECT referans, olusturma_tarihi, veri, bildirim_durumu
           FROM basvurular ORDER BY olusturma_tarihi DESC`,
      );

  const { results } = await sorgu.all();

  const satirlar = ["Referans;Tarih;Ad soyad;Bildirim durumu"];
  for (const kayit of results || []) {
    let veri = {};
    try {
      veri = JSON.parse(kayit.veri);
    } catch {
      veri = {};
    }
    satirlar.push(
      [kayit.referans, csvTarih(kayit.olusturma_tarihi), veri.adSoyad || "", kayit.bildirim_durumu]
        .map(csvAlan)
        .join(";"),
    );
  }

  const dosyaAdi = `basvurular-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response("\uFEFF" + satirlar.join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${dosyaAdi}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

function csvTarih(iso) {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "Europe/Istanbul",
    }).format(new Date(iso));
  } catch {
    return String(iso || "");
  }
}

function csvAlan(deger) {
  let metin = String(deger == null ? "" : deger);
  // Elektronik tabloda formül olarak yorumlanabilecek başlangıçları etkisizleştir.
  if (/^[=+\-@]/.test(metin)) metin = "'" + metin;
  if (/[;"\r\n]/.test(metin)) metin = '"' + metin.replace(/"/g, '""') + '"';
  return metin;
}

async function bildirimleriTekrarla(request, env) {
  if (!env.YONETIM_ANAHTARI) {
    return jsonCevap({ ok: false, mesaj: "Yönetim anahtarı tanımlı değil." }, 503);
  }

  await semaHazir(env);

  if (!yonetimYetkisi(request, env)) {
    return jsonCevap({ ok: false, mesaj: "Yetkisiz." }, 401);
  }

  const { results } = await env.DB.prepare(
    `SELECT id, referans, olusturma_tarihi
       FROM basvurular
      WHERE bildirim_durumu != 'gonderildi'
      ORDER BY olusturma_tarihi ASC
      LIMIT 25`,
  ).all();

  let gonderildi = 0;
  let basarisiz = 0;
  for (const kayit of results || []) {
    const sonuc = await bildirimGonder(env, {
      id: kayit.id,
      referans: kayit.referans,
      olusturmaTarihi: kayit.olusturma_tarihi,
      istekAdresi: env.SITE_URL || new URL(request.url).origin,
    });
    await env.DB.prepare(
      `UPDATE basvurular
          SET bildirim_durumu = ?, bildirim_denemesi = bildirim_denemesi + ?, bildirim_hatasi = ?, bildirim_tarihi = ?
        WHERE id = ?`,
    )
      .bind(
        sonuc.durum,
        sonuc.deneme,
        sonuc.hata,
        sonuc.durum === "gonderildi" ? new Date().toISOString() : null,
        kayit.id,
      )
      .run();
    if (sonuc.durum === "gonderildi") gonderildi++;
    else basarisiz++;
  }

  return jsonCevap({ ok: true, denenen: (results || []).length, gonderildi, basarisiz }, 200);
}

/* ------------------------------------------------------------------ */
/* İnceleme bağlantısı                                                 */
/* ------------------------------------------------------------------ */

async function incelemeBaglantisi(env, id, referans, istekAdresi) {
  const gizli = env.INCELEME_ANAHTARI;
  if (!gizli) return "";
  const omur = Number(env.INCELEME_BAGLANTI_TTL_SANIYE || VARSAYILAN_BAGLANTI_OMRU);
  const belirtec = await belirtecUret(gizli, id, Number.isFinite(omur) && omur > 0 ? omur : VARSAYILAN_BAGLANTI_OMRU);
  const kok = (env.SITE_URL || istekAdresi || "").replace(/\/$/, "");
  return `${kok}/basvuru-inceleme.html#r=${encodeURIComponent(referans)}&t=${belirtec}`;
}

async function incelemeGetir(request, env) {
  if (!ayniKaynakMi(request)) return jsonCevap({ ok: false, mesaj: "İstek reddedildi." }, 403);
  const govde = await guvenliJson(request);
  if (!govde) return jsonCevap({ ok: false, mesaj: "Geçersiz istek." }, 400);

  const kayit = await incelemeYetkisi(govde, env);
  if (!kayit) return jsonCevap({ ok: false, mesaj: "Bağlantı geçersiz veya süresi dolmuş." }, 401);

  return new Response(
    JSON.stringify({
      ok: true,
      referans: kayit.referans,
      olusturmaTarihi: kayit.olusturma_tarihi,
      bildirimDurumu: kayit.bildirim_durumu,
      fotoVar: Boolean(kayit.foto_anahtari),
      basvuru: JSON.parse(kayit.veri),
    }),
    { headers: { ...JSON_BASLIKLARI, "x-robots-tag": "noindex, nofollow" } },
  );
}

async function incelemeFotografi(request, env) {
  if (!ayniKaynakMi(request)) return jsonCevap({ ok: false, mesaj: "İstek reddedildi." }, 403);
  const govde = await guvenliJson(request);
  if (!govde) return jsonCevap({ ok: false, mesaj: "Geçersiz istek." }, 400);

  const kayit = await incelemeYetkisi(govde, env);
  if (!kayit) return jsonCevap({ ok: false, mesaj: "Bağlantı geçersiz veya süresi dolmuş." }, 401);
  if (!kayit.foto_anahtari) return jsonCevap({ ok: false, mesaj: "Fotoğraf yok." }, 404);

  const nesne = await env.FILES.get(kayit.foto_anahtari);
  if (!nesne) return jsonCevap({ ok: false, mesaj: "Fotoğraf bulunamadı." }, 404);

  return new Response(nesne.body, {
    headers: {
      "content-type": kayit.foto_turu || "application/octet-stream",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "content-disposition": 'inline; filename="basvuru-fotograf"',
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

async function incelemeYetkisi(govde, env) {
  await semaHazir(env);

  const referans = typeof govde.referans === "string" ? govde.referans.trim() : "";
  const belirtec = typeof govde.belirtec === "string" ? govde.belirtec.trim() : "";
  if (!referans || !belirtec) return null;

  const kayit = await env.DB.prepare("SELECT * FROM basvurular WHERE referans = ?").bind(referans).first();
  if (!kayit) return null;
  if (!env.INCELEME_ANAHTARI) return null;

  const gecerli = await belirtecDogrula(env.INCELEME_ANAHTARI, kayit.id, belirtec);
  return gecerli ? kayit : null;
}

async function belirtecUret(gizli, id, omurSaniye) {
  const sonKullanma = Math.floor(Date.now() / 1000) + omurSaniye;
  const imza = await hmac(gizli, `${id}.${sonKullanma}`);
  return `${sonKullanma}.${imza}`;
}

async function belirtecDogrula(gizli, id, belirtec) {
  const [sonKullanmaHam, imza] = String(belirtec).split(".");
  const sonKullanma = Number(sonKullanmaHam);
  if (!Number.isInteger(sonKullanma) || !imza) return false;
  if (sonKullanma * 1000 < Date.now()) return false;
  const beklenen = await hmac(gizli, `${id}.${sonKullanma}`);
  return esitMi(imza, beklenen);
}

async function hmac(gizli, metin) {
  const anahtar = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(gizli),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const imza = await crypto.subtle.sign("HMAC", anahtar, new TextEncoder().encode(metin));
  return base64url(new Uint8Array(imza));
}

function base64url(baytlar) {
  let metin = "";
  for (const b of baytlar) metin += String.fromCharCode(b);
  return btoa(metin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function esitMi(a, b) {
  const x = String(a);
  const y = String(b);
  if (x.length !== y.length) return false;
  let fark = 0;
  for (let i = 0; i < x.length; i++) fark |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return fark === 0;
}

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                         */
/* ------------------------------------------------------------------ */

function ayniKaynakMi(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

async function guvenliJson(request) {
  const boyut = Number(request.headers.get("content-length") || 0);
  if (boyut > 64 * 1024) return null;
  try {
    const veri = await request.json();
    return veri && typeof veri === "object" ? veri : null;
  } catch {
    return null;
  }
}

function jsonCevap(govde, durum) {
  return new Response(JSON.stringify(govde), { status: durum, headers: JSON_BASLIKLARI });
}

function yontemIzinliDegil(izinli) {
  return new Response(JSON.stringify({ ok: false, mesaj: "Yöntem desteklenmiyor." }), {
    status: 405,
    headers: { ...JSON_BASLIKLARI, allow: izinli },
  });
}

function trTarih(iso) {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "Europe/Istanbul",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function bekle(ms) {
  return new Promise((coz) => setTimeout(coz, ms));
}

/* ------------------------------------------------------------------ */
/* X (Twitter) akışı                                                   */
/* ------------------------------------------------------------------ */

const X_HESAP = "bhd1903";
const X_AKIS_SANIYE = 900;
const X_GONDERI_SAYISI = 6;

async function xAkisi() {
  const metin = await xAkisVerisi();
  return new Response(metin, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=" + X_AKIS_SANIYE,
    },
  });
}

async function xAkisVerisi() {
  const bos = { ok: false, hesap: "@" + X_HESAP, gonderiler: [] };

  try {
    const yanit = await fetch("https://x.com/" + X_HESAP, {
      headers: {
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        accept: "text/html,application/xhtml+xml",
        "accept-language": "tr-TR,tr;q=0.9,en;q=0.8",
      },
    });
    if (!yanit.ok) throw new Error("x-" + yanit.status);

    const html = await yanit.text();
    const gonderiler = xGonderileriAyikla(html);
    if (!gonderiler.length) return JSON.stringify(bos);

    return JSON.stringify({ ok: true, hesap: "@" + X_HESAP, gonderiler });
  } catch (hata) {
    console.error("x-akis-hatasi", hata && hata.message ? String(hata.message).slice(0, 120) : "bilinmeyen");
    return JSON.stringify(bos);
  }
}

function xGonderileriAyikla(html) {
  // Sayfadaki JSON bir metin içinde kaçışlı durur; tırnakları bir kez çöz.
  const cozulmus = String(html).replace(/\\"/g, '"');
  const parcalar = cozulmus.split('"tweet_results":{');
  const liste = [];

  for (let i = 1; i < parcalar.length && liste.length < X_GONDERI_SAYISI; i++) {
    const parca = parcalar[i];
    const kimlik = /"rest_id":"(\d{10,25})"/.exec(parca);
    const metin = /"full_text":"((?:[^"\\]|\\.)*)"/.exec(parca);
    const zaman = /"created_at_ms":(\d{10,16})/.exec(parca);
    if (!kimlik || !metin || !zaman) continue;

    const medya = /"media_url_https":"(https:\/\/pbs\.twimg\.com\/media\/[^"]+)"/.exec(parca);

    liste.push({
      id: kimlik[1],
      metin: xMetniCoz(metin[1]).slice(0, 600),
      zaman: Number(zaman[1]),
      gorsel: medya ? medya[1] : null,
      baglanti: "https://x.com/" + X_HESAP + "/status/" + kimlik[1],
    });
  }

  return liste;
}

function xMetniCoz(metin) {
  return metin
    .replace(/\\n/g, " ")
    .replace(/\\"/g, '"')
    .replace(/\\ /g, " ")
    .replace(/\/\//g, "/")
    .replace(/\\u([0-9a-fA-F]{4})/g, (tam, kod) => String.fromCharCode(parseInt(kod, 16)))
    .trim();
}
