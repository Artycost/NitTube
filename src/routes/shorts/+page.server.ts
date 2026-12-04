import { randomUUID } from 'node:crypto';
import type { PageServerLoad } from './$types';
import { getShorts, getShortsVideo } from '#lib/server/queries';

export const load: PageServerLoad = async ({ url, locals }) => {
	let shorts = await getShorts(locals.user?.id, randomUUID());
	const requested = url.searchParams.get('v');
	let initialId: string | null = null;

	if (requested) {
		if (shorts.some((video) => video.id === requested)) {
			initialId = requested;
		} else {
			// Прямая ссылка на обычный (в том числе горизонтальный) ролик —
			// показываем его в полноэкранном плеере первым.
			const extra = await getShortsVideo(requested);
			if (extra) {
				shorts = [extra, ...shorts];
				initialId = requested;
			}
		}
	}

	return { shorts, initialId };
};
