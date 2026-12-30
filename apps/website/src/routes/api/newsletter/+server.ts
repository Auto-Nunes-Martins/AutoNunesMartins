import { relayPublicForm } from '$lib/server/publicFormRelay';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = event => relayPublicForm('newsletter', event);
