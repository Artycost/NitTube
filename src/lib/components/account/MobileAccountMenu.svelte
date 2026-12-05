<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { cubicOut } from 'svelte/easing';
	import { fade, fly } from 'svelte/transition';
	import Avatar from '#lib/components/Avatar.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { toasts } from '#lib/stores/toast.svelte';
	import { themeStore } from '#lib/stores/theme.svelte';
	import { accountMenu } from '#lib/stores/account-menu.svelte';
	import { getOfflineCount } from '#lib/offline';
	import BalancePanel from './BalancePanel.svelte';
	import ActivityPanel from './ActivityPanel.svelte';
	import OfflinePanel from './OfflinePanel.svelte';
	import QrPanel from './QrPanel.svelte';
	import AccountSettings from './AccountSettings.svelte';
	import { SETTINGS_GROUP_TITLES, type SettingsGroupId } from './settings-groups';
	import type { HubOverview, HubSettings } from './types';

	type View = 'root' | 'balance' | 'activity' | 'offline' | 'qr' | 'settings';

	let view = $state<View>('root');
	let settingsGroup = $state<SettingsGroupId | null>(null);
	let overview = $state<HubOverview | null>(null);
	let loading = $state(false);
	let error = $state('');
	let offlineCount = $state(0);
	let requested = false;

	const user = $derived(
		page.data.user as { id: string; name: string; image?: string | null; email?: string } | null | undefined
	);
	const profile = $derived(overview?.profile ?? null);
	const displayName = $derived(profile?.name ?? user?.name ?? '');
	const displayImage = $derived(profile?.image ?? user?.image ?? null);
	const handle = $derived(
		profile?.username ? `@${profile.username}` : (profile?.email ?? user?.email ?? '')
	);

	const title = $derived(
		view === 'root'
			? 'Меню'
			: view === 'settings'
				? settingsGroup
					? SETTINGS_GROUP_TITLES[settingsGroup]
					: 'Настройки и конфиденциальность'
				: view === 'balance'
					? 'Баланс'
					: view === 'activity'
						? 'Центр активности'
						: view === 'offline'
							? 'Видео офлайн'
							: 'Ваш QR-код'
	);

	$effect(() => {
		if (!accountMenu.isOpen) return;
		offlineCount = getOfflineCount();
		const previous = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		if (!requested) {
			requested = true;
			void loadOverview();
		}
		return () => {
			document.body.style.overflow = previous;
		};
	});

	async function loadOverview() {
		if (loading) return;
		loading = true;
		error = '';
		try {
			const response = await fetch('/api/account/overview');
			if (!response.ok) throw new Error('request failed');
			overview = (await response.json()) as HubOverview;
			offlineCount = getOfflineCount();
		} catch {
			error = 'Не удалось загрузить меню аккаунта';
			toasts.error('Не удалось загрузить меню аккаунта');
		} finally {
			loading = false;
		}
	}

	function close() {
		view = 'root';
		settingsGroup = null;
		accountMenu.close();
	}

	function back() {
		if (view === 'settings' && settingsGroup) {
			settingsGroup = null;
			return;
		}
		if (view !== 'root') {
			view = 'root';
			return;
		}
		close();
	}

	function go(href: string) {
		close();
		void goto(href);
	}

	function openView(next: View) {
		view = next;
	}

	function openSettingsGroup(group: SettingsGroupId) {
		view = 'settings';
		settingsGroup = group;
	}

	async function updateSetting<K extends keyof HubSettings>(key: K, value: HubSettings[K]) {
		if (!overview) return;
		const previous = overview.settings[key];
		overview.settings = { ...overview.settings, [key]: value };
		if (key === 'theme') themeStore.setTheme(value as HubSettings['theme']);

		try {
			const response = await fetch('/api/account/settings', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ [key]: value })
			});
			if (!response.ok) throw new Error('request failed');
			const data = (await response.json()) as { settings: HubSettings };
			overview.settings = data.settings;
		} catch {
			overview.settings = { ...overview.settings, [key]: previous };
			if (key === 'theme') themeStore.setTheme(previous as HubSettings['theme']);
			toasts.error('Не удалось сохранить настройку');
		}
	}

	async function unblock(id: string) {
		if (!overview) return;
		const previous = overview.blocked;
		overview.blocked = previous.filter((item) => item.id !== id);
		try {
			const response = await fetch('/api/account/unblock', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id })
			});
			if (!response.ok) throw new Error('request failed');
			toasts.success('Аккаунт разблокирован');
		} catch {
			overview.blocked = previous;
			toasts.error('Не удалось разблокировать аккаунт');
		}
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !accountMenu.isOpen) return;
		if (view !== 'root' || settingsGroup) back();
		else close();
	}
</script>

<svelte:window onkeydown={onKeydown} />

{#if accountMenu.isOpen}
	<div class="fixed inset-0 z-[90] md:hidden">
		<button
			type="button"
			class="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
			aria-label="Закрыть меню"
			onclick={close}
			transition:fade={{ duration: 180 }}
		></button>

		<aside
			class="absolute top-0 right-0 flex h-dvh w-[min(94vw,430px)] flex-col border-l border-(--border-strong) bg-(--bg) shadow-[0_0_80px_rgba(0,0,0,0.55)]"
			transition:fly={{ x: 430, duration: 280, easing: cubicOut }}
		>
			<header class="flex h-14 shrink-0 items-center gap-1.5 border-b border-(--border) px-2.5">
				{#if view === 'root'}
					<div class="min-w-0 flex-1 pl-2">
						<p class="text-[10px] font-bold tracking-[0.14em] text-(--text-tertiary) uppercase">VueTube</p>
						<h2 class="font-display truncate text-[17px] leading-tight font-extrabold tracking-[-0.02em]">
							Меню
						</h2>
					</div>
				{:else}
					<button
						type="button"
						class="icon-btn !h-9 !w-9"
						onclick={back}
						aria-label="Назад"
					>
						<Icon name="arrowLeft" size={19} />
					</button>
					<h2 class="font-display min-w-0 flex-1 truncate text-[15px] font-extrabold tracking-[-0.02em]">
						{title}
					</h2>
				{/if}
				<button type="button" class="icon-btn !h-9 !w-9" onclick={close} aria-label="Закрыть меню">
					<Icon name="x" size={19} />
				</button>
			</header>

			<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
				{#if !user}
					<div class="flex flex-col items-center px-6 py-16 text-center">
						<div class="flex h-14 w-14 items-center justify-center rounded-[20px] bg-(--bg-subtle)">
							<Icon name="user" size={26} />
						</div>
						<h3 class="font-display mt-5 text-[19px] font-extrabold">Войдите в аккаунт</h3>
						<p class="mt-2 max-w-[260px] text-[13px] leading-relaxed text-(--text-secondary)">
							Чтобы открыть баланс, офлайн-видео, QR-код и настройки, войдите в свой профиль.
						</p>
						<button type="button" class="btn-primary mt-6 h-11 px-6" onclick={() => go('/login')}>
							<Icon name="login" size={17} />
							Войти
						</button>
					</div>
				{:else if loading && !overview}
					<div class="flex h-64 flex-col items-center justify-center gap-3 text-(--text-secondary)">
						<Icon name="loader" size={24} class="animate-spin" />
						<p class="text-[13px]">Загружаем аккаунт…</p>
					</div>
				{:else if error && !overview}
					<div class="flex flex-col items-center px-6 py-16 text-center">
						<p class="text-[13px] text-(--text-secondary)">{error}</p>
						<button type="button" class="btn-secondary mt-4 h-10 px-4" onclick={loadOverview}>
							Повторить
						</button>
					</div>
				{:else if view === 'root'}
					<div class="space-y-5 p-4 pb-8">
						<button
							type="button"
							class="flex w-full items-center gap-3 rounded-[18px] border border-(--border) bg-(--bg-elevated) p-3.5 text-left transition active:scale-[0.99]"
							onclick={() => go(`/channel/${user.id}`)}
						>
							<Avatar name={displayName} image={displayImage} id={user.id} size={48} />
							<span class="min-w-0 flex-1">
								<span class="block truncate text-[15px] font-bold">{displayName}</span>
								<span class="mt-0.5 block truncate text-[12px] text-(--text-secondary)">{handle}</span>
							</span>
							<Icon name="chevronRight" size={18} class="text-(--text-tertiary)" />
						</button>

						<div class="grid grid-cols-2 gap-2.5">
							<button
								type="button"
								class="balance-tile balance-tile-main"
								onclick={() => openView('balance')}
							>
								<span class="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.08em] uppercase opacity-70">
									<Icon name="wallet" size={14} />
									Баланс
								</span>
								<strong class="mt-2 block font-display text-[25px] leading-none font-extrabold tracking-[-0.04em]">
									0 ₽
								</strong>
								<span class="mt-2 block text-[10.5px] font-semibold opacity-65">Доступно к выводу</span>
							</button>

							<button
								type="button"
								class="balance-tile border border-(--border) bg-(--bg-elevated)"
								onclick={() => openView('balance')}
							>
								<span class="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.08em] text-(--text-tertiary) uppercase">
									Монетизация
								</span>
								<strong class="mt-2 block text-[15px] leading-tight font-extrabold text-red-500">
									Недоступно
								</strong>
								<span class="mt-2 block text-[10.5px] font-medium text-(--text-tertiary)">
									Не подключена
								</span>
							</button>
						</div>

						<div class="grid grid-cols-2 gap-2.5">
							<button type="button" class="quick-tile" onclick={() => openView('activity')}>
								<span class="quick-icon"><Icon name="history" size={19} /></span>
								<span class="mt-3 block text-left text-[13px] leading-tight font-bold">Центр активности</span>
								<span class="mt-1 block text-left text-[10.5px] leading-snug text-(--text-tertiary)">
									История и статистика
								</span>
							</button>
							<button type="button" class="quick-tile" onclick={() => openView('offline')}>
								<span class="quick-icon"><Icon name="download" size={19} /></span>
								<span class="mt-3 block text-left text-[13px] leading-tight font-bold">Видео офлайн</span>
								<span class="mt-1 block text-left text-[10.5px] leading-snug text-(--text-tertiary)">
									{offlineCount} из {overview?.offlineLimit ?? 200} видео
								</span>
							</button>
						</div>

						<div class="space-y-2">
							<p class="px-1 text-[10.5px] font-bold tracking-[0.13em] text-(--text-tertiary) uppercase">
								Аккаунт
							</p>

							<button type="button" class="menu-row" onclick={() => openView('qr')}>
								<span class="menu-row-icon"><Icon name="qr" size={19} /></span>
								<span class="min-w-0 flex-1">
									<span class="block text-[13.5px] font-bold">Ваш QR-код</span>
									<span class="mt-0.5 block truncate text-[11px] text-(--text-tertiary)">
										Код аккаунта и сканер других людей
									</span>
								</span>
								<Icon name="chevronRight" size={17} class="text-(--text-tertiary)" />
							</button>

							<button type="button" class="menu-row" onclick={() => go('/studio')}>
								<span class="menu-row-icon"><Icon name="chart" size={19} /></span>
								<span class="min-w-0 flex-1">
									<span class="block text-[13.5px] font-bold">Studio</span>
									<span class="mt-0.5 block truncate text-[11px] text-(--text-tertiary)">
										Аналитика, контент и доход
									</span>
								</span>
								<Icon name="chevronRight" size={17} class="text-(--text-tertiary)" />
							</button>

							<button type="button" class="menu-row" onclick={() => openView('settings')}>
								<span class="menu-row-icon"><Icon name="settings" size={19} /></span>
								<span class="min-w-0 flex-1">
									<span class="block text-[13.5px] font-bold">Настройки и конфиденциальность</span>
									<span class="mt-0.5 block truncate text-[11px] text-(--text-tertiary)">
										Приватность, уведомления и аккаунт
									</span>
								</span>
								<Icon name="chevronRight" size={17} class="text-(--text-tertiary)" />
							</button>
						</div>

						<form method="POST" action="/logout" onsubmit={close}>
							<button type="submit" class="logout-row">
								<Icon name="logout" size={17} />
								Выйти из аккаунта
							</button>
						</form>

						<p class="pt-1 text-center text-[10.5px] text-(--text-tertiary)">
							VueTube · мобильное меню
						</p>
					</div>
				{:else if view === 'balance'}
					<BalancePanel monetization={overview?.monetization ?? null} onOpenHelp={() => go('/help/monetization')} />
				{:else if view === 'activity'}
					<ActivityPanel
						activity={overview?.activity ?? { videos: [], channels: [], visitors: [] }}
						showHistory={overview?.settings.showHistory ?? true}
						onNavigate={go}
						onOpenAll={() => openSettingsGroup('activity')}
					/>
				{:else if view === 'offline'}
					<OfflinePanel
						limit={overview?.offlineLimit ?? 200}
						onCountChange={(count) => (offlineCount = count)}
					/>
				{:else if view === 'qr'}
					<QrPanel
						profile={profile ?? {
							id: user.id,
							name: user.name,
							username: '',
							email: user.email ?? '',
							bio: '',
							image: user.image ?? '',
							banner: '',
							verified: false
						}}
						onNavigate={go}
					/>
				{:else if view === 'settings' && overview}
					<AccountSettings
						profile={overview.profile}
						settings={overview.settings}
						blocked={overview.blocked}
						activity={overview.activity}
						publications={overview.publications}
						sessionCount={overview.sessionCount}
						group={settingsGroup}
						offlineCount={offlineCount}
						onGroup={(group) => (settingsGroup = group)}
						onUpdate={updateSetting}
						onUnblock={unblock}
						onOpenOffline={() => openView('offline')}
						onOpenQr={() => openView('qr')}
						onNavigate={go}
						onOfflineCount={(count) => (offlineCount = count)}
					/>
				{/if}
			</div>
		</aside>
	</div>
{/if}

<style>
	.balance-tile {
		display: flex;
		min-height: 118px;
		flex-direction: column;
		align-items: flex-start;
		justify-content: space-between;
		border-radius: 18px;
		padding: 14px;
		text-align: left;
		transition:
			transform 0.18s cubic-bezier(0.16, 1, 0.3, 1),
			background-color 0.18s ease;
	}

	.balance-tile:active {
		transform: scale(0.975);
	}

	.balance-tile-main {
		background: var(--text);
		color: var(--bg);
	}

	.quick-tile {
		display: flex;
		min-height: 116px;
		flex-direction: column;
		align-items: flex-start;
		border: 1px solid var(--border);
		border-radius: 18px;
		background: var(--bg-elevated);
		padding: 14px;
		transition:
			transform 0.18s cubic-bezier(0.16, 1, 0.3, 1),
			background-color 0.18s ease;
	}

	.quick-tile:active {
		background: var(--bg-hover);
		transform: scale(0.975);
	}

	.quick-icon {
		display: grid;
		width: 36px;
		height: 36px;
		place-items: center;
		border-radius: 12px;
		background: var(--bg-subtle);
		color: var(--text);
	}

	.menu-row {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 12px;
		border: 1px solid var(--border);
		border-radius: 16px;
		background: var(--bg-elevated);
		padding: 11px 12px;
		text-align: left;
		transition:
			background-color 0.16s ease,
			transform 0.16s ease;
	}

	.menu-row:hover {
		background: var(--bg-hover);
	}

	.menu-row:active {
		transform: scale(0.99);
	}

	.menu-row-icon {
		display: grid;
		width: 38px;
		height: 38px;
		flex-shrink: 0;
		place-items: center;
		border-radius: 12px;
		background: var(--bg-subtle);
	}

	.logout-row {
		display: flex;
		width: 100%;
		align-items: center;
		justify-content: center;
		gap: 8px;
		border-radius: 14px;
		padding: 12px;
		font-size: 12px;
		font-weight: 700;
		color: var(--text-secondary);
		transition:
			background-color 0.16s ease,
			color 0.16s ease;
	}

	.logout-row:hover {
		background: var(--bg-subtle);
		color: var(--text);
	}
</style>
