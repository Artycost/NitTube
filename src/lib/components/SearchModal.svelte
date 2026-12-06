<script lang="ts">
	import { goto } from '$app/navigation';
	import { fade, scale } from 'svelte/transition';
	import { searchStore } from '#lib/stores/search.svelte';
	import Icon from './Icon.svelte';
	import Avatar from './Avatar.svelte';
	import VoiceSearchButton from './VoiceSearchButton.svelte';

	type VideoResult = { id: string; title: string; thumbnail: string | null; channel: string; views: number };
	type ChannelResult = { id: string; name: string; image: string | null };
	type Results = { videos: VideoResult[]; channels: ChannelResult[] };

	let query = $state('');
	let results = $state<Results>({ videos: [], channels: [] });
	let input = $state<HTMLInputElement>();
	let loading = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		if (!searchStore.open) return;
		const frame = requestAnimationFrame(() => input?.focus());
		return () => cancelAnimationFrame(frame);
	});

	$effect(() => {
		const q = query.trim();
		clearTimeout(timer);
		if (q.length < 2) {
			results = { videos: [], channels: [] };
			loading = false;
			return;
		}
		loading = true;
		timer = setTimeout(async () => {
			try {
				const response = await fetch(`/api/suggest?q=${encodeURIComponent(q)}`);
				if (response.ok) results = (await response.json()) as Results;
			} catch {
				results = { videos: [], channels: [] };
			} finally {
				loading = false;
			}
		}, 200);
		return () => clearTimeout(timer);
	});

	function close() {
		searchStore.hide();
	}

	function submit() {
		const q = query.trim();
		if (!q) return;
		close();
		void goto(`/results?q=${encodeURIComponent(q)}`);
	}
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key === 'Escape' && searchStore.open) close();
	}}
/>

{#if searchStore.open}
	<div
		class="fixed inset-0 z-[100] flex items-start justify-center bg-black/70 px-3 pt-[10vh] backdrop-blur-md"
		role="presentation"
		transition:fade={{ duration: 160 }}
		onclick={close}
	>
		<div
			class="search-modal w-full max-w-[620px] overflow-hidden rounded-[14px] border border-(--border) bg-(--bg-elevated) shadow-2xl md:rounded-[26px]"
			role="dialog"
			aria-modal="true"
			aria-label="Поиск"
			onclick={(event) => event.stopPropagation()}
			transition:scale={{ start: 0.96, duration: 220 }}
		>
			<form
				class="flex items-center gap-3 border-b border-(--border) px-4 py-3.5"
				onsubmit={(event) => {
					event.preventDefault();
					submit();
				}}
			>
				<span class="text-(--text-tertiary)"><Icon name="search" size={20} /></span>
				<input
					bind:this={input}
					bind:value={query}
					class="min-w-0 flex-1 bg-transparent text-[15px] text-(--text) outline-none placeholder:text-(--text-tertiary)"
					placeholder="Поиск видео и каналов"
					aria-label="Поиск"
					autocomplete="off"
				/>
				<VoiceSearchButton bind:value={query} />
				<button type="button" class="icon-btn !h-8 !w-8" onclick={close} aria-label="Закрыть">
					<Icon name="x" size={18} />
				</button>
			</form>

			<div class="max-h-[62vh] overflow-y-auto px-2 py-2">
				{#if query.trim().length < 2}
					<p class="px-3 py-8 text-center text-[13px] text-(--text-tertiary)">
						Введите название видео или канала
					</p>
				{:else if loading && results.videos.length === 0 && results.channels.length === 0}
					<p class="px-3 py-8 text-center text-[13px] text-(--text-tertiary)">Ищем…</p>
				{:else if results.videos.length === 0 && results.channels.length === 0}
					<p class="px-3 py-8 text-center text-[13px] text-(--text-tertiary)">Ничего не найдено</p>
				{:else}
					{#if results.channels.length > 0}
						<p class="px-3 pt-2 pb-1 text-[10px] font-bold tracking-wide text-(--text-tertiary) uppercase">Каналы</p>
						{#each results.channels as channel (channel.id)}
							<button class="menu-item w-full" onclick={() => { close(); void goto(`/channel/${channel.id}`); }}>
								<Avatar name={channel.name} image={channel.image} id={channel.id} size={30} />
								<span class="truncate text-[13px] font-medium">{channel.name}</span>
							</button>
						{/each}
					{/if}

					{#if results.videos.length > 0}
						<p class="px-3 pt-3 pb-1 text-[10px] font-bold tracking-wide text-(--text-tertiary) uppercase">Видео</p>
						{#each results.videos as video (video.id)}
							<button class="menu-item w-full" onclick={() => { close(); void goto(`/watch/${video.id}`); }}>
								{#if video.thumbnail}
									<img src={video.thumbnail} alt="" class="h-9 w-14 shrink-0 rounded-[7px] object-cover" />
								{:else}
									<span class="flex h-9 w-14 shrink-0 items-center justify-center rounded-[7px] bg-(--bg-subtle)"><Icon name="play" size={14} /></span>
								{/if}
								<span class="min-w-0 flex-1 text-left">
									<span class="block truncate text-[13px] font-medium">{video.title}</span>
									<span class="block truncate text-[11px] text-(--text-tertiary)">{video.channel}</span>
								</span>
							</button>
						{/each}
					{/if}
				{/if}
			</div>

			{#if query.trim().length >= 2}
				<button
					class="flex w-full items-center justify-center gap-2 border-t border-(--border) py-3.5 text-[13px] font-semibold text-(--accent) transition hover:bg-(--bg-hover)"
					onclick={submit}
				>
					Показать все результаты <Icon name="arrowLeft" size={15} class="rotate-180" />
				</button>
			{/if}
		</div>
	</div>
{/if}
