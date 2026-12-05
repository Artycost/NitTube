import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { auth } from '#lib/server/auth';

export const POST: RequestHandler = async ({ locals, request, cookies }) => {
	if (!locals.user) return json({ error: 'unauthorized' }, { status: 401 });

	await auth.api.revokeSessions({ headers: request.headers }).catch(() => undefined);
	await auth.api.signOut({ headers: request.headers }).catch(() => undefined);

	for (const name of cookies.getAll().map((cookie) => cookie.name)) {
		if (name.startsWith('better-auth')) cookies.delete(name);
	}

	return json({ ok: true });
};
