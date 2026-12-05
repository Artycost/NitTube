import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { auth } from '#lib/server/auth';

export const DELETE: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) return json({ error: 'unauthorized' }, { status: 401 });

	try {
		await auth.api.revokeOtherSessions({ headers: request.headers });
	} catch {
		return json({ error: 'Не удалось завершить сеансы' }, { status: 400 });
	}

	return json({ ok: true });
};
