<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { searchStore } from '#lib/stores/search.svelte';
	import { accountMenu } from '#lib/stores/account-menu.svelte';
	import { formatCompact, formatDate, formatSubscribers, formatVideos } from '#lib/utils/format';
	import Avatar from '#lib/components/Avatar.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import VerifiedBadge from '#lib/components/VerifiedBadge.svelte';
	import VideoCard from '#lib/components/VideoCard.svelte';
	import SubscribeButton from '#lib/components/SubscribeButton.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ShortsShelf from '#lib/components/ShortsShelf.svelte';
	import LiveCard from '#lib/components/LiveCard.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let subscriberCount = $state(data.channel.subscriberCount);

	const user = $derived(page.data.user);
	const channel = $derived(data.channel);
	const shorts = $derived(data.videos.filter((v) => v.isShort));
	const regularVideos = $derived(data.videos.filter((v) => !v.isShort));
	const handle = $derived(channel.username ? `@${channel.username}` : `@${channel.name.toLowerCase().replace(/\s+/g, '').replace(/[^a-zа-яё0-9._-]/gi, '')}`);

	$effect(() => {
		subscriberCount = data.channel.subscriberCount;
	});

	function goBack() {
		if (window.history.length > 1) window.history.back();
		else void goto('/');
	}
</script>

<svelte:head>
	<title>{channel.name} — VueTube</title>
</svelte:head>

<div class="profile mx-auto max-w-[1800px] px-4 pt-0 pb-14 sm:px-6 sm:py-5" data-no-reveal>
	<section class="m-hero md:hidden" class:m-has-banner={channel.banner}>
		<div class="m-banner">
			{#if channel.banner}
				<img src={channel.banner} alt="" />
			{:else}
				<div class="m-banner-empty"></div>
			{/if}
			<div class="m-banner-scrim"></div>
		</div>

		<div class="m-topbar">
			<button type="button" class="m-top-btn" onclick={goBack} aria-label="Назад">
				<Icon name="arrowLeft" size={23} />
			</button>
			<div class="m-top-actions">
				<button
					type="button"
					class="m-top-btn"
					onclick={() => searchStore.show()}
					aria-label="Поиск"
				>
					<Icon name="search" size={22} />
				</button>
				<button
					type="button"
					class="m-top-btn"
					onclick={() => accountMenu.open()}
					aria-label="Меню аккаунта"
				>
					<Icon name="menu" size={22} />
				</button>
			</div>
		</div>

		<div class="m-content">
			<div class="m-avatar-row">
				<div class="m-avatar-ring">
					<Avatar name={channel.name} image={channel.image} id={channel.id} size={84} openable />
				</div>
				{#if data.isOwner}
					<a href="/settings" class="m-pill">
						<Icon name="settings" size={15} />
						Параметры
					</a>
				{:else if user}
					<SubscribeButton
						channelId={channel.id}
						subscribed={data.subscribed}
						count={subscriberCount}
						showCount={false}
						onchange={(_subscribed, count) => (subscriberCount = count)}
					/>
				{:else}
					<a
						href="/login?redirect={encodeURIComponent(page.url.pathname)}"
						class="btn-primary h-9 px-4 text-[13px]"
					>
						<Icon name="plus" size={16} />
						Подписаться
					</a>
				{/if}
			</div>

			<a class="m-name-row" href="/channel/{channel.id}?tab=about">
				<h1 class="m-name">{channel.name}</h1>
				{#if channel.verified}
					<VerifiedBadge size={18} label="Верифицированный канал" />
				{/if}
				{#if channel.creator}
					<span class="m-creator">Создатель</span>
				{/if}
				<span class="m-name-chev"><Icon name="chevronDown" size={15} strokeWidth={3} /></span>
			</a>
			<p class="m-handle">{handle}</p>

			{#if data.isOwner && page.data.ban?.banned}
				<p class="m-ban">
					<Icon name="lock" size={12} />
					Аккаунт заморожен · выкладка недоступна
				</p>
			{/if}

			<div class="m-stats">
				<div class="m-stat">
					<strong>{formatCompact(subscriberCount)}</strong>
					<span>подписчиков</span>
				</div>
				<div class="m-stat">
					<strong>{formatCompact(channel.videoCount)}</strong>
					<span>видео</span>
				</div>
				<div class="m-stat">
					<strong>{formatCompact(channel.viewCount)}</strong>
					<span>просмотров</span>
				</div>
			</div>

			{#if channel.bio}
				<a class="m-bio" href="/channel/{channel.id}?tab=about">{channel.bio}</a>
			{:else if data.isOwner}
				<a class="m-add-bio" href="/settings">
					<Icon name="plus" size={15} />
					Добавить описание
				</a>
			{/if}
		</div>
	</section>

	<div class="px-0 sm:px-2">
		<div class="hidden md:block">
			<div class="relative h-36 overflow-hidden rounded-[20px] bg-(--bg-subtle) sm:h-44 2xl:h-56 2xl:rounded-[28px]">
				{#if channel.banner}
					<img src={channel.banner} alt="" class="h-full w-full object-cover" />
				{/if}
			</div>

			<div class="flex flex-wrap items-center justify-between gap-4 pt-5">
				<div class="flex min-w-0 items-center gap-4">
					<div class="shrink-0">
						<Avatar name={channel.name} image={channel.image} id={channel.id} size={80} openable />
					</div>
					<div class="min-w-0">
						<h1 class="font-display flex items-center gap-2 text-2xl font-extrabold tracking-[-0.03em] sm:text-[28px]">
							<span class="truncate">{channel.name}</span>
							{#if channel.verified}
								<VerifiedBadge size={20} label="Верифицированный канал" />
							{/if}
							{#if channel.creator}
								<span class="inline-flex items-center gap-1 rounded-[8px] bg-(--bg-subtle) px-2 py-1 text-[10px] font-bold">Создатель</span>
							{/if}
						</h1>
						{#if data.isOwner && page.data.ban?.banned}
							<p class="mt-2 inline-flex items-center gap-1.5 rounded-[8px] bg-(--bg-subtle) px-2.5 py-1 text-[11px] font-bold">
								<Icon name="lock" size={12} />
								Аккаунт заморожен · выкладка недоступна
							</p>
						{/if}
						<p class="mt-1 truncate text-[13px] text-(--text-secondary)">
							{handle} • {formatSubscribers(subscriberCount)} • {formatVideos(channel.videoCount)}
						</p>
					</div>
				</div>

				<div class="flex flex-wrap items-center gap-2 pb-1">
					{#if data.isOwner}
						<a href="/upload" class="btn-primary h-9 px-4 text-[13px]">
							<Icon name="upload" size={16} />
							Загрузить видео
						</a>
						<a href="/settings" class="btn-secondary h-9 px-4 text-[13px]">
							<Icon name="settings" size={16} />
							Настроить канал
						</a>
					{:else if user}
						<SubscribeButton
							channelId={channel.id}
							subscribed={data.subscribed}
							count={subscriberCount}
							showCount={false}
							onchange={(_subscribed, count) => (subscriberCount = count)}
						/>
					{:else}
						<a href="/login?redirect={encodeURIComponent(page.url.pathname)}" class="btn-primary h-9 px-4 text-[13px]">
							<Icon name="plus" size={16} />
							Подписаться
						</a>
					{/if}
				</div>
			</div>

			{#if channel.bio}
				<p class="mt-4 max-w-3xl text-sm leading-relaxed text-(--text-secondary)">{channel.bio}</p>
			{/if}
		</div>

		<nav class="m-tabs md:hidden" aria-label="Разделы канала">
			<a href="/channel/{channel.id}" class:active={data.tab === 'videos'}>Главная</a>
			<a href="/channel/{channel.id}#channel-videos">Видео</a>
			<a href="/channel/{channel.id}#channel-shorts">Shorts</a>
			<a href="/channel/{channel.id}?tab=about" class:active={data.tab === 'about'}>О канале</a>
			{#if data.isOwner}
				<a href="/channel/{channel.id}?tab=history" class:active={data.tab === 'history'}>История</a>
			{/if}
		</nav>

		{#if data.liveStreams.length > 0}
			<section class="mt-6">
				<div class="mb-3 flex items-center gap-2">
					<span class="h-2 w-2 rounded-full bg-(--text)"></span>
					<h2 class="font-display text-[16px] font-extrabold">В эфире</h2>
				</div>
				<div class="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
					{#each data.liveStreams as stream (stream.id)}
						<LiveCard {stream} />
					{/each}
				</div>
			</section>
		{/if}

		<div class="mt-6 hidden w-fit items-center gap-1 rounded-[14px] bg-(--bg-subtle) p-1 md:flex">
			<a
				href="/channel/{channel.id}"
				class="rounded-[10px] px-4 py-2 text-[13px] font-semibold transition duration-200 {data.tab === 'videos' ? 'bg-(--bg-elevated) text-(--text)' : 'text-(--text-secondary) hover:text-(--text)'}"
			>
				Видео
			</a>
			<a
				href="/channel/{channel.id}?tab=about"
				class="rounded-[10px] px-4 py-2 text-[13px] font-semibold transition duration-200 {data.tab === 'about' ? 'bg-(--bg-elevated) text-(--text)' : 'text-(--text-secondary) hover:text-(--text)'}"
			>
				О канале
			</a>
			{#if data.isOwner}
				<a
					href="/channel/{channel.id}?tab=history"
					class="flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-[13px] font-semibold transition duration-200 {data.tab === 'history' ? 'bg-(--bg-elevated) text-(--text)' : 'text-(--text-secondary) hover:text-(--text)'}"
				>
					<Icon name="history" size={15} />
					История
				</a>
			{/if}
		</div>

		{#if !data.canView}
			<div class="mt-6">
				<EmptyState
					icon="users"
					title="Приватный аккаунт"
					description="Автор сделал свой канал приватным. Видео доступны только ему."
				/>
			</div>
		{:else if data.tab === 'history'}
			<div class="mt-6">
				<div class="mb-4 flex flex-wrap items-center gap-3">
					<h2 class="font-display text-[18px] font-extrabold tracking-[-0.02em]">История просмотров</h2>
					<a href="/history" class="btn-secondary ml-auto h-9 px-4 text-[12px]">Вся история</a>
				</div>
				{#if data.history.length === 0}
					<EmptyState icon="history" title="История пуста" description="Вы ещё не смотрели видео." />
				{:else}
					<div class="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 lg:grid-cols-3 2xl:grid-cols-4">
						{#each data.history as video (video.id)}
							<VideoCard {video} showChannel={false} />
						{/each}
					</div>
				{/if}
				{#if data.visitors.length > 0}
					<div class="mt-8 rounded-2xl border border-(--border) bg-(--bg-subtle) p-5">
						<h3 class="font-display text-[16px] font-bold">Недавние посетители профиля</h3>
						<div class="mt-3 flex flex-wrap gap-2">
							{#each data.visitors as visitor (visitor.id)}
								<a href="/channel/{visitor.id}" class="flex items-center gap-2 rounded-full bg-(--bg-elevated) py-1.5 pr-3 pl-1.5 text-[12px] font-medium">
									<Avatar name={visitor.name} image={visitor.image} id={visitor.id} size={24} />
									{visitor.name}
								</a>
							{/each}
						</div>
					</div>
				{/if}
			</div>
		{:else if data.tab === 'videos'}
			{#if regularVideos.length > 0}
				<div id="channel-videos" class="mt-6 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 lg:grid-cols-3 2xl:grid-cols-4">
					{#each regularVideos as video (video.id)}
						<VideoCard {video} showChannel={false} />
					{/each}
				</div>
			{:else if shorts.length === 0 && data.isOwner}
				<EmptyState
					icon="upload"
					title="На канале пока нет видео"
					description="Загрузите первое видео — оно появится здесь и в общей ленте."
				>
					<a href="/upload" class="btn-primary">
						<Icon name="upload" size={17} />
						Загрузить видео
					</a>
				</EmptyState>
			{:else if shorts.length === 0}
				<EmptyState
					icon="film"
					title="На канале пока нет видео"
					description="Автор ещё не опубликовал ни одного видео. Подпишитесь, чтобы не пропустить премьеру."
				/>
			{/if}

			<div id="channel-shorts">
				<ShortsShelf shorts={shorts} />
			</div>
		{:else}
			<div class="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
				<div class="rounded-2xl border border-(--border) bg-(--bg-subtle) p-5">
					<h2 class="font-display text-lg font-bold tracking-tight">Описание</h2>
					<p class="mt-2 text-sm leading-relaxed whitespace-pre-wrap text-(--text-secondary)">
						{channel.bio || 'Автор пока не рассказал о своём канале.'}
					</p>
					<div class="hairline my-4"></div>
					<p class="flex items-center gap-2 text-xs text-(--text-tertiary)">
						<Icon name="calendar" size={14} />
						На VueTube с {formatDate(channel.createdAt)}
					</p>
				</div>

				<div class="rounded-2xl border border-(--border) bg-(--bg-subtle) p-5">
					<h2 class="font-display text-lg font-bold tracking-tight">Статистика</h2>
					<dl class="mt-3 space-y-3 text-sm">
						<div class="flex items-center justify-between">
							<dt class="text-(--text-secondary)">Подписчики</dt>
							<dd class="font-semibold">{formatSubscribers(subscriberCount)}</dd>
						</div>
						<div class="flex items-center justify-between">
							<dt class="text-(--text-secondary)">Видео</dt>
							<dd class="font-semibold">{formatVideos(channel.videoCount)}</dd>
						</div>
					</dl>
				</div>
			</div>
		{/if}
	</div>
</div>

<style>
	.m-hero {
		position: relative;
		margin: 0 -16px;
	}

	.m-banner {
		position: relative;
		height: 232px;
		overflow: hidden;
		background: var(--bg-subtle);
	}

	.m-banner img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.m-banner-empty {
		position: absolute;
		inset: 0;
		background:
			radial-gradient(90% 80% at 80% 0%, var(--bg-active), transparent 60%),
			linear-gradient(135deg, var(--bg-subtle), var(--bg) 70%);
	}

	.m-banner-scrim {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			180deg,
			transparent 52%,
			color-mix(in srgb, var(--bg) 55%, transparent) 76%,
			var(--bg) 100%
		);
		pointer-events: none;
	}

	.m-hero.m-has-banner .m-banner-scrim {
		background:
			linear-gradient(180deg, rgb(0 0 0 / 0.52) 0%, rgb(0 0 0 / 0.2) 22%, transparent 44%),
			linear-gradient(
				180deg,
				transparent 52%,
				color-mix(in srgb, var(--bg) 55%, transparent) 76%,
				var(--bg) 100%
			);
	}

	.m-topbar {
		position: absolute;
		inset: 0 0 auto;
		z-index: 3;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: max(10px, env(safe-area-inset-top)) 12px 0;
	}

	.m-top-actions {
		display: flex;
		align-items: center;
		gap: 2px;
	}

	.m-top-btn {
		display: grid;
		width: 40px;
		height: 40px;
		place-items: center;
		border: 1px solid rgb(255 255 255 / 0.12);
		border-radius: 999px;
		background: rgb(0 0 0 / 0.32);
		color: #fff;
		text-shadow: 0 1px 8px rgb(0 0 0 / 0.55);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		transition:
			background-color 0.16s ease,
			transform 0.16s ease;
	}

	.m-top-btn:active {
		background: rgb(0 0 0 / 0.48);
		transform: scale(0.94);
	}

	:global(html.light) .m-hero:not(.m-has-banner) .m-top-btn {
		border-color: var(--border-strong);
		background: color-mix(in srgb, var(--bg) 70%, transparent);
		color: var(--text);
		text-shadow: none;
	}

	:global(html.light) .m-hero:not(.m-has-banner) .m-top-btn:active {
		background: var(--bg-active);
	}

	.m-content {
		position: relative;
		z-index: 2;
		margin-top: -46px;
		padding: 0 4px;
	}

	.m-avatar-row {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 12px;
	}

	.m-avatar-ring {
		border-radius: 999px;
		padding: 3px;
		background: var(--bg);
		box-shadow: 0 10px 30px rgb(0 0 0 / 0.34);
	}

	.m-pill {
		display: inline-flex;
		height: 34px;
		align-items: center;
		gap: 6px;
		margin-bottom: 6px;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		background: color-mix(in srgb, var(--bg) 76%, transparent);
		padding: 0 14px;
		font-size: 12.5px;
		font-weight: 700;
		color: var(--text);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
	}

	.m-name-row {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-top: 12px;
		padding: 0 4px;
	}

	.m-name {
		overflow: hidden;
		font-family: var(--font-display);
		font-size: 26px;
		font-weight: 800;
		line-height: 1.15;
		letter-spacing: -0.035em;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.m-name-chev {
		display: grid;
		width: 20px;
		height: 20px;
		flex-shrink: 0;
		place-items: center;
		color: var(--text-secondary);
	}

	.m-creator {
		border-radius: 7px;
		background: var(--bg-active);
		padding: 2px 6px;
		font-size: 9px;
		font-weight: 800;
		letter-spacing: 0.02em;
		text-transform: uppercase;
		color: var(--text-secondary);
	}

	.m-handle {
		margin-top: 2px;
		padding: 0 4px;
		font-size: 13px;
		color: var(--text-secondary);
	}

	.m-ban {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		margin: 10px 4px 0;
		border-radius: 8px;
		background: var(--bg-subtle);
		padding: 5px 9px;
		font-size: 11px;
		font-weight: 700;
	}

	.m-stats {
		display: flex;
		gap: 28px;
		margin-top: 16px;
		padding: 0 4px;
	}

	.m-stat strong {
		display: block;
		font-size: 17px;
		font-weight: 800;
		letter-spacing: -0.02em;
		line-height: 1.2;
	}

	.m-stat span {
		display: block;
		margin-top: 1px;
		font-size: 11.5px;
		color: var(--text-secondary);
	}

	.m-bio {
		display: -webkit-box;
		margin-top: 14px;
		padding: 0 4px;
		overflow: hidden;
		font-size: 13px;
		line-height: 1.45;
		color: var(--text-secondary);
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}

	.m-add-bio {
		display: inline-flex;
		height: 34px;
		align-items: center;
		gap: 6px;
		margin: 14px 4px 0;
		border-radius: 999px;
		background: var(--bg-subtle);
		padding: 0 14px;
		font-size: 12.5px;
		font-weight: 700;
		color: var(--text);
	}

	.m-tabs {
		display: flex;
		gap: 24px;
		overflow-x: auto;
		margin: 16px -16px 0;
		padding: 0 20px;
		border-bottom: 1px solid var(--border);
		scrollbar-width: none;
	}

	.m-tabs::-webkit-scrollbar {
		display: none;
	}

	.m-tabs a {
		position: relative;
		flex-shrink: 0;
		padding: 11px 0 12px;
		font-size: 14px;
		font-weight: 600;
		color: var(--text-secondary);
		white-space: nowrap;
	}

	.m-tabs a.active {
		font-weight: 800;
		color: var(--text);
	}

	.m-tabs a.active::after {
		position: absolute;
		right: 0;
		bottom: -1px;
		left: 0;
		height: 2px;
		border-radius: 2px;
		background: var(--text);
		content: '';
	}

	#channel-videos,
	#channel-shorts {
		scroll-margin-top: 12px;
	}

	@media (min-width: 768px) {
		.m-tabs {
			display: none;
		}
	}

	@media (min-width: 640px) {
		.m-hero {
			margin-right: -24px;
			margin-left: -24px;
		}

		.m-tabs {
			margin-right: -24px;
			margin-left: -24px;
			padding-right: 28px;
			padding-left: 28px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.m-top-btn {
			transition: none;
		}
	}
</style>
