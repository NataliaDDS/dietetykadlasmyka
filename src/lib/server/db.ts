import { drizzle } from 'drizzle-orm/mysql2';
import * as schema from './schema';
import { required } from './env';
let instance: ReturnType<typeof drizzle<typeof schema>> | undefined;
export function db() {
  return (instance ??= drizzle(
    required('DATABASE_URL'),
    { schema, mode: 'default' },
  ));
}
export type Tx = Parameters<Parameters<ReturnType<typeof db>['transaction']>[0]>[0];
