import { error, redirect } from '@sveltejs/kit';
import { markNotificationRead } from '#lib/server/notifications';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	if (!locals.user) redirect(303, '/login');

	const notification = await markNotificationRead(params.id, locals.user.id);
	if (!notification) error(404, 'Уведомление не найдено');

	redirect(303, notification.href || '/notifications');
};
