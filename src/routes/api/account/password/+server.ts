import { json } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import type { RequestHandler } from './$types';
import { auth } from '#lib/server/auth';

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) return json({ error: 'unauthorized' }, { status: 401 });

	const body = (await request.json().catch(() => null)) as
		| { currentPassword?: string; newPassword?: string }
		| null;
	const currentPassword = body?.currentPassword?.trim() ?? '';
	const newPassword = body?.newPassword ?? '';

	if (!currentPassword) return json({ error: 'Введите текущий пароль' }, { status: 400 });
	if (newPassword.length < 8) {
		return json({ error: 'Новый пароль должен быть не короче 8 символов' }, { status: 400 });
	}
	if (newPassword.length > 200) {
		return json({ error: 'Новый пароль слишком длинный' }, { status: 400 });
	}

	try {
		await auth.api.changePassword({
			body: { currentPassword, newPassword, revokeOtherSessions: true },
			headers: request.headers
		});
	} catch (error) {
		const raw = error instanceof APIError ? error.message : '';
		const message = /invalid password/i.test(raw)
			? 'Неверный текущий пароль'
			: raw || 'Не удалось изменить пароль';
		return json({ error: message }, { status: 400 });
	}

	return json({ ok: true });
};
