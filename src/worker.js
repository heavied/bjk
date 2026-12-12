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
  async fetch(request, env) {
    const url = new URL(request.url);

    try {
      if (url.pathname === "/api/uyelik-durumu") {
        if (request.method !== "GET") return yontemIzinliDegil("GET");
        return await uyelikDurumu(env);
      }
      if (url.pathname === "/api/uyelik-formu") {
        if (request.method !== "POST") return yontemIzinliDegil("POST");
        return await uyelikFormuAl(request, env);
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
  "Yükleme klasörü bağlantıya açık olduğu için form kaydedilmiyor. Klasör erişimi yalnızca yönetime açık olmalı.";

/**
 * Yükleme klasörünün paylaşım durumunu Apps Script'ten sorar.
 * Klasör bağlantıya açıksa form hiç gösterilmez.
 */
async function uyelikDurumu(env) {
  const aktarim = String(env.YUKLEME_ADRESI || "").trim();
  const aktarimAnahtari = String(env.YUKLEME_ANAHTARI || "").trim();
  if (!aktarim || !aktarimAnahtari) {
    return jsonCevap(
      { ok: false, kod: "kapali", mesaj: "Site üzerinden yükleme henüz açılmadı." },
      503,
    );
  }

  try {
    const yanit = await fetch(aktarim, {
      headers: { accept: "application/json" },
      redirect: "follow",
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
/* Üyelik formu yükleme (Google Drive)                                 */
/* ------------------------------------------------------------------ */

const MAKS_FORM_BAYT = 12 * 1024 * 1024;
const IZINLI_FORM_UZANTILARI = new Set(["udf", "pdf", "doc", "docx"]);

/**
 * Form dosyasını base64 olarak Google Apps Script aktarımına gönderir.
 * Apps Script dosyayı derneğin Drive klasörüne yazar; Worker dosyayı saklamaz.
 */
async function uyelikFormuAl(request, env) {
  if (!ayniKaynakMi(request)) {
    return jsonCevap({ ok: false, mesaj: "İstek reddedildi." }, 403);
  }

  const aktarim = String(env.YUKLEME_ADRESI || "").trim();
  const aktarimAnahtari = String(env.YUKLEME_ANAHTARI || "").trim();
  if (!aktarim || !aktarimAnahtari) {
    return jsonCevap(
      { ok: false, mesaj: "Site üzerinden yükleme henüz açılmadı. Formu doğrudan derneğin Google Drive klasörüne yükleyebilirsiniz." },
      503,
    );
  }

  const boyut = Number(request.headers.get("content-length") || 0);
  if (boyut > MAKS_FORM_BAYT + 1024 * 1024) {
    return jsonCevap({ ok: false, mesaj: "Dosya 12 MB'tan büyük olamaz." }, 413);
  }

  const form = await request.formData().catch(() => null);
  if (!form) return jsonCevap({ ok: false, mesaj: "Dosya okunamadı." }, 400);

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
  if (icerik.byteLength === 0 || icerik.byteLength > MAKS_FORM_BAYT) {
    return jsonCevap({ ok: false, mesaj: "Dosya boş veya 12 MB'tan büyük." }, 413);
  }

  const ad = formDosyaAdi(uzanti);

  let yanit;
  try {
    yanit = await fetch(aktarim, {
      method: "POST",
      headers: { "content-type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ anahtar: aktarimAnahtari, ad, veri: base64Kodla(icerik) }),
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

  return jsonCevap({ ok: true, ad, mesaj: "Formunuz alındı." }, 201);
}

function formUzantisi(ad) {
  const parcalar = String(ad || "").split(".");
  if (parcalar.length < 2) return "";
  return parcalar.pop().trim().toLowerCase();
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
