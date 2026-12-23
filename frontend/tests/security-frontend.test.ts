import { describe, it, before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';

import { highlightText, escapeRegExp } from '../src/utils/highlightText';
import { sanitizeHttpUrl } from '../src/utils/urlValidation';

const FRONTEND_ROOT = existsSync(resolve(process.cwd(), 'src'))
  ? process.cwd()
  : resolve(process.cwd(), 'frontend');

function readFrontendSource(relPath: string): string {
  return readFileSync(resolve(FRONTEND_ROOT, relPath), 'utf8');
}

// Install a minimal in-memory localStorage shim before importing Zustand stores/components
function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

if (typeof (globalThis as Record<string, unknown>).localStorage === 'undefined') {
  (globalThis as Record<string, unknown>).localStorage = createMemoryStorage();
}

describe('Frontend Security — highlightText & NoteCard (XSS & ReDoS)', () => {
  it('renders React JSX <mark> elements for matching terms', () => {
    const nodes = highlightText('Introduction to Security Engineering', 'security');
    const html = renderToStaticMarkup(React.createElement(React.Fragment, null, nodes));

    assert.match(html, /<mark\b[^>]*>Security<\/mark>/);
    assert.ok(html.includes('Introduction to '));
    assert.ok(html.includes(' Engineering'));
  });

  it('renders XSS payloads in text and searchTerm as escaped text rather than raw HTML', () => {
    const imgPayload = '<img src=x onerror=alert(1)>';
    const scriptPayload = '<script>alert(1)</script>';

    const nodesFromText = highlightText(`Note: ${imgPayload} and ${scriptPayload}`, 'Note');
    const htmlFromText = renderToStaticMarkup(
      React.createElement('div', null, nodesFromText)
    );

    assert.ok(!htmlFromText.includes('<img'), 'must not render raw <img> tag');
    assert.ok(!htmlFromText.includes('<script'), 'must not render raw <script> tag');
    assert.ok(htmlFromText.includes('&lt;img src=x onerror=alert(1)&gt;'));
    assert.ok(htmlFromText.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

    const nodesFromSearch = highlightText(imgPayload, 'onerror');
    const htmlFromSearch = renderToStaticMarkup(
      React.createElement('div', null, nodesFromSearch)
    );
    assert.ok(!htmlFromSearch.includes('<img'));
    assert.match(htmlFromSearch, /<mark\b[^>]*>onerror<\/mark>/);
  });

  it('escapes all regex metacharacters without throwing SyntaxError', () => {
    const singleCharMeta = ['[', ']', '(', ')', '*', '+', '?', '.', '$', '^', '\\', '{', '}', '|'];
    for (const ch of singleCharMeta) {
      assert.doesNotThrow(() => {
        const escaped = escapeRegExp(ch);
        new RegExp(escaped);
        const result = highlightText(`prefix ${ch} suffix`, ch);
        assert.equal(result, `prefix ${ch} suffix`);
      }, `Failed on single metacharacter input: ${ch}`);
    }

    const multiCharMetaCases = [
      'a[b]',
      '(test)',
      'x*y+z?',
      'v1.0$',
      '^path\\file',
      'a{2}|b',
      'a[b](c)*+?$.^\\',
    ];

    for (const term of multiCharMetaCases) {
      assert.doesNotThrow(() => {
        const escaped = escapeRegExp(term);
        new RegExp(escaped);
        const result = highlightText(`prefix ${term} suffix`, term);
        const html = renderToStaticMarkup(React.createElement(React.Fragment, null, result));
        assert.match(html, /<mark\b[^>]*>/);
      }, `Failed on metacharacter input: ${term}`);
    }
  });

  it('completes in < 50ms on adversarial ReDoS inputs', () => {
    const longInput = 'a'.repeat(5000) + '!';
    const adversarialPatterns = [
      '((((a+)+)+)+$',
      '(a+)+b',
      '([a-zA-Z]+)*$',
      '(a|aa)+$',
    ];

    for (const pattern of adversarialPatterns) {
      const start = performance.now();
      const result = highlightText(longInput, pattern);
      const elapsed = performance.now() - start;

      assert.ok(
        elapsed < 50,
        `ReDoS check took ${elapsed.toFixed(2)}ms (>= 50ms) for pattern ${pattern}`
      );
      const html = renderToStaticMarkup(React.createElement(React.Fragment, null, result));
      assert.ok(html.length >= longInput.length);
    }
  });

  it('handles oversized searchTerm inputs (>= 33,000 chars / >= 16,500 backslashes) without SyntaxError in < 50ms', () => {
    const cases: Array<[string, string, string]> = [
      ['50k z searchTerm against 100k a+z text', 'a'.repeat(50000) + 'z'.repeat(50000), 'z'.repeat(50000)],
      ['33k z searchTerm', 'prefix ' + 'z'.repeat(33000) + ' suffix', 'z'.repeat(33000)],
      ['16.5k backslashes searchTerm', 'prefix ' + '\\'.repeat(16500) + ' suffix', '\\'.repeat(16500)],
    ];

    for (const [label, textInput, oversizedTerm] of cases) {
      const start = performance.now();
      let result: React.ReactNode;
      assert.doesNotThrow(() => {
        result = highlightText(textInput, oversizedTerm);
      }, `highlightText threw on ${label}`);
      const elapsed = performance.now() - start;

      assert.ok(
        elapsed < 50,
        `${label} took ${elapsed.toFixed(2)}ms (>= 50ms)`
      );
      assert.ok(result !== undefined);
    }
  });

  it('NoteCard.tsx contains no dangerouslySetInnerHTML and renders XSS notes safely', async () => {
    const noteCardSource = readFrontendSource('src/components/notes/NoteCard.tsx');
    assert.ok(
      !noteCardSource.includes('dangerouslySetInnerHTML'),
      'NoteCard.tsx must not use dangerouslySetInnerHTML'
    );
    assert.ok(
      noteCardSource.includes('highlightText('),
      'NoteCard.tsx must use highlightText'
    );

    const { default: NoteCard } = await import('../src/components/notes/NoteCard');
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(NoteCard, {
          searchTerm: 'alert',
          note: {
            id: 'note-1',
            title: '<img src=x onerror=alert(1)>',
            description: '<script>alert(1)</script> safe summary',
            fileUrl: null,
            externalUrl: null,
            semester: 'Sem 1',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
            userId: 'user-1',
            user: { id: 'user-1', name: 'Alice' },
            tags: [],
          },
        })
      )
    );

    assert.ok(!html.includes('<img src=x'));
    assert.ok(!html.includes('<script>'));
    assert.match(html, /<mark\b[^>]*>alert<\/mark>/);
  });
});

describe('Frontend Security — sanitizeHttpUrl', () => {
  const rejectedUrls: Array<[string, string | null | undefined]> = [
    ['lowercase javascript:', 'javascript:alert(1)'],
    ['uppercase JAVASCRIPT:', 'JAVASCRIPT:alert(1)'],
    ['mixed-case JaVaScRiPt:', 'JaVaScRiPt:alert(1)'],
    ['whitespace-obfuscated javascript:', '  javascript:alert(1)  '],
    ['control-char tab obfuscated javascript:', 'java\tscript:alert(1)'],
    ['newline obfuscated javascript:', 'java\nscript:alert(1)'],
    ['data: HTML payload', 'data:text/html,<script>alert(1)</script>'],
    ['vbscript:', 'vbscript:msgbox(1)'],
    ['file:', 'file:///etc/passwd'],
    ['ftp:', 'ftp://example.com/file.txt'],
    ['protocol-relative', '//evil.example/path'],
    ['relative path', '/notes/123'],
    ['bare host', 'example.com/path'],
    ['malformed', 'not a valid url'],
    ['empty string', ''],
    ['whitespace only', '   '],
    ['null', null],
    ['undefined', undefined],
  ];

  for (const [label, input] of rejectedUrls) {
    it(`rejects ${label}`, () => {
      assert.equal(sanitizeHttpUrl(input), null);
    });
  }

  const acceptedUrls: Array<[string, string, string]> = [
    ['http URL', 'http://example.com/a', 'http://example.com/a'],
    ['https URL', 'https://example.com/a', 'https://example.com/a'],
    [
      'trimmed https URL with query and hash',
      '  https://example.com/path?q=1#frag  ',
      'https://example.com/path?q=1#frag',
    ],
    ['normalized uppercase scheme/host', 'HTTP://EXAMPLE.COM', 'http://example.com/'],
  ];

  for (const [label, input, expected] of acceptedUrls) {
    it(`accepts and normalizes ${label}`, () => {
      assert.equal(sanitizeHttpUrl(input), expected);
    });
  }
});

describe('Frontend Security — Milestone 3 Component & Store Contracts', () => {
  let originalAxiosPost: typeof axios.post;
  let originalAxiosGet: typeof axios.get;

  before(() => {
    originalAxiosPost = axios.post;
    originalAxiosGet = axios.get;
  });

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    axios.post = originalAxiosPost;
    axios.get = originalAxiosGet;
  });

  it('ProfileCard renders safe https social links and omits javascript:/data: links', async () => {
    const { default: ProfileCard } = await import('../src/components/profile/ProfileCard');
    const noop = () => undefined;

    const unsafeHtml = renderToStaticMarkup(
      React.createElement(ProfileCard, {
        onEdit: noop,
        onLogout: noop,
        user: {
          id: 'u1',
          name: 'Bob',
          email: 'bob@example.com',
          profileImage: null,
          socialLinks: {
            twitter: 'javascript:alert(1)',
            linkedin: 'data:text/html,<script>alert(1)</script>',
            github: 'vbscript:msgbox(1)',
          },
        },
      })
    );

    assert.ok(!unsafeHtml.includes('javascript:'));
    assert.ok(!unsafeHtml.includes('vbscript:'));
    assert.ok(!unsafeHtml.includes('<a '), 'must omit <a> tags when all socialLinks are unsafe');

    const safeHtml = renderToStaticMarkup(
      React.createElement(ProfileCard, {
        onEdit: noop,
        onLogout: noop,
        user: {
          id: 'u1',
          name: 'Bob',
          email: 'bob@example.com',
          profileImage: null,
          socialLinks: {
            twitter: 'javascript:alert(1)',
            github: 'https://github.com/octocat',
          },
        },
      })
    );

    assert.ok(!safeHtml.includes('javascript:'));
    assert.ok(safeHtml.includes('href="https://github.com/octocat"'));
  });

  it('ProfileHeader omits email when undefined (non-owner public profile)', async () => {
    const { default: ProfileHeader } = await import('../src/components/profile/ProfileHeader');

    const publicHtml = renderToStaticMarkup(
      React.createElement(ProfileHeader, {
        id: 'u2',
        name: 'Public User',
        email: undefined,
        bio: 'Student',
        profileImage: null,
        isCurrentUser: false,
      })
    );
    assert.ok(!publicHtml.includes('@'), 'public profile without email must not render email');

    const ownerHtml = renderToStaticMarkup(
      React.createElement(ProfileHeader, {
        id: 'u2',
        name: 'Owner User',
        email: 'owner@example.com',
        bio: 'Student',
        profileImage: null,
        isCurrentUser: true,
      })
    );
    assert.ok(ownerHtml.includes('owner@example.com'));
  });

  it('RegisterForm enforces 8+ character password validation', async () => {
    const { default: RegisterForm } = await import('../src/components/auth/RegisterForm');
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(RegisterForm)
      )
    );

    const minLengthMatches = html.match(/minLength="8"/g) ?? [];
    assert.equal(
      minLengthMatches.length,
      2,
      'password and confirmPassword inputs must both enforce minLength="8"'
    );

    const src = readFrontendSource('src/components/auth/RegisterForm.tsx');
    assert.match(src, /formData\.password\.length\s*<\s*8/);
  });

  it('NoteDetailPage, StudyGroupDetailPage, and ProfilePage enforce sanitizeHttpUrl without unsafe fallbacks', () => {
    const noteDetailSrc = readFrontendSource('src/pages/NoteDetailPage.tsx');
    assert.ok(noteDetailSrc.includes('sanitizeHttpUrl'));
    assert.ok(
      noteDetailSrc.includes('sanitizeHttpUrl(currentNote.externalUrl)'),
      'NoteDetailPage must sanitize externalUrl'
    );
    assert.ok(
      noteDetailSrc.includes('sanitizeHttpUrl(candidateUrl)'),
      'NoteDetailPage must sanitize fileUrl after scheme/control-char check'
    );
    assert.ok(
      !/href=["']#["']/.test(noteDetailSrc),
      'NoteDetailPage must not fall back to href="#"'
    );

    const groupDetailSrc = readFrontendSource('src/pages/StudyGroupDetailPage.tsx');
    assert.ok(groupDetailSrc.includes('sanitizeHttpUrl(session.meetingUrl)'));
    assert.ok(!/href=["']#["']/.test(groupDetailSrc));

    const profilePageSrc = readFrontendSource('src/pages/ProfilePage.tsx');
    assert.ok(profilePageSrc.includes('sanitizeHttpUrl(user.website)'));
    assert.ok(!/href=["']#["']/.test(profilePageSrc));
  });

  it('NoteForm and ChatWindowWhatsApp exclude .svg and image/svg+xml from upload allowlists', () => {
    const noteFormSrc = readFrontendSource('src/components/notes/NoteForm.tsx');
    assert.ok(!/image\/svg\+xml/i.test(noteFormSrc), 'NoteForm must not allow image/svg+xml');
    assert.ok(!/['".]svgz?['",\s]/i.test(noteFormSrc), 'NoteForm must not include .svg/.svgz');

    const chatSrc = readFrontendSource('src/components/chat/ChatWindowWhatsApp.tsx');
    assert.ok(
      !/accept="[^"]*\.svg/i.test(chatSrc),
      'ChatWindowWhatsApp file input accept must not include .svg'
    );
    assert.ok(
      chatSrc.includes("file.type === 'image/svg+xml'") && chatSrc.includes("ext === 'svg'"),
      'ChatWindowWhatsApp must explicitly reject SVG uploads'
    );
  });

  it('analyticsStore sends Bearer token and skips unauthenticated calls; authStore.logout captures token before cleanup', async () => {
    const { useAuthStore } = await import('../src/store/authStore');
    const { useAnalyticsStore } = await import('../src/store/analyticsStore');

    const calls: Array<{
      url: string;
      data: unknown;
      headers: Record<string, string> | undefined;
      tokenInStorageAtCall: string | null;
      tokenInStoreAtCall: string | null;
    }> = [];

    axios.get = (async () => ({
      data: { onlineCount: 1, onlineUsers: [], departmentActivity: {} },
    })) as unknown as typeof axios.get;

    axios.post = (async (url: string, data?: unknown, config?: { headers?: Record<string, string> }) => {
      calls.push({
        url,
        data,
        headers: config?.headers,
        tokenInStorageAtCall: localStorage.getItem('token'),
        tokenInStoreAtCall: useAuthStore.getState().token,
      });
      return { data: {} };
    }) as unknown as typeof axios.post;

    // 1. Unauthenticated: no HTTP requests should be made
    useAuthStore.setState({ user: null, token: null, isAuthenticated: false });
    await useAnalyticsStore.getState().trackUserAction('view_note');
    await useAnalyticsStore.getState().updateOnlineStatus();
    await useAnalyticsStore.getState().userLogout();
    assert.equal(calls.length, 0, 'unauthenticated analytics calls must return early');

    // 2. Authenticated: Bearer token sent, no userId in body
    localStorage.setItem('token', 'jwt-secret-token-123');
    useAuthStore.setState({
      user: {
        id: 'user-42',
        email: 'user42@example.com',
        name: 'User 42',
        profileImage: null,
        education: 'CS',
      },
      token: 'jwt-secret-token-123',
      isAuthenticated: true,
    });

    await useAnalyticsStore.getState().trackUserAction('download_note');
    await useAnalyticsStore.getState().updateOnlineStatus();

    assert.equal(calls.length, 2);
    assert.match(calls[0].url, /\/analytics\/track-action$/);
    assert.equal(calls[0].headers?.Authorization, 'Bearer jwt-secret-token-123');
    assert.deepEqual(calls[0].data, { action: 'download_note' });

    assert.match(calls[1].url, /\/analytics\/online-status$/);
    assert.equal(calls[1].headers?.Authorization, 'Bearer jwt-secret-token-123');
    assert.equal((calls[1].data as Record<string, unknown>).userId, undefined);

    // 3. Logout captures token BEFORE clearing localStorage & store state
    calls.length = 0;
    useAuthStore.getState().logout();
    // Flush microtask queue so the fire-and-forget userLogout promise settles
    await new Promise((r) => setTimeout(r, 10));

    assert.equal(localStorage.getItem('token'), null, 'logout must clear localStorage token');
    assert.equal(useAuthStore.getState().token, null, 'logout must clear store token');
    assert.equal(useAuthStore.getState().isAuthenticated, false);
    assert.equal(calls.length, 1, 'logout must invoke analytics user-logout endpoint');
    assert.match(calls[0].url, /\/analytics\/user-logout$/);
    assert.equal(
      calls[0].headers?.Authorization,
      'Bearer jwt-secret-token-123',
      'user-logout must receive the captured Bearer token'
    );
  });
});
