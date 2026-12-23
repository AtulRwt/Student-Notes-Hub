import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import bcrypt from 'bcrypt';

// Configure test env BEFORE loading src/index.ts (which runs dotenv + getJwtSecret + rateLimiters)
const TEST_JWT_SECRET = 'test-jwt-secret-for-security-suite-32bytes!';
process.env.JWT_SECRET = TEST_JWT_SECRET;
process.env.ALLOWED_ORIGINS = 'http://localhost:5173,https://trusted.example.com';
process.env.AUTH_RATE_LIMIT_MAX = '2';
process.env.AI_RATE_LIMIT_MAX = '2';
process.env.NODE_ENV = 'test';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app, httpServer, io, prisma } = require('../src/index') as typeof import('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const {
  getJwtSecret,
  signToken,
  verifyToken,
  extractBearerToken,
  getOptionalUserId,
} = require('../src/utils/jwt') as typeof import('../src/utils/jwt');

const BACKEND_ROOT = resolve(__dirname, '..');

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    if (statSync(fullPath).isDirectory()) {
      results.push(...collectTsFiles(fullPath));
    } else if (entry.endsWith('.ts')) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('Backend Security — Startup, JWT, Passwords, CORS, Helmet, Rate Limit', () => {
  let baseUrl = '';

  before(async () => {
    await new Promise<void>((resolveListen) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolveListen();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolveClose) => {
      io.close(() => resolveClose());
    });
  });

  describe('1. Startup fail-fast & centralized JWT', () => {
    it('fails fast with non-zero exit when JWT_SECRET is missing/empty in isolated cwd', () => {
      const emptyCwd = mkdtempSync(join(tmpdir(), 'backend-jwt-check-'));
      try {
        const entryTs = resolve(BACKEND_ROOT, 'src/index.ts');
        const tsNodeReg = resolve(BACKEND_ROOT, 'node_modules/ts-node/register/transpile-only');
        const envWithoutSecret = {
          ...process.env,
          JWT_SECRET: '',
          TS_NODE_PROJECT: resolve(BACKEND_ROOT, 'tsconfig.json'),
        };

        const result = spawnSync(process.execPath, ['-r', tsNodeReg, entryTs], {
          cwd: emptyCwd,
          env: envWithoutSecret,
          encoding: 'utf8',
          timeout: 45000,
        });

        assert.notEqual(result.status, 0, 'startup must fail with non-zero exit when JWT_SECRET is empty');
        assert.match(
          `${result.stderr}\n${result.stdout}`,
          /JWT_SECRET/,
          'error output should reference missing JWT_SECRET'
        );
      } finally {
        rmSync(emptyCwd, { recursive: true, force: true });
      }
    });

    it('getJwtSecret throws when missing/blank and signToken/verifyToken round-trip consistently', () => {
      const savedSecret = process.env.JWT_SECRET;
      try {
        process.env.JWT_SECRET = '';
        assert.throws(() => getJwtSecret(), /JWT_SECRET/);
        process.env.JWT_SECRET = '   ';
        assert.throws(() => getJwtSecret(), /JWT_SECRET/);
      } finally {
        process.env.JWT_SECRET = savedSecret;
      }

      const token = signToken({ id: 'user-1', email: 'u1@example.com', role: 'user' });
      const decoded = verifyToken(token);
      assert.equal(decoded.id, 'user-1');
      assert.equal(decoded.email, 'u1@example.com');
      assert.equal(decoded.role, 'user');

      assert.throws(() => verifyToken(`${token}tampered`));
      assert.equal(extractBearerToken(`Bearer ${token}`), token);
      assert.equal(extractBearerToken('Basic abc'), null);
      assert.equal(
        getOptionalUserId({ headers: { authorization: `Bearer ${token}` } } as never),
        'user-1'
      );
      assert.equal(getOptionalUserId({ headers: {} } as never), null);
    });

    it('contains zero "default-secret" literals across backend/src', () => {
      const files = collectTsFiles(resolve(BACKEND_ROOT, 'src'));
      for (const file of files) {
        const content = readFileSync(file, 'utf8');
        assert.ok(
          !content.includes('default-secret'),
          `Found forbidden 'default-secret' literal in ${file}`
        );
      }
    });
  });

  describe('2. Passwords & Registration Validation', () => {
    it('settings.ts rejects plaintext stored password even when equal to oldPassword and emits no password length logs', async () => {
      const settingsSource = readFileSync(resolve(BACKEND_ROOT, 'src/routes/settings.ts'), 'utf8');
      assert.ok(!settingsSource.includes('storedPassword === providedPassword'));
      assert.ok(!/console\.log\([^)]*password[^)]*length/i.test(settingsSource));

      const originalFindUnique = prisma.user.findUnique;
      const originalUpdate = prisma.user.update;
      const originalLog = console.log;
      const loggedMessages: string[] = [];

      console.log = (...args: unknown[]) => {
        loggedMessages.push(args.map(String).join(' '));
      };

      try {
        const token = signToken({ id: 'u-pw', email: 'pw@example.com', role: 'user' });
        let currentStoredPassword = 'PlaintextPassword123';

        (prisma.user as unknown as Record<string, unknown>).findUnique = async (args: {
          where?: { id?: string; email?: string };
        }) => {
          if (args?.where?.id === 'u-pw') {
            return {
              id: 'u-pw',
              email: 'pw@example.com',
              name: 'PW User',
              role: 'user',
              password: currentStoredPassword,
            };
          }
          return null;
        };

        let updatedPasswordHash = '';
        (prisma.user as unknown as Record<string, unknown>).update = async (args: {
          data?: { password?: string };
        }) => {
          updatedPasswordHash = args?.data?.password || '';
          return { id: 'u-pw', email: 'pw@example.com', name: 'PW User' };
        };

        // 1. Plaintext stored password equal to oldPassword MUST be rejected
        const plaintextRes = await fetch(`${baseUrl}/api/settings/account`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            password: {
              oldPassword: 'PlaintextPassword123',
              newPassword: 'NewStrongPassword123!',
            },
          }),
        });
        assert.equal(plaintextRes.status, 400);
        const plaintextBody = (await plaintextRes.json()) as { error?: string };
        assert.equal(plaintextBody.error, 'Current password is incorrect');
        assert.equal(updatedPasswordHash, '');

        // 2. Valid bcrypt hash MUST succeed and store a new bcrypt hash
        currentStoredPassword = await bcrypt.hash('OldStrongPassword123!', 4);
        const validRes = await fetch(`${baseUrl}/api/settings/account`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            password: {
              oldPassword: 'OldStrongPassword123!',
              newPassword: 'NewStrongPassword123!',
            },
          }),
        });
        assert.equal(validRes.status, 200);
        assert.ok(updatedPasswordHash.startsWith('$2'));
        assert.equal(await bcrypt.compare('NewStrongPassword123!', updatedPasswordHash), true);

        const joinedLogs = loggedMessages.join('\n');
        assert.ok(!joinedLogs.includes('OldStrongPassword123!'));
        assert.ok(!joinedLogs.includes('NewStrongPassword123!'));
        assert.ok(!/password\s*length/i.test(joinedLogs));
      } finally {
        prisma.user.findUnique = originalFindUnique;
        prisma.user.update = originalUpdate;
        console.log = originalLog;
      }
    });

    it('POST /api/auth/register rejects < 8 char passwords and accepts >= 8 char passwords without allowing role escalation', async () => {
      const originalFindUnique = prisma.user.findUnique;
      const originalCreate = prisma.user.create;

      try {
        (prisma.user as unknown as Record<string, unknown>).findUnique = async () => null;
        let createdData: Record<string, unknown> | undefined;
        (prisma.user as unknown as Record<string, unknown>).create = async (args: {
          data: Record<string, unknown>;
        }) => {
          createdData = args.data;
          return {
            id: 'new-user-1',
            email: args.data.email,
            name: args.data.name,
            password: args.data.password,
            role: 'user',
          };
        };

        const shortRes = await fetch(`${baseUrl}/api/auth/register`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-For': '10.0.1.1',
          },
          body: JSON.stringify({
            email: 'short@example.com',
            password: 'short7!',
            name: 'Short User',
          }),
        });
        assert.equal(shortRes.status, 400);

        const okRes = await fetch(`${baseUrl}/api/auth/register`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-For': '10.0.1.2',
          },
          body: JSON.stringify({
            email: 'valid@example.com',
            password: 'ValidPassword123!',
            name: 'Valid User',
            role: 'admin',
          }),
        });
        assert.equal(okRes.status, 201);
        const okBody = (await okRes.json()) as { token: string; user: { role?: string } };
        assert.equal(createdData?.role, undefined, 'register must not pass client-supplied role');
        assert.equal(verifyToken(okBody.token).role, 'user');
      } finally {
        prisma.user.findUnique = originalFindUnique;
        prisma.user.create = originalCreate;
      }
    });
  });

  describe('3. CORS, Helmet, & Rate Limiting', () => {
    it('rejects disallowed Origin on HTTP (403, no Access-Control-Allow-Origin) and honors ALLOWED_ORIGINS + Helmet headers', async () => {
      const blockedRes = await fetch(`${baseUrl}/health`, {
        headers: { Origin: 'https://evil.example' },
      });
      assert.equal(blockedRes.status, 403);
      assert.equal(blockedRes.headers.get('access-control-allow-origin'), null);

      const allowedRes = await fetch(`${baseUrl}/health`, {
        headers: { Origin: 'http://localhost:5173' },
      });
      assert.equal(allowedRes.status, 200);
      assert.equal(allowedRes.headers.get('access-control-allow-origin'), 'http://localhost:5173');
      assert.equal(allowedRes.headers.get('access-control-allow-credentials'), 'true');
      assert.equal(allowedRes.headers.get('x-content-type-options'), 'nosniff');
      assert.ok(allowedRes.headers.get('x-frame-options'));
    });

    it('rejects disallowed Origin on Socket.IO handshake and accepts ALLOWED_ORIGINS', async () => {
      const blockedSocketRes = await fetch(
        `${baseUrl}/socket.io/?EIO=4&transport=polling`,
        {
          headers: { Origin: 'https://evil.example' },
        }
      );
      assert.notEqual(blockedSocketRes.status, 200);
      assert.equal(blockedSocketRes.headers.get('access-control-allow-origin'), null);

      const allowedSocketRes = await fetch(
        `${baseUrl}/socket.io/?EIO=4&transport=polling`,
        {
          headers: { Origin: 'http://localhost:5173' },
        }
      );
      assert.equal(allowedSocketRes.status, 200);
      assert.equal(
        allowedSocketRes.headers.get('access-control-allow-origin'),
        'http://localhost:5173'
      );
      assert.equal(allowedSocketRes.headers.get('access-control-allow-credentials'), 'true');
    });

    it('enforces 429 rate limiting on /api/auth/login, /api/auth/register, /api/notes/:id/summarize, and /api/upload/extract-metadata', async () => {
      const originalFindUnique = prisma.user.findUnique;
      const originalNoteFindUnique = prisma.note.findUnique;

      try {
        const authUser = {
          id: 'rate-user-1',
          email: 'rate@example.com',
          name: 'Rate User',
          role: 'user',
          password: null,
        };

        (prisma.user as unknown as Record<string, unknown>).findUnique = async (args: {
          where?: { id?: string; email?: string };
        }) => {
          if (args?.where?.id === 'rate-user-1') return authUser;
          return null;
        };
        (prisma.note as unknown as Record<string, unknown>).findUnique = async () => null;

        const token = signToken({ id: 'rate-user-1', email: 'rate@example.com', role: 'user' });

        // /api/auth/login (AUTH_RATE_LIMIT_MAX=2)
        for (let i = 0; i < 2; i++) {
          const r = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Forwarded-For': '10.10.0.1',
            },
            body: JSON.stringify({ email: 'nope@example.com', password: 'password123' }),
          });
          assert.notEqual(r.status, 429);
        }
        const loginLimited = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-For': '10.10.0.1',
          },
          body: JSON.stringify({ email: 'nope@example.com', password: 'password123' }),
        });
        assert.equal(loginLimited.status, 429);

        // /api/auth/register (AUTH_RATE_LIMIT_MAX=2)
        for (let i = 0; i < 2; i++) {
          const r = await fetch(`${baseUrl}/api/auth/register`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Forwarded-For': '10.10.0.2',
            },
            body: JSON.stringify({ email: 'bad', password: '123', name: 'A' }),
          });
          assert.notEqual(r.status, 429);
        }
        const registerLimited = await fetch(`${baseUrl}/api/auth/register`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-For': '10.10.0.2',
          },
          body: JSON.stringify({ email: 'bad', password: '123', name: 'A' }),
        });
        assert.equal(registerLimited.status, 429);

        // /api/notes/:id/summarize (AI_RATE_LIMIT_MAX=2)
        for (let i = 0; i < 2; i++) {
          const r = await fetch(`${baseUrl}/api/notes/missing-note/summarize`, {
            headers: {
              Authorization: `Bearer ${token}`,
              'X-Forwarded-For': '10.10.0.3',
            },
          });
          assert.equal(r.status, 404);
        }
        const summarizeLimited = await fetch(`${baseUrl}/api/notes/missing-note/summarize`, {
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Forwarded-For': '10.10.0.3',
          },
        });
        assert.equal(summarizeLimited.status, 429);

        // /api/upload/extract-metadata (AI_RATE_LIMIT_MAX=2)
        for (let i = 0; i < 2; i++) {
          const r = await fetch(`${baseUrl}/api/upload/extract-metadata`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'X-Forwarded-For': '10.10.0.4',
            },
          });
          assert.equal(r.status, 400);
        }
        const extractLimited = await fetch(`${baseUrl}/api/upload/extract-metadata`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Forwarded-For': '10.10.0.4',
          },
        });
        assert.equal(extractLimited.status, 429);
      } finally {
        prisma.user.findUnique = originalFindUnique;
        prisma.note.findUnique = originalNoteFindUnique;
      }
    });
  });

  it('app export is a valid express application', () => {
    assert.equal(typeof app, 'function');
  });
});
