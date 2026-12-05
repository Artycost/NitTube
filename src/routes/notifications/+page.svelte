<script lang="ts">
	import { fly } from 'svelte/transition';
	import Icon from '#lib/components/Icon.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { clickOutside } from '#lib/actions/clickOutside';
	import { searchStore } from '#lib/stores/search.svelte';
	import {
		buildNotificationRooms,
		type InboxNotification,
		type NotificationKind
	} from '#lib/notifications';
	import { timeAgo } from '#lib/utils/format';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const inbox = $derived((data.inbox ?? []) as InboxNotification[]);
	const subscriptions = $derived(
		(data.subscriptions ?? []) as { id: string; name: string; image: string | null }[]
	);
	const rooms = $derived(buildNotificationRooms(inbox));
	const unread = $derived(inbox.filter((item) => !item.isRead).length);

	type Filter = 'all' | 'requests' | 'unread' | NotificationKind;
	let filter = $state<Filter>('all');
	let moreOpen = $state(false);
	let filterOpen = $state(false);

	const tabs = [
		{ id: 'all' as const, label: 'Основные' },
		{ id: 'requests' as const, label: 'Запросы' },
		{ id: 'unread' as const, label: 'Не прочитано' }
	];

	const filterOptions = [
		{ id: 'subscriber' as const, label: 'Новые подписчики', icon: 'users' },
		{ id: 'activity' as const, label: 'Активность', icon: 'heart' },
		{ id: 'system' as const, label: 'Уведомления системы', icon: 'toolbox' },
		{ id: 'message' as const, label: 'Личные сообщения', icon: 'mail' }
	];

	const filteredRooms = $derived.by(() => {
		switch (filter) {
			case 'unread':
				return rooms.filter((room) => room.unread > 0);
			case 'requests':
			case 'message':
				return rooms.filter((room) => room.personal);
			case 'subscriber':
				return rooms.filter((room) => room.id === 'subscribers');
			case 'activity':
				return rooms.filter((room) => room.id === 'activity');
			case 'system':
				return rooms.filter((room) => room.id === 'system');
			default:
				return rooms;
		}
	});
</script>

<svelte:head>
	<title>Входящие — VueTube</title>
</svelte:head>

<div class="inbox-page">
	<div class="m-top">
		<a href="/subscriptions" class="m-icon-btn" aria-label="Мои подписки">
			<Icon name="users" size={23} />
		</a>
		<div class="m-title">
			<span>Входящие</span>
			<span class="m-title-chev"><Icon name="chevronDown" size={11} strokeWidth={3} /></span>
		</div>
		<div class="m-actions">
			<button type="button" class="m-icon-btn" onclick={() => searchStore.show()} aria-label="Поиск">
				<Icon name="search" size={23} />
			</button>
			<div class="relative" use:clickOutside={() => (moreOpen = false)}>
				<button
					type="button"
					class="m-icon-btn"
					onclick={() => (moreOpen = !moreOpen)}
					aria-label="Ещё"
				>
					<Icon name="more" size={23} />
				</button>
				{#if moreOpen}
					<div class="m-menu" transition:fly={{ y: -4, duration: 130 }}>
						<form method="POST" action="?/readAll">
							<button type="submit" class="m-menu-item">
								<Icon name="check" size={16} />
								Прочитать все
							</button>
						</form>
						<a href="/settings" class="m-menu-item">
							<Icon name="settings" size={16} />
							Настройки уведомлений
						</a>
					</div>
				{/if}
			</div>
		</div>
	</div>

	<div class="desktop-head">
		<div class="flex items-center gap-2.5">
			<Icon name="bell" size={20} />
			<h1 class="font-display text-[22px] font-extrabold tracking-[-0.02em]">Входящие</h1>
			{#if unread > 0}
				<span class="unread-badge">{unread > 99 ? '99+' : unread}</span>
			{/if}
		</div>
		{#if unread > 0}
			<form method="POST" action="?/readAll">
				<button type="submit" class="mark-all">
					<Icon name="check" size={14} />
					Прочитать все
				</button>
			</form>
		{/if}
	</div>

	<div class="tray no-scrollbar" aria-label="Подписки">
		<a href="/upload" class="tray-item">
			<span class="tray-ring tray-ring-create">
				<span class="tray-avatar">
					<Avatar
						name={data.user?.name ?? 'Вы'}
						image={data.user?.image}
						id={data.user?.id}
						size={64}
					/>
					<span class="tray-create-overlay">Что нового?</span>
				</span>
				<span class="tray-plus"><Icon name="plus" size={11} strokeWidth={3.2} /></span>
			</span>
			<span class="tray-name">Создать</span>
		</a>

		{#each subscriptions as channel (channel.id)}
			<a href="/channel/{channel.id}" class="tray-item">
				<span class="tray-ring">
					<span class="tray-avatar">
						<Avatar name={channel.name} image={channel.image} id={channel.id} size={64} />
					</span>
				</span>
				<span class="tray-name">{channel.name}</span>
			</a>
		{/each}

		<a href="/settings" class="tray-item">
			<span class="tray-widget"><Icon name="grid" size={26} /></span>
			<span class="tray-name">+ Виджет</span>
		</a>
	</div>

	<div class="tabs-row">
		<div class="tabs no-scrollbar">
			{#each tabs as item (item.id)}
				<button
					type="button"
					class="tab"
					class:active={filter === item.id}
					onclick={() => (filter = item.id)}
				>
					{item.label}
				</button>
			{/each}
		</div>
		<div class="relative shrink-0" use:clickOutside={() => (filterOpen = false)}>
			<button
				type="button"
				class="filter-btn"
				class:active={filterOpen || !['all', 'requests', 'unread'].includes(filter)}
				onclick={() => (filterOpen = !filterOpen)}
				aria-label="Фильтр уведомлений"
			>
				<Icon name="filter" size={18} />
			</button>
			{#if filterOpen}
				<div class="filter-menu" transition:fly={{ y: -4, duration: 120 }}>
					<button
						type="button"
						class="filter-menu-item"
						class:active={filter === 'all'}
						onclick={() => {
							filter = 'all';
							filterOpen = false;
						}}
					>
						<Icon name="bell" size={15} />
						Все уведомления
					</button>
					{#each filterOptions as option (option.id)}
						<button
							type="button"
							class="filter-menu-item"
							class:active={filter === option.id}
							onclick={() => {
								filter = option.id;
								filterOpen = false;
							}}
						>
							<Icon name={option.icon} size={15} />
							{option.label}
						</button>
					{/each}
				</div>
			{/if}
		</div>
	</div>

	{#if rooms.length === 0}
		<EmptyState
			icon="bell"
			title="Пока нет уведомлений"
			description="Здесь появятся новые подписчики, активность на ваших видео и сообщения от администрации."
		>
			<a href="/subscriptions" class="btn-secondary">Мои подписки</a>
		</EmptyState>
	{:else if filteredRooms.length === 0}
		<p class="empty-filter">В этой категории пока нет уведомлений</p>
	{:else}
		<div class="room-list">
			{#each filteredRooms as room (room.id)}
				<a
					href="/notifications/room/{room.id}"
					class="room-row"
					class:unread={room.unread > 0}
				>
					{#if room.personal}
						<span class="room-avatar">
							<Avatar
								name={room.senderName ?? 'VueTube'}
								image={room.senderImage}
								id={room.senderName ?? 'vuetube'}
								size={54}
							/>
						</span>
					{:else}
						<span class="room-icon" data-room={room.id}>
							<Icon name={room.icon} size={24} />
						</span>
					{/if}
					<span class="room-main">
						<span class="room-title">{room.label}</span>
						<span class="room-sub">
							<span class="room-body">{room.latest.body || room.latest.title}</span>
							<span class="room-time">{timeAgo(room.latest.createdAt)}</span>
						</span>
					</span>
					{#if room.latest.image}
						<img class="room-thumb" src={room.latest.image} alt="" loading="lazy" />
					{/if}
					{#if room.unread > 0}
						<span class="room-dot" aria-label="Непрочитанное"></span>
					{/if}
				</a>
			{/each}
		</div>
	{/if}
</div>

<style>
	.inbox-page {
		max-width: 680px;
		margin: 0 auto;
		padding: 0 16px 96px;
	}

	@media (min-width: 768px) {
		.inbox-page {
			padding: 24px 24px 80px;
		}
	}

	/* ===== Mobile top bar ===== */
	.m-top {
		position: sticky;
		top: 0;
		z-index: 30;
		display: grid;
		grid-template-columns: 1fr auto 1fr;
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
		display: flex;
		align-items: center;
		gap: 5px;
		font-size: 20px;
		font-weight: 800;
		letter-spacing: -0.02em;
		white-space: nowrap;
	}

	.m-title-chev {
		display: inline-flex;
		height: 18px;
		min-width: 22px;
		align-items: center;
		justify-content: center;
		border-radius: 999px;
		background: var(--bg-active);
		color: var(--text-secondary);
	}

	.m-actions {
		display: flex;
		align-items: center;
		justify-content: flex-end;
	}

	.m-menu {
		position: absolute;
		top: 44px;
		right: 0;
		width: 232px;
		border: 1px solid var(--border-strong);
		border-radius: 14px;
		background: var(--bg-elevated);
		padding: 5px;
		box-shadow: 0 18px 48px rgb(0 0 0 / 0.45);
	}

	.m-menu-item {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 9px;
		border-radius: 9px;
		padding: 9px 10px;
		font-size: 13px;
		font-weight: 600;
		color: var(--text);
		text-align: left;
	}

	.m-menu-item:hover {
		background: var(--bg-hover);
	}

	@media (min-width: 768px) {
		.m-top {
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

	.unread-badge {
		display: inline-flex;
		height: 22px;
		min-width: 22px;
		align-items: center;
		justify-content: center;
		border-radius: 999px;
		background: var(--text);
		padding: 0 7px;
		font-size: 11px;
		font-weight: 800;
		color: var(--bg);
	}

	.mark-all {
		display: inline-flex;
		height: 34px;
		align-items: center;
		gap: 6px;
		border: 1px solid var(--border-strong);
		border-radius: 10px;
		background: var(--bg-elevated);
		padding: 0 12px;
		font-size: 12px;
		font-weight: 600;
		color: var(--text-secondary);
		transition:
			background-color 0.18s ease,
			color 0.18s ease,
			border-color 0.18s ease;
	}

	.mark-all:hover {
		border-color: var(--text-tertiary);
		background: var(--bg-hover);
		color: var(--text);
	}

	/* ===== Subscription tray ===== */
	.tray {
		display: flex;
		gap: 14px;
		overflow-x: auto;
		padding: 14px 0 10px;
		scroll-snap-type: x proximity;
	}

	@media (min-width: 768px) {
		.tray {
			padding-top: 2px;
		}
	}

	.tray-item {
		display: flex;
		width: 76px;
		flex-shrink: 0;
		flex-direction: column;
		align-items: center;
		gap: 7px;
		scroll-snap-align: start;
	}

	.tray-ring {
		position: relative;
		display: grid;
		place-items: center;
		width: 74px;
		height: 74px;
		border-radius: 999px;
		padding: 3px;
		background: conic-gradient(from 210deg, #22d3ee, #34d399, #60a5fa, #a78bfa, #22d3ee);
		box-shadow: 0 0 18px -4px rgb(52 211 153 / 0.45);
	}

	.tray-ring-create {
		background: var(--bg-active);
		box-shadow: none;
	}

	.tray-avatar {
		position: relative;
		display: grid;
		place-items: center;
		border-radius: 999px;
		padding: 2px;
		background: var(--bg);
	}

	.tray-create-overlay {
		position: absolute;
		inset: 2px;
		display: grid;
		place-items: center;
		border-radius: 999px;
		background: rgb(0 0 0 / 0.5);
		padding: 6px;
		font-size: 9px;
		font-weight: 700;
		line-height: 1.15;
		color: #fff;
		text-align: center;
	}

	.tray-plus {
		position: absolute;
		right: -2px;
		bottom: -2px;
		display: grid;
		place-items: center;
		width: 22px;
		height: 22px;
		border: 2px solid var(--bg);
		border-radius: 999px;
		background: #3b82f6;
		color: #fff;
	}

	.tray-widget {
		display: grid;
		place-items: center;
		width: 74px;
		height: 74px;
		border: 1px solid var(--border-strong);
		border-radius: 22px;
		background: var(--bg-subtle);
		color: var(--text);
	}

	.tray-name {
		max-width: 76px;
		overflow: hidden;
		font-size: 11px;
		font-weight: 600;
		color: var(--text-secondary);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* ===== Tabs ===== */
	.tabs-row {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 6px 0 10px;
	}

	.tabs {
		display: flex;
		gap: 8px;
		overflow-x: auto;
		padding: 1px;
	}

	.tab {
		display: inline-flex;
		height: 36px;
		align-items: center;
		gap: 6px;
		border-radius: 10px;
		background: var(--bg-subtle);
		padding: 0 14px;
		font-size: 13px;
		font-weight: 650;
		color: var(--text-secondary);
		white-space: nowrap;
		transition:
			background-color 0.18s ease,
			color 0.18s ease;
	}

	.tab:hover {
		background: var(--bg-hover);
		color: var(--text);
	}

	.tab.active {
		background: var(--bg-active);
		color: var(--text);
	}

	.filter-btn {
		display: grid;
		place-items: center;
		width: 38px;
		height: 38px;
		border-radius: 10px;
		color: var(--text-secondary);
		transition:
			background-color 0.16s ease,
			color 0.16s ease;
	}

	.filter-btn:hover,
	.filter-btn.active {
		background: var(--bg-hover);
		color: var(--text);
	}

	.filter-menu {
		position: absolute;
		top: 44px;
		right: 0;
		z-index: 20;
		width: 214px;
		border: 1px solid var(--border-strong);
		border-radius: 14px;
		background: var(--bg-elevated);
		padding: 5px;
		box-shadow: 0 18px 48px rgb(0 0 0 / 0.45);
	}

	.filter-menu-item {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 9px;
		border-radius: 9px;
		padding: 8px 9px;
		font-size: 12px;
		font-weight: 600;
		color: var(--text-secondary);
		text-align: left;
	}

	.filter-menu-item:hover {
		background: var(--bg-hover);
		color: var(--text);
	}

	.filter-menu-item.active {
		background: var(--bg-active);
		color: var(--text);
	}

	/* ===== Room rows ===== */
	.room-list {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.room-row {
		display: flex;
		align-items: center;
		gap: 14px;
		border-radius: 16px;
		padding: 9px 10px;
		margin: 0 -10px;
		transition: background-color 0.16s ease;
	}

	.room-row:hover {
		background: var(--bg-hover);
	}

	.room-row:active {
		background: var(--bg-active);
	}

	.room-icon {
		display: inline-flex;
		width: 54px;
		height: 54px;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		border-radius: 999px;
		color: #fff;
	}

	.room-icon[data-room='subscribers'] {
		background: #2563eb;
	}

	.room-icon[data-room='activity'] {
		background: #ff3b6b;
	}

	.room-icon[data-room='system'] {
		background: #2f2f2f;
		color: #e5e5e5;
	}

	:global(.light) .room-icon[data-room='system'] {
		background: #e5e5e5;
		color: #111111;
	}

	.room-avatar {
		display: inline-flex;
		flex-shrink: 0;
	}

	.room-main {
		display: flex;
		min-width: 0;
		flex: 1;
		flex-direction: column;
		gap: 2px;
	}

	.room-title {
		overflow: hidden;
		font-size: 15px;
		font-weight: 650;
		line-height: 1.3;
		color: var(--text);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.room-sub {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}

	.room-body {
		min-width: 0;
		flex: 1;
		overflow: hidden;
		font-size: 14px;
		line-height: 1.35;
		color: var(--text-secondary);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.room-time {
		flex-shrink: 0;
		font-size: 12px;
		color: var(--text-tertiary);
	}

	.room-thumb {
		width: 54px;
		height: 40px;
		flex-shrink: 0;
		border-radius: 10px;
		object-fit: cover;
	}

	.room-dot {
		width: 8px;
		height: 8px;
		flex-shrink: 0;
		border-radius: 999px;
		background: var(--text-secondary);
	}

	.empty-filter {
		padding: 34px 16px;
		text-align: center;
		font-size: 13px;
		color: var(--text-tertiary);
	}

	@media (prefers-reduced-motion: reduce) {
		.m-icon-btn,
		.tab,
		.filter-btn,
		.room-row {
			transition: none;
		}
	}
</style>
