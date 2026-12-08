import { processOutbox } from '../../src/lib/server/email';
import { env } from '../../src/lib/server/env';

export default async () => {
  if (env('SHOP_STORAGE', 'mariadb') === 'sanity' && !env('SANITY_ORDERS_TOKEN'))
    return new Response(null, { status: 204 });
  await processOutbox();
  return new Response(null, { status: 204 });
};
export const config = { schedule: '* * * * *' };
