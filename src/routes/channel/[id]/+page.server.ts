import { error } from '@sveltejs/kit';
import { getChannel, getChannelVideos, getHistory, getLiveStreams, isSubscribed } from '#lib/server/queries';
import {
	getChannelVisitors,
	isPrivateAccount,
	recordChannelView
} from '#lib/server/settings';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals, url }) => {
	const channel = await getChannel(params.id);
	if (!channel) throw error(404, 'Канал не найден');

	const isOwner = locals.user?.id === channel.id;
	const privateAccount = await isPrivateAccount(channel.id);
	const canView = isOwner || !privateAccount;
	const videos = canView ? await getChannelVideos(channel.id, isOwner) : [];
	const subscribed =
		locals.user && !isOwner ? await isSubscribed(locals.user.id, channel.id) : false;
	const rawTab = url.searchParams.get('tab');
	const tab = rawTab === 'about' || rawTab === 'history' ? rawTab : 'videos';

	if (locals.user && !isOwner) {
		void recordChannelView(locals.user.id, channel.id).catch(() => {});
	}

	const history = isOwner && tab === 'history' ? await getHistory(locals.user!.id) : [];
	const visitors = isOwner ? await getChannelVisitors(channel.id) : [];

	return {
		channel,
		videos,
		liveStreams: canView ? await getLiveStreams(channel.id) : [],
		isOwner,
		subscribed,
		tab,
		privateAccount,
		canView,
		history,
		visitors
	};
};
