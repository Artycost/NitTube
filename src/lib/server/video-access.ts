import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from './db';
import { videos } from './db/schema';
import { isPrivateAccount } from './settings';

export async function requireVideoAccess(videoId: string, viewerId?: string | null) {
	const [video] = await db.select().from(videos).where(eq(videos.id, videoId)).limit(1);
	if (!video) throw error(404, 'Видео не найдено');
	if (viewerId !== video.userId && (
		video.visibility !== 'public' || video.copyrightStatus === 'claimed' ||
		await isPrivateAccount(video.userId)
	)) throw error(404, 'Видео не найдено');
	return video;
}
