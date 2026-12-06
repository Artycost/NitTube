<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { toasts } from '#lib/stores/toast.svelte';
	import { formatCompact } from '#lib/utils/format';
	import Icon from './Icon.svelte';

	let {
		channelId,
		subscribed: initialSubscribed,
		count: initialCount,
		showCount = true,
		onchange
	}: {
		channelId: string;
		subscribed: boolean;
		count: number;
		showCount?: boolean;
		onchange?: (subscribed: boolean, count: number) => void;
	} = $props();

	let subscribed = $state(initialSubscribed);
	let count = $state(initialCount);
	let loading = $state(false);
	let subscribePulse = $state(false);
	let subscribePulseTimer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		subscribed = initialSubscribed;
		count = initialCount;
	});

	async function toggle() {
		if (!page.data.user) {
			goto(`/login?redirect=${encodeURIComponent(page.url.pathname)}`);
			return;
		}

		if (loading) return;
		loading = true;

		const next = !subscribed;
		subscribed = next;
		count = Math.max(0, count + (next ? 1 : -1));
		subscribePulse = true;
		clearTimeout(subscribePulseTimer);
		subscribePulseTimer = setTimeout(() => (subscribePulse = false), 560);

		try {
			const response = await fetch(`/api/channels/${channelId}/subscribe`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ subscribed: next })
			});

			if (!response.ok) throw new Error('request failed');

			const data = (await response.json()) as { subscribed: boolean; count: number };
			subscribed = data.subscribed;
			count = data.count;
			onchange?.(subscribed, count);
			toasts.success(subscribed ? 'Вы подписались на канал' : 'Вы отписались от канала');
		} catch {
			subscribed = !next;
			count = Math.max(0, count + (next ? -1 : 1));
			toasts.error('Не удалось изменить подписку');
		} finally {
			loading = false;
		}
	}
</script>

<button
	class="subscribe-button {subscribed ? 'btn-secondary' : 'btn-primary'} h-9 gap-2 px-4 text-[13px]"
	class:subscribe-pulse={subscribePulse}
	onclick={toggle}
	disabled={loading}
	aria-pressed={subscribed}
>
	<Icon name={subscribed ? 'check' : 'plus'} size={16} strokeWidth={2.3} />
	<span>{subscribed ? 'Вы подписаны' : 'Подписаться'}</span>
	{#if showCount && count > 0}
		<span class="text-xs font-medium opacity-70">{formatCompact(count)}</span>
	{/if}
</button>

<style>
	.subscribe-button { transition: transform 180ms cubic-bezier(0.2, 0.9, 0.3, 1.2), background-color 180ms ease, color 180ms ease; }
	.subscribe-button:active { transform: scale(0.96); }
	.subscribe-button.subscribe-pulse { animation: subscribe-pulse 500ms cubic-bezier(0.2, 0.9, 0.3, 1.2); }
	@keyframes subscribe-pulse { 0% { transform: scale(1); } 42% { transform: scale(1.07); } 75% { transform: scale(0.98); } 100% { transform: scale(1); } }
	@media (prefers-reduced-motion: reduce) { .subscribe-button { transition: none; } .subscribe-button.subscribe-pulse { animation: none; } }
</style>
