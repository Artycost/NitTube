import { clearHistory, getHistory } from '#lib/server/queries';
import { clearChannelViews, getViewedChannels } from '#lib/server/settings';
import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) throw redirect(302, '/login');
	const [videos, channels] = await Promise.all([
		getHistory(locals.user.id),
		getViewedChannels(locals.user.id)
	]);
	return {
		videos,
		channels: channels.map((channel) => ({
			...channel,
			viewedAt: channel.viewedAt ? new Date(channel.viewedAt).toISOString() : null
		}))
	};
};

export const actions: Actions = {
	clear: async ({ locals }) => {
		if (!locals.user) throw redirect(302, '/login');
		await Promise.all([clearHistory(locals.user.id), clearChannelViews(locals.user.id)]);
		return { cleared: true };
	}
};
