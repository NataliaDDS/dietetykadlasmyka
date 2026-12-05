import type {APIRoute} from 'astro';
import {studioAdmin, studioCors, studioOrigin} from '../../../../lib/server/studio-access';
import {HttpError, json, limited} from '../../../../lib/server/security';
import {checkTpayAuthentication} from '../../../../lib/server/tpay-auth-check';

export const ALL: APIRoute = async ({request}) => {
  let origin: string;
  try {origin = studioOrigin(request);} catch {return json({error: 'Forbidden'}, 403);}
  if (request.method === 'OPTIONS') return studioCors(new Response(null, {status: 204}), origin);
  if (request.method !== 'POST') return studioCors(json({error: 'Method not allowed'}, 405), origin);
  try {
    const admin = await studioAdmin(request);
    await limited(`tpay-check:${admin.sanityUserId}`, 3, 60);
    return studioCors(json(await checkTpayAuthentication()), origin);
  } catch (error) {
    // Never return an upstream response, credential or arbitrary exception message.
    return studioCors(json({error: 'Nie udało się wykonać testu autoryzacji.'}, error instanceof HttpError ? error.status : 503), origin);
  }
};
