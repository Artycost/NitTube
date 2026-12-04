<script lang="ts">
	import { colorFor, initials } from '#lib/utils/format';
	import Icon from './Icon.svelte';

	let {
		name,
		image,
		id,
		size = 36,
		square = false,
		openable = false,
		class: className = ''
	}: {
		name: string;
		image?: string | null;
		id?: string;
		size?: number;
		square?: boolean;
		openable?: boolean;
		class?: string;
	} = $props();

	const seed = $derived(id ?? name);
	let viewerOpen = $state(false);
	const shape = $derived(square ? 'rounded-[28%]' : 'rounded-full');

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') viewerOpen = false;
	}
</script>

<svelte:window onkeydown={onKeydown} />

{#if openable}
	<button
		type="button"
		class="inline-flex shrink-0 cursor-zoom-in items-center justify-center overflow-hidden border-0 bg-transparent p-0 select-none {shape} {className}"
		style="width:{size}px;height:{size}px;background:{image ? 'var(--bg-hover)' : colorFor(seed)};"
		aria-label="Увеличить аватар {name}"
		onclick={() => (viewerOpen = true)}
	>
		{#if image}
			<img src={image} alt="" class="h-full w-full object-cover" loading="lazy" />
		{:else}
			<span class="font-semibold text-white" style="font-size:{Math.max(10, size * 0.36)}px;letter-spacing:0.02em;">
				{initials(name)}
			</span>
		{/if}
	</button>
{:else}
	<span
		class="avatar-motion inline-flex shrink-0 items-center justify-center overflow-hidden select-none {shape} {className}"
		style="width:{size}px;height:{size}px;background:{image ? 'var(--bg-hover)' : colorFor(seed)};"
		aria-hidden="true"
	>
		{#if image}
			<img src={image} alt="" class="h-full w-full object-cover" loading="lazy" />
		{:else}
			<span class="font-semibold text-white" style="font-size:{Math.max(10, size * 0.36)}px;letter-spacing:0.02em;">
				{initials(name)}
			</span>
		{/if}
	</span>
{/if}

{#if viewerOpen}
	<div class="fixed inset-0 z-[100] flex items-center justify-center p-6">
		<button
			type="button"
			class="absolute inset-0 h-full w-full cursor-zoom-out border-0 bg-black/80 backdrop-blur-sm"
			aria-label="Закрыть аватар"
			onclick={() => (viewerOpen = false)}
		></button>

		<div
			class="relative z-10 {shape} overflow-hidden shadow-[0_30px_90px_-12px_rgba(0,0,0,0.9)] ring-2 ring-white/15"
			style="width:min(78vw,440px);height:min(78vw,440px);background:{image ? 'var(--bg-hover)' : colorFor(seed)};"
			role="img"
			aria-label="Аватар {name}"
		>
			{#if image}
				<img src={image} alt={name} class="h-full w-full object-cover" />
			{:else}
				<span class="grid h-full w-full place-items-center font-display text-[110px] font-extrabold text-white">
					{initials(name)}
				</span>
			{/if}
		</div>

		<button
			type="button"
			class="absolute top-5 right-5 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20"
			aria-label="Закрыть"
			onclick={() => (viewerOpen = false)}
		>
			<Icon name="x" size={20} />
		</button>
	</div>
{/if}
