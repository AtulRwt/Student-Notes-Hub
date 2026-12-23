import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import https from 'https';
import type { IncomingMessage } from 'http';

process.env.JWT_SECRET = 'test-jwt-secret-for-security-suite-32bytes!';
process.env.ALLOWED_ORIGINS = 'http://localhost:5173';
process.env.NODE_ENV = 'test';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { httpServer, io, prisma } = require('../src/index') as typeof import('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { signToken } = require('../src/utils/jwt') as typeof import('../src/utils/jwt');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const cloudinary = require('../src/config/cloudinary').default as typeof import('../src/config/cloudinary').default;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { geminiService } = require('../src/services/ai/gemini') as typeof import('../src/services/ai/gemini');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { formatFeedbackEmail, escapeHtml } = require('../src/services/emailService') as typeof import('../src/services/emailService');

const BACKEND_ROOT = resolve(__dirname, '..');

function makeUploadMultipart(filename: string, mimeType: string, content: Buffer | string, extraFields?: Record<string, string>): FormData {
  const form = new FormData();
  const bytes = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
  const blob = new Blob([new Uint8Array(bytes)], { type: mimeType });
  form.append('file', blob, filename);
  if (extraFields) {
    for (const [k, v] of Object.entries(extraFields)) {
      form.append(k, v);
    }
  }
  return form;
}

describe('Backend Security — Uploads, URL Validation, SSRF, Email Escaping', () => {
  let baseUrl = '';
  let token = '';

  const orig = {
    userFindUnique: prisma.user.findUnique,
    userUpdate: prisma.user.update,
    noteCreate: prisma.note.create,
    noteFindUnique: prisma.note.findUnique,
    noteUpdate: prisma.note.update,
    studyGroupFindUnique: prisma.studyGroup.findUnique,
    studyGroupSessionCreate: prisma.studyGroupSession.create,
    uploadStream: cloudinary.uploader.upload_stream,
    httpsGet: https.get,
  };

  before(async () => {
    token = signToken({ id: 'u-sec', email: 'sec@example.com', role: 'user' });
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

  afterEach(() => {
    prisma.user.findUnique = orig.userFindUnique;
    prisma.user.update = orig.userUpdate;
    prisma.note.create = orig.noteCreate;
    prisma.note.findUnique = orig.noteFindUnique;
    prisma.note.update = orig.noteUpdate;
    prisma.studyGroup.findUnique = orig.studyGroupFindUnique;
    prisma.studyGroupSession.create = orig.studyGroupSessionCreate;
    cloudinary.uploader.upload_stream = orig.uploadStream;
    https.get = orig.httpsGet;
  });

  after(async () => {
    await new Promise<void>((resolveClose) => {
      io.close(() => resolveClose());
    });
  });

  describe('6a. Upload Content Validation & SVG Removal', () => {
    it('upload.ts and notes.ts contain no SVG upload allowlists', () => {
      const uploadSrc = readFileSync(resolve(BACKEND_ROOT, 'src/routes/upload.ts'), 'utf8');
      const notesSrc = readFileSync(resolve(BACKEND_ROOT, 'src/routes/notes.ts'), 'utf8');
      assert.ok(!/image\/svg\+xml/i.test(uploadSrc));
      assert.ok(!/image\/svg\+xml/i.test(notesSrc));
    });

    it('rejects .svg, disguised SVG in .png, executable MZ in .png, and <script> in .txt; accepts valid PNG & PDF', async () => {
      let cloudinaryCallCount = 0;

      (prisma.user as unknown as Record<string, unknown>).findUnique = async () => ({
        id: 'u-sec',
        email: 'sec@example.com',
        name: 'Sec User',
        role: 'user',
      });

      (prisma.note as unknown as Record<string, unknown>).create = async (args: {
        data: Record<string, unknown>;
      }) => ({
        id: 'note-created-1',
        title: args.data.title,
        description: args.data.description,
        fileUrl: args.data.fileUrl,
        externalUrl: args.data.externalUrl ?? null,
        semester: args.data.semester,
        userId: 'u-sec',
      });

      (prisma.note as unknown as Record<string, unknown>).findUnique = async () => ({
        id: 'note-created-1',
        title: 'Valid Note',
        fileUrl: 'https://res.cloudinary.com/demo/image/upload/valid.png',
        user: { id: 'u-sec', name: 'Sec User', profileImage: null },
        tags: [],
      });

      cloudinary.uploader.upload_stream = ((
        _opts: unknown,
        cb?: (err: unknown, result?: { secure_url: string; public_id: string }) => void
      ) => {
        cloudinaryCallCount++;
        return {
          end: () => {
            cb?.(null, {
              secure_url: 'https://res.cloudinary.com/demo/image/upload/valid.png',
              public_id: 'valid',
            });
          },
        };
      }) as unknown as typeof cloudinary.uploader.upload_stream;

      const badCases: Array<[string, string, Buffer | string]> = [
        ['evil.svg', 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'],
        ['disguised.png', 'image/png', '<svg onload="alert(1)"></svg>'],
        ['payload.png', 'image/png', Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00])],
        ['xss.txt', 'text/plain', 'hello <script>alert(1)</script>'],
      ];

      for (const [filename, mime, content] of badCases) {
        // Test /api/upload
        const uploadRes = await fetch(`${baseUrl}/api/upload`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: makeUploadMultipart(filename, mime, content),
        });
        assert.equal(uploadRes.status, 400, `/api/upload must reject ${filename}`);

        // Test /api/notes
        const noteRes = await fetch(`${baseUrl}/api/notes`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: makeUploadMultipart(filename, mime, content, {
            title: 'Test Note',
            description: 'Desc',
            semester: 'Sem 1',
            tags: '[]',
          }),
        });
        assert.equal(noteRes.status, 400, `/api/notes must reject ${filename}`);
      }

      assert.equal(cloudinaryCallCount, 0, 'rejected files must never reach Cloudinary');

      // Valid PNG magic bytes
      const validPng = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      ]);
      const pngUpload = await fetch(`${baseUrl}/api/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: makeUploadMultipart('valid.png', 'image/png', validPng),
      });
      assert.equal(pngUpload.status, 200);

      // Valid PDF magic bytes
      const validPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n', 'utf8');
      const pdfNote = await fetch(`${baseUrl}/api/notes`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: makeUploadMultipart('lecture.pdf', 'application/pdf', validPdf, {
          title: 'Valid PDF Note',
          description: 'Clean PDF',
          semester: 'Sem 1',
          tags: '[]',
        }),
      });
      assert.equal(pdfNote.status, 201);
      assert.equal(cloudinaryCallCount, 2);
    });
  });

  describe('6b. URL Scheme Validation (notes, studyGroups, auth)', () => {
    it('rejects javascript: and data: URLs in notes, studyGroups, and auth profile', async () => {
      (prisma.user as unknown as Record<string, unknown>).findUnique = async () => ({
        id: 'u-sec',
        email: 'sec@example.com',
        name: 'Sec User',
        role: 'user',
      });

      (prisma.user as unknown as Record<string, unknown>).update = async (args: {
        data: Record<string, unknown>;
      }) => ({
        id: 'u-sec',
        email: 'sec@example.com',
        name: 'Sec User',
        socialLinks: args.data.socialLinks,
      });

      (prisma.studyGroup as unknown as Record<string, unknown>).findUnique = async () => ({
        id: 'grp-1',
        createdById: 'u-sec',
        members: [{ role: 'admin' }],
      });

      (prisma.studyGroupSession as unknown as Record<string, unknown>).create = async (args: {
        data: Record<string, unknown>;
      }) => ({
        id: 'sess-1',
        ...args.data,
        createdBy: { id: 'u-sec', name: 'Sec User', profileImage: null },
      });

      for (const badUrl of ['javascript:alert(1)', 'data:text/html,<script>1</script>']) {
        // notes.ts POST /
        const noteRes = await fetch(`${baseUrl}/api/notes`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            title: 'Bad Link Note',
            description: 'Desc',
            externalUrl: badUrl,
            semester: 'Sem 1',
            tags: [],
          }),
        });
        assert.equal(noteRes.status, 400, `notes POST must reject ${badUrl}`);

        // studyGroups.ts POST /:id/sessions
        const sessRes = await fetch(`${baseUrl}/api/study-groups/grp-1/sessions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            title: 'Session',
            scheduledAt: '2026-12-30T10:00:00.000Z',
            meetingUrl: badUrl,
          }),
        });
        assert.equal(sessRes.status, 400, `studyGroups session POST must reject ${badUrl}`);

        // auth.ts PUT /profile socialLinks
        const profRes = await fetch(`${baseUrl}/api/auth/profile`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            socialLinks: JSON.stringify({ github: badUrl }),
          }),
        });
        assert.equal(profRes.status, 400, `auth PUT /profile must reject ${badUrl}`);
      }

      // Valid https:// URLs succeed
      const okSess = await fetch(`${baseUrl}/api/study-groups/grp-1/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: 'Valid Session',
          scheduledAt: '2026-12-30T10:00:00.000Z',
          meetingUrl: 'https://meet.example.com/room-1',
        }),
      });
      assert.equal(okSess.status, 201);

      const okProf = await fetch(`${baseUrl}/api/auth/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          socialLinks: JSON.stringify({ github: 'https://github.com/octocat' }),
        }),
      });
      assert.equal(okProf.status, 200);
    });
  });

  describe('6c. SSRF Protection & Key Log Removal (gemini.ts)', () => {
    it('contains zero GEMINI_API_KEY prefix/length debug logs', () => {
      const geminiSrc = readFileSync(resolve(BACKEND_ROOT, 'src/services/ai/gemini.ts'), 'utf8');
      assert.ok(!geminiSrc.includes('ENV DEBUG:'));
      assert.ok(!/apiKey\.length|GEMINI_API_KEY.*substring/i.test(geminiSrc));
    });

    it('downloadFile and fetchAsBase64 reject http://, metadata IP, evil host, and untrusted redirects; accept trusted res.cloudinary.com', async () => {
      const svc = geminiService as unknown as {
        downloadFile: (url: string, destPath: string) => Promise<void>;
        fetchAsBase64: (url: string) => Promise<{ base64: string; mimeType: string }>;
      };

      const tempDir = mkdtempSync(join(tmpdir(), 'gemini-ssrf-test-'));
      try {
        const blockedUrls = [
          'http://res.cloudinary.com/demo/image/upload/sample.pdf',
          'https://169.254.169.254/latest/meta-data/',
          'https://localhost/secret.pdf',
          'https://evil.com/payload.pdf',
        ];

        for (const bad of blockedUrls) {
          await assert.rejects(
            () => svc.fetchAsBase64(bad),
            /Untrusted/,
            `fetchAsBase64 must reject ${bad}`
          );
          await assert.rejects(
            () => svc.downloadFile(bad, join(tempDir, 'out.bin')),
            /Untrusted/,
            `downloadFile must reject ${bad}`
          );
        }

        // Stub https.get to test redirects and valid res.cloudinary.com response without external network
        let redirectTarget = 'https://evil.com/steal.pdf';
        https.get = ((urlObj: URL, _opts: unknown, cb: (res: IncomingMessage) => void) => {
          const req = new EventEmitter() as EventEmitter & {
            setTimeout: (ms: number, fn: () => void) => void;
            destroy: (err?: Error) => void;
          };
          req.setTimeout = () => undefined;
          req.destroy = () => undefined;

          queueMicrotask(() => {
            if (urlObj.pathname.includes('redirect')) {
              const res = new PassThrough() as unknown as IncomingMessage;
              res.statusCode = 302;
              res.headers = { location: redirectTarget };
              cb(res);
              (res as unknown as PassThrough).end();
              return;
            }

            const res = new PassThrough() as unknown as IncomingMessage;
            res.statusCode = 200;
            res.headers = { 'content-type': 'text/plain; charset=utf-8' };
            cb(res);
            setImmediate(() => {
              (res as unknown as PassThrough).end(Buffer.from('trusted-pdf-bytes', 'utf8'));
            });
          });

          return req as unknown as ReturnType<typeof https.get>;
        }) as unknown as typeof https.get;

        // 1. Absolute redirect to evil.com
        redirectTarget = 'https://evil.com/steal.pdf';
        await assert.rejects(
          () => svc.fetchAsBase64('https://res.cloudinary.com/demo/redirect-abs'),
          /Untrusted/
        );

        // 2. Protocol-relative redirect to metadata IP
        redirectTarget = '//169.254.169.254/latest/meta-data/';
        await assert.rejects(
          () => svc.downloadFile('https://res.cloudinary.com/demo/redirect-rel', join(tempDir, 'r.bin')),
          /Untrusted/
        );

        // 3. Valid direct response from res.cloudinary.com
        const fetched = await svc.fetchAsBase64('https://res.cloudinary.com/demo/raw/upload/test.txt');
        assert.equal(fetched.mimeType, 'text/plain');
        assert.equal(Buffer.from(fetched.base64, 'base64').toString('utf8'), 'trusted-pdf-bytes');

        const destFile = join(tempDir, 'downloaded.txt');
        await svc.downloadFile('https://res.cloudinary.com/demo/raw/upload/test.txt', destFile);
        assert.equal(readFileSync(destFile, 'utf8'), 'trusted-pdf-bytes');
      } finally {
        rmSync(tempDir, { recursive: true, force: true });
      }
    });
  });

  describe('6d. Email HTML Escaping & Header Injection Prevention (emailService.ts)', () => {
    it('escapes HTML special characters in feedback fields and strips CR/LF from subject', () => {
      assert.equal(escapeHtml(`<script>"'&</script>`), '&lt;script&gt;&quot;&#39;&amp;&lt;/script&gt;');

      const email = formatFeedbackEmail({
        name: `<img src=x onerror="alert('xss')">`,
        email: `attacker+tag@example.com`,
        category: `Bug\r\nBcc: victim@example.com`,
        rating: 5,
        message: `<script>alert("pwn")</script> & 'more'`,
        emailTo: 'support@example.com',
        createdAt: '2026-12-23T00:00:00.000Z',
      });

      assert.ok(!email.subject.includes('\r') && !email.subject.includes('\n'));
      const html = email.html || '';
      assert.ok(!html.includes('<script>'));
      assert.ok(!html.includes('<img '));
      assert.ok(html.includes('&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;'));
      assert.ok(html.includes('&lt;script&gt;alert(&quot;pwn&quot;)&lt;/script&gt; &amp; &#39;more&#39;'));
      assert.ok(html.includes('Bug Bcc: victim@example.com'));
    });
  });
});
