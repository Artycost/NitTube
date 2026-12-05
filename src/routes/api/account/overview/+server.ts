import { json } from '@sveltejs/kit';
import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { auth } from '#lib/server/auth';
import { db } from '#lib/server/db';
import { videos } from '#lib/server/db/schema';
import { getHistory, getUserProfile } from '#lib/server/queries';
import {
	getBlockedAccounts,
	getChannelVisitors,
	getUserSettings,
	getViewedChannels,
	saveUserSettings
} from '#lib/server/settings';

function createLoginKey() {
	const raw = randomBytes(8).toString('hex').toUpperCase();
	return raw.match(/.{4}/g)?.join('-') ?? raw;
}

export const GET: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) return json({ error: 'unauthorized' }, { status: 401 });

	let settings = await getUserSettings(locals.user.id);
	if (!settings.loginKey) {
		settings = await saveUserSettings(locals.user.id, { loginKey: createLoginKey() });
	}

	const [profile, history, channels, blocked, ownVideos, sessions] = await Promise.all([
		getUserProfile(locals.user.id),
		getHistory(locals.user.id),
		getViewedChannels(locals.user.id),
		getBlockedAccounts(locals.user.id),
		db
			.select({ visibility: videos.visibility, isShort: videos.isShort })
			.from(videos)
			.where(eq(videos.userId, locals.user.id)),
		auth.api
			.listSessions({ headers: request.headers })
			.catch(() => [] as { id: string }[])
	]);

	const visitors = settings.showHistory ? await getChannelVisitors(locals.user.id) : [];

	if (!profile) return json({ error: 'not_found' }, { status: 404 });

	return json({
		profile: {
			id: profile.id,
			name: profile.name,
			username: profile.username ?? '',
			email: profile.email ?? '',
			bio: profile.bio ?? '',
			image: profile.image ?? '',
			banner: profile.banner ?? '',
			verified: profile.verified
		},
		settings,
		blocked: blocked.map((item) => ({
			id: item.id,
			name: item.name,
			image: item.image,
			blockedAt: item.blockedAt ? new Date(item.blockedAt).toISOString() : null
		})),
		activity: {
			videos: history.slice(0, 8).map((video) => ({
				id: video.id,
				title: video.title,
				thumbnail: video.thumbnail,
				isShort: video.isShort,
				watchedAt: video.watchedAt ? new Date(video.watchedAt).toISOString() : null
			})),
			channels: channels.slice(0, 8).map((channel) => ({
				id: channel.id,
				name: channel.name,
				image: channel.image,
				viewedAt: channel.viewedAt ? new Date(channel.viewedAt).toISOString() : null
			})),
			visitors: visitors.slice(0, 8).map((visitor) => ({
				id: visitor.id,
				name: visitor.name,
				image: visitor.image,
				viewedAt: visitor.viewedAt ? new Date(visitor.viewedAt).toISOString() : null
			}))
		},
		publications: {
			total: ownVideos.length,
			public: ownVideos.filter((video) => video.visibility === 'public').length,
			private: ownVideos.filter((video) => video.visibility === 'private').length,
			unlisted: ownVideos.filter((video) => video.visibility === 'unlisted').length,
			shorts: ownVideos.filter((video) => video.isShort).length
		},
		sessionCount: Array.isArray(sessions) ? sessions.length : 0,
		monetization: {
			connected: false,
			balance: 0,
			available: 0,
			currency: '₽',
			reason: 'Монетизация не подключена'
		},
		offlineLimit: 200
	});
};
