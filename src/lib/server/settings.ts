import { randomUUID } from 'node:crypto';
import { and, desc, eq, ne, or } from 'drizzle-orm';
import { db } from '#lib/server/db';
import { blockedUsers, channelViews, user, userSettings } from '#lib/server/db/schema';

export type VisibilityScope = 'everyone' | 'followers' | 'only_me';
export type AgeRestriction = 'all' | '16' | '18';

export const DEFAULT_SETTINGS = {
	theme: 'system' as 'light' | 'dark' | 'system',
	// Активность
	notifications: true,
	dailyLimit: 0,
	familyLinking: false,
	// Аккаунт
	securityAlerts: true,
	profileSharing: true,
	twoFactor: false,
	// Видимость
	privateAccount: false,
	showHistory: true,
	// Взаимодействие
	comments: true,
	mentions: true,
	downloads: true,
	reuseContent: true,
	showProfileOnLinks: true,
	showViewers: true,
	subscriptionsVisibility: 'everyone' as VisibilityScope,
	likedVisibility: 'everyone' as VisibilityScope,
	// Контент и отображение
	compact: false,
	autoplay: true,
	music: true,
	messages: true,
	saveData: false,
	ageRestriction: 'all' as AgeRestriction,
	// Эфир
	liveNotifications: true,
	// Ключ входа (генерируется на сервере, показывается в аккаунте)
	loginKey: ''
};

export type UserSettings = typeof DEFAULT_SETTINGS;
export type PublicSettings = Omit<UserSettings, never>;

const BOOLEANS: (keyof UserSettings)[] = [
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
];

const VISIBILITY: VisibilityScope[] = ['everyone', 'followers', 'only_me'];
const AGES: AgeRestriction[] = ['all', '16', '18'];

function normalize(value: unknown): UserSettings {
	const result: UserSettings = { ...DEFAULT_SETTINGS };
	if (!value || typeof value !== 'object') return result;
	const raw = value as Record<string, unknown>;

	if (raw.theme === 'light' || raw.theme === 'dark' || raw.theme === 'system') result.theme = raw.theme;
	for (const key of BOOLEANS) {
		if (typeof raw[key] === 'boolean') (result[key] as boolean) = raw[key] as boolean;
	}
	if (typeof raw.dailyLimit === 'number' && Number.isFinite(raw.dailyLimit)) {
		result.dailyLimit = Math.max(0, Math.min(24 * 60, Math.round(raw.dailyLimit)));
	}
	if (VISIBILITY.includes(raw.subscriptionsVisibility as VisibilityScope)) {
		result.subscriptionsVisibility = raw.subscriptionsVisibility as VisibilityScope;
	}
	if (VISIBILITY.includes(raw.likedVisibility as VisibilityScope)) {
		result.likedVisibility = raw.likedVisibility as VisibilityScope;
	}
	if (AGES.includes(raw.ageRestriction as AgeRestriction)) {
		result.ageRestriction = raw.ageRestriction as AgeRestriction;
	}
	if (typeof raw.loginKey === 'string' && /^[A-Z0-9-]{6,32}$/.test(raw.loginKey)) {
		result.loginKey = raw.loginKey;
	}
	return result;
}

export async function getUserSettings(userId: string): Promise<UserSettings> {
	const [row] = await db
		.select()
		.from(userSettings)
		.where(eq(userSettings.userId, userId))
		.limit(1);
	if (!row) return { ...DEFAULT_SETTINGS };
	try {
		return normalize(JSON.parse(row.values));
	} catch {
		return { ...DEFAULT_SETTINGS };
	}
}

export async function saveUserSettings(userId: string, patch: Partial<UserSettings>) {
	const current = await getUserSettings(userId);
	const next = normalize({ ...current, ...patch });
	await db
		.insert(userSettings)
		.values({
			userId,
			values: JSON.stringify(next),
			privateAccount: next.privateAccount,
			allowComments: next.comments,
			allowDownloads: next.downloads,
			updatedAt: new Date()
		})
		.onConflictDoUpdate({
			target: userSettings.userId,
			set: {
				values: JSON.stringify(next),
				privateAccount: next.privateAccount,
				allowComments: next.comments,
				allowDownloads: next.downloads,
				updatedAt: new Date()
			}
		});
	return next;
}

export async function getPrivateAccountIds(): Promise<Set<string>> {
	const rows = await db
		.select({ userId: userSettings.userId })
		.from(userSettings)
		.where(eq(userSettings.privateAccount, true));
	return new Set(rows.map((row) => row.userId));
}

export async function isPrivateAccount(userId: string): Promise<boolean> {
	const [row] = await db
		.select({ privateAccount: userSettings.privateAccount })
		.from(userSettings)
		.where(eq(userSettings.userId, userId))
		.limit(1);
	return Boolean(row?.privateAccount);
}

export async function getBlockedAccounts(userId: string) {
	return db
		.select({
			id: user.id,
			name: user.name,
			image: user.image,
			blockedAt: blockedUsers.createdAt
		})
		.from(blockedUsers)
		.innerJoin(user, eq(blockedUsers.blockedId, user.id))
		.where(eq(blockedUsers.userId, userId))
		.orderBy(desc(blockedUsers.createdAt));
}

export async function unblockAccount(userId: string, blockedId: string) {
	await db
		.delete(blockedUsers)
		.where(and(eq(blockedUsers.userId, userId), eq(blockedUsers.blockedId, blockedId)));
}

export async function isBlocked(a: string, b: string): Promise<boolean> {
	const [row] = await db
		.select({ id: blockedUsers.id })
		.from(blockedUsers)
		.where(
			or(
				and(eq(blockedUsers.userId, a), eq(blockedUsers.blockedId, b)),
				and(eq(blockedUsers.userId, b), eq(blockedUsers.blockedId, a))
			)
		)
		.limit(1);
	return Boolean(row);
}

export async function recordChannelView(viewerId: string, ownerId: string) {
	const [existing] = await db
		.select({ id: channelViews.id })
		.from(channelViews)
		.where(and(eq(channelViews.viewerId, viewerId), eq(channelViews.ownerId, ownerId)))
		.limit(1);
	if (existing) {
		await db
			.update(channelViews)
			.set({ updatedAt: new Date() })
			.where(eq(channelViews.id, existing.id));
		return;
	}
	await db
		.insert(channelViews)
		.values({ id: randomUUID(), viewerId, ownerId, createdAt: new Date(), updatedAt: new Date() })
		.onConflictDoNothing();
}

export async function getViewedChannels(viewerId: string) {
	return db
		.select({
			id: user.id,
			name: user.name,
			image: user.image,
			username: user.username,
			verified: user.verified,
			viewedAt: channelViews.updatedAt
		})
		.from(channelViews)
		.innerJoin(user, eq(channelViews.ownerId, user.id))
		.where(eq(channelViews.viewerId, viewerId))
		.orderBy(desc(channelViews.updatedAt))
		.limit(50);
}

export async function getChannelVisitors(ownerId: string) {
	return db
		.select({
			id: user.id,
			name: user.name,
			image: user.image,
			viewedAt: channelViews.updatedAt
		})
		.from(channelViews)
		.innerJoin(user, eq(channelViews.viewerId, user.id))
		.where(and(eq(channelViews.ownerId, ownerId), ne(channelViews.viewerId, ownerId)))
		.orderBy(desc(channelViews.updatedAt))
		.limit(30);
}

export async function clearChannelViews(viewerId: string) {
	await db.delete(channelViews).where(eq(channelViews.viewerId, viewerId));
}
