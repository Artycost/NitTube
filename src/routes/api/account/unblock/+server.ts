import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { unblockAccount } from '#lib/server/settings';

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) return json({ error: 'unauthorized' }, { status: 401 });
	const body = (await request.json().catch(() => null)) as { id?: string } | null;
	if (!body?.id) return json({ error: 'bad_request' }, { status: 400 });
	await unblockAccount(locals.user.id, body.id);
	return json({ ok: true });
};
