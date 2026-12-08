import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';
export default defineConfig({
  schema: './src/lib/server/schema.ts',
  out: './drizzle-mariadb',
  dialect: 'mysql',
  dbCredentials: {
    url:
      process.env.DATABASE_URL ||
      'mysql://user:password@127.0.0.1:3306/dietetyk',
  },
});
