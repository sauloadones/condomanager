CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
 password TEXT NOT NULL, role TEXT NOT NULL, unit TEXT DEFAULT '', phone TEXT DEFAULT '', weekly INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS login_attempts (address TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS areas (id INTEGER PRIMARY KEY, name TEXT NOT NULL, capacity INTEGER, rules TEXT);
CREATE TABLE IF NOT EXISTS reservations (
 id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id), area_id INTEGER REFERENCES areas(id),
 date TEXT NOT NULL, slot TEXT NOT NULL, status TEXT DEFAULT 'Confirmada'
);
CREATE UNIQUE INDEX IF NOT EXISTS exclusive_slot ON reservations(area_id,date,slot) WHERE status='Confirmada';
CREATE TABLE IF NOT EXISTS occurrences (
 id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id), title TEXT, description TEXT,
 location TEXT, category TEXT, priority TEXT, status TEXT DEFAULT 'Em aberto', created_at TEXT
);
CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, occurrence_id INTEGER REFERENCES occurrences(id), user_id INTEGER REFERENCES users(id), content TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS photos (id INTEGER PRIMARY KEY, occurrence_id INTEGER REFERENCES occurrences(id), data BLOB);
CREATE TABLE IF NOT EXISTS announcements (id INTEGER PRIMARY KEY, title TEXT, content TEXT, kind TEXT, options TEXT DEFAULT '[]', created_at TEXT);
CREATE TABLE IF NOT EXISTS votes (announcement_id INTEGER REFERENCES announcements(id), user_id INTEGER REFERENCES users(id), option_index INTEGER, PRIMARY KEY(announcement_id,user_id));
CREATE TABLE IF NOT EXISTS resident_details (id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id), kind TEXT, content TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS visitors (
 id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id), name TEXT, document TEXT,
 starts_at TEXT, ends_at TEXT, code TEXT UNIQUE, status TEXT DEFAULT 'Autorizado',
 requires_confirmation INTEGER DEFAULT 1, confirmed INTEGER DEFAULT 0, confirmation_requested INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS gate_events (id INTEGER PRIMARY KEY, visitor_id INTEGER REFERENCES visitors(id), user_id INTEGER REFERENCES users(id), decision TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS visitor_receptions (
 visitor_id INTEGER PRIMARY KEY REFERENCES visitors(id), registered_by INTEGER REFERENCES users(id),
 purpose TEXT NOT NULL, photo BLOB NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS visitor_attendance (
 visitor_id INTEGER PRIMARY KEY REFERENCES visitors(id), entered_at TEXT NOT NULL, exited_at TEXT
);

CREATE TABLE IF NOT EXISTS packages (
 id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), carrier TEXT NOT NULL,
 tracking TEXT DEFAULT '', received_at TEXT NOT NULL, received_by INTEGER REFERENCES users(id),
 notified_at TEXT, pickup_code TEXT NOT NULL, collected_at TEXT, collected_by INTEGER REFERENCES users(id),
 recipient TEXT, photo BLOB
);
CREATE TABLE IF NOT EXISTS charges (
 id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), description TEXT NOT NULL,
 amount_cents INTEGER NOT NULL CHECK(amount_cents > 0), due_date TEXT NOT NULL,
 created_at TEXT NOT NULL, paid_at TEXT, paid_by INTEGER REFERENCES users(id), payment_note TEXT
);
CREATE TABLE IF NOT EXISTS notifications (
 id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL,
 message TEXT NOT NULL, created_at TEXT NOT NULL, read_at TEXT, source_key TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS profile_details (
 user_id INTEGER PRIMARY KEY REFERENCES users(id), management_period TEXT DEFAULT '',
 photo BLOB, photo_version TEXT
);
CREATE TABLE IF NOT EXISTS seed_versions (name TEXT PRIMARY KEY);
