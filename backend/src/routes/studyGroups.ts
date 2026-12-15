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

// Create study group (auto-add creator as admin)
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

    const group = await prisma.studyGroup.create({
      data: {
        name,
        description: description || null,
        course: course || null,
        createdById: req.user.id,
        members: {
          create: {
            userId: req.user.id,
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

    res.status(201).json({
      id: group.id,
      name: group.name,
      description: group.description ?? '',
      course: group.course ?? undefined,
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

    const existing = await prisma.studyGroup.findUnique({
      where: { id },
      include: {
        members: {
          where: { userId: req.user.id },
          select: { role: true },
        },
      },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    const isCreator = existing.createdById === req.user.id;
    const isAdmin = isCreator || existing.members[0]?.role === 'admin';

    if (!isAdmin) {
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

    const existing = await prisma.studyGroup.findUnique({
      where: { id },
      include: {
        members: {
          where: { userId: req.user.id },
          select: { role: true },
        },
      },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    const isCreator = existing.createdById === req.user.id;
    const isAdmin = isCreator || existing.members[0]?.role === 'admin';

    if (!isAdmin) {
      return res.status(403).json({ error: 'Only group admins or the creator can delete this study group' });
    }

    await prisma.$transaction([
      prisma.studyGroupMember.deleteMany({ where: { groupId: id } }),
      prisma.studyGroup.delete({ where: { id } }),
    ]);

    res.json({ message: 'Study group deleted successfully' });
  } catch (error) {
    console.error('Delete study group error:', error);
    res.status(500).json({ error: 'Failed to delete study group' });
  }
});

// Join study group as member
studyGroupsRouter.post('/:id/join', auth, async (req: Request, res: Response) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { id } = req.params;

    const group = await prisma.studyGroup.findUnique({ where: { id } });
    if (!group) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    const existingMember = await prisma.studyGroupMember.findUnique({
      where: {
        groupId_userId: {
          groupId: id,
          userId: req.user.id,
        },
      },
    });

    if (existingMember) {
      return res.status(400).json({ error: 'Already a member of this study group' });
    }

    const membership = await prisma.studyGroupMember.create({
      data: {
        groupId: id,
        userId: req.user.id,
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

    res.status(201).json({
      message: 'Joined study group successfully',
      membership,
    });
  } catch (error) {
    console.error('Join study group error:', error);
    res.status(500).json({ error: 'Failed to join study group' });
  }
});

// Leave study group
studyGroupsRouter.delete('/:id/leave', auth, async (req: Request, res: Response) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { id } = req.params;

    const group = await prisma.studyGroup.findUnique({ where: { id } });
    if (!group) {
      return res.status(404).json({ error: 'Study group not found' });
    }

    const existingMember = await prisma.studyGroupMember.findUnique({
      where: {
        groupId_userId: {
          groupId: id,
          userId: req.user.id,
        },
      },
    });

    if (!existingMember) {
      return res.status(404).json({ error: 'You are not a member of this study group' });
    }

    await prisma.studyGroupMember.delete({
      where: {
        groupId_userId: {
          groupId: id,
          userId: req.user.id,
        },
      },
    });

    res.json({ message: 'Left study group successfully' });
  } catch (error) {
    console.error('Leave study group error:', error);
    res.status(500).json({ error: 'Failed to leave study group' });
  }
});
