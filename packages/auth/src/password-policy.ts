export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordPolicyError =
  | "too_short"
  | "too_long"
  | "missing_letter"
  | "missing_number";

export function validatePasswordPolicy(
  password: string,
): PasswordPolicyError | undefined {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return "too_short";
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return "too_long";
  }
  if (!/[A-Za-z]/.test(password)) {
    return "missing_letter";
  }
  if (!/[0-9]/.test(password)) {
    return "missing_number";
  }
  return undefined;
}
