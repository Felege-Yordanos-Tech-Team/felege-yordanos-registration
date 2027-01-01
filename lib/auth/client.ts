'use client';

export const authClient = {
  async signOut(): Promise<void> {
    const response = await fetch('/api/auth/sign-out', {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
      credentials: 'same-origin',
    });
    if (!response.ok) throw new Error('Could not sign out.');
  },
};
