/**
 * Beşiktaşlı Hukukçular Derneği — site API'si
 *
 * Cloudflare Workers (fetch). Statik dosyalar ASSETS binding'i üzerinden sunulur.
 * Uçlar: GET /api/x-akisi, POST /api/uyelik-formu.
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
      if (url.pathname === "/api/x-akisi") {
        if (request.method !== "GET") return yontemIzinliDegil("GET");
        return await xAkisi();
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
      { ok: false, mesaj: "Form yükleme henüz açılmadı. Lütfen daha sonra yeniden deneyin." },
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
