import { createAuthClient } from '@neon/auth';
import { BetterAuthReactAdapter } from '@neon/auth/react/adapters';

const url = import.meta.env.VITE_NEON_AUTH_URL;
export const authClient = url
  ? createAuthClient(url, { adapter: BetterAuthReactAdapter({ fetchOptions: { credentials: 'include' } }) })
  : null;
// Tolerates quotes, spaces, a trailing slash or a trailing /api in the setting.
export const API = (import.meta.env.VITE_API_URL || 'http://localhost:4000')
  .trim().replace(/^["']+|["']+$/g, '').replace(/\/+$/, '').replace(/\/api$/, '');
