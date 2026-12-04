<script lang="ts">
	import { onMount } from 'svelte';
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { themeStore } from '#lib/stores/theme.svelte';
	import Logo from './Logo.svelte';
	import AuthHeadline from './AuthHeadline.svelte';
	import AuthTitle from './AuthTitle.svelte';
	import Icon from './Icon.svelte';

	let {
		title,
		subtitle,
		children,
		footer
	}: {
		title: string;
		subtitle: string;
		children: Snippet;
		footer?: Snippet;
	} = $props();

	const themeIcon = $derived(
		themeStore.current === 'light' ? 'sun' : themeStore.current === 'dark' ? 'moon' : 'monitor'
	);

	const features = [
		'Смотрите и загружайте видео',
		'Подписывайтесь на авторов',
		'Обсуждайте в комментариях'
	] as const;

	onMount(() => {
		const root = document.documentElement;
		if (!root.classList.contains('auth-intro')) return;

		let done = false;
		const reveal = () => {
			if (done) return;
			done = true;
			root.classList.remove('auth-intro');
		};

		const timer = window.setTimeout(reveal, 1600);
		const sample = 'Смотрите. Создавайте. Делитесь.';
		const fontLoad = document.fonts?.load('800 40px "Unbounded"', sample) ?? Promise.resolve([]);
		const fontsReady = document.fonts?.ready ?? Promise.resolve();

		Promise.allSettled([fontLoad, fontsReady]).then(() => {
			window.setTimeout(reveal, 60);
		});

		return () => window.clearTimeout(timer);
	});
</script>

<div class="auth-page grid min-h-dvh bg-(--bg) lg:grid-cols-[1.05fr_1fr]" data-no-reveal>
	<aside class="auth-aside relative hidden overflow-hidden lg:flex">
		<div class="auth-bg auth-bg-dark" aria-hidden="true"></div>
		<div class="auth-bg auth-bg-light" aria-hidden="true"></div>
		<div class="auth-veil auth-veil-dark" aria-hidden="true"></div>
		<div class="auth-veil auth-veil-light" aria-hidden="true"></div>

		<div class="relative z-10 flex h-full w-full flex-col justify-between p-10">
			<div>
				<Logo />
			</div>

			<div class="auth-copy max-w-md">
				{#key page.url.pathname + page.url.search}
					<AuthHeadline />
				{/key}
				<p class="auth-lead mt-6 max-w-[420px] text-[15px] leading-[1.7]">
					Ваша видеоплатформа без лишнего шума. Только то, что действительно важно.
				</p>

				<div class="auth-features mt-9 flex flex-col gap-3">
					{#each features as feature (feature)}
						<div class="auth-feature flex items-center gap-3 text-[13px] font-medium">
							<span class="auth-chip flex h-6 w-6 items-center justify-center rounded-[8px]">
								<Icon name="check" size={13} strokeWidth={2.6} />
							</span>
							{feature}
						</div>
					{/each}
				</div>
			</div>

			<p class="auth-footer text-[11px]">VueTube © 2026</p>
		</div>
	</aside>

	<div class="auth-right relative flex items-center justify-center px-5 py-12 sm:px-8">
		<button
			class="icon-btn absolute top-4 right-4 z-20"
			onclick={() => themeStore.toggle()}
			aria-label="Сменить тему"
			title="Тема оформления"
		>
			<Icon name={themeIcon} size={20} />
		</button>

		<div class="auth-card w-full max-w-[420px]">
			<div class="mb-8 lg:hidden">
				<Logo />
			</div>

			<div class="mb-7">
				<h1 class="auth-title leading-tight font-bold tracking-[-0.03em]"><AuthTitle text={title} /></h1>
				<p class="mt-2 text-[14px] text-balance text-(--text-secondary)">{subtitle}</p>
			</div>

			{@render children()}

			{#if footer}
				<div class="mt-7 border-t border-(--border) pt-6 text-center text-[13px] text-(--text-secondary)">
					{@render footer()}
				</div>
			{/if}
		</div>
	</div>
</div>

<style>
	.auth-page {
		font-family: 'Unbounded', var(--font-sans);
	}

	.auth-page :global(.logo-mark + span) {
		font-family: 'Unbounded', var(--font-sans);
		letter-spacing: -0.04em;
	}

	.auth-aside {
		--auth-fg: #ffffff;
		--auth-fg-60: rgb(255 255 255 / 0.6);
		--auth-fg-45: rgb(255 255 255 / 0.45);
		--auth-fg-30: rgb(255 255 255 / 0.3);
		--auth-chip: rgb(255 255 255 / 0.1);
		background: var(--bg);
		color: var(--auth-fg);
		isolation: isolate;
		transition:
			background-color 0.55s ease,
			color 0.55s ease;
	}

	:global(.light) .auth-aside {
		--auth-fg: #0a0a0a;
		--auth-fg-60: rgb(10 10 10 / 0.62);
		--auth-fg-45: rgb(10 10 10 / 0.5);
		--auth-fg-30: rgb(10 10 10 / 0.38);
		--auth-chip: rgb(10 10 10 / 0.07);
	}

	.auth-aside :global(.logo-mark) {
		transition: color 0.55s ease;
	}

	/* Два слоя картинки и два слоя затемнения — плавно перекрёстно затухают при смене темы. */
	.auth-bg,
	.auth-veil {
		position: absolute;
		inset: 0;
		pointer-events: none;
		transition: opacity 0.65s ease;
	}

	.auth-bg {
		background-position: center;
		background-size: cover;
		background-repeat: no-repeat;
		filter: grayscale(1);
		mask-image: linear-gradient(
			90deg,
			#000 0%,
			#000 70%,
			rgb(0 0 0 / 0.72) 84%,
			transparent 100%
		);
		-webkit-mask-image: linear-gradient(
			90deg,
			#000 0%,
			#000 70%,
			rgb(0 0 0 / 0.72) 84%,
			transparent 100%
		);
	}

	.auth-bg-dark {
		background-image: url('/auth-bg-dark.webp');
		opacity: 0.85;
	}

	.auth-bg-light {
		background-image: url('/auth-bg-light.webp');
		opacity: 0;
	}

	:global(.light) .auth-bg-dark {
		opacity: 0;
	}

	:global(.light) .auth-bg-light {
		opacity: 0.92;
	}

	.auth-veil {
		background:
			linear-gradient(
				90deg,
				rgb(var(--veil) / 0.99) 0%,
				rgb(var(--veil) / 0.97) 42%,
				rgb(var(--veil) / 0.78) 66%,
				rgb(var(--veil) / 0.32) 86%,
				rgb(var(--veil) / 0) 100%
			),
			linear-gradient(
				180deg,
				rgb(var(--veil) / 0.9) 0%,
				rgb(var(--veil) / 0.04) 22%,
				rgb(var(--veil) / 0.04) 76%,
				rgb(var(--veil) / 0.95) 100%
			);
	}

	.auth-veil-dark {
		--veil: 5 5 5;
		opacity: 1;
	}

	.auth-veil-light {
		--veil: 255 255 255;
		opacity: 0;
	}

	:global(.light) .auth-veil-dark {
		opacity: 0;
	}

	:global(.light) .auth-veil-light {
		opacity: 1;
	}

	.auth-title {
		font-size: clamp(18px, 5.8vw, 28px);
		white-space: nowrap;
	}

	.auth-lead {
		color: var(--auth-fg-45);
		font-weight: 400;
		transition:
			color 0.55s ease,
			opacity 0.55s ease 0.18s,
			transform 0.85s cubic-bezier(0.16, 1, 0.3, 1) 0.18s,
			filter 0.55s ease 0.18s;
	}

	.auth-features {
		transition:
			opacity 0.55s ease 0.28s,
			transform 0.85s cubic-bezier(0.16, 1, 0.3, 1) 0.28s,
			filter 0.55s ease 0.28s;
	}

	.auth-feature {
		color: var(--auth-fg-60);
		transition: color 0.55s ease;
	}

	.auth-chip {
		background: var(--auth-chip);
		color: var(--auth-fg);
		transition:
			background-color 0.55s ease,
			color 0.55s ease;
	}

	.auth-footer {
		color: var(--auth-fg-30);
		transition: color 0.55s ease;
	}

	/* До готовности шрифтов текст скрыт, затем один раз красиво проявляется. */
	:global(html.auth-intro) .auth-lead,
	:global(html.auth-intro) .auth-features {
		opacity: 0;
		transform: translateY(18px);
		filter: blur(8px);
	}

	.auth-right {
		overflow: hidden;
		background-color: var(--bg);
		transition: background-color 0.55s ease;
	}

	/* Декор правой панели не доходит до стыка с левой — шва не видно ни в одной теме. */
	.auth-right::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: 0;
		pointer-events: none;
		background-image: radial-gradient(
			circle,
			color-mix(in srgb, var(--text) 14%, transparent) 1px,
			transparent 1.2px
		);
		background-size: 28px 28px;
		mask-image: radial-gradient(58% 54% at 62% 45%, #000 0%, transparent 80%);
		-webkit-mask-image: radial-gradient(58% 54% at 62% 45%, #000 0%, transparent 80%);
		opacity: 0.45;
	}

	.auth-right::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: 0;
		pointer-events: none;
		background-image:
			radial-gradient(
				55% 45% at 86% 2%,
				color-mix(in srgb, var(--text) 9%, transparent),
				transparent 70%
			),
			radial-gradient(
				50% 40% at 24% 98%,
				color-mix(in srgb, var(--text) 6%, transparent),
				transparent 70%
			);
		mask-image: linear-gradient(90deg, transparent 0%, rgb(0 0 0 / 0.35) 12%, #000 26%);
		-webkit-mask-image: linear-gradient(90deg, transparent 0%, rgb(0 0 0 / 0.35) 12%, #000 26%);
	}

	.auth-card {
		position: relative;
		z-index: 1;
		background-color: color-mix(in srgb, var(--bg-elevated) 88%, transparent);
		background-image: linear-gradient(
			180deg,
			color-mix(in srgb, var(--text) 5%, transparent),
			transparent 32%
		);
		border: 1px solid color-mix(in srgb, var(--text) 10%, transparent);
		border-radius: 24px;
		padding: 24px;
		box-shadow:
			0 40px 100px -50px rgb(0 0 0 / 0.95),
			0 0 0 1px color-mix(in srgb, var(--text) 4%, transparent) inset,
			0 0 110px -50px color-mix(in srgb, var(--text) 24%, transparent);
		backdrop-filter: blur(20px);
		-webkit-backdrop-filter: blur(20px);
		transition:
			opacity 0.5s ease 0.1s,
			transform 0.7s cubic-bezier(0.16, 1, 0.3, 1) 0.1s,
			background-color 0.55s ease,
			border-color 0.55s ease,
			box-shadow 0.55s ease;
	}

	:global(html.auth-intro) .auth-card {
		opacity: 0;
		transform: translateY(14px);
	}

	:global(.light) .auth-card {
		box-shadow:
			0 40px 100px -55px rgb(0 0 0 / 0.35),
			0 0 0 1px color-mix(in srgb, var(--text) 5%, transparent) inset,
			0 0 110px -60px color-mix(in srgb, var(--text) 12%, transparent);
	}

	.auth-card::before {
		content: '';
		position: absolute;
		top: -1px;
		left: 24px;
		right: 24px;
		height: 1px;
		pointer-events: none;
		background: linear-gradient(
			90deg,
			transparent,
			color-mix(in srgb, var(--text) 28%, transparent),
			transparent
		);
	}

	@media (min-width: 640px) {
		.auth-card {
			padding: 32px;
		}

		.auth-card::before {
			left: 32px;
			right: 32px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.auth-bg,
		.auth-veil,
		.auth-lead,
		.auth-features,
		.auth-card {
			transition: none !important;
		}

		:global(html.auth-intro) .auth-lead,
		:global(html.auth-intro) .auth-features {
			opacity: 1;
			transform: none;
			filter: none;
		}

		:global(html.auth-intro) .auth-card {
			opacity: 1;
			transform: none;
		}
	}
</style>
