export const NOTIFICATION_KINDS = ['subscriber', 'activity', 'system', 'message'] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** Собственные комнаты с общими категориями уведомлений. */
export const NOTIFICATION_ROOM_IDS = ['subscribers', 'activity', 'system'] as const;

export type NotificationRoomId = (typeof NOTIFICATION_ROOM_IDS)[number];

/** Типы, которые администратор может отправить вручную из панели. */
export const ADMIN_NOTIFICATION_KINDS = ['system', 'message'] as const;

/** Категории системных уведомлений — используются фильтрами в комнате. */
export const NOTIFICATION_CATEGORIES = [
	{ id: 'news', label: 'Обновления', icon: 'news' },
	{ id: 'moderation', label: 'Модерация', icon: 'lock' },
	{ id: 'streams', label: 'Трансляции', icon: 'monitor' },
	{ id: 'platform', label: 'Платформа', icon: 'globe' },
	{ id: 'account', label: 'Аккаунт', icon: 'user' }
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number]['id'];

export function normalizeNotificationCategory(value: unknown): NotificationCategory {
	return NOTIFICATION_CATEGORIES.some((category) => category.id === value)
		? (value as NotificationCategory)
		: 'news';
}

export function notificationCategoryLabel(value: string | null | undefined): string {
	return NOTIFICATION_CATEGORIES.find((category) => category.id === value)?.label ?? 'Обновления';
}

export function notificationCategoryIcon(value: string | null | undefined): string {
	return NOTIFICATION_CATEGORIES.find((category) => category.id === value)?.icon ?? 'news';
}

export type NotificationTone = 'neutral' | 'positive' | 'warning' | 'danger';

export type InboxNotification = {
	id: string;
	kind: NotificationKind;
	category: string;
	title: string;
	body: string;
	image: string | null;
	href: string | null;
	createdAt: string;
	isRead: boolean;
	/** Заполнено только у адресных сообщений: получатель и отправитель. */
	recipientId: string | null;
	senderId: string | null;
	senderName: string | null;
	senderImage: string | null;
};

export const notificationKindMeta: Record<
	NotificationKind,
	{ label: string; icon: string; tone: NotificationTone; description: string }
> = {
	subscriber: {
		label: 'Новые подписчики',
		icon: 'users',
		tone: 'positive',
		description: 'Здесь собраны все, кто подписался на ваш канал.'
	},
	activity: {
		label: 'Активность',
		icon: 'heart',
		tone: 'positive',
		description: 'Лайки, комментарии и другая активность на ваших видео.'
	},
	system: {
		label: 'Уведомления системы',
		icon: 'toolbox',
		tone: 'neutral',
		description: 'Важные сообщения платформы, модерации и администрации.'
	},
	message: {
		label: 'Личное сообщение',
		icon: 'mail',
		tone: 'neutral',
		description: 'Личные сообщения от администрации и пользователей.'
	}
};

export function normalizeNotificationKind(value: unknown): NotificationKind {
	return NOTIFICATION_KINDS.includes(value as NotificationKind)
		? (value as NotificationKind)
		: 'system';
}

/**
 * Каждое уведомление попадает в комнату: три общие категории
 * или личную комнату отправителя.
 */
export function notificationRoomId(
	item: Pick<InboxNotification, 'kind' | 'senderId'>
): NotificationRoomId | `user-${string}` {
	if (item.kind === 'subscriber') return 'subscribers';
	if (item.kind === 'activity') return 'activity';
	if (item.kind === 'system') return 'system';
	return `user-${item.senderId ?? 'vuetube'}`;
}

export type NotificationRoom = {
	id: string;
	label: string;
	icon: string;
	tone: NotificationTone;
	personal: boolean;
	senderName: string | null;
	senderImage: string | null;
	latest: InboxNotification;
	count: number;
	unread: number;
};

export function buildNotificationRooms(items: InboxNotification[]): NotificationRoom[] {
	const rooms = new Map<string, NotificationRoom>();

	for (const item of items) {
		const meta = notificationKindMeta[item.kind];
		if (!meta) continue;

		const id = notificationRoomId(item);
		const personal = id.startsWith('user-');
		const existing = rooms.get(id);

		if (!existing) {
			rooms.set(id, {
				id,
				label: personal ? (item.senderName ?? 'VueTube') : meta.label,
				icon: personal ? 'user' : meta.icon,
				tone: meta.tone,
				personal,
				senderName: personal ? item.senderName : null,
				senderImage: personal ? item.senderImage : null,
				latest: item,
				count: 1,
				unread: item.isRead ? 0 : 1
			});
			continue;
		}

		existing.count += 1;
		if (!item.isRead) existing.unread += 1;
		if (new Date(item.createdAt).getTime() > new Date(existing.latest.createdAt).getTime()) {
			existing.latest = item;
		}
	}

	const categoryOrder = new Map<string, number>([
		['subscribers', 0],
		['activity', 1],
		['system', 2]
	]);

	return [...rooms.values()].sort((a, b) => {
		const aOrder = categoryOrder.get(a.id) ?? 3;
		const bOrder = categoryOrder.get(b.id) ?? 3;
		if (aOrder !== bOrder) return aOrder - bOrder;
		return new Date(b.latest.createdAt).getTime() - new Date(a.latest.createdAt).getTime();
	});
}

export function getNotificationRoomInfo(roomId: string, items: InboxNotification[]) {
	const first = items[0];
	if (!first) return null;

	const meta = notificationKindMeta[first.kind] ?? notificationKindMeta.system;
	const personal = roomId.startsWith('user-');

	return {
		id: roomId,
		label: personal ? (first.senderName ?? 'VueTube') : meta.label,
		icon: personal ? 'user' : meta.icon,
		tone: meta.tone,
		description: personal
			? 'Личные сообщения от администрации и пользователей. Писать в этот раздел могут только отправители.'
			: meta.description,
		personal,
		senderName: personal ? first.senderName : null,
		senderImage: personal ? first.senderImage : null
	};
}
