import type { User } from 'firebase/auth';

export type PortalRole = 'citizen' | 'responder';

const responderEmails = (process.env.EXPO_PUBLIC_INITIAL_RESPONDER_ADMIN_EMAILS || 'admin@example.com')
  .split(',')
  .map((email: string) => email.trim().toLocaleLowerCase())
  .filter(Boolean);

export function isResponderEmail(email?: string | null) {
  return Boolean(email && responderEmails.includes(email.trim().toLocaleLowerCase()));
}

export function resolvePortalRole(user: Pick<User, 'email'>): PortalRole {
  return isResponderEmail(user.email) ? 'responder' : 'citizen';
}
