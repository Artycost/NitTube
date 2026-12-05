<script lang="ts">
	import './layout.css';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Header from '#lib/components/Header.svelte';
	import Sidebar from '#lib/components/Sidebar.svelte';
	import MobileNav from '#lib/components/MobileNav.svelte';
	import MiniPlayer from '#lib/components/MiniPlayer.svelte';
	import SearchModal from '#lib/components/SearchModal.svelte';
	import Toasts from '#lib/components/Toasts.svelte';
	import MobileAccountMenu from '#lib/components/account/MobileAccountMenu.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { settingsStore } from '#lib/stores/settings.svelte';
	import { themeStore } from '#lib/stores/theme.svelte';
	import { deviceStore } from '#lib/stores/device.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const bare = $derived(
		page.url.pathname === '/login' ||
			page.url.pathname === '/register' ||
			page.url.pathname === '/studio' ||
			page.url.pathname.startsWith('/studio/') ||
			page.url.pathname.startsWith('/help')
	);
	const watchPage = $derived(page.url.pathname.startsWith('/watch/'));
	const shortsPage = $derived(page.url.pathname.startsWith('/shorts'));
	const notificationsPage = $derived(page.url.pathname.startsWith('/notifications'));
	const channelPage = $derived(page.url.pathname.startsWith('/channel/'));
	const authPage = $derived(
		page.url.pathname === '/login' || page.url.pathname === '/register'
	);
	const pageKey = $derived(
		page.url.pathname.startsWith('/studio/')
			? page.url.pathname
			: page.url.pathname + page.url.search
	);
	let themeSynced = false;

	onMount(() => {
		deviceStore.init();
		return () => deviceStore.destroy();
	});

	$effect(() => {
		const settings = data.settings;
		if (settings) settingsStore.sync(settings);
	});

	$effect(() => {
		const theme = data.settings?.theme;
		if (theme && !themeSynced) {
			themeStore.sync(theme);
			themeSynced = true;
		}
	});

	function finishPageEnter(event: AnimationEvent) {
		if (event.target === event.currentTarget && event.animationName === 'page-enter') {
			(event.currentTarget as HTMLElement).classList.remove('page-enter');
		}
	}
</script>

<svelte:head>
	<link rel="icon" href="/favicon.svg" />
</svelte:head>

<div class="min-h-dvh bg-(--bg) text-(--text)">
	{#if bare}
		{#key pageKey}
			<div class:page-enter={!authPage} data-page-root onanimationend={finishPageEnter}>
				{@render children()}
			</div>
		{/key}
	{:else}
		<Header
			user={data.user}
			isAdmin={data.isAdmin}
			notifications={data.notifications}
			notificationsUnread={data.notificationsUnread}
			forceDrawer={watchPage}
			hiddenOnMobile={shortsPage || notificationsPage || channelPage}
		/>
		{#if data.ban?.banned}
			<div class="flex flex-wrap items-center justify-center gap-2 bg-(--bg-elevated) px-4 py-2 text-center text-[12px] font-semibold text-(--text)" role="alert">
				<Icon name="lock" size={15} />
				Загрузка видео заблокирована ещё {data.ban.daysLeft} дн. · {data.ban.reason}
			</div>
		{/if}
		<div class="flex">
			<Sidebar user={data.user} subscriptions={data.subscriptions} desktopHidden={watchPage} />
			<main class="min-h-[calc(100dvh-3.5rem)] min-w-0 flex-1 {shortsPage ? '' : 'pb-[62px] md:pb-0'}">
				{#key pageKey}
					<div class:page-enter={!channelPage} data-page-root onanimationend={finishPageEnter}>
						{@render children()}
					</div>
				{/key}
			</main>
		</div>
	{/if}

	{#if !bare}
		<MobileNav />
	{/if}

	<SearchModal />
	<MiniPlayer />
	<Toasts />
	<MobileAccountMenu />
</div>
