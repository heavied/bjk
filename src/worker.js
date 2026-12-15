/**
 * Beşiktaşlı Hukukçular Derneği — site API'si
 *
 * Cloudflare Workers (fetch). Statik dosyalar ASSETS binding'i üzerinden sunulur.
 * Uçlar: GET /api/uyelik-durumu, POST /api/uyelik-formu.
 */

const JSON_BASLIKLARI = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    try {
      if (url.pathname === "/api/uyelik-durumu") {
        if (request.method !== "GET") return yontemIzinliDegil("GET");
        return await uyelikDurumu(env);
      }
      if (url.pathname === "/api/uyelik-formu") {
        if (request.method !== "POST") return yontemIzinliDegil("POST");
        return await uyelikFormuAl(request, env, ctx);
      }
      if (url.pathname === "/api/x-akis") {
        if (request.method !== "GET") return yontemIzinliDegil("GET");
        return await xAkis(env);
      }
      if (url.pathname === "/api/x-gorsel") {
        if (request.method !== "GET") return yontemIzinliDegil("GET");
        return await xGorsel(request);
      }
      if (url.pathname.startsWith("/api/")) {
        return jsonCevap({ ok: false, mesaj: "Uç nokta bulunamadı." }, 404);
      }
    } catch (hata) {
      console.error("api-hatasi", hata && hata.name ? hata.name : "bilinmeyen", hata && hata.message ? String(hata.message).slice(0, 200) : "");
      return jsonCevap({ ok: false, mesaj: "Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin." }, 500);
    }

    return env.ASSETS.fetch(request);
  },
};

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

function jsonCevap(govde, durum) {
  return new Response(JSON.stringify(govde), { status: durum, headers: JSON_BASLIKLARI });
}

function yontemIzinliDegil(izinli) {
  return new Response(JSON.stringify({ ok: false, mesaj: "Yöntem desteklenmiyor." }), {
    status: 405,
    headers: { ...JSON_BASLIKLARI, allow: izinli },
  });
}


const KLASOR_ACIK_MESAJI =
  "Form şu an kaydedilemiyor. Lütfen daha sonra tekrar deneyin; sorun sürerse 0531 394 14 61 numarasını arayın.";

/** Adres ve anahtar birlikte tanımlıysa ayarları döndürür. */
function aktarimAyarlari(env) {
  const adres = String(env.YUKLEME_ADRESI || "").trim();
  const anahtar = String(env.YUKLEME_ANAHTARI || "").trim();
  return adres && anahtar ? { adres, anahtar } : null;
}

/** Yavaş Apps Script durum kontrolünü bekletmemek için üst sınır. */
const DURUM_ZAMAN_ASIMI_MS = 2500;

/**
 * Yükleme klasörünün paylaşım durumunu Apps Script'ten sorar.
 * Klasör bağlantıya açıksa form hiç gösterilmez.
 */
async function uyelikDurumu(env) {
  const ayar = aktarimAyarlari(env);
  if (!ayar) {
    return jsonCevap(
      { ok: false, kod: "kapali", mesaj: "Site üzerinden yükleme henüz açılmadı." },
      503,
    );
  }

  try {
    const yanit = await fetch(ayar.adres, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(DURUM_ZAMAN_ASIMI_MS),
    });
    const veri = await yanit.json().catch(() => null);
    if (!yanit.ok || !veri || veri.ok !== true) throw new Error("apps-" + yanit.status);
    return jsonCevap({ ok: true, klasorAcik: veri.klasorAcik === true, mesaj: KLASOR_ACIK_MESAJI }, 200);
  } catch (hata) {
    console.error("durum-hatasi", hata && hata.message ? String(hata.message).slice(0, 120) : "bilinmeyen");
    return jsonCevap({ ok: false, mesaj: "Yükleme durumu sorgulanamadı." }, 502);
  }
}

/* ------------------------------------------------------------------ */
/* X (Twitter) akışı                                                   */
/* ------------------------------------------------------------------ */

const X_KULLANICI = "bhd1903";
const X_ONBELLEK_SANIYE = 6 * 60 * 60;

/* Birden çok anahtar tanımlanabilir; biri hata verirse sıradaki denenir. */
const X_ANAHTAR_ADLARI = ["TWITTERAPI_KEY", "TWITTERAPI_KEY_2", "TWITTERAPI_KEY_3"];
let xAnahtarSirasi = 0;

/** Tanımlı ve boş olmayan anahtarları, tekrarsız olarak döndürür. */
function xAnahtarlari(env) {
  const gorulen = new Set();
  const liste = [];
  for (const ad of X_ANAHTAR_ADLARI) {
    const anahtar = String(env[ad] || "").trim();
    if (anahtar && !gorulen.has(anahtar)) {
      gorulen.add(anahtar);
      liste.push(anahtar);
    }
  }
  return liste;
}

/** Her istekte farklı anahtardan başlar; yük anahtarlara dağıtılır. */
function xAnahtarSirasiBaslat(anahtarlar) {
  const bas = xAnahtarSirasi++ % anahtarlar.length;
  return anahtarlar.slice(bas).concat(anahtarlar.slice(0, bas));
}

/** Son üç gönderiyi okur; 6 saat önbellekte tutar (maliyet düşsün, kartlar yine kendiliğinden tazelensin). */
async function xAkis(env) {
  const anahtarlar = xAnahtarlari(env);
  if (!anahtarlar.length) {
    return jsonCevap({ ok: false, mesaj: "X akışı yapılandırılmadı." }, 503);
  }

  /* Sürüm damgası: önbellek süresi değişince eski kayıt kullanılmasın. */
  const anahtar = new Request(`https://bhd-site.internal/x-akis/${X_KULLANICI}?v=3`);
  const onbellek =
    typeof caches !== "undefined" && caches.default ? caches.default : null;
  if (onbellek) {
    try {
      const hazir = await onbellek.match(anahtar);
      if (hazir) return hazir;
    } catch (hata) {
      console.error("x-onbellek-okunamadi", hata && hata.name ? hata.name : "bilinmeyen");
    }
  }

  try {
    const gonderiler = (await apiGonderileri(xAnahtarSirasiBaslat(anahtarlar)))
      .slice(0, 3)
      .map(xGonderi);

    const cevap = new Response(
      JSON.stringify({ ok: true, gonderiler }),
      {
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": `public, max-age=${X_ONBELLEK_SANIYE}`,
          "x-content-type-options": "nosniff",
        },
      },
    );
    if (onbellek) {
      try {
        await onbellek.put(anahtar, cevap.clone());
      } catch (hata) {
        console.error("x-onbellek-yazilamadi", hata && hata.name ? hata.name : "bilinmeyen");
      }
    }
    return cevap;
  } catch (hata) {
    console.error(
      "x-akis-hatasi",
      hata && hata.message ? String(hata.message).slice(0, 80) : "bilinmeyen",
    );
    return jsonCevap({ ok: false, mesaj: "X paylaşımları alınamadı." }, 502);
  }
}

/**
 * twitterapi.io aramasıyla en yeni gönderileri okur (yeniden paylaşımlar hariç).
 * Anahtarları sırayla dener; biri hata verirse sonrakine geçer.
 */
async function apiGonderileri(anahtarlar) {
  const adres =
    "https://api.twitterapi.io/twitter/tweet/advanced_search?query=" +
    encodeURIComponent(`from:${X_KULLANICI}`) +
    "&queryType=Latest";
  let sonDurum = 0;
  let agHatasi = false;

  for (const anahtar of anahtarlar) {
    try {
      const yanit = await fetch(adres, {
        headers: { "X-API-Key": anahtar, accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      const veri = await yanit.json().catch(() => null);
      const liste = veri && Array.isArray(veri.tweets) ? veri.tweets : [];
      const ozgun = liste.filter((t) => !t.isRetweet && !t.retweeted_tweet);
      if (yanit.ok && ozgun.length) {
        return ozgun.sort((a, b) => {
          const ida = String(a.id || "");
          const idb = String(b.id || "");
          return idb.length - ida.length || idb.localeCompare(ida);
        });
      }
      sonDurum = yanit.status;
    } catch {
      agHatasi = true;
    }
  }

  throw new Error(agHatasi ? "x-ag" : "x-" + sonDurum);
}

const X_GORSEL_ONBELLEK_SANIYE = 7 * 24 * 60 * 60;

/**
 * X görselini worker üzerinden sunar. Yalnızca pbs.twimg.com/media adreslerine
 * izin verir; sonucu bir hafta önbelleğe alır.
 */
async function xGorsel(request) {
  const ham = new URL(request.url).searchParams.get("u") || "";
  let adres;
  try {
    adres = new URL(ham);
  } catch {
    return new Response("Geçersiz adres.", { status: 400 });
  }
  if (
    adres.protocol !== "https:" ||
    adres.hostname !== "pbs.twimg.com" ||
    !adres.pathname.startsWith("/media/")
  ) {
    return new Response("İzin verilmeyen adres.", { status: 400 });
  }
  adres.searchParams.set("name", "medium");
  const hedef = adres.toString();

  const onbellek =
    typeof caches !== "undefined" && caches.default ? caches.default : null;
  const anahtar = new Request(
    `https://bhd-site.internal/x-gorsel/${encodeURIComponent(hedef)}`,
  );
  if (onbellek) {
    try {
      const hazir = await onbellek.match(anahtar);
      if (hazir) return hazir;
    } catch (hata) {
      console.error("x-gorsel-onbellek-okunamadi", hata && hata.name ? hata.name : "bilinmeyen");
    }
  }

  try {
    const yanit = await fetch(hedef, {
      headers: { accept: "image/*" },
      signal: AbortSignal.timeout(8000),
    });
    const tur = yanit.headers.get("content-type") || "";
    if (!yanit.ok || !tur.startsWith("image/")) throw new Error("gorsel-" + yanit.status);

    const cevap = new Response(yanit.body, {
      headers: {
        "content-type": tur,
        "cache-control": `public, max-age=${X_GORSEL_ONBELLEK_SANIYE}, immutable`,
        "x-content-type-options": "nosniff",
      },
    });
    if (onbellek) {
      try {
        await onbellek.put(anahtar, cevap.clone());
      } catch (hata) {
        console.error("x-gorsel-onbellek-yazilamadi", hata && hata.name ? hata.name : "bilinmeyen");
      }
    }
    return cevap;
  } catch (hata) {
    console.error(
      "x-gorsel-hatasi",
      hata && hata.message ? String(hata.message).slice(0, 80) : "bilinmeyen",
    );
    return new Response("Görsel alınamadı.", { status: 502 });
  }
}

/** API yanıtındaki gönderiyi sayfaya uygun sade bir biçime çevirir. */
function xGonderi(gonderi) {
  const m = gonderi || {};
  const medya =
    m.extendedEntities && Array.isArray(m.extendedEntities.media)
      ? m.extendedEntities.media
      : Array.isArray(m.media)
        ? m.media
        : [];
  const ilk = medya.length ? medya[0] : null;
  const gorsel = ilk ? ilk.media_url_https || ilk.media_url || "" : "";
  const tam = buyukGorsel(gorsel);
  return {
    kimlik: String(m.id || ""),
    metin: xMetin(m),
    tarih: String(m.createdAt || ""),
    adres: String(m.url || (m.id ? `https://x.com/${X_KULLANICI}/status/${m.id}` : `https://x.com/${X_KULLANICI}`)),
    gorsel: tam ? `/api/x-gorsel?u=${encodeURIComponent(tam)}` : "",
  };
}

/** Gönderi metnini sondaki bağlantıdan temizler. */
function xMetin(m) {
  const ham = String(m.text || "");
  const aralik = Array.isArray(m.displayTextRange) ? m.displayTextRange : null;
  const kirp = aralik && aralik.length === 2 ? ham.slice(0, aralik[1]) : ham;
  return kirp.replace(/https:\/\/t\.co\/\w+\s*$/, "").trim();
}

/** Yalnızca X'in görsel sunucusundan gelen adresi büyük boy ister. */
function buyukGorsel(adres) {
  const ham = String(adres || "");
  if (!/^https:\/\/pbs\.twimg\.com\//.test(ham)) return "";
  return /[?&]name=/.test(ham) ? ham.replace(/([?&])name=\w+/, "$1name=large") : ham + "?name=large";
}

/* ------------------------------------------------------------------ */
/* Üyelik formu yükleme (Google Drive)                                 */
/* ------------------------------------------------------------------ */

const MAKS_FORM_BAYT = 12 * 1024 * 1024;
const IZINLI_FORM_UZANTILARI = new Set(["udf", "pdf", "doc", "docx"]);

/**
 * Form dosyasını base64 olarak Google Apps Script aktarımına gönderir.
 * Apps Script dosyayı derneğin Drive klasörüne yazar; Worker dosyayı saklamaz.
 */
async function uyelikFormuAl(request, env, ctx) {
  if (!ayniKaynakMi(request)) {
    return jsonCevap({ ok: false, mesaj: "İstek reddedildi." }, 403);
  }

  const ayar = aktarimAyarlari(env);
  if (!ayar) {
    return jsonCevap(
      { ok: false, mesaj: "Site üzerinden yükleme henüz açılmadı. Formu telefonla bize ulaşarak veya dernek adresine elden teslim ederek verebilirsiniz." },
      503,
    );
  }

  const boyut = Number(request.headers.get("content-length") || 0);
  if (boyut > MAKS_FORM_BAYT + 1024 * 1024) {
    return jsonCevap({ ok: false, mesaj: "Dosya 12 MB'tan büyük olamaz." }, 413);
  }

  const form = await request.formData().catch(() => null);
  if (!form) return jsonCevap({ ok: false, mesaj: "Dosya okunamadı." }, 400);

  /* KVKK onayı olmadan başvuru alınmaz; onay kutusu formda "kvkk=1" olarak gider. */
  if (form.get("kvkk") !== "1") {
    return jsonCevap(
      { ok: false, kod: "onay-yok", mesaj: "Formu göndermek için KVKK aydınlatma metnini kabul edin." },
      400,
    );
  }

  const dosya = form.get("dosya");
  if (!dosya || typeof dosya !== "object" || typeof dosya.arrayBuffer !== "function" || dosya.size === 0) {
    return jsonCevap({ ok: false, mesaj: "Lütfen form dosyasını seçin." }, 400);
  }
  if (dosya.size > MAKS_FORM_BAYT) {
    return jsonCevap({ ok: false, mesaj: "Dosya 12 MB'tan büyük olamaz." }, 413);
  }

  const uzanti = formUzantisi(dosya.name);
  if (!IZINLI_FORM_UZANTILARI.has(uzanti)) {
    return jsonCevap({ ok: false, mesaj: "Dosya UDF, PDF, DOC veya DOCX olmalıdır." }, 415);
  }

  const icerik = new Uint8Array(await dosya.arrayBuffer());
  const ad = formDosyaAdi(uzanti);

  let yanit;
  try {
    yanit = await fetch(ayar.adres, {
      method: "POST",
      headers: { "content-type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ anahtar: ayar.anahtar, ad, veri: base64Kodla(icerik) }),
    });
  } catch {
    return jsonCevap({ ok: false, mesaj: "Dosya aktarılamadı. Lütfen tekrar deneyin." }, 502);
  }

  const sonuc = await yanit.json().catch(() => null);
  if (sonuc && sonuc.kod === "klasor-acik") {
    console.error("form-yukleme-klasor-acik", yanit.status);
    return jsonCevap(
      {
        ok: false,
        kod: "klasor-acik",
        mesaj: sonuc.mesaj || KLASOR_ACIK_MESAJI,
      },
      409,
    );
  }
  if (!yanit.ok || !sonuc || !sonuc.ok) {
    console.error(
      "form-yukleme-hatasi",
      yanit.status,
      sonuc && sonuc.mesaj ? String(sonuc.mesaj).slice(0, 120) : "yanit-okunamadi",
    );
    return jsonCevap({ ok: false, mesaj: "Dosya aktarılamadı. Lütfen tekrar deneyin." }, 502);
  }

  ctx.waitUntil(boardBildir(env, ad));
  return jsonCevap({ ok: true, ad, mesaj: "Formunuz alındı." }, 201);
}

/** Yeni formu yönetime e-postayla haber verir; hata yüklemeyi etkilemez. */
async function boardBildir(env, ad) {
  if (!env.RESEND_API_KEY || !env.BILDIRIM_ALICI || !env.GONDEREN_ADRES) return;

  const alicilar = String(env.BILDIRIM_ALICI)
    .split(",")
    .map((adres) => adres.trim())
    .filter(Boolean);
  if (!alicilar.length) return;

  const tarih = new Date().toLocaleString("tr-TR", {
    timeZone: "Europe/Istanbul",
    dateStyle: "long",
    timeStyle: "short",
  });
  const metin = [
    "Yeni bir üyelik formu yüklendi.",
    "",
    `Dosya: ${ad}`,
    `Tarih: ${tarih}`,
    "",
    "Klasör: https://drive.google.com/drive/folders/18zUpG3axc68NBg-Sdf4bX6hbCLhJ8pK6",
  ].join("\n");

  try {
    const yanit = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.RESEND_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: env.GONDEREN_ADRES,
        to: alicilar,
        subject: `Yeni üyelik formu — ${ad}`,
        text: metin,
      }),
    });
    if (!yanit.ok) {
      console.error("bildirim-hatasi", yanit.status);
      await yedekBildir(env, ad, alicilar);
    }
  } catch (hata) {
    console.error("bildirim-hatasi", hata && hata.name ? hata.name : "bilinmeyen");
    await yedekBildir(env, ad, alicilar);
  }
}

/** Resend çökerse yönetime Google postasıyla kısa bir uyarı gönderir. */
async function yedekBildir(env, ad, alicilar) {
  const ayar = aktarimAyarlari(env);
  if (!ayar) return;
  try {
    await fetch(ayar.adres, {
      method: "POST",
      headers: { "content-type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ anahtar: ayar.anahtar, bildirim: "resend-hatasi", ad, alicilar }),
      signal: AbortSignal.timeout(5000),
    });
  } catch (hata) {
    console.error("yedek-bildirim-hatasi", hata && hata.name ? hata.name : "bilinmeyen");
  }
}

function formUzantisi(ad) {
  const metin = String(ad || "");
  const nokta = metin.lastIndexOf(".");
  return nokta === -1 ? "" : metin.slice(nokta + 1).trim().toLowerCase();
}

/** Dosya adına kişi bilgisi yazılmaz; tarih ve rastgele kısa kod kullanılır. */
function formDosyaAdi(uzanti) {
  const simdi = new Date();
  const tarih = simdi.toISOString().slice(0, 10);
  const saat = String(simdi.getUTCHours()).padStart(2, "0") + String(simdi.getUTCMinutes()).padStart(2, "0");
  const baytlar = crypto.getRandomValues(new Uint8Array(3));
  const alfabe = "abcdefghjkmnpqrstuvwxyz23456789";
  let kod = "";
  for (const b of baytlar) kod += alfabe[b % alfabe.length];
  return `uyelik-${tarih}-${saat}-${kod}.${uzanti}`;
}

/** Büyük dosyalarda yığın taşmasını önlemek için parça parça kodlanır. */
function base64Kodla(baytlar) {
  const parca = 0x8000;
  let metin = "";
  for (let i = 0; i < baytlar.length; i += parca) {
    metin += String.fromCharCode.apply(null, baytlar.subarray(i, i + parca));
  }
  return btoa(metin);
}
