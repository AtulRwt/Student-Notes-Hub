import { Server as HTTPServer } from 'http';
import { Server, Socket } from 'socket.io';
import { prisma } from '../index';
import { verifyToken } from '../utils/jwt';
import { socketAllowRequest, socketCorsOptions } from '../config/cors';

interface AuthSocket extends Socket {
  userId?: string;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

const userSockets = new Map<string, string>(); // userId -> socketId
const socketUsers = new Map<string, string>(); // socketId -> userId

export const initializeSocket = (server: HTTPServer) => {
  const io = new Server(server, {
    cors: socketCorsOptions,
    allowRequest: socketAllowRequest,
  });

  // Authentication middleware
  io.use((socket: AuthSocket, next) => {
    const rawAuthToken = socket.handshake.auth?.token;
    const authHeader = socket.handshake.headers?.authorization;
    const token =
      typeof rawAuthToken === 'string' && rawAuthToken.trim().length > 0
        ? rawAuthToken.trim()
        : typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
          ? authHeader.slice(7).trim()
          : undefined;

    if (!token) {
      return next(new Error('Authentication error'));
    }

    try {
      const decoded = verifyToken(token);
      socket.userId = decoded.id;
      next();
    } catch {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', (socket: AuthSocket) => {
    const userId = socket.userId!;
    console.log(`User connected: ${userId} (${socket.id})`);

    // Store socket mapping
    userSockets.set(userId, socket.id);
    socketUsers.set(socket.id, userId);

    // Emit online status to user's contacts
    socket.broadcast.emit('user:online', { userId });

    // Join user's chat rooms
    prisma.chatMember
      .findMany({
        where: { userId },
      })
      .then((members) => {
        members.forEach((member) => {
          socket.join(`chat:${member.chatId}`);
        });
      })
      .catch((error) => {
        console.error('Error joining chat rooms:', error);
      });

    // Handle typing indicator
    socket.on('typing:start', async (data: unknown) => {
      try {
        if (!isPlainRecord(data) || typeof data.chatId !== 'string' || data.chatId.trim() === '') {
          socket.emit('error', { message: 'Invalid typing payload' });
          return;
        }
        const chatId = data.chatId.trim();

        const member = await prisma.chatMember.findUnique({
          where: {
            chatId_userId: {
              chatId,
              userId,
            },
          },
        });

        if (!member) {
          socket.emit('error', { message: 'Not a member of this chat' });
          return;
        }

        socket.to(`chat:${chatId}`).emit('typing:start', {
          userId,
          chatId,
        });
      } catch (error) {
        console.error('Error handling typing:start:', error);
        socket.emit('error', { message: 'Failed to process typing indicator' });
      }
    });

    socket.on('typing:stop', async (data: unknown) => {
      try {
        if (!isPlainRecord(data) || typeof data.chatId !== 'string' || data.chatId.trim() === '') {
          socket.emit('error', { message: 'Invalid typing payload' });
          return;
        }
        const chatId = data.chatId.trim();

        const member = await prisma.chatMember.findUnique({
          where: {
            chatId_userId: {
              chatId,
              userId,
            },
          },
        });

        if (!member) {
          socket.emit('error', { message: 'Not a member of this chat' });
          return;
        }

        socket.to(`chat:${chatId}`).emit('typing:stop', {
          userId,
          chatId,
        });
      } catch (error) {
        console.error('Error handling typing:stop:', error);
        socket.emit('error', { message: 'Failed to process typing indicator' });
      }
    });

    // Handle new message
    socket.on('message:send', async (data: unknown) => {
      try {
        if (!isPlainRecord(data) || typeof data.chatId !== 'string' || data.chatId.trim() === '') {
          socket.emit('error', { message: 'Invalid message payload' });
          return;
        }

        const chatId = data.chatId.trim();
        const content = typeof data.content === 'string' ? data.content : null;
        const clientType = typeof data.type === 'string' ? data.type : 'text';
        const replyTo = typeof data.replyTo === 'string' ? data.replyTo : null;
        const fileUrl = typeof data.fileUrl === 'string' ? data.fileUrl : null;
        const fileName = typeof data.fileName === 'string' ? data.fileName : null;
        const fileType = typeof data.fileType === 'string' ? data.fileType : null;

        // Determine final message type
        let type = clientType;
        if (fileUrl) {
          if (fileType && fileType.startsWith('image/')) {
            type = 'image';
          } else {
            type = 'file';
          }
        }

        // Verify user is a member
        const member = await prisma.chatMember.findUnique({
          where: {
            chatId_userId: {
              chatId,
              userId,
            },
          },
        });

        if (!member) {
          socket.emit('error', { message: 'Not a member of this chat' });
          return;
        }

        // Create message
        const message = await prisma.message.create({
          data: {
            chatId,
            senderId: userId,
            content,
            type,
            replyTo,
            fileUrl: fileUrl || null,
            fileName: fileName || null,
          },
          include: {
            readBy: true,
            reactions: true,
          },
        });

        // Update chat timestamp
        await prisma.chat.update({
          where: { id: chatId },
          data: { updatedAt: new Date() },
        });

        // Get sender details
        const sender = await prisma.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            name: true,
            profileImage: true,
          },
        });

        const messageWithSender = {
          ...message,
          sender,
          // Include fileType for frontend rendering (not persisted in DB)
          fileType: fileType || null,
        };

        // Emit to all members in the chat room
        io.to(`chat:${chatId}`).emit('message:new', messageWithSender);

        // Send notification to offline users
        const chatMembers = await prisma.chatMember.findMany({
          where: { chatId, userId: { not: userId } },
        });

        chatMembers.forEach((m) => {
          const memberSocketId = userSockets.get(m.userId);
          if (!memberSocketId) {
            // User is offline, could send push notification here
            console.log(`User ${m.userId} is offline, should send notification`);
          }
        });
      } catch (error) {
        console.error('Error sending message:', error);
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    // Handle message read
    socket.on('message:read', async (data: unknown) => {
      try {
        if (!isPlainRecord(data) || typeof data.chatId !== 'string' || data.chatId.trim() === '') {
          socket.emit('error', { message: 'Invalid read receipt payload' });
          return;
        }
        const chatId = data.chatId.trim();

        const member = await prisma.chatMember.findUnique({
          where: {
            chatId_userId: {
              chatId,
              userId,
            },
          },
        });

        if (!member) {
          socket.emit('error', { message: 'Not a member of this chat' });
          return;
        }

        let uniqueIds: string[] = [];
        if (data.messageIds !== undefined) {
          if (!Array.isArray(data.messageIds)) {
            socket.emit('error', { message: 'messageIds must be an array' });
            return;
          }
          const filtered = data.messageIds.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0
          );
          if (filtered.length !== data.messageIds.length) {
            socket.emit('error', { message: 'Invalid messageIds entry' });
            return;
          }
          uniqueIds = [...new Set(filtered)];
        }

        if (uniqueIds.length > 0) {
          const validMessages = await prisma.message.findMany({
            where: {
              id: { in: uniqueIds },
              chatId,
            },
            select: { id: true },
          });

          if (validMessages.length !== uniqueIds.length) {
            socket.emit('error', { message: 'One or more messages do not belong to this chat' });
            return;
          }
        }

        // Update lastRead
        await prisma.chatMember.update({
          where: {
            chatId_userId: {
              chatId,
              userId,
            },
          },
          data: {
            lastRead: new Date(),
          },
        });

        // Create read receipts
        if (uniqueIds.length > 0) {
          await prisma.messageRead.createMany({
            data: uniqueIds.map((msgId) => ({
              messageId: msgId,
              userId,
            })),
            skipDuplicates: true,
          });

          // Emit read status to chat members
          socket.to(`chat:${chatId}`).emit('messages:read', {
            userId,
            messageIds: uniqueIds,
            chatId,
          });
        }
      } catch (error) {
        console.error('Error marking messages as read:', error);
        socket.emit('error', { message: 'Failed to mark messages as read' });
      }
    });

    // Handle message reaction
    socket.on('message:react', async (data: unknown) => {
      try {
        if (
          !isPlainRecord(data) ||
          typeof data.messageId !== 'string' ||
          data.messageId.trim() === '' ||
          typeof data.emoji !== 'string' ||
          data.emoji.trim() === ''
        ) {
          socket.emit('error', { message: 'Invalid reaction payload' });
          return;
        }
        const messageId = data.messageId.trim();
        const emoji = data.emoji;
        const action = data.action === 'remove' ? 'remove' : 'add';

        // Get message to find chatId
        const message = await prisma.message.findUnique({
          where: { id: messageId },
          select: { id: true, chatId: true },
        });

        if (!message) {
          socket.emit('error', { message: 'Message not found' });
          return;
        }

        const member = await prisma.chatMember.findUnique({
          where: {
            chatId_userId: {
              chatId: message.chatId,
              userId,
            },
          },
        });

        if (!member) {
          socket.emit('error', { message: 'Not a member of this chat' });
          return;
        }

        if (action === 'add') {
          // Enforce a single reaction per user per message (replace any existing one)
          await prisma.messageReaction.deleteMany({
            where: {
              messageId,
              userId,
            },
          });
          await prisma.messageReaction.create({
            data: {
              messageId,
              userId,
              emoji,
            },
          });
        } else {
          await prisma.messageReaction.deleteMany({
            where: {
              messageId,
              userId,
              emoji,
            },
          });
        }

        const reactions = await prisma.messageReaction.findMany({
          where: { messageId },
        });

        io.to(`chat:${message.chatId}`).emit('message:reaction', {
          messageId,
          userId,
          emoji,
          action,
          reactions,
        });
      } catch (error) {
        console.error('Error handling reaction:', error);
        socket.emit('error', { message: 'Failed to handle reaction' });
      }
    });

    // Handle message delete
    socket.on('message:delete', async (data: unknown) => {
      try {
        if (
          !isPlainRecord(data) ||
          typeof data.messageId !== 'string' ||
          data.messageId.trim() === ''
        ) {
          socket.emit('error', { message: 'Invalid delete payload' });
          return;
        }
        const messageId = data.messageId.trim();

        const message = await prisma.message.findUnique({
          where: { id: messageId },
        });

        if (!message) {
          socket.emit('error', { message: 'Message not found' });
          return;
        }

        if (message.senderId !== userId) {
          socket.emit('error', { message: 'Not authorized' });
          return;
        }

        await prisma.message.update({
          where: { id: messageId },
          data: {
            deleted: true,
            content: 'This message was deleted',
          },
        });

        io.to(`chat:${message.chatId}`).emit('message:deleted', {
          messageId,
          chatId: message.chatId,
        });
      } catch (error) {
        console.error('Error deleting message:', error);
        socket.emit('error', { message: 'Failed to delete message' });
      }
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      console.log(`User disconnected: ${userId} (${socket.id})`);

      // Remove socket mapping
      userSockets.delete(userId);
      socketUsers.delete(socket.id);

      // Emit offline status
      socket.broadcast.emit('user:offline', { userId });
    });
  });

  return io;
};

export { userSockets, socketUsers };
