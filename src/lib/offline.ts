const CACHE_NAME = 'vnt-offline-videos-v1';
const META_KEY = 'vnt-offline-videos';
const CACHE_PREFIX = '/__vnt_offline__/';

export const OFFLINE_LIMIT = 200;

export type OfflineVideoInfo = {
	id: string;
	title: string;
	thumbnail: string | null;
	src: string;
	duration: number;
	isShort?: boolean;
	author?: string;
};

export type OfflineItem = OfflineVideoInfo & {
	size: number;
	downloadedAt: number;
};

export type DownloadProgress = {
	received: number;
	total: number;
	percent: number;
};

function cacheSupported() {
	return typeof window !== 'undefined' && 'caches' in window;
}

function cacheKey(id: string) {
	return new URL(`${CACHE_PREFIX}${id}`, window.location.origin).toString();
}

function readItems(): OfflineItem[] {
	if (typeof window === 'undefined') return [];
	try {
		const raw = window.localStorage.getItem(META_KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter((item): item is OfflineItem => Boolean(item && item.id && item.src));
	} catch {
		return [];
	}
}

function writeItems(items: OfflineItem[]) {
	try {
		window.localStorage.setItem(META_KEY, JSON.stringify(items));
	} catch {
		// Переполнение localStorage не должно ломать скачивание.
	}
}

export function getOfflineItems(): OfflineItem[] {
	return readItems().sort((a, b) => b.downloadedAt - a.downloadedAt);
}

export function getOfflineCount(): number {
	return readItems().length;
}

export function getOfflineBytes(): number {
	return readItems().reduce((sum, item) => sum + (item.size || 0), 0);
}

export function formatBytes(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes <= 0) return '0 МБ';
	const units = ['Б', 'КБ', 'МБ', 'ГБ'];
	const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
	const value = bytes / 1024 ** index;
	return `${value >= 10 || index === 0 ? Math.round(value) : value.toFixed(1)} ${units[index]}`;
}

export async function downloadOfflineVideo(
	video: OfflineVideoInfo,
	onProgress?: (progress: DownloadProgress) => void
): Promise<OfflineItem> {
	if (typeof window === 'undefined') throw new Error('Скачивание доступно только в браузере');
	if (!cacheSupported()) throw new Error('Этот браузер не поддерживает офлайн-кэш');

	const items = readItems();
	if (items.some((item) => item.id === video.id)) {
		return items.find((item) => item.id === video.id) as OfflineItem;
	}
	if (items.length >= OFFLINE_LIMIT) {
		throw new Error(`Достигнут лимит: ${OFFLINE_LIMIT} видео`);
	}

	const response = await fetch(video.src, { cache: 'no-store' });
	if (!response.ok) throw new Error(`Сервер вернул ${response.status}`);

	const total = Number(response.headers.get('content-length')) || 0;
	const type = response.headers.get('content-type') || 'video/mp4';
	let blob: Blob;

	if (response.body) {
		const reader = response.body.getReader();
		const chunks: BlobPart[] = [];
		let received = 0;
		let lastTick = 0;

		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			if (value) {
				chunks.push(value.slice().buffer);
				received += value.byteLength;
				const now = Date.now();
				if (now - lastTick > 160) {
					lastTick = now;
					onProgress?.({
						received,
						total,
						percent: total ? Math.min(100, Math.round((received / total) * 100)) : 0
					});
				}
			}
		}

		blob = new Blob(chunks, { type });
		onProgress?.({ received, total, percent: 100 });
	} else {
		blob = await response.blob();
		onProgress?.({ received: blob.size, total: blob.size, percent: 100 });
	}

	const cache = await caches.open(CACHE_NAME);
	await cache.put(
		cacheKey(video.id),
		new Response(blob, { headers: { 'Content-Type': type, 'Content-Length': String(blob.size) } })
	);

	const item: OfflineItem = {
		...video,
		size: blob.size,
		downloadedAt: Date.now()
	};
	writeItems([item, ...items]);
	return item;
}

export async function removeOfflineItem(id: string): Promise<void> {
	if (!cacheSupported()) return;
	const cache = await caches.open(CACHE_NAME);
	await cache.delete(cacheKey(id));
	writeItems(readItems().filter((item) => item.id !== id));
}

export async function clearOfflineVideos(): Promise<void> {
	if (!cacheSupported()) {
		writeItems([]);
		return;
	}
	await caches.delete(CACHE_NAME);
	writeItems([]);
}

export async function getOfflineVideoUrl(id: string): Promise<string | null> {
	if (!cacheSupported()) return null;
	const cache = await caches.open(CACHE_NAME);
	const response = await cache.match(cacheKey(id));
	if (!response) return null;
	const blob = await response.blob();
	return URL.createObjectURL(blob);
}

export async function getStorageEstimate(): Promise<{ usage: number; quota: number }> {
	if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
		return { usage: getOfflineBytes(), quota: 0 };
	}
	const estimate = await navigator.storage.estimate();
	return {
		usage: Number(estimate.usage) || getOfflineBytes(),
		quota: Number(estimate.quota) || 0
	};
}
