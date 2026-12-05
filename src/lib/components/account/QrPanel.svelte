<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { toasts } from '#lib/stores/toast.svelte';
	import type { HubProfile } from './types';

	let {
		profile,
		onNavigate
	}: { profile: HubProfile; onNavigate: (href: string) => void } = $props();

	type DetectedCode = { rawValue: string };
	type BarcodeDetectorLike = {
		detect: (source: CanvasImageSource) => Promise<DetectedCode[]>;
	};
	type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

	let qrSvg = $state('');
	let qrUrl = $state('');
	let loading = $state(true);
	let error = $state('');
	let showScanner = $state(false);
	let scannerError = $state('');
	let manualCode = $state('');
	let videoEl = $state<HTMLVideoElement>();
	let stream: MediaStream | null = null;
	let scanTimer: number | null = null;
	let scanning = false;
	let detector: BarcodeDetectorLike | null = null;

	const handle = $derived(
		profile.username ? `@${profile.username}` : `@${profile.name.toLowerCase().replace(/\s+/g, '')}`
	);

	onMount(async () => {
		try {
			const response = await fetch('/api/account/qr');
			if (!response.ok) throw new Error('request failed');
			const data = (await response.json()) as { svg: string; url: string };
			qrSvg = data.svg;
			qrUrl = data.url;
		} catch {
			error = 'Не удалось создать QR-код';
		} finally {
			loading = false;
		}
	});

	onDestroy(() => {
		stopScanner();
	});

	function fullUrl() {
		if (qrUrl) return qrUrl;
		if (typeof window !== 'undefined') return `${window.location.origin}/channel/${profile.id}`;
		return `/channel/${profile.id}`;
	}

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(fullUrl());
			toasts.success('Ссылка на профиль скопирована');
		} catch {
			toasts.error('Не удалось скопировать ссылку');
		}
	}

	async function shareProfile() {
		const url = fullUrl();
		if (navigator.share) {
			try {
				await navigator.share({ title: profile.name, text: 'Мой профиль на VueTube', url });
				return;
			} catch {
				// Пользователь отменил системное окно.
				return;
			}
		}
		await copyLink();
	}

	function downloadQr() {
		if (!qrSvg) return;
		const blob = new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' });
		const href = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = href;
		link.download = 'vntube-profile-qr.svg';
		link.click();
		window.setTimeout(() => URL.revokeObjectURL(href), 1500);
		toasts.success('QR-код сохранён');
	}

	async function openScanner() {
		showScanner = true;
		scannerError = '';
		manualCode = '';
		await tick();

		const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
			.BarcodeDetector;
		if (!Detector) {
			scannerError =
				'Браузер не поддерживает автоматическое сканирование. Вставьте ссылку или юзернейм вручную.';
			return;
		}

		try {
			stream = await navigator.mediaDevices.getUserMedia({
				video: { facingMode: { ideal: 'environment' } },
				audio: false
			});
			if (videoEl) {
				videoEl.srcObject = stream;
				await videoEl.play();
			}
			detector = new Detector({ formats: ['qr_code'] });
			scanTimer = window.setInterval(catchFrame, 350);
		} catch {
			scannerError = 'Нет доступа к камере. Разрешите камеру в настройках браузера.';
		}
	}

	async function catchFrame() {
		if (scanning || !detector || !videoEl || videoEl.readyState < 2) return;
		scanning = true;
		try {
			const codes = await detector.detect(videoEl);
			if (codes.length > 0) {
				const path = toInternalPath(codes[0].rawValue);
				if (path) {
					stopScanner();
					toasts.success('QR-код распознан');
					onNavigate(path);
					return;
				}
				scannerError = 'Код найден, но это не ссылка VueTube.';
			}
		} catch {
			// Пропускаем неудачный кадр и пробуем снова.
		} finally {
			scanning = false;
		}
	}

	function stopScanner() {
		if (scanTimer !== null) {
			window.clearInterval(scanTimer);
			scanTimer = null;
		}
		stream?.getTracks().forEach((track) => track.stop());
		stream = null;
		if (videoEl) videoEl.srcObject = null;
		detector = null;
	}

	function closeScanner() {
		stopScanner();
		showScanner = false;
		scannerError = '';
		manualCode = '';
	}

	function toInternalPath(value: string): string | null {
		const trimmed = value.trim();
		if (!trimmed) return null;
		try {
			const url = new URL(trimmed);
			if (typeof window !== 'undefined' && url.origin === window.location.origin) {
				return `${url.pathname}${url.search}`;
			}
			return null;
		} catch {
			if (trimmed.startsWith('/')) return trimmed;
			return null;
		}
	}

	function submitManual() {
		const value = manualCode.trim();
		if (!value) return;
		const path = toInternalPath(value);
		if (path) {
			closeScanner();
			onNavigate(path);
			return;
		}
		closeScanner();
		onNavigate(`/results?q=${encodeURIComponent(value.replace(/^@/, ''))}`);
	}
</script>

<div class="space-y-4 p-4 pb-8">
	<section class="profile-card">
		<Avatar name={profile.name} image={profile.image} id={profile.id} size={58} />
		<div class="min-w-0 flex-1">
			<h2 class="truncate text-[16px] font-extrabold tracking-[-0.02em]">{profile.name}</h2>
			<p class="mt-0.5 truncate text-[11.5px] text-(--text-secondary)">{handle}</p>
		</div>
		<button type="button" class="scan-top-btn" onclick={openScanner}>
			<Icon name="scan" size={17} />
			<span>Сканировать</span>
		</button>
	</section>

	<section class="qr-card">
		{#if loading}
			<div class="flex h-[248px] items-center justify-center text-(--text-tertiary)">
				<Icon name="loader" size={24} class="animate-spin" />
			</div>
		{:else if error}
			<div class="flex h-[248px] flex-col items-center justify-center gap-3">
				<p class="text-[12px] text-(--text-secondary)">{error}</p>
			</div>
		{:else}
			<div class="qr-frame">
				{@html qrSvg}
			</div>
			<p class="mt-3 text-center text-[11px] leading-relaxed text-(--text-tertiary)">
				Покажите код другому человеку, чтобы он открыл ваш канал
			</p>
		{/if}
	</section>

	<div class="grid grid-cols-2 gap-2.5">
		<button type="button" class="qr-action" onclick={copyLink}>
			<Icon name="link" size={17} />
			Копировать ссылку
		</button>
		<button type="button" class="qr-action" onclick={shareProfile}>
			<Icon name="share" size={17} />
			Поделиться
		</button>
	</div>

	<button type="button" class="download-qr" onclick={downloadQr} disabled={!qrSvg}>
		<Icon name="download" size={16} />
		Скачать QR-код
	</button>

	<button type="button" class="scan-card" onclick={openScanner}>
		<span class="scan-card-icon"><Icon name="scan" size={22} /></span>
		<span class="min-w-0 flex-1 text-left">
			<span class="block text-[13px] font-bold">Сканировать чужой QR-код</span>
			<span class="mt-0.5 block text-[11px] leading-snug text-(--text-tertiary)">
				Откройте камеру и наведите на код профиля
			</span>
		</span>
		<Icon name="chevronRight" size={17} class="text-(--text-tertiary)" />
	</button>

	{#if showScanner}
		<div class="scanner-overlay">
			<div class="scanner-sheet">
				<div class="mb-3 flex items-center justify-between">
					<h3 class="text-[14px] font-bold">Сканирование QR</h3>
					<button type="button" class="icon-btn !h-8 !w-8" onclick={closeScanner} aria-label="Закрыть сканер">
						<Icon name="x" size={17} />
					</button>
				</div>

				<div class="scanner-video-wrap">
					<!-- svelte-ignore a11y_media_has_caption -->
					<video bind:this={videoEl} class="scanner-video" playsinline muted></video>
					{#if scannerError}
						<div class="scanner-fallback">
							<Icon name="camera" size={26} />
							<p class="mt-2 px-4 text-center text-[11px] leading-relaxed">{scannerError}</p>
						</div>
					{:else}
						<div class="scanner-frame"></div>
					{/if}
				</div>

				<div class="mt-3 flex gap-2">
					<input
						bind:value={manualCode}
						type="text"
						class="field h-10 min-w-0 flex-1 px-3 text-[12px]"
						placeholder="Ссылка или @юзернейм"
						onkeydown={(event) => {
							if (event.key === 'Enter') submitManual();
						}}
					/>
					<button type="button" class="btn-primary h-10 px-4 text-[12px]" onclick={submitManual}>
						Открыть
					</button>
				</div>
			</div>
		</div>
	{/if}
</div>

<style>
	.profile-card {
		display: flex;
		align-items: center;
		gap: 12px;
		border: 1px solid var(--border);
		border-radius: 18px;
		background: var(--bg-elevated);
		padding: 12px;
	}

	.scan-top-btn {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		gap: 5px;
		border-radius: 11px;
		background: var(--text);
		padding: 8px 10px;
		font-size: 10.5px;
		font-weight: 800;
		color: var(--bg);
		transition: transform 0.16s ease;
	}

	.scan-top-btn:active {
		transform: scale(0.95);
	}

	.qr-card {
		border: 1px solid var(--border);
		border-radius: 22px;
		background: var(--bg-elevated);
		padding: 16px;
	}

	.qr-frame {
		display: grid;
		width: min(100%, 260px);
		margin: 0 auto;
		place-items: center;
		overflow: hidden;
		border-radius: 20px;
		background: #fff;
		padding: 12px;
		box-shadow: 0 12px 32px -20px rgb(0 0 0 / 0.6);
	}

	.qr-frame :global(svg) {
		display: block;
		width: 100%;
		height: auto;
	}

	.qr-action {
		display: flex;
		height: 44px;
		align-items: center;
		justify-content: center;
		gap: 7px;
		border: 1px solid var(--border);
		border-radius: 13px;
		background: var(--bg-elevated);
		font-size: 11.5px;
		font-weight: 700;
		transition: background-color 0.16s ease, transform 0.16s ease;
	}

	.qr-action:hover {
		background: var(--bg-hover);
	}

	.qr-action:active {
		transform: scale(0.97);
	}

	.download-qr {
		display: flex;
		width: 100%;
		height: 42px;
		align-items: center;
		justify-content: center;
		gap: 7px;
		border-radius: 13px;
		background: var(--bg-subtle);
		font-size: 11.5px;
		font-weight: 700;
		color: var(--text-secondary);
		transition: background-color 0.16s ease, color 0.16s ease;
	}

	.download-qr:hover:not(:disabled) {
		background: var(--bg-hover);
		color: var(--text);
	}

	.download-qr:disabled {
		opacity: 0.5;
	}

	.scan-card {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 12px;
		border: 1px solid var(--border);
		border-radius: 18px;
		background: var(--bg-elevated);
		padding: 12px;
		transition: background-color 0.16s ease;
	}

	.scan-card:hover {
		background: var(--bg-hover);
	}

	.scan-card-icon {
		display: grid;
		width: 42px;
		height: 42px;
		flex-shrink: 0;
		place-items: center;
		border-radius: 13px;
		background: var(--bg-subtle);
	}

	.scanner-overlay {
		position: fixed;
		inset: 0;
		z-index: 20;
		display: flex;
		align-items: flex-end;
		background: rgb(0 0 0 / 0.6);
		backdrop-filter: blur(3px);
	}

	.scanner-sheet {
		width: 100%;
		border-radius: 24px 24px 0 0;
		background: var(--bg);
		padding: 16px 16px calc(16px + env(safe-area-inset-bottom));
	}

	.scanner-video-wrap {
		position: relative;
		height: 250px;
		overflow: hidden;
		border-radius: 18px;
		background: #050505;
	}

	.scanner-video {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.scanner-frame {
		position: absolute;
		inset: 50% auto auto 50%;
		width: 158px;
		height: 158px;
		border: 2px solid #fff;
		border-radius: 18px;
		box-shadow: 0 0 0 100vmax rgb(0 0 0 / 0.35);
		transform: translate(-50%, -50%);
	}

	.scanner-fallback {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		color: #fff;
	}
</style>
