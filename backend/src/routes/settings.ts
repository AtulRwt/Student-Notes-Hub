import express from 'express';
import { z } from 'zod';
import { prisma } from '../index';
import { auth } from '../middleware/auth';
import bcrypt from 'bcrypt';

export const settingsRouter = express.Router();

// All settings routes require authentication
settingsRouter.use(auth);

// Define validation schemas
const accountSettingsSchema = z.object({
  email: z.string().email('Invalid email address').optional(),
  password: z.object({
    oldPassword: z.string().optional(),
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
  }).optional(),
});

const notificationSettingsSchema = z.object({
  emailNotifications: z.boolean().optional(),
  newComments: z.boolean().optional(),
  newFollowers: z.boolean().optional(),
  connectionRequests: z.boolean().optional(),
  notesFromFollowing: z.boolean().optional(),
  systemAnnouncements: z.boolean().optional(),
});

const appearanceSettingsSchema = z.object({
  theme: z.enum(['dark', 'light']).optional(),
  fontSize: z.enum(['small', 'medium', 'large']).optional(),
  reducedMotion: z.boolean().optional(),
  highContrast: z.boolean().optional(),
});

const securitySettingsSchema = z.object({
  twoFactorAuth: z.boolean().optional(),
  loginAlerts: z.boolean().optional(),
  sessionTimeout: z.string().optional(),
});

// Get all user settings
settingsRouter.get('/', async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'User not authenticated' });
    }
    
    const userId = req.user.id;
    
    // Get user settings and whether the user has a local password set
    const [userSettings, userRecord] = await Promise.all([
      prisma.userSettings.findUnique({
        where: { userId }
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { password: true }
      })
    ]);

    const hasPassword = Boolean(userRecord?.password);
    
    if (!userSettings) {
      // Create default settings if none exist
      const defaultSettings = {
        userId,
        notifications: {
          emailNotifications: true,
          newComments: true,
          newFollowers: true,
          connectionRequests: true,
          notesFromFollowing: true,
          systemAnnouncements: true
        },
        appearance: {
          theme: 'dark',
          fontSize: 'medium',
          reducedMotion: false,
          highContrast: false
        },
        security: {
          twoFactorAuth: false,
          loginAlerts: true,
          sessionTimeout: '1 hour'
        }
      };
      
      const newSettings = await prisma.userSettings.create({
        data: defaultSettings
      });
      
      return res.json({ ...newSettings, hasPassword });
    }
    
    return res.json({ ...userSettings, hasPassword });
  } catch (error) {
    console.error('Error fetching user settings:', error);
    return res.status(500).json({ error: 'Failed to fetch user settings' });
  }
});

// Update account settings
settingsRouter.patch('/account', async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'User not authenticated' });
    }
    
    const userId = req.user.id;
    const validationResult = accountSettingsSchema.safeParse(req.body);
    
    if (!validationResult.success) {
      return res.status(400).json({ error: validationResult.error.issues });
    }
    
    const { email, password } = validationResult.data;
    const updateData: any = {};
    
    // Handle email update
    if (email) {
      // Check if email already exists for another user
      const existingUser = await prisma.user.findUnique({
        where: { email }
      });
      
      if (existingUser && existingUser.id !== userId) {
        return res.status(400).json({ error: 'Email already in use' });
      }
      
      updateData.email = email;
    }
    
    // Handle password update or initial password setup (for Google Sign-In users)
    let isSettingInitialPassword = false;
    if (password) {
      const { oldPassword, newPassword } = password;
      
      // Get user's current password
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { password: true }
      });
      
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      if (user.password) {
        if (!oldPassword) {
          return res.status(400).json({ error: 'Current password is required' });
        }

        try {
          const passwordIsValid = await bcrypt.compare(oldPassword, user.password);

          if (!passwordIsValid) {
            return res.status(400).json({ error: 'Current password is incorrect' });
          }
        } catch (error) {
          console.error('Password verification error:', error);
          return res.status(500).json({ error: 'Error verifying password' });
        }
      } else {
        isSettingInitialPassword = true;
      }

      // Validate new password
      if (newPassword.length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters long' });
      }

      // Hash the new password for storage
      const saltRounds = 10;
      updateData.password = await bcrypt.hash(newPassword, saltRounds);
    }
    
    // Update user
    if (Object.keys(updateData).length > 0) {
      await prisma.user.update({
        where: { id: userId },
        data: updateData
      });
    }
    
    return res.json({
      success: true,
      message: isSettingInitialPassword
        ? 'Password set successfully'
        : 'Account settings updated successfully',
      ...(updateData.password ? { hasPassword: true } : {})
    });
  } catch (error) {
    console.error('Error updating account settings:', error);
    return res.status(500).json({ error: 'Failed to update account settings' });
  }
});

// Update notification settings
settingsRouter.patch('/notifications', async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'User not authenticated' });
    }
    
    const userId = req.user.id;
    const validationResult = notificationSettingsSchema.safeParse(req.body);
    
    if (!validationResult.success) {
      return res.status(400).json({ error: validationResult.error.issues });
    }
    
    // Update or create user settings
    await prisma.userSettings.upsert({
      where: { userId },
      update: {
        notifications: validationResult.data
      },
      create: {
        userId,
        notifications: validationResult.data,
        appearance: {
          theme: 'dark',
          fontSize: 'medium',
          reducedMotion: false,
          highContrast: false
        },
        security: {
          twoFactorAuth: false,
          loginAlerts: true,
          sessionTimeout: '1 hour'
        }
      }
    });
    
    return res.json({ success: true, message: 'Notification settings updated successfully' });
  } catch (error) {
    console.error('Error updating notification settings:', error);
    return res.status(500).json({ error: 'Failed to update notification settings' });
  }
});

// Update appearance settings
settingsRouter.patch('/appearance', async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'User not authenticated' });
    }
    
    const userId = req.user.id;
    const validationResult = appearanceSettingsSchema.safeParse(req.body);
    
    if (!validationResult.success) {
      return res.status(400).json({ error: validationResult.error.issues });
    }
    
    // Update or create user settings
    await prisma.userSettings.upsert({
      where: { userId },
      update: {
        appearance: validationResult.data
      },
      create: {
        userId,
        appearance: validationResult.data,
        notifications: {
          emailNotifications: true,
          newComments: true,
          newFollowers: true,
          connectionRequests: true,
          notesFromFollowing: true,
          systemAnnouncements: true
        },
        security: {
          twoFactorAuth: false,
          loginAlerts: true,
          sessionTimeout: '1 hour'
        }
      }
    });
    
    return res.json({ success: true, message: 'Appearance settings updated successfully' });
  } catch (error) {
    console.error('Error updating appearance settings:', error);
    return res.status(500).json({ error: 'Failed to update appearance settings' });
  }
});

// Update security settings
settingsRouter.patch('/security', async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'User not authenticated' });
    }
    
    const userId = req.user.id;
    const validationResult = securitySettingsSchema.safeParse(req.body);
    
    if (!validationResult.success) {
      return res.status(400).json({ error: validationResult.error.issues });
    }
    
    // Update or create user settings
    await prisma.userSettings.upsert({
      where: { userId },
      update: {
        security: validationResult.data
      },
      create: {
        userId,
        security: validationResult.data,
        notifications: {
          emailNotifications: true,
          newComments: true,
          newFollowers: true,
          connectionRequests: true,
          notesFromFollowing: true,
          systemAnnouncements: true
        },
        appearance: {
          theme: 'dark',
          fontSize: 'medium',
          reducedMotion: false,
          highContrast: false
        }
      }
    });
    
    return res.json({ success: true, message: 'Security settings updated successfully' });
  } catch (error) {
    console.error('Error updating security settings:', error);
    return res.status(500).json({ error: 'Failed to update security settings' });
  }
}); 