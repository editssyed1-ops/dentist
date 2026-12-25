-- ============================================================================
-- DWA Lahore (Dental Works & Aesthetics) — Cloudflare D1 (SQLite) Schema
-- Timezone: Asia/Karachi (PKT, UTC+5) handled server-side in Functions
-- Token Format: DL DD-MM-001 (resets daily per token_date)
-- Images: Stored statically in public/images/ (ZERO images stored in D1)
-- ============================================================================

CREATE TABLE IF NOT EXISTS settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  TEXT DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO settings (key, value) VALUES
  ('clinic_name', 'Dental Works & Aesthetics'),
  ('short_name', 'DWA Lahore'),
  ('phone_whatsapp', '923249400054'),
  ('branch_dha_address', '148, Sector C, Commercial Area, DHA Phase 5, Lahore 54000'),
  ('branch_dha_hours', 'Mon-Sat: 11:00 AM - 7:00 PM'),
  ('branch_model_address', 'Shop No. 14, 15, C Block, Bank Square Market, Model Town, Lahore 54000'),
  ('branch_model_hours', 'Mon-Sat: 4:00 PM - 9:00 PM'),
  ('webhook_url', ''),
  ('avg_consult_mins', '15');

CREATE TABLE IF NOT EXISTS holidays (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  holiday_date TEXT UNIQUE NOT NULL,
  reason      TEXT DEFAULT '',
  created_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS doctors (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL,
  role_title     TEXT NOT NULL,
  qualifications TEXT NOT NULL DEFAULT '',
  bio            TEXT DEFAULT '',
  branch         TEXT NOT NULL DEFAULT 'Both',
  image_url      TEXT DEFAULT '/images/dr-saad.jpg',
  active         INTEGER NOT NULL DEFAULT 1,
  sort_order     INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_doctors_active ON doctors(active, sort_order);

CREATE TABLE IF NOT EXISTS services (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL,
  category       TEXT NOT NULL,
  watermark_text TEXT NOT NULL DEFAULT '',
  accent_bg      TEXT NOT NULL DEFAULT 'radial-gradient(circle at 65% 45%, #235861 0%, #0E2A2F 68%)',
  description    TEXT DEFAULT '',
  duration_min   INTEGER NOT NULL DEFAULT 30,
  price_pkr      INTEGER NOT NULL DEFAULT 0,
  image_url      TEXT DEFAULT '/images/root-canal.jpg',
  active         INTEGER NOT NULL DEFAULT 1,
  sort_order     INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_services_active ON services(active, sort_order);

CREATE TABLE IF NOT EXISTS patients (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  phone         TEXT UNIQUE NOT NULL,     -- Normalized PK format: 923XXXXXXXXX
  full_name     TEXT NOT NULL,
  email         TEXT UNIQUE,
  password_hash TEXT,                     -- PBKDF2-SHA256 format: salt:hash
  is_registered INTEGER NOT NULL DEFAULT 0,
  visit_count   INTEGER NOT NULL DEFAULT 0,
  no_show_count INTEGER NOT NULL DEFAULT 0,
  notes         TEXT DEFAULT '',
  created_at    TEXT DEFAULT (datetime('now')),
  updated_at    TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone);
CREATE INDEX IF NOT EXISTS idx_patients_email ON patients(email);

CREATE TABLE IF NOT EXISTS patient_sessions (
  token_hash  TEXT PRIMARY KEY,
  patient_id  INTEGER NOT NULL,
  expires_at  TEXT NOT NULL,
  created_at  TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash  TEXT PRIMARY KEY,
  created_at  TEXT DEFAULT (datetime('now')),
  expires_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tokens (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  token_code       TEXT UNIQUE NOT NULL,  -- e.g. DL 25-12-001
  token_date       TEXT NOT NULL,         -- YYYY-MM-DD (PKT)
  seq_number       INTEGER NOT NULL,      -- 1, 2, 3... resets daily per token_date
  patient_id       INTEGER NOT NULL,
  patient_phone    TEXT NOT NULL,
  patient_name     TEXT NOT NULL,
  doctor_id        INTEGER,
  doctor_name      TEXT NOT NULL DEFAULT '',
  service_id       INTEGER,
  service_name     TEXT NOT NULL DEFAULT '',
  branch           TEXT NOT NULL DEFAULT 'DHA Phase 5',
  source           TEXT NOT NULL DEFAULT 'online' CHECK (source IN ('online','walk_in')),
  status           TEXT NOT NULL DEFAULT 'waiting'
                   CHECK (status IN ('waiting','in_chair','completed','no_show','cancelled')),
  notes            TEXT DEFAULT '',
  assigned_time    TEXT DEFAULT '',
  duration_min     INTEGER NOT NULL DEFAULT 30,
  estimated_end_time TEXT DEFAULT '',
  accepted_at      TEXT DEFAULT '',
  fee_pkr          INTEGER NOT NULL DEFAULT 0,
  paid_amount_pkr  INTEGER NOT NULL DEFAULT 0,
  payment_status   TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','partial','paid')),
  payment_method   TEXT NOT NULL DEFAULT 'Cash',
  paid_at          TEXT DEFAULT '',
  created_epoch_ms INTEGER NOT NULL,
  created_at       TEXT DEFAULT (datetime('now')),
  updated_at       TEXT DEFAULT (datetime('now')),
  UNIQUE(token_date, seq_number),
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE RESTRICT,
  FOREIGN KEY (doctor_id)  REFERENCES doctors(id)  ON DELETE SET NULL,
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_tokens_date_seq    ON tokens(token_date, seq_number);
CREATE INDEX IF NOT EXISTS idx_tokens_branch_date ON tokens(branch, token_date, seq_number);
CREATE INDEX IF NOT EXISTS idx_tokens_date_status ON tokens(token_date, status);
CREATE INDEX IF NOT EXISTS idx_tokens_phone       ON tokens(patient_phone, token_date DESC);

CREATE TABLE IF NOT EXISTS webhook_events (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  event_type   TEXT NOT NULL,
  token_code   TEXT DEFAULT '',
  target_url   TEXT DEFAULT '',
  payload_json TEXT NOT NULL,
  http_status  INTEGER DEFAULT 0,
  created_at   TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_webhooks_recent ON webhook_events(id DESC);

-- Initial Seed Data
INSERT INTO doctors (name, role_title, qualifications, bio, branch, image_url, active, sort_order) VALUES
  ('Dr. Saad Naveed', 'Lead Dentist & Implantologist', 'BDS, MCPS, C.Implants', '15+ years experience in painless implants, root canals, and restorative care at DHA Phase 5 and Model Town.', 'Both', '/images/dr-saad.jpg', 1, 1),
  ('Dr. Ramsha', 'Orthodontist & Cosmetic Dentist', 'MCPS (R) Orthodontist', 'Specializing in clear aligners, braces, pediatric and cosmetic smile design.', 'Both', '/images/dr-ramsha.jpg', 1, 2);

INSERT INTO services (name, category, watermark_text, accent_bg, description, duration_min, price_pkr, image_url, active, sort_order) VALUES
  ('Root Canal & Fillings', 'General Dentistry', 'ROOT CANAL', 'radial-gradient(circle at 65% 45%, #235861 0%, #0E2A2F 68%)', 'Precision painless cleaning and shade-matched composite restorations that save your natural tooth.', 45, 12000, '/images/root-canal.jpg', 1, 1),
  ('Dental Implants & Oral Surgery', 'Surgical Procedure', 'IMPLANTS', 'radial-gradient(circle at 65% 45%, #37474F 0%, #131F24 68%)', 'Permanent biocompatible titanium fixtures and lifelike porcelain crowns placed by Dr. Saad Naveed.', 60, 85000, '/images/implants.jpg', 1, 2),
  ('Cosmetic Veneers & Whitening', 'Cosmetic Dentistry', 'VENEERS', 'radial-gradient(circle at 65% 45%, #6A5236 0%, #241B12 70%)', 'Ultra-thin porcelain veneers and sensitivity-free teeth whitening matched to your natural shade.', 45, 25000, '/images/veneers.jpg', 1, 3),
  ('Orthodontics & Clear Aligners', 'Orthodontics', 'ALIGNERS', 'radial-gradient(circle at 65% 45%, #274463 0%, #0F1D2B 70%)', 'Discreet clear aligners and comfortable modern braces for teens and adults.', 30, 15000, '/images/step-plan.jpg', 1, 4);
