<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { clickOutside } from '#lib/actions/clickOutside';
	import { themeStore } from '#lib/stores/theme.svelte';
	import Avatar from './Avatar.svelte';
	import StudioIcon from './StudioIcon.svelte';

	type StudioUser = {
		id: string;
		name: string;
		image: string | null;
	};

	let {
		user,
		active = 'overview',
		children
	}: {
		user: StudioUser;
		active?: string;
		children: Snippet;
	} = $props();

	let mobileOpen = $state(false);
	let collapsed = $state(false);
	let createMenu = $state(false);
	let userMenu = $state(false);

	const navItems = [
		{ id: 'overview', label: 'Главная', icon: 'home' as const, href: '/studio/analytics' },
		{ id: 'content', label: 'Контент', icon: 'video_library' as const, href: '/studio/analytics?tab=content' },
		{ id: 'analytics', label: 'Аналитика', icon: 'bar_chart' as const, href: '/studio/analytics?tab=reach' },
		{ id: 'comments', label: 'Отзывы', icon: 'comment' as const, href: '/studio/analytics?tab=comments' },
		{ id: 'subtitles', label: 'Субтитры', icon: 'subtitles' as const, href: '/studio/analytics?tab=subtitles' },
		{ id: 'copyright', label: 'Авторские права', icon: 'copyright' as const, href: '/studio/analytics?tab=copyright' },
		{ id: 'monetization', label: 'Монетизация', icon: 'monetization_on' as const, href: '/studio/analytics?tab=monetization' },
		{ id: 'customization', label: 'Настройка канала', icon: 'palette' as const, href: '/studio/analytics?tab=customization' },
		{ id: 'audio', label: 'Аудиотека', icon: 'library_music' as const, href: '/studio/analytics?tab=audio' },
		{ id: 'settings', label: 'Настройки', icon: 'settings' as const, href: '/settings' },
		{ id: 'feedback', label: 'Отправить отзыв', icon: 'feedback' as const, href: '/studio/analytics?tab=feedback' }
	];

	const extraItems = [
		{ id: 'stream', label: 'Трансляции', icon: 'sensors' as const, href: '/studio' }
	];

	$effect(() => {
		// Close transient UI on navigation.
		page.url.pathname;
		page.url.search;
		mobileOpen = false;
		createMenu = false;
		userMenu = false;
	});

	function toggleSidebar() {
		if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) {
			mobileOpen = !mobileOpen;
			return;
		}
		collapsed = !collapsed;
	}

	function toggleTheme() {
		themeStore.setTheme(themeStore.resolved === 'dark' ? 'light' : 'dark');
	}
</script>

<div class="studio-root" class:studio-collapsed={collapsed}>
	{#if mobileOpen}
		<button
			class="studio-scrim"
			onclick={() => (mobileOpen = false)}
			aria-label="Закрыть меню"
		></button>
	{/if}

	<aside class="studio-sidebar" class:studio-sidebar-open={mobileOpen}>
		<div class="studio-brand">
			<a href="/studio/analytics" class="studio-brand-link" aria-label="VueTube Studio">
				<span class="studio-brand-mark"><StudioIcon name="play_arrow" size={18} /></span>
				<span class="studio-brand-text">VueTube <b>Studio</b></span>
			</a>
			<button
				class="studio-icon-btn studio-sidebar-close"
				onclick={() => (mobileOpen = false)}
				aria-label="Закрыть меню"
			>
				<StudioIcon name="close" size={20} />
			</button>
		</div>

		<nav class="studio-nav" aria-label="Студия">
			{#each navItems as item (item.id)}
				<a
					href={item.href}
					class="studio-nav-item"
					class:studio-nav-active={active === item.id}
					title={collapsed ? item.label : undefined}
					onclick={() => (mobileOpen = false)}
				>
					<span class="studio-nav-icon"><StudioIcon name={item.icon} size={22} /></span>
					<span class="studio-nav-label">{item.label}</span>
				</a>
			{/each}
		</nav>

		<div class="studio-nav-divider"></div>

		<nav class="studio-nav" aria-label="Дополнительно">
			{#each extraItems as item (item.id)}
				<a
					href={item.href}
					class="studio-nav-item"
					class:studio-nav-active={active === item.id}
					title={collapsed ? item.label : undefined}
					onclick={() => (mobileOpen = false)}
				>
					<span class="studio-nav-icon"><StudioIcon name={item.icon} size={22} /></span>
					<span class="studio-nav-label">{item.label}</span>
				</a>
			{/each}
			<a href="/" class="studio-nav-item" title={collapsed ? 'На сайт' : undefined}>
				<span class="studio-nav-icon"><StudioIcon name="open_in_new" size={22} /></span>
				<span class="studio-nav-label">На сайт</span>
			</a>
		</nav>

		<div class="studio-sidebar-bottom">
			<form method="POST" action="/logout">
				<button type="submit" class="studio-nav-item studio-logout" title={collapsed ? 'Выйти' : undefined}>
					<span class="studio-nav-icon"><StudioIcon name="logout" size={22} /></span>
					<span class="studio-nav-label">Выйти</span>
				</button>
			</form>
		</div>
	</aside>

	<div class="studio-main">
		<header class="studio-topbar">
			<button class="studio-icon-btn studio-burger" onclick={toggleSidebar} aria-label="Меню">
				<StudioIcon name="menu" size={22} />
			</button>

			<a href="/studio/analytics" class="studio-topbar-brand" aria-label="VueTube Studio">
				<span class="studio-brand-mark"><StudioIcon name="play_arrow" size={16} /></span>
				<span>VueTube <b>Studio</b></span>
			</a>

			<form class="studio-search" action="/results" method="GET" role="search">
				<StudioIcon name="search" size={20} class="studio-search-icon" />
				<input name="q" placeholder="Поиск по Студии" aria-label="Поиск по Студии" autocomplete="off" />
			</form>

			<div class="studio-topbar-actions">
				<div class="studio-menu-wrap" use:clickOutside={() => (createMenu = false)}>
					<button
						class="studio-create-btn"
						onclick={() => {
							createMenu = !createMenu;
							userMenu = false;
						}}
						aria-expanded={createMenu}
					>
						<StudioIcon name="add" size={20} />
						<span>Создать</span>
					</button>

					{#if createMenu}
						<div class="studio-menu studio-create-menu">
							<a href="/upload" class="studio-menu-item" onclick={() => (createMenu = false)}>
								<StudioIcon name="video_call" size={20} />
								<span>Загрузить видео</span>
							</a>
							<a href="/studio" class="studio-menu-item" onclick={() => (createMenu = false)}>
								<StudioIcon name="sensors" size={20} />
								<span>Студия стримов</span>
							</a>
							<a href="/settings" class="studio-menu-item" onclick={() => (createMenu = false)}>
								<StudioIcon name="settings" size={20} />
								<span>Настройки</span>
							</a>
							<div class="studio-menu-divider"></div>
							<a href="/" class="studio-menu-item" onclick={() => (createMenu = false)}>
								<StudioIcon name="open_in_new" size={20} />
								<span>На сайт</span>
							</a>
						</div>
					{/if}
				</div>

				<a href="/help" class="studio-icon-btn" title="Справка" aria-label="Справка">
					<StudioIcon name="help_outline" size={22} />
				</a>
				<a href="/notifications" class="studio-icon-btn" title="Уведомления" aria-label="Уведомления">
					<StudioIcon name="notifications_none" size={22} />
				</a>
				<button
					class="studio-icon-btn"
					onclick={toggleTheme}
					title="Сменить тему"
					aria-label="Сменить тему"
				>
					<StudioIcon name={themeStore.resolved === 'dark' ? 'light_mode' : 'dark_mode'} size={21} />
				</button>

				<div class="studio-menu-wrap" use:clickOutside={() => (userMenu = false)}>
					<button
						class="studio-avatar-btn"
						onclick={() => {
							userMenu = !userMenu;
							createMenu = false;
						}}
						aria-label="Аккаунт"
						aria-expanded={userMenu}
					>
						<Avatar name={user.name} image={user.image} id={user.id} size={32} />
					</button>

					{#if userMenu}
						<div class="studio-menu studio-user-menu">
							<div class="studio-user-head">
								<Avatar name={user.name} image={user.image} id={user.id} size={40} />
								<div class="min-w-0">
									<p class="studio-user-name">{user.name}</p>
									<p class="studio-user-role">Канал</p>
								</div>
							</div>
							<div class="studio-menu-divider"></div>
							<a href="/channel/{user.id}" class="studio-menu-item" onclick={() => (userMenu = false)}>
								<StudioIcon name="account_circle" size={20} />
								<span>Мой канал</span>
							</a>
							<a href="/studio/analytics" class="studio-menu-item" onclick={() => (userMenu = false)}>
								<StudioIcon name="bar_chart" size={20} />
								<span>Студия</span>
							</a>
							<a href="/settings" class="studio-menu-item" onclick={() => (userMenu = false)}>
								<StudioIcon name="settings" size={20} />
								<span>Настройки</span>
							</a>
							<div class="studio-menu-divider"></div>
							<form method="POST" action="/logout">
								<button type="submit" class="studio-menu-item">
									<StudioIcon name="logout" size={20} />
									<span>Выйти</span>
								</button>
							</form>
						</div>
					{/if}
				</div>
			</div>
		</header>

		<main class="studio-content">
			{@render children()}
		</main>
	</div>
</div>

<style>
	.studio-root {
		display: flex;
		min-height: 100dvh;
		background: var(--bg);
		color: var(--text);
	}

	.studio-sidebar {
		position: sticky;
		top: 0;
		z-index: 50;
		display: flex;
		width: 240px;
		flex: 0 0 240px;
		height: 100dvh;
		flex-direction: column;
		border-right: 1px solid var(--border);
		background: var(--bg);
		transition: width 0.24s cubic-bezier(0.16, 1, 0.3, 1), flex-basis 0.24s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.studio-brand {
		display: flex;
		height: 56px;
		flex: 0 0 56px;
		align-items: center;
		gap: 10px;
		padding: 0 16px;
	}

	.studio-brand-link {
		display: flex;
		min-width: 0;
		align-items: center;
		gap: 10px;
		color: var(--text);
	}

	.studio-brand-mark {
		display: inline-flex;
		height: 30px;
		width: 30px;
		flex: 0 0 30px;
		align-items: center;
		justify-content: center;
		border-radius: 9px;
		background: var(--text);
		color: var(--bg);
	}

	.studio-brand-text {
		overflow: hidden;
		font-family: var(--font-display);
		font-size: 16px;
		font-weight: 800;
		letter-spacing: -0.03em;
		white-space: nowrap;
	}

	.studio-brand-text b {
		color: var(--text-secondary);
		font-weight: 600;
	}

	.studio-sidebar-close {
		display: none;
		margin-left: auto;
	}

	.studio-nav {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 8px 10px;
	}

	.studio-nav-item {
		display: flex;
		width: 100%;
		min-height: 40px;
		align-items: center;
		gap: 14px;
		border-radius: 10px;
		padding: 0 12px;
		color: var(--text-secondary);
		font-size: 13px;
		font-weight: 500;
		text-align: left;
		transition: background-color 0.16s ease, color 0.16s ease;
	}

	.studio-nav-item:hover {
		background: var(--bg-hover);
		color: var(--text);
	}

	.studio-nav-active,
	.studio-nav-active:hover {
		background: var(--bg-active);
		color: var(--text);
		font-weight: 700;
	}

	.studio-nav-icon {
		display: inline-flex;
		flex: 0 0 22px;
		align-items: center;
		justify-content: center;
		color: currentColor;
	}

	.studio-nav-label {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.studio-nav-divider {
		height: 1px;
		flex: 0 0 1px;
		margin: 8px 18px;
		background: var(--border-strong);
		opacity: 0.7;
	}

	.studio-sidebar-bottom {
		margin-top: auto;
		padding: 8px 10px 14px;
	}

	.studio-logout {
		color: var(--text-tertiary);
	}

	.studio-logout:hover {
		color: #f87171;
	}

	.studio-main {
		display: flex;
		min-width: 0;
		flex: 1;
		flex-direction: column;
		height: 100dvh;
		overflow: hidden;
	}

	.studio-topbar {
		display: flex;
		height: 56px;
		flex: 0 0 56px;
		align-items: center;
		gap: 12px;
		padding: 0 20px;
		background: var(--bg);
	}

	.studio-topbar-brand {
		display: none;
		align-items: center;
		gap: 8px;
		font-family: var(--font-display);
		font-size: 14px;
		font-weight: 800;
		letter-spacing: -0.03em;
		white-space: nowrap;
	}

	.studio-topbar-brand b {
		color: var(--text-secondary);
		font-weight: 600;
	}

	.studio-icon-btn {
		display: inline-flex;
		height: 38px;
		width: 38px;
		flex: 0 0 38px;
		align-items: center;
		justify-content: center;
		border-radius: 999px;
		color: var(--text-secondary);
		transition: background-color 0.16s ease, color 0.16s ease;
	}

	.studio-icon-btn:hover {
		background: var(--bg-hover);
		color: var(--text);
	}

	.studio-burger {
		margin-left: -6px;
	}

	.studio-search {
		display: flex;
		height: 40px;
		width: min(440px, 100%);
		align-items: center;
		gap: 10px;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		background: var(--bg-elevated);
		padding: 0 16px;
		color: var(--text-tertiary);
		transition: border-color 0.16s ease, background-color 0.16s ease;
	}

	.studio-search:focus-within {
		border-color: var(--text-tertiary);
		background: var(--bg-subtle);
	}

	.studio-search input {
		height: 100%;
		width: 100%;
		min-width: 0;
		background: transparent;
		color: var(--text);
		font-size: 13px;
		outline: none;
	}

	.studio-search input::placeholder {
		color: var(--text-tertiary);
	}

	.studio-topbar-actions {
		display: flex;
		align-items: center;
		gap: 2px;
		margin-left: auto;
	}

	.studio-menu-wrap {
		position: relative;
	}

	.studio-create-btn {
		display: inline-flex;
		height: 38px;
		align-items: center;
		gap: 8px;
		border-radius: 999px;
		background: var(--text);
		color: var(--bg);
		padding: 0 15px;
		font-size: 13px;
		font-weight: 700;
		white-space: nowrap;
		transition: opacity 0.16s ease, transform 0.16s ease;
	}

	.studio-create-btn:hover {
		opacity: 0.9;
	}

	.studio-create-btn:active {
		transform: scale(0.97);
	}

	.studio-avatar-btn {
		display: inline-flex;
		margin-left: 4px;
		border-radius: 999px;
	}

	.studio-menu {
		position: absolute;
		top: calc(100% + 8px);
		right: 0;
		z-index: 70;
		min-width: 220px;
		overflow: hidden;
		border: 1px solid var(--border);
		border-radius: 14px;
		background: var(--bg-elevated);
		padding: 6px;
		box-shadow: 0 16px 40px -16px rgb(0 0 0 / 0.7);
	}

	.studio-create-menu {
		width: 230px;
	}

	.studio-user-menu {
		width: 260px;
	}

	.studio-menu-item {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 12px;
		border-radius: 9px;
		padding: 9px 10px;
		color: var(--text);
		font-size: 13px;
		text-align: left;
		transition: background-color 0.14s ease;
	}

	.studio-menu-item:hover {
		background: var(--bg-hover);
	}

	.studio-menu-divider {
		height: 1px;
		margin: 5px 4px;
		background: var(--border-strong);
		opacity: 0.7;
	}

	.studio-user-head {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 8px;
	}

	.studio-user-name {
		overflow: hidden;
		font-size: 13px;
		font-weight: 700;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.studio-user-role {
		margin-top: 2px;
		font-size: 11px;
		color: var(--text-tertiary);
	}

	.studio-content {
		flex: 1;
		overflow-y: auto;
		padding: 26px 32px 72px;
	}

	.studio-scrim {
		position: fixed;
		inset: 0;
		z-index: 45;
		background: rgb(0 0 0 / 0.55);
		backdrop-filter: blur(2px);
	}

	.studio-collapsed .studio-sidebar {
		width: 76px;
		flex-basis: 76px;
	}

	.studio-collapsed .studio-brand {
		justify-content: center;
		padding: 0;
	}

	.studio-collapsed .studio-brand-text,
	.studio-collapsed .studio-nav-label {
		display: none;
	}

	.studio-collapsed .studio-nav-item {
		justify-content: center;
		padding: 0;
	}

	.studio-collapsed .studio-nav-divider {
		margin-inline: 14px;
	}

	@media (max-width: 1023px) {
		.studio-sidebar {
			width: 76px;
			flex-basis: 76px;
		}

		.studio-brand {
			justify-content: center;
			padding: 0;
		}

		.studio-brand-text,
		.studio-nav-label {
			display: none;
		}

		.studio-nav-item {
			justify-content: center;
			padding: 0;
		}

		.studio-nav-divider {
			margin-inline: 14px;
		}

		.studio-search {
			width: min(320px, 100%);
		}

		.studio-content {
			padding: 22px 22px 64px;
		}
	}

	@media (max-width: 767px) {
		.studio-sidebar {
			position: fixed;
			left: 0;
			top: 0;
			width: 260px;
			flex-basis: 260px;
			transform: translateX(-100%);
			transition: transform 0.24s cubic-bezier(0.16, 1, 0.3, 1);
			box-shadow: 20px 0 50px -24px rgb(0 0 0 / 0.8);
		}

		.studio-sidebar-open {
			transform: translateX(0);
		}

		.studio-sidebar-open .studio-brand-text,
		.studio-sidebar-open .studio-nav-label {
			display: inline;
		}

		.studio-sidebar-open .studio-brand {
			justify-content: flex-start;
			padding: 0 16px;
		}

		.studio-sidebar-open .studio-nav-item {
			justify-content: flex-start;
			padding: 0 12px;
		}

		.studio-sidebar-close {
			display: inline-flex;
		}

		.studio-main {
			height: 100dvh;
		}

		.studio-topbar {
			padding: 0 12px;
		}

		.studio-topbar-brand {
			display: inline-flex;
		}

		.studio-search {
			display: none;
		}

		.studio-create-btn {
			width: 38px;
			padding: 0;
			justify-content: center;
		}

		.studio-create-btn span {
			display: none;
		}

		.studio-topbar-actions {
			gap: 0;
		}

		.studio-topbar-actions > a.studio-icon-btn:nth-of-type(1),
		.studio-topbar-actions > a.studio-icon-btn:nth-of-type(2) {
			display: none;
		}

		.studio-content {
			padding: 18px 14px 48px;
		}
	}
</style>
