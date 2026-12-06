import { error, json } from '@sveltejs/kit';
import { randomUUID } from 'node:crypto';
import { and, desc, eq, gt } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '#lib/server/db';
import { videoViews, videos, viewSessions } from '#lib/server/db/schema';
import { getViewerKey } from '#lib/server/analytics';
import { incrementViews } from '#lib/server/queries';

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
	let body: { videoId?: unknown; sessionId?: unknown; seconds?: unknown; source?: unknown };
	try {
		body = await request.json();
	} catch {
		throw error(400, 'Неверный запрос');
	}

	const videoId = String(body.videoId ?? '');
	const sessionId = String(body.sessionId ?? '');
	if (!videoId || sessionId.length < 16 || sessionId.length > 64) throw error(400, 'Неверная сессия просмотра');

	const [video] = await db.select({ id: videos.id, userId: videos.userId, visibility: videos.visibility, duration: videos.duration, isShort: videos.isShort })
		.from(videos).where(eq(videos.id, videoId)).limit(1);
	if (!video || (video.visibility !== 'public' && video.userId !== locals.user?.id)) throw error(404, 'Видео не найдено');
	if (video.userId === locals.user?.id) return json({ counted: false, ignored: true });

	const viewerKey = getViewerKey(cookies, locals.user?.id);
	const source = body.source === 'short' ? 'short' : 'watch';
	const now = Math.floor(Date.now() / 1000);
	const requested = Number(body.seconds);
	const claimedSeconds = Number.isFinite(requested) ? Math.max(0, Math.min(15, Math.floor(requested))) : 0;

	let [session] = await db.select().from(viewSessions).where(eq(viewSessions.id, sessionId)).limit(1);
	if (session && (session.videoId !== videoId || session.viewerKey !== viewerKey)) throw error(409, 'Сессия просмотра недоступна');
	if (!session) {
		await db.insert(viewSessions).values({ id: sessionId, videoId, viewerKey, viewerId: locals.user?.id ?? null, source, watchedSeconds: 0, lastPingAt: now });
		return json({ counted: false, watchedSeconds: 0 });
	}

	const elapsed = Math.max(0, Math.min(15, now - session.lastPingAt));
	const accepted = Math.min(claimedSeconds, elapsed);
	if (accepted <= 0) return json({ counted: Boolean(session.viewEventId), watchedSeconds: session.watchedSeconds });
	const watchedSeconds = session.watchedSeconds + accepted;
	const thresholdLimit = video.isShort ? 10 : 30;
	const threshold = video.duration > 0
		? Math.min(thresholdLimit, video.duration, Math.max(3, Math.ceil(video.duration * 0.25)))
		: thresholdLimit;
	let viewEventId = session.viewEventId;

	const [updated] = await db.update(viewSessions)
		.set({ watchedSeconds, lastPingAt: now })
		.where(and(eq(viewSessions.id, sessionId), eq(viewSessions.lastPingAt, session.lastPingAt)))
		.returning({ id: viewSessions.id });
	if (!updated) return json({ counted: Boolean(session.viewEventId), watchedSeconds: session.watchedSeconds });
	if (!viewEventId && watchedSeconds >= threshold) {
		const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);
		const [recentView] = await db.select({ id: videoViews.id }).from(videoViews)
			.where(and(eq(videoViews.videoId, videoId), eq(videoViews.viewerKey, viewerKey), gt(videoViews.createdAt, sixHoursAgo)))
			.orderBy(desc(videoViews.createdAt)).limit(1);
		if (recentView) return json({ counted: false, watchedSeconds, duplicate: true });

		viewEventId = randomUUID();
		await db.insert(videoViews).values({
			id: viewEventId,
			videoId,
			viewerId: locals.user?.id ?? null,
			viewerKey,
			source: `qualified_${source}`,
			secondsWatched: watchedSeconds
		});
		await db.update(viewSessions).set({ viewEventId }).where(eq(viewSessions.id, sessionId));
		await incrementViews(videoId);
	}
	if (viewEventId) {
		await db.update(videoViews).set({ secondsWatched: watchedSeconds }).where(eq(videoViews.id, viewEventId));
	}

	return json({ counted: Boolean(viewEventId), watchedSeconds, threshold });
};
