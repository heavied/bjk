#!/usr/bin/env node
/**
 * X (Twitter) kartlarını yeniler.
 *
 * Derneğin son üç gönderisini (metin, tarih, görsel) çeker, görselleri
 * public/assets/x/ içine indirir ve public/index.html içindeki kartları
 * "x-kartlari:basla" / "x-kartlari:bitir" işaretleri arasında yeniden yazar.
 *
 * Kullanım:
 *   node scripts/x-kartlari-yenile.mjs
 *
 * Kaynak sırası:
 *   1. TWITTERAPI_KEY, TWITTERAPI_KEY_2, TWITTERAPI_KEY_3 (ortam değişkeni veya
 *      .dev.vars) tanımlıysa twitterapi.io. Anahtarlar sırayla denenir; biri hata
 *      verirse sonrakine geçilir.
 *   2. Hiçbir anahtar yoksa r.jina.ai üzerinden herkese açık profil sayfası
 */

import { readFile, writeFile, mkdir, readdir, unlink } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const KOK = path.resolve(import.meta.dirname, "..");
const KULLANICI = "bhd1903";
const BASLA = "<!-- x-kartlari:basla -->";
const BITIR = "<!-- x-kartlari:bitir -->";

const ANAHTAR_ADLARI = ["TWITTERAPI_KEY", "TWITTERAPI_KEY_2", "TWITTERAPI_KEY_3"];

/** Boş ve tekrar eden anahtarları atar. */
function tekrarsiz(liste) {
  const gorulen = new Set();
  const sonuc = [];
  for (const ham of liste) {
    const anahtar = String(ham || "").trim();
    if (anahtar && !gorulen.has(anahtar)) {
      gorulen.add(anahtar);
      sonuc.push(anahtar);
    }
  }
  return sonuc;
}

/** Anahtarları ortamdan, yoksa .dev.vars dosyasından okur. */
async function anahtarlariBul() {
  const ortamdan = ANAHTAR_ADLARI.map((ad) => process.env[ad]);
  if (tekrarsiz(ortamdan).length) return tekrarsiz(ortamdan);
  try {
    const satirlar = (await readFile(path.join(KOK, ".dev.vars"), "utf8")).split("\n");
    const dosyadan = ANAHTAR_ADLARI.map((ad) => {
      const satir = satirlar.find((s) => s.startsWith(`${ad}=`));
      return satir ? satir.slice(ad.length + 1) : "";
    });
    return tekrarsiz(dosyadan);
  } catch {
    return [];
  }
}

/**
 * twitterapi.io aramasıyla en yeni gönderileri okur (yeniden paylaşımlar hariç).
 * Anahtarları sırayla dener; biri hata verirse sonrakine geçer.
 */
async function apiGonderileri(anahtarlar, al) {
  const adres =
    "https://api.twitterapi.io/twitter/tweet/advanced_search?query=" +
    encodeURIComponent(`from:${KULLANICI}`) +
    "&queryType=Latest";
  let sonHata = new Error("twitterapi.io anahtarı tanımlı değil");

  for (const anahtar of anahtarlar) {
    try {
      const yanit = await al(adres, {
        headers: { "X-API-Key": anahtar, accept: "application/json" },
      });
      if (!yanit.ok) {
        sonHata = new Error(`twitterapi.io ${yanit.status}`);
        continue;
      }
      const govde = await yanit.json();
      const liste = (govde?.tweets || govde?.data?.tweets || []).filter(
        (t) => !t.isRetweet && !t.retweeted_tweet,
      );
      if (!liste.length) {
        sonHata = new Error("twitterapi.io boş liste döndü");
        continue;
      }
      liste.sort((a, b) => {
        const ida = String(a.id || "");
        const idb = String(b.id || "");
        return idb.length - ida.length || idb.localeCompare(ida);
      });
      return liste.slice(0, 3).map((t) => {
        const medya = t.extendedEntities?.media || t.media || [];
        return {
          kimlik: String(t.id || ""),
          metin: metinTemizle(t),
          tarih: t.createdAt ? new Date(t.createdAt) : kimliktenTarih(String(t.id || "")),
          adres: String(t.url || `https://x.com/${KULLANICI}/status/${t.id}`),
          gorsel: medya.length ? String(medya[0].media_url_https || medya[0].media_url || "") : "",
        };
      });
    } catch (hata) {
      sonHata = hata;
    }
  }

  throw sonHata;
}

/** Gönderi metnini sondaki bağlantıdan temizler. */
function metinTemizle(t) {
  const ham = String(t.text || "");
  const aralik = Array.isArray(t.displayTextRange) ? t.displayTextRange : null;
  const kirp = aralik && aralik.length === 2 ? ham.slice(0, aralik[1]) : ham;
  return kirp.replace(/https:\/\/t\.co\/\w+\s*$/, "").trim();
}

/** Gönderi kimliğinden tarihi çıkarır (X snowflake). */
function kimliktenTarih(kimlik) {
  try {
    return new Date(Number((BigInt(kimlik) >> 22n) + 1288834974657n));
  } catch {
    return null;
  }
}

/** Anahtar yokken herkese açık profil sayfasını okur. */
async function jinaGonderileri(al) {
  const yanit = await al(`https://r.jina.ai/https://x.com/${KULLANICI}`, {
    headers: { "X-Return-Format": "html", accept: "text/html" },
  });
  if (!yanit.ok) throw new Error(`r.jina.ai ${yanit.status}`);
  const html = await yanit.text();
  const parcalar = html.split(new RegExp(`data-href="/${KULLANICI}/status/(\\d+)"`));
  const bulunanlar = [];
  for (let i = 1; i < parcalar.length && bulunanlar.length < 3; i += 2) {
    const kimlik = parcalar[i];
    const blok = parcalar[i + 1] || "";
    if (bulunanlar.some((g) => g.kimlik === kimlik)) continue;
    const metinHam = blok.match(/-text"[^>]*>(.*?)<\/span><\/div>/s);
    const metin = metinHam ? htmlTemizle(metinHam[1]) : "";
    const medya = blok.match(new RegExp(`https://pbs\\.twimg\\.com/media/([A-Za-z0-9_-]+)\\?format=(\\w+)&amp;name=large`));
    bulunanlar.push({
      kimlik,
      metin,
      tarih: kimliktenTarih(kimlik),
      adres: `https://x.com/${KULLANICI}/status/${kimlik}`,
      gorsel: medya ? `https://pbs.twimg.com/media/${medya[1]}?format=${medya[2]}&name=medium` : "",
    });
  }
  if (!bulunanlar.length) throw new Error("profil sayfasında gönderi bulunamadı");
  return bulunanlar;
}

function htmlTemizle(metin) {
  return metin
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function htmlKacir(metin) {
  return metin
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Görseli indirir, adını döndürür. Hata olursa boş döner. */
async function gorselIndir(gonderi, al, klasor) {
  if (!gonderi.gorsel) return "";
  const adres = gonderi.gorsel.startsWith("https://pbs.twimg.com/")
    ? gonderi.gorsel.replace(/([?&])name=\w+/, "$1name=medium")
    : "";
  if (!adres) return "";
  try {
    const yanit = await al(adres, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!yanit.ok) return "";
    const tur = (yanit.headers.get("content-type") || "").includes("png") ? "png" : "jpg";
    const ad = `${gonderi.kimlik}.${tur}`;
    await writeFile(path.join(klasor, ad), Buffer.from(await yanit.arrayBuffer()));
    return `/assets/x/${ad}`;
  } catch {
    return "";
  }
}

function tarihYaz(tarih) {
  if (!tarih || Number.isNaN(tarih.getTime())) return null;
  const etiket = new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(tarih);
  return { etiket, iso: tarih.toISOString() };
}

function kartYaz(gonderi, gorsel) {
  const tarih = tarihYaz(gonderi.tarih);
  const metin = htmlKacir(gonderi.metin);
  const adres = htmlKacir(gonderi.adres);
  const gorselBlogu = gorsel
    ? `\n          <a class="x-kart__gorsel" href="${adres}" target="_blank" rel="noopener">\n            <img src="${gorsel}" alt="X gönderisinin görseli" loading="lazy">\n          </a>`
    : "";
  const zamanBlogu = tarih
    ? `@bhd1903 · <time datetime="${tarih.iso}">${tarih.etiket}</time>`
    : "@bhd1903";
  return `        <article class="x-kart">${gorselBlogu}
          <div class="x-kart__govde">
            <div class="x-kart__ust">
              <img class="x-kart__avatar" src="/assets/logo-bhd-beyaz.png" alt="" width="34" height="34">
              <div class="x-kart__kim">
                <strong>Beşiktaşlı Hukukçular Derneği</strong>
                <span>${zamanBlogu}</span>
              </div>
              <svg class="x-kart__isaret" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
            </div>
            <p class="x-kart__metin">${metin}</p>
            <a class="x-kart__baglanti" href="${adres}" target="_blank" rel="noopener">X'te aç</a>
          </div>
        </article>`;
}

async function eskiGorselleriTemizle(kullanilanlar, klasor) {
  try {
    const dosyalar = await readdir(klasor);
    for (const dosya of dosyalar) {
      if (!kullanilanlar.has(`/assets/x/${dosya}`)) {
        await unlink(path.join(klasor, dosya));
      }
    }
  } catch {
    /* Klasör yoksa yapacak iş yok. */
  }
}

/**
 * Kartları yeniler. ayar: { kok, anahtarlar, anahtar, al }.
 * kok: proje kökü (varsayılan: bu betiğin kökü), al: fetch yerine kullanılacak işlev.
 * anahtarlar: sırayla denenecek anahtarlar; verilmezse ortamdan okunur.
 */
export async function kartlariYenile(ayar = {}) {
  const kok = path.resolve(ayar.kok || KOK);
  const al = ayar.al || globalThis.fetch;
  const htmlYolu = path.join(kok, "public", "index.html");
  const gorselKlasoru = path.join(kok, "public", "assets", "x");

  const anahtarlar =
    ayar.anahtarlar ??
    (ayar.anahtar !== undefined ? tekrarsiz([ayar.anahtar]) : await anahtarlariBul());
  const gonderiler = anahtarlar.length
    ? await apiGonderileri(anahtarlar, al)
    : await jinaGonderileri(al);
  console.log(`Kaynak: ${anahtarlar.length ? "twitterapi.io" : "r.jina.ai"}`);

  await mkdir(gorselKlasoru, { recursive: true });
  const kartlar = [];
  const kullanilanlar = new Set();
  for (const gonderi of gonderiler) {
    const gorsel = await gorselIndir(gonderi, al, gorselKlasoru);
    if (gorsel) kullanilanlar.add(gorsel);
    kartlar.push(kartYaz(gonderi, gorsel));
    console.log(`- ${gonderi.kimlik} ${gorsel ? "görselli" : "görselsiz"}`);
  }

  const html = await readFile(htmlYolu, "utf8");
  const bas = html.indexOf(BASLA);
  const bit = html.indexOf(BITIR);
  if (bas === -1 || bit === -1 || bit < bas) {
    throw new Error("index.html içinde x-kartlari işaretleri bulunamadı");
  }

  const blok = `${BASLA}
      <div class="x-akis" data-x-akis>
${kartlar.join("\n\n")}
      </div>
      ${BITIR}`;
  const yeni = html.slice(0, bas) + blok + html.slice(bit + BITIR.length);
  await writeFile(htmlYolu, yeni);

  await eskiGorselleriTemizle(kullanilanlar, gorselKlasoru);
  console.log(`Tamam: ${gonderiler.length} kart yenilendi, ${kullanilanlar.size} görsel yazıldı.`);
  return { gonderiler };
}

/* Test sırasında içe aktarılınca çalışmasın: yalnızca doğrudan çağrıda yenile. */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  kartlariYenile().catch((hata) => {
    console.error("Yenilenemedi:", hata.message);
    process.exit(1);
  });
}
