import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const tab = url.searchParams.get('tab');
	const target = tab ? `/studio/analytics?tab=${encodeURIComponent(tab)}` : '/studio/analytics';
	throw redirect(302, target);
};
