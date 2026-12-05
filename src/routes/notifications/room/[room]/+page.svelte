<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { fly } from 'svelte/transition';
	import Icon from '#lib/components/Icon.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import { clickOutside } from '#lib/actions/clickOutside';
	import {
		NOTIFICATION_CATEGORIES,
		notificationCategoryIcon,
		notificationCategoryLabel,
		type InboxNotification
	} from '#lib/notifications';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const room = $derived(data.room);
	const items = $derived((data.items ?? []) as InboxNotification[]);
	const isSystem = $derived(room.id === 'system');

	let category = $state('all');
	let openMenu = $state<string | null>(null);
	let copied = $state<string | null>(null);

	onMount(() => {
		// Обновляем счётчик в шапке: комната уже отмечена прочитанной на сервере.
		void invalidateAll();
	});

	const categories = $derived(
		NOTIFICATION_CATEGORIES.filter((entry) =>
			items.some((item) => (item.category || 'news') === entry.id)
		)
	);

	$effect(() => {
		if (category !== 'all' && !categories.some((entry) => entry.id === category)) {
			category = 'all';
		}
	});

	const filteredItems = $derived(
		category === 'all'
			? items
			: items.filter((item) => (item.category || 'news') === category)
	);

	function dayLabel(iso: string) {
		const date = new Date(iso);
		const today = new Date();
		const yesterday = new Date();
		yesterday.setDate(today.getDate() - 1);

		const sameDay = (a: Date, b: Date) =>
			a.getFullYear() === b.getFullYear() &&
			a.getMonth() === b.getMonth() &&
			a.getDate() === b.getDate();

		if (sameDay(date, today)) return 'Сегодня';
		if (sameDay(date, yesterday)) return 'Вчера';
		return date.toLocaleDateString('ru-RU', {
			day: 'numeric',
			month: 'long',
			year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric'
		});
	}

	function shortDate(iso: string) {
		const date = new Date(iso);
		const sameYear = date.getFullYear() === new Date().getFullYear();
		return date.toLocaleDateString('ru-RU', {
			day: 'numeric',
			month: 'short',
			year: sameYear ? undefined : 'numeric'
		});
	}

	const groups = $derived.by(() => {
		const result: { label: string; items: InboxNotification[] }[] = [];
		for (const item of filteredItems) {
			const label = dayLabel(item.createdAt);
			const last = result[result.length - 1];
			if (last && last.label === label) last.items.push(item);
			else result.push({ label, items: [item] });
		}
		return result;
	});

	function headLabel(item: InboxNotification) {
		if (room.personal) return item.senderName ?? room.senderName ?? 'Личное сообщение';
		if (isSystem) return notificationCategoryLabel(item.category);
		return room.label;
	}

	function headIcon(item: InboxNotification) {
		return isSystem ? notificationCategoryIcon(item.category) : room.icon;
	}

	async function copyText(item: InboxNotification) {
		try {
			await navigator.clipboard.writeText(`${item.title}\n\n${item.body}`.trim());
			copied = item.id;
			window.setTimeout(() => {
				if (copied === item.id) copied = null;
			}, 1500);
		} catch {
			// Буфер обмена недоступен — молча закрываем меню.
		}
		openMenu = null;
	}
</script>

<svelte:head>
	<title>{room.label} — Входящие — VueTube</title>
</svelte:head>

<div class="room-page">
	<div class="m-top">
		<a href="/notifications" class="m-icon-btn" aria-label="Назад ко входящим">
			<Icon name="arrowLeft" size={22} />
		</a>
		<div class="m-title">
			<span>{room.label}</span>
		</div>
		<div class="m-actions">
			<a href="/notifications" class="m-icon-btn" aria-label="Все комнаты">
				<Icon name="bell" size={21} />
			</a>
		</div>
	</div>

	{#if isSystem && categories.length > 1}
		<div class="chips-wrap">
			<div class="chips no-scrollbar" aria-label="Категории уведомлений">
				<button
					type="button"
					class="chip"
					class:active={category === 'all'}
					onclick={() => (category = 'all')}
				>
					Все
				</button>
				{#each categories as entry (entry.id)}
					<button
						type="button"
						class="chip"
						class:active={category === entry.id}
						onclick={() => (category = entry.id)}
					>
						<Icon name={entry.icon} size={14} />
						{entry.label}
					</button>
				{/each}
			</div>
		</div>
	{/if}

	<div class="desktop-head">
		<a href="/notifications" class="back-link">
			<Icon name="arrowLeft" size={17} />
			Входящие
		</a>
		<span class="desktop-count">
			{items.length}
			{items.length === 1 ? 'сообщение' : items.length < 5 ? 'сообщения' : 'сообщений'}
		</span>
	</div>

	<section class="room-hero">
		{#if room.personal}
			<span class="hero-avatar">
				<Avatar
					name={room.senderName ?? 'VueTube'}
					image={room.senderImage}
					id={room.senderName ?? 'vuetube'}
					size={58}
				/>
			</span>
		{:else}
			<span class="hero-icon" data-room={room.id}>
				<Icon name={room.icon} size={27} />
			</span>
		{/if}
		<div class="hero-main">
			<h1 class="hero-title">{room.label}</h1>
			<p class="hero-description">{room.description}</p>
		</div>
		<span class="hero-count">{items.length}</span>
	</section>

	{#if groups.length}
		<div class="groups">
			{#each groups as group (group.label)}
				<section class="day-group">
					<h2 class="day-label">{group.label}</h2>
					<div class="msg-list">
						{#each group.items as item, index (item.id)}
							<article
								class="msg-card"
								data-category={isSystem ? item.category : undefined}
								in:fly={{ y: 10, duration: 200, delay: Math.min(index, 8) * 22 }}
							>
								<div class="msg-head">
									{#if room.personal}
										<span class="msg-avatar">
											<Avatar
												name={item.senderName ?? room.senderName ?? 'VueTube'}
												image={item.senderImage ?? room.senderImage}
												id={item.senderName ?? room.senderName ?? 'vuetube'}
												size={24}
											/>
										</span>
									{:else}
										<span class="msg-cat-icon">
											<Icon name={headIcon(item)} size={14} />
										</span>
									{/if}
									<span class="msg-cat-label">{headLabel(item)}</span>

									<div class="msg-more-wrap" use:clickOutside={() => (openMenu = null)}>
										<button
											type="button"
											class="msg-more"
											aria-label="Действия с уведомлением"
											onclick={() => (openMenu = openMenu === item.id ? null : item.id)}
										>
											<Icon name="more" size={18} />
										</button>
										{#if openMenu === item.id}
											<div class="msg-menu" transition:fly={{ y: -4, duration: 130 }}>
												{#if item.href}
													<a
														href={item.href}
														class="msg-menu-item"
														onclick={() => (openMenu = null)}
													>
														<Icon name="external" size={14} />
														Открыть
													</a>
												{/if}
												<button
													type="button"
													class="msg-menu-item"
													onclick={() => copyText(item)}
												>
													<Icon name="copy" size={14} />
													{copied === item.id ? 'Скопировано' : 'Скопировать текст'}
												</button>
											</div>
										{/if}
									</div>
								</div>

								<div class="msg-content">
									<div class="msg-text">
										<h3 class="msg-title">{item.title}</h3>
										{#if item.body}
											<p class="msg-body">{item.body}</p>
										{/if}
										<div class="msg-foot">
											{#if item.href}
												<a class="msg-link" href={item.href}>
													Подробнее
												</a>
											{/if}
											<time class="msg-date" datetime={item.createdAt}>
												{shortDate(item.createdAt)}
											</time>
										</div>
									</div>

									{#if item.image}
										{#if item.href}
											<a
												class="msg-thumb"
												href={item.href}
												aria-label={item.title}
												tabindex="-1"
											>
												<img src={item.image} alt="" loading="lazy" />
											</a>
										{:else}
											<span class="msg-thumb">
												<img src={item.image} alt="" loading="lazy" />
											</span>
										{/if}
									{/if}
								</div>
							</article>
						{/each}
					</div>
				</section>
			{/each}
		</div>
	{:else}
		<p class="empty-room">
			{category === 'all' ? 'В этой комнате пока нет сообщений' : 'В этой категории пока нет сообщений'}
		</p>
	{/if}
</div>

<style>
	.room-page {
		max-width: 720px;
		margin: 0 auto;
		padding: 0 16px 96px;
	}

	@media (min-width: 768px) {
		.room-page {
			padding: 24px 24px 80px;
		}
	}

	/* ===== Mobile top bar ===== */
	.m-top {
		position: sticky;
		top: 0;
		z-index: 30;
		display: grid;
		grid-template-columns: 44px minmax(0, 1fr) 44px;
		align-items: center;
		height: 56px;
		margin: 0 -16px;
		padding: 0 8px;
		background: color-mix(in srgb, var(--bg) 88%, transparent);
		backdrop-filter: blur(18px);
		-webkit-backdrop-filter: blur(18px);
	}

	.m-icon-btn {
		display: inline-flex;
		height: 40px;
		width: 40px;
		align-items: center;
		justify-content: center;
		border-radius: 999px;
		color: var(--text);
		transition: background-color 0.16s ease;
	}

	.m-icon-btn:active {
		background: var(--bg-active);
	}

	.m-title {
		min-width: 0;
		overflow: hidden;
		font-size: 17px;
		font-weight: 800;
		letter-spacing: -0.02em;
		text-align: center;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.m-actions {
		display: flex;
		justify-content: flex-end;
	}

	@media (min-width: 768px) {
		.m-top {
			display: none;
		}
	}

	/* ===== Category chips (mobile) ===== */
	.chips-wrap {
		position: sticky;
		top: 56px;
		z-index: 25;
		margin: 0 -16px;
		padding: 8px 8px 10px;
		background: color-mix(in srgb, var(--bg) 90%, transparent);
		backdrop-filter: blur(18px);
		-webkit-backdrop-filter: blur(18px);
	}

	.chips {
		display: flex;
		gap: 8px;
		overflow-x: auto;
		padding: 0 4px;
	}

	.chip {
		display: inline-flex;
		height: 34px;
		flex-shrink: 0;
		align-items: center;
		gap: 6px;
		border: 1px solid transparent;
		border-radius: 999px;
		background: var(--bg-subtle);
		padding: 0 14px;
		font-size: 12.5px;
		font-weight: 650;
		color: var(--text-secondary);
		white-space: nowrap;
		transition:
			background-color 0.18s ease,
			border-color 0.18s ease,
			color 0.18s ease;
	}

	.chip:active {
		background: var(--bg-active);
	}

	.chip.active {
		border-color: var(--border-strong);
		background: var(--bg-active);
		color: var(--text);
		font-weight: 750;
	}

	@media (min-width: 768px) {
		.chips-wrap {
			display: none;
		}
	}

	/* ===== Desktop head ===== */
	.desktop-head {
		display: none;
	}

	@media (min-width: 768px) {
		.desktop-head {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 12px;
			margin-bottom: 16px;
		}
	}

	.back-link {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		border-radius: 10px;
		padding: 7px 10px;
		margin-left: -10px;
		font-size: 13px;
		font-weight: 650;
		color: var(--text-secondary);
		transition:
			background-color 0.16s ease,
			color 0.16s ease;
	}

	.back-link:hover {
		background: var(--bg-hover);
		color: var(--text);
	}

	.desktop-count {
		font-size: 12px;
		color: var(--text-tertiary);
	}

	/* ===== Room hero (desktop) ===== */
	.room-hero {
		display: none;
	}

	@media (min-width: 768px) {
		.room-hero {
			display: flex;
			align-items: center;
			gap: 14px;
			border: 1px solid var(--border);
			border-radius: 20px;
			background: var(--bg-subtle);
			padding: 16px;
			margin-bottom: 22px;
		}
	}

	.hero-icon,
	.hero-avatar {
		display: inline-flex;
		flex-shrink: 0;
	}

	.hero-icon {
		width: 58px;
		height: 58px;
		align-items: center;
		justify-content: center;
		border-radius: 999px;
		color: #fff;
	}

	.hero-icon[data-room='subscribers'] {
		background: #2563eb;
	}

	.hero-icon[data-room='activity'] {
		background: #ff3b6b;
	}

	.hero-icon[data-room='system'] {
		background: #2f2f2f;
		color: #e5e5e5;
	}

	:global(.light) .hero-icon[data-room='system'] {
		background: #e5e5e5;
		color: #111111;
	}

	.hero-main {
		min-width: 0;
		flex: 1;
	}

	.hero-title {
		overflow: hidden;
		font-family: var(--font-display);
		font-size: 19px;
		font-weight: 800;
		letter-spacing: -0.02em;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.hero-description {
		margin-top: 3px;
		font-size: 12.5px;
		line-height: 1.4;
		color: var(--text-secondary);
	}

	.hero-count {
		display: inline-flex;
		min-width: 28px;
		height: 28px;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		border-radius: 999px;
		background: var(--bg-active);
		padding: 0 8px;
		font-size: 12px;
		font-weight: 800;
		color: var(--text-secondary);
	}

	/* ===== Messages ===== */
	.groups {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.day-group {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.day-label {
		padding: 0 4px;
		font-size: 11px;
		font-weight: 800;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: var(--text-tertiary);
	}

	.msg-list {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.msg-card {
		border: 1px solid var(--border);
		border-radius: 18px;
		background: var(--bg-elevated);
		padding: 12px 14px 13px;
		transition:
			background-color 0.18s ease,
			border-color 0.18s ease,
			transform 0.18s ease;
	}

	.msg-card:hover {
		border-color: var(--border-strong);
		background: var(--bg-hover);
	}

	.msg-head {
		display: flex;
		align-items: center;
		gap: 7px;
		min-height: 30px;
	}

	.msg-avatar {
		display: inline-flex;
		flex-shrink: 0;
	}

	.msg-cat-icon {
		display: inline-flex;
		width: 24px;
		height: 24px;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		border-radius: 8px;
		background: var(--bg-active);
		color: var(--text-secondary);
	}

	.msg-card[data-category='news'] .msg-cat-icon {
		background: rgb(59 130 246 / 0.15);
		color: #60a5fa;
	}

	.msg-card[data-category='moderation'] .msg-cat-icon {
		background: rgb(245 158 11 / 0.15);
		color: #fbbf24;
	}

	.msg-card[data-category='streams'] .msg-cat-icon {
		background: rgb(239 68 68 / 0.15);
		color: #f87171;
	}

	.msg-card[data-category='platform'] .msg-cat-icon {
		background: rgb(16 185 129 / 0.15);
		color: #34d399;
	}

	.msg-card[data-category='account'] .msg-cat-icon {
		background: rgb(168 85 247 / 0.15);
		color: #c084fc;
	}

	.msg-cat-label {
		min-width: 0;
		overflow: hidden;
		font-size: 11.5px;
		font-weight: 700;
		color: var(--text-secondary);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.msg-more-wrap {
		position: relative;
		margin-left: auto;
		flex-shrink: 0;
	}

	.msg-more {
		display: grid;
		width: 30px;
		height: 30px;
		place-items: center;
		border-radius: 999px;
		color: var(--text-tertiary);
		transition:
			background-color 0.16s ease,
			color 0.16s ease;
	}

	.msg-more:hover {
		background: var(--bg-active);
		color: var(--text);
	}

	.msg-menu {
		position: absolute;
		top: 34px;
		right: 0;
		z-index: 20;
		width: 196px;
		border: 1px solid var(--border-strong);
		border-radius: 12px;
		background: var(--bg-elevated);
		padding: 4px;
		box-shadow: 0 16px 40px rgb(0 0 0 / 0.4);
	}

	.msg-menu-item {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 8px;
		border-radius: 8px;
		padding: 8px 9px;
		font-size: 12px;
		font-weight: 600;
		color: var(--text-secondary);
		text-align: left;
	}

	.msg-menu-item:hover {
		background: var(--bg-hover);
		color: var(--text);
	}

	.msg-content {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		margin-top: 6px;
	}

	.msg-text {
		min-width: 0;
		flex: 1;
	}

	.msg-title {
		font-size: 15px;
		font-weight: 800;
		line-height: 1.32;
		letter-spacing: -0.01em;
		color: var(--text);
		overflow-wrap: anywhere;
	}

	.msg-body {
		display: -webkit-box;
		margin-top: 4px;
		overflow: hidden;
		font-size: 13px;
		line-height: 1.48;
		color: var(--text-secondary);
		white-space: pre-line;
		overflow-wrap: anywhere;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 4;
		line-clamp: 4;
	}

	.msg-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		margin-top: 9px;
	}

	.msg-link {
		font-size: 12px;
		font-weight: 750;
		color: var(--text);
		text-decoration: underline;
		text-decoration-color: color-mix(in srgb, var(--text) 35%, transparent);
		text-underline-offset: 3px;
	}

	.msg-link:hover {
		text-decoration-color: var(--text);
	}

	.msg-date {
		margin-left: auto;
		flex-shrink: 0;
		font-size: 11px;
		color: var(--text-tertiary);
	}

	.msg-thumb {
		display: block;
		width: 88px;
		height: 66px;
		flex-shrink: 0;
		overflow: hidden;
		border-radius: 12px;
		background: var(--bg-subtle);
	}

	.msg-thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform 0.24s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.msg-thumb:hover img {
		transform: scale(1.04);
	}

	.empty-room {
		padding: 44px 16px;
		text-align: center;
		font-size: 13px;
		color: var(--text-tertiary);
	}

	@media (max-width: 380px) {
		.msg-thumb {
			width: 72px;
			height: 58px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.m-icon-btn,
		.chip,
		.back-link,
		.msg-card,
		.msg-more,
		.msg-thumb img {
			transition: none;
		}
	}
</style>
