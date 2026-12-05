import { json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { auth } from '#lib/server/auth';
import { db } from '#lib/server/db';
import { user } from '#lib/server/db/schema';

export const POST: RequestHandler = async ({ locals, request, cookies }) => {
	if (!locals.user) return json({ error: 'unauthorized' }, { status: 401 });

	const body = (await request.json().catch(() => null)) as
		| { password?: string; confirm?: string }
		| null;
	const password = body?.password ?? '';
	const confirm = body?.confirm?.trim().toUpperCase() ?? '';

	if (confirm !== 'УДАЛИТЬ') {
		return json({ error: 'Введите слово УДАЛИТЬ для подтверждения' }, { status: 400 });
	}
	if (!password) return json({ error: 'Введите пароль' }, { status: 400 });

	const check = await auth.api
		.verifyPassword({ body: { password }, headers: request.headers })
		.catch(() => null);
	if (!check || check.status === false) {
		return json({ error: 'Неверный пароль' }, { status: 400 });
	}

	await db.delete(user).where(eq(user.id, locals.user.id));
	for (const name of cookies.getAll().map((cookie) => cookie.name)) {
		if (name.startsWith('better-auth')) cookies.delete(name);
	}

	return json({ ok: true });
};
