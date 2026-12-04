import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getChannelAnalytics } from '#lib/server/analytics';

const TABS = [
	'overview',
	'content',
	'reach',
	'engagement',
	'audience',
	'comments',
	'subtitles',
	'copyright',
	'monetization',
	'customization',
	'audio',
	'feedback'
] as const;

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) throw redirect(302, '/login');

	const requested = url.searchParams.get('tab') ?? 'overview';
	const tab = (TABS as readonly string[]).includes(requested) ? requested : 'overview';
	const analytics = await getChannelAnalytics(locals.user.id);

	return {
		analytics,
		tab,
		studioUser: {
			id: locals.user.id,
			name: locals.user.name,
			image: locals.user.image ?? null
		}
	};
};
