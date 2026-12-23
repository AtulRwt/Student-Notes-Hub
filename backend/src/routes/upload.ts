import express, { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { auth } from '../middleware/auth';
import { aiRateLimiter } from '../middleware/rateLimit';
import { geminiService } from '../services/ai/gemini';
import {
  getFileExtension,
  isAllowedUploadFile,
  uploadBufferToCloudinary,
  validateFileBuffer,
} from '../utils/fileValidation';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB limit
  },
  fileFilter: (_req, file, cb) => {
    if (isAllowedUploadFile(file.originalname, file.mimetype)) {
      cb(null, true);
    } else {
      const ext = getFileExtension(file.originalname);
      cb(
        new Error(
          `File type "${file.mimetype}" (.${ext}) is not supported. ` +
            `Supported formats: PDF, Word, PowerPoint, Excel, Text, CSV, Images, and more.`
        )
      );
    }
  },
});

// Custom error handling middleware for multer + magic-byte content validation
const uploadMiddleware = (req: Request, res: Response, next: NextFunction) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      console.error('Multer error in upload route:', err);
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'File too large. Maximum size is 25MB.' });
        }
      }
      return res.status(400).json({ error: err.message });
    }

    if (req.file) {
      const validation = validateFileBuffer(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype
      );
      if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
      }
    }

    next();
  });
};

// Upload file endpoint
router.post('/', auth, uploadMiddleware, async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const uploaded = await uploadBufferToCloudinary(req.file);

    res.json({
      url: uploaded.secure_url,
      fileName: req.file.originalname,
      fileType: req.file.mimetype,
      size: req.file.size,
    });
  } catch (error: unknown) {
    console.error('Upload error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to upload file';
    res.status(500).json({ error: errorMessage });
  }
});

// AI-powered metadata extraction endpoint
router.post(
  '/extract-metadata',
  auth,
  aiRateLimiter,
  uploadMiddleware,
  async (req: Request, res: Response) => {
    let cloudinaryUrl: string | null = null;
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      console.log(`Extracting metadata from file: ${req.file.originalname}`);

      const uploaded = await uploadBufferToCloudinary(req.file);
      cloudinaryUrl = uploaded.secure_url;

      // Extract text from the uploaded file (handles remote URLs via download)
      const extractedText = await geminiService.extractTextFromFile(cloudinaryUrl);

      // Use AI to extract metadata
      const metadata = await geminiService.extractDocumentMetadata(
        extractedText,
        req.file.originalname
      );

      // Return metadata along with file info
      res.json({
        url: cloudinaryUrl,
        fileName: req.file.originalname,
        fileType: req.file.mimetype,
        size: req.file.size,
        metadata: {
          title: metadata.title,
          description: metadata.description,
          suggestedTags: metadata.suggestedTags,
          detectedSemester: metadata.detectedSemester,
          confidence: metadata.confidence,
        },
      });
    } catch (error: unknown) {
      console.error('Metadata extraction error:', error);

      // If upload succeeded but AI extraction failed, still return file info without metadata
      if (req.file && cloudinaryUrl) {
        res.json({
          url: cloudinaryUrl,
          fileName: req.file.originalname,
          fileType: req.file.mimetype,
          size: req.file.size,
          metadata: null,
          error: 'Failed to extract metadata. Please fill the form manually.',
        });
      } else {
        const errorMessage = error instanceof Error ? error.message : 'Failed to process file';
        res.status(500).json({ error: errorMessage });
      }
    }
  }
);

export default router;
