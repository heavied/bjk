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

const pdfFormu = (bayt = 8) => {
  const form = new FormData();
  form.append("dosya", new File([new Uint8Array(bayt)], "form.pdf", { type: "application/pdf" }));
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

  const yukleme = await worker.fetch(
    istek("/api/uyelik-formu", { method: "POST", body: form }),
    ayarliEnv(),
    ctx,
  );
  assert.equal(yukleme.status, 413);
});
