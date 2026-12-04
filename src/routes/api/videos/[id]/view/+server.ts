import { error, json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '#lib/server/db';
import { videos } from '#lib/server/db/schema';
import { getViewerKey, recordVideoView } from '#lib/server/analytics';
import { incrementViews } from '#lib/server/queries';

export const POST: RequestHandler = async ({ params, locals, cookies }) => {
	const [video] = await db
		.select({ id: videos.id, userId: videos.userId, visibility: videos.visibility })
		.from(videos)
		.where(eq(videos.id, params.id))
		.limit(1);

	if (!video) throw error(404, 'Видео не найдено');
	if (video.visibility !== 'public' && video.userId !== locals.user?.id) {
		throw error(404, 'Видео не найдено');
	}

	const cookieName = `seen_${video.id}`;
	if (cookies.get(cookieName)) {
		return json({ counted: false });
	}

	cookies.set(cookieName, '1', {
		path: '/',
		maxAge: 60 * 60 * 6,
		httpOnly: true,
		sameSite: 'lax'
	});

	await incrementViews(video.id);
	await recordVideoView({
		videoId: video.id,
		viewerId: locals.user?.id ?? null,
		viewerKey: getViewerKey(cookies, locals.user?.id),
		source: 'short'
	});

	return json({ counted: true });
};
