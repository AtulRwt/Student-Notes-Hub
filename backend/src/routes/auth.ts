import express from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../index';
import { z } from 'zod';
import multer from 'multer';
import { auth } from '../middleware/auth';
import { authRateLimiter } from '../middleware/rateLimit';
import { extractBearerToken, signToken, verifyToken } from '../utils/jwt';
import { isSafeHttpUrl } from '../utils/urlValidation';
import { CloudinaryStorage } from 'multer-storage-cloudinary';
import cloudinary from '../config/cloudinary';
import { OAuth2Client } from 'google-auth-library';

export const authRouter = express.Router();

// Set up Cloudinary storage for profile image uploads
const profileStorage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'student-notes-profiles',
    allowed_formats: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'],
    resource_type: 'image',
    transformation: [{ width: 400, height: 400, crop: 'fill', gravity: 'face' }],
  } as any,
});

const profileUpload = multer({
  storage: profileStorage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max file size
  },
});

// Validation schemas
const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(2)
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string()
});

const googleAuthSchema = z.object({
  credential: z.string().min(1)
});

// Register a new user
authRouter.post('/register', authRateLimiter, async (req, res) => {
  try {
    // Validate input
    const validInput = registerSchema.safeParse(req.body);
    if (!validInput.success) {
      return res.status(400).json({ error: validInput.error.issues });
    }

    const { email, password, name } = validInput.data;

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email }
    });

    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        name
      }
    });

    // Generate JWT token
    const token = signToken({
      id: user.id,
      email: user.email,
      role: (user as { role?: string }).role ?? 'user'
    });

    // Return user info and token (exclude password)
    const { password: _, ...userWithoutPassword } = user;
    res.status(201).json({
      user: userWithoutPassword,
      token
    });

  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Failed to register user' });
  }
});

// Login
authRouter.post('/login', authRateLimiter, async (req, res) => {
  try {
    // Validate input
    const validInput = loginSchema.safeParse(req.body);
    if (!validInput.success) {
      return res.status(400).json({ error: validInput.error.issues });
    }

    const { email, password } = validInput.data;

    // Find user by email
    const user = await prisma.user.findUnique({
      where: { email }
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (!user.password) {
      return res.status(401).json({
        error: 'This account uses Google Sign-In. Please continue with Google.'
      });
    }

    // Compare passwords
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Generate JWT token
    const token = signToken({
      id: user.id,
      email: user.email,
      role: (user as { role?: string }).role ?? 'user'
    });

    // Return user info and token (exclude password)
    const { password: _, ...userWithoutPassword } = user;
    res.json({
      user: userWithoutPassword,
      token
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Failed to login' });
  }
});

// Google Sign-In / Sign-Up (ID token verification)
authRouter.post('/google', async (req, res) => {
  try {
    const validInput = googleAuthSchema.safeParse(req.body);
    if (!validInput.success) {
      return res.status(400).json({ error: 'Missing Google credential' });
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      console.error('GOOGLE_CLIENT_ID is not configured');
      return res.status(500).json({ error: 'Google auth is not configured on the server' });
    }

    const googleClient = new OAuth2Client(clientId);
    const ticket = await googleClient.verifyIdToken({
      idToken: validInput.data.credential,
      audience: clientId
    });

    const payload = ticket.getPayload();
    if (!payload || !payload.email || !payload.sub) {
      return res.status(401).json({ error: 'Invalid Google token' });
    }

    if (!payload.email_verified) {
      return res.status(401).json({ error: 'Google email is not verified' });
    }

    const { sub: googleId, email, name, picture } = payload;

    // Find existing user by googleId or email (auto-link verified Google emails)
    let user = await prisma.user.findFirst({
      where: {
        OR: [{ googleId }, { email }]
      }
    });

    if (user) {
      const updateData: { googleId?: string; profileImage?: string } = {};
      if (!user.googleId) {
        updateData.googleId = googleId;
      }
      if (!user.profileImage && picture) {
        updateData.profileImage = picture;
      }
      if (Object.keys(updateData).length > 0) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: updateData
        });
      }
    } else {
      user = await prisma.user.create({
        data: {
          email,
          googleId,
          name: name || email.split('@')[0],
          profileImage: picture || null,
          password: null
        }
      });
    }

    const token = signToken({
      id: user.id,
      email: user.email,
      role: (user as { role?: string }).role ?? 'user'
    });

    const { password: _, ...userWithoutPassword } = user;
    res.json({
      user: userWithoutPassword,
      token
    });
  } catch (error) {
    console.error('Google auth error:', error);
    res.status(401).json({ error: 'Google authentication failed' });
  }
});

// Get current user
authRouter.get('/me', async (req, res) => {
  try {
    // Get auth header
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    // Verify token
    const decoded = verifyToken(token);

    // Get user
    const user = await prisma.user.findUnique({
      where: { id: decoded.id }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Return user info (exclude password)
    const { password, ...userWithoutPassword } = user;
    res.json({ user: userWithoutPassword });

  } catch (error) {
    // Handle expired tokens explicitly to help frontend react (logout/refresh)
    if ((error as any)?.name === 'TokenExpiredError') {
      res.status(401).json({ error: 'token_expired' });
      return;
    }
    console.error('Get current user error:', error);
    res.status(401).json({ error: 'Invalid token' });
  }
});

// Update user profile
authRouter.put('/profile', auth, profileUpload.single('profileImage'), async (req, res) => {
  try {
    const userId = req.user!.id;
    const { name, bio, education, interests, socialLinks } = req.body;

    // Prepare data for update
    const updateData: any = {};

    if (name) updateData.name = name;
    if (bio) updateData.bio = bio;
    if (education) updateData.education = education;

    // Parse JSON strings if they exist
    if (interests) {
      try {
        updateData.interests = JSON.parse(interests);
      } catch (error) {
        console.error('Error parsing interests:', error);
      }
    }

    if (socialLinks !== undefined && socialLinks !== '') {
      let parsedSocialLinks: unknown;
      if (typeof socialLinks === 'string') {
        try {
          parsedSocialLinks = JSON.parse(socialLinks);
        } catch {
          return res.status(400).json({ error: 'Invalid socialLinks JSON' });
        }
      } else {
        parsedSocialLinks = socialLinks;
      }

      if (
        !parsedSocialLinks ||
        typeof parsedSocialLinks !== 'object' ||
        Array.isArray(parsedSocialLinks)
      ) {
        return res.status(400).json({ error: 'socialLinks must be an object' });
      }

      for (const [key, value] of Object.entries(parsedSocialLinks as Record<string, unknown>)) {
        if (value === undefined || value === null || value === '') {
          continue;
        }
        if (typeof value !== 'string' || !isSafeHttpUrl(value)) {
          return res.status(400).json({
            error: `Invalid URL for socialLinks.${key}: must use http:// or https://`
          });
        }
      }

      updateData.socialLinks = parsedSocialLinks;
    }

    // Add profile image if uploaded via Cloudinary
    if (req.file) {
      // Cloudinary stores the URL in req.file.path
      updateData.profileImage = (req.file as any).path;

      // Delete old profile image from Cloudinary if it exists
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          profileImage: true
        }
      });

      if (user?.profileImage && user.profileImage.includes('cloudinary')) {
        try {
          // Extract public_id from the Cloudinary URL
          const urlParts = user.profileImage.split('/');
          const folderAndFile = urlParts.slice(urlParts.indexOf('student-notes-profiles')).join('/');
          const publicId = folderAndFile.replace(/\.[^.]+$/, ''); // Remove extension
          if (publicId) {
            await cloudinary.uploader.destroy(publicId);
          }
        } catch (error) {
          console.error('Error deleting old profile image from Cloudinary:', error);
        }
      }
    }

    // Update user
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: updateData
    });

    // Return user without password
    const { password, ...userWithoutPassword } = updatedUser;
    res.json(userWithoutPassword);

  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
}); 