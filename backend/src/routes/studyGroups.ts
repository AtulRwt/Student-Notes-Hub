import express, { Request, Response } from 'express';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import { prisma } from '../index';
import { auth } from '../middleware/auth';

export const studyGroupsRouter = express.Router();

const createStudyGroupSchema = z.object({
  name: z.string().trim().min(1, 'Group name is required').max(100, 'Group name is too long'),
  description: z.string().trim().max(1000, 'Description is too long').optional(),
  course: z.string().trim().max(120, 'Course name is too long').optional(),
});

const updateStudyGroupSchema = z.object({
  name: z.string().trim().min(1, 'Group name cannot be empty').max(100, 'Group name is too long').optional(),
  description: z.string().trim().max(1000, 'Description is too long').optional(),
  course: z.string().trim().max(120, 'Course name is too long').optional(),
});

const shareNoteSchema = z.object({
  noteId: z.string().trim().min(1, 'noteId is required'),
});

const createSessionSchema = z.object({
  title: z.string().trim().min(1, 'Session title is required').max(150, 'Title is too long'),
  description: z.string().trim().max(1000, 'Description is too long').optional(),
  scheduledAt: z.string().trim().min(1, 'scheduledAt is required'),
  meetingUrl: z.string().trim().max(500, 'Meeting URL is too long').optional(),
  location: z.string().trim().max(200, 'Location is too long').optional(),
});

const updateMemberRoleSchema = z.object({
  role: z.enum(['admin', 'member']),
});

function getOptionalUserId(req: Request): string | null {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'default-secret'
    ) as { id?: string };
    return decoded?.id ?? null;
  } catch {
    return null;
  }
}

async function getGroupWithMembership(groupId: string, userId: string) {
  const group = await prisma.studyGroup.findUnique({
    where: { id: groupId },
    include: {
      members: {
        where: { userId },
        select: { role: true },
      },
    },
  });

  if (!group) {
    return null;
  }

  const isCreator = group.createdById === userId;
  const isMember = isCreator || group.members.length > 0;
  const isAdmin = isCreator || group.members[0]?.role === 'admin';

  return { group, isCreator, isMember, isAdmin };
}

// List study groups (optional ?search= filter)
studyGroupsRouter.get('/', async (req: Request, res: Response) => {
  try {
    const currentUserId = getOptionalUserId(req);
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where = search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' as const } },
            { description: { contains: search, mode: 'insensitive' as const } },
            { course: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : {};

    const groups = await prisma.studyGroup.findMany({
      where,
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            profileImage: true,
          },
        },
        _count: {
          select: {
            members: true,
          },
        },
        ...(currentUserId
          ? {
              members: {
                where: { userId: currentUserId },
                select: { role: true },
              },
            }
          : {}),
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    const formatted = groups.map((group: any) => {
      const membership = Array.isArray(group.members) ? group.members[0] : undefined;
      const isCreator = Boolean(currentUserId && group.createdById === currentUserId);
      const isMember = Boolean(membership || isCreator);
      const isAdmin = Boolean(membership?.role === 'admin' || isCreator);

      return {
        id: group.id,
        name: group.name,
        description: group.description ?? '',
        course: group.course ?? undefined,
        chatId: group.chatId ?? null,
        createdById: group.createdById,
        createdBy: group.createdBy,
        members: group._count.members,
        isMember,
        isAdmin,
        createdAt: group.createdAt,
        updatedAt: group.updatedAt,
      };
    });

    res.json(formatted);
  } catch (error) {
    console.error('Get study groups error:', error);
    res.status(500).json({ error: 'Failed to get study groups' });
  }
});

// Get single study group with members
studyGroupsRouter.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const currentUserId = getOptionalUserId(req);

    const group = await prisma.studyGroup.findUnique({
      where: { id },
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            profileImage: true,
          },
        },
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                profileImage: true,
              },
            },
          },
          orderBy: {
            joinedAt: 'asc',
          },
        },
        _count: {
          select: {
            members: true,
          },
        },
      },
    });

    if (!group) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    const membership = currentUserId
      ? group.members.find((m) => m.userId === currentUserId)
      : undefined;
    const isCreator = Boolean(currentUserId && group.createdById === currentUserId);

    res.json({
      id: group.id,
      name: group.name,
      description: group.description ?? '',
      course: group.course ?? undefined,
      chatId: group.chatId ?? null,
      createdById: group.createdById,
      createdBy: group.createdBy,
      memberCount: group._count.members,
      members: group.members,
      isMember: Boolean(membership || isCreator),
      isAdmin: Boolean(membership?.role === 'admin' || isCreator),
      createdAt: group.createdAt,
      updatedAt: group.updatedAt,
    });
  } catch (error) {
    console.error('Get study group error:', error);
    res.status(500).json({ error: 'Failed to get study group' });
  }
});

// Create study group (auto-add creator as admin + create linked group chat)
studyGroupsRouter.post('/', auth, async (req: Request, res: Response) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const validInput = createStudyGroupSchema.safeParse(req.body);
    if (!validInput.success) {
      return res.status(400).json({ error: validInput.error.issues });
    }

    const { name, description, course } = validInput.data;
    const userId = req.user.id;

    const group = await prisma.$transaction(async (tx) => {
      const chat = await tx.chat.create({
        data: {
          type: 'group',
          name,
          createdBy: userId,
          members: {
            create: {
              userId,
              role: 'admin',
            },
          },
        },
      });

      return tx.studyGroup.create({
        data: {
          name,
          description: description || null,
          course: course || null,
          createdById: userId,
          chatId: chat.id,
          members: {
            create: {
              userId,
              role: 'admin',
            },
          },
        },
        include: {
          createdBy: {
            select: {
              id: true,
              name: true,
              profileImage: true,
            },
          },
          _count: {
            select: {
              members: true,
            },
          },
        },
      });
    });

    res.status(201).json({
      id: group.id,
      name: group.name,
      description: group.description ?? '',
      course: group.course ?? undefined,
      chatId: group.chatId ?? null,
      createdById: group.createdById,
      createdBy: group.createdBy,
      members: group._count.members,
      isMember: true,
      isAdmin: true,
      createdAt: group.createdAt,
      updatedAt: group.updatedAt,
    });
  } catch (error) {
    console.error('Create study group error:', error);
    res.status(500).json({ error: 'Failed to create study group' });
  }
});

// Update study group (admin/creator only)
studyGroupsRouter.put('/:id', auth, async (req: Request, res: Response) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { id } = req.params;
    const validInput = updateStudyGroupSchema.safeParse(req.body);
    if (!validInput.success) {
      return res.status(400).json({ error: validInput.error.issues });
    }

    const access = await getGroupWithMembership(id, req.user.id);
    if (!access) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    if (!access.isAdmin) {
      return res.status(403).json({ error: 'Only group admins or the creator can update this study group' });
    }

    const { name, description, course } = validInput.data;

    const updated = await prisma.studyGroup.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(description !== undefined ? { description: description || null } : {}),
        ...(course !== undefined ? { course: course || null } : {}),
      },
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            profileImage: true,
          },
        },
        _count: {
          select: {
            members: true,
          },
        },
      },
    });

    res.json({
      id: updated.id,
      name: updated.name,
      description: updated.description ?? '',
      course: updated.course ?? undefined,
      chatId: updated.chatId ?? null,
      createdById: updated.createdById,
      createdBy: updated.createdBy,
      members: updated._count.members,
      isMember: true,
      isAdmin: true,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    });
  } catch (error) {
    console.error('Update study group error:', error);
    res.status(500).json({ error: 'Failed to update study group' });
  }
});

// Delete study group (admin/creator only)
studyGroupsRouter.delete('/:id', auth, async (req: Request, res: Response) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { id } = req.params;
    const access = await getGroupWithMembership(id, req.user.id);
    if (!access) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    if (!access.isAdmin) {
      return res.status(403).json({ error: 'Only group admins or the creator can delete this study group' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.studyGroupMember.deleteMany({ where: { groupId: id } });
      await tx.studyGroup.delete({ where: { id } });
      if (access.group.chatId) {
        await tx.chat.deleteMany({ where: { id: access.group.chatId } });
      }
    });

    res.json({ message: 'Study group deleted successfully' });
  } catch (error) {
    console.error('Delete study group error:', error);
    res.status(500).json({ error: 'Failed to delete study group' });
  }
});

// Join study group as member (and sync linked ChatMember)
studyGroupsRouter.post('/:id/join', auth, async (req: Request, res: Response) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { id } = req.params;
    const userId = req.user.id;

    const group = await prisma.studyGroup.findUnique({ where: { id } });
    if (!group) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    const existingMember = await prisma.studyGroupMember.findUnique({
      where: {
        groupId_userId: {
          groupId: id,
          userId,
        },
      },
    });

    if (existingMember) {
      return res.status(400).json({ error: 'Already a member of this study group' });
    }

    const membership = await prisma.$transaction(async (tx) => {
      const created = await tx.studyGroupMember.create({
        data: {
          groupId: id,
          userId,
          role: 'member',
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              profileImage: true,
            },
          },
        },
      });

      if (group.chatId) {
        await tx.chatMember.upsert({
          where: {
            chatId_userId: {
              chatId: group.chatId,
              userId,
            },
          },
          update: {},
          create: {
            chatId: group.chatId,
            userId,
            role: 'member',
          },
        });
      }

      return created;
    });

    res.status(201).json({
      message: 'Joined study group successfully',
      membership,
    });
  } catch (error) {
    console.error('Join study group error:', error);
    res.status(500).json({ error: 'Failed to join study group' });
  }
});

// Leave study group (and remove linked ChatMember)
studyGroupsRouter.delete('/:id/leave', auth, async (req: Request, res: Response) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { id } = req.params;
    const userId = req.user.id;

    const group = await prisma.studyGroup.findUnique({ where: { id } });
    if (!group) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    const existingMember = await prisma.studyGroupMember.findUnique({
      where: {
        groupId_userId: {
          groupId: id,
          userId,
        },
      },
    });

    if (!existingMember) {
      return res.status(404).json({ error: 'You are not a member of this study group' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.studyGroupMember.delete({
        where: {
          groupId_userId: {
            groupId: id,
            userId,
          },
        },
      });

      if (group.chatId) {
        await tx.chatMember.deleteMany({
          where: {
            chatId: group.chatId,
            userId,
          },
        });
      }
    });

    res.json({ message: 'Left study group successfully' });
  } catch (error) {
    console.error('Leave study group error:', error);
    res.status(500).json({ error: 'Failed to leave study group' });
  }
});

// List shared notes in a study group
studyGroupsRouter.get('/:id/notes', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const group = await prisma.studyGroup.findUnique({ where: { id }, select: { id: true } });
    if (!group) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    const sharedNotes = await prisma.studyGroupNote.findMany({
      where: { groupId: id },
      include: {
        addedBy: {
          select: {
            id: true,
            name: true,
            profileImage: true,
          },
        },
        note: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                profileImage: true,
              },
            },
            tags: {
              include: {
                tag: true,
              },
            },
            _count: {
              select: {
                favorites: true,
                comments: true,
              },
            },
          },
        },
      },
      orderBy: {
        addedAt: 'desc',
      },
    });

    res.json(sharedNotes);
  } catch (error) {
    console.error('Get study group notes error:', error);
    res.status(500).json({ error: 'Failed to get study group notes' });
  }
});

// Share a note into a study group (members only)
studyGroupsRouter.post('/:id/notes', auth, async (req: Request, res: Response) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { id } = req.params;
    const validInput = shareNoteSchema.safeParse(req.body);
    if (!validInput.success) {
      return res.status(400).json({ error: validInput.error.issues });
    }

    const access = await getGroupWithMembership(id, req.user.id);
    if (!access) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    if (!access.isMember) {
      return res.status(403).json({ error: 'Only group members can share notes' });
    }

    const { noteId } = validInput.data;
    const note = await prisma.note.findUnique({ where: { id: noteId }, select: { id: true } });
    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    const existing = await prisma.studyGroupNote.findUnique({
      where: {
        groupId_noteId: {
          groupId: id,
          noteId,
        },
      },
    });

    if (existing) {
      return res.status(409).json({ error: 'Note is already shared in this study group' });
    }

    const sharedNote = await prisma.studyGroupNote.create({
      data: {
        groupId: id,
        noteId,
        addedById: req.user.id,
      },
      include: {
        addedBy: {
          select: {
            id: true,
            name: true,
            profileImage: true,
          },
        },
        note: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                profileImage: true,
              },
            },
            tags: {
              include: {
                tag: true,
              },
            },
            _count: {
              select: {
                favorites: true,
                comments: true,
              },
            },
          },
        },
      },
    });

    res.status(201).json(sharedNote);
  } catch (error) {
    console.error('Share note in study group error:', error);
    res.status(500).json({ error: 'Failed to share note in study group' });
  }
});

// Remove a shared note from a study group (sharer or group admin)
studyGroupsRouter.delete('/:id/notes/:noteId', auth, async (req: Request, res: Response) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { id, noteId } = req.params;
    const access = await getGroupWithMembership(id, req.user.id);
    if (!access) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    const sharedNote = await prisma.studyGroupNote.findUnique({
      where: {
        groupId_noteId: {
          groupId: id,
          noteId,
        },
      },
    });

    if (!sharedNote) {
      return res.status(404).json({ error: 'Shared note not found in this study group' });
    }

    if (sharedNote.addedById !== req.user.id && !access.isAdmin) {
      return res.status(403).json({ error: 'Only the sharer or a group admin can remove this note' });
    }

    await prisma.studyGroupNote.delete({
      where: {
        groupId_noteId: {
          groupId: id,
          noteId,
        },
      },
    });

    res.json({ message: 'Note removed from study group' });
  } catch (error) {
    console.error('Remove study group note error:', error);
    res.status(500).json({ error: 'Failed to remove note from study group' });
  }
});

// List study sessions for a study group
studyGroupsRouter.get('/:id/sessions', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const group = await prisma.studyGroup.findUnique({ where: { id }, select: { id: true } });
    if (!group) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    const sessions = await prisma.studyGroupSession.findMany({
      where: { groupId: id },
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            profileImage: true,
          },
        },
      },
      orderBy: {
        scheduledAt: 'asc',
      },
    });

    res.json(sessions);
  } catch (error) {
    console.error('Get study group sessions error:', error);
    res.status(500).json({ error: 'Failed to get study group sessions' });
  }
});

// Create a study session (members only)
studyGroupsRouter.post('/:id/sessions', auth, async (req: Request, res: Response) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { id } = req.params;
    const validInput = createSessionSchema.safeParse(req.body);
    if (!validInput.success) {
      return res.status(400).json({ error: validInput.error.issues });
    }

    const parsedDate = new Date(validInput.data.scheduledAt);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ error: 'Invalid scheduledAt date' });
    }

    const access = await getGroupWithMembership(id, req.user.id);
    if (!access) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    if (!access.isMember) {
      return res.status(403).json({ error: 'Only group members can schedule study sessions' });
    }

    const { title, description, meetingUrl, location } = validInput.data;

    const session = await prisma.studyGroupSession.create({
      data: {
        groupId: id,
        createdById: req.user.id,
        title,
        description: description || null,
        scheduledAt: parsedDate,
        meetingUrl: meetingUrl || null,
        location: location || null,
      },
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            profileImage: true,
          },
        },
      },
    });

    res.status(201).json(session);
  } catch (error) {
    console.error('Create study group session error:', error);
    res.status(500).json({ error: 'Failed to create study session' });
  }
});

// Delete a study session (creator of session or group admin)
studyGroupsRouter.delete('/:id/sessions/:sessionId', auth, async (req: Request, res: Response) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { id, sessionId } = req.params;
    const access = await getGroupWithMembership(id, req.user.id);
    if (!access) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    const session = await prisma.studyGroupSession.findFirst({
      where: {
        id: sessionId,
        groupId: id,
      },
    });

    if (!session) {
      return res.status(404).json({ error: 'Study session not found' });
    }

    if (session.createdById !== req.user.id && !access.isAdmin) {
      return res.status(403).json({ error: 'Only the session creator or a group admin can delete this session' });
    }

    await prisma.studyGroupSession.delete({
      where: { id: sessionId },
    });

    res.json({ message: 'Study session deleted successfully' });
  } catch (error) {
    console.error('Delete study group session error:', error);
    res.status(500).json({ error: 'Failed to delete study session' });
  }
});

// Update member role (admin/creator only)
studyGroupsRouter.patch('/:id/members/:userId', auth, async (req: Request, res: Response) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { id, userId: targetUserId } = req.params;
    const validInput = updateMemberRoleSchema.safeParse(req.body);
    if (!validInput.success) {
      return res.status(400).json({ error: validInput.error.issues });
    }

    const access = await getGroupWithMembership(id, req.user.id);
    if (!access) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    if (!access.isAdmin) {
      return res.status(403).json({ error: 'Only group admins or the creator can manage members' });
    }

    const { role } = validInput.data;
    if (targetUserId === access.group.createdById && role !== 'admin') {
      return res.status(400).json({ error: 'Cannot demote the group creator' });
    }

    const targetMembership = await prisma.studyGroupMember.findUnique({
      where: {
        groupId_userId: {
          groupId: id,
          userId: targetUserId,
        },
      },
    });

    if (!targetMembership) {
      return res.status(404).json({ error: 'Member not found in this study group' });
    }

    const updatedMember = await prisma.$transaction(async (tx) => {
      const updated = await tx.studyGroupMember.update({
        where: {
          groupId_userId: {
            groupId: id,
            userId: targetUserId,
          },
        },
        data: { role },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              profileImage: true,
            },
          },
        },
      });

      if (access.group.chatId) {
        await tx.chatMember.updateMany({
          where: {
            chatId: access.group.chatId,
            userId: targetUserId,
          },
          data: { role },
        });
      }

      return updated;
    });

    res.json(updatedMember);
  } catch (error) {
    console.error('Update study group member role error:', error);
    res.status(500).json({ error: 'Failed to update member role' });
  }
});

// Remove a member from a study group (admin/creator only, cannot remove creator)
studyGroupsRouter.delete('/:id/members/:userId', auth, async (req: Request, res: Response) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { id, userId: targetUserId } = req.params;
    const access = await getGroupWithMembership(id, req.user.id);
    if (!access) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    if (!access.isAdmin) {
      return res.status(403).json({ error: 'Only group admins or the creator can remove members' });
    }

    if (targetUserId === access.group.createdById) {
      return res.status(400).json({ error: 'Cannot remove the group creator' });
    }

    const targetMembership = await prisma.studyGroupMember.findUnique({
      where: {
        groupId_userId: {
          groupId: id,
          userId: targetUserId,
        },
      },
    });

    if (!targetMembership) {
      return res.status(404).json({ error: 'Member not found in this study group' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.studyGroupMember.delete({
        where: {
          groupId_userId: {
            groupId: id,
            userId: targetUserId,
          },
        },
      });

      if (access.group.chatId) {
        await tx.chatMember.deleteMany({
          where: {
            chatId: access.group.chatId,
            userId: targetUserId,
          },
        });
      }
    });

    res.json({ message: 'Member removed from study group' });
  } catch (error) {
    console.error('Remove study group member error:', error);
    res.status(500).json({ error: 'Failed to remove member from study group' });
  }
});
