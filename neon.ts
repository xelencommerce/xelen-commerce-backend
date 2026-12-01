import { defineConfig } from '@neon/config/v1';

// PostgreSQL only. NestJS continues to own authentication, APIs and background jobs.
// No managed Auth, Data API, functions, storage or compute changes are declared.
export default defineConfig({});
