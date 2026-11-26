import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { ValidationError } from '../../../core/domain/errors';

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
};

export function createImageUpload(uploadDir: string) {
  mkdirSync(uploadDir, { recursive: true });
  return multer({
    storage: multer.diskStorage({
      destination: uploadDir,
      filename: (_req, file, cb) => cb(null, `product-${randomUUID()}${EXTENSIONS[file.mimetype]}`),
    }),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => {
      if (Object.hasOwn(EXTENSIONS, file.mimetype)) cb(null, true);
      else cb(new ValidationError([{ field: 'image', message: 'Formats acceptés : jpeg, png, gif, webp' }]));
    },
  }).single('image');
}

export const imagePath = (file: Express.Multer.File | undefined): string | null => (file ? `/images/${path.basename(file.filename)}` : null);
