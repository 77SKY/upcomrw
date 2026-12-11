require('./lib/loadEnv')();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const parseJSON = (v, fallback = []) => { try { return typeof v === 'string' ? (JSON.parse(v || 'null') ?? fallback) : (v ?? fallback); } catch { return fallback; } };
const toNum = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
async function getTutorByUserId(userId) { const { rows } = await pool.query('SELECT * FROM tutors WHERE user_id=$1 LIMIT 1', [userId]); return rows[0] || null; }
async function deleteLinkedUserIfOrphaned(client, { userId, email }) {
  const params = [];
  let match;
  if (userId) { params.push(userId); match = `u.id=$${params.length}`; }
  else if (email) { params.push(email); match = `lower(u.email)=lower($${params.length})`; }
  else return;
  await client.query(`DELETE FROM users u WHERE ${match} AND u.role IN ('user','tutor')
    AND NOT EXISTS (SELECT 1 FROM tutors t WHERE t.user_id=u.id)
    AND NOT EXISTS (SELECT 1 FROM learners l WHERE l.user_id=u.id)`, params);
}
async function getOrCreateLearnerForUser(user) { let { rows } = await pool.query('SELECT * FROM learners WHERE user_id=$1 LIMIT 1', [user.id]); if (rows[0]) return rows[0]; const ins = await pool.query('INSERT INTO learners (name,email,phone,grade,subject_interest,status,user_id,goals,timezone) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *', [user.name, user.email, user.phone || '', '', '', 'active', user.id, user.goals || '', user.timezone || 'UTC']); return ins.rows[0]; }
async function getConversationForUser(conversationId, user) {
  const { rows } = await pool.query('SELECT * FROM conversations WHERE id=$1', [conversationId]);
  const conv = rows[0];
  if (!conv) return null;
  if (user.role === 'admin') return conv;
  if (user.role === 'parent') {
    return String(conv.parent_user_id) === String(user.id) ? conv : null;
  }
  if (String(conv.student_user_id) === String(user.id) && !conv.parent_user_id) return conv;
  const tutor = await getTutorByUserId(user.id);
  if (tutor && String(tutor.id) === String(conv.tutor_id)) return conv;
  return null;
}
async function getSupportTutor() {
  const existing = (await pool.query('SELECT * FROM tutors WHERE email=$1 LIMIT 1', ['support@menya.local'])).rows[0];
  if (existing) return existing;
  const { rows } = await pool.query("INSERT INTO tutors (name,email,subject,experience,bio,status) VALUES ($1,$2,$3,0,$4,'inactive') ON CONFLICT (email) DO UPDATE SET name=EXCLUDED.name RETURNING *", ['MENYA Support', 'support@menya.local', 'Support', 'Official MENYA support team']);
  return rows[0];
}
async function learnerLinkedToTutor(learnerUserId, tutorId) {
  const { rows } = await pool.query(`SELECT 1 WHERE
    EXISTS (SELECT 1 FROM tutor_assignments WHERE learner_user_id=$1 AND tutor_id=$2 AND status IN ('pending','negotiating','confirmed'))
    OR EXISTS (SELECT 1 FROM subscriptions WHERE student_user_id=$1 AND tutor_id=$2 AND status='active')
    OR EXISTS (SELECT 1 FROM sessions se JOIN learners l ON se.learner_id=l.id WHERE l.user_id=$1 AND se.tutor_id=$2)
    LIMIT 1`, [learnerUserId, tutorId]);
  return rows.length > 0;
}
async function getTutorRelatedLearners(tutorId) {
  const { rows } = await pool.query(`SELECT DISTINCT l.* FROM learners l
    WHERE l.user_id IS NOT NULL AND l.status='active' AND (
      EXISTS (SELECT 1 FROM sessions s WHERE s.learner_id=l.id AND s.tutor_id=$1)
      OR EXISTS (SELECT 1 FROM subscriptions sub WHERE sub.student_user_id=l.user_id AND sub.tutor_id=$1)
      OR EXISTS (SELECT 1 FROM conversations c WHERE c.student_user_id=l.user_id AND c.tutor_id=$1)
    ) ORDER BY l.name ASC`, [tutorId]);
  return rows;
}
async function hasSessionConflict(tutorId, learnerId, start, durationMin, excludeId = null) {
  const startMs = new Date(start).getTime();
  if (!Number.isFinite(startMs)) return false;
  const endMs = startMs + Math.max(1, Number(durationMin) || 60) * 60000;
  const params = [tutorId, learnerId, new Date(startMs).toISOString(), new Date(endMs).toISOString()];
  let q = `SELECT 1 FROM sessions WHERE status='scheduled' AND (tutor_id=$1 OR learner_id=$2)
    AND session_date < $4::timestamp
    AND session_date + (COALESCE(duration,60) || ' minutes')::interval > $3::timestamp`;
  if (excludeId) { q += ' AND id <> $5'; params.push(excludeId); }
  q += ' LIMIT 1';
  const { rows } = await pool.query(q, params);
  return rows.length > 0;
}
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const crypto = require('crypto');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const extended = require('./extended');
const menya = require('./menya');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'menya-tutoring-secret-key-2026';
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set when NODE_ENV=production');
}

const dbUrl = process.env.DATABASE_URL
  ? process.env.DATABASE_URL.replace(/&?channel_binding=require&?/g, '').replace(/\?$/, '')
  : undefined;

const dbUrlIsLocal = dbUrl ? /@(localhost|127\.0\.0\.1)[:/]/.test(dbUrl) : false;
const poolConfig = dbUrl
  ? { connectionString: dbUrl, ssl: dbUrlIsLocal ? false : { rejectUnauthorized: false } }
  : {
      host: process.env.POSTGRES_HOST || process.env.DB_HOST || 'localhost',
      user: process.env.POSTGRES_USER || process.env.DB_USER || 'root',
      password: process.env.POSTGRES_PASSWORD ?? process.env.DB_PASSWORD ?? '',
      database: process.env.POSTGRES_DB || process.env.DB_NAME || 'tutoring_db',
      port: Number(process.env.POSTGRES_PORT || process.env.DB_PORT || 5432),
      ssl: false
    };

const pool = new Pool(poolConfig);

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

const normalizeUrl = (s) => {
  let v = String(s || '').trim().replace(/\/$/, '');
  if (!v) return '';
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
  return v;
};
const configuredOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map(normalizeUrl)
  .filter(Boolean);
const devOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];

app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    const clean = origin.replace(/\/$/, '');
    if (configuredOrigins.includes(clean)) return callback(null, true);
    if (process.env.NODE_ENV !== 'production' && devOrigins.includes(clean)) return callback(null, true);
    if (!configuredOrigins.length && process.env.NODE_ENV !== 'production') return callback(null, true);
    return callback(null, false);
  },
  credentials: true
}));
app.use(express.json({ limit: '1mb', verify: (req, res, buf) => { req.rawBody = buf.toString(); } }));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 40, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts. Please try again later.' } });
const messageLimiter = rateLimit({ windowMs: 60 * 1000, max: 90, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many messages. Please slow down.' } });
app.use(['/api/auth/login', '/api/auth/register', '/api/auth/forgot-password', '/api/auth/reset-password'], authLimiter);

const APP_URL = normalizeUrl((process.env.APP_URL || process.env.FRONTEND_URL || 'http://127.0.0.1:5173').split(',')[0]) || 'http://127.0.0.1:5173';
const resendApiKey = process.env.RESEND_API_KEY;
const resendConfigured = Boolean(resendApiKey);
const MAIL_FROM = process.env.MAIL_FROM || 'MENYA <onboarding@resend.dev>';

async function sendMail(to, subject, text) {
  if (!resendConfigured) {
    console.log(`[mail:dev] to=${to} | ${subject}\n${text}`);
    return false;
  }
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: MAIL_FROM, to: [to], subject, text })
    });
    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      console.error('Email send failed (Resend):', resp.status, detail);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Email send failed (Resend):', err.message);
    return false;
  }
}

function randomToken() { return crypto.randomBytes(32).toString('hex'); }
function hashToken(token) { return crypto.createHash('sha256').update(String(token)).digest('hex'); }
function isEmail(value) { return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value); }

app.get('/health', (req, res) => res.json({ status: 'ok' }));

async function ensureColumn(table, column, definition) {
  await pool.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${definition}`);
}

async function migrateParentConversations() {
  await pool.query(`
    INSERT INTO conversations (student_user_id, tutor_id, parent_user_id, last_message_at, created_at)
    SELECT c.student_user_id, c.tutor_id, m.sender_user_id, MAX(m.created_at), MIN(m.created_at)
    FROM messages m
    JOIN conversations c ON c.id = m.conversation_id
    JOIN users u ON u.id = m.sender_user_id
    WHERE u.role = 'parent' AND c.parent_user_id IS NULL
    GROUP BY c.student_user_id, c.tutor_id, m.sender_user_id
    ON CONFLICT (student_user_id, tutor_id, (COALESCE(parent_user_id, 0))) DO NOTHING
  `);
  await pool.query(`
    UPDATE messages m
    SET conversation_id = pc.id
    FROM conversations c, conversations pc, users u
    WHERE m.conversation_id = c.id
      AND c.parent_user_id IS NULL
      AND u.id = m.sender_user_id
      AND u.role = 'parent'
      AND pc.student_user_id = c.student_user_id
      AND pc.tutor_id = c.tutor_id
      AND pc.parent_user_id = m.sender_user_id
  `);
  await pool.query(`UPDATE conversations c SET last_message_at = COALESCE((SELECT MAX(m.created_at) FROM messages m WHERE m.conversation_id = c.id), c.last_message_at)`);
}

async function initDB() {
  await pool.query(`CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY, name VARCHAR(255) NOT NULL, email VARCHAR(255) UNIQUE NOT NULL, password VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'user' CHECK (role IN ('user','admin','tutor')), status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active','inactive')), created_at TIMESTAMP DEFAULT NOW()
  )`);
  for (const [c,d] of [['phone','VARCHAR(50)'],['avatar_url','TEXT'],['timezone',"VARCHAR(100) DEFAULT 'UTC'"],['bio','TEXT'],['goals','TEXT'],['email_verified','BOOLEAN DEFAULT TRUE']]) await ensureColumn('users',c,d);
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@menya.local';
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminPassword) {
    const { rows: existingAdmin } = await pool.query('SELECT id FROM users WHERE email = $1', [adminEmail]);
    if (existingAdmin.length === 0) await pool.query('INSERT INTO users (name,email,password,role,email_verified) VALUES ($1,$2,$3,$4,TRUE)', ['Admin', adminEmail, bcrypt.hashSync(adminPassword,10), 'admin']);
  } else {
    console.warn('ADMIN_PASSWORD not set - skipping default admin creation');
  }
  await pool.query(
    "DELETE FROM users WHERE role='admin' AND LOWER(email) <> $1 AND (LOWER(email) IN ('admin@olivier.com','admin@upcomrw.local') OR LOWER(email) LIKE '%@menya.test')",
    [String(adminEmail).toLowerCase()]
  );


  await pool.query(`CREATE TABLE IF NOT EXISTS reports (id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title VARCHAR(255) NOT NULL, description TEXT NOT NULL, status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending','in_progress','resolved')), created_at TIMESTAMP DEFAULT NOW())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS notifications (id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, target_user_id INT REFERENCES users(id) ON DELETE CASCADE, title VARCHAR(255) NOT NULL, message TEXT NOT NULL, is_read BOOLEAN DEFAULT FALSE, created_at TIMESTAMP DEFAULT NOW())`);
  await ensureColumn('notifications','type',"VARCHAR(50) DEFAULT 'general'");
  await pool.query(`CREATE TABLE IF NOT EXISTS notification_reads (user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, notification_id INT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE, created_at TIMESTAMP DEFAULT NOW(), PRIMARY KEY (user_id,notification_id))`);
  await pool.query(`CREATE TABLE IF NOT EXISTS notification_deletes (user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, notification_id INT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE, created_at TIMESTAMP DEFAULT NOW(), PRIMARY KEY (user_id,notification_id))`);
  await pool.query(`CREATE TABLE IF NOT EXISTS report_replies (id SERIAL PRIMARY KEY, report_id INT NOT NULL REFERENCES reports(id) ON DELETE CASCADE, admin_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, reply TEXT NOT NULL, created_at TIMESTAMP DEFAULT NOW())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS notification_replies (id SERIAL PRIMARY KEY, notification_id INT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE, admin_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, reply TEXT NOT NULL, created_at TIMESTAMP DEFAULT NOW())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS password_resets (id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, token_hash VARCHAR(128) NOT NULL UNIQUE, expires_at TIMESTAMP NOT NULL, used BOOLEAN DEFAULT FALSE, created_at TIMESTAMP DEFAULT NOW())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS email_verifications (id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, token_hash VARCHAR(128) NOT NULL UNIQUE, expires_at TIMESTAMP NOT NULL, used BOOLEAN DEFAULT FALSE, created_at TIMESTAMP DEFAULT NOW())`);
  await ensureColumn('email_verifications', 'used', 'BOOLEAN DEFAULT FALSE');

  await pool.query(`CREATE TABLE IF NOT EXISTS tutors (id SERIAL PRIMARY KEY, name VARCHAR(255) NOT NULL, email VARCHAR(255) UNIQUE NOT NULL, phone VARCHAR(50), subject VARCHAR(255) NOT NULL, experience INT DEFAULT 0, bio TEXT, status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active','inactive')), created_at TIMESTAMP DEFAULT NOW())`);
  await pool.query("ALTER TABLE tutors DROP CONSTRAINT IF EXISTS tutors_status_check");
  await pool.query("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='tutors_status_check_v2') THEN ALTER TABLE tutors ADD CONSTRAINT tutors_status_check_v2 CHECK (status IN ('active','inactive','pending')); END IF; END $$;");
  for (const [c,d] of [['user_id','INT REFERENCES users(id) ON DELETE SET NULL'],['headline','VARCHAR(255)'],['languages',"TEXT DEFAULT '[]'"],['country','VARCHAR(100)'],['hourly_rate','NUMERIC(10,2) DEFAULT 0'],['currency',"VARCHAR(10) DEFAULT 'USD'"],['intro_video_url','TEXT'],['avatar_url','TEXT'],['national_id','VARCHAR(120)'],['degree','VARCHAR(255)'],['specialties',"TEXT DEFAULT '[]'"],['teaching_style','TEXT'],['certifications',"TEXT DEFAULT '[]'"],['availability_notes','TEXT'],['trial_price','NUMERIC(10,2) DEFAULT 0'],['is_verified','BOOLEAN DEFAULT FALSE'],['is_super_tutor','BOOLEAN DEFAULT FALSE'],['rating_avg','NUMERIC(3,2) DEFAULT 0'],['rating_count','INT DEFAULT 0'],['lessons_completed','INT DEFAULT 0']]) await ensureColumn('tutors',c,d);

  await pool.query(`CREATE TABLE IF NOT EXISTS learners (id SERIAL PRIMARY KEY, name VARCHAR(255) NOT NULL, email VARCHAR(255) UNIQUE NOT NULL, phone VARCHAR(50), grade VARCHAR(100), subject_interest VARCHAR(255), status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active','inactive')), created_at TIMESTAMP DEFAULT NOW())`);
  for (const [c,d] of [['user_id','INT REFERENCES users(id) ON DELETE SET NULL'],['goals','TEXT'],['timezone',"VARCHAR(100) DEFAULT 'UTC'"]]) await ensureColumn('learners',c,d);

  await pool.query(`CREATE TABLE IF NOT EXISTS sessions (id SERIAL PRIMARY KEY, tutor_id INT NOT NULL REFERENCES tutors(id) ON DELETE CASCADE, learner_id INT NOT NULL REFERENCES learners(id) ON DELETE CASCADE, session_date TIMESTAMP NOT NULL, duration INT DEFAULT 60, subject VARCHAR(255) NOT NULL, notes TEXT, status VARCHAR(20) DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','cancelled')), created_at TIMESTAMP DEFAULT NOW())`);
  await pool.query("ALTER TABLE sessions DROP CONSTRAINT IF EXISTS sessions_status_check");
  await pool.query("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='sessions_status_check_v2') THEN ALTER TABLE sessions ADD CONSTRAINT sessions_status_check_v2 CHECK (status IN ('scheduled','completed','cancelled','rescheduled','no_show')); END IF; END $$;");
  for (const [c,d] of [['student_user_id','INT REFERENCES users(id) ON DELETE SET NULL'],['tutor_user_id','INT REFERENCES users(id) ON DELETE SET NULL'],['subscription_id','INT'],['session_type',"VARCHAR(20) DEFAULT 'regular'"],['price','NUMERIC(10,2) DEFAULT 0'],['meeting_link','TEXT'],['classroom_notes','TEXT'],['homework','TEXT'],['cancel_reason','TEXT'],['rescheduled_from','INT REFERENCES sessions(id) ON DELETE SET NULL']]) await ensureColumn('sessions',c,d);

  await pool.query(`CREATE TABLE IF NOT EXISTS tutor_availability (id SERIAL PRIMARY KEY, tutor_id INT NOT NULL REFERENCES tutors(id) ON DELETE CASCADE, day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), start_time TIME NOT NULL, end_time TIME NOT NULL, timezone VARCHAR(100) DEFAULT 'UTC', is_active BOOLEAN DEFAULT TRUE, created_at TIMESTAMP DEFAULT NOW())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS tutor_time_off (id SERIAL PRIMARY KEY, tutor_id INT NOT NULL REFERENCES tutors(id) ON DELETE CASCADE, start_at TIMESTAMP NOT NULL, end_at TIMESTAMP NOT NULL, reason TEXT, created_at TIMESTAMP DEFAULT NOW())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS subscriptions (id SERIAL PRIMARY KEY, student_user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, tutor_id INT NOT NULL REFERENCES tutors(id) ON DELETE CASCADE, plan_name VARCHAR(100) DEFAULT 'Custom', lessons_per_cycle INT NOT NULL DEFAULT 4, lesson_duration INT NOT NULL DEFAULT 50, cycle_days INT NOT NULL DEFAULT 28, price_per_lesson NUMERIC(10,2) NOT NULL DEFAULT 0, currency VARCHAR(10) DEFAULT 'USD', status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active','paused','cancelled','expired')), start_date TIMESTAMP DEFAULT NOW(), next_renewal_at TIMESTAMP, pause_until TIMESTAMP, lessons_remaining NUMERIC(10,2) DEFAULT 0, created_at TIMESTAMP DEFAULT NOW(), updated_at TIMESTAMP DEFAULT NOW())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS payments (id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, subscription_id INT REFERENCES subscriptions(id) ON DELETE SET NULL, session_id INT REFERENCES sessions(id) ON DELETE SET NULL, amount NUMERIC(10,2) NOT NULL, currency VARCHAR(10) DEFAULT 'USD', status VARCHAR(20) DEFAULT 'paid' CHECK (status IN ('pending','paid','failed','refunded')), provider VARCHAR(50) DEFAULT 'manual', reference VARCHAR(255), created_at TIMESTAMP DEFAULT NOW())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS tutor_reviews (id SERIAL PRIMARY KEY, tutor_id INT NOT NULL REFERENCES tutors(id) ON DELETE CASCADE, student_user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, session_id INT REFERENCES sessions(id) ON DELETE SET NULL, rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5), comment TEXT, created_at TIMESTAMP DEFAULT NOW(), UNIQUE (student_user_id, session_id))`);
  await pool.query(`CREATE TABLE IF NOT EXISTS favorite_tutors (user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, tutor_id INT NOT NULL REFERENCES tutors(id) ON DELETE CASCADE, created_at TIMESTAMP DEFAULT NOW(), PRIMARY KEY (user_id,tutor_id))`);
  await pool.query(`CREATE TABLE IF NOT EXISTS conversations (id SERIAL PRIMARY KEY, student_user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, tutor_id INT NOT NULL REFERENCES tutors(id) ON DELETE CASCADE, parent_user_id INT REFERENCES users(id) ON DELETE CASCADE, last_message_at TIMESTAMP DEFAULT NOW(), created_at TIMESTAMP DEFAULT NOW())`);
  await ensureColumn('conversations', 'parent_user_id', 'INT REFERENCES users(id) ON DELETE CASCADE');
  await pool.query('ALTER TABLE conversations DROP CONSTRAINT IF EXISTS conversations_student_user_id_tutor_id_key');
  await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_participants ON conversations (student_user_id, tutor_id, COALESCE(parent_user_id, 0))');

  await pool.query(`CREATE TABLE IF NOT EXISTS messages (id SERIAL PRIMARY KEY, conversation_id INT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, sender_user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, body TEXT NOT NULL, is_read BOOLEAN DEFAULT FALSE, created_at TIMESTAMP DEFAULT NOW())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS conversation_reads (conversation_id INT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, last_read_at TIMESTAMP DEFAULT NOW(), PRIMARY KEY (conversation_id,user_id))`);
  await pool.query(`CREATE TABLE IF NOT EXISTS lesson_notes (id SERIAL PRIMARY KEY, session_id INT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, tutor_id INT NOT NULL REFERENCES tutors(id) ON DELETE CASCADE, student_user_id INT REFERENCES users(id) ON DELETE SET NULL, summary TEXT, homework TEXT, objectives TEXT, vocabulary TEXT, grammar TEXT, created_at TIMESTAMP DEFAULT NOW(), updated_at TIMESTAMP DEFAULT NOW(), UNIQUE (session_id))`);
  await pool.query(`CREATE TABLE IF NOT EXISTS lesson_insights (id SERIAL PRIMARY KEY, session_id INT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, tutor_talk_pct INT DEFAULT 50, student_talk_pct INT DEFAULT 50, key_vocabulary TEXT DEFAULT '[]', feedback TEXT, created_at TIMESTAMP DEFAULT NOW(), UNIQUE (session_id))`);
  await pool.query(`CREATE TABLE IF NOT EXISTS flashcards (id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, tutor_id INT REFERENCES tutors(id) ON DELETE SET NULL, term VARCHAR(255) NOT NULL, definition TEXT NOT NULL, example TEXT, mastery INT DEFAULT 0, next_review_at TIMESTAMP DEFAULT NOW(), created_at TIMESTAMP DEFAULT NOW())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS tutor_applications (id SERIAL PRIMARY KEY, user_id INT REFERENCES users(id) ON DELETE SET NULL, name VARCHAR(255) NOT NULL, email VARCHAR(255) NOT NULL, subject VARCHAR(255) NOT NULL, experience INT DEFAULT 0, bio TEXT, status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')), created_at TIMESTAMP DEFAULT NOW())`);

  await pool.query('CREATE INDEX IF NOT EXISTS idx_sessions_date ON sessions(session_date)');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_sessions_tutor ON sessions(tutor_id)');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at)');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_subscriptions_student ON subscriptions(student_user_id, status)');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_messages_unread ON messages(conversation_id, is_read)');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets(user_id)');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_email_verifications_user ON email_verifications(user_id)');
  await extended.initExtendedSchema(pool);
  await migrateParentConversations();
  await pool.query("UPDATE notifications SET type='admin' WHERE (type IS NULL OR type='general') AND user_id IN (SELECT id FROM users WHERE role='admin')");
  console.log('PostgreSQL connected');
}

async function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access denied' });
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(403).json({ error: 'Invalid token' });
  }
  try {
    const { rows } = await pool.query('SELECT id, name, email, role, status FROM users WHERE id = $1', [payload.id]);
    const user = rows[0];
    if (!user) return res.status(401).json({ error: 'Access denied' });
    if (user.status === 'inactive') {
      return res.status(403).json({ error: 'Your account has been deactivated. Please contact support for assistance.', deactivated: true, contact: { phone: '0790647563', email: 'menya@gmail.com' } });
    }
    req.user = { ...payload, ...user };
    next();
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Server error' });
  }
}

async function checkUserActive(req, res, next) {
  try {
    const { rows } = await pool.query('SELECT status FROM users WHERE id = $1', [req.user.id]);
    const user = rows[0];
    if (!user || user.status === 'inactive') {
      return res.status(403).json({ error: 'Your account has been deactivated. Please contact support for assistance.', deactivated: true, contact: { phone: '0790647563', email: 'menya@gmail.com' } });
    }
    next();
  } catch {
    next();
  }
}

function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  next();
}

const SUPER_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@menya.local').toLowerCase();
function isSuperAdmin(user) {
  return !!user && user.role === 'admin' && String(user.email || '').toLowerCase() === SUPER_ADMIN_EMAIL;
}
function superAdminOnly(req, res, next) {
  if (!isSuperAdmin(req.user)) return res.status(403).json({ error: 'Only the primary administrator can perform this action' });
  next();
}

function tutorOrAdminOnly(req, res, next) {
  if (req.user.role !== 'admin' && req.user.role !== 'tutor') return res.status(403).json({ error: 'Tutor or admin access required' });
  next();
}

// ── Auth Routes ──────────────────────────────────

app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, role, phone, timezone, bio, goals, subject, headline, national_id, degree, avatar_url, photo, level, grade } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'All fields are required' });
    if (!isEmail(email)) return res.status(400).json({ error: 'Please provide a valid email address' });
    if (String(password).length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    const userRole = role === 'tutor' ? 'tutor' : role === 'parent' ? 'parent' : 'user';
    const { rows: existing } = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.length > 0) return res.status(400).json({ error: 'Email already registered' });
    const hashed = bcrypt.hashSync(password, 10);
    const normLevel = ['primary', 'secondary'].includes(String(level || '').toLowerCase())
      ? String(level).toLowerCase().replace(/^./, (c) => c.toUpperCase())
      : null;
    const { rows: result } = await pool.query(
      'INSERT INTO users (name, email, password, role, phone, timezone, bio, goals, email_verified, level) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,FALSE,$9) RETURNING id',
      [name, email, hashed, userRole, phone || '', timezone || 'UTC', bio || '', goals || '', normLevel]
    );
    if (userRole === 'tutor') {
      await pool.query(
        `INSERT INTO tutors (name,email,phone,subject,experience,bio,user_id,status,headline,national_id,degree,avatar_url)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (email) DO UPDATE SET
           user_id=EXCLUDED.user_id,
           status=EXCLUDED.status,
           phone=COALESCE(NULLIF(EXCLUDED.phone,''),tutors.phone),
           subject=COALESCE(NULLIF(EXCLUDED.subject,''),tutors.subject),
           experience=EXCLUDED.experience,
           bio=COALESCE(NULLIF(EXCLUDED.bio,''),tutors.bio),
           headline=COALESCE(NULLIF(EXCLUDED.headline,''),tutors.headline),
           national_id=COALESCE(NULLIF(EXCLUDED.national_id,''),tutors.national_id),
           degree=COALESCE(NULLIF(EXCLUDED.degree,''),tutors.degree),
           avatar_url=COALESCE(NULLIF(EXCLUDED.avatar_url,''),tutors.avatar_url)`,
        [name, email, phone || '', subject || 'General', 0, bio || '', result[0].id, 'active', headline || '', national_id || '', degree || '', avatar_url || photo || '']
      );
    } else if (userRole === 'user') {
      await pool.query("INSERT INTO learners (name,email,phone,grade,subject_interest,status,user_id,goals,timezone) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (email) DO UPDATE SET user_id=EXCLUDED.user_id, grade=COALESCE(NULLIF(EXCLUDED.grade,''),learners.grade)", [name, email, phone || '', grade || '', '', 'active', result[0].id, goals || '', timezone || 'UTC']);
    }
    let devVerifyUrl;
    let verificationSent = false;
    try {
      const verifyToken = randomToken();
      await pool.query("INSERT INTO email_verifications (user_id, token_hash, expires_at) VALUES ($1,$2,NOW() + INTERVAL '24 hours')", [result[0].id, hashToken(verifyToken)]);
      const verifyUrl = `${APP_URL}/verify-email?token=${verifyToken}`;
      const sent = await sendMail(email, 'Verify your MENYA email', `Welcome to MENYA!\n\nPlease verify your email by opening this link:\n${verifyUrl}\n\nThis link expires in 24 hours.`);
      verificationSent = sent;
      res.set('X-Verification-Sent', sent ? 'true' : 'false');
      if (!sent && process.env.NODE_ENV !== 'production') devVerifyUrl = verifyUrl;
    } catch (verifyErr) {
      console.error('Verification setup failed:', verifyErr.message);
    }
    const token = jwt.sign({ id: result[0].id, name, email, role: userRole }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: result[0].id, name, email, role: userRole, email_verified: false, phone: phone || '', timezone: timezone || 'UTC', level: normLevel }, verificationSent, ...(devVerifyUrl ? { devVerifyUrl } : {}) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'All fields are required' });

    const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    if (rows.length === 0) return res.status(400).json({ error: 'Invalid credentials' });

    const user = rows[0];
    if (!bcrypt.compareSync(password, user.password)) return res.status(400).json({ error: 'Invalid credentials' });

    if (user.status === 'inactive') {
      return res.status(403).json({ error: 'Your account has been deactivated. Please contact support for assistance.', deactivated: true, contact: { phone: '0790647563', email: 'menya@gmail.com' } });
    }

    const token = jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, email_verified: user.email_verified, level: user.level || null } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/auth/me', authenticateToken, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT id, name, email, role, status, email_verified, phone, timezone, created_at FROM users WHERE id = $1', [req.user.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'User not found' });
    if (rows[0].status === 'inactive') {
      return res.status(403).json({ error: 'Your account has been deactivated. Please contact support for assistance.', deactivated: true, contact: { phone: '0790647563', email: 'menya@gmail.com' } });
    }
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/auth/password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) return res.status(400).json({ error: 'Both fields are required' });
    if (newPassword.length < 6) return res.status(400).json({ error: 'New password must be at least 6 characters' });

    const { rows } = await pool.query('SELECT password FROM users WHERE id = $1', [req.user.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'User not found' });

    if (!bcrypt.compareSync(currentPassword, rows[0].password)) return res.status(400).json({ error: 'Current password is incorrect' });

    const hashed = bcrypt.hashSync(newPassword, 10);
    await pool.query('UPDATE users SET password = $1 WHERE id = $2', [hashed, req.user.id]);
    res.json({ success: true, message: 'Password updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/auth/verify-email', async (req, res) => {
  try {
    const token = String(req.body.token || '').trim();
    if (!token) return res.status(400).json({ error: 'Verification token is required' });
    const { rows } = await pool.query("SELECT * FROM email_verifications WHERE token_hash=$1 AND expires_at > NOW() ORDER BY created_at DESC LIMIT 1", [hashToken(token)]);
    const record = rows[0];
    if (!record) return res.status(400).json({ error: 'This verification link is invalid or has expired' });
    await pool.query('UPDATE users SET email_verified=TRUE WHERE id=$1', [record.user_id]);
    await pool.query('UPDATE email_verifications SET used=TRUE WHERE id=$1', [record.id]);
    const { rows: users } = await pool.query('SELECT id, name, email, role, status, email_verified, phone, timezone FROM users WHERE id=$1', [record.user_id]);
    const user = users[0];
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.status === 'inactive') return res.json({ success: true });
    const sessionToken = jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    res.json({
      success: true,
      token: sessionToken,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, email_verified: user.email_verified, phone: user.phone, timezone: user.timezone }
    });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});

app.post('/api/auth/resend-verification', authenticateToken, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT email, email_verified FROM users WHERE id=$1', [req.user.id]);
    const user = rows[0];
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.email_verified) return res.json({ success: true, alreadyVerified: true });
    const verifyToken = randomToken();
    await pool.query('DELETE FROM email_verifications WHERE user_id=$1', [req.user.id]);
    await pool.query("INSERT INTO email_verifications (user_id, token_hash, expires_at) VALUES ($1,$2,NOW() + INTERVAL '24 hours')", [req.user.id, hashToken(verifyToken)]);
    const verifyUrl = `${APP_URL}/verify-email?token=${verifyToken}`;
    const sent = await sendMail(user.email, 'Verify your MENYA email', `Please verify your email by opening this link:\n${verifyUrl}\n\nThis link expires in 24 hours.`);
    res.json({ success: true, sent, ...(sent || process.env.NODE_ENV === 'production' ? {} : { devVerifyUrl: verifyUrl }) });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});

app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!isEmail(email)) return res.status(400).json({ error: 'Please provide a valid email address' });
    const { rows } = await pool.query('SELECT id, email FROM users WHERE LOWER(email)=$1', [email]);
    const user = rows[0];
    let devResetUrl;
    if (user) {
      const resetToken = randomToken();
      await pool.query('DELETE FROM password_resets WHERE user_id=$1', [user.id]);
      await pool.query("INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1,$2,NOW() + INTERVAL '1 hour')", [user.id, hashToken(resetToken)]);
      const resetUrl = `${APP_URL}/reset-password?token=${resetToken}`;
      const sent = await sendMail(user.email, 'Reset your MENYA password', `We received a request to reset your password.\n\nReset it here:\n${resetUrl}\n\nThis link expires in 1 hour. If you did not request this, you can ignore this email.`);
      if (!sent && process.env.NODE_ENV !== 'production') devResetUrl = resetUrl;
    }
    res.json({ success: true, message: 'If an account with that email exists, a reset link has been sent.', ...(devResetUrl ? { devResetUrl } : {}) });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});

app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const token = String(req.body.token || '').trim();
    const password = String(req.body.password || '');
    if (!token) return res.status(400).json({ error: 'Reset token is required' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    const { rows } = await pool.query('SELECT * FROM password_resets WHERE token_hash=$1 AND used=FALSE AND expires_at > NOW() ORDER BY created_at DESC LIMIT 1', [hashToken(token)]);
    const record = rows[0];
    if (!record) return res.status(400).json({ error: 'This reset link is invalid or has expired' });
    const hashed = bcrypt.hashSync(password, 10);
    await pool.query('UPDATE users SET password=$1 WHERE id=$2', [hashed, record.user_id]);
    await pool.query('UPDATE password_resets SET used=TRUE WHERE id=$1', [record.id]);
    await pool.query('DELETE FROM password_resets WHERE user_id=$1 AND id<>$2', [record.user_id, record.id]);
    res.json({ success: true, message: 'Password reset successfully. You can now sign in.' });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});

// ── Reports ──────────────────────────────────────

app.post('/api/reports', authenticateToken, async (req, res) => {
  try {
    const { title, description } = req.body;
    if (!title || !description) return res.status(400).json({ error: 'Title and description are required' });

    const { rows } = await pool.query(
      'INSERT INTO reports (user_id, title, description) VALUES ($1, $2, $3) RETURNING id, status',
      [req.user.id, title, description]
    );
    res.json({ id: rows[0].id, title, description, status: rows[0].status });
  } catch (err) {
    console.error('Create report error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/reports', authenticateToken, async (req, res) => {
  try {
    let reports;
    if (req.user.role === 'admin') {
      const { rows } = await pool.query(`
        SELECT r.*, u.name AS user_name, u.email AS user_email, u.role AS user_role
        FROM reports r JOIN users u ON r.user_id = u.id
        ORDER BY r.created_at DESC
      `);
      reports = rows;
    } else {
      const { rows } = await pool.query('SELECT * FROM reports WHERE user_id = $1 ORDER BY created_at DESC', [req.user.id]);
      reports = rows;
    }

    for (const r of reports) {
      const { rows: replies } = await pool.query(`
        SELECT rr.*, u.name AS admin_name
        FROM report_replies rr JOIN users u ON rr.admin_id = u.id
        WHERE rr.report_id = $1 ORDER BY rr.created_at ASC
      `, [r.id]);
      r.replies = replies;
    }

    res.json(reports);
  } catch (err) {
    console.error('Get reports error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/reports/:id/reply', authenticateToken, adminOnly, async (req, res) => {
  try {
    const { reply } = req.body;
    if (!reply) return res.status(400).json({ error: 'Reply is required' });

    const { rows: report } = await pool.query('SELECT id, user_id, title FROM reports WHERE id = $1', [req.params.id]);
    if (report.length === 0) return res.status(404).json({ error: 'Report not found' });

    const { rows: result } = await pool.query(
      'INSERT INTO report_replies (report_id, admin_id, reply) VALUES ($1, $2, $3) RETURNING id',
      [req.params.id, req.user.id, reply]
    );

    await pool.query(
      'INSERT INTO notifications (user_id, target_user_id, title, message, type) VALUES ($1, $2, $3, $4, $5)',
      [req.user.id, report[0].user_id, `Reply on your report: ${report[0].title}`, reply, 'security']
    );

    res.json({ id: result[0].id, reply, admin_name: req.user.name });
  } catch (err) {
    console.error('Report reply error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.route('/api/reports/:id')
  .put(authenticateToken, adminOnly, async (req, res) => {
    try {
      const { status } = req.body;
      if (!['pending', 'in_progress', 'resolved'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
      await pool.query('UPDATE reports SET status = $1 WHERE id = $2', [status, req.params.id]);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: 'Server error' });
    }
  })
  .delete(authenticateToken, async (req, res) => {
    try {
      const { rows } = await pool.query('SELECT user_id FROM reports WHERE id = $1', [req.params.id]);
      if (rows.length === 0) return res.status(404).json({ error: 'Report not found' });
      const isOwner = String(rows[0].user_id) === String(req.user.id);
      if (!isOwner && !isSuperAdmin(req.user)) return res.status(403).json({ error: 'Not authorized' });
      await pool.query('DELETE FROM reports WHERE id = $1', [req.params.id]);
      res.json({ success: true });
    } catch (err) {
      console.error('Delete report error:', err);
      res.status(500).json({ error: err.message || 'Server error' });
    }
  });

// ── Notifications ────────────────────────────────

app.post('/api/notifications', authenticateToken, adminOnly, async (req, res) => {
  try {
    const { title, message, target_user_id } = req.body;
    if (!title || !message) return res.status(400).json({ error: 'Title and message are required' });
    const type = req.body.type === 'security' ? 'security' : 'admin';
    let targetId = null;
    if (target_user_id) {
      const target = await pool.query('SELECT id FROM users WHERE id=$1', [target_user_id]);
      if (target.rows.length === 0) return res.status(404).json({ error: 'Recipient not found' });
      targetId = target.rows[0].id;
    }

    const { rows } = await pool.query(
      'INSERT INTO notifications (user_id, title, message, target_user_id, type) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [req.user.id, title, message, targetId, type]
    );
    res.json({ id: rows[0].id, title, message, target_user_id: targetId, type, is_read: false });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/notifications', authenticateToken, async (req, res) => {
  try {
    let notifications;
    if (req.user.role === 'admin') {
      const { rows } = await pool.query(`
        SELECT n.id, n.user_id, n.target_user_id, n.title, n.message, n.type, n.created_at,
          CASE WHEN nr.user_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_read,
          u.name AS user_name, u.email AS user_email, u.role AS user_role,
          CASE WHEN n.target_user_id IS NULL THEN 'broadcast' ELSE 'targeted' END AS notif_type,
          (SELECT COUNT(*) FROM notification_reads WHERE notification_id = n.id) AS read_count
        FROM notifications n
        JOIN users u ON n.user_id = u.id
        LEFT JOIN notification_reads nr ON nr.notification_id = n.id AND nr.user_id = $1
        WHERE NOT EXISTS (SELECT 1 FROM notification_deletes nd WHERE nd.notification_id = n.id AND nd.user_id = $1)
        ORDER BY n.created_at DESC
      `, [req.user.id]);
      notifications = rows;
    } else {
      const { rows } = await pool.query(`
        SELECT n.*, u.name AS user_name,
          CASE WHEN nr.user_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_read
        FROM notifications n
        JOIN users u ON n.user_id = u.id
        LEFT JOIN notification_reads nr ON nr.notification_id = n.id AND nr.user_id = $1
        WHERE u.role = 'admin'
          AND (n.type IN ('admin', 'security') OR n.type IS NULL OR n.type = 'general')
          AND (
            (n.target_user_id IS NULL)
            OR (n.target_user_id = $1)
            OR (n.user_id = $1)
          )
          AND NOT EXISTS (SELECT 1 FROM notification_deletes nd WHERE nd.notification_id = n.id AND nd.user_id = $1)
        ORDER BY n.created_at DESC
      `, [req.user.id]);
      notifications = rows;
    }

    for (const n of notifications) {
      const { rows: replies } = await pool.query(`
        SELECT nr.*, u.name AS admin_name
        FROM notification_replies nr JOIN users u ON nr.admin_id = u.id
        WHERE nr.notification_id = $1 ORDER BY nr.created_at ASC
      `, [n.id]);
      n.replies = replies;
    }

    res.json(notifications);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/notifications/:id/read', authenticateToken, async (req, res) => {
  try {
    const { rows: notifs } = await pool.query('SELECT user_id, target_user_id FROM notifications WHERE id = $1', [req.params.id]);
    if (notifs.length === 0) return res.status(404).json({ error: 'Notification not found' });
    const n = notifs[0];
    const isCreator = String(n.user_id) === String(req.user.id);
    const isTarget = n.target_user_id !== null && String(n.target_user_id) === String(req.user.id);
    const isBroadcast = n.target_user_id === null;
    if (req.user.role !== 'admin' && !isCreator && !isTarget && !isBroadcast) return res.status(403).json({ error: 'Not authorized' });

    await pool.query('INSERT INTO notification_reads (user_id, notification_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [req.user.id, req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/notifications/unread-count', authenticateToken, async (req, res) => {
  try {
    let unreadNotifications = 0;
    let pendingReports = 0;

    if (req.user.role === 'admin') {
      const { rows } = await pool.query("SELECT COUNT(*) AS count FROM reports WHERE status != 'resolved'");
      pendingReports = parseInt(rows[0].count);
    } else {
      const { rows: unr } = await pool.query(`
        SELECT COUNT(*) AS count FROM notifications n
        JOIN users u ON n.user_id = u.id
        LEFT JOIN notification_reads nr ON nr.notification_id = n.id AND nr.user_id = $1
        WHERE u.role = 'admin'
          AND (n.type IN ('admin', 'security') OR n.type IS NULL OR n.type = 'general')
          AND (n.target_user_id IS NULL OR n.target_user_id = $1 OR n.user_id = $1)
          AND nr.user_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM notification_deletes nd WHERE nd.notification_id = n.id AND nd.user_id = $1)
      `, [req.user.id]);
      unreadNotifications = parseInt(unr[0].count);

      const { rows: pr } = await pool.query("SELECT COUNT(*) AS count FROM reports WHERE user_id = $1 AND status != 'resolved'", [req.user.id]);
      pendingReports = parseInt(pr[0].count);
    }

    const messageFilter = req.user.role === 'admin'
      ? 'TRUE'
      : req.user.role === 'parent'
        ? 'c.parent_user_id=$1'
        : req.user.role === 'tutor'
          ? 'EXISTS (SELECT 1 FROM tutors t WHERE t.id=c.tutor_id AND t.user_id=$1)'
          : '(c.student_user_id=$1 AND c.parent_user_id IS NULL)';
    const { rows: um } = await pool.query(`SELECT COUNT(*) AS count FROM messages m
      JOIN conversations c ON m.conversation_id=c.id
      LEFT JOIN conversation_reads cr ON cr.conversation_id=c.id AND cr.user_id=$1
      WHERE m.sender_user_id<>$1
      AND (cr.last_read_at IS NULL OR m.created_at > cr.last_read_at)
      AND ${messageFilter}`, [req.user.id]);
    const unreadMessages = parseInt(um[0].count);

    res.json({ unreadNotifications, pendingReports, unreadMessages });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/notifications/:id/reply', authenticateToken, adminOnly, async (req, res) => {
  try {
    const { reply } = req.body;
    if (!reply) return res.status(400).json({ error: 'Reply is required' });

    const { rows } = await pool.query(
      'INSERT INTO notification_replies (notification_id, admin_id, reply) VALUES ($1, $2, $3) RETURNING id',
      [req.params.id, req.user.id, reply]
    );
    res.json({ id: rows[0].id, reply, admin_name: req.user.name });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.route('/api/notifications/:id')
  .delete(authenticateToken, async (req, res) => {
    try {
      const { rows } = await pool.query('SELECT user_id, target_user_id FROM notifications WHERE id = $1', [req.params.id]);
      if (rows.length === 0) return res.status(404).json({ error: 'Notification not found' });
      const n = rows[0];
      const isCreator = String(n.user_id) === String(req.user.id);
      const isTarget = n.target_user_id !== null && String(n.target_user_id) === String(req.user.id);
      const isBroadcast = n.target_user_id === null;
      if (!isCreator && !isTarget && !isBroadcast && req.user.role !== 'admin') return res.status(403).json({ error: 'Not authorized' });

      if (isSuperAdmin(req.user)) {
        // The primary administrator can retract any notification for everyone.
        await pool.query('DELETE FROM notifications WHERE id = $1', [req.params.id]);
      } else {
        // Everyone else, including other admins, can only hide it from their own view.
        await pool.query('INSERT INTO notification_deletes (user_id, notification_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [req.user.id, req.params.id]);
        await pool.query('INSERT INTO notification_reads (user_id, notification_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [req.user.id, req.params.id]);
      }
      res.json({ success: true });
    } catch (err) {
      console.error('Delete notification error:', err);
      res.status(500).json({ error: err.message || 'Server error' });
    }
  });

// ── Tutors ───────────────────────────────────────

app.get('/api/tutors', authenticateToken, async (req, res) => {
  try {
    let result;
    if (req.user.role === 'admin') {
      result = await pool.query("SELECT * FROM tutors WHERE email <> 'support@menya.local' ORDER BY created_at DESC");
    } else {
      result = await pool.query("SELECT * FROM tutors WHERE status = 'active' AND email <> 'support@menya.local' ORDER BY created_at DESC");
    }
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/tutors', authenticateToken, adminOnly, async (req, res) => {
  try {
    const b=req.body; const { name, email, subject } = b;
    if (!name || !email || !subject) return res.status(400).json({ error: 'Name, email, and subject are required' });
    const { rows: existing } = await pool.query('SELECT id FROM tutors WHERE email = $1', [email]);
    if (existing.length > 0) return res.status(400).json({ error: 'Email already exists' });
    const { rows } = await pool.query(
      `INSERT INTO tutors (name,email,phone,subject,experience,bio,status,headline,languages,country,hourly_rate,currency,trial_price,availability_notes,is_verified,is_super_tutor,national_id,degree,avatar_url) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING *`,
      [name,email,b.phone||'',subject,toNum(b.experience),b.bio||'',b.status||'active',b.headline||'',JSON.stringify(b.languages||[]),b.country||'',toNum(b.hourly_rate),b.currency||'USD',toNum(b.trial_price),b.availability_notes||'',!!b.is_verified,!!b.is_super_tutor,b.national_id||'',b.degree||'',b.avatar_url||b.photo||'']
    );
    res.json(rows[0]);
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});

app.put('/api/tutors/:id', authenticateToken, adminOnly, async (req, res) => {
  try {
    const b=req.body;
    await pool.query(
      `UPDATE tutors SET name=COALESCE($1,name), email=COALESCE($2,email), phone=COALESCE($3,phone), subject=COALESCE($4,subject), experience=COALESCE($5,experience), bio=COALESCE($6,bio), status=COALESCE($7,status), headline=COALESCE($8,headline), languages=COALESCE($9,languages), country=COALESCE($10,country), hourly_rate=COALESCE($11,hourly_rate), currency=COALESCE($12,currency), trial_price=COALESCE($13,trial_price), availability_notes=COALESCE($14,availability_notes), is_verified=COALESCE($15,is_verified), is_super_tutor=COALESCE($16,is_super_tutor), national_id=COALESCE($17,national_id), degree=COALESCE($18,degree), avatar_url=COALESCE($19,avatar_url) WHERE id=$20`,
      [b.name,b.email,b.phone,b.subject,b.experience,b.bio,b.status,b.headline,b.languages?JSON.stringify(b.languages):null,b.country,b.hourly_rate,b.currency,b.trial_price,b.availability_notes,typeof b.is_verified==='boolean'?b.is_verified:null,typeof b.is_super_tutor==='boolean'?b.is_super_tutor:null,b.national_id,b.degree,b.avatar_url,req.params.id]
    );
    res.json({ success: true });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});

app.delete('/api/tutors/:id', authenticateToken, superAdminOnly, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT id, user_id, email FROM tutors WHERE id=$1 FOR UPDATE', [req.params.id]);
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Tutor not found' });
    }
    await client.query('DELETE FROM tutors WHERE id = $1', [req.params.id]);
    await deleteLinkedUserIfOrphaned(client, { userId: rows[0].user_id, email: rows[0].email });
    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch {}
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  } finally { client.release(); }
});

// ── Learners ─────────────────────────────────────

app.get('/api/learners', authenticateToken, async (req, res) => {
  try {
    let result;
    if (req.user.role === 'admin') {
      result = await pool.query('SELECT * FROM learners ORDER BY created_at DESC');
    } else if (req.user.role === 'tutor') {
      const tutor = await getTutorByUserId(req.user.id);
      if (!tutor) return res.json([]);
      return res.json(await getTutorRelatedLearners(tutor.id));
    } else {
      result = await pool.query('SELECT * FROM learners WHERE user_id = $1 ORDER BY created_at DESC', [req.user.id]);
    }
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/learners', authenticateToken, adminOnly, async (req, res) => {
  try {
    const { name, email, phone, grade, subject_interest } = req.body;
    if (!name || !email) return res.status(400).json({ error: 'Name and email are required' });

    const { rows: existing } = await pool.query('SELECT id FROM learners WHERE email = $1', [email]);
    if (existing.length > 0) return res.status(400).json({ error: 'Email already exists' });

    const { rows } = await pool.query(
      'INSERT INTO learners (name, email, phone, grade, subject_interest) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [name, email, phone || '', grade || '', subject_interest || '']
    );
    res.json({ id: rows[0].id, name, email, phone, grade, subject_interest, status: 'active' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/learners/:id', authenticateToken, async (req, res) => {
  try {
    let row;
    if (req.user.role === 'admin') {
      row = (await pool.query('SELECT * FROM learners WHERE id = $1', [req.params.id])).rows[0];
    } else if (req.user.role === 'tutor') {
      const tutor = await getTutorByUserId(req.user.id);
      if (tutor) {
        const related = await getTutorRelatedLearners(tutor.id);
        row = related.find(l => String(l.id) === String(req.params.id));
      }
    } else {
      row = (await pool.query('SELECT * FROM learners WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id])).rows[0];
    }
    if (!row) return res.status(404).json({ error: 'Learner not found' });
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/learners/:id', authenticateToken, adminOnly, async (req, res) => {
  try {
    const { name, email, phone, grade, subject_interest, status } = req.body;
    if (!name || !email) return res.status(400).json({ error: 'Name and email are required' });
    if (status && !['active', 'inactive'].includes(status)) return res.status(400).json({ error: 'Invalid status' });

    await pool.query(
      'UPDATE learners SET name = $1, email = $2, phone = $3, grade = $4, subject_interest = $5, status = COALESCE($6, status) WHERE id = $7',
      [name, email, phone || '', grade || '', subject_interest || '', status || null, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/learners/:id', authenticateToken, superAdminOnly, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT id, user_id, email FROM learners WHERE id=$1 FOR UPDATE', [req.params.id]);
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Learner not found' });
    }
    await client.query('DELETE FROM learners WHERE id = $1', [req.params.id]);
    await deleteLinkedUserIfOrphaned(client, { userId: rows[0].user_id, email: rows[0].email });
    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch {}
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  } finally { client.release(); }
});

// ── Sessions ─────────────────────────────────────

app.get('/api/sessions', authenticateToken, async (req, res) => {
  try {
    let q = `SELECT s.*, t.name AS tutor_name, t.subject AS tutor_subject, l.name AS learner_name, l.grade AS learner_grade
      FROM sessions s JOIN tutors t ON s.tutor_id = t.id JOIN learners l ON s.learner_id = l.id`;
    const params = [];
    if (req.user.role === 'admin') { q += ' ORDER BY s.session_date DESC'; }
    else if (req.user.role === 'tutor') { const tutor = await getTutorByUserId(req.user.id); q += ' WHERE s.tutor_id=$1 OR s.tutor_user_id=$2 ORDER BY s.session_date DESC'; params.push(tutor?.id||0, req.user.id); }
    else { q += ' WHERE s.student_user_id=$1 OR l.user_id=$2 ORDER BY s.session_date DESC'; params.push(req.user.id, req.user.id); }
    const { rows } = await pool.query(q, params); res.json(rows);
  } catch (err) { console.error('Get sessions error:', err); res.status(500).json({ error: 'Server error' }); }
});

app.post('/api/sessions', authenticateToken, async (req, res) => {
  try {
    const { tutor_id, learner_id, session_date, duration, subject, notes, student_user_id, tutor_user_id, subscription_id, session_type, price } = req.body;
    if (!tutor_id || !learner_id || !session_date || !subject) return res.status(400).json({ error: 'tutor_id, learner_id, session_date, and subject are required' });
    let effectiveStudentUserId = student_user_id || null;
    let effectiveTutorUserId = tutor_user_id || null;
    if (req.user.role !== 'admin') {
      const tutor = await getTutorByUserId(req.user.id);
      if (!tutor || String(tutor.id)!==String(tutor_id)) return res.status(403).json({ error: 'Not authorized' });
      const related = await getTutorRelatedLearners(tutor.id);
      const learner = related.find(l => String(l.id) === String(learner_id));
      if (!learner) return res.status(403).json({ error: 'Not authorized for this learner' });
      if (student_user_id && String(student_user_id) !== String(learner.user_id)) return res.status(403).json({ error: 'Not authorized for this learner' });
      effectiveStudentUserId = learner.user_id;
      effectiveTutorUserId = req.user.id;
    }
    if (await hasSessionConflict(tutor_id, learner_id, session_date, duration || 60)) return res.status(409).json({ error: 'This time slot is already booked' });
    const { rows } = await pool.query(
      `INSERT INTO sessions (tutor_id,learner_id,session_date,duration,subject,notes,status,student_user_id,tutor_user_id,subscription_id,session_type,price) VALUES ($1,$2,$3,$4,$5,$6,'scheduled',$7,$8,$9,$10,$11) RETURNING *`,
      [tutor_id, learner_id, session_date, duration||60, subject, notes||'', effectiveStudentUserId, effectiveTutorUserId, subscription_id||null, session_type||'regular', price||0]
    );
    res.json(rows[0]);
  } catch (err) { console.error('Create session error:', err); res.status(500).json({ error: 'Server error' }); }
});

app.put('/api/sessions/:id', authenticateToken, async (req, res) => {
  try {
    const existing = (await pool.query('SELECT * FROM sessions WHERE id=$1',[req.params.id])).rows[0];
    if (!existing) return res.status(404).json({ error: 'Session not found' });
    if (req.user.role !== 'admin') {
      const tutor = await getTutorByUserId(req.user.id);
      const isTutor = tutor && (String(tutor.id)===String(existing.tutor_id) || req.user.id===existing.tutor_user_id);
      const isStudent = req.user.id===existing.student_user_id;
      if (!isTutor && !isStudent) return res.status(403).json({ error: 'Not authorized' });
    }
    const b = req.body;
    if (req.user.role !== 'admin') {
      // Only admins can reassign a session or change its billing.
      b.tutor_id = null; b.learner_id = null; b.student_user_id = null; b.tutor_user_id = null;
      b.subscription_id = null; b.session_type = null; b.price = null;
    }
    const effStatus = b.status ?? existing.status;
    if (effStatus === 'scheduled') {
      const conflict = await hasSessionConflict(b.tutor_id ?? existing.tutor_id, b.learner_id ?? existing.learner_id, b.session_date ?? existing.session_date, b.duration ?? existing.duration, existing.id);
      if (conflict) return res.status(409).json({ error: 'This time slot is already booked' });
    }
    await pool.query(`UPDATE sessions SET tutor_id=COALESCE($1,tutor_id), learner_id=COALESCE($2,learner_id), session_date=COALESCE($3,session_date), duration=COALESCE($4,duration), subject=COALESCE($5,subject), notes=COALESCE($6,notes), status=COALESCE($7,status), meeting_link=COALESCE($8,meeting_link), cancel_reason=COALESCE($9,cancel_reason), rescheduled_from=COALESCE($10,rescheduled_from), student_user_id=COALESCE($11,student_user_id), tutor_user_id=COALESCE($12,tutor_user_id), subscription_id=COALESCE($13,subscription_id), session_type=COALESCE($14,session_type), price=COALESCE($15,price) WHERE id=$16`,
      [b.tutor_id,b.learner_id,b.session_date,b.duration,b.subject,b.notes,b.status,b.meeting_link,b.cancel_reason,b.rescheduled_from,b.student_user_id,b.tutor_user_id,b.subscription_id,b.session_type,b.price,req.params.id]);
    res.json({ success: true });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});

app.delete('/api/sessions/:id', authenticateToken, async (req, res) => {
  try {
    const existing = (await pool.query('SELECT * FROM sessions WHERE id=$1', [req.params.id])).rows[0];
    if (!existing) return res.status(404).json({ error: 'Session not found' });
    if (!isSuperAdmin(req.user)) {
      const tutor = await getTutorByUserId(req.user.id);
      const isTutor = tutor && (String(tutor.id) === String(existing.tutor_id) || req.user.id === existing.tutor_user_id);
      const isStudent = req.user.id === existing.student_user_id;
      if (!isTutor && !isStudent) return res.status(403).json({ error: 'Not authorized' });
    }
    await pool.query('DELETE FROM sessions WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error('Delete session error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ── Admin User Management ────────────────────────

app.get('/api/admin/users', authenticateToken, adminOnly, async (req, res) => {
  try { const { rows } = await pool.query("SELECT id,name,email,role,status,created_at,phone,timezone FROM users ORDER BY created_at DESC"); res.json(rows); }
  catch (err) { res.status(500).json({ error: 'Server error' }); }
});
app.put('/api/admin/users/:id', authenticateToken, adminOnly, async (req, res) => {
  try { const { name, email, role, status } = req.body; await pool.query('UPDATE users SET name=COALESCE($1,name), email=COALESCE($2,email), role=COALESCE($3,role), status=COALESCE($4,status) WHERE id=$5', [name,email,role,status, req.params.id]); res.json({ success: true }); }
  catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});
app.delete('/api/admin/users/:id', authenticateToken, superAdminOnly, async (req, res) => {
  const client = await pool.connect();
  try {
    const { rows } = await client.query('SELECT id, role FROM users WHERE id=$1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'User not found' });
    if (rows[0].role === 'admin') return res.status(400).json({ error: 'Admin accounts cannot be deleted' });
    await client.query('BEGIN');
    await client.query('DELETE FROM tutors WHERE user_id=$1', [req.params.id]);
    await client.query('DELETE FROM learners WHERE user_id=$1', [req.params.id]);
    await client.query('DELETE FROM users WHERE id=$1', [req.params.id]);
    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch {}
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  } finally { client.release(); }
});

app.post('/api/tutor-applications', async (req, res) => { try { const { name, email, subject, experience, bio, user_id } = req.body; if (!name || !email || !subject) return res.status(400).json({ error: 'name,email,subject required' }); const { rows } = await pool.query('INSERT INTO tutor_applications (user_id,name,email,subject,experience,bio) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *', [user_id || null, name, email, subject, toNum(experience), bio || '']); res.json(rows[0]); } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); } });
app.get('/api/admin/tutor-applications', authenticateToken, adminOnly, async (req, res) => { try { const { rows } = await pool.query('SELECT * FROM tutor_applications ORDER BY created_at DESC'); res.json(rows); } catch (e) { res.status(500).json({ error: 'Server error' }); } });
app.put('/api/admin/tutor-applications/:id', authenticateToken, adminOnly, async (req, res) => { try { const { status } = req.body; await pool.query('UPDATE tutor_applications SET status=$1 WHERE id=$2', [status, req.params.id]); if (status === 'approved') { const a = (await pool.query('SELECT * FROM tutor_applications WHERE id=$1', [req.params.id])).rows[0]; if (a) await pool.query('INSERT INTO tutors (name,email,subject,experience,bio,user_id,status) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (email) DO NOTHING', [a.name, a.email, a.subject, a.experience, a.bio, a.user_id, 'active']); } res.json({ success: true }); } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); } });

// --- Admin Stats


// --- Public tutor discovery & Preply-like features ---
app.get('/api/public/tutors', async (req, res) => {
  try {
    const { q, subject, level, minPrice, maxPrice, country, language, minRating, sort } = req.query;
    const where = ["status='active'"]; const params = [];
    const push = (sql, val) => { params.push(val); where.push(sql.replace('??', '$' + params.length)); };
    if (q) { params.push('%' + q + '%'); const i = params.length; where.push('(name ILIKE $' + i + ' OR subject ILIKE $' + i + ' OR headline ILIKE $' + i + ' OR bio ILIKE $' + i + ')'); }
    if (subject) push('subject ILIKE ??', '%' + subject + '%');
    if (level) { params.push('%' + level + '%'); const i = params.length; where.push('(subject ILIKE $' + i + ' OR headline ILIKE $' + i + ' OR bio ILIKE $' + i + ' OR specialties ILIKE $' + i + ')'); }
    if (country) push('country ILIKE ??', '%' + country + '%');
    if (language) push('languages ILIKE ??', '%' + language + '%');
    if (minPrice) { params.push(toNum(minPrice)); where.push('hourly_rate >= $' + params.length); }
    if (maxPrice) { params.push(toNum(maxPrice)); where.push('hourly_rate <= $' + params.length); }
    if (minRating) { params.push(toNum(minRating)); where.push('rating_avg >= $' + params.length); }
    const order = sort === 'price_asc' ? 'hourly_rate ASC' : sort === 'price_desc' ? 'hourly_rate DESC' : sort === 'rating' ? 'rating_avg DESC, rating_count DESC' : 'is_super_tutor DESC, rating_avg DESC, created_at DESC';
    const { rows } = await pool.query(`SELECT id,name,email,phone,subject,experience,bio,status,headline,languages,country,hourly_rate,currency,intro_video_url,avatar_url,national_id,specialties,teaching_style,trial_price,is_verified,is_super_tutor,rating_avg,rating_count,lessons_completed,created_at,availability_notes,certifications FROM tutors WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 100`, params);
    res.json(rows.map(r => ({ ...r, languages: parseJSON(r.languages, []), specialties: parseJSON(r.specialties, []), certifications: parseJSON(r.certifications, []) })));
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
app.get('/api/public/tutors/:id', async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT * FROM tutors WHERE id=$1 AND status='active'", [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Tutor not found' });
    const t = rows[0];
    const { degree, ...publicTutor } = t;
    const [reviews, availability] = await Promise.all([
      pool.query('SELECT r.*, u.name AS student_name, u.role AS reviewer_role FROM tutor_reviews r JOIN users u ON r.student_user_id=u.id WHERE r.tutor_id=$1 ORDER BY r.created_at DESC LIMIT 20', [t.id]),
      pool.query('SELECT * FROM tutor_availability WHERE tutor_id=$1 AND is_active=TRUE ORDER BY day_of_week,start_time', [t.id])
    ]);
    res.json({ ...publicTutor, languages: parseJSON(t.languages, []), specialties: parseJSON(t.specialties, []), certifications: parseJSON(t.certifications, []), reviews: reviews.rows, availability: availability.rows });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
app.get('/api/tutor/me', authenticateToken, async (req, res) => { try { const t = await getTutorByUserId(req.user.id); if (!t) return res.status(404).json({ error: 'Tutor profile not found' }); res.json({ ...t, languages: parseJSON(t.languages, []), specialties: parseJSON(t.specialties, []), certifications: parseJSON(t.certifications, []) }); } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); } });
app.put('/api/tutor/me', authenticateToken, async (req, res) => {
  try {
    const t = req.user.role === 'admin' && req.body.id ? (await pool.query('SELECT * FROM tutors WHERE id=$1', [req.body.id])).rows[0] : await getTutorByUserId(req.user.id);
    if (!t) return res.status(404).json({ error: 'Tutor profile not found' });
    const b = req.body;
    await pool.query(`UPDATE tutors SET name=COALESCE($1,name),phone=COALESCE($2,phone),subject=COALESCE($3,subject),experience=COALESCE($4,experience),bio=COALESCE($5,bio),headline=COALESCE($6,headline),languages=COALESCE($7,languages),country=COALESCE($8,country),hourly_rate=COALESCE($9,hourly_rate),currency=COALESCE($10,currency),intro_video_url=COALESCE($11,intro_video_url),avatar_url=COALESCE($12,avatar_url),specialties=COALESCE($13,specialties),teaching_style=COALESCE($14,teaching_style),certifications=COALESCE($15,certifications),availability_notes=COALESCE($16,availability_notes),trial_price=COALESCE($17,trial_price),national_id=COALESCE($18,national_id),degree=COALESCE($19,degree) WHERE id=$20`, [b.name, b.phone, b.subject, b.experience, b.bio, b.headline, b.languages ? JSON.stringify(b.languages) : null, b.country, b.hourly_rate, b.currency, b.intro_video_url, b.avatar_url, b.specialties ? JSON.stringify(b.specialties) : null, b.teaching_style, b.certifications ? JSON.stringify(b.certifications) : null, b.availability_notes, b.trial_price, b.national_id, b.degree, t.id]);
    res.json({ success: true });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
app.get('/api/tutors/:id/availability', async (req, res) => { try { const { rows } = await pool.query('SELECT * FROM tutor_availability WHERE tutor_id=$1 AND is_active=TRUE ORDER BY day_of_week,start_time', [req.params.id]); res.json(rows); } catch (e) { res.status(500).json({ error: 'Server error' }); } });
app.put('/api/tutors/:id/availability', authenticateToken, async (req, res) => { try { const tutor = (await pool.query('SELECT * FROM tutors WHERE id=$1', [req.params.id])).rows[0]; if (!tutor) return res.status(404).json({ error: 'Tutor not found' }); if (req.user.role !== 'admin' && tutor.user_id !== req.user.id) return res.status(403).json({ error: 'Not authorized' }); const slots = Array.isArray(req.body.slots) ? req.body.slots : []; await pool.query('DELETE FROM tutor_availability WHERE tutor_id=$1', [tutor.id]); for (const sl of slots) await pool.query('INSERT INTO tutor_availability (tutor_id,day_of_week,start_time,end_time,timezone,is_active) VALUES ($1,$2,$3,$4,$5,$6)', [tutor.id, toNum(sl.day_of_week), sl.start_time, sl.end_time, sl.timezone || 'UTC', sl.is_active !== false]); res.json({ success: true }); } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); } });
app.get('/api/favorites', authenticateToken, async (req, res) => { try { const { rows } = await pool.query('SELECT t.* FROM favorite_tutors f JOIN tutors t ON f.tutor_id=t.id WHERE f.user_id=$1 ORDER BY f.created_at DESC', [req.user.id]); res.json(rows.map(r => ({ ...r, languages: parseJSON(r.languages, []), specialties: parseJSON(r.specialties, []) }))); } catch (e) { res.status(500).json({ error: 'Server error' }); } });
app.post('/api/favorites/:tutorId', authenticateToken, async (req, res) => { try { await pool.query('INSERT INTO favorite_tutors (user_id,tutor_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, req.params.tutorId]); res.json({ success: true }); } catch (e) { res.status(500).json({ error: 'Server error' }); } });
app.delete('/api/favorites/:tutorId', authenticateToken, async (req, res) => { try { await pool.query('DELETE FROM favorite_tutors WHERE user_id=$1 AND tutor_id=$2', [req.user.id, req.params.tutorId]); res.json({ success: true }); } catch (e) { res.status(500).json({ error: 'Server error' }); } });
app.post('/api/subscriptions', authenticateToken, async (req, res) => { try { const { tutor_id, lessons_per_cycle = 4, lesson_duration = 50, plan_name = 'Custom' } = req.body; const tutor = (await pool.query("SELECT * FROM tutors WHERE id=$1 AND status='active'", [tutor_id])).rows[0]; if (!tutor) return res.status(404).json({ error: 'Tutor not found' }); if (req.user.role !== 'admin' && !(await learnerLinkedToTutor(req.user.id, tutor.id))) return res.status(403).json({ error: 'A MENYA admin must assign this tutor to you first.' }); const amount = toNum(tutor.hourly_rate) * (toNum(lesson_duration) / 60) * toNum(lessons_per_cycle); const nextRenewal = new Date(Date.now() + 28 * 24 * 3600 * 1000); const { rows } = await pool.query(`INSERT INTO subscriptions (student_user_id,tutor_id,plan_name,lessons_per_cycle,lesson_duration,cycle_days,price_per_lesson,currency,status,next_renewal_at,lessons_remaining) VALUES ($1,$2,$3,$4,$5,28,$6,$7,'active',$8,$9) RETURNING *`, [req.user.id, tutor.id, plan_name, toNum(lessons_per_cycle), toNum(lesson_duration), toNum(tutor.hourly_rate), tutor.currency || 'USD', nextRenewal, toNum(lessons_per_cycle)]); await pool.query('INSERT INTO payments (user_id,subscription_id,amount,currency,status,provider,reference) VALUES ($1,$2,$3,$4,$5,$6,$7)', [req.user.id, rows[0].id, amount, tutor.currency || 'USD', 'paid', 'manual', 'sub-' + rows[0].id]); res.json(rows[0]); } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); } });
app.get('/api/subscriptions', authenticateToken, async (req, res) => { try { const q = req.user.role === 'admin' ? 'SELECT s.*, t.name AS tutor_name, u.name AS student_name FROM subscriptions s JOIN tutors t ON s.tutor_id=t.id JOIN users u ON s.student_user_id=u.id ORDER BY s.created_at DESC' : 'SELECT s.*, t.name AS tutor_name, t.subject FROM subscriptions s JOIN tutors t ON s.tutor_id=t.id WHERE s.student_user_id=$1 ORDER BY s.created_at DESC'; const { rows } = await pool.query(q, req.user.role === 'admin' ? [] : [req.user.id]); res.json(rows); } catch (e) { res.status(500).json({ error: 'Server error' }); } });
app.put('/api/subscriptions/:id', authenticateToken, async (req, res) => { try { const sub = (await pool.query('SELECT * FROM subscriptions WHERE id=$1', [req.params.id])).rows[0]; if (!sub) return res.status(404).json({ error: 'Subscription not found' }); if (req.user.role !== 'admin' && sub.student_user_id !== req.user.id) return res.status(403).json({ error: 'Not authorized' }); const b = req.body; await pool.query('UPDATE subscriptions SET status=COALESCE($1,status), lessons_per_cycle=COALESCE($2,lessons_per_cycle), lesson_duration=COALESCE($3,lesson_duration), pause_until=COALESCE($4,pause_until), next_renewal_at=COALESCE($5,next_renewal_at), updated_at=NOW() WHERE id=$6', [b.status, b.lessons_per_cycle, b.lesson_duration, b.pause_until, b.next_renewal_at, sub.id]); res.json({ success: true }); } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); } });
app.post('/api/bookings/trial', authenticateToken, async (req, res) => { try { const { tutor_id, session_date, duration = 25, subject } = req.body; const tutor = (await pool.query("SELECT * FROM tutors WHERE id=$1 AND status='active'", [tutor_id])).rows[0]; if (!tutor) return res.status(404).json({ error: 'Tutor not found' }); if (req.user.role !== 'admin' && !(await learnerLinkedToTutor(req.user.id, tutor.id))) return res.status(403).json({ error: 'A MENYA admin must assign this tutor to you first.' }); const learner = await getOrCreateLearnerForUser(req.user); if (await hasSessionConflict(tutor.id, learner.id, session_date, toNum(duration, 25))) return res.status(409).json({ error: 'This time slot is already booked' }); const { rows } = await pool.query(`INSERT INTO sessions (tutor_id,learner_id,session_date,duration,subject,notes,status,student_user_id,tutor_user_id,session_type,price) VALUES ($1,$2,$3,$4,$5,$6,'scheduled',$7,$8,'trial',$9) RETURNING *`, [tutor.id, learner.id, session_date, toNum(duration, 25), subject || tutor.subject, 'Trial lesson', req.user.id, tutor.user_id || null, toNum(tutor.trial_price)]); await pool.query('INSERT INTO payments (user_id,session_id,amount,currency,status,provider,reference) VALUES ($1,$2,$3,$4,$5,$6,$7)', [req.user.id, rows[0].id, toNum(tutor.trial_price), tutor.currency || 'USD', 'paid', 'manual', 'trial-' + rows[0].id]); res.json(rows[0]); } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); } });
app.post('/api/bookings', authenticateToken, async (req, res) => { try { const { tutor_id, session_date, duration = 50, subject, subscription_id, notes } = req.body; const tutor = (await pool.query("SELECT * FROM tutors WHERE id=$1 AND status='active'", [tutor_id])).rows[0]; if (!tutor) return res.status(404).json({ error: 'Tutor not found' }); if (req.user.role !== 'admin' && !(await learnerLinkedToTutor(req.user.id, tutor.id))) return res.status(403).json({ error: 'A MENYA admin must assign this tutor to you first.' }); const learner = await getOrCreateLearnerForUser(req.user); if (await hasSessionConflict(tutor.id, learner.id, session_date, toNum(duration, 50))) return res.status(409).json({ error: 'This time slot is already booked' }); let sub = null; if (subscription_id) { sub = (await pool.query('SELECT * FROM subscriptions WHERE id=$1 AND student_user_id=$2', [subscription_id, req.user.id])).rows[0]; if (!sub) return res.status(400).json({ error: 'Invalid subscription' }); } const cost = toNum(duration) / 50; if (sub && toNum(sub.lessons_remaining) < cost) return res.status(400).json({ error: 'Not enough lesson balance' }); const { rows } = await pool.query(`INSERT INTO sessions (tutor_id,learner_id,session_date,duration,subject,notes,status,student_user_id,tutor_user_id,subscription_id,session_type,price) VALUES ($1,$2,$3,$4,$5,$6,'scheduled',$7,$8,$9,'regular',$10) RETURNING *`, [tutor.id, learner.id, session_date, toNum(duration, 50), subject || tutor.subject, notes || '', req.user.id, tutor.user_id || null, sub ? sub.id : null, toNum(tutor.hourly_rate) * (toNum(duration) / 60)]); if (sub) await pool.query('UPDATE subscriptions SET lessons_remaining=lessons_remaining-$1, updated_at=NOW() WHERE id=$2', [cost, sub.id]); res.json(rows[0]); } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); } });
app.post('/api/tutors/:id/reviews', authenticateToken, async (req, res) => {
  try {
    if (req.user.role === 'tutor') return res.status(403).json({ error: 'Tutors cannot rate other tutors' });
    const tutorId = toNum(req.params.id);
    const rating = Math.round(toNum(req.body.rating));
    if (!tutorId) return res.status(400).json({ error: 'Invalid tutor' });
    if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'Rating must be 1-5' });
    const comment = String(req.body.comment || '').slice(0, 1000);
    const tutor = (await pool.query('SELECT id FROM tutors WHERE id=$1', [tutorId])).rows[0];
    if (!tutor) return res.status(404).json({ error: 'Tutor not found' });

    const isParent = req.user.role === 'parent';
    let sessionId = req.body.session_id ? toNum(req.body.session_id) : null;
    if (sessionId) {
      const owned = await pool.query(
        'SELECT 1 FROM sessions s WHERE s.id=$1 AND s.tutor_id=$2 AND (s.student_user_id=$3 OR ($4::boolean AND s.student_user_id IN (SELECT child_user_id FROM parent_children WHERE parent_id=$3)))',
        [sessionId, tutorId, req.user.id, isParent]
      );
      if (!owned.rows[0]) return res.status(403).json({ error: 'You can only review your own lessons' });
    } else {
      const recent = await pool.query(
        'SELECT s.id FROM sessions s WHERE s.tutor_id=$1 AND (s.student_user_id=$2 OR ($3::boolean AND s.student_user_id IN (SELECT child_user_id FROM parent_children WHERE parent_id=$2))) ORDER BY s.session_date DESC LIMIT 1',
        [tutorId, req.user.id, isParent]
      );
      sessionId = recent.rows[0]?.id || null;
    }

    const existing = await pool.query('SELECT id FROM tutor_reviews WHERE tutor_id=$1 AND student_user_id=$2 ORDER BY created_at DESC', [tutorId, req.user.id]);
    let review;
    if (existing.rows.length) {
      const keep = existing.rows[0].id;
      review = (await pool.query('UPDATE tutor_reviews SET rating=$1, comment=$2, session_id=COALESCE($3, session_id), verified=$4 WHERE id=$5 RETURNING *', [rating, comment, sessionId, Boolean(sessionId), keep])).rows[0];
      if (existing.rows.length > 1) {
        await pool.query('DELETE FROM tutor_reviews WHERE tutor_id=$1 AND student_user_id=$2 AND id <> $3', [tutorId, req.user.id, keep]);
      }
    } else {
      review = (await pool.query('INSERT INTO tutor_reviews (tutor_id,student_user_id,session_id,rating,comment,verified) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *', [tutorId, req.user.id, sessionId, rating, comment, Boolean(sessionId)])).rows[0];
    }
    await pool.query("UPDATE tutors SET rating_avg=(SELECT COALESCE(AVG(rating),0) FROM tutor_reviews WHERE tutor_id=$1), rating_count=(SELECT COUNT(*) FROM tutor_reviews WHERE tutor_id=$1) WHERE id=$1", [tutorId]);
    res.json({ ...review, reviewer_role: req.user.role });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
app.get('/api/tutors/:id/my-review', authenticateToken, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM tutor_reviews WHERE tutor_id=$1 AND student_user_id=$2 ORDER BY created_at DESC LIMIT 1', [toNum(req.params.id), req.user.id]);
    res.json(rows[0] || null);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
app.get('/api/tutors/:id/reviews', async (req, res) => { try { const { rows } = await pool.query('SELECT r.*, u.name AS student_name, u.role AS reviewer_role FROM tutor_reviews r JOIN users u ON r.student_user_id=u.id WHERE r.tutor_id=$1 ORDER BY r.created_at DESC', [req.params.id]); res.json(rows); } catch (e) { res.status(500).json({ error: 'Server error' }); } });
app.get('/api/chat/contacts', authenticateToken, async (req, res) => {
  try {
    if (req.user.role === 'admin') {
      const [tutorsRes, learnersRes] = await Promise.all([
        pool.query("SELECT id, user_id, name, email, subject FROM tutors WHERE status='active' ORDER BY name ASC"),
        pool.query("SELECT user_id, name, email, grade FROM learners WHERE user_id IS NOT NULL AND status='active' ORDER BY name ASC")
      ]);
      const tutors = tutorsRes.rows.map(t => ({ id: t.id, tutor_id: t.id, user_id: t.user_id, name: t.name, email: t.email, subject: t.subject, role: 'tutor' }));
      const learners = learnersRes.rows.map(l => ({ id: l.user_id, user_id: l.user_id, learner_user_id: l.user_id, name: l.name, email: l.email, grade: l.grade, role: 'learner' }));
      return res.json([...tutors, ...learners]);
    }
    if (req.user.role === 'tutor') {
      const tutor = await getTutorByUserId(req.user.id);
      if (!tutor) return res.json([]);
      const rows = await getTutorRelatedLearners(tutor.id);
      return res.json(rows.map(l => ({ id: l.user_id, user_id: l.user_id, learner_user_id: l.user_id, name: l.name, email: l.email, grade: l.grade, role: 'learner' })));
    }
    if (req.user.role === 'parent') {
      const related = await pool.query(`
        SELECT t.id, t.user_id, t.name, t.email, t.subject, pc.child_user_id, cu.name AS child_name
        FROM parent_children pc
        JOIN users cu ON cu.id = pc.child_user_id
        JOIN tutors t ON t.status='active' AND (
          EXISTS (SELECT 1 FROM conversations c WHERE c.student_user_id=pc.child_user_id AND c.tutor_id=t.id)
          OR EXISTS (SELECT 1 FROM subscriptions s WHERE s.student_user_id=pc.child_user_id AND s.tutor_id=t.id)
          OR EXISTS (SELECT 1 FROM sessions se JOIN learners l ON se.learner_id=l.id WHERE l.user_id=pc.child_user_id AND se.tutor_id=t.id)
        )
        WHERE pc.parent_id=$1
        ORDER BY t.name ASC`, [req.user.id]);
      if (related.rows.length > 0) {
        return res.json(related.rows.map(t => ({ id: t.id, tutor_id: t.id, user_id: t.user_id, name: t.name, email: t.email, subject: t.subject, role: 'tutor', child_user_id: t.child_user_id, child_name: t.child_name })));
      }
      const child = (await pool.query('SELECT child_user_id FROM parent_children WHERE parent_id=$1 ORDER BY created_at ASC LIMIT 1', [req.user.id])).rows[0];
      if (!child) return res.json([]);
      const all = await pool.query("SELECT id, user_id, name, email, subject FROM tutors WHERE status='active' ORDER BY name ASC");
      return res.json(all.rows.map(t => ({ id: t.id, tutor_id: t.id, user_id: t.user_id, name: t.name, email: t.email, subject: t.subject, role: 'tutor', child_user_id: child.child_user_id })));
    }
    // Learners may only message the tutor that MENYA admin assigned to them.
    const { rows } = await pool.query(`SELECT DISTINCT t.id, t.user_id, t.name, t.email, t.subject FROM tutors t
      WHERE t.status='active' AND (
        EXISTS (SELECT 1 FROM tutor_assignments ta WHERE ta.learner_user_id=$1 AND ta.tutor_id=t.id AND ta.status IN ('pending','negotiating','confirmed'))
        OR EXISTS (SELECT 1 FROM subscriptions s WHERE s.student_user_id=$1 AND s.tutor_id=t.id AND s.status='active')
        OR EXISTS (SELECT 1 FROM sessions se JOIN learners l ON se.learner_id=l.id WHERE l.user_id=$1 AND se.tutor_id=t.id)
      ) ORDER BY t.name ASC`, [req.user.id]);
    res.json(rows.map(t => ({ id: t.id, tutor_id: t.id, user_id: t.user_id, name: t.name, email: t.email, subject: t.subject, role: 'tutor' })));
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
app.post('/api/conversations', authenticateToken, async (req, res) => {
  try {
    let studentUserId, tutorId, parentUserId = null;
    if (req.body.tutor_id) {
      const tutor = (await pool.query("SELECT id, user_id FROM tutors WHERE id=$1 AND status='active'", [req.body.tutor_id])).rows[0];
      if (!tutor) return res.status(404).json({ error: 'Tutor not found' });
      if (String(tutor.user_id) === String(req.user.id)) return res.status(400).json({ error: 'You cannot message yourself' });
      tutorId = tutor.id;
      if (req.user.role === 'parent') {
        let childId = req.body.child_user_id;
        if (!childId) {
          const child = (await pool.query('SELECT child_user_id FROM parent_children WHERE parent_id=$1 ORDER BY created_at ASC LIMIT 1', [req.user.id])).rows[0];
          if (!child) return res.status(400).json({ error: 'Link a child to your account first' });
          childId = child.child_user_id;
        }
        const link = await pool.query('SELECT 1 FROM parent_children WHERE parent_id=$1 AND child_user_id=$2', [req.user.id, childId]);
        if (link.rows.length === 0) return res.status(403).json({ error: 'Not authorized for this child' });
        if (!(await learnerLinkedToTutor(childId, tutor.id))) return res.status(403).json({ error: 'MENYA admin must assign this tutor to your child first.' });
        studentUserId = childId;
        parentUserId = req.user.id;
      } else {
        if (!(await learnerLinkedToTutor(req.user.id, tutor.id))) return res.status(403).json({ error: 'A tutor must be assigned to you by MENYA before you can message them.' });
        studentUserId = req.user.id;
      }
    } else if (req.body.learner_user_id) {
      const learnerUser = (await pool.query("SELECT id FROM users WHERE id=$1 AND role='user'", [req.body.learner_user_id])).rows[0];
      if (!learnerUser) return res.status(404).json({ error: 'Learner not found' });
      if (String(learnerUser.id) === String(req.user.id)) return res.status(400).json({ error: 'You cannot message yourself' });
      let tutor;
      if (req.user.role === 'admin') {
        tutor = await getSupportTutor();
      } else {
        tutor = await getTutorByUserId(req.user.id);
        if (!tutor) return res.status(403).json({ error: 'Tutor profile required' });
      }
      studentUserId = learnerUser.id;
      tutorId = tutor.id;
    } else {
      return res.status(400).json({ error: 'tutor_id or learner_user_id is required' });
    }
    const { rows } = await pool.query(
      `INSERT INTO conversations (student_user_id,tutor_id,parent_user_id) VALUES ($1,$2,$3)
       ON CONFLICT (student_user_id,tutor_id,(COALESCE(parent_user_id,0))) DO UPDATE SET last_message_at=conversations.last_message_at
       RETURNING *`,
      [studentUserId, tutorId, parentUserId]
    );
    const { rows: enriched } = await pool.query('SELECT c.*, su.name AS student_name, su.email AS student_email, t.name AS tutor_name, t.email AS tutor_email, t.user_id AS tutor_user_id FROM conversations c JOIN users su ON c.student_user_id=su.id JOIN tutors t ON c.tutor_id=t.id WHERE c.id=$1', [rows[0].id]);
    res.json(enriched[0]);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
app.get('/api/conversations', authenticateToken, async (req, res) => {
  try {
    const base = `SELECT c.*, su.name AS student_name, su.email AS student_email, t.name AS tutor_name, t.email AS tutor_email, t.user_id AS tutor_user_id,
      (SELECT m.body FROM messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
      (SELECT COUNT(*) FROM messages m
        LEFT JOIN conversation_reads cr ON cr.conversation_id=m.conversation_id AND cr.user_id=$1
        WHERE m.conversation_id=c.id AND m.sender_user_id <> $1
          AND (cr.last_read_at IS NULL OR m.created_at > cr.last_read_at)) AS unread_count
      FROM conversations c JOIN users su ON c.student_user_id=su.id JOIN tutors t ON c.tutor_id=t.id`;
    let q, params;
    if (req.user.role === 'admin') { q = base + ' ORDER BY c.last_message_at DESC'; params = [req.user.id]; }
    else if (req.user.role === 'parent') {
      q = base + ' WHERE c.parent_user_id=$2 ORDER BY c.last_message_at DESC';
      params = [req.user.id, req.user.id];
    }
    else if (req.user.role === 'tutor') {
      q = base + ' WHERE t.user_id=$2 ORDER BY c.last_message_at DESC';
      params = [req.user.id, req.user.id];
    }
    else { q = base + ' WHERE c.student_user_id=$2 AND c.parent_user_id IS NULL ORDER BY c.last_message_at DESC'; params = [req.user.id, req.user.id]; }
    const { rows } = await pool.query(q, params);
    res.json(rows);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
app.get('/api/conversations/:id/messages', authenticateToken, async (req, res) => {
  try {
    const conv = await getConversationForUser(req.params.id, req.user);
    if (!conv) return res.status(404).json({ error: 'Conversation not found' });
    await pool.query(`INSERT INTO conversation_reads (conversation_id,user_id,last_read_at) VALUES ($1,$2,NOW())
      ON CONFLICT (conversation_id,user_id) DO UPDATE SET last_read_at=NOW()`, [conv.id, req.user.id]);
    const { rows } = await pool.query('SELECT m.*, u.name AS sender_name FROM messages m JOIN users u ON m.sender_user_id=u.id WHERE m.conversation_id=$1 ORDER BY m.created_at ASC', [conv.id]);
    res.json(rows);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
app.post('/api/conversations/:id/messages', authenticateToken, messageLimiter, async (req, res) => {
  try {
    const body = (req.body.body || '').toString().trim();
    if (!body) return res.status(400).json({ error: 'Message required' });
    if (body.length > 2000) return res.status(400).json({ error: 'Message is too long (max 2000 characters)' });
    const conv = await getConversationForUser(req.params.id, req.user);
    if (!conv) return res.status(404).json({ error: 'Conversation not found' });
    if (req.user.role === 'user' || req.user.role === 'parent') {
      const supportTutor = (await pool.query("SELECT id FROM tutors WHERE email='support@menya.local' LIMIT 1")).rows[0];
      const isSupportChat = supportTutor && String(supportTutor.id) === String(conv.tutor_id);
      const linked = isSupportChat || await learnerLinkedToTutor(conv.student_user_id, conv.tutor_id);
      if (!linked) return res.status(403).json({ error: 'Messaging is locked until a MENYA admin connects you with this tutor.' });
    }
    const { rows } = await pool.query('INSERT INTO messages (conversation_id,sender_user_id,body) VALUES ($1,$2,$3) RETURNING *', [conv.id, req.user.id, body]);
    await pool.query('UPDATE conversations SET last_message_at=NOW() WHERE id=$1', [conv.id]);
    res.json(rows[0]);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
app.delete('/api/conversations/:id/messages/:messageId', authenticateToken, async (req, res) => {
  try {
    const conv = await getConversationForUser(req.params.id, req.user);
    if (!conv) return res.status(404).json({ error: 'Conversation not found' });
    const { rows } = await pool.query('SELECT * FROM messages WHERE id=$1 AND conversation_id=$2', [req.params.messageId, conv.id]);
    const message = rows[0];
    if (!message) return res.status(404).json({ error: 'Message not found' });
    if (req.user.role !== 'admin' && String(message.sender_user_id) !== String(req.user.id)) {
      return res.status(403).json({ error: 'You can only delete your own messages' });
    }
    await pool.query('DELETE FROM messages WHERE id=$1', [message.id]);
    await pool.query('UPDATE conversations SET last_message_at=COALESCE((SELECT MAX(created_at) FROM messages WHERE conversation_id=$1), last_message_at) WHERE id=$1', [conv.id]);
    res.json({ success: true });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
app.get('/api/sessions/:id/notes', authenticateToken, async (req, res) => { try { const { rows } = await pool.query('SELECT * FROM lesson_notes WHERE session_id=$1', [req.params.id]); res.json(rows[0] || null); } catch (e) { res.status(500).json({ error: 'Server error' }); } });
app.put('/api/sessions/:id/notes', authenticateToken, async (req, res) => { try { const srec = (await pool.query('SELECT * FROM sessions WHERE id=$1', [req.params.id])).rows[0]; if (!srec) return res.status(404).json({ error: 'Session not found' }); if (req.user.role !== 'admin' && req.user.id !== srec.tutor_user_id) return res.status(403).json({ error: 'Not authorized' }); const b = req.body; const { rows } = await pool.query(`INSERT INTO lesson_notes (session_id,tutor_id,student_user_id,summary,homework,objectives,vocabulary,grammar,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW()) ON CONFLICT (session_id) DO UPDATE SET summary=EXCLUDED.summary,homework=EXCLUDED.homework,objectives=EXCLUDED.objectives,vocabulary=EXCLUDED.vocabulary,grammar=EXCLUDED.grammar,updated_at=NOW() RETURNING *`, [srec.id, srec.tutor_id, srec.student_user_id, b.summary || '', b.homework || '', b.objectives || '', b.vocabulary || '', b.grammar || '']); res.json(rows[0]); } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); } });
app.get('/api/flashcards', authenticateToken, async (req, res) => { try { const { rows } = await pool.query('SELECT * FROM flashcards WHERE user_id=$1 ORDER BY next_review_at ASC, created_at DESC', [req.user.id]); res.json(rows); } catch (e) { res.status(500).json({ error: 'Server error' }); } });
app.post('/api/flashcards', authenticateToken, async (req, res) => { try { const { term, definition, example, tutor_id } = req.body; if (!term || !definition) return res.status(400).json({ error: 'term and definition required' }); const { rows } = await pool.query('INSERT INTO flashcards (user_id,tutor_id,term,definition,example) VALUES ($1,$2,$3,$4,$5) RETURNING *', [req.user.id, tutor_id || null, term, definition, example || '']); res.json(rows[0]); } catch (e) { res.status(500).json({ error: 'Server error' }); } });
app.put('/api/flashcards/:id', authenticateToken, async (req, res) => { try { const m = toNum(req.body.mastery, 0); await pool.query("UPDATE flashcards SET mastery=$1, next_review_at=NOW() + (($2)::text || ' days')::interval WHERE id=$3 AND user_id=$4", [m, Math.max(1, m + 1), req.params.id, req.user.id]); res.json({ success: true }); } catch (e) { res.status(500).json({ error: 'Server error' }); } });

app.get('/api/admin/stats', authenticateToken, adminOnly, async (req, res) => {
  try {
    const [totalUsers, totalReports, pendingReports, totalNotifications, totalTutors, activeTutors, totalLearners, activeLearners, totalSessions, scheduledSessions, activeSubscriptions, pendingApplications, totalRevenue] = await Promise.all([
      pool.query("SELECT COUNT(*) AS count FROM users WHERE role IN ('user', 'tutor')"),
      pool.query('SELECT COUNT(*) AS count FROM reports'),
      pool.query("SELECT COUNT(*) AS count FROM reports WHERE status = 'pending'"),
      pool.query('SELECT COUNT(*) AS count FROM notifications'),
      pool.query("SELECT COUNT(*) AS count FROM tutors WHERE email <> 'support@menya.local'"),
      pool.query("SELECT COUNT(*) AS count FROM tutors WHERE status = 'active' AND email <> 'support@menya.local'"),
      pool.query('SELECT COUNT(*) AS count FROM learners'),
      pool.query("SELECT COUNT(*) AS count FROM learners WHERE status = 'active'"),
      pool.query('SELECT COUNT(*) AS count FROM sessions'),
      pool.query("SELECT COUNT(*) AS count FROM sessions WHERE status = 'scheduled'"),
      pool.query("SELECT COUNT(*) AS count FROM subscriptions WHERE status='active'"),
      pool.query("SELECT COUNT(*) AS count FROM tutor_applications WHERE status='pending'"),
      pool.query("SELECT COALESCE(SUM(amount),0) AS total FROM payments WHERE status='paid'")
    ]);
    const { rows: recentReports } = await pool.query("SELECT * FROM reports ORDER BY created_at DESC LIMIT 5");
    res.json({
      totalUsers: parseInt(totalUsers.rows[0].count),
      totalReports: parseInt(totalReports.rows[0].count),
      pendingReports: parseInt(pendingReports.rows[0].count),
      totalNotifications: parseInt(totalNotifications.rows[0].count),
      totalTutors: parseInt(totalTutors.rows[0].count),
      activeTutors: parseInt(activeTutors.rows[0].count),
      totalLearners: parseInt(totalLearners.rows[0].count),
      activeLearners: parseInt(activeLearners.rows[0].count),
      totalSessions: parseInt(totalSessions.rows[0].count),
      scheduledSessions: parseInt(scheduledSessions.rows[0].count),
      activeSubscriptions: parseInt(activeSubscriptions.rows[0].count),
      pendingApplications: parseInt(pendingApplications.rows[0].count),
      totalRevenue: Number(totalRevenue.rows[0].total || 0),
      unreadReports: parseInt(pendingReports.rows[0].count),
      recentReports
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

extended.register({
  app, pool, bcrypt, jwt, JWT_SECRET, sendMail, randomToken, hashToken, isEmail, toNum, parseJSON,
  getTutorByUserId, getOrCreateLearnerForUser, hasSessionConflict, authenticateToken, adminOnly, tutorOrAdminOnly, isSuperAdmin,
  APP_URL
});

menya.register({
  app, pool, jwt, JWT_SECRET, toNum,
  getTutorByUserId, getOrCreateLearnerForUser, hasSessionConflict,
  authenticateToken, adminOnly
});

async function startServer(){
  if (process.env.SKIP_DB_INIT !== '1') {
    const maxAttempts = Number(process.env.DB_INIT_RETRIES || 120);
    for (let i=1;i<=maxAttempts;i++) {
      try { await initDB(); break; }
      catch (err) {
        if (i===maxAttempts) throw err;
        console.error(`DB init attempt ${i} failed, retrying...`, err.message);
        await new Promise(r=>setTimeout(r,1000));
      }
    }
    extended.startReminderScheduler(pool, sendMail);
  }
  if (require.main === module) app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
}
startServer().catch(err=>{ console.error('Failed to start server:', err); if(require.main===module) process.exit(1); });

module.exports = app;
