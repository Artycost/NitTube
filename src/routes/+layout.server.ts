import { getSubscribedChannels } from '#lib/server/queries';
import { isBanned, unbanExpired } from '#lib/server/moderation';
import { isAdmin } from '#lib/server/admin';
import { getUserSettings } from '#lib/server/settings';
import { getInbox, getUnreadCount } from '#lib/server/notifications';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	const authUser = locals.user;

	const banned = authUser
		? (authUser as unknown as { bannedUntil?: Date | null }).bannedUntil
		: null;

	const user = authUser
		? {
				id: authUser.id,
				name: authUser.name,
				email: authUser.email,
				image: authUser.image ?? null,
				verified: Boolean((authUser as { verified?: boolean }).verified),
				creator: Boolean((authUser as { creator?: boolean }).creator),
				bannedUntil: banned ? new Date(banned).toISOString() : null
			}
		: null;

	const subscriptions = user ? await getSubscribedChannels(user.id) : [];
	let ban = { banned: false, daysLeft: 0, reason: '' };
	if (user) {
		await unbanExpired(user.id);
		ban = await isBanned(user.id);
	}

	const settings = user ? await getUserSettings(user.id) : undefined;

	const notifications = user ? await getInbox(user.id, 6) : [];
	const notificationsUnread = user ? await getUnreadCount(user.id) : 0;

	return {
		user,
		subscriptions,
		ban,
		notifications,
		notificationsUnread,
		settings,
		isAdmin: isAdmin(locals.user?.email)
	};
};
