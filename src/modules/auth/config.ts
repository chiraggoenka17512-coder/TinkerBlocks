/**
 * Central feature flag for authentication.
 * Set VITE_ENABLE_AUTH=true in .env to enable Firebase/Classroom sign-in.
 * When false (default for local dev/testing), all login gates are bypassed
 * and a local guest user is loaded automatically.
 */
export const ENABLE_AUTH = import.meta.env.VITE_ENABLE_AUTH === 'true';
