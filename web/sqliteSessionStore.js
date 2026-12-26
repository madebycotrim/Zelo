const session = require('express-session');

/**
 * Store persistente de sessões do Express sobre o mesmo banco SQLite (WAL mode).
 * Evita perda de login ao reiniciar o servidor e elimina vazamento de memória do MemoryStore.
 */
class SqliteSessionStore extends session.Store {
  constructor(db, { ttlMs = 7 * 24 * 60 * 60 * 1000 } = {}) {
    super();
    this.db = db;
    this.ttlMs = ttlMs;

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS web_sessions (
        sid TEXT PRIMARY KEY,
        sess TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_web_sessions_expires ON web_sessions(expires_at);
    `);

    this.stmtGet = this.db.prepare(
      'SELECT sess, expires_at FROM web_sessions WHERE sid = ?'
    );
    this.stmtSet = this.db.prepare(`
      INSERT INTO web_sessions (sid, sess, expires_at)
      VALUES (?, ?, ?)
      ON CONFLICT(sid) DO UPDATE SET
        sess = excluded.sess,
        expires_at = excluded.expires_at
    `);
    this.stmtDestroy = this.db.prepare('DELETE FROM web_sessions WHERE sid = ?');
    this.stmtTouch = this.db.prepare(
      'UPDATE web_sessions SET expires_at = ? WHERE sid = ?'
    );
    this.stmtPrune = this.db.prepare(
      'DELETE FROM web_sessions WHERE expires_at <= ?'
    );

    // Limpeza periódica a cada 30 min
    this._pruneTimer = setInterval(() => {
      try {
        this.stmtPrune.run(Date.now());
      } catch {
        // ignora erro transitório
      }
    }, 30 * 60 * 1000);
    this._pruneTimer.unref();
  }

  _resolveExpiry(sess) {
    const cookieExp = sess?.cookie?.expires;
    if (cookieExp) {
      const ts = new Date(cookieExp).getTime();
      if (Number.isFinite(ts)) return ts;
    }
    const maxAge = Number(sess?.cookie?.originalMaxAge);
    if (Number.isFinite(maxAge) && maxAge > 0) {
      return Date.now() + maxAge;
    }
    return Date.now() + this.ttlMs;
  }

  get(sid, callback) {
    try {
      const row = this.stmtGet.get(sid);
      if (!row) return callback(null, null);
      if (row.expires_at <= Date.now()) {
        this.stmtDestroy.run(sid);
        return callback(null, null);
      }
      return callback(null, JSON.parse(row.sess));
    } catch (err) {
      return callback(err);
    }
  }

  set(sid, sess, callback) {
    try {
      const expiresAt = this._resolveExpiry(sess);
      this.stmtSet.run(sid, JSON.stringify(sess), expiresAt);
      if (callback) callback(null);
    } catch (err) {
      if (callback) callback(err);
    }
  }

  destroy(sid, callback) {
    try {
      this.stmtDestroy.run(sid);
      if (callback) callback(null);
    } catch (err) {
      if (callback) callback(err);
    }
  }

  touch(sid, sess, callback) {
    try {
      this.stmtTouch.run(this._resolveExpiry(sess), sid);
      if (callback) callback(null);
    } catch (err) {
      if (callback) callback(err);
    }
  }
}

module.exports = { SqliteSessionStore };
