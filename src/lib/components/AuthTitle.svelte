<script lang="ts">
	import { onMount } from 'svelte';
	import { deviceStore } from '#lib/stores/device.svelte';

	let { text }: { text: string } = $props();

	const GLYPHS = '#@$%&*+=?<>/|~^0123456789';
	// Название страницы не меняется без перемонтирования, поэтому фиксируем его один раз.
	// svelte-ignore state_referenced_locally
	const finalChars = Array.from(text);
	const initialChars = finalChars.map((char, index) =>
		char === ' ' ? ' ' : GLYPHS[(index * 7 + 3) % GLYPHS.length]
	);

	let display = $state<string[]>(initialChars);
	let settled = $state<boolean[]>(finalChars.map(() => false));
	let done = $state(false);
	let started = false;
	let cancelled = false;
	let tickTimer: number | null = null;

	function glyph() {
		return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
	}

	function finish() {
		if (done) return;
		done = true;
		if (tickTimer !== null) {
			window.clearTimeout(tickTimer);
			tickTimer = null;
		}
	}

	function start() {
		if (started || cancelled) return;
		started = true;

		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			finish();
			return;
		}

		const mobile = deviceStore.type === 'mobile';
		const tablet = deviceStore.type === 'tablet';
		const interval = mobile ? 58 : tablet ? 52 : 44;
		const settleWindow = mobile ? 1400 : tablet ? 1220 : 1060;
		const base = performance.now() + 120;

		// Каждый символ «защёлкивается» в случайный момент — получается волна расшифровки,
		// а не просто печать слева направо.
		const settleAt = finalChars.map((char, index) => {
			if (char === ' ') return base;
			if (index === 0) return base + 220;
			return base + 260 + Math.random() * settleWindow;
		});

		const tick = () => {
			if (cancelled) return;

			const now = performance.now();
			const nextDisplay = display.slice();
			const nextSettled = settled.slice();
			let allSettled = true;

			for (let index = 0; index < finalChars.length; index++) {
				if (finalChars[index] === ' ') {
					nextDisplay[index] = ' ';
					nextSettled[index] = true;
					continue;
				}

				if (now >= settleAt[index]) {
					nextDisplay[index] = finalChars[index];
					nextSettled[index] = true;
				} else {
					nextDisplay[index] = glyph();
					nextSettled[index] = false;
					allSettled = false;
				}
			}

			display = nextDisplay;
			settled = nextSettled;

			if (allSettled) {
				finish();
				return;
			}

			tickTimer = window.setTimeout(tick, interval);
		};

		tickTimer = window.setTimeout(tick, 0);
	}

	onMount(() => {
		deviceStore.init();

		const root = document.documentElement;
		const delay = root.classList.contains('auth-intro') ? 420 : 110;
		const fontLoad = document.fonts?.load('700 28px "Unbounded"', text) ?? Promise.resolve([]);
		const fontsReady = document.fonts?.ready ?? Promise.resolve();
		let kickoff: number | null = null;

		Promise.allSettled([fontLoad, fontsReady]).then(() => {
			if (cancelled) return;
			kickoff = window.setTimeout(() => {
				if (!cancelled) start();
			}, delay);
		});

		// Если шрифты почему-то не ответили, эффект всё равно запускается.
		const fallback = window.setTimeout(() => {
			if (!cancelled) start();
		}, 2000);

		return () => {
			cancelled = true;
			if (kickoff !== null) window.clearTimeout(kickoff);
			window.clearTimeout(fallback);
			if (tickTimer !== null) window.clearTimeout(tickTimer);
		};
	});
</script>

{#if done}
	{text}
{:else}
	<span class="sr-only">{text}</span>
	<span class="auth-decrypt" aria-hidden="true">
		{#each display as char, index (index)}
			<span class="auth-decrypt-char" class:settled={settled[index]}>{char}</span>
		{/each}
	</span>
{/if}

<style>
	.auth-decrypt {
		display: inline;
	}

	.auth-decrypt-char {
		display: inline-block;
		white-space: pre;
		opacity: 0.55;
		transition: opacity 120ms ease;
	}

	.auth-decrypt-char.settled {
		opacity: 1;
	}
</style>
