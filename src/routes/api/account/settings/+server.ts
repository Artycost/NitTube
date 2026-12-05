import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getBlockedAccounts, getUserSettings, saveUserSettings, type UserSettings } from '#lib/server/settings';

const BOOLEAN_KEYS = [
	'notifications',
	'familyLinking',
	'securityAlerts',
	'profileSharing',
	'twoFactor',
	'privateAccount',
	'showHistory',
	'comments',
	'mentions',
	'downloads',
	'reuseContent',
	'showProfileOnLinks',
	'showViewers',
	'compact',
	'autoplay',
	'music',
	'messages',
	'saveData',
	'liveNotifications'
] as const;

const TEXT_KEYS = ['theme', 'subscriptionsVisibility', 'likedVisibility', 'ageRestriction'] as const;

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user) return json({ error: 'unauthorized' }, { status: 401 });
	const [settings, blocked] = await Promise.all([
		getUserSettings(locals.user.id),
		getBlockedAccounts(locals.user.id)
	]);
	return json({
		settings,
		blocked: blocked.map((item) => ({
			id: item.id,
			name: item.name,
			image: item.image,
			blockedAt: item.blockedAt ? new Date(item.blockedAt).toISOString() : null
		}))
	});
};

export const PATCH: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) return json({ error: 'unauthorized' }, { status: 401 });

	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!body || typeof body !== 'object') return json({ error: 'bad_request' }, { status: 400 });

	const patch: Partial<UserSettings> = {};
	for (const key of BOOLEAN_KEYS) {
		if (typeof body[key] === 'boolean') (patch as Record<string, unknown>)[key] = body[key];
	}
	for (const key of TEXT_KEYS) {
		if (typeof body[key] === 'string') (patch as Record<string, unknown>)[key] = body[key];
	}
	if (typeof body.dailyLimit === 'number' && Number.isFinite(body.dailyLimit)) {
		patch.dailyLimit = Math.max(0, Math.min(24 * 60, Math.round(body.dailyLimit)));
	}

	const settings = await saveUserSettings(locals.user.id, patch);
	return json({ settings });
};
