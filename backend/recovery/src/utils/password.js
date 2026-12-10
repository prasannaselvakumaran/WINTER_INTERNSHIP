import bcrypt from 'bcryptjs';

export const PASSWORD_REQUIREMENT_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

export function hashPassword(password, rounds = 12) {
  return bcrypt.hash(password, rounds);
}

export function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}
