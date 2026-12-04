import { randomUUID } from 'node:crypto';
import { and, desc, eq, ne, or } from 'drizzle-orm';
import { db } from '#lib/server/db';
import { blockedUsers, channelViews, user, userSettings } from '#lib/server/db/schema';

export const DEFAULT_SETTINGS = {
	theme: 'system' as 'light' | 'dark' | 'system',
	// Активность
	notifications: true,
	dailyLimit: 0,
	familyLinking: false,
	// Аккаунт
	securityAlerts: true,
	profileSharing: true,
	// Видимость
	privateAccount: false,
	showHistory: true,
	// Взаимодействие
	comments: true,
	mentions: true,
	downloads: true,
	// Контент и отображение
	compact: false,
	autoplay: true,
	music: true
};

export type UserSettings = typeof DEFAULT_SETTINGS;
export type PublicSettings = Omit<UserSettings, never>;

const BOOLEANS: (keyof UserSettings)[] = [
	'notifications',
	'familyLinking',
	'securityAlerts',
	'profileSharing',
	'privateAccount',
	'showHistory',
	'comments',
	'mentions',
	'downloads',
	'compact',
	'autoplay',
	'music'
];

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
