import { randomUUID } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { asc, desc, eq } from 'drizzle-orm';
import { db } from './db';
import { comments, likes, streams, streamMessages, subscriptions, user, videoViews, videos } from './db/schema';

const DAY_MS = 86_400_000;
const VIEWER_COOKIE = 'vt_viewer';
const MAX_CHART_DAYS = 365;

export type AnalyticsRangeKey = '7' | '28' | '90' | 'all';

export type AnalyticsDailyPoint = {
	date: string;
	views: number;
	watchSeconds: number;
	likes: number;
	comments: number;
	subscribers: number;
};

export type AnalyticsVideoRow = {
	id: string;
	title: string;
	thumbnail: string | null;
	videoUrl: string;
	quality: string | null;
	duration: number;
	isShort: boolean;
	createdAt: string;
	views: number;
	likes: number;
	dislikes: number;
	comments: number;
	watchSeconds: number;
	avgPercent: number;
	completed: number;
};

export type AnalyticsPrevious = {
	views: number;
	watchSeconds: number;
	likes: number;
	comments: number;
	subscribersGained: number;
};

export type AnalyticsRange = {
	key: AnalyticsRangeKey;
	days: number | null;
	views: number;
	uniqueViewers: number;
	watchSeconds: number;
	avgViewSeconds: number;
	avgViewPercent: number;
	sessions: number;
	completed: number;
	likes: number;
	dislikes: number;
	comments: number;
	subscribersGained: number;
	likeRatio: number;
	engagementRate: number;
	daily: AnalyticsDailyPoint[];
	videos: AnalyticsVideoRow[];
	previous: AnalyticsPrevious | null;
};

export type ChannelAnalytics = {
	generatedAt: string;
	totals: {
		videos: number;
		shorts: number;
		views: number;
		watchSeconds: number;
		subscribers: number;
		likes: number;
		dislikes: number;
		comments: number;
	};
	ranges: Record<AnalyticsRangeKey, AnalyticsRange>;
	recentSubscribers: {
		id: string;
		name: string;
		image: string | null;
		createdAt: string;
	}[];
	recentComments: {
		id: string;
		content: string;
		createdAt: string;
		author: string;
		image: string | null;
		videoTitle: string;
		videoId: string;
	}[];
	recentStreamMessages: {
		id: string;
		content: string;
		createdAt: string;
		author: string;
		image: string | null;
		streamTitle: string;
		streamId: string;
	}[];
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

function startOfUtcDay(date: Date): Date {
	return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addDays(date: Date, days: number): Date {
	return new Date(date.getTime() + days * DAY_MS);
}

function dayKey(date: Date): string {
	return date.toISOString().slice(0, 10);
}

function inWindow(date: Date, start: Date | null, end: Date): boolean {
	if (date > end) return false;
	return !start || date >= start;
}

/**
 * Ключ зрителя для дедупликации и подсчёта уникальной аудитории.
 * Для авторизованных это id пользователя, для гостей — стабильный cookie.
 */
export function getViewerKey(cookies: Cookies, userId?: string | null): string {
	if (userId) return userId;

	let key = cookies.get(VIEWER_COOKIE);
	if (!key || key.length < 8) {
		key = randomUUID();
		cookies.set(VIEWER_COOKIE, key, {
			path: '/',
			maxAge: 60 * 60 * 24 * 365,
			httpOnly: true,
			sameSite: 'lax'
		});
	}
	return key;
}

export async function getChannelAnalytics(userId: string): Promise<ChannelAnalytics> {
	const now = new Date();
	const today = startOfUtcDay(now);

	const [videoRows, viewRows, likeRows, commentRows, subRows, recentSubscribers, recentComments, recentStreamMessages] =
		await Promise.all([
			db
				.select({
					id: videos.id,
					title: videos.title,
					thumbnail: videos.thumbnail,
					videoUrl: videos.videoUrl,
					quality: videos.quality,
					duration: videos.duration,
					isShort: videos.isShort,
					viewCount: videos.viewCount,
					createdAt: videos.createdAt,
					publishedAt: videos.publishedAt
				})
				.from(videos)
				.where(eq(videos.userId, userId))
				.orderBy(desc(videos.publishedAt)),
			db
				.select({
					videoId: videoViews.videoId,
					viewerId: videoViews.viewerId,
					viewerKey: videoViews.viewerKey,
					secondsWatched: videoViews.secondsWatched,
					source: videoViews.source,
					createdAt: videoViews.createdAt
				})
				.from(videoViews)
				.innerJoin(videos, eq(videoViews.videoId, videos.id))
				.where(eq(videos.userId, userId))
				.orderBy(asc(videoViews.createdAt)),
			db
				.select({
					videoId: likes.videoId,
					type: likes.type,
					createdAt: likes.createdAt
				})
				.from(likes)
				.innerJoin(videos, eq(likes.videoId, videos.id))
				.where(eq(videos.userId, userId)),
			db
				.select({
					videoId: comments.videoId,
					createdAt: comments.createdAt
				})
				.from(comments)
				.innerJoin(videos, eq(comments.videoId, videos.id))
				.where(eq(videos.userId, userId)),
			db
				.select({ createdAt: subscriptions.createdAt })
				.from(subscriptions)
				.where(eq(subscriptions.channelId, userId)),
			db
				.select({
					id: user.id,
					name: user.name,
					image: user.image,
					createdAt: subscriptions.createdAt
				})
				.from(subscriptions)
				.innerJoin(user, eq(subscriptions.subscriberId, user.id))
				.where(eq(subscriptions.channelId, userId))
				.orderBy(desc(subscriptions.createdAt))
				.limit(12),
			db
				.select({
					id: comments.id,
					content: comments.content,
					createdAt: comments.createdAt,
					author: user.name,
					image: user.image,
					videoTitle: videos.title,
					videoId: videos.id
				})
				.from(comments)
				.innerJoin(user, eq(comments.userId, user.id))
				.innerJoin(videos, eq(comments.videoId, videos.id))
				.where(eq(videos.userId, userId))
				.orderBy(desc(comments.createdAt))
				.limit(30),
			db
				.select({
					id: streamMessages.id,
					content: streamMessages.content,
					createdAt: streamMessages.createdAt,
					author: user.name,
					image: user.image,
					streamTitle: streams.title,
					streamId: streams.id
				})
				.from(streamMessages)
				.innerJoin(streams, eq(streamMessages.streamId, streams.id))
				.innerJoin(user, eq(streamMessages.userId, user.id))
				.where(eq(streams.userId, userId))
				.orderBy(desc(streamMessages.createdAt))
				.limit(50)
		]);

	const videoMap = new Map(videoRows.map((video) => [video.id, video]));
	const qualifiedViews = viewRows.filter((row) => row.source.startsWith('qualified_'));
	const firstVideoAt = videoRows.length
		? new Date(Math.min(...videoRows.map((video) => video.publishedAt.getTime())))
		: today;

	const countViews = (start: Date | null, end: Date) => {
		const eventsByVideo = new Map<string, number>();
		for (const event of qualifiedViews) {
			if (!inWindow(event.createdAt, start, end)) continue;
			eventsByVideo.set(event.videoId, (eventsByVideo.get(event.videoId) ?? 0) + 1);
		}
		return sum([...eventsByVideo.values()]);
	};

	const buildRange = (key: AnalyticsRangeKey, days: number | null): AnalyticsRange => {
		const since = days ? addDays(today, -(days - 1)) : null;
		const events = qualifiedViews.filter((row) => inWindow(row.createdAt, since, now));
		const rangeLikes = likeRows.filter((row) => inWindow(row.createdAt, since, now));
		const rangeComments = commentRows.filter((row) => inWindow(row.createdAt, since, now));
		const rangeSubs = subRows.filter((row) => inWindow(row.createdAt, since, now));

		const eventsByVideo = new Map<string, number>();
		const likesByVideo = new Map<string, number>();
		const dislikesByVideo = new Map<string, number>();
		const commentsByVideo = new Map<string, number>();
		const watchByVideo = new Map<string, number>();
		const completedByVideo = new Map<string, number>();
		const percentByVideo = new Map<string, number[]>();

		for (const event of events) {
			eventsByVideo.set(event.videoId, (eventsByVideo.get(event.videoId) ?? 0) + 1);
			if (event.secondsWatched > 0) {
				watchByVideo.set(
					event.videoId,
					(watchByVideo.get(event.videoId) ?? 0) + event.secondsWatched
				);
			}
			const duration = videoMap.get(event.videoId)?.duration ?? 0;
			if (duration > 0 && event.secondsWatched >= duration * 0.9) {
				completedByVideo.set(event.videoId, (completedByVideo.get(event.videoId) ?? 0) + 1);
			}
		}
		for (const event of events) {
			const duration = videoMap.get(event.videoId)?.duration ?? 0;
			if (duration > 0) {
				const percents = percentByVideo.get(event.videoId) ?? [];
				percents.push(Math.min(100, (event.secondsWatched / duration) * 100));
				percentByVideo.set(event.videoId, percents);
			}
		}

		for (const row of rangeLikes) {
			if (row.type === 1) {
				likesByVideo.set(row.videoId, (likesByVideo.get(row.videoId) ?? 0) + 1);
			} else if (row.type === -1) {
				dislikesByVideo.set(row.videoId, (dislikesByVideo.get(row.videoId) ?? 0) + 1);
			}
		}
		for (const row of rangeComments) {
			commentsByVideo.set(row.videoId, (commentsByVideo.get(row.videoId) ?? 0) + 1);
		}

		const videoStats: AnalyticsVideoRow[] = videoRows
			.map((video) => {
				const videoEvents = eventsByVideo.get(video.id) ?? 0;
				const percents = percentByVideo.get(video.id) ?? [];

				return {
					id: video.id,
					title: video.title,
					thumbnail: video.thumbnail,
					videoUrl: video.videoUrl,
					quality: video.quality,
					duration: video.duration,
					isShort: Boolean(video.isShort),
					createdAt: video.createdAt.toISOString(),
					views: days === null ? video.viewCount : videoEvents,
					likes: likesByVideo.get(video.id) ?? 0,
					dislikes: dislikesByVideo.get(video.id) ?? 0,
					comments: commentsByVideo.get(video.id) ?? 0,
					watchSeconds: watchByVideo.get(video.id) ?? 0,
					avgPercent: percents.length
						? Math.round(sum(percents) / percents.length)
						: 0,
					completed: completedByVideo.get(video.id) ?? 0
				};
			})
			.sort((a, b) => b.views - a.views || b.watchSeconds - a.watchSeconds || b.likes - a.likes);

		const views = sum(videoStats.map((video) => video.views));
		const watchSeconds = sum(videoStats.map((video) => video.watchSeconds));
		const likesCount = rangeLikes.filter((row) => row.type === 1).length;
		const dislikesCount = rangeLikes.filter((row) => row.type === -1).length;
		const commentsCount = rangeComments.length;
		const sessions = events.length;

		const uniqueKeys = new Set<string>();
		for (const event of events) uniqueKeys.add(event.viewerKey);

		const allPercents = events.flatMap((event) => {
			const duration = videoMap.get(event.videoId)?.duration ?? 0;
			return duration > 0 ? [Math.min(100, (event.secondsWatched / duration) * 100)] : [];
		});

		const chartDays =
			days ??
			Math.min(
				MAX_CHART_DAYS,
				Math.max(7, Math.ceil((today.getTime() - firstVideoAt.getTime()) / DAY_MS) + 1)
			);
		const chartStart = addDays(today, -(chartDays - 1));
		const dailyMap = new Map<string, AnalyticsDailyPoint>();
		for (let index = 0; index < chartDays; index++) {
			const date = dayKey(addDays(chartStart, index));
			dailyMap.set(date, {
				date,
				views: 0,
				watchSeconds: 0,
				likes: 0,
				comments: 0,
				subscribers: 0
			});
		}

		for (const event of qualifiedViews) {
			if (!inWindow(event.createdAt, chartStart, now)) continue;
			const point = dailyMap.get(dayKey(event.createdAt));
			if (point) {
				point.views += 1;
				point.watchSeconds += event.secondsWatched;
			}
		}
		for (const row of likeRows) {
			if (row.type !== 1 || !inWindow(row.createdAt, chartStart, now)) continue;
			const point = dailyMap.get(dayKey(row.createdAt));
			if (point) point.likes += 1;
		}
		for (const row of commentRows) {
			if (!inWindow(row.createdAt, chartStart, now)) continue;
			const point = dailyMap.get(dayKey(row.createdAt));
			if (point) point.comments += 1;
		}
		for (const row of subRows) {
			if (!inWindow(row.createdAt, chartStart, now)) continue;
			const point = dailyMap.get(dayKey(row.createdAt));
			if (point) point.subscribers += 1;
		}

		let previous: AnalyticsPrevious | null = null;
		if (days) {
			const previousEnd = new Date((since as Date).getTime() - 1);
			const previousStart = addDays(since as Date, -days);
			const previousEvents = qualifiedViews.filter((row) =>
				inWindow(row.createdAt, previousStart, previousEnd)
			);
			previous = {
				views: countViews(previousStart, previousEnd),
				watchSeconds: sum(previousEvents.map((row) => row.secondsWatched)),
				likes: likeRows.filter(
					(row) => row.type === 1 && inWindow(row.createdAt, previousStart, previousEnd)
				).length,
				comments: commentRows.filter((row) =>
					inWindow(row.createdAt, previousStart, previousEnd)
				).length,
				subscribersGained: subRows.filter((row) =>
					inWindow(row.createdAt, previousStart, previousEnd)
				).length
			};
		}

		return {
			key,
			days,
			views,
			uniqueViewers: uniqueKeys.size,
			watchSeconds,
			avgViewSeconds: sessions ? Math.round(watchSeconds / sessions) : 0,
			avgViewPercent: allPercents.length ? Math.round(sum(allPercents) / allPercents.length) : 0,
			sessions,
			completed: sum([...completedByVideo.values()]),
			likes: likesCount,
			dislikes: dislikesCount,
			comments: commentsCount,
			subscribersGained: rangeSubs.length,
			likeRatio: views ? Math.round((likesCount / views) * 1000) / 10 : 0,
			engagementRate: views
				? Math.round(((likesCount + commentsCount) / views) * 1000) / 10
				: 0,
			daily: [...dailyMap.values()],
			videos: videoStats,
			previous
		};
	};

	const lifetimeWatchSeconds = sum(qualifiedViews.map((row) => row.secondsWatched));

	return {
		generatedAt: now.toISOString(),
		totals: {
			videos: videoRows.length,
			shorts: videoRows.filter((video) => video.isShort).length,
			views: sum(videoRows.map((video) => video.viewCount)),
			watchSeconds: lifetimeWatchSeconds,
			subscribers: subRows.length,
			likes: likeRows.filter((row) => row.type === 1).length,
			dislikes: likeRows.filter((row) => row.type === -1).length,
			comments: commentRows.length
		},
		ranges: {
			'7': buildRange('7', 7),
			'28': buildRange('28', 28),
			'90': buildRange('90', 90),
			all: buildRange('all', null)
		},
		recentSubscribers: recentSubscribers.map((row) => ({
			...row,
			createdAt: row.createdAt.toISOString()
		})),
		recentComments: recentComments.map((row) => ({
			...row,
			createdAt: row.createdAt.toISOString()
		})),
		recentStreamMessages: recentStreamMessages.map((row) => ({
			...row,
			createdAt: row.createdAt.toISOString()
		}))
	};
}
