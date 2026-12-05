import { randomUUID } from 'node:crypto';
import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { db } from './db';
import { notificationReads, notifications, user } from './db/schema';
import {
	NOTIFICATION_KINDS,
	type InboxNotification,
	type NotificationKind
} from '#lib/notifications';

function visibleTo(userId: string) {
	return and(
		or(isNull(notifications.userId), eq(notifications.userId, userId)),
		inArray(notifications.kind, [...NOTIFICATION_KINDS])
	);
}

export async function getInbox(userId: string, limit = 50): Promise<InboxNotification[]> {
	const rows = await db
		.select({
			id: notifications.id,
			kind: notifications.kind,
			category: notifications.category,
			title: notifications.title,
			body: notifications.body,
			image: notifications.image,
			href: notifications.href,
			createdAt: notifications.createdAt,
			recipientId: notifications.userId,
			senderId: notifications.createdBy,
			senderName: user.name,
			senderImage: user.image
		})
		.from(notifications)
		.leftJoin(user, eq(notifications.createdBy, user.id))
		.where(visibleTo(userId))
		.orderBy(desc(notifications.createdAt))
		.limit(limit);

	if (!rows.length) return [];

	const reads = await db
		.select({ notificationId: notificationReads.notificationId })
		.from(notificationReads)
		.where(
			and(
				eq(notificationReads.userId, userId),
				inArray(
					notificationReads.notificationId,
					rows.map((row) => row.id)
				)
			)
		);
	const readIds = new Set(reads.map((row) => row.notificationId));

	return rows.map((row) => ({
		id: row.id,
		kind: row.kind as NotificationKind,
		category: row.category,
		title: row.title,
		body: row.body,
		image: row.image,
		href: row.href,
		createdAt: row.createdAt.toISOString(),
		isRead: readIds.has(row.id),
		recipientId: row.recipientId,
		senderId: row.senderId,
		senderName: row.senderName,
		senderImage: row.senderImage
	}));
}

export async function getUnreadCount(userId: string): Promise<number> {
	const [row] = await db
		.select({ count: sql<number>`count(*)` })
		.from(notifications)
		.leftJoin(
			notificationReads,
			and(
				eq(notificationReads.notificationId, notifications.id),
				eq(notificationReads.userId, userId)
			)
		)
		.where(and(visibleTo(userId), isNull(notificationReads.id)));

	return Number(row?.count ?? 0);
}

export async function createNotification(input: {
	createdBy: string | null;
	userId?: string | null;
	kind: NotificationKind;
	category?: string | null;
	title: string;
	body: string;
	image?: string | null;
	href?: string | null;
}): Promise<string> {
	const id = randomUUID();
	await db.insert(notifications).values({
		id,
		createdBy: input.createdBy,
		userId: input.userId ?? null,
		kind: input.kind,
		category: input.category ?? 'news',
		title: input.title,
		body: input.body,
		image: input.image ?? null,
		href: input.href ?? null
	});
	return id;
}

export async function markNotificationRead(
	notificationId: string,
	userId: string
): Promise<{ id: string; href: string | null } | null> {
	const [row] = await db
		.select({ id: notifications.id, href: notifications.href })
		.from(notifications)
		.where(and(eq(notifications.id, notificationId), visibleTo(userId)))
		.limit(1);

	if (!row) return null;

	await db
		.insert(notificationReads)
		.values({ id: randomUUID(), notificationId: row.id, userId })
		.onConflictDoNothing();

	return row;
}

export async function markNotificationsRead(ids: string[], userId: string): Promise<number> {
	if (!ids.length) return 0;

	await db
		.insert(notificationReads)
		.values(ids.map((notificationId) => ({ id: randomUUID(), notificationId, userId })))
		.onConflictDoNothing();

	return ids.length;
}

export async function markAllNotificationsRead(userId: string): Promise<number> {
	const rows = await db
		.select({ id: notifications.id })
		.from(notifications)
		.where(visibleTo(userId));

	if (!rows.length) return 0;

	await db
		.insert(notificationReads)
		.values(rows.map((row) => ({ id: randomUUID(), notificationId: row.id, userId })))
		.onConflictDoNothing();

	return rows.length;
}
