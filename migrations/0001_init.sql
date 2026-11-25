-- Üyelik başvuruları. Kişisel veriler tek kolonda JSON olarak tutulur,
-- böylece şema değişiklikleri form alanlarını etkilemez.
CREATE TABLE IF NOT EXISTS basvurular (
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
);

CREATE INDEX IF NOT EXISTS idx_basvurular_bildirim ON basvurular (bildirim_durumu);
CREATE INDEX IF NOT EXISTS idx_basvurular_tarih ON basvurular (olusturma_tarihi);
