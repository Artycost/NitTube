<script lang="ts">
	import Avatar from '#lib/components/Avatar.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import type { HubActivity } from './types';

	let {
		activity,
		showHistory,
		onNavigate,
		onOpenAll
	}: {
		activity: HubActivity;
		showHistory: boolean;
		onNavigate: (href: string) => void;
		onOpenAll: () => void;
	} = $props();

	const videoCount = $derived(activity.videos.length);
	const channelCount = $derived(activity.channels.length);
	const visitorCount = $derived(activity.visitors.length);
</script>

<div class="space-y-4 p-4 pb-8">
	<section class="summary-grid">
		<div class="summary-tile">
			<Icon name="play" size={17} />
			<strong>{videoCount}</strong>
			<span>видео</span>
		</div>
		<div class="summary-tile">
			<Icon name="users" size={17} />
			<strong>{channelCount}</strong>
			<span>каналов</span>
		</div>
		<div class="summary-tile">
			<Icon name="eye" size={17} />
			<strong>{visitorCount}</strong>
			<span>зрителей</span>
		</div>
	</section>

	{#if !showHistory}
		<section class="card flex items-start gap-3">
			<span class="icon-box"><Icon name="eyeOff" size={18} /></span>
			<div>
				<h3 class="text-[13.5px] font-bold">История отключена</h3>
				<p class="mt-1 text-[11.5px] leading-relaxed text-(--text-secondary)">
					Включите историю посещений профиля в настройках, чтобы видеть активность и статистику
					здесь.
				</p>
				<button type="button" class="btn-secondary mt-3 h-9 px-3.5 text-[12px]" onclick={onOpenAll}>
					Открыть настройки
				</button>
			</div>
		</section>
	{:else}
		<section class="card">
			<div class="mb-3 flex items-center justify-between gap-2">
				<h3 class="text-[13.5px] font-bold">История просмотра</h3>
				<button type="button" class="link-btn" onclick={() => onNavigate('/history')}>
					Вся история <Icon name="chevronRight" size={14} />
				</button>
			</div>

			{#if activity.videos.length === 0}
				<p class="rounded-[12px] bg-(--bg-subtle) px-3 py-4 text-[11.5px] text-(--text-tertiary)">
					Вы ещё не смотрели видео.
				</p>
			{:else}
				<div class="flex flex-col gap-1.5">
					{#each activity.videos.slice(0, 5) as video (video.id)}
						<a
							href={video.isShort ? `/shorts?v=${video.id}` : `/watch/${video.id}`}
							class="video-row"
							onclick={(event) => {
								event.preventDefault();
								onNavigate(video.isShort ? `/shorts?v=${video.id}` : `/watch/${video.id}`);
							}}
						>
							<span class="thumb">
								{#if video.thumbnail}<img src={video.thumbnail} alt="" />{/if}
							</span>
							<span class="min-w-0 flex-1">
								<span class="block truncate text-[12px] font-semibold">{video.title}</span>
								<span class="mt-0.5 block text-[10.5px] text-(--text-tertiary)">
									{video.watchedAt
										? new Date(video.watchedAt).toLocaleDateString('ru-RU')
										: 'Недавно'}
								</span>
							</span>
						</a>
					{/each}
				</div>
			{/if}
		</section>

		<section class="card">
			<h3 class="mb-3 text-[13.5px] font-bold">Просмотренные каналы</h3>
			{#if activity.channels.length === 0}
				<p class="rounded-[12px] bg-(--bg-subtle) px-3 py-4 text-[11.5px] text-(--text-tertiary)">
					Пока пусто.
				</p>
			{:else}
				<div class="flex flex-col gap-1.5">
					{#each activity.channels.slice(0, 5) as channel (channel.id)}
						<button
							type="button"
							class="channel-row"
							onclick={() => onNavigate(`/channel/${channel.id}`)}
						>
							<Avatar name={channel.name} image={channel.image} id={channel.id} size={32} />
							<span class="min-w-0 flex-1 truncate text-left text-[12px] font-semibold">
								{channel.name}
							</span>
							<Icon name="chevronRight" size={15} class="text-(--text-tertiary)" />
						</button>
					{/each}
				</div>
			{/if}
		</section>

		{#if activity.visitors.length > 0}
			<section class="card">
				<h3 class="mb-3 text-[13.5px] font-bold">Посетители профиля</h3>
				<div class="flex flex-col gap-1.5">
					{#each activity.visitors.slice(0, 5) as visitor (visitor.id)}
						<button
							type="button"
							class="channel-row"
							onclick={() => onNavigate(`/channel/${visitor.id}`)}
						>
							<Avatar name={visitor.name} image={visitor.image} id={visitor.id} size={32} />
							<span class="min-w-0 flex-1 truncate text-left text-[12px] font-semibold">
								{visitor.name}
							</span>
							<span class="shrink-0 text-[10px] text-(--text-tertiary)">
								{visitor.viewedAt ? new Date(visitor.viewedAt).toLocaleDateString('ru-RU') : ''}
							</span>
						</button>
					{/each}
				</div>
			</section>
		{/if}
	{/if}

	<button type="button" class="btn-secondary h-11 w-full text-[12.5px]" onclick={onOpenAll}>
		<Icon name="settings" size={16} />
		Все настройки активности
	</button>
</div>

<style>
	.summary-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
	}

	.summary-tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		border: 1px solid var(--border);
		border-radius: 16px;
		background: var(--bg-elevated);
		padding: 12px 6px;
		text-align: center;
		color: var(--text-secondary);
	}

	.summary-tile strong {
		font-family: var(--font-display, inherit);
		font-size: 20px;
		line-height: 1;
		font-weight: 800;
		letter-spacing: -0.03em;
		color: var(--text);
	}

	.summary-tile span {
		font-size: 10px;
		font-weight: 600;
		color: var(--text-tertiary);
	}

	.card {
		border: 1px solid var(--border);
		border-radius: 20px;
		background: var(--bg-elevated);
		padding: 14px;
	}

	.icon-box {
		display: grid;
		width: 38px;
		height: 38px;
		flex-shrink: 0;
		place-items: center;
		border-radius: 12px;
		background: var(--bg-subtle);
	}

	.link-btn {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		font-size: 11px;
		font-weight: 700;
		color: var(--text-secondary);
	}

	.video-row {
		display: flex;
		align-items: center;
		gap: 10px;
		border-radius: 12px;
		padding: 5px;
		transition: background-color 0.16s ease;
	}

	.video-row:hover {
		background: var(--bg-subtle);
	}

	.thumb {
		width: 66px;
		height: 38px;
		flex-shrink: 0;
		overflow: hidden;
		border-radius: 8px;
		background: var(--bg-active);
	}

	.thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.channel-row {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 9px;
		border-radius: 12px;
		padding: 5px;
		transition: background-color 0.16s ease;
	}

	.channel-row:hover {
		background: var(--bg-subtle);
	}
</style>
