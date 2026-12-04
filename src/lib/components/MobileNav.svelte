<script lang="ts">
	import { page } from '$app/state';
	import Icon from './Icon.svelte';
	import Avatar from './Avatar.svelte';
	import ShortsLogo from './ShortsLogo.svelte';

	const user = $derived(page.data.user as { id: string; name: string; image?: string | null } | null | undefined);

	const items = $derived([
		{
			href: '/',
			label: 'Главная',
			icon: 'home' as const,
			active: page.url.pathname === '/'
		},
		{
			href: '/shorts',
			label: 'Shorts',
			icon: null,
			active: page.url.pathname.startsWith('/shorts')
		},
		{
			href: '/notifications',
			label: 'Входящие',
			icon: 'mail' as const,
			active: page.url.pathname.startsWith('/notifications')
		},
		{
			href: user ? `/channel/${user.id}` : '/login',
			label: user ? 'Профиль' : 'Войти',
			icon: user ? ('user' as const) : ('login' as const),
			active: Boolean(user && page.url.pathname.startsWith(`/channel/${user.id}`))
		}
	]);
</script>

<nav class="mobile-nav glass fixed inset-x-0 bottom-0 z-40 md:hidden" aria-label="Навигация">
	<div class="flex h-[62px] items-stretch justify-around px-1">
		{#each items.slice(0, 2) as item (item.href)}
			<a
				href={item.href}
				class="mobile-nav-item relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[10px] font-semibold {item.active ? 'mobile-nav-item-active' : ''}"
			>
				<span class="flex h-6 items-center justify-center">
					{#if item.icon}
						<Icon name={item.icon} size={22} filled={item.active} strokeWidth={item.active ? 2.4 : 2} />
					{:else}
						<span class="shorts-tab" class:active={item.active}><ShortsLogo size={19} /></span>
					{/if}
				</span>
				<span class="max-w-full truncate">{item.label}</span>
			</a>
		{/each}

		<a
			href={user ? '/upload' : '/login?redirect=/upload'}
			class="upload-tab"
			aria-label="Загрузить видео"
		>
			<span class="upload-tab-inner"><Icon name="plus" size={22} strokeWidth={3} /></span>
		</a>

		{#each items.slice(2) as item (item.href)}
			<a
				href={item.href}
				class="mobile-nav-item relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[10px] font-semibold {item.active ? 'mobile-nav-item-active' : ''}"
			>
				<span class="flex h-6 items-center justify-center">
					{#if item.label === 'Профиль' && user}
						<span class="profile-avatar" class:active={item.active}>
							<Avatar name={user.name} image={user.image} id={user.id} size={24} />
						</span>
					{:else if item.icon}
						<Icon name={item.icon} size={22} filled={item.active} strokeWidth={item.active ? 2.4 : 2} />
					{/if}
				</span>
				<span class="max-w-full truncate">{item.label}</span>
			</a>
		{/each}
	</div>
</nav>

<style>
	.mobile-nav {
		border-top: 1px solid var(--border-strong);
		padding-bottom: env(safe-area-inset-bottom);
		box-sizing: content-box;
	}

	.mobile-nav-item {
		color: var(--text-tertiary);
		transition: color 0.2s ease, transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.mobile-nav-item:active {
		transform: scale(0.94);
	}

	.mobile-nav-item-active {
		color: var(--text);
	}

	.mobile-nav-item-active::before {
		content: '';
		position: absolute;
		top: 0;
		left: 50%;
		width: 22px;
		height: 2px;
		border-radius: 0 0 3px 3px;
		background: var(--accent);
		transform: translateX(-50%);
	}

	.shorts-tab {
		display: inline-flex;
		opacity: 0.6;
		transition: opacity 0.2s ease;
	}

	.shorts-tab.active {
		opacity: 1;
	}

	.profile-avatar {
		display: inline-flex;
		border-radius: 999px;
		opacity: 0.65;
		transition: opacity 0.2s ease, box-shadow 0.2s ease;
	}

	.profile-avatar.active {
		opacity: 1;
		box-shadow: 0 0 0 2px var(--accent);
	}

	.upload-tab {
		display: flex;
		flex: 0 0 auto;
		align-items: center;
		justify-content: center;
		width: 58px;
		transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.upload-tab:active {
		transform: scale(0.92);
	}

	.upload-tab-inner {
		display: flex;
		height: 34px;
		width: 50px;
		align-items: center;
		justify-content: center;
		border-radius: 14px;
		background: var(--text);
		color: var(--bg);
		box-shadow: 0 6px 18px -8px rgb(0 0 0 / 0.55);
		transition: box-shadow 0.2s ease, transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.upload-tab:hover .upload-tab-inner {
		transform: translateY(-2px);
		box-shadow: 0 10px 24px -8px rgb(0 0 0 / 0.65);
	}
</style>
