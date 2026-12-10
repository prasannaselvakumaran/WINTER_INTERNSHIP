export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_REQUIREMENT_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

export function evaluatePassword(password = '') {
  const hasMinLength = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasExtended = password.length >= 12 || /[^A-Za-z0-9]/.test(password);
  const meetsMinimum = hasMinLength && hasLetter && hasNumber;

  let strength = 'None';
  if (password.length > 0) {
    if (!meetsMinimum) {
      strength = 'Weak';
    } else if (hasExtended) {
      strength = 'Strong';
    } else {
      strength = 'Good';
    }
  }

  return {
    hasMinLength,
    hasLetter,
    hasNumber,
    meetsMinimum,
    strength
  };
}
