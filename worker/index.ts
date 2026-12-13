// Cloudflare Worker with Static Assets for zomvibe.com
// Serves dist/ static assets via env.ASSETS and handles /api/* auth & D1 leaderboard endpoints.

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta: { last_row_id?: number } }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  ASSETS: Fetcher;
  DB?: D1Database;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPassword(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMat = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const saltBytes = new Uint8Array(
    saltHex.match(/.{1,2}/g)?.map((byte) => parseInt(byte, 16)) || []
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
    keyMat,
    256
  );
  return toHex(bits);
}

async function loadUserBoard(db: D1Database, userId: number) {
  const empty = () => ({ bestScore: 0, bestLevel: 1, bestRound: 1, bestKills: 0, bestBtc: 0 });
  const board: Record<string, ReturnType<typeof empty>> = {
    normal: empty(),
    hard: empty(),
    ultrahard: empty(),
  };

  const rows = await db
    .prepare(
      'SELECT difficulty, best_score, best_level, best_round, best_kills, best_btc FROM high_scores WHERE user_id = ?'
    )
    .bind(userId)
    .all<{
      difficulty: string;
      best_score: number;
      best_level: number;
      best_round: number;
      best_kills: number;
      best_btc: number;
    }>();

  for (const r of rows.results || []) {
    if (board[r.difficulty]) {
      board[r.difficulty] = {
        bestScore: r.best_score,
        bestLevel: r.best_level,
        bestRound: r.best_round,
        bestKills: r.best_kills,
        bestBtc: r.best_btc,
      };
    }
  }
  return board;
}

async function getAuthUser(
  db: D1Database,
  req: Request
): Promise<{ id: number; username: string } | null> {
  const authHeader = req.headers.get('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;

  const row = await db
    .prepare(
      'SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?'
    )
    .bind(token)
    .first<{ id: number; username: string }>();

  return row || null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    // Non-API requests are served directly from Vite static assets (dist/)
    if (!path.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    if (path === '/api/health') {
      return json({ ok: Boolean(env.DB), service: 'zomvibe-worker' });
    }

    if (!env.DB) {
      return json({ error: 'D1 database binding (DB) is not configured yet.' }, 503);
    }

    // POST /api/auth/register
    if (path === '/api/auth/register' && method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        username?: string;
        password?: string;
      };
      const username = (body.username || '').trim();
      const password = body.password || '';

      if (!/^[a-zA-Z0-9_-]{3,20}$/.test(username)) {
        return json({ error: 'Username must be 3-20 characters (letters, numbers, _ or -).' }, 400);
      }
      if (password.length < 4) {
        return json({ error: 'Password must be at least 4 characters.' }, 400);
      }

      const existing = await env.DB.prepare('SELECT id FROM users WHERE username = ?')
        .bind(username)
        .first();
      if (existing) {
        return json({ error: 'That username is already taken.' }, 409);
      }

      const salt = new Uint8Array(16);
      crypto.getRandomValues(salt);
      const saltHex = toHex(salt);
      const hashHex = await hashPassword(password, saltHex);

      const insertRes = await env.DB.prepare(
        'INSERT INTO users (username, password_hash, salt) VALUES (?, ?, ?)'
      )
        .bind(username, hashHex, saltHex)
        .run();

      const userId = insertRes.meta.last_row_id;
      if (!userId) return json({ error: 'Failed to create account.' }, 500);

      const tokenBytes = new Uint8Array(24);
      crypto.getRandomValues(tokenBytes);
      const token = toHex(tokenBytes);

      await env.DB.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)')
        .bind(token, userId)
        .run();

      const highScores = await loadUserBoard(env.DB, userId);
      return json({ token, username, highScores }, 201);
    }

    // POST /api/auth/login
    if (path === '/api/auth/login' && method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        username?: string;
        password?: string;
      };
      const username = (body.username || '').trim();
      const password = body.password || '';

      const user = await env.DB.prepare(
        'SELECT id, username, password_hash, salt FROM users WHERE username = ?'
      )
        .bind(username)
        .first<{ id: number; username: string; password_hash: string; salt: string }>();

      if (!user) {
        return json({ error: 'Invalid username or password.' }, 401);
      }

      const candidateHash = await hashPassword(password, user.salt);
      if (candidateHash !== user.password_hash) {
        return json({ error: 'Invalid username or password.' }, 401);
      }

      const tokenBytes = new Uint8Array(24);
      crypto.getRandomValues(tokenBytes);
      const token = toHex(tokenBytes);

      await env.DB.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)')
        .bind(token, user.id)
        .run();

      const highScores = await loadUserBoard(env.DB, user.id);
      return json({ token, username: user.username, highScores });
    }

    // GET /api/auth/me
    if (path === '/api/auth/me' && method === 'GET') {
      const user = await getAuthUser(env.DB, request);
      if (!user) return json({ error: 'Unauthorized' }, 401);
      const highScores = await loadUserBoard(env.DB, user.id);
      return json({ username: user.username, highScores });
    }

    // POST /api/scores
    if (path === '/api/scores' && method === 'POST') {
      const user = await getAuthUser(env.DB, request);
      if (!user) return json({ error: 'Unauthorized' }, 401);

      const body = (await request.json().catch(() => ({}))) as {
        difficulty?: string;
        bestScore?: number;
        bestLevel?: number;
        bestRound?: number;
        bestKills?: number;
        bestBtc?: number;
      };

      const diff = body.difficulty;
      if (diff !== 'normal' && diff !== 'hard' && diff !== 'ultrahard') {
        return json({ error: 'Invalid difficulty.' }, 400);
      }

      const score = Math.max(0, Math.floor(Number(body.bestScore) || 0));
      const level = Math.max(1, Math.floor(Number(body.bestLevel) || 1));
      const round = Math.max(1, Math.floor(Number(body.bestRound) || 1));
      const kills = Math.max(0, Math.floor(Number(body.bestKills) || 0));
      const btc = Math.max(0, Number(body.bestBtc) || 0);

      await env.DB.prepare(
        `INSERT INTO high_scores (user_id, difficulty, best_score, best_level, best_round, best_kills, best_btc, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(user_id, difficulty) DO UPDATE SET
           best_score = MAX(high_scores.best_score, excluded.best_score),
           best_level = MAX(high_scores.best_level, excluded.best_level),
           best_round = MAX(high_scores.best_round, excluded.best_round),
           best_kills = MAX(high_scores.best_kills, excluded.best_kills),
           best_btc   = MAX(high_scores.best_btc, excluded.best_btc),
           updated_at = datetime('now')`
      )
        .bind(user.id, diff, score, level, round, kills, btc)
        .run();

      return json({ ok: true });
    }

    // GET /api/leaderboard?difficulty=normal|hard|ultrahard
    if (path === '/api/leaderboard' && method === 'GET') {
      const diff = url.searchParams.get('difficulty') || 'normal';
      if (diff !== 'normal' && diff !== 'hard' && diff !== 'ultrahard') {
        return json({ error: 'Invalid difficulty.' }, 400);
      }

      const rows = await env.DB.prepare(
        `SELECT u.username, h.difficulty, h.best_score, h.best_level, h.best_round, h.best_kills, h.updated_at
         FROM high_scores h
         JOIN users u ON u.id = h.user_id
         WHERE h.difficulty = ? AND h.best_score > 0
         ORDER BY h.best_score DESC
         LIMIT 15`
      )
        .bind(diff)
        .all<{
          username: string;
          difficulty: string;
          best_score: number;
          best_level: number;
          best_round: number;
          best_kills: number;
          updated_at: string;
        }>();

      const entries = (rows.results || []).map((r) => ({
        username: r.username,
        difficulty: r.difficulty,
        bestScore: r.best_score,
        bestLevel: r.best_level,
        bestRound: r.best_round,
        bestKills: r.best_kills,
        updatedAt: r.updated_at,
      }));

      return json({ entries });
    }

    return json({ error: 'Not found' }, 404);
  },
};
