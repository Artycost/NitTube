import { error, json } from '@sveltejs/kit';
import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '#lib/server/db';
import { likes, videos } from '#lib/server/db/schema';
import { createNotification } from '#lib/server/notifications';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, locals }) => {
	if (!locals.user) return json({ reaction: 0 });
	const [row] = await db
		.select({ type: likes.type })
		.from(likes)
		.where(and(eq(likes.userId, locals.user.id), eq(likes.videoId, params.id)))
		.limit(1);
	return json({ reaction: row?.type ?? 0 });
};

export const POST: RequestHandler = async ({ request, params, locals }) => {
	if (!locals.user) throw error(401, 'Требуется авторизация');

	const videoId = params.id;
	if (!videoId) throw error(400, 'Неверный запрос');

	const [videoRow] = await db
		.select({ userId: videos.userId, title: videos.title })
		.from(videos)
		.where(eq(videos.id, videoId))
		.limit(1);
	if (!videoRow) throw error(404, 'Видео не найдено');

	let body: { type?: unknown };
	try {
		body = await request.json();
	} catch {
		throw error(400, 'Неверный запрос');
	}

	const type = Number(body.type);
	if (![1, -1, 0].includes(type)) throw error(400, 'Неверный тип реакции');

	const [previous] = await db
		.select({ type: likes.type })
		.from(likes)
		.where(and(eq(likes.userId, locals.user.id), eq(likes.videoId, videoId)))
		.limit(1);

	if (type === 0) {
		await db.delete(likes).where(and(eq(likes.userId, locals.user.id), eq(likes.videoId, videoId)));
	} else {
		await db
			.insert(likes)
			.values({ id: randomUUID(), userId: locals.user.id, videoId, type })
			.onConflictDoUpdate({
				target: [likes.userId, likes.videoId],
				set: { type }
			});
	}

	const [likeRow] = await db
		.select({ count: sql<number>`count(*)` })
		.from(likes)
		.where(and(eq(likes.videoId, videoId), eq(likes.type, 1)));

	const [dislikeRow] = await db
		.select({ count: sql<number>`count(*)` })
		.from(likes)
		.where(and(eq(likes.videoId, videoId), eq(likes.type, -1)));

	const likeCount = Number(likeRow?.count ?? 0);
	const dislikeCount = Number(dislikeRow?.count ?? 0);

	await db.update(videos).set({ likeCount, dislikeCount }).where(eq(videos.id, videoId));

	if (type === 1 && previous?.type !== 1 && videoRow.userId !== locals.user.id) {
		await createNotification({
			createdBy: locals.user.id,
			userId: videoRow.userId,
			kind: 'activity',
			title: 'Новый лайк',
			body: `${locals.user.name} поставил лайк видео «${videoRow.title}».`,
			href: `/watch/${videoId}`
		});
	}

	return json({ likes: likeCount, dislikes: dislikeCount, reaction: type });
};
