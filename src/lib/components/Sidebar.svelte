<script lang="ts">
	import { page } from '$app/state';
	import { fly, slide } from 'svelte/transition';
	import { uiStore } from '#lib/stores/ui.svelte';
	import type { ChannelSummary, SessionUser } from '#lib/types';
	import Icon from './Icon.svelte';
	import Avatar from './Avatar.svelte';
	import VerifiedBadge from './VerifiedBadge.svelte';
	import ShortsLogo from './ShortsLogo.svelte';

	let {
		user,
		subscriptions,
		desktopHidden = false
	}: {
		user: SessionUser | null;
		subscriptions: ChannelSummary[];
		desktopHidden?: boolean;
	} = $props();

	const mainItems = [{ href: '/', label: 'Главная', icon: 'home' }] as const;

	let subscriptionsExpanded = $state(false);

	function isActive(href: string) {
		const pathname = page.url.pathname;
		if (href === '/') return pathname === '/';
		return pathname === href || pathname.startsWith(`${href}/`);
	}
</script>

{#snippet navigation(collapsed: boolean)}
	<div class="flex h-full flex-col gap-1 overflow-y-auto px-2.5 pt-3 pb-6 no-scrollbar">
		<nav class="flex flex-col gap-0.5">
			{#each mainItems as item (item.href)}
				<a
					href={item.href}
					class="nav-item {isActive(item.href) ? 'nav-item-active' : ''} {collapsed
						? 'flex-col justify-center gap-1 px-0 py-3 text-[10px]'
						: ''}"
					title={collapsed ? item.label : undefined}
				>
					<Icon name={item.icon} size={24} />
					<span class={collapsed ? 'leading-none' : ''}>{item.label}</span>
				</a>
			{/each}
			<a
				href="/shorts"
				class="nav-item {isActive('/shorts') ? 'nav-item-active' : ''} {collapsed ? 'flex-col justify-center gap-1 px-0 py-3 text-[10px]' : ''}"
				title={collapsed ? 'Shorts' : undefined}
			>
				<ShortsLogo size={18} />
				<span class={collapsed ? 'leading-none' : ''}>Shorts</span>
			</a>
			<a
				href="/music"
				class="nav-item music-nav {isActive('/music') ? 'nav-item-active' : ''} {collapsed ? 'flex-col justify-center gap-1 px-0 py-3 text-[10px]' : ''}"
				title={collapsed ? 'VueTube Music (Beta)' : undefined}
			>
				<Icon name="music" size={24} />
				<span class={collapsed ? 'leading-none' : ''}>{collapsed ? 'Music' : 'VueTube Music'}</span>
				{#if !collapsed}<span class="music-beta">Beta</span>{/if}
			</a>
			{#if user}
				<a
					href="/studio/analytics"
					class="nav-item {isActive('/studio/analytics') ? 'nav-item-active' : ''} {collapsed
						? 'flex-col justify-center gap-1 px-0 py-3 text-[10px]'
						: ''}"
					title={collapsed ? 'Студия' : undefined}
				>
					<Icon name="chart" size={24} />
					<span class={collapsed ? 'leading-none' : ''}>Студия</span>
				</a>
			{/if}
		</nav>

		<div class="side-divider"></div>

		{#if !collapsed}
			<a href="/subscriptions" class="side-section-link">
				<span>Подписки</span>
				<Icon name="chevronRight" size={15} />
			</a>
		{/if}

		<nav class="flex flex-col gap-0.5">
			{#each (subscriptionsExpanded ? subscriptions : subscriptions.slice(0, 8)) as channel (channel.id)}
				<a
					href="/channel/{channel.id}"
					class="side-sub {isActive(`/channel/${channel.id}`) ? 'nav-item-active' : ''} {collapsed ? 'justify-center px-0 py-2' : ''}"
					title={channel.name}
				>
					<Avatar name={channel.name} image={channel.image} id={channel.id} size={collapsed ? 26 : 24} />
					{#if !collapsed}
						<span class="min-w-0 flex-1 truncate">{channel.name}</span>
						{#if channel.verified}<VerifiedBadge size={12} label="Подтверждённый канал" />{/if}
						<span class="side-dot"></span>
					{/if}
				</a>
			{/each}
		</nav>

		{#if !collapsed}
			<button class="side-expand" class:expanded={subscriptionsExpanded} onclick={() => (subscriptionsExpanded = !subscriptionsExpanded)} aria-expanded={subscriptionsExpanded}>
				<span>{subscriptionsExpanded ? 'Свернуть' : 'Развернуть'}</span>
				<span class="expand-icon"><Icon name="chevronDown" size={15} /></span>
			</button>
			{#if subscriptionsExpanded && subscriptions.length === 0}
				<div class="side-empty" transition:slide={{ duration: 220 }}>
					<p>Пока нет авторов в подписках</p>
					<a href="/">Найти интересные каналы</a>
				</div>
			{/if}
		{/if}

		<div class="side-divider"></div>

		<nav class="flex flex-col gap-0.5">
			<a
				href="/history"
				class="nav-item {isActive('/history') ? 'nav-item-active' : ''} {collapsed
					? 'flex-col justify-center gap-1 px-0 py-3 text-[10px]'
					: ''}"
				title={collapsed ? 'История' : undefined}
			>
				<Icon name="history" size={24} />
				<span class={collapsed ? 'leading-none' : ''}>История</span>
			</a>
			<a
				href="/settings"
				class="nav-item {isActive('/settings') ? 'nav-item-active' : ''} {collapsed
					? 'flex-col justify-center gap-1 px-0 py-3 text-[10px]'
					: ''}"
				title={collapsed ? 'Настройки' : undefined}
			>
				<Icon name="settings" size={24} />
				<span class={collapsed ? 'leading-none' : ''}>Настройки</span>
			</a>
			{#if user}
				<a
					href="/upload"
					class="nav-item {isActive('/upload') ? 'nav-item-active' : ''} {collapsed
						? 'flex-col justify-center gap-1 px-0 py-3 text-[10px]'
						: ''}"
					title={collapsed ? 'Загрузить' : undefined}
				>
					<Icon name="upload" size={24} />
					<span class={collapsed ? 'leading-none' : ''}>Загрузить</span>
				</a>
			{/if}
			<a
				href="/help"
				class="nav-item {isActive('/help') ? 'nav-item-active' : ''} {collapsed
					? 'flex-col justify-center gap-1 px-0 py-3 text-[10px]'
					: ''}"
				title={collapsed ? 'Справка' : undefined}
			>
				<Icon name="help" size={24} />
				<span class={collapsed ? 'leading-none' : ''}>Справка</span>
			</a>
		</nav>

	</div>
{/snippet}

<!-- Desktop sidebar -->
<aside
	class="sticky top-14 hidden h-[calc(100dvh-3.5rem)] shrink-0 border-r border-(--border) bg-(--bg) transition-[width] duration-200 {desktopHidden ? '' : 'lg:block'} {uiStore.sidebarCollapsed
		? 'w-[76px] 2xl:w-[92px]'
		: 'w-[240px] 2xl:w-[280px]'}"
>
	{@render navigation(uiStore.sidebarCollapsed)}
</aside>

<!-- Mobile drawer -->
{#if uiStore.mobileMenuOpen}
	<div class="fixed inset-0 z-[70]">
		<button
			class="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
			onclick={() => uiStore.closeMobileMenu()}
			aria-label="Закрыть меню"
		></button>
		<aside
			class="absolute top-0 left-0 flex h-full w-[280px] flex-col border-r border-(--border) bg-(--bg) shadow-2xl"
			transition:fly={{ x: -280, duration: 220 }}
		>
			<div class="flex h-14 items-center gap-2 border-b border-(--border) px-3">
				<button class="icon-btn" onclick={() => uiStore.closeMobileMenu()} aria-label="Закрыть">
					<Icon name="x" size={21} />
				</button>
				<span class="font-display text-lg font-extrabold tracking-tight">
					Vue<span class="text-(--accent)">Tube</span>
				</span>
			</div>
			{@render navigation(false)}
		</aside>
	</div>
{/if}

<style>
	.side-divider {
		flex-shrink: 0;
		height: 1px;
		margin: 10px 8px;
		background: linear-gradient(
			90deg,
			transparent,
			var(--border-strong) 12%,
			var(--border-strong) 88%,
			transparent
		);
		opacity: 0.9;
	}
	.side-section-link {
		display: flex;
		align-items: center;
		justify-content: space-between;
		border-radius: 12px;
		padding: 9px 10px;
		font-family: var(--font-display);
		font-size: 13px;
		font-weight: 700;
		transition: background-color 0.18s ease;
	}
	.side-section-link:hover { background: rgb(255 255 255 / 0.06); }
	.side-sub {
		display: flex;
		min-height: 38px;
		align-items: center;
		gap: 10px;
		border-radius: 12px;
		padding: 0.35rem 0.6rem;
		font-size: 12px;
		font-weight: 600;
		color: var(--text-secondary);
		transition: background-color 0.18s ease, color 0.18s ease;
	}
	.side-sub:hover { background: rgb(255 255 255 / 0.06); color: var(--text); }
	.side-dot { height: 6px; width: 6px; flex-shrink: 0; border-radius: 999px; background: #3b82f6; }
	.side-expand {
		display: flex;
		align-items: center;
		gap: 8px;
		border-radius: 12px;
		padding: 9px 10px;
		font-size: 12px;
		font-weight: 600;
		color: var(--text-secondary);
		transition: background-color 0.18s ease, color 0.18s ease;
	}
	.side-expand:hover { background: rgb(255 255 255 / 0.06); color: var(--text); }
	.expand-icon { display: inline-flex; transition: transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1); }
	.side-expand.expanded .expand-icon { transform: rotate(180deg); }
	.side-sub { animation: subscription-enter 220ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
	.side-empty { margin: 2px 8px 4px; padding: 10px 11px; border: 1px solid var(--border-strong); border-radius: 12px; background: var(--bg-elevated); }
	.side-empty p { color: var(--text-secondary); font-size: 11px; line-height: 1.45; }
	.side-empty a { display: inline-flex; margin-top: 7px; color: var(--text); font-size: 11px; font-weight: 700; }
	.side-empty a:hover { color: var(--accent); }
	.music-beta { margin-left: auto; border: 1px solid var(--border-strong); border-radius: 999px; padding: 2px 6px; color: var(--text-tertiary); font-size: 9px; font-weight: 800; letter-spacing: 0.04em; }
	@keyframes subscription-enter { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
	@media (prefers-reduced-motion: reduce) { .expand-icon, .side-sub { animation: none; transition: none; } }
</style>
