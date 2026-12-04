import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getInbox, markAllNotificationsRead } from '#lib/server/notifications';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');

	return {
		inbox: await getInbox(locals.user.id, 100)
	};
};

export const actions: Actions = {
	readAll: async ({ locals }) => {
		if (!locals.user) redirect(303, '/login');
		await markAllNotificationsRead(locals.user.id);
		redirect(303, '/notifications');
	}
};
