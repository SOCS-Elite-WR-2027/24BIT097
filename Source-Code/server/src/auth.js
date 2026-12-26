import crypto from 'node:crypto';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_ROLES = new Set(['parent', 'caregiver']);
const ALLOWED_PHOTO_PREFIXES = [
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
  'data:image/webp;base64,',
];
const MAX_PHOTO_DATA_URL_LENGTH = 2_800_000; // ~2 MB binary image

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;

  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function validateRegistration(body = {}) {
  const errors = {};

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const neighbourhood =
    typeof body.neighbourhood === 'string' ? body.neighbourhood.trim() : '';
  const role = typeof body.role === 'string' ? body.role.trim().toLowerCase() : '';
  const photo = typeof body.photo === 'string' ? body.photo.trim() : '';

  if (fullName.length < 2) {
    errors.fullName = 'Please enter your full name (at least 2 characters).';
  }

  if (!email || !EMAIL_RE.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }

  const digits = phone.replace(/\D/g, '');
  if (!phone || digits.length < 7 || digits.length > 15) {
    errors.phone = 'Please enter a valid phone number (7–15 digits).';
  }

  if (password.length < 8) {
    errors.password = 'Password must be at least 8 characters long.';
  }

  if (neighbourhood.length < 2) {
    errors.neighbourhood = 'Please enter your neighbourhood.';
  }

  if (!ALLOWED_ROLES.has(role)) {
    errors.role = 'Please choose either Parent or Caregiver.';
  }

  let safePhoto = null;
  if (photo) {
    const validType = ALLOWED_PHOTO_PREFIXES.some((prefix) =>
      photo.startsWith(prefix)
    );
    if (!validType) {
      errors.photo = 'Photo must be a PNG, JPEG, or WebP image.';
    } else if (photo.length > MAX_PHOTO_DATA_URL_LENGTH) {
      errors.photo = 'Photo is too large. Please choose an image under 2 MB.';
    } else {
      safePhoto = photo;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: {
      fullName,
      email,
      phone,
      password,
      neighbourhood,
      role,
      photo: safePhoto,
    },
  };
}
