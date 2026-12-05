import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getInbox, markNotificationsRead } from '#lib/server/notifications';
import { getNotificationRoomInfo, notificationRoomId } from '#lib/notifications';

export const load: PageServerLoad = async ({ params, locals }) => {
	if (!locals.user) redirect(303, '/login');

	const inbox = await getInbox(locals.user.id, 200);
	const items = inbox.filter((item) => notificationRoomId(item) === params.room);
	if (!items.length) error(404, 'Комната уведомлений не найдена');

	const room = getNotificationRoomInfo(params.room, items);
	if (!room) error(404, 'Комната уведомлений не найдена');

	await markNotificationsRead(
		items.filter((item) => !item.isRead).map((item) => item.id),
		locals.user.id
	);

	return {
		room,
		items: items.map((item) => ({ ...item, isRead: true }))
	};
};
