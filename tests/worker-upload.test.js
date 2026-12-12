import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

import worker from "../src/worker.js";

/* Sahte Apps Script: GET klasör durumunu, POST dosya kaydını taklit eder. */
let klasorAcik = false;
const sunucu = http.createServer((istek, yanit) => {
  let govde = "";
  istek.on("data", (parca) => (govde += parca));
  istek.on("end", () => {
    yanit.setHeader("content-type", "application/json");
    if (istek.method === "POST") {
      const veri = JSON.parse(govde || "{}");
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
  assert.equal((await durum.json()).klasorAcik, true);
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
