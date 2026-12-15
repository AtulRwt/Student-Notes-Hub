import express, { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { auth } from '../middleware/auth';
import { prisma } from '../index';

export const collectionsRouter = express.Router();

const createCollectionSchema = z.object({
  name: z.string().trim().min(1, 'Collection name is required'),
  description: z.string().optional(),
  isPublic: z.boolean().optional().default(false),
});

const updateCollectionSchema = z.object({
  name: z.string().trim().min(1, 'Collection name cannot be empty').optional(),
  description: z.string().nullable().optional(),
  isPublic: z.boolean().optional(),
});

const addNoteSchema = z.object({
  noteId: z.string().min(1, 'Note ID is required'),
});

const collectionInclude = {
  user: {
    select: {
      id: true,
      name: true,
      profileImage: true,
    },
  },
  notes: {
    include: {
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
        },
      },
    },
    orderBy: {
      addedAt: 'desc' as const,
    },
  },
};

function getOptionalUserId(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'default-secret'
    ) as { id?: string };
    return decoded.id ?? null;
  } catch {
    return null;
  }
}

async function findOwnedCollection(id: string, userId: string, res: Response) {
  const collection = await prisma.collection.findUnique({
    where: { id },
  });

  if (!collection) {
    res.status(404).json({ error: 'Collection not found' });
    return null;
  }

  if (collection.userId !== userId) {
    res.status(403).json({ error: 'Not authorized to modify this collection' });
    return null;
  }

  return collection;
}

// Get collection by id
collectionsRouter.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const collection = await prisma.collection.findUnique({
      where: { id },
      include: collectionInclude,
    });

    if (!collection) {
      return res.status(404).json({ error: 'Collection not found' });
    }

    if (!collection.isPublic) {
      const requesterId = getOptionalUserId(req);
      if (!requesterId) {
        return res.status(401).json({ error: 'Authentication required for private collection' });
      }
      if (collection.userId !== requesterId) {
        return res.status(403).json({ error: 'Not authorized to view this collection' });
      }
    }

    res.json(collection);
  } catch (error) {
    console.error('Get collection error:', error);
    res.status(500).json({ error: 'Failed to get collection' });
  }
});

// Create collection
collectionsRouter.post('/', auth, async (req: Request, res: Response) => {
  try {
    const validInput = createCollectionSchema.safeParse(req.body);
    if (!validInput.success) {
      return res.status(400).json({ error: validInput.error.issues });
    }

    const { name, description, isPublic } = validInput.data;

    const collection = await prisma.collection.create({
      data: {
        name,
        description,
        isPublic,
        userId: req.user!.id,
      },
      include: collectionInclude,
    });

    res.status(201).json(collection);
  } catch (error) {
    console.error('Create collection error:', error);
    res.status(500).json({ error: 'Failed to create collection' });
  }
});

// Update collection (owner only)
collectionsRouter.put('/:id', auth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const existing = await findOwnedCollection(id, req.user!.id, res);
    if (!existing) return;

    const validInput = updateCollectionSchema.safeParse(req.body);
    if (!validInput.success) {
      return res.status(400).json({ error: validInput.error.issues });
    }

    const { name, description, isPublic } = validInput.data;

    const updated = await prisma.collection.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(isPublic !== undefined && { isPublic }),
      },
      include: collectionInclude,
    });

    res.json(updated);
  } catch (error) {
    console.error('Update collection error:', error);
    res.status(500).json({ error: 'Failed to update collection' });
  }
});

// Delete collection (owner only)
collectionsRouter.delete('/:id', auth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const existing = await findOwnedCollection(id, req.user!.id, res);
    if (!existing) return;

    await prisma.collection.delete({
      where: { id },
    });

    res.json({ message: 'Collection deleted successfully' });
  } catch (error) {
    console.error('Delete collection error:', error);
    res.status(500).json({ error: 'Failed to delete collection' });
  }
});

// Add note to collection (owner only)
collectionsRouter.post('/:id/notes', auth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const existing = await findOwnedCollection(id, req.user!.id, res);
    if (!existing) return;

    const validInput = addNoteSchema.safeParse(req.body);
    if (!validInput.success) {
      return res.status(400).json({ error: validInput.error.issues });
    }

    const { noteId } = validInput.data;

    const note = await prisma.note.findUnique({
      where: { id: noteId },
    });

    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    const existingEntry = await prisma.collectionNote.findUnique({
      where: {
        collectionId_noteId: {
          collectionId: id,
          noteId,
        },
      },
    });

    if (existingEntry) {
      return res.status(409).json({ error: 'Note is already in this collection' });
    }

    const collectionNote = await prisma.collectionNote.create({
      data: {
        collectionId: id,
        noteId,
      },
      include: {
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
          },
        },
      },
    });

    res.status(201).json(collectionNote);
  } catch (error) {
    console.error('Add note to collection error:', error);
    res.status(500).json({ error: 'Failed to add note to collection' });
  }
});

// Remove note from collection (owner only)
collectionsRouter.delete('/:id/notes/:noteId', auth, async (req: Request, res: Response) => {
  try {
    const { id, noteId } = req.params;
    const existing = await findOwnedCollection(id, req.user!.id, res);
    if (!existing) return;

    const existingEntry = await prisma.collectionNote.findUnique({
      where: {
        collectionId_noteId: {
          collectionId: id,
          noteId,
        },
      },
    });

    if (!existingEntry) {
      return res.status(404).json({ error: 'Note not found in this collection' });
    }

    await prisma.collectionNote.delete({
      where: {
        collectionId_noteId: {
          collectionId: id,
          noteId,
        },
      },
    });

    res.json({ message: 'Note removed from collection' });
  } catch (error) {
    console.error('Remove note from collection error:', error);
    res.status(500).json({ error: 'Failed to remove note from collection' });
  }
});
