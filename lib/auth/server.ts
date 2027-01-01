import { createNeonAuth } from '@neon/auth/next/server';

const cookieSecret = process.env.NEON_AUTH_COOKIE_SECRET;
const baseUrl = process.env.NEON_AUTH_BASE_URL;
if (!cookieSecret || cookieSecret.length < 32 || !baseUrl) {
  throw new Error('NEON_AUTH_BASE_URL is required and NEON_AUTH_COOKIE_SECRET must be at least 32 characters.');
}

export const auth = createNeonAuth({
  baseUrl,
  cookies: {
    secret: cookieSecret,
    sessionDataTtl: 300,
  },
});

// The SDK marks optional plugin surfaces as unknown because their availability
// depends on the Managed Auth configuration. The deployed config enables the
// Admin plugin, so keep the narrow contract used by this server boundary here.
export const admin = auth.admin as {
  createUser(input: { email: string; name: string; password: string; role: 'user' | 'admin' }): Promise<{ error?: unknown; data?: { user?: { id: string } } }>;
  setRole(input: { userId: string; role: 'user' | 'admin' }): Promise<{ error?: unknown }>;
  revokeUserSessions(input: { userId: string }): Promise<{ error?: unknown }>;
  removeUser(input: { userId: string }): Promise<{ error?: unknown }>;
};

export function isNeonAuthConfigured(): boolean {
  return Boolean(process.env.NEON_AUTH_BASE_URL && process.env.NEON_AUTH_COOKIE_SECRET);
}
