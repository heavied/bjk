import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

import worker from "../src/worker.js";

/* Sahte Apps Script: GET klasör durumunu, POST dosya kaydını taklit eder. */
let klasorAcik = false;
let durumKipi = "normal"; // normal | hata | yavas
let yedekBildirim = null;
const sunucu = http.createServer((istek, yanit) => {
  let govde = "";
  istek.on("data", (parca) => (govde += parca));
  istek.on("end", () => {
    yanit.setHeader("content-type", "application/json");
    if (istek.method === "POST") {
      const veri = JSON.parse(govde || "{}");
      if (veri.bildirim === "resend-hatasi") {
        yedekBildirim = veri;
        yanit.end(JSON.stringify({ ok: true }));
        return;
      }
      if (klasorAcik) {
        yanit.end(
          JSON.stringify({
            ok: false,
            kod: "klasor-acik",
            mesaj:
              "Form şu an kaydedilemiyor. Lütfen daha sonra tekrar deneyin; sorun sürerse 0531 394 14 61 numarasını arayın.",
          }),
        );
        return;
      }
      yanit.end(JSON.stringify({ ok: true, kimlik: "test-kimlik", ad: veri.ad }));
      return;
    }
    if (durumKipi === "hata") {
      yanit.statusCode = 500;
      yanit.end(JSON.stringify({ ok: false, mesaj: "apps-hata" }));
      return;
    }
    if (durumKipi === "yavas") {
      setTimeout(() => yanit.end(JSON.stringify({ ok: true, klasorAcik })), 6000).unref();
      return;
    }
    yanit.end(JSON.stringify({ ok: true, klasorAcik }));
  });
});

await new Promise((hazir) => sunucu.listen(0, "127.0.0.1", hazir));
const aktarimAdresi = `http://127.0.0.1:${sunucu.address().port}/exec`;
test.after(() => sunucu.close());

const ASSETS = { fetch: async () => new Response("varlik") };
const ctx = {
  waitUntil(gorev) {
    if (gorev && typeof gorev.catch === "function") gorev.catch(() => {});
  },
};

const ayarliEnv = () => ({
  ASSETS,
  YUKLEME_ADRESI: aktarimAdresi,
  YUKLEME_ANAHTARI: "test-anahtar",
});

const istek = (yol, secenekler) => new Request("https://site.example" + yol, secenekler);

const pdfFormu = (bayt = 8, kvkkOnayi = true) => {
  const form = new FormData();
  form.append("dosya", new File([new Uint8Array(bayt)], "form.pdf", { type: "application/pdf" }));
  if (kvkkOnayi) form.append("kvkk", "1");
  return form;
};

/** Resend çağrısını yakalar; gerçek ağa çıkmaz. */
const mailYakala = (yanitla) => {
  const gercekFetch = globalThis.fetch;
  const cagrilar = [];
  globalThis.fetch = async (adres, secenekler) => {
    if (String(adres).includes("api.resend.com")) {
      cagrilar.push({ adres: String(adres), secenekler });
      if (yanitla) return yanitla();
      return new Response(JSON.stringify({ id: "test-mail" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return gercekFetch(adres, secenekler);
  };
  return { cagrilar, geri() { globalThis.fetch = gercekFetch; } };
};

test("ayarlar yokken 503 döner", async () => {
  const env = { ASSETS };

  const durum = await worker.fetch(istek("/api/uyelik-durumu"), env, ctx);
  assert.equal(durum.status, 503);
  assert.equal((await durum.json()).kod, "kapali");

  const yukleme = await worker.fetch(
    istek("/api/uyelik-formu", { method: "POST", body: pdfFormu() }),
    env,
    ctx,
  );
  assert.equal(yukleme.status, 503);
});

test("klasör kapalıyken durum false döner ve yükleme 201 alır", async () => {
  klasorAcik = false;

  const durum = await worker.fetch(istek("/api/uyelik-durumu"), ayarliEnv(), ctx);
  assert.equal(durum.status, 200);
  assert.equal((await durum.json()).klasorAcik, false);

  const yukleme = await worker.fetch(
    istek("/api/uyelik-formu", { method: "POST", body: pdfFormu() }),
    ayarliEnv(),
    ctx,
  );
  assert.equal(yukleme.status, 201);
  const govde = await yukleme.json();
  assert.equal(govde.ok, true);
  assert.match(govde.ad, /^uyelik-\d{4}-\d{2}-\d{2}-\d{4}-[a-z0-9]{3}\.pdf$/);
});

test("KVKK onayı olmadan yükleme 400 alır", async () => {
  klasorAcik = false;

  const yukleme = await worker.fetch(
    istek("/api/uyelik-formu", { method: "POST", body: pdfFormu(8, false) }),
    ayarliEnv(),
    ctx,
  );
  assert.equal(yukleme.status, 400);
  const govde = await yukleme.json();
  assert.equal(govde.ok, false);
  assert.equal(govde.kod, "onay-yok");
  assert.match(govde.mesaj, /aydınlatma/);
});

test("klasör açıkken durum true döner", async () => {
  klasorAcik = true;

  const durum = await worker.fetch(istek("/api/uyelik-durumu"), ayarliEnv(), ctx);
  assert.equal(durum.status, 200);
  const govde = await durum.json();
  assert.equal(govde.klasorAcik, true);
  assert.match(govde.mesaj, /0531 394 14 61/);
});

test("klasör açıkken yükleme 409 alır", async () => {
  klasorAcik = true;

  const yukleme = await worker.fetch(
    istek("/api/uyelik-formu", { method: "POST", body: pdfFormu() }),
    ayarliEnv(),
    ctx,
  );
  assert.equal(yukleme.status, 409);
  const govde = await yukleme.json();
  assert.equal(govde.kod, "klasor-acik");
  assert.match(govde.mesaj, /0531 394 14 61/);
});

test("durum kontrolü 500 alırsa 502 döner", async () => {
  durumKipi = "hata";
  try {
    const yanit = await worker.fetch(istek("/api/uyelik-durumu"), ayarliEnv(), ctx);
    assert.equal(yanit.status, 502);
    assert.equal((await yanit.json()).ok, false);
  } finally {
    durumKipi = "normal";
  }
});

test("durum kontrolü zaman aşımına uğrarsa 502 döner", async () => {
  durumKipi = "yavas";
  const baslangic = Date.now();
  try {
    const yanit = await worker.fetch(istek("/api/uyelik-durumu"), ayarliEnv(), ctx);
    const gecen = Date.now() - baslangic;
    assert.equal(yanit.status, 502);
    assert.ok(gecen >= 2000 && gecen < 4500, `beklenen 2,5 sn sınırı; geçen ${gecen} ms`);
  } finally {
    durumKipi = "normal";
  }
});

test("başarılı yükleme dosya adı ve tarihle e-posta gönderir", async () => {
  klasorAcik = false;
  const bekleyen = [];
  const yerelCtx = { waitUntil(gorev) { bekleyen.push(gorev); } };
  const env = {
    ...ayarliEnv(),
    RESEND_API_KEY: "re_test_fake",
    BILDIRIM_ALICI: "yonetim@example.com, ikinci@example.com",
    GONDEREN_ADRES: "bildirim@example.com",
  };
  const yaka = mailYakala();
  yedekBildirim = null;

  try {
    const yukleme = await worker.fetch(
      istek("/api/uyelik-formu", { method: "POST", body: pdfFormu() }),
      env,
      yerelCtx,
    );
    assert.equal(yukleme.status, 201);
    const { ad } = await yukleme.json();
    assert.equal(yedekBildirim, null);
    assert.match(ad, /^uyelik-\d{4}-\d{2}-\d{2}-\d{4}-[a-z0-9]{3}\.pdf$/);

    assert.equal(bekleyen.length, 1);
    await Promise.all(bekleyen);

    assert.equal(yaka.cagrilar.length, 1);
    const [cagri] = yaka.cagrilar;
    assert.equal(cagri.adres, "https://api.resend.com/emails");
    assert.equal(cagri.secenekler.method, "POST");
    assert.equal(cagri.secenekler.headers.authorization, "Bearer re_test_fake");

    const govde = JSON.parse(cagri.secenekler.body);
    assert.equal(govde.from, "bildirim@example.com");
    assert.deepEqual(govde.to, ["yonetim@example.com", "ikinci@example.com"]);
    assert.equal(govde.subject, `Yeni üyelik formu — ${ad}`);
    assert.ok(govde.text.includes(`Dosya: ${ad}`));

    const beklenenTarih = new Date().toLocaleString("tr-TR", {
      timeZone: "Europe/Istanbul",
      dateStyle: "long",
      timeStyle: "short",
    });
    assert.ok(govde.text.includes(`Tarih: ${beklenenTarih}`));
  } finally {
    yaka.geri();
  }
});

test("Resend ayarları yoksa e-posta denenmez", async () => {
  klasorAcik = false;
  const bekleyen = [];
  const yerelCtx = { waitUntil(gorev) { bekleyen.push(gorev); } };
  const yaka = mailYakala();

  try {
    const yukleme = await worker.fetch(
      istek("/api/uyelik-formu", { method: "POST", body: pdfFormu() }),
      ayarliEnv(),
      yerelCtx,
    );
    assert.equal(yukleme.status, 201);
    assert.equal(bekleyen.length, 1);
    await Promise.all(bekleyen);
    assert.equal(yaka.cagrilar.length, 0);
  } finally {
    yaka.geri();
  }
});

test("e-posta hatası günlüğe yazılır ve yüklemeyi etkilemez", async () => {
  klasorAcik = false;
  const bekleyen = [];
  const yerelCtx = { waitUntil(gorev) { bekleyen.push(gorev); } };
  const env = {
    ...ayarliEnv(),
    RESEND_API_KEY: "re_test_fake",
    BILDIRIM_ALICI: "yonetim@example.com",
    GONDEREN_ADRES: "bildirim@example.com",
  };
  const yaka = mailYakala(() => {
    throw new Error("ag-yok");
  });
  yedekBildirim = null;
  const gercekHata = console.error;
  const kayitlar = [];
  console.error = (...parcalar) => kayitlar.push(parcalar);

  try {
    const yukleme = await worker.fetch(
      istek("/api/uyelik-formu", { method: "POST", body: pdfFormu() }),
      env,
      yerelCtx,
    );
    assert.equal(yukleme.status, 201);
    const { ad } = await yukleme.json();
    assert.equal(bekleyen.length, 1);
    await Promise.allSettled(bekleyen);
    assert.equal(yaka.cagrilar.length, 1);
    assert.ok(kayitlar.some((parcalar) => parcalar[0] === "bildirim-hatasi"));
    assert.equal(yedekBildirim.bildirim, "resend-hatasi");
    assert.equal(yedekBildirim.ad, ad);
    assert.deepEqual(yedekBildirim.alicilar, ["yonetim@example.com"]);
  } finally {
    console.error = gercekHata;
    yaka.geri();
  }
});

test("12 MB üstü dosya 413 alır", async () => {
  klasorAcik = false;
  const form = new FormData();
  form.append(
    "dosya",
    new File([new Uint8Array(12 * 1024 * 1024 + 1)], "buyuk.pdf", { type: "application/pdf" }),
  );
  form.append("kvkk", "1");

  const yukleme = await worker.fetch(
    istek("/api/uyelik-formu", { method: "POST", body: form }),
    ayarliEnv(),
    ctx,
  );
  assert.equal(yukleme.status, 413);
});

/** twitterapi.io çağrısını yakalar; gerçek ağa çıkmaz. */
const xYakala = (yanitla) => {
  const gercekFetch = globalThis.fetch;
  const cagrilar = [];
  globalThis.fetch = async (adres, secenekler) => {
    if (String(adres).includes("api.twitterapi.io")) {
      cagrilar.push({ adres: String(adres), secenekler });
      return yanitla(secenekler);
    }
    return gercekFetch(adres, secenekler);
  };
  return { cagrilar, geri() { globalThis.fetch = gercekFetch; } };
};

const xAyarliEnv = () => ({ ASSETS, TWITTERAPI_KEY: "test-x-anahtar" });

const xGonderi = (id, metin, ek = {}) => ({
  id,
  text: `${metin} https://t.co/kisa`,
  createdAt: "Mon Dec 07 21:19:29 +0000 2026",
  url: `https://x.com/bhd1903/status/${id}`,
  displayTextRange: [0, metin.length],
  ...ek,
});

test("X akışı son üç özgün gönderiyi t.co bağlantısı olmadan döner", async () => {
  const gonderiler = [
    xGonderi("2130049582096585141", "Yeniden paylaşım", { isRetweet: true }),
    xGonderi("2130049361434255448", "İkinci gönderi.", {
      extendedEntities: { media: [{ media_url_https: "https://pbs.twimg.com/media/AAA.jpg" }] },
    }),
    xGonderi("2130049139450745043", "Üçüncü gönderi."),
    xGonderi("2130049000000000000", "Dördüncü gönderi."),
    xGonderi("2130048000000000000", "Beşinci gönderi."),
  ];
  const yaka = xYakala(() =>
    new Response(JSON.stringify({ status: "success", tweets: gonderiler }), {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
  );

  try {
    const yanit = await worker.fetch(istek("/api/x-akis"), xAyarliEnv(), ctx);
    assert.equal(yanit.status, 200);
    assert.match(yanit.headers.get("cache-control"), /max-age=21600/);
    const veri = await yanit.json();
    assert.equal(veri.ok, true);
    assert.equal(veri.gonderiler.length, 3);
    assert.deepEqual(
      veri.gonderiler.map((g) => g.kimlik),
      ["2130049361434255448", "2130049139450745043", "2130049000000000000"],
    );
    assert.equal(veri.gonderiler[0].metin, "İkinci gönderi.");
    assert.ok(veri.gonderiler.every((g) => !g.metin.includes("t.co")));
    assert.equal(
      veri.gonderiler[0].gorsel,
      "/api/x-gorsel?u=" + encodeURIComponent("https://pbs.twimg.com/media/AAA.jpg?name=large"),
    );
    assert.equal(veri.gonderiler[1].gorsel, "");
    assert.equal(yaka.cagrilar.length, 1);
    assert.match(
      yaka.cagrilar[0].adres,
      /advanced_search\?query=from%3Abhd1903&queryType=Latest/,
    );
    assert.equal(yaka.cagrilar[0].secenekler.headers["X-API-Key"], "test-x-anahtar");
  } finally {
    yaka.geri();
  }
});

test("twitterapi.io hata verince X akışı 502 döner", async () => {
  const yaka = xYakala(() => new Response("hata", { status: 500 }));

  try {
    const yanit = await worker.fetch(istek("/api/x-akis"), xAyarliEnv(), ctx);
    assert.equal(yanit.status, 502);
    assert.equal((await yanit.json()).ok, false);
  } finally {
    yaka.geri();
  }
});

test("ilk anahtar hata verirse sıradaki anahtar denenir", async () => {
  const kullanilan = [];
  const yaka = xYakala((secenekler) => {
    kullanilan.push(secenekler.headers["X-API-Key"]);
    if (kullanilan.length === 1) return new Response("yetkisiz", { status: 401 });
    return new Response(
      JSON.stringify({ status: "success", tweets: [xGonderi("2130049582096585141", "Yedek anahtar.")] }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  });

  try {
    const yanit = await worker.fetch(
      istek("/api/x-akis"),
      { ASSETS, TWITTERAPI_KEY: "birinci-anahtar", TWITTERAPI_KEY_2: "ikinci-anahtar" },
      ctx,
    );
    assert.equal(yanit.status, 200);
    const veri = await yanit.json();
    assert.equal(veri.gonderiler.length, 1);

    // İlk anahtar 401 aldı, ikinciyle devam edildi.
    assert.deepEqual(kullanilan, ["birinci-anahtar", "ikinci-anahtar"]);
  } finally {
    yaka.geri();
  }
});

test("ilk anahtar çalışırken yedek anahtara geçilmez", async () => {
  const kullanilan = [];
  const yaka = xYakala((secenekler) => {
    kullanilan.push(secenekler.headers["X-API-Key"]);
    return new Response(
      JSON.stringify({ status: "success", tweets: [xGonderi("2130049582096585141", "İlk anahtar.")] }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  });

  try {
    const env = { ASSETS, TWITTERAPI_KEY: "birinci-anahtar", TWITTERAPI_KEY_2: "ikinci-anahtar" };
    for (let i = 0; i < 3; i++) {
      const yanit = await worker.fetch(istek("/api/x-akis"), env, ctx);
      assert.equal(yanit.status, 200);
    }
    assert.deepEqual(kullanilan, ["birinci-anahtar", "birinci-anahtar", "birinci-anahtar"]);
  } finally {
    yaka.geri();
  }
});

test("TWITTERAPI_KEY yokken X akışı 503 döner", async () => {
  const yanit = await worker.fetch(istek("/api/x-akis"), { ASSETS }, ctx);
  assert.equal(yanit.status, 503);
  const veri = await yanit.json();
  assert.equal(veri.ok, false);
  assert.equal(veri.mesaj, "X akışı yapılandırılmadı.");
});

test("X görseli yalnızca pbs.twimg.com'dan geçirilir ve önbelleğe alınır", async () => {
  const gercekFetch = globalThis.fetch;
  const cagrilar = [];
  globalThis.fetch = async (adres, secenekler) => {
    if (String(adres).includes("pbs.twimg.com")) {
      cagrilar.push(String(adres));
      return new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { "content-type": "image/jpeg" },
      });
    }
    return gercekFetch(adres, secenekler);
  };

  try {
    const kotu = await worker.fetch(
      istek("/api/x-gorsel?u=" + encodeURIComponent("https://example.com/a.jpg")),
      { ASSETS },
      ctx,
    );
    assert.equal(kotu.status, 400);

    const iyi = await worker.fetch(
      istek("/api/x-gorsel?u=" + encodeURIComponent("https://pbs.twimg.com/media/AAA.jpg")),
      { ASSETS },
      ctx,
    );
    assert.equal(iyi.status, 200);
    assert.equal(iyi.headers.get("content-type"), "image/jpeg");
    assert.match(iyi.headers.get("cache-control"), /max-age=604800/);
    assert.equal(cagrilar.length, 1);
    assert.match(cagrilar[0], /name=medium/);
  } finally {
    globalThis.fetch = gercekFetch;
  }
});
