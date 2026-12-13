import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { kartlariYenile } from "../scripts/x-kartlari-yenile.mjs";

/* Geçici proje kökü: gerçek public/ dosyalarına dokunulmaz. */
const kok = await mkdtemp(path.join(tmpdir(), "bhd-kart-"));
test.after(() => rm(kok, { recursive: true, force: true }));

const HTML = `<!doctype html>
<html lang="tr">
  <body>
    <!-- x-kartlari:basla -->
    <div class="x-akis" data-x-akis>
      <p>eski kart</p>
    </div>
    <!-- x-kartlari:bitir -->
    <div>başka bölüm</div>
  </body>
</html>
`;

/* Sahte twitterapi.io yanıtı: karışık sıra, bir yeniden paylaşım, bir görselli gönderi. */
const gonderiler = [
  {
    id: "1900000000000000003",
    text: "İlk cümle burada. https://t.co/uzun123 kalan kısım",
    displayTextRange: [0, 18],
    createdAt: "2026-12-10T09:00:00.000Z",
    url: "https://x.com/bhd1903/status/1900000000000000003",
  },
  {
    id: "1900000000000000001",
    text: "En eski gönderi, karta girmemeli.",
    createdAt: "2026-11-05T06:00:00.000Z",
    url: "https://x.com/bhd1903/status/1900000000000000001",
  },
  {
    id: "1900000000000000005",
    text: "Duyuru: <b>yeni</b> sayfa https://t.co/abc123",
    createdAt: "2026-12-12T08:30:00.000Z",
    url: "https://x.com/bhd1903/status/1900000000000000005",
  },
  {
    id: "1900000000000000004",
    text: "Bu bir yeniden paylaşım.",
    isRetweet: true,
    createdAt: "2026-12-11T10:00:00.000Z",
  },
  {
    id: "1900000000000000002",
    text: "Görselli gönderi.",
    createdAt: "2026-12-09T07:15:00.000Z",
    url: "https://x.com/bhd1903/status/1900000000000000002",
    extendedEntities: {
      media: [
        {
          media_url_https: "https://pbs.twimg.com/media/GaBcDe?format=jpg&name=small",
        },
      ],
    },
  },
];

/** Ağa çıkmayan fetch: API ve görsel isteklerini sahte yanıtlarla karşılar. */
function sahteFetch(cagrilar) {
  return async (adres, secenekler) => {
    const url = String(adres);
    cagrilar.push({ url, secenekler });
    if (url.startsWith("https://api.twitterapi.io/")) {
      return Response.json({ tweets: gonderiler });
    }
    if (url.startsWith("https://pbs.twimg.com/media/")) {
      assert.match(url, /name=medium/, "görsel orta boy istenmeli");
      return new Response(new Uint8Array([0xff, 0xd8, 0xff]), {
        headers: { "content-type": "image/jpeg" },
      });
    }
    throw new Error(`beklenmeyen adres: ${url}`);
  };
}

test("sahte API yanıtından üç kart yazar", async () => {
  await mkdir(path.join(kok, "public", "assets", "x"), { recursive: true });
  await writeFile(path.join(kok, "public", "index.html"), HTML);
  await writeFile(path.join(kok, "public", "assets", "x", "eski.jpg"), "eski");

  const cagrilar = [];
  const sonuc = await kartlariYenile({
    kok,
    anahtar: "test-anahtar",
    al: sahteFetch(cagrilar),
  });

  const html = await readFile(path.join(kok, "public", "index.html"), "utf8");

  // Yalnızca en yeni üç gönderi, en yeniden eskiye sıralı.
  assert.equal(sonuc.gonderiler.length, 3);
  const sira = ["1900000000000000005", "1900000000000000003", "1900000000000000002"].map(
    (id) => html.indexOf(id),
  );
  assert.ok(sira.every((n) => n > -1), "üç gönderi de kartlarda olmalı");
  assert.deepEqual([...sira].sort((a, b) => a - b), sira, "kartlar en yeniden eskiye sıralı olmalı");

  // Yeniden paylaşım ve dördüncü gönderi eklenmez.
  assert.equal(html.includes("1900000000000000004"), false);
  assert.equal(html.includes("1900000000000000001"), false);

  // Metin: t.co bağlantısı atılır, HTML kaçırılır, displayTextRange uygulanır.
  assert.equal(html.includes("https://t.co/abc123"), false);
  assert.equal(html.includes("&lt;b&gt;yeni&lt;/b&gt;"), true);
  assert.equal(html.includes("İlk cümle burada."), true);
  assert.equal(html.includes("kalan kısım"), false);

  // Tarih Türkçe ve İstanbul saatinde yazılır.
  assert.equal(html.includes("12 Aralık 2026"), true);
  assert.equal(html.includes("10 Aralık 2026"), true);

  // Görsel: orta boy, kimlik adıyla dosyaya yazılır; eski görsel silinir.
  const dosyalar = await readdir(path.join(kok, "public", "assets", "x"));
  assert.deepEqual(dosyalar, ["1900000000000000002.jpg"]);
  assert.equal(html.includes("/assets/x/1900000000000000002.jpg"), true);
  assert.equal((html.match(/x-kart__gorsel/g) || []).length, 1);

  // İşaretler korunur, eski kart gövdesi değişir, bölüm dışı içerik durur.
  assert.equal(html.includes("<!-- x-kartlari:basla -->"), true);
  assert.equal(html.includes("<!-- x-kartlari:bitir -->"), true);
  assert.equal(html.includes("eski kart"), false);
  assert.equal(html.includes("<div>başka bölüm</div>"), true);

  // API anahtarı başlıkta gider, adres dernek hesabını sorar.
  const apiCagrisi = cagrilar.find((c) => c.url.startsWith("https://api.twitterapi.io/"));
  assert.equal(apiCagrisi.secenekler.headers["X-API-Key"], "test-anahtar");
  assert.equal(apiCagrisi.url.includes(encodeURIComponent("from:bhd1903")), true);
});

/* r.jina.ai yedeği: anahtar yokken okunan profil sayfasının HTML'i. */
const jinaHtml = `
<div class="timeline">
  <article>
    <a data-href="/bhd1903/status/2130049582096585150" href="https://x.com/bhd1903/status/2130049582096585150">
      <div class="tweet-content">
        <div dir="auto" class="-text" lang="tr">Duyuru: <b>genel kurul</b> 20 Aralık&#39;ta &amp; yeni salon<span class="x"> </span></div>
        <img src="https://pbs.twimg.com/media/GaBcD1?format=jpg&amp;name=large" alt="">
      </div>
    </a>
  </article>
  <article>
    <a data-href="/bhd1903/status/2130049582096585149" href="https://x.com/bhd1903/status/2130049582096585149">
      <div class="tweet-content">
        <div dir="auto" class="-text" lang="tr">"Son dakika" &amp; duyuru<span class="x"> </span></div>
        <img src="https://pbs.twimg.com/media/GaBcD2?format=png&amp;name=large" alt="">
      </div>
    </a>
  </article>
  <article>
    <a data-href="/bhd1903/status/2130049582096585148" href="https://x.com/bhd1903/status/2130049582096585148">
      <div class="tweet-content">
        <div dir="auto" class="-text" lang="tr">Görselsiz kısa not<span class="x"> </span></div>
      </div>
    </a>
  </article>
  <article>
    <a data-href="/bhd1903/status/2130049582096585148" href="https://x.com/bhd1903/status/2130049582096585148">
      <div class="tweet-content">
        <div dir="auto" class="-text" lang="tr">Aynı gönderi tekrar<span class="x"> </span></div>
      </div>
    </a>
  </article>
  <article>
    <a data-href="/bhd1903/status/2130049582096581147" href="https://x.com/bhd1903/status/2130049582096581147">
      <div class="tweet-content">
        <div dir="auto" class="-text" lang="tr">Dördüncü gönderi, karta girmemeli<span class="x"> </span></div>
      </div>
    </a>
  </article>
</div>
`;

/** r.jina.ai HTML'ini ve görselleri sahte yanıtlarla karşılar. */
function jinaFetch(cagrilar) {
  return async (adres, secenekler) => {
    const url = String(adres);
    cagrilar.push({ url, secenekler });
    if (url === "https://r.jina.ai/https://x.com/bhd1903") {
      return new Response(jinaHtml, {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
    if (url.startsWith("https://pbs.twimg.com/media/")) {
      assert.match(url, /name=medium/, "görsel orta boy istenmeli");
      const png = url.includes("format=png");
      return new Response(new Uint8Array([137, 80, 78, 71]), {
        headers: { "content-type": png ? "image/png" : "image/jpeg" },
      });
    }
    throw new Error(`beklenmeyen adres: ${url}`);
  };
}

test("r.jina.ai HTML'inden kimlik, metin ve görsel adresini çıkarır", async () => {
  const jinaKok = path.join(kok, "jina");
  await mkdir(path.join(jinaKok, "public", "assets", "x"), { recursive: true });
  await writeFile(path.join(jinaKok, "public", "index.html"), HTML);

  const cagrilar = [];
  const sonuc = await kartlariYenile({ kok: jinaKok, anahtar: "", al: jinaFetch(cagrilar) });
  const html = await readFile(path.join(jinaKok, "public", "index.html"), "utf8");

  // Kimlikler HTML sırasında, tekrarlar ve dördüncü gönderi atlanarak okunur.
  assert.deepEqual(
    sonuc.gonderiler.map((g) => g.kimlik),
    ["2130049582096585150", "2130049582096585149", "2130049582096585148"],
  );
  assert.equal(html.includes("2130049582096581147"), false);
  assert.equal(html.includes("Aynı gönderi tekrar"), false);

  // Metin: etiketler silinir, HTML varlıkları çözülür.
  assert.equal(sonuc.gonderiler[0].metin, "Duyuru: genel kurul 20 Aralık'ta & yeni salon");
  assert.equal(sonuc.gonderiler[1].metin, '"Son dakika" & duyuru');
  assert.equal(sonuc.gonderiler[2].metin, "Görselsiz kısa not");
  assert.equal(html.includes("Duyuru: genel kurul 20 Aralık'ta &amp; yeni salon"), true);

  // Adres: profil durum bağlantısı.
  assert.equal(
    sonuc.gonderiler[0].adres,
    "https://x.com/bhd1903/status/2130049582096585150",
  );

  // Görsel: large yerine medium istenir, uzantı içerik türünden gelir.
  assert.equal(
    sonuc.gonderiler[0].gorsel,
    "https://pbs.twimg.com/media/GaBcD1?format=jpg&name=medium",
  );
  assert.equal(sonuc.gonderiler[2].gorsel, "");
  assert.deepEqual(await readdir(path.join(jinaKok, "public", "assets", "x")), [
    "2130049582096585149.png",
    "2130049582096585150.jpg",
  ]);
  assert.equal(html.includes("/assets/x/2130049582096585150.jpg"), true);
  assert.equal(html.includes("/assets/x/2130049582096585149.png"), true);
  assert.equal((html.match(/x-kart__gorsel/g) || []).length, 2);

  // Tarih kimlikten çıkar; geçersiz tarih yazılmaz.
  assert.equal(html.includes("Invalid Date"), false);
  assert.equal(/<time datetime="20\d\d-\d\d-\d\dT/.test(html), true);

  // Anahtar yokken twitterapi.io çağrılmaz.
  assert.equal(cagrilar.some((c) => c.url.includes("api.twitterapi.io")), false);
  assert.equal(cagrilar[0].secenekler.headers["X-Return-Format"], "html");
});

test("işaretler yoksa hata verir ve dosyayı bozmaz", async () => {
  const bosKok = path.join(kok, "isaretsiz");
  await mkdir(path.join(bosKok, "public"), { recursive: true });
  await writeFile(path.join(bosKok, "public", "index.html"), "<html><body>düz sayfa</body></html>");

  await assert.rejects(
    kartlariYenile({ kok: bosKok, anahtar: "test-anahtar", al: sahteFetch([]) }),
    /işaretleri bulunamadı/,
  );
  assert.equal(
    await readFile(path.join(bosKok, "public", "index.html"), "utf8"),
    "<html><body>düz sayfa</body></html>",
  );
});
