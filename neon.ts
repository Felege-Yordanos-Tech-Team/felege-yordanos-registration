import { defineConfig } from '@neon/config/v1';

// Object Storage is available in the project region selected at creation time.
// This project targets aws-us-east-2 (Ohio), a supported region.
export default defineConfig({
  auth: {
    appName: 'EOTC Sunday School Member Registration',
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      revokeSessionsOnPasswordReset: true,
    },
  },
  buckets: {
    'member-photos': { access: 'private' },
    'member-forms': { access: 'private' },
  },
  branch: (branch) => (branch.isDefault ? {} : { ttl: '7d' }),
});
