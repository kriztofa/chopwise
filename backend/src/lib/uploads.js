const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const ApiError = require('../utils/ApiError');

// Images are stored on local disk under backend/uploads and served at /uploads.
// For production, swap saveImage() for S3 / Cloudinary; callers only use the returned URL.
const UPLOAD_DIR = path.resolve(__dirname, '../../uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_BYTES = 3 * 1024 * 1024;
const SIGNATURES = [
  { ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png', test: (b) => b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: 'webp', test: (b) => b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP' },
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
});

/** Express middleware for a single `image` field, with friendly errors. */
const singleImage = (req, res, next) => upload.single('image')(req, res, (err) => {
  if (err?.code === 'LIMIT_FILE_SIZE') return next(ApiError.badRequest('Image must be 3 MB or smaller'));
  if (err) return next(ApiError.badRequest(err.message));
  if (!req.file) return next(ApiError.badRequest('Attach an image in the "image" field'));
  next();
});

/** Validates the file by its bytes (not its claimed type) and stores it. Returns the public URL path. */
function saveImage(file, prefix) {
  const sig = SIGNATURES.find((s) => s.test(file.buffer));
  if (!sig) throw ApiError.badRequest('Only JPG, PNG or WebP images are allowed');
  const name = `${prefix}-${crypto.randomBytes(12).toString('hex')}.${sig.ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), file.buffer);
  return `/uploads/${name}`;
}

module.exports = { singleImage, saveImage, UPLOAD_DIR };
