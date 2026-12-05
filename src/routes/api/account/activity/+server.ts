import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { clearHistory } from '#lib/server/queries';
import { clearChannelViews } from '#lib/server/settings';

export const DELETE: RequestHandler = async ({ locals }) => {
	if (!locals.user) return json({ error: 'unauthorized' }, { status: 401 });

	await Promise.all([clearHistory(locals.user.id), clearChannelViews(locals.user.id)]);
	return json({ ok: true });
};
