import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET = 'test-jwt-secret-for-security-suite-32bytes!';
process.env.ALLOWED_ORIGINS = 'http://localhost:5173';
process.env.NODE_ENV = 'test';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { httpServer, io, prisma } = require('../src/index') as typeof import('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { signToken } = require('../src/utils/jwt') as typeof import('../src/utils/jwt');

interface SocketEvent {
  event: string;
  payload: unknown;
}

class TestSocketClient {
  private ws: WebSocket;
  public events: SocketEvent[] = [];
  private waiters: Array<(ev: SocketEvent) => void> = [];

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener('message', (msg) => {
      const text = String(msg.data);
      if (text === '2') {
        ws.send('3');
        return;
      }
      if (text.startsWith('42')) {
        try {
          const parsed = JSON.parse(text.slice(2)) as [string, unknown];
          const ev: SocketEvent = { event: parsed[0], payload: parsed[1] };
          this.events.push(ev);
          const remaining: Array<(ev: SocketEvent) => void> = [];
          for (const w of this.waiters) {
            w(ev);
          }
          this.waiters = remaining;
        } catch {
          // ignore non-JSON frame
        }
      }
    });
  }

  static connect(port: number, token: string): Promise<TestSocketClient> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket`);
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error('Timed out connecting TestSocketClient'));
      }, 5000);

      let sentConnect = false;
      const onMessage = (msg: MessageEvent) => {
        const text = String(msg.data);
        if (text.startsWith('0') && !sentConnect) {
          sentConnect = true;
          ws.send(`40${JSON.stringify({ token })}`);
        } else if (text.startsWith('40')) {
          clearTimeout(timer);
          ws.removeEventListener('message', onMessage);
          resolve(new TestSocketClient(ws));
        } else if (text.startsWith('44')) {
          clearTimeout(timer);
          ws.close();
          reject(new Error(`Socket.IO auth error: ${text}`));
        }
      };

      ws.addEventListener('message', onMessage);
      ws.addEventListener('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  emit(event: string, data: unknown): void {
    this.ws.send(`42${JSON.stringify([event, data])}`);
  }

  waitForEvent(eventName: string, timeoutMs = 2000): Promise<SocketEvent> {
    const existing = this.events.find((e) => e.event === eventName);
    if (existing) {
      this.events = this.events.filter((e) => e !== existing);
      return Promise.resolve(existing);
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Timed out waiting for socket event "${eventName}"`));
      }, timeoutMs);

      const handler = (ev: SocketEvent) => {
        if (ev.event === eventName) {
          clearTimeout(timer);
          this.events = this.events.filter((e) => e !== ev);
          resolve(ev);
        } else {
          this.waiters.push(handler);
        }
      };
      this.waiters.push(handler);
    });
  }

  close(): Promise<void> {
    return new Promise((resolve) => {
      if (this.ws.readyState === WebSocket.CLOSED) {
        resolve();
        return;
      }
      this.ws.addEventListener('close', () => resolve(), { once: true });
      this.ws.close();
    });
  }
}

describe('Backend Security — Socket.IO & REST IDOR', () => {
  let port = 0;
  let baseUrl = '';

  const orig = {
    userFindUnique: prisma.user.findUnique,
    chatMemberFindMany: prisma.chatMember.findMany,
    chatMemberFindUnique: prisma.chatMember.findUnique,
    chatMemberFindFirst: prisma.chatMember.findFirst,
    chatMemberUpdate: prisma.chatMember.update,
    messageFindUnique: prisma.message.findUnique,
    messageFindMany: prisma.message.findMany,
    messageDeleteMany: prisma.message.deleteMany,
    messageReadCreateMany: prisma.messageRead.createMany,
    messageReactionCreate: prisma.messageReaction.create,
    messageReactionDeleteMany: prisma.messageReaction.deleteMany,
    messageReactionFindMany: prisma.messageReaction.findMany,
    feedback: (prisma as unknown as Record<string, unknown>).feedback,
    commentFindMany: prisma.comment.findMany,
    favoriteFindMany: prisma.favorite.findMany,
    noteFindMany: prisma.note.findMany,
    userFindMany: prisma.user.findMany,
    userGroupBy: prisma.user.groupBy,
  };

  before(async () => {
    await new Promise<void>((resolveListen) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        if (addr && typeof addr === 'object') {
          port = addr.port;
          baseUrl = `http://127.0.0.1:${port}`;
        }
        resolveListen();
      });
    });
  });

  afterEach(() => {
    prisma.user.findUnique = orig.userFindUnique;
    prisma.chatMember.findMany = orig.chatMemberFindMany;
    prisma.chatMember.findUnique = orig.chatMemberFindUnique;
    prisma.chatMember.findFirst = orig.chatMemberFindFirst;
    prisma.chatMember.update = orig.chatMemberUpdate;
    prisma.message.findUnique = orig.messageFindUnique;
    prisma.message.findMany = orig.messageFindMany;
    prisma.message.deleteMany = orig.messageDeleteMany;
    prisma.messageRead.createMany = orig.messageReadCreateMany;
    prisma.messageReaction.create = orig.messageReactionCreate;
    prisma.messageReaction.deleteMany = orig.messageReactionDeleteMany;
    prisma.messageReaction.findMany = orig.messageReactionFindMany;
    (prisma as unknown as Record<string, unknown>).feedback = orig.feedback;
    prisma.comment.findMany = orig.commentFindMany;
    prisma.favorite.findMany = orig.favoriteFindMany;
    prisma.note.findMany = orig.noteFindMany;
    prisma.user.findMany = orig.userFindMany;
    prisma.user.groupBy = orig.userGroupBy;
  });

  after(async () => {
    await new Promise<void>((resolveClose) => {
      io.close(() => resolveClose());
    });
  });

  describe('4. Socket.IO IDOR & Malformed Payloads', () => {
    it('blocks non-members from typing:start/stop, message:read, message:react, blocks cross-chat messageIds, and survives malformed payloads', async () => {
      let reactionCreated = false;
      let readCreated = false;

      (prisma.chatMember as unknown as Record<string, unknown>).findMany = async (args: {
        where?: { userId?: string };
      }) => {
        if (args?.where?.userId === 'user-a') return [{ chatId: 'chat-1', userId: 'user-a' }];
        if (args?.where?.userId === 'user-b') return [{ chatId: 'chat-other', userId: 'user-b' }];
        return [];
      };

      (prisma.chatMember as unknown as Record<string, unknown>).findUnique = async (args: {
        where?: { chatId_userId?: { chatId: string; userId: string } };
      }) => {
        const pair = args?.where?.chatId_userId;
        if (pair?.chatId === 'chat-1' && pair?.userId === 'user-a') {
          return { chatId: 'chat-1', userId: 'user-a' };
        }
        if (pair?.chatId === 'chat-other' && pair?.userId === 'user-b') {
          return { chatId: 'chat-other', userId: 'user-b' };
        }
        return null;
      };

      (prisma.message as unknown as Record<string, unknown>).findMany = async (args: {
        where?: { id?: { in?: string[] }; chatId?: string };
      }) => {
        // msg-in-chat-2 belongs to chat-other, NOT chat-1
        const ids = args?.where?.id?.in ?? [];
        if (args?.where?.chatId === 'chat-1') {
          return ids.filter((id) => id === 'msg-in-chat-1').map((id) => ({ id }));
        }
        return [];
      };

      (prisma.message as unknown as Record<string, unknown>).findUnique = async (args: {
        where?: { id?: string };
      }) => {
        if (args?.where?.id === 'msg-in-chat-2') {
          return { id: 'msg-in-chat-2', chatId: 'chat-other' };
        }
        return null;
      };

      (prisma.messageRead as unknown as Record<string, unknown>).createMany = async () => {
        readCreated = true;
        return { count: 0 };
      };

      (prisma.messageReaction as unknown as Record<string, unknown>).create = async () => {
        reactionCreated = true;
        return {};
      };

      const tokenA = signToken({ id: 'user-a', email: 'a@example.com', role: 'user' });
      const tokenB = signToken({ id: 'user-b', email: 'b@example.com', role: 'user' });

      const clientA = await TestSocketClient.connect(port, tokenA);
      const clientB = await TestSocketClient.connect(port, tokenB);

      try {
        // Wait briefly for room joins to settle
        await new Promise((r) => setTimeout(r, 50));

        // 1. Non-member typing:start & typing:stop
        clientA.emit('typing:start', { chatId: 'chat-other' });
        const typingStartErr = await clientA.waitForEvent('error');
        assert.match((typingStartErr.payload as { message: string }).message, /Not a member/);

        clientA.emit('typing:stop', { chatId: 'chat-other' });
        const typingStopErr = await clientA.waitForEvent('error');
        assert.match((typingStopErr.payload as { message: string }).message, /Not a member/);

        // 2. Non-member message:read
        clientA.emit('message:read', { chatId: 'chat-other', messageIds: ['msg-in-chat-2'] });
        const readNonMemberErr = await clientA.waitForEvent('error');
        assert.match((readNonMemberErr.payload as { message: string }).message, /Not a member/);

        // 3. Cross-chat messageIds in message:read on chat-1 where user-a IS a member
        clientA.emit('message:read', { chatId: 'chat-1', messageIds: ['msg-in-chat-2'] });
        const crossChatErr = await clientA.waitForEvent('error');
        assert.match(
          (crossChatErr.payload as { message: string }).message,
          /do not belong to this chat/
        );
        assert.equal(readCreated, false);

        // 4. Non-member message:react
        clientA.emit('message:react', { messageId: 'msg-in-chat-2', emoji: '👍', action: 'add' });
        const reactErr = await clientA.waitForEvent('error');
        assert.match((reactErr.payload as { message: string }).message, /Not a member/);
        assert.equal(reactionCreated, false);

        // Confirm clientB in chat-other received zero unauthorized broadcasts
        assert.equal(
          clientB.events.filter((e) => e.event === 'typing:start' || e.event === 'typing:stop').length,
          0
        );

        // 5. Malformed null/non-object payloads do not crash handlers
        for (const evName of [
          'typing:start',
          'typing:stop',
          'message:send',
          'message:read',
          'message:react',
          'message:delete',
        ]) {
          clientA.emit(evName, null);
          const malformedErr = await clientA.waitForEvent('error');
          assert.ok((malformedErr.payload as { message?: string }).message);

          clientA.emit(evName, 'not-an-object');
          const strErr = await clientA.waitForEvent('error');
          assert.ok((strErr.payload as { message?: string }).message);
        }

        // Socket remains healthy after malformed payloads
        clientA.emit('typing:start', { chatId: 'chat-1' });
        await new Promise((r) => setTimeout(r, 30));
      } finally {
        await clientA.close();
        await clientB.close();
      }
    });
  });

  describe('5. REST IDOR (chat.ts, feedback.ts, analytics.ts, users.ts)', () => {
    it('enforces membership, cross-chat messageIds, and sender-scoped DELETE in chat.ts', async () => {
      const tokenA = signToken({ id: 'user-a', email: 'a@example.com', role: 'user' });
      let deleteWhere: Record<string, unknown> | undefined;

      (prisma.user as unknown as Record<string, unknown>).findUnique = async (args: {
        where?: { id?: string };
      }) => {
        if (args?.where?.id === 'user-a') {
          return { id: 'user-a', email: 'a@example.com', name: 'Alice', role: 'user' };
        }
        return null;
      };

      (prisma.chatMember as unknown as Record<string, unknown>).findUnique = async (args: {
        where?: { chatId_userId?: { chatId: string; userId: string } };
      }) => {
        const pair = args?.where?.chatId_userId;
        if (pair?.chatId === 'chat-1' && pair?.userId === 'user-a') {
          return { chatId: 'chat-1', userId: 'user-a' };
        }
        return null;
      };

      (prisma.chatMember as unknown as Record<string, unknown>).findFirst = async (args: {
        where?: { chatId?: string; userId?: string };
      }) => {
        if (args?.where?.chatId === 'chat-1' && args?.where?.userId === 'user-a') {
          return { chatId: 'chat-1', userId: 'user-a' };
        }
        return null;
      };

      (prisma.message as unknown as Record<string, unknown>).findUnique = async () => ({
        id: 'msg-other',
        chatId: 'chat-other',
      });

      (prisma.message as unknown as Record<string, unknown>).findMany = async () => [];

      (prisma.message as unknown as Record<string, unknown>).deleteMany = async (args: {
        where: Record<string, unknown>;
      }) => {
        deleteWhere = args.where;
        return { count: 1 };
      };

      // Non-member POST /chats/:chatId/read -> 403
      const nonMemberRead = await fetch(`${baseUrl}/api/chat/chats/chat-other/read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
        body: JSON.stringify({ messageIds: [] }),
      });
      assert.equal(nonMemberRead.status, 403);

      // Member cross-chat messageIds POST /chats/:chatId/read -> 403
      const crossChatRead = await fetch(`${baseUrl}/api/chat/chats/chat-1/read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
        body: JSON.stringify({ messageIds: ['msg-other'] }),
      });
      assert.equal(crossChatRead.status, 403);

      // Non-member POST /messages/:messageId/reactions -> 403
      const nonMemberReact = await fetch(`${baseUrl}/api/chat/messages/msg-other/reactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
        body: JSON.stringify({ emoji: '👍' }),
      });
      assert.equal(nonMemberReact.status, 403);

      // Non-member DELETE /messages/:messageId/reactions/:emoji -> 403
      const nonMemberUnreact = await fetch(
        `${baseUrl}/api/chat/messages/msg-other/reactions/%F0%9F%91%8D`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${tokenA}` },
        }
      );
      assert.equal(nonMemberUnreact.status, 403);

      // Non-member DELETE /chats/:chatId/messages -> 403
      const nonMemberClear = await fetch(`${baseUrl}/api/chat/chats/chat-other/messages`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(nonMemberClear.status, 403);

      // Member DELETE /chats/:chatId/messages -> deletes ONLY senderId: user-a
      const memberClear = await fetch(`${baseUrl}/api/chat/chats/chat-1/messages`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(memberClear.status, 200);
      assert.deepEqual(deleteWhere, { chatId: 'chat-1', senderId: 'user-a' });
    });

    it('restricts GET /api/feedback to admins (401 unauth, 403 user, 200 admin)', async () => {
      (prisma.user as unknown as Record<string, unknown>).findUnique = async (args: {
        where?: { id?: string };
      }) => {
        if (args?.where?.id === 'regular-u') {
          return { id: 'regular-u', email: 'user@example.com', role: 'user' };
        }
        if (args?.where?.id === 'admin-u') {
          return { id: 'admin-u', email: 'admin@example.com', role: 'admin' };
        }
        return null;
      };

      (prisma as unknown as Record<string, unknown>).feedback = {
        findMany: async () => [{ id: 'fb-1', name: 'Test', email: 't@example.com', message: 'Hi' }],
      };

      const unauth = await fetch(`${baseUrl}/api/feedback`);
      assert.equal(unauth.status, 401);

      const userToken = signToken({ id: 'regular-u', email: 'user@example.com', role: 'user' });
      const nonAdmin = await fetch(`${baseUrl}/api/feedback`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      assert.equal(nonAdmin.status, 403);

      const adminToken = signToken({ id: 'admin-u', email: 'admin@example.com', role: 'admin' });
      const adminRes = await fetch(`${baseUrl}/api/feedback`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(adminRes.status, 200);
      const body = (await adminRes.json()) as Array<{ id: string }>;
      assert.equal(body[0]?.id, 'fb-1');
    });

    it('requires auth on analytics POST endpoints and ignores spoofed req.body.userId', async () => {
      const queriedUserIds: string[] = [];

      (prisma.user as unknown as Record<string, unknown>).findUnique = async (args: {
        where?: { id?: string };
      }) => {
        const id = args?.where?.id || '';
        queriedUserIds.push(id);
        if (id === 'auth-user') {
          return {
            id: 'auth-user',
            email: 'auth@example.com',
            name: 'Trusted Name',
            education: 'CS',
            role: 'user',
          };
        }
        return null;
      };

      // Stubs for GET /online-users verification
      (prisma.comment as unknown as Record<string, unknown>).findMany = async () => [];
      (prisma.favorite as unknown as Record<string, unknown>).findMany = async () => [];
      (prisma.note as unknown as Record<string, unknown>).findMany = async () => [];
      (prisma.user as unknown as Record<string, unknown>).findMany = async () => [];
      (prisma.user as unknown as Record<string, unknown>).groupBy = async () => [];

      for (const path of ['/track-action', '/online-status', '/user-logout']) {
        const unauth = await fetch(`${baseUrl}/api/analytics${path}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: 'victim-id', action: 'view' }),
        });
        assert.equal(unauth.status, 401, `${path} must return 401 when unauthenticated`);
      }

      const token = signToken({ id: 'auth-user', email: 'auth@example.com', role: 'user' });

      const trackRes = await fetch(`${baseUrl}/api/analytics/track-action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ userId: 'victim-id', action: 'opened_note' }),
      });
      assert.equal(trackRes.status, 200);

      const onlineRes = await fetch(`${baseUrl}/api/analytics/online-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ userId: 'victim-id', name: 'Spoofed Name', action: 'Reading' }),
      });
      assert.equal(onlineRes.status, 200);

      const onlineUsersRes = await fetch(`${baseUrl}/api/analytics/online-users`);
      assert.equal(onlineUsersRes.status, 200);
      const onlineBody = (await onlineUsersRes.json()) as {
        onlineUsers: Array<{ id: string; name: string }>;
      };
      const trackedEntry = onlineBody.onlineUsers.find((u) => u.id === 'auth-user');
      assert.ok(trackedEntry, 'status must be recorded under authenticated req.user.id');
      assert.equal(trackedEntry?.name, 'Trusted Name', 'name must come from DB, not req.body');
      assert.equal(
        onlineBody.onlineUsers.some((u) => u.id === 'victim-id'),
        false,
        'spoofed req.body.userId must never be recorded'
      );

      const logoutRes = await fetch(`${baseUrl}/api/analytics/user-logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ userId: 'victim-id' }),
      });
      assert.equal(logoutRes.status, 200);

      assert.ok(!queriedUserIds.includes('victim-id'));
    });

    it('GET /api/users/:userId omits email for unauthenticated/non-owner callers and includes email for owner', async () => {
      (prisma.user as unknown as Record<string, unknown>).findUnique = async (args: {
        where?: { id?: string };
      }) => {
        if (args?.where?.id === 'profile-owner') {
          return {
            id: 'profile-owner',
            name: 'Profile Owner',
            email: 'private@example.com',
            profileImage: null,
            bio: 'Bio',
            education: 'CS',
            interests: [],
            socialLinks: null,
            createdAt: new Date('2026-01-01T00:00:00Z'),
            _count: { notes: 1, followers: 2, following: 3 },
          };
        }
        return null;
      };

      // Unauthenticated
      const anonRes = await fetch(`${baseUrl}/api/users/profile-owner`);
      assert.equal(anonRes.status, 200);
      const anonBody = (await anonRes.json()) as Record<string, unknown>;
      assert.equal('email' in anonBody, false, 'unauthenticated viewer must not see email');

      // Different authenticated user
      const otherToken = signToken({ id: 'other-user', email: 'other@example.com', role: 'user' });
      const otherRes = await fetch(`${baseUrl}/api/users/profile-owner`, {
        headers: { Authorization: `Bearer ${otherToken}` },
      });
      assert.equal(otherRes.status, 200);
      const otherBody = (await otherRes.json()) as Record<string, unknown>;
      assert.equal('email' in otherBody, false, 'non-owner viewer must not see email');

      // Owner
      const ownerToken = signToken({
        id: 'profile-owner',
        email: 'private@example.com',
        role: 'user',
      });
      const ownerRes = await fetch(`${baseUrl}/api/users/profile-owner`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      });
      assert.equal(ownerRes.status, 200);
      const ownerBody = (await ownerRes.json()) as Record<string, unknown>;
      assert.equal(ownerBody.email, 'private@example.com');
    });
  });
});
