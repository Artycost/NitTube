<script lang="ts">
	import { onMount } from 'svelte';
	import { deviceStore } from '#lib/stores/device.svelte';

	const lines = ['Смотрите.', 'Создавайте.', 'Делитесь.'] as const;
	const text = lines.join('');
	const lengths = lines.map((line) => Array.from(line).length);
	const offsets = lengths.map((_, index) =>
		lengths.slice(0, index).reduce((sum, length) => sum + length, 0)
	);

	let typed = $state(0);
	let started = $state(false);
	let done = $state(false);
	let glitching = $state(false);
	let timers = new Set<number>();
	let cancelled = false;

	const caretLine = $derived.by(() => {
		if (!started || done) return -1;
		for (let index = 0; index < lines.length; index++) {
			if (typed < offsets[index] + lengths[index]) return index;
		}
		return lines.length - 1;
	});

	function later(callback: () => void, delay: number) {
		const id = window.setTimeout(() => {
			timers.delete(id);
			callback();
		}, delay);
		timers.add(id);
		return id;
	}

	/** Глитч после печати и далее по кругу — эффект живёт всё время, пока открыта страница. */
	function triggerGlitch(delay = 0) {
		if (cancelled) return;

		later(() => {
			if (cancelled) return;
			glitching = true;

			later(() => {
				if (cancelled) return;
				glitching = false;

				const base =
					deviceStore.type === 'mobile'
						? 4600
						: deviceStore.type === 'tablet'
							? 3800
							: 3200;
				later(() => triggerGlitch(), base + Math.random() * 1400);
			}, 2400);
		}, delay);
	}

	function startTyping() {
		if (started || cancelled) return;
		started = true;

		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			typed = text.length;
			done = true;
			return;
		}

		const baseDelay =
			deviceStore.type === 'mobile' ? 78 : deviceStore.type === 'tablet' ? 64 : 54;

		const typeNext = () => {
			if (cancelled) return;

			if (typed >= text.length) {
				done = true;
				triggerGlitch(300);
				return;
			}

			typed += 1;
			const char = text[typed - 1];
			const punctuationPause = char === '.' ? 180 : 0;
			const jitter = Math.round(Math.random() * 18);
			later(typeNext, baseDelay + punctuationPause + jitter);
		};

		later(typeNext, 140);
	}

	onMount(() => {
		deviceStore.init();

		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			typed = text.length;
			started = true;
			done = true;
			return;
		}

		const fontLoad = document.fonts?.load('800 40px "Unbounded"', text) ?? Promise.resolve([]);
		const fontsReady = document.fonts?.ready ?? Promise.resolve();
		const start = () => {
			if (!cancelled) startTyping();
		};

		Promise.allSettled([fontLoad, fontsReady]).then(() => {
			if (!cancelled) later(start, 80);
		});

		const fallback = window.setTimeout(start, 2000);
		timers.add(fallback);

		return () => {
			cancelled = true;
			for (const id of timers) window.clearTimeout(id);
			timers.clear();
		};
	});
</script>

<h2
	class="auth-headline"
	class:is-typing={started && !done}
	class:is-glitching={glitching}
	aria-label={text}
>
	<div class="auth-ghost auth-ghost-a" aria-hidden="true">
		{#each lines as line (line)}<span>{line}</span>{/each}
	</div>
	<div class="auth-ghost auth-ghost-b" aria-hidden="true">
		{#each lines as line (line)}<span>{line}</span>{/each}
	</div>

	{#each lines as line, lineIndex (line)}
		<span class="auth-line" style="--line-index: {lineIndex}" aria-hidden="true">
			{#each Array.from(line) as char, charIndex (charIndex)}
				<span class="auth-char" class:on={typed > offsets[lineIndex] + charIndex}>{char}</span>
				{#if caretLine === lineIndex && typed === offsets[lineIndex] + charIndex + 1}
					<span class="auth-caret"></span>
				{/if}
			{/each}
			{#if caretLine === lineIndex && typed === offsets[lineIndex]}
				<span class="auth-caret"></span>
			{/if}
		</span>
	{/each}
</h2>

<style>
	.auth-headline {
		position: relative;
		color: var(--auth-fg);
		font-family: 'Unbounded', var(--font-sans);
		font-size: 40px;
		line-height: 1.08;
		letter-spacing: -0.03em;
		font-weight: 800;
		transition: color 0.55s ease;
	}

	.auth-line {
		display: block;
		position: relative;
	}

	.auth-char {
		display: inline-block;
		opacity: 0;
		transform: translateY(0.14em) scale(0.985);
		filter: blur(2px);
		transition:
			opacity 160ms ease,
			transform 260ms cubic-bezier(0.16, 1, 0.3, 1),
			filter 160ms ease;
	}

	.auth-char.on {
		opacity: 1;
		transform: none;
		filter: none;
	}

	.auth-headline.is-typing .auth-char {
		will-change: opacity, transform, filter;
	}

	.auth-caret {
		display: inline-block;
		position: relative;
		width: 0;
		height: 0.82em;
		vertical-align: -0.06em;
	}

	.auth-caret::before {
		content: '';
		position: absolute;
		top: 0;
		left: 0.06em;
		width: 0.055em;
		height: 100%;
		border-radius: 1px;
		background: currentColor;
		animation: auth-caret-blink 0.9s steps(1, end) infinite;
	}

	.auth-ghost {
		position: absolute;
		inset: 0;
		pointer-events: none;
		opacity: 0;
		color: currentColor;
	}

	.auth-ghost span {
		display: block;
	}

	/* Основной текст остаётся читаемым: дрожит лишь на пару пикселей,
	   а «двоящиеся» слои создают эффект сбоя без цвета. */
	.auth-headline.is-glitching .auth-line {
		animation: auth-glitch-jitter 2.2s steps(2, end) both;
		animation-delay: calc(var(--line-index) * 45ms);
	}

	.auth-headline.is-glitching .auth-ghost-a {
		animation: auth-glitch-ghost-a 2.2s steps(2, end) both;
	}

	.auth-headline.is-glitching .auth-ghost-b {
		animation: auth-glitch-ghost-b 2.2s steps(2, end) both;
	}

	@keyframes auth-caret-blink {
		0%,
		49% {
			opacity: 1;
		}
		50%,
		100% {
			opacity: 0;
		}
	}

	@keyframes auth-glitch-jitter {
		0%,
		4%,
		14%,
		30%,
		38%,
		58%,
		69%,
		84%,
		92%,
		100% {
			transform: translate3d(0, 0, 0);
		}
		5% {
			transform: translate3d(-3px, 0, 0);
		}
		8% {
			transform: translate3d(3px, 0, 0);
		}
		11% {
			transform: translate3d(-2px, 0, 0);
		}
		32% {
			transform: translate3d(3px, 0, 0);
		}
		35% {
			transform: translate3d(-2px, 0, 0);
		}
		60% {
			transform: translate3d(-3px, 0, 0);
		}
		63% {
			transform: translate3d(3px, 0, 0);
		}
		66% {
			transform: translate3d(-2px, 0, 0);
		}
		86% {
			transform: translate3d(2px, 0, 0);
		}
		89% {
			transform: translate3d(-2px, 0, 0);
		}
	}

	@keyframes auth-glitch-ghost-a {
		0%,
		4%,
		13%,
		30%,
		40%,
		58%,
		68%,
		84%,
		94%,
		100% {
			opacity: 0;
			transform: translate3d(0, 0, 0);
			clip-path: inset(0 0 0 0);
		}
		5% {
			opacity: 0.45;
			transform: translate3d(-9px, 0, 0);
			clip-path: inset(18% 0 62% 0);
		}
		9% {
			opacity: 0.36;
			transform: translate3d(7px, 0, 0);
			clip-path: inset(58% 0 22% 0);
		}
		32% {
			opacity: 0.4;
			transform: translate3d(8px, 0, 0);
			clip-path: inset(30% 0 48% 0);
		}
		36% {
			opacity: 0.3;
			transform: translate3d(-7px, 0, 0);
			clip-path: inset(64% 0 10% 0);
		}
		60% {
			opacity: 0.42;
			transform: translate3d(-5px, 0, 0);
			clip-path: inset(38% 0 44% 0);
		}
		64% {
			opacity: 0.32;
			transform: translate3d(6px, 0, 0);
			clip-path: inset(12% 0 70% 0);
		}
		86% {
			opacity: 0.38;
			transform: translate3d(-6px, 0, 0);
			clip-path: inset(50% 0 26% 0);
		}
		90% {
			opacity: 0.28;
			transform: translate3d(5px, 0, 0);
			clip-path: inset(20% 0 60% 0);
		}
	}

	@keyframes auth-glitch-ghost-b {
		0%,
		6%,
		15%,
		32%,
		42%,
		60%,
		70%,
		86%,
		96%,
		100% {
			opacity: 0;
			transform: translate3d(0, 0, 0);
			clip-path: inset(0 0 0 0);
		}
		7% {
			opacity: 0.34;
			transform: translate3d(7px, 0, 0);
			clip-path: inset(42% 0 30% 0);
		}
		11% {
			opacity: 0.24;
			transform: translate3d(-6px, 0, 0);
			clip-path: inset(10% 0 72% 0);
		}
		34% {
			opacity: 0.32;
			transform: translate3d(-8px, 0, 0);
			clip-path: inset(8% 0 76% 0);
		}
		38% {
			opacity: 0.24;
			transform: translate3d(6px, 0, 0);
			clip-path: inset(56% 0 18% 0);
		}
		62% {
			opacity: 0.3;
			transform: translate3d(5px, 0, 0);
			clip-path: inset(70% 0 4% 0);
		}
		66% {
			opacity: 0.26;
			transform: translate3d(-5px, 0, 0);
			clip-path: inset(24% 0 54% 0);
		}
		88% {
			opacity: 0.3;
			transform: translate3d(6px, 0, 0);
			clip-path: inset(34% 0 42% 0);
		}
		92% {
			opacity: 0.22;
			transform: translate3d(-4px, 0, 0);
			clip-path: inset(66% 0 12% 0);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.auth-char,
		.auth-headline.is-glitching .auth-line,
		.auth-headline.is-glitching .auth-ghost-a,
		.auth-headline.is-glitching .auth-ghost-b {
			animation: none !important;
			transition: none !important;
			opacity: 1;
			transform: none;
			filter: none;
			clip-path: none;
		}

		.auth-headline.is-glitching .auth-ghost-a,
		.auth-headline.is-glitching .auth-ghost-b {
			opacity: 0;
		}

		.auth-caret {
			display: none;
		}
	}
</style>
