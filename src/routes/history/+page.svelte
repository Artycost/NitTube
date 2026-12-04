<script lang="ts">
	import { enhance } from '$app/forms';
	import VideoCard from '#lib/components/VideoCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ShortsShelf from '#lib/components/ShortsShelf.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { toasts } from '#lib/stores/toast.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const shorts = $derived(data.videos.filter((v) => v.isShort));
	const regular = $derived(data.videos.filter((v) => !v.isShort));
</script>

<svelte:head>
	<title>История — VueTube</title>
</svelte:head>

<div class="mx-auto max-w-[1800px] px-4 pt-4 pb-14 sm:px-6 fade-in">
	<div class="mb-6 flex flex-wrap items-center gap-3">
		<h1 class="font-display text-[22px] font-extrabold tracking-[-0.02em]">История</h1>
		{#if data.videos.length > 0 || data.channels.length > 0}
			<form
				method="post"
				action="?/clear"
				use:enhance={() => {
					return async ({ result, update }) => {
						if (result.type === 'success') toasts.success('История очищена');
						await update();
					};
				}}
				class="ml-auto"
			>
				<button type="submit" class="btn-secondary h-9 px-4 text-[12px]">
					<Icon name="trash" size={15} /> Очистить историю
				</button>
			</form>
		{/if}
	</div>

	{#if data.channels.length > 0}
		<section class="mb-7">
			<h2 class="mb-3 text-[13px] font-bold">Недавние каналы</h2>
			<div class="no-scrollbar flex gap-2 overflow-x-auto pb-1">
				{#each data.channels as channel (channel.id)}
					<a href="/channel/{channel.id}" class="flex shrink-0 items-center gap-2.5 rounded-full bg-(--bg-elevated) py-1.5 pr-4 pl-1.5 text-[13px] font-medium">
						<Avatar name={channel.name} image={channel.image} id={channel.id} size={28} />
						{channel.name}
					</a>
				{/each}
			</div>
		</section>
	{/if}

	{#if regular.length > 0}
		<div class="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
			{#each regular as video (video.id)}
				<VideoCard {video} watchedAt={video.watchedAt} />
			{/each}
		</div>
	{:else if shorts.length === 0}
		<EmptyState icon="history" title="История пуста" description="Вы еще не смотрели видео." />
	{/if}

	<ShortsShelf shorts={shorts} />
</div>
