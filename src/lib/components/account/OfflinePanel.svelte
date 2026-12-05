<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { toasts } from '#lib/stores/toast.svelte';
	import { formatDuration } from '#lib/utils/format';
	import {
		clearOfflineVideos,
		downloadOfflineVideo,
		formatBytes,
		getOfflineBytes,
		getOfflineItems,
		getOfflineVideoUrl,
		getStorageEstimate,
		removeOfflineItem,
		type OfflineItem,
		type OfflineVideoInfo
	} from '#lib/offline';

	let {
		limit,
		onCountChange
	}: { limit: number; onCountChange: (count: number) => void } = $props();

	let catalog = $state<OfflineVideoInfo[]>([]);
	let items = $state<OfflineItem[]>([]);
	let loading = $state(true);
	let error = $state('');
	let query = $state('');
	let busy = $state<Record<string, boolean>>({});
	let progress = $state<Record<string, number>>({});
	let confirmClear = $state(false);
	let storage = $state({ usage: 0, quota: 0 });
	let removing = $state<Record<string, boolean>>({});
	let player = $state<{ title: string; url: string } | null>(null);

	const downloadedIds = $derived(new Set(items.map((item) => item.id)));
	const totalBytes = $derived(items.reduce((sum, item) => sum + (item.size || 0), 0));
	const freeBytes = $derived(storage.quota ? Math.max(0, storage.quota - storage.usage) : 0);
	const usagePercent = $derived(
		storage.quota ? Math.min(100, Math.round((storage.usage / storage.quota) * 100)) : 0
	);

	const filtered = $derived.by(() => {
		const search = query.trim().toLowerCase();
		const list = search
			? catalog.filter(
					(video) =>
						video.title.toLowerCase().includes(search) ||
						(video.author ?? '').toLowerCase().includes(search)
				)
			: catalog;
		return list.slice(0, 80);
	});

	onMount(() => {
		items = getOfflineItems();
		onCountChange(items.length);
		void load();
		return () => {
			if (player) URL.revokeObjectURL(player.url);
		};
	});

	async function play(item: OfflineItem) {
		try {
			const url = await getOfflineVideoUrl(item.id);
			if (!url) {
				toasts.error('Видео не найдено в офлайн-кеше');
				return;
			}
			if (player) URL.revokeObjectURL(player.url);
			player = { title: item.title, url };
		} catch {
			toasts.error('Не удалось открыть видео из кеша');
		}
	}

	function closePlayer() {
		if (player) URL.revokeObjectURL(player.url);
		player = null;
	}

	async function load() {
		loading = true;
		error = '';
		try {
			const [response, estimate] = await Promise.all([
				fetch('/api/offline/videos'),
				getStorageEstimate()
			]);
			if (!response.ok) throw new Error('request failed');
			const data = (await response.json()) as { videos: OfflineVideoInfo[] };
			catalog = data.videos;
			storage = estimate;
			items = getOfflineItems();
			onCountChange(items.length);
		} catch {
			error = 'Не удалось загрузить каталог для скачивания';
		} finally {
			loading = false;
		}
	}

	async function refreshStorage() {
		storage = await getStorageEstimate();
	}

	async function download(video: OfflineVideoInfo) {
		if (busy[video.id] || downloadedIds.has(video.id)) return;
		if (items.length >= limit) {
			toasts.error(`Достигнут лимит: ${limit} видео`);
			return;
		}

		busy = { ...busy, [video.id]: true };
		progress = { ...progress, [video.id]: 0 };

		try {
			const item = await downloadOfflineVideo(video, ({ percent }) => {
				progress = { ...progress, [video.id]: percent };
			});
			items = getOfflineItems();
			onCountChange(items.length);
			await refreshStorage();
			toasts.success(`«${item.title}» сохранено офлайн`);
		} catch (cause) {
			toasts.error(cause instanceof Error ? cause.message : 'Не удалось скачать видео');
		} finally {
			busy = { ...busy, [video.id]: false };
			const next = { ...progress };
			delete next[video.id];
			progress = next;
		}
	}

	async function remove(item: OfflineItem) {
		removing = { ...removing, [item.id]: true };
		try {
			await removeOfflineItem(item.id);
			items = getOfflineItems();
			onCountChange(items.length);
			await refreshStorage();
			toasts.success('Видео удалено из офлайн-кеша');
		} catch {
			toasts.error('Не удалось удалить видео');
		} finally {
			removing = { ...removing, [item.id]: false };
		}
	}

	async function clearAll() {
		if (!confirmClear) {
			confirmClear = true;
			return;
		}
		try {
			await clearOfflineVideos();
			items = [];
			onCountChange(0);
			await refreshStorage();
			toasts.success('Офлайн-кеш очищен');
		} catch {
			toasts.error('Не удалось очистить кеш');
		} finally {
			confirmClear = false;
		}
	}
</script>

<div class="space-y-4 p-4 pb-8">
	<section class="storage-card">
		<div class="flex items-start justify-between gap-3">
			<div>
				<p class="text-[10.5px] font-bold tracking-[0.12em] text-(--text-tertiary) uppercase">
					Офлайн-кеш
				</p>
				<p class="font-display mt-1.5 text-[26px] leading-none font-extrabold tracking-[-0.04em]">
					{items.length} <span class="text-[15px] font-bold text-(--text-secondary)">/ {limit}</span>
				</p>
				<p class="mt-1.5 text-[11px] text-(--text-secondary)">
					Занято {formatBytes(totalBytes)}
					{#if storage.quota}
						· свободно {formatBytes(freeBytes)}
					{/if}
				</p>
			</div>
			<span class="storage-icon"><Icon name="database" size={22} /></span>
		</div>

		<div class="mt-4">
			<div class="storage-bar"><span style="width: {usagePercent}%"></span></div>
			<div class="mt-2 flex items-center justify-between text-[10.5px] text-(--text-tertiary)">
				<span>Использовано хранилищем браузера</span>
				<strong>{usagePercent}%</strong>
			</div>
		</div>

		{#if items.length > 0}
			<button type="button" class="clear-btn" class:clear-btn-danger={confirmClear} onclick={clearAll}>
				<Icon name="trash" size={14} />
				{confirmClear ? 'Нажмите ещё раз, чтобы очистить всё' : 'Очистить офлайн-кеш'}
			</button>
		{/if}
	</section>

	{#if items.length > 0}
		<section class="card">
			<div class="mb-3 flex items-center justify-between">
				<h3 class="text-[13.5px] font-bold">Скачано на устройство</h3>
				<span class="text-[10.5px] font-bold text-(--text-tertiary)">{items.length}</span>
			</div>
			<div class="flex flex-col gap-2">
				{#each items as item (item.id)}
					<div class="offline-item">
						<button
							type="button"
							class="thumb"
							aria-label="Смотреть {item.title}"
							onclick={() => play(item)}
						>
							{#if item.thumbnail}<img src={item.thumbnail} alt="" />{/if}
							<span class="offline-badge"><Icon name="check" size={10} /></span>
						</button>
						<div class="min-w-0 flex-1">
							<p class="truncate text-[12px] font-semibold">{item.title}</p>
							<p class="mt-0.5 text-[10.5px] text-(--text-tertiary)">
								{formatDuration(item.duration)} · {formatBytes(item.size)}
							</p>
						</div>
						<button
							type="button"
							class="icon-btn !h-8 !w-8 text-(--text-tertiary) hover:text-red-500"
							disabled={removing[item.id]}
							aria-label="Удалить из кеша"
							onclick={() => remove(item)}
						>
							<Icon name="trash" size={15} />
						</button>
					</div>
				{/each}
			</div>
		</section>
	{/if}

	<section class="card">
		<div class="mb-3 flex items-center justify-between gap-2">
			<h3 class="text-[13.5px] font-bold">Доступно для скачивания</h3>
			<span class="text-[10px] text-(--text-tertiary)">до {limit} видео</span>
		</div>

		<label class="search-field">
			<Icon name="search" size={15} class="text-(--text-tertiary)" />
			<input bind:value={query} type="search" placeholder="Поиск видео или автора" />
		</label>

		{#if loading}
			<div class="flex h-36 flex-col items-center justify-center gap-2.5 text-(--text-secondary)">
				<Icon name="loader" size={22} class="animate-spin" />
				<p class="text-[12px]">Загружаем каталог…</p>
			</div>
		{:else if error}
			<div class="flex h-36 flex-col items-center justify-center gap-3 text-center">
				<p class="text-[12px] text-(--text-secondary)">{error}</p>
				<button type="button" class="btn-secondary h-9 px-4 text-[12px]" onclick={load}>
					Повторить
				</button>
			</div>
		{:else if filtered.length === 0}
			<p class="rounded-[12px] bg-(--bg-subtle) px-3 py-5 text-center text-[12px] text-(--text-tertiary)">
				{query ? 'Ничего не найдено' : 'Пока нет доступных видео'}
			</p>
		{:else}
			<div class="mt-2 flex flex-col gap-1.5">
				{#each filtered as video (video.id)}
					<div class="catalog-item">
						<span class="thumb">
							{#if video.thumbnail}<img src={video.thumbnail} alt="" />{/if}
							<span class="duration">{formatDuration(video.duration)}</span>
						</span>
						<div class="min-w-0 flex-1">
							<p class="line-clamp-2 text-[12px] leading-snug font-semibold">{video.title}</p>
							<p class="mt-0.5 truncate text-[10.5px] text-(--text-tertiary)">
								{video.author ?? 'VueTube'} · {formatDuration(video.duration)}
							</p>
						</div>
						{#if downloadedIds.has(video.id)}
							<span class="saved-pill"><Icon name="check" size={11} /> Офлайн</span>
						{:else if busy[video.id]}
							<span class="download-progress">{progress[video.id] ?? 0}%</span>
						{:else}
							<button
								type="button"
								class="download-btn"
								aria-label="Скачать {video.title}"
								onclick={() => download(video)}
							>
								<Icon name="download" size={16} />
							</button>
						{/if}
					</div>
				{/each}
			</div>
		{/if}
	</section>

	<p class="px-2 text-center text-[10.5px] leading-relaxed text-(--text-tertiary)">
		Видео хранятся в кеше браузера на этом устройстве. Очистка данных сайта удалит загрузки.
	</p>
</div>

{#if player}
	<div class="player-overlay">
		<button type="button" class="absolute inset-0" aria-label="Закрыть плеер" onclick={closePlayer}></button>
		<div class="player-box">
			<div class="mb-2 flex items-center gap-2">
				<p class="min-w-0 flex-1 truncate text-[12.5px] font-bold">{player.title}</p>
				<button type="button" class="icon-btn !h-8 !w-8" aria-label="Закрыть плеер" onclick={closePlayer}>
					<Icon name="x" size={16} />
				</button>
			</div>
			<!-- svelte-ignore a11y_media_has_caption -->
			<video src={player.url} controls autoplay playsinline class="player-video"></video>
			<p class="mt-2 text-center text-[10px] text-white/60">Воспроизведение из офлайн-кеша</p>
		</div>
	</div>
{/if}

<style>
	.player-overlay {
		position: fixed;
		inset: 0;
		z-index: 120;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgb(0 0 0 / 0.82);
		padding: 16px;
		backdrop-filter: blur(6px);
	}

	.player-box {
		position: relative;
		z-index: 1;
		width: 100%;
		max-width: 420px;
		border: 1px solid var(--border-strong);
		border-radius: 18px;
		background: #0b0b0d;
		padding: 12px;
		color: #fff;
	}

	.player-video {
		display: block;
		width: 100%;
		max-height: 62vh;
		border-radius: 12px;
		background: #000;
	}

	.storage-card {
		border: 1px solid var(--border);
		border-radius: 22px;
		background: var(--bg-elevated);
		padding: 16px;
	}

	.storage-icon {
		display: grid;
		width: 44px;
		height: 44px;
		place-items: center;
		border-radius: 14px;
		background: var(--bg-subtle);
	}

	.storage-bar {
		height: 7px;
		overflow: hidden;
		border-radius: 999px;
		background: var(--bg-active);
	}

	.storage-bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--text);
		transition: width 0.4s ease;
	}

	.clear-btn {
		display: flex;
		width: 100%;
		align-items: center;
		justify-content: center;
		gap: 6px;
		margin-top: 12px;
		border-radius: 11px;
		background: var(--bg-subtle);
		padding: 9px;
		font-size: 11.5px;
		font-weight: 700;
		color: var(--text-secondary);
		transition: background-color 0.16s ease, color 0.16s ease;
	}

	.clear-btn:hover {
		background: var(--bg-hover);
		color: var(--text);
	}

	.clear-btn-danger {
		background: rgb(239 68 68 / 0.12);
		color: #ef4444;
	}

	.card {
		border: 1px solid var(--border);
		border-radius: 20px;
		background: var(--bg-elevated);
		padding: 14px;
	}

	.search-field {
		display: flex;
		height: 40px;
		align-items: center;
		gap: 8px;
		border: 1px solid var(--border);
		border-radius: 12px;
		background: var(--bg-subtle);
		padding: 0 12px;
	}

	.search-field input {
		width: 100%;
		min-width: 0;
		background: transparent;
		font-size: 12.5px;
		outline: none;
	}

	.offline-item,
	.catalog-item {
		display: flex;
		align-items: center;
		gap: 10px;
		border-radius: 12px;
		padding: 4px;
	}

	.offline-item:hover,
	.catalog-item:hover {
		background: var(--bg-subtle);
	}

	.thumb {
		position: relative;
		width: 72px;
		height: 42px;
		flex-shrink: 0;
		overflow: hidden;
		border-radius: 9px;
		background: var(--bg-active);
	}

	.thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.offline-badge {
		position: absolute;
		right: 3px;
		bottom: 3px;
		display: grid;
		width: 17px;
		height: 17px;
		place-items: center;
		border-radius: 50%;
		background: #10b981;
		color: #fff;
	}

	.duration {
		position: absolute;
		right: 3px;
		bottom: 3px;
		border-radius: 5px;
		background: rgb(0 0 0 / 0.72);
		padding: 1px 4px;
		font-size: 9px;
		font-weight: 700;
		color: #fff;
	}

	.saved-pill {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		gap: 3px;
		border-radius: 999px;
		background: rgb(16 185 129 / 0.13);
		padding: 4px 7px;
		font-size: 9px;
		font-weight: 800;
		color: #10b981;
	}

	.download-btn {
		display: grid;
		width: 34px;
		height: 34px;
		flex-shrink: 0;
		place-items: center;
		border-radius: 50%;
		background: var(--text);
		color: var(--bg);
		transition: transform 0.16s ease, opacity 0.16s ease;
	}

	.download-btn:active {
		transform: scale(0.92);
	}

	.download-progress {
		flex-shrink: 0;
		border-radius: 999px;
		background: var(--bg-active);
		padding: 5px 8px;
		font-size: 10px;
		font-weight: 800;
		color: var(--text);
	}
</style>
