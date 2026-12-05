import { json } from '@sveltejs/kit';
import { and, desc, eq, isNull, ne, or } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '#lib/server/db';
import { user, userSettings, videos } from '#lib/server/db/schema';

export const GET: RequestHandler = async () => {
	const rows = await db
		.select({
			id: videos.id,
			title: videos.title,
			thumbnail: videos.thumbnail,
			src: videos.videoUrl,
			duration: videos.duration,
			isShort: videos.isShort,
			author: user.name
		})
		.from(videos)
		.innerJoin(user, eq(videos.userId, user.id))
		.leftJoin(userSettings, eq(userSettings.userId, videos.userId))
		.where(
			and(
				eq(videos.visibility, 'public'),
				ne(videos.copyrightStatus, 'claimed'),
				or(isNull(userSettings.userId), eq(userSettings.privateAccount, false))
			)
		)
		.orderBy(desc(videos.publishedAt))
		.limit(200);

	return json({ videos: rows });
};
