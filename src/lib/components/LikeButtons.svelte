<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { toasts } from '#lib/stores/toast.svelte';
	import { formatCompact } from '#lib/utils/format';
	import Icon from './Icon.svelte';

	let {
		videoId,
		likes: initialLikes,
		dislikes: initialDislikes,
		reaction: initialReaction
	}: {
		videoId: string;
		likes: number;
		dislikes: number;
		reaction: number;
	} = $props();

	let likes = $state(initialLikes);
	let dislikes = $state(initialDislikes);
	let reaction = $state(initialReaction);
	let loading = $state(false);
	let likePulse = $state(false);
	let likePulseTimer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		likes = initialLikes;
		dislikes = initialDislikes;
		reaction = initialReaction;
	});

	async function react(type: 1 | -1) {
		if (!page.data.user) {
			goto(`/login?redirect=${encodeURIComponent(page.url.pathname)}`);
			return;
		}
		if (loading) return;
		loading = true;

		const next = reaction === type ? 0 : type;
		const previous = { likes, dislikes, reaction };

		if (reaction === 1) likes = Math.max(0, likes - 1);
		if (reaction === -1) dislikes = Math.max(0, dislikes - 1);
		if (next === 1) likes += 1;
		if (next === -1) dislikes += 1;
		reaction = next;
		if (next === 1) {
			likePulse = true;
			clearTimeout(likePulseTimer);
			likePulseTimer = setTimeout(() => (likePulse = false), 560);
		}

		try {
			const response = await fetch(`/api/videos/${videoId}/reaction`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ type: next })
			});
			if (!response.ok) throw new Error('request failed');
			const data = (await response.json()) as { likes: number; dislikes: number; reaction: number };
			likes = data.likes;
			dislikes = data.dislikes;
			reaction = data.reaction;
		} catch {
			likes = previous.likes;
			dislikes = previous.dislikes;
			reaction = previous.reaction;
			toasts.error('Не удалось поставить оценку');
		} finally {
			loading = false;
		}
	}
</script>

<div class="flex h-9 items-center overflow-hidden rounded-full bg-(--bg-hover)">
	<button
		class="reaction-button flex h-full items-center gap-2 px-3.5 text-[13px] font-semibold transition hover:bg-(--bg-active)"
		class:text-(--accent)={reaction === 1}
		onclick={() => react(1)}
		aria-label="Нравится"
		aria-pressed={reaction === 1}
	>
		<span class="reaction-icon" class:like-pulse={likePulse}><Icon name="thumbUp" size={18} filled={reaction === 1} /></span>
		<span class="tabular-nums">{formatCompact(likes)}</span>
	</button>
	<div class="h-5 w-px bg-(--border-strong)"></div>
	<button
		class="flex h-full items-center justify-center px-3 text-(--text) transition hover:bg-(--bg-active)"
		class:text-(--accent)={reaction === -1}
		onclick={() => react(-1)}
		aria-label="Не нравится"
		aria-pressed={reaction === -1}
	>
		<Icon name="thumbDown" size={18} filled={reaction === -1} />
	</button>
</div>

<style>
	.reaction-icon { display: inline-flex; transform-origin: 50% 70%; }
	.reaction-icon.like-pulse { animation: like-pulse 520ms cubic-bezier(0.2, 0.9, 0.3, 1.3); }
	@keyframes like-pulse { 0% { transform: scale(1); } 38% { transform: scale(1.42) rotate(-8deg); } 68% { transform: scale(0.88) rotate(4deg); } 100% { transform: scale(1); } }
	@media (prefers-reduced-motion: reduce) { .reaction-icon.like-pulse { animation: none; } }
</style>
