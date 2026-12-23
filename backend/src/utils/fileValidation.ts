import path from 'path';
import cloudinary from '../config/cloudinary';

export const ALLOWED_EXTS = new Set([
  // Documents
  'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'txt', 'csv', 'tsv', 'rtf', 'odt', 'odp', 'ods',
  // Images (SVG intentionally excluded)
  'jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'tif', 'tiff', 'ico',
  // Archives
  'zip', 'rar',
]);

export const ALLOWED_MIME_TYPES = new Set([
  // PDF
  'application/pdf',
  // Word
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  // PowerPoint
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  // Excel
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  // Text / CSV / TSV
  'text/plain',
  'text/csv',
  'text/tab-separated-values',
  // OpenDocument
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.oasis.opendocument.presentation',
  // Rich text
  'application/rtf',
  'text/rtf',
  // Images (SVG MIME type intentionally excluded)
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/bmp',
  'image/webp',
  'image/tiff',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  // Archives
  'application/zip',
  'application/x-zip-compressed',
  'application/x-rar-compressed',
  'application/vnd.rar',
]);

const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'tif', 'tiff', 'ico']);
const ZIP_CONTAINER_EXTS = new Set(['zip', 'docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp']);
const OLE2_EXTS = new Set(['doc', 'xls', 'ppt']);
const TEXT_EXTS = new Set(['txt', 'csv', 'tsv']);

export function getFileExtension(originalname: string): string {
  return path.extname(originalname || '').toLowerCase().replace(/^\./, '');
}

export function isAllowedUploadFile(originalname: string, mimetype: string): boolean {
  const ext = getFileExtension(originalname);
  if (!ext || !ALLOWED_EXTS.has(ext)) {
    return false;
  }

  const normalizedMime = (mimetype || '').toLowerCase().split(';')[0].trim();
  if (!normalizedMime) {
    return false;
  }

  if (normalizedMime === 'application/octet-stream') {
    return true;
  }

  return ALLOWED_MIME_TYPES.has(normalizedMime);
}

function startsWithBytes(buffer: Buffer, bytes: number[], offset = 0): boolean {
  if (buffer.length < offset + bytes.length) {
    return false;
  }
  for (let i = 0; i < bytes.length; i++) {
    if (buffer[offset + i] !== bytes[i]) {
      return false;
    }
  }
  return true;
}

function hasExecutableSignature(buffer: Buffer): boolean {
  // PE/DOS MZ
  if (startsWithBytes(buffer, [0x4d, 0x5a])) return true;
  // ELF
  if (startsWithBytes(buffer, [0x7f, 0x45, 0x4c, 0x46])) return true;
  // Mach-O (32/64-bit, big/little endian, universal)
  if (
    startsWithBytes(buffer, [0xfe, 0xed, 0xfa, 0xce]) ||
    startsWithBytes(buffer, [0xfe, 0xed, 0xfa, 0xcf]) ||
    startsWithBytes(buffer, [0xce, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(buffer, [0xcf, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(buffer, [0xca, 0xfe, 0xba, 0xbe])
  ) {
    return true;
  }
  // Shebang script (#!)
  if (startsWithBytes(buffer, [0x23, 0x21])) return true;
  return false;
}

function isZipSignature(buffer: Buffer): boolean {
  return (
    startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWithBytes(buffer, [0x50, 0x4b, 0x05, 0x06]) ||
    startsWithBytes(buffer, [0x50, 0x4b, 0x07, 0x08])
  );
}

function isOle2Signature(buffer: Buffer): boolean {
  return startsWithBytes(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
}

function decodeUtf8WithoutBom(buffer: Buffer): string {
  const text = buffer.toString('utf8');
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function containsSvgSignature(text: string): boolean {
  return /<svg(?:\s|>|\/|$)/i.test(text) || /<!doctype\s+svg\b/i.test(text);
}

function containsScriptSignature(text: string): boolean {
  return /<script(?:\s|>|\/|$)/i.test(text);
}

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export function validateFileBuffer(
  buffer: Buffer,
  originalname: string,
  mimetype: string
): FileValidationResult {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { valid: false, error: 'Uploaded file is empty.' };
  }

  if (!isAllowedUploadFile(originalname, mimetype)) {
    const ext = getFileExtension(originalname);
    return {
      valid: false,
      error: `File type "${mimetype}" (.${ext}) is not supported.`,
    };
  }

  if (hasExecutableSignature(buffer)) {
    return { valid: false, error: 'Executable file content is not permitted.' };
  }

  const ext = getFileExtension(originalname);

  // Full UTF-8 SVG/XML-SVG scan for all non-ZIP / non-OLE2 files
  if (!isZipSignature(buffer) && !isOle2Signature(buffer)) {
    const fullText = decodeUtf8WithoutBom(buffer);
    if (containsSvgSignature(fullText)) {
      return { valid: false, error: 'SVG content is not permitted.' };
    }
    if (TEXT_EXTS.has(ext) && containsScriptSignature(fullText)) {
      return { valid: false, error: 'Active script content is not permitted in text uploads.' };
    }
  }

  if (ZIP_CONTAINER_EXTS.has(ext)) {
    if (!isZipSignature(buffer)) {
      return { valid: false, error: `File content does not match .${ext} format.` };
    }
    return { valid: true };
  }

  if (OLE2_EXTS.has(ext)) {
    if (!isOle2Signature(buffer)) {
      return { valid: false, error: `File content does not match .${ext} format.` };
    }
    return { valid: true };
  }

  if (TEXT_EXTS.has(ext)) {
    if (buffer.includes(0x00)) {
      return { valid: false, error: `File content does not match .${ext} text format.` };
    }
    return { valid: true };
  }

  switch (ext) {
    case 'pdf':
      if (!startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
        return { valid: false, error: 'File content does not match PDF format.' };
      }
      return { valid: true };

    case 'png':
      if (!startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
        return { valid: false, error: 'File content does not match PNG format.' };
      }
      return { valid: true };

    case 'jpg':
    case 'jpeg':
      if (!startsWithBytes(buffer, [0xff, 0xd8, 0xff])) {
        return { valid: false, error: 'File content does not match JPEG format.' };
      }
      return { valid: true };

    case 'gif': {
      const header = buffer.subarray(0, 6).toString('ascii');
      if (header !== 'GIF87a' && header !== 'GIF89a') {
        return { valid: false, error: 'File content does not match GIF format.' };
      }
      return { valid: true };
    }

    case 'bmp':
      if (!startsWithBytes(buffer, [0x42, 0x4d])) {
        return { valid: false, error: 'File content does not match BMP format.' };
      }
      return { valid: true };

    case 'webp':
      if (
        buffer.length < 12 ||
        buffer.subarray(0, 4).toString('ascii') !== 'RIFF' ||
        buffer.subarray(8, 12).toString('ascii') !== 'WEBP'
      ) {
        return { valid: false, error: 'File content does not match WebP format.' };
      }
      return { valid: true };

    case 'tif':
    case 'tiff':
      if (
        !startsWithBytes(buffer, [0x49, 0x49, 0x2a, 0x00]) &&
        !startsWithBytes(buffer, [0x4d, 0x4d, 0x00, 0x2a])
      ) {
        return { valid: false, error: 'File content does not match TIFF format.' };
      }
      return { valid: true };

    case 'ico':
      if (!startsWithBytes(buffer, [0x00, 0x00, 0x01, 0x00])) {
        return { valid: false, error: 'File content does not match ICO format.' };
      }
      return { valid: true };

    case 'rar':
      if (!startsWithBytes(buffer, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07])) {
        return { valid: false, error: 'File content does not match RAR format.' };
      }
      return { valid: true };

    case 'rtf':
      if (buffer.subarray(0, 5).toString('ascii') !== '{\\rtf') {
        return { valid: false, error: 'File content does not match RTF format.' };
      }
      return { valid: true };

    default:
      return { valid: false, error: `Unsupported file extension .${ext}.` };
  }
}

export interface CloudinaryUploadOptions {
  folder?: string;
  resourceType?: 'image' | 'auto' | 'raw';
}

export interface CloudinaryUploadResult {
  secure_url: string;
  public_id: string;
}

export function uploadBufferToCloudinary(
  file: Pick<Express.Multer.File, 'buffer' | 'originalname' | 'mimetype'>,
  options: CloudinaryUploadOptions = {}
): Promise<CloudinaryUploadResult> {
  const ext = getFileExtension(file.originalname);
  const baseName =
    file.originalname
      .split('.')
      .slice(0, -1)
      .join('.')
      .replace(/[^a-zA-Z0-9]/g, '_') || 'file';

  const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
  const publicIdBase = `${baseName}-${uniqueSuffix}`;

  const isImage = IMAGE_EXTS.has(ext) || file.mimetype.startsWith('image/');
  const isPdf = ext === 'pdf' || file.mimetype === 'application/pdf';

  let resourceType: 'image' | 'auto' | 'raw' = options.resourceType || 'raw';
  if (!options.resourceType) {
    if (isImage) {
      resourceType = 'image';
    } else if (isPdf) {
      resourceType = 'auto';
    }
  }

  const finalPublicId = resourceType === 'raw' && ext ? `${publicIdBase}.${ext}` : publicIdBase;

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: options.folder || 'student-notes-uploads',
        resource_type: resourceType,
        public_id: finalPublicId,
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          reject(error || new Error('Cloudinary upload failed'));
          return;
        }
        resolve({
          secure_url: result.secure_url,
          public_id: result.public_id,
        });
      }
    );

    uploadStream.end(file.buffer);
  });
}
