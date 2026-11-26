import { handleApiRequest } from './_router.ts';
import type { PagesEventContext } from './_types.ts';

export async function onRequest(context: PagesEventContext): Promise<Response> {
  return handleApiRequest(context.request, context.env);
}
