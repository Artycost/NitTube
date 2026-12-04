<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { clamp } from '#lib/utils/format';
	import Icon from './Icon.svelte';
	import { miniPlayer } from '#lib/stores/miniPlayer.svelte';

	const visible = $derived(Boolean(miniPlayer.video) && !page.url.pathname.startsWith('/shorts'));

	let videoEl = $state<HTMLVideoElement>();
	let offset = $state({ x: 0, y: 0 });
	let dragging = false;
	let startX = 0;
	let startY = 0;
	let baseX = 0;
	let baseY = 0;

	$effect(() => {
		const video = miniPlayer.video;
		const el = videoEl;
		if (!video || !el) return;
		if (Math.abs(el.currentTime - video.time) > 0.4) el.currentTime = video.time;
		el.play().catch(() => {});
	});

	function onPointerDown(event: PointerEvent) {
		if ((event.target as HTMLElement).closest('button')) return;
		dragging = true;
		startX = event.clientX;
		startY = event.clientY;
		baseX = offset.x;
		baseY = offset.y;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}

	function onPointerMove(event: PointerEvent) {
		if (!dragging) return;
		const maxLeft = typeof window === 'undefined' ? 320 : window.innerWidth - 190;
		const maxUp = typeof window === 'undefined' ? 320 : window.innerHeight - 180;
		offset = {
			x: clamp(baseX + event.clientX - startX, -maxLeft, 0),
			y: clamp(baseY + event.clientY - startY, -maxUp, 0)
		};
	}

	function onPointerUp() {
		dragging = false;
	}

	function expand() {
		const video = miniPlayer.video;
		if (!video) return;
		miniPlayer.close();
		goto(`/shorts?v=${encodeURIComponent(video.id)}`);
	}

	function close() {
		videoEl?.pause();
		miniPlayer.close();
	}
</script>

{#if visible && miniPlayer.video}
	{@const mini = miniPlayer.video}
	<div
		class="mini-player fixed right-3 bottom-[74px] z-[80] h-auto w-[164px] touch-none overflow-hidden rounded-[14px] border border-white/15 bg-black shadow-[0_16px_45px_rgba(0,0,0,0.85)] md:bottom-5 md:right-5 md:w-[210px]"
		style="transform: translate3d({offset.x}px, {offset.y}px, 0)"
		onpointerdown={onPointerDown}
		onpointermove={onPointerMove}
		onpointerup={onPointerUp}
		onpointercancel={onPointerUp}
		role="group"
		aria-label="Мини-плеер"
	>
		<div class="relative aspect-video w-full">
			<video
				bind:this={videoEl}
				src={mini.src}
				poster={mini.poster ?? undefined}
				autoplay
				loop
				playsinline
				muted={mini.muted}
				class="h-full w-full object-cover"
				onclick={expand}
			></video>
			<div class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30"></div>
			<div class="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1">
				<span class="max-w-[100px] truncate text-[10px] font-semibold text-white drop-shadow">{mini.title}</span>
				<div class="flex items-center gap-0.5">
					<button class="mini-btn" onclick={expand} aria-label="Развернуть"><Icon name="miniplayer" size={13} /></button>
					<button class="mini-btn" onclick={close} aria-label="Закрыть"><Icon name="x" size={13} /></button>
				</div>
			</div>
		</div>
	</div>
{/if}

<style>
	.mini-player {
		will-change: transform;
		animation: mini-in 0.34s cubic-bezier(0.16, 1, 0.3, 1) both;
		cursor: grab;
	}
	.mini-player:active { cursor: grabbing; }
	.mini-btn {
		display: inline-flex;
		height: 22px;
		width: 22px;
		align-items: center;
		justify-content: center;
		border-radius: 7px;
		background: rgb(0 0 0 / 0.55);
		color: #fff;
		backdrop-filter: blur(8px);
		transition: background-color 0.16s ease, transform 0.16s ease;
	}
	.mini-btn:hover { background: rgb(255 255 255 / 0.2); transform: scale(1.08); }
	@keyframes mini-in {
		from { opacity: 0; transform: translate3d(0, 40px, 0) scale(0.75); }
		to { opacity: 1; }
	}
</style>
