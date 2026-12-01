import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { prismaMigrationUrl } from './src/config/database-urls.ts';
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  datasource: {
    url: prismaMigrationUrl(
      process.env.MIGRATION_DATABASE_URL ??
        process.env.DATABASE_URL ??
        'postgresql://invalid:invalid@127.0.0.1:55432/xelen_dev',
    ),
  },
});
