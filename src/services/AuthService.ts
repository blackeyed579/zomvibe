import { DifficultyMode, HighScoreBoard, HighScoreRecord } from '../state/GameState';

export interface UserProfile {
  username: string;
  isGuest: boolean;
  highScores: HighScoreBoard;
}

export interface LeaderboardEntry {
  username: string;
  difficulty: DifficultyMode;
  bestScore: number;
  bestLevel: number;
  bestRound: number;
  bestKills: number;
  updatedAt?: string;
}

interface StoredLocalAccount {
  username: string;
  saltHex: string;
  hashHex: string;
  highScores: HighScoreBoard;
  updatedAt: string;
}

const LOCAL_ACCOUNTS_KEY = 'zomvibe_accounts_v1';
const LOCAL_SESSION_KEY = 'zomvibe_active_user_v1';
const AUTH_TOKEN_KEY = 'zomvibe_auth_token_v1';

function createEmptyBoard(): HighScoreBoard {
  const empty = (): HighScoreRecord => ({
    bestScore: 0,
    bestLevel: 1,
    bestRound: 1,
    bestKills: 0,
    bestBtc: 0,
  });
  return { normal: empty(), hard: empty(), ultrahard: empty() };
}

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPasswordPBKDF2(password: string, saltHex: string): Promise<string> {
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

/**
 * AuthService manages user accounts, login/registration with username & password,
 * and persistent high-score sync.
 *
 * - Automatically uses the Cloudflare Pages Functions + D1 backend (/api/*) on zomvibe.com.
 * - Transparently falls back to local PBKDF2-SHA256 browser storage during local Vite dev.
 */
export class AuthService {
  public currentUser: UserProfile | null = null;
  public backendAvailable = false;

  private async fetchWithTimeout(
    input: RequestInfo | URL,
    init: RequestInit = {},
    timeoutMs = 2500
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(input, { ...init, signal: controller.signal });
    } finally {
      window.clearTimeout(timer);
    }
  }

  public async init(): Promise<UserProfile | null> {
    // Check if production /api backend is online (bounded 2.5s timeout so Safari never stalls)
    try {
      const res = await this.fetchWithTimeout('/api/health', { method: 'GET' }, 2500);
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean };
        this.backendAvailable = Boolean(data.ok);
      }
    } catch {
      this.backendAvailable = false;
    }

    if (this.backendAvailable) {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      if (token) {
        try {
          const res = await this.fetchWithTimeout(
            '/api/auth/me',
            { headers: { Authorization: `Bearer ${token}` } },
            2500
          );
          if (res.ok) {
            const data = (await res.json()) as { username: string; highScores: HighScoreBoard };
            this.currentUser = {
              username: data.username,
              isGuest: false,
              highScores: data.highScores,
            };
            return this.currentUser;
          }
          localStorage.removeItem(AUTH_TOKEN_KEY);
        } catch {
          // Ignore network blip
        }
      }
      return null;
    }

    // Local fallback session restore
    const savedUsername = localStorage.getItem(LOCAL_SESSION_KEY);
    if (savedUsername) {
      const accounts = this.loadLocalAccounts();
      const acc = accounts[savedUsername.toLowerCase()];
      if (acc) {
        this.currentUser = {
          username: acc.username,
          isGuest: false,
          highScores: acc.highScores,
        };
        return this.currentUser;
      }
    }
    return null;
  }

  public async register(
    username: string,
    password: string
  ): Promise<{ ok: boolean; error?: string; user?: UserProfile }> {
    const cleanName = username.trim();
    if (!/^[a-zA-Z0-9_-]{3,20}$/.test(cleanName)) {
      return {
        ok: false,
        error: 'Username must be 3–20 characters (letters, numbers, _ or -).',
      };
    }
    if (password.length < 4) {
      return { ok: false, error: 'Password must be at least 4 characters.' };
    }

    if (this.backendAvailable) {
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: cleanName, password }),
        });
        const data = (await res.json()) as {
          error?: string;
          token?: string;
          username?: string;
          highScores?: HighScoreBoard;
        };
        if (!res.ok || !data.token || !data.username) {
          return { ok: false, error: data.error || 'Registration failed.' };
        }
        localStorage.setItem(AUTH_TOKEN_KEY, data.token);
        this.currentUser = {
          username: data.username,
          isGuest: false,
          highScores: data.highScores || createEmptyBoard(),
        };
        return { ok: true, user: this.currentUser };
      } catch {
        return { ok: false, error: 'Network error connecting to ZomVibe server.' };
      }
    }

    // Local PBKDF2-SHA256 fallback
    const accounts = this.loadLocalAccounts();
    const key = cleanName.toLowerCase();
    if (accounts[key]) {
      return { ok: false, error: 'That username is already registered. Try logging in!' };
    }

    const salt = new Uint8Array(16);
    crypto.getRandomValues(salt);
    const saltHex = toHex(salt);
    const hashHex = await hashPasswordPBKDF2(password, saltHex);

    const newAcc: StoredLocalAccount = {
      username: cleanName,
      saltHex,
      hashHex,
      highScores: createEmptyBoard(),
      updatedAt: new Date().toISOString(),
    };
    accounts[key] = newAcc;
    this.saveLocalAccounts(accounts);
    localStorage.setItem(LOCAL_SESSION_KEY, cleanName);

    this.currentUser = {
      username: cleanName,
      isGuest: false,
      highScores: newAcc.highScores,
    };
    return { ok: true, user: this.currentUser };
  }

  public async login(
    username: string,
    password: string
  ): Promise<{ ok: boolean; error?: string; user?: UserProfile }> {
    const cleanName = username.trim();
    if (!cleanName || !password) {
      return { ok: false, error: 'Please enter both username and password.' };
    }

    if (this.backendAvailable) {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: cleanName, password }),
        });
        const data = (await res.json()) as {
          error?: string;
          token?: string;
          username?: string;
          highScores?: HighScoreBoard;
        };
        if (!res.ok || !data.token || !data.username) {
          return { ok: false, error: data.error || 'Invalid username or password.' };
        }
        localStorage.setItem(AUTH_TOKEN_KEY, data.token);
        this.currentUser = {
          username: data.username,
          isGuest: false,
          highScores: data.highScores || createEmptyBoard(),
        };
        return { ok: true, user: this.currentUser };
      } catch {
        return { ok: false, error: 'Network error connecting to ZomVibe server.' };
      }
    }

    // Local PBKDF2-SHA256 verification
    const accounts = this.loadLocalAccounts();
    const acc = accounts[cleanName.toLowerCase()];
    if (!acc) {
      return { ok: false, error: 'Account not found. Switch to Sign Up to create it.' };
    }
    const candidateHash = await hashPasswordPBKDF2(password, acc.saltHex);
    if (candidateHash !== acc.hashHex) {
      return { ok: false, error: 'Incorrect password. Please try again.' };
    }

    localStorage.setItem(LOCAL_SESSION_KEY, acc.username);
    this.currentUser = {
      username: acc.username,
      isGuest: false,
      highScores: acc.highScores,
    };
    return { ok: true, user: this.currentUser };
  }

  public loginAsGuest(): UserProfile {
    this.currentUser = {
      username: 'Guest Commander',
      isGuest: true,
      highScores: createEmptyBoard(),
    };
    return this.currentUser;
  }

  public logout(): void {
    localStorage.removeItem(LOCAL_SESSION_KEY);
    localStorage.removeItem(AUTH_TOKEN_KEY);
    this.currentUser = null;
  }

  public async syncHighScores(
    difficulty: DifficultyMode,
    record: HighScoreRecord,
    fullBoard: HighScoreBoard
  ): Promise<void> {
    if (!this.currentUser || this.currentUser.isGuest) return;
    this.currentUser.highScores = fullBoard;

    if (this.backendAvailable) {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      if (!token) return;
      try {
        await fetch('/api/scores', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ difficulty, ...record }),
        });
      } catch {
        // Silent retry on next score event
      }
      return;
    }

    const accounts = this.loadLocalAccounts();
    const key = this.currentUser.username.toLowerCase();
    if (accounts[key]) {
      accounts[key].highScores = fullBoard;
      accounts[key].updatedAt = new Date().toISOString();
      this.saveLocalAccounts(accounts);
    }
  }

  public async getLeaderboard(difficulty: DifficultyMode): Promise<LeaderboardEntry[]> {
    if (this.backendAvailable) {
      try {
        const res = await fetch(`/api/leaderboard?difficulty=${difficulty}`);
        if (res.ok) {
          const data = (await res.json()) as { entries: LeaderboardEntry[] };
          return data.entries || [];
        }
      } catch {
        // Fall through to local
      }
    }

    const accounts = this.loadLocalAccounts();
    const list: LeaderboardEntry[] = Object.values(accounts)
      .map((acc) => {
        const rec = acc.highScores[difficulty];
        return {
          username: acc.username,
          difficulty,
          bestScore: rec?.bestScore || 0,
          bestLevel: rec?.bestLevel || 1,
          bestRound: rec?.bestRound || 1,
          bestKills: rec?.bestKills || 0,
          updatedAt: acc.updatedAt,
        };
      })
      .filter((e) => e.bestScore > 0)
      .sort((a, b) => b.bestScore - a.bestScore)
      .slice(0, 10);

    return list;
  }

  private loadLocalAccounts(): Record<string, StoredLocalAccount> {
    try {
      const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
      return raw ? (JSON.parse(raw) as Record<string, StoredLocalAccount>) : {};
    } catch {
      return {};
    }
  }

  private saveLocalAccounts(accounts: Record<string, StoredLocalAccount>): void {
    try {
      localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
    } catch {
      // Ignore quota errors
    }
  }
}
