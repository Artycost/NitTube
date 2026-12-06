<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { fly, scale } from 'svelte/transition';
	import { clickOutside } from '#lib/actions/clickOutside';
	import { clamp, formatDuration } from '#lib/utils/format';
	import Icon from './Icon.svelte';
	import { miniPlayer } from '#lib/stores/miniPlayer.svelte';

	let {
		src,
		poster,
		videoId,
		title = '',
		initialProgress = 0,
		quality = '',
		live = false,
		canEdit = false,
		edgeToEdge = false,
		ontheater
	}: {
		src: string;
		poster?: string | null;
		videoId: string;
		title?: string;
		initialProgress?: number;
		quality?: string | null;
		live?: boolean;
		canEdit?: boolean;
		edgeToEdge?: boolean;
		ontheater?: () => void;
	} = $props();

	type QualityOption = {
		quality: string;
		url: string;
		width: number;
		height: number;
		qualityHeight: number;
		source: boolean;
	};

	let container = $state<HTMLDivElement>();
	let videoEl = $state<HTMLVideoElement>();
	let seekBar = $state<HTMLDivElement>();
	let availableQualities = $state<QualityOption[]>([]);

	let playing = $state(false);
	let waiting = $state(true);
	let ended = $state(false);
	let error = $state(false);
	let currentTime = $state(0);
	// Отдельное «сглаженное» время только для полосы прогресса:
	// оно обновляется каждый кадр, поэтому полоска едет без рывков.
	let displayTime = $state(0);
	let duration = $state(0);
	let buffered = $state(0);
	let videoQualityHeight = $state(0);
	let timeRaf: number | null = null;
	let volume = $state(1);
	let muted = $state(false);
	let autoMuted = $state(false);
	let rate = $state(1);
	let fullscreen = $state(false);
	let rotated = $state(false);
	let autoRotatedFor = '';
	let pullY = $state(0);
	let pullSettling = $state(false);
	let pullStartY = 0;
	let pullStartX = 0;
	let pullDragging = false;

	const isPhone = () => typeof window !== 'undefined' && window.innerWidth < 768;
	let controlsVisible = $state(true);
	let settingsOpen = $state(false);
	let settingsView = $state<'main' | 'speed' | 'quality' | 'subtitles'>('main');
	let qualityChoice = $state(quality || 'Авто');
	let selectedQualityUrl = $state(src);
	let normalize = $state(false);
	let voiceBoost = $state(false);
	let announcer = $state(false);
	let autoOff = $state(false);
	let subtitles = $state(false);
	let hoverTime = $state<number | null>(null);
	let hoverX = $state(0);
	let previewUrl = $state('');
	let previewMedia: HTMLVideoElement | null = null;
	let previewTimer: ReturnType<typeof setTimeout> | undefined;
	let seeking = $state(false);
	let started = $state(false);

	let hideTimer: ReturnType<typeof setTimeout> | undefined;
	let lastSaved = 0;
	let resumed = false;
	let viewSessionId = '';
	let lastTelemetryTime = 0;
	let pendingWatchedSeconds = 0;
	let lastTelemetrySentAt = 0;

	// Real audio processing chain (Web Audio API)
	let audioCtx: AudioContext | null = null;
	let audioSource: MediaElementAudioSourceNode | null = null;
	let compressor: DynamicsCompressorNode | null = null;
	let voiceFilter: BiquadFilterNode | null = null;
	let outputGain: GainNode | null = null;
	let audioReady = $state(false);

	// Announcements, captions and sleep timer
	let sleepLeft = $state(0);
	let sleepTimer: ReturnType<typeof setInterval> | undefined;
	let subtitlesFound = $state(false);
	let subtitleCues = $state<{ start: number; end: number; text: string }[]>([]);
	let subtitleDraft = $state('');
	let savingSubtitles = $state(false);
	let subtitlePos = $state({ x: 50, y: 82 });
	let subtitleDrag = { active: false, startX: 0, startY: 0, x: 50, y: 82 };

	function onSubtitlePointerDown(event: PointerEvent) {
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		subtitleDrag = {
			active: true,
			startX: event.clientX,
			startY: event.clientY,
			x: subtitlePos.x,
			y: subtitlePos.y
		};
	}

	function onSubtitlePointerMove(event: PointerEvent) {
		if (!subtitleDrag.active || !container) return;
		const rect = container.getBoundingClientRect();
		if (!rect.width || !rect.height) return;
		const x = subtitleDrag.x + ((event.clientX - subtitleDrag.startX) / rect.width) * 100;
		const y = subtitleDrag.y + ((event.clientY - subtitleDrag.startY) / rect.height) * 100;
		subtitlePos = { x: clamp(x, 8, 92), y: clamp(y, 8, 92) };
	}

	function onSubtitlePointerUp(event: PointerEvent) {
		if (!subtitleDrag.active) return;
		subtitleDrag.active = false;
		try {
			(event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId);
		} catch {
			// pointer capture may already be gone
		}
		localStorage.setItem('vuetube:subtitle-pos', JSON.stringify(subtitlePos));
	}

	$effect(() => {
		const stored = localStorage.getItem('vuetube:subtitle-pos');
		if (!stored) return;
		try {
			const value = JSON.parse(stored) as { x: number; y: number };
			if (Number.isFinite(value.x) && Number.isFinite(value.y)) {
				subtitlePos = { x: clamp(value.x, 8, 92), y: clamp(value.y, 8, 92) };
			}
		} catch {
			// ignore malformed saved position
		}
	});

	function ensureAudio() {
		if (audioCtx || !videoEl || typeof AudioContext === 'undefined') return;
		try {
			audioCtx = new AudioContext();
			audioSource = audioCtx.createMediaElementSource(videoEl);
			compressor = audioCtx.createDynamicsCompressor();
			compressor.threshold.value = -18;
			compressor.knee.value = 12;
			compressor.ratio.value = 3;
			compressor.attack.value = 0.003;
			compressor.release.value = 0.25;
			voiceFilter = audioCtx.createBiquadFilter();
			voiceFilter.type = 'peaking';
			voiceFilter.frequency.value = 2200;
			voiceFilter.Q.value = 1.1;
			voiceFilter.gain.value = 7;
			outputGain = audioCtx.createGain();
			outputGain.gain.value = muted ? 0 : volume;
			audioReady = true;
			applyAudioChain();
		} catch {
			audioCtx = null;
		}
	}

	function applyAudioChain() {
		if (!audioCtx || !audioSource || !outputGain) return;
		audioSource.disconnect();
		compressor?.disconnect();
		voiceFilter?.disconnect();
		outputGain.disconnect();
		let tail: AudioNode = audioSource;
		if (normalize && compressor) {
			tail.connect(compressor);
			tail = compressor;
		}
		if (voiceBoost && voiceFilter) {
			tail.connect(voiceFilter);
			tail = voiceFilter;
		}
		tail.connect(outputGain);
		outputGain.connect(audioCtx.destination);
		outputGain.gain.value = muted ? 0 : volume;
		void audioCtx.resume();
	}

	function toggleAudio(setting: 'normalize' | 'voiceBoost') {
		if (setting === 'normalize') normalize = !normalize;
		else voiceBoost = !voiceBoost;
		ensureAudio();
		announce(setting === 'normalize' ? 'Выравнивание громкости' : 'Усиление голоса');
	}

	function announce(text: string) {
		if (!announcer || typeof SpeechSynthesisUtterance === 'undefined') return;
		try {
			speechSynthesis.cancel();
			const utterance = new SpeechSynthesisUtterance(text);
			utterance.lang = 'ru-RU';
			utterance.rate = 1;
			utterance.volume = 0.75;
			speechSynthesis.speak(utterance);
		} catch {
			// speech synthesis is optional
		}
	}

	function toggleAnnouncer() {
		announcer = !announcer;
		if (!announcer && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
		if (announcer) announce('Анонсаторы включены');
	}

	function parseVtt(text: string) {
		const cues: { start: number; end: number; text: string }[] = [];
		const toSeconds = (value: string) => {
			const [h, m, rest] = value.split(':');
			const [s, ms] = rest.split(',');
			return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
		};
		for (const block of text.replace(/\r/g, '').split(/\n{2,}/)) {
			const lines = block.split('\n');
			const index = lines.findIndex((line) => line.includes('-->'));
			if (index < 0) continue;
			const [from, to] = lines[index].split('-->').map((part) => part.trim());
			const cueText = lines.slice(index + 1).join(' ').trim();
			if (cueText) cues.push({ start: toSeconds(from), end: toSeconds(to), text: cueText });
		}
		return cues;
	}

	async function saveSubtitles() {
		savingSubtitles = true;
		try {
			const res = await fetch(`/api/videos/${videoId}/subtitles`, {
				method: 'PUT',
				headers: { 'content-type': 'text/plain' },
				body: subtitleDraft
			});
			if (res.ok) {
				subtitleCues = parseVtt(subtitleDraft);
				announce('Субтитры сохранены');
			}
		} finally {
			savingSubtitles = false;
		}
	}

	function toggleAutoOff() {
		autoOff = !autoOff;
		clearInterval(sleepTimer);
		if (!autoOff) {
			sleepLeft = 0;
			return;
		}
		sleepLeft = 5 * 60;
		sleepTimer = setInterval(() => {
			sleepLeft = Math.max(0, sleepLeft - 1);
			if (sleepLeft === 0) {
				clearInterval(sleepTimer);
				videoEl?.pause();
				autoOff = false;
				announce('Автовыключение: воспроизведение остановлено');
			}
		}, 1000);
		announce('Автовыключение включено');
	}

	onMount(() => {
		viewSessionId = crypto.randomUUID();
		if (!live) return;
		let destroyed = false;
		let hls: { destroy: () => void } | undefined;

		(async () => {
			try {
				for (let i = 0; i < 20 && !videoEl; i++) {
					await new Promise((resolve) => setTimeout(resolve, 100));
				}
				for (let attempt = 0; attempt < 12; attempt++) {
					const res = await fetch(src, { method: 'GET' });
					if (res.ok) break;
					if (destroyed) return;
					await new Promise((resolve) => setTimeout(resolve, 1000));
				}
				const Hls = (await import('hls.js')).default;
				if (destroyed || !videoEl) return;
				if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
					videoEl.src = src;
					videoEl.play().catch(() => {});
				} else if (Hls.isSupported()) {
					const instance = new Hls({ enableWorker: false, maxBufferLength: 4, backBufferLength: 4, maxMaxBufferLength: 8 });
					hls = instance;
					instance.loadSource(src);
					instance.attachMedia(videoEl);
					instance.on(Hls.Events.MANIFEST_PARSED, () => {
						if (videoEl) videoEl.muted = true;
						autoMuted = true;
						videoEl?.play().catch(() => {});
					});
				} else {
					error = true;
				}
				waiting = false;
			} catch {
				error = true;
			}
		})();

		return () => {
			destroyed = true;
			hls?.destroy();
		};
	});

	const playedPercent = $derived(duration > 0 ? (displayTime / duration) * 100 : 0);
	const selectedQuality = $derived(
		availableQualities.find((item) => item.url === selectedQualityUrl)
	);
	const isHd = $derived((selectedQuality?.qualityHeight ?? videoQualityHeight) >= 720);

	$effect(() => {
		// На телефоне звук из плеера убран — громкостью управляет устройство.
		if (isPhone()) muted = true;
	});

	$effect(() => {
		const stored = localStorage.getItem('vuetube:volume');
		if (stored !== null) {
			const value = Number(stored);
			if (Number.isFinite(value)) volume = clamp(value, 0, 1);
		}
	});

	$effect(() => {
		src;
		quality;
		selectedQualityUrl = src;
		qualityChoice = quality || 'Авто';
		resumed = false;
		started = false;
		ended = false;
		error = false;
		waiting = true;
		currentTime = 0;
		displayTime = 0;
		duration = 0;
		buffered = 0;
		videoQualityHeight = 0;
	});

	$effect(() => {
		if (!videoEl) return;
		videoEl.playbackRate = rate;
		if (audioReady && outputGain) {
			// Volume is controlled by the Web Audio gain node once the chain is active.
			videoEl.volume = 1;
			videoEl.muted = false;
			outputGain.gain.value = muted ? 0 : volume;
		} else {
			videoEl.volume = volume;
			videoEl.muted = muted;
		}
	});

	$effect(() => {
		normalize;
		voiceBoost;
		if (audioReady) applyAudioChain();
	});

	$effect(() => {
		if (!announcer && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
	});

	$effect(() => {
		if (live) return;
		let cancelled = false;
		let attempts = 0;
		const check = () => {
			fetch(`/api/videos/${videoId}/subtitles`)
				.then(async (res) => {
					if (cancelled) return;
					const found = res.headers.get('x-vuetube-subtitles') === 'found';
					subtitlesFound = found;
					if (!found) {
						if (attempts++ < 12) setTimeout(check, 5000);
						return;
					}
					const text = await res.text();
					if (cancelled) return;
					subtitleCues = parseVtt(text);
					subtitleDraft = text;
					if (localStorage.getItem(`vuetube:subtitles:${videoId}`) !== 'off') subtitles = true;
				})
				.catch(() => {});
		};
		check();
		return () => {
			cancelled = true;
		};
	});

	// A separate, hidden video renders hover frames so the main player never changes.
	$effect(() => {
		if (live || typeof document === 'undefined') return;
		const media = document.createElement('video');
		media.preload = 'auto';
		media.muted = true;
		media.playsInline = true;
		media.src = selectedQualityUrl || src;
		previewMedia = media;
		const canvas = document.createElement('canvas');
		canvas.width = 160;
		canvas.height = 90;
		let cancelled = false;
		const draw = () => {
			if (cancelled) return;
			const ctx = canvas.getContext('2d');
			if (!ctx || !media.videoWidth || !media.videoHeight) return;
			const ratio = 16 / 9;
			let sx = 0;
			let sy = 0;
			let sw = media.videoWidth;
			let sh = media.videoHeight;
			if (sw / sh > ratio) {
				sw = sh * ratio;
				sx = (media.videoWidth - sw) / 2;
			} else {
				sh = sw / ratio;
				sy = (media.videoHeight - sh) / 2;
			}
			try {
				ctx.drawImage(media, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
				previewUrl = canvas.toDataURL('image/jpeg', 0.75);
			} catch {
				// frame not ready yet
			}
		};
		media.addEventListener('seeked', draw);
		media.addEventListener('loadeddata', draw);
		return () => {
			cancelled = true;
			media.removeEventListener('seeked', draw);
			media.removeEventListener('loadeddata', draw);
			media.removeAttribute('src');
			media.load();
			previewMedia = null;
		};
	});

	$effect(() => {
		const target = hoverTime;
		if (target === null || !previewMedia || !previewMedia.videoWidth) return;
		clearTimeout(previewTimer);
		const time = clamp(target, 0, Math.max(0, duration - 0.05));
		previewTimer = setTimeout(() => {
			if (previewMedia && Math.abs(previewMedia.currentTime - time) > 0.08) {
				try {
					previewMedia.currentTime = time;
				} catch {
					// keep the previous frame
				}
			}
		}, 70);
	});

	$effect(() => {
		return () => {
			clearInterval(sleepTimer);
			clearTimeout(previewTimer);
			stopTimeLoop();
			window.removeEventListener('pointermove', onSeekWindowMove);
			window.removeEventListener('pointerup', onSeekWindowUp);
			window.removeEventListener('pointercancel', onSeekWindowUp);
			if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
			void audioCtx?.close().catch(() => {});
		};
	});

	$effect(() => {
		const onChange = () => {
			fullscreen = document.fullscreenElement === container;
			if (!fullscreen) rotated = false;
		};
		document.addEventListener('fullscreenchange', onChange);
		return () => document.removeEventListener('fullscreenchange', onChange);
	});

	$effect(() => {
		return () => saveProgress(false);
	});

	function wakeControls() {
		controlsVisible = true;
		clearTimeout(hideTimer);
		if (playing) {
			hideTimer = setTimeout(() => {
				if (!settingsOpen && !seeking) controlsVisible = false;
			}, 2800);
		}
	}

	function stopTimeLoop() {
		if (timeRaf !== null) {
			cancelAnimationFrame(timeRaf);
			timeRaf = null;
		}
	}

	function tickDisplayTime() {
		if (!videoEl) {
			timeRaf = null;
			return;
		}
		displayTime = videoEl.currentTime;
		if (!videoEl.paused && !videoEl.ended) {
			timeRaf = requestAnimationFrame(tickDisplayTime);
		} else {
			timeRaf = null;
		}
	}

	function startTimeLoop() {
		if (timeRaf !== null) return;
		timeRaf = requestAnimationFrame(tickDisplayTime);
	}

	function startViewSession() {
		if (!viewSessionId || live) return;
		fetch('/api/analytics/view-session', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ videoId, sessionId: viewSessionId, seconds: 0, source: 'watch' }),
			keepalive: true
		}).catch(() => {});
	}

	async function onCanPlay() {
		waiting = false;
		if (videoEl) {
			if (Number.isFinite(videoEl.duration)) duration = videoEl.duration;
			// Метаданные могли загрузиться до гидратации — дублируем определение качества здесь.
			videoQualityHeight = Math.min(videoEl.videoWidth || 0, videoEl.videoHeight || 0);
		}
		if (started || !videoEl) return;
		started = true;
		try {
			await videoEl.play();
		} catch {
			if (!videoEl) return;
			muted = true;
			autoMuted = true;
			videoEl.muted = true;
			videoEl.play().catch(() => {});
		}
	}

	async function togglePlay() {
		if (!videoEl) return;
		if (videoEl.paused) {
			try {
				await videoEl.play();
			} catch {
				muted = true;
				autoMuted = true;
				videoEl.muted = true;
				videoEl.play().catch(() => {});
			}
		} else {
			videoEl.pause();
		}
		wakeControls();
	}

	function onLoadedMetadata() {
		if (!videoEl) return;
		duration = Number.isFinite(videoEl.duration) ? videoEl.duration : 0;
		// «HD» — это короткая сторона кадра (как в качестве видео), а не высота:
		// так вертикальные ролики не получают бейдж только из-за большой высоты.
		videoQualityHeight = Math.min(videoEl.videoWidth || 0, videoEl.videoHeight || 0);
		if (!resumed && initialProgress > 3 && initialProgress < duration - 5) {
			videoEl.currentTime = initialProgress;
		}
		resumed = true;
		displayTime = videoEl.currentTime;
		// Телефон держим vertically, а ролик горизонтальный — сразу разворачиваем его
		// в альбомный полный экран. Это адаптация только для мобильных.
		if (
			isPhone() &&
			window.innerWidth < window.innerHeight &&
			videoEl.videoWidth > videoEl.videoHeight &&
			autoRotatedFor !== src
		) {
			autoRotatedFor = src;
			rotated = true;
		}
	}

	function onTimeUpdate() {
		if (!videoEl) return;
		const telemetryNow = videoEl.currentTime;
		if (!videoEl.paused && !document.hidden && lastTelemetryTime > 0) {
			const delta = telemetryNow - lastTelemetryTime;
			if (delta > 0 && delta <= 1.5) pendingWatchedSeconds += delta;
		}
		lastTelemetryTime = telemetryNow;
		currentTime = videoEl.currentTime;
		displayTime = videoEl.currentTime;
		playing = !videoEl.paused;
		if (playing) startTimeLoop();
		waiting = false;
		if (duration <= 0 && Number.isFinite(videoEl.duration)) duration = videoEl.duration;
		if (videoEl.buffered.length > 0 && duration > 0) {
			buffered = (videoEl.buffered.end(videoEl.buffered.length - 1) / duration) * 100;
		}
		if (pendingWatchedSeconds >= 10 && Date.now() - lastTelemetrySentAt >= 9000) {
			const seconds = Math.floor(pendingWatchedSeconds);
			pendingWatchedSeconds -= seconds;
			lastTelemetrySentAt = Date.now();
			fetch('/api/analytics/view-session', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ videoId, sessionId: viewSessionId, seconds, source: 'watch' }),
				keepalive: true
			}).catch(() => {});
		}
		if (videoEl.currentTime - lastSaved > 10) {
			lastSaved = videoEl.currentTime;
			saveProgress(false);
		}
	}

	function saveProgress(completed: boolean) {
		if (live || !videoId) return;
		const payload = JSON.stringify({ videoId, progress: Math.floor(currentTime), completed });
		fetch('/api/progress', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: payload,
			keepalive: true
		}).catch(() => {});
	}

	function seekTo(clientX: number) {
		if (!seekBar || !videoEl || duration <= 0) return;
		const rect = seekBar.getBoundingClientRect();
		const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
		videoEl.currentTime = ratio * duration;
		currentTime = videoEl.currentTime;
		displayTime = videoEl.currentTime;
	}

	function onSeekWindowMove(event: PointerEvent) {
		if (!seeking) return;
		seekTo(event.clientX);
		if (!seekBar || duration <= 0) return;
		const rect = seekBar.getBoundingClientRect();
		const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1);
		hoverTime = ratio * duration;
		hoverX = ratio * rect.width;
	}

	function onSeekWindowUp() {
		if (!seeking) return;
		seeking = false;
		window.removeEventListener('pointermove', onSeekWindowMove);
		wakeControls();
	}

	function onSeekPointerDown(event: PointerEvent) {
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		seeking = true;
		seekTo(event.clientX);
		window.addEventListener('pointermove', onSeekWindowMove);
		window.addEventListener('pointerup', onSeekWindowUp);
		window.addEventListener('pointercancel', onSeekWindowUp);
	}

	function onSeekPointerMove(event: PointerEvent) {
		if (live || !seekBar || duration <= 0 || seeking) return;
		const rect = seekBar.getBoundingClientRect();
		const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1);
		hoverTime = ratio * duration;
		hoverX = ratio * rect.width;
	}

	function onVolumeInput(event: Event) {
		const value = Number((event.currentTarget as HTMLInputElement).value);
		volume = value;
		muted = value === 0;
		autoMuted = false;
		localStorage.setItem('vuetube:volume', String(value));
	}

	function toggleMute() {
		muted = !muted;
		autoMuted = false;
		if (!muted && volume === 0) volume = 0.6;
	}

	function toggleSubtitles() {
		subtitles = !subtitles;
		localStorage.setItem(`vuetube:subtitles:${videoId}`, subtitles ? 'on' : 'off');
	}

	function minimizeToHome() {
		if (!videoEl || live) return;
		miniPlayer.open({
			id: videoId,
			src: selectedQualityUrl || src,
			poster: poster ?? null,
			title,
			time: videoEl.currentTime,
			muted: videoEl.muted
		});
		videoEl.pause();
		rotated = false;
		pullY = 0;
		goto('/');
	}

	function onPlayerTouchStart(event: TouchEvent) {
		if (!isPhone() || rotated || live || event.touches.length !== 1) return;
		const target = event.target as HTMLElement | null;
		if (target?.closest('button, input, .control-dock, .subtitle-overlay, .short-menu')) return;
		const touch = event.touches[0];
		pullStartY = touch.clientY;
		pullStartX = touch.clientX;
		pullDragging = true;
		pullSettling = false;
	}

	function onPlayerTouchMove(event: TouchEvent) {
		if (!pullDragging) return;
		const touch = event.touches[0];
		if (!touch) return;
		const dy = touch.clientY - pullStartY;
		const dx = touch.clientX - pullStartX;
		if (Math.abs(dx) > 20 && Math.abs(dx) > Math.abs(dy)) {
			pullDragging = false;
			pullY = 0;
			return;
		}
		pullY = dy > 0 ? dy * 0.7 : Math.max(dy * 0.15, -30);
		if (pullY > 3) event.preventDefault();
	}

	function onPlayerTouchEnd() {
		if (!pullDragging) return;
		pullDragging = false;
		if (pullY > 110) {
			minimizeToHome();
			return;
		}
		pullSettling = true;
		pullY = 0;
		setTimeout(() => (pullSettling = false), 300);
	}

	async function toggleFullscreen() {
		try {
			if (rotated || document.fullscreenElement) {
				rotated = false;
				if (document.fullscreenElement) await document.exitFullscreen();
				return;
			}
			// На телефоне горизонтальное видео разворачиваем в альбомный режим:
			// системный fullscreen сам не поворачивает экран в portrait-положении.
			const phone =
				typeof window !== 'undefined' && window.innerWidth < 768 && window.innerWidth < window.innerHeight;
			const landscapeVideo = Boolean(videoEl && videoEl.videoWidth > videoEl.videoHeight);
			if (phone && landscapeVideo) rotated = true;
			await container?.requestFullscreen();
			if (rotated) {
				try {
					await (screen.orientation as { lock?: (value: string) => Promise<void> } | undefined)?.lock?.('landscape');
				} catch {
					// not supported — CSS rotation is used instead
				}
			}
		} catch {
			rotated = false;
		}
	}

	function setRate(value: number) {
		rate = value;
		settingsView = 'main';
	}

	$effect(() => {
		if (live) return;
		let cancelled = false;
		fetch(`/api/videos/${videoId}/qualities`)
			.then((res) => (res.ok ? res.json() : null))
			.then((data: { qualities: QualityOption[] } | null) => {
				if (cancelled || !data?.qualities?.length) return;
				availableQualities = data.qualities;
				const source =
					data.qualities.find((item) => item.source) ??
					data.qualities.find((item) => item.url === src) ??
					data.qualities[data.qualities.length - 1];
				if (source) {
					qualityChoice = source.quality;
					selectedQualityUrl = source.url;
				}
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	});

	function setQuality(option: QualityOption) {
		if (!videoEl) return;
		if (option.url === selectedQualityUrl) {
			settingsView = 'main';
			settingsOpen = false;
			return;
		}
		const el = videoEl;
		const time = el.currentTime;
		const wasPlaying = !el.paused;
		waiting = true;
		error = false;
		el.src = option.url;
		el.load();
		el.addEventListener(
			'loadedmetadata',
			() => {
				if (time > 0 && time < (Number.isFinite(el.duration) ? el.duration : 0)) el.currentTime = time;
				if (wasPlaying) el.play().catch(() => {});
			},
			{ once: true }
		);
		selectedQualityUrl = option.url;
		qualityChoice = option.quality;
		settingsView = 'main';
		settingsOpen = false;
		announce(`Качество ${option.quality}`);
	}

	let clickTimer: ReturnType<typeof setTimeout> | undefined;

	function onVideoClick() {
		clearTimeout(clickTimer);
		clickTimer = setTimeout(() => togglePlay(), 200);
	}

	function onVideoDoubleClick() {
		clearTimeout(clickTimer);
		toggleFullscreen();
	}

	function onKeydown(event: KeyboardEvent) {
		if (!videoEl) return;
		const target = event.target as HTMLElement;
		if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;

		switch (event.key) {
			case ' ':
			case 'k':
				event.preventDefault();
				togglePlay();
				break;
			case 'ArrowRight':
				event.preventDefault();
				videoEl.currentTime = clamp(videoEl.currentTime + 5, 0, duration);
				break;
			case 'ArrowLeft':
				event.preventDefault();
				videoEl.currentTime = clamp(videoEl.currentTime - 5, 0, duration);
				break;
			case 'ArrowUp':
				event.preventDefault();
				volume = clamp(volume + 0.1, 0, 1);
				muted = false;
				break;
			case 'ArrowDown':
				event.preventDefault();
				volume = clamp(volume - 0.1, 0, 1);
				break;
			case 'm':
				toggleMute();
				break;
			case 'f':
				toggleFullscreen();
				break;
		}
		wakeControls();
	}

	const speeds = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
</script>

<div
	bind:this={container}
	class="player group relative aspect-video w-full overflow-hidden bg-black select-none {edgeToEdge ? '' : 'rounded-[20px] 2xl:rounded-[28px]'}"
	class:rotated={rotated}
	class:pull-settling={pullSettling}
	class:is-playing={playing}
	style={rotated ? '' : `transform: translate3d(0, ${pullY}px, 0) scale(${1 - Math.min(pullY / 1400, 0.06)})`}
	ontouchstart={onPlayerTouchStart}
	ontouchmove={onPlayerTouchMove}
	ontouchend={onPlayerTouchEnd}
	ontouchcancel={onPlayerTouchEnd}
	onpointermove={wakeControls}
	onpointerleave={() => playing && (controlsVisible = false)}
	onkeydown={onKeydown}
	tabindex="-1"
	role="region"
	aria-label="Видеоплеер"
>
	<video
		bind:this={videoEl}
		src={live ? undefined : src}
		poster={poster ?? undefined}
		autoplay
		playsinline
		class="h-full w-full object-contain"
		preload="auto"
		onloadedmetadata={onLoadedMetadata}
		ontimeupdate={onTimeUpdate}
		onplay={() => {
			playing = true;
			ended = false;
			waiting = false;
			startViewSession();
			startTimeLoop();
			wakeControls();
			announce('Воспроизведение');
		}}
		onpause={() => {
			playing = false;
			controlsVisible = true;
			clearTimeout(hideTimer);
			stopTimeLoop();
			if (videoEl) displayTime = videoEl.currentTime;
			saveProgress(false);
			announce('Пауза');
		}}
		onended={() => {
			playing = false;
			ended = true;
			controlsVisible = true;
			stopTimeLoop();
			if (videoEl) displayTime = videoEl.currentTime;
			saveProgress(true);
			if (autoOff) {
				clearInterval(sleepTimer);
				autoOff = false;
				sleepLeft = 0;
			}
			announce('Видео завершено');
		}}
		onwaiting={() => (waiting = true)}
		onplaying={() => (waiting = false)}
		oncanplay={onCanPlay}
		onerror={() => {
			error = true;
			waiting = false;
		}}
		onclick={onVideoClick}
		ondblclick={onVideoDoubleClick}
	></video>

	{#if rotated}
		<button class="rotate-exit" onclick={() => (rotated = false)} aria-label="Выйти из полного экрана" title="Вернуться">
			<Icon name="x" size={18} strokeWidth={2.6} />
		</button>
	{/if}

	{#if waiting && !error && !playing}
		<div class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
			<div class="loader-ring"></div>
		</div>
	{/if}

	{#if error}
		<div class="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/85 px-6 text-center text-white backdrop-blur-md">
			<span class="flex h-14 w-14 items-center justify-center rounded-[16px] bg-white/10">
				<Icon name="info" size={28} strokeWidth={2.6} />
			</span>
			<p class="text-[15px] font-semibold">Не удалось воспроизвести видео</p>
			<p class="max-w-sm text-[12px] text-white/60">Файл повреждён, перемещён или формат не поддерживается браузером.</p>
		</div>
	{/if}

	{#if autoMuted && playing && !error}
		<button
			class="absolute top-3 left-3 z-20 inline-flex items-center gap-2 rounded-[12px] bg-black/65 px-3.5 py-2 text-[12px] font-semibold text-white backdrop-blur-md transition duration-200 hover:bg-black/85"
			onclick={toggleMute}
			transition:fly={{ y: -8, duration: 200 }}
		>
			<Icon name="volumeX" size={17} strokeWidth={2.6} />
			Включить звук
		</button>
	{/if}

	{#if !playing && !error && !waiting}
		<button
			class="absolute inset-0 z-10 flex items-center justify-center"
			onclick={togglePlay}
			aria-label="Воспроизвести"
			transition:scale={{ duration: 220, start: 0.85 }}
		>
			<span class="center-play" in:scale={{ duration: 260, start: 0.7 }}>
				<Icon name={ended ? 'history' : 'play'} size={72} filled={!ended} strokeWidth={2.2} />
			</span>
		</button>
	{/if}

	{#if subtitles && subtitleCues.length}
		{@const activeCue = subtitleCues.find((cue) => currentTime >= cue.start && currentTime < cue.end)}
		{#if activeCue}
			<div
				class="subtitle-overlay absolute z-20 max-w-[85%] cursor-move select-none rounded-[14px] border border-white/10 bg-black/35 px-5 py-2.5 text-center text-[20px] font-semibold leading-snug tracking-[0.01em] text-white shadow-[0_10px_30px_rgba(0,0,0,0.5)] backdrop-blur-md transition-colors duration-200 hover:bg-black/50"
				style="left:{subtitlePos.x}%; top:{subtitlePos.y}%; transform:translate(-50%, -50%); text-shadow:0 2px 8px rgba(0,0,0,0.95);"
				onpointerdown={onSubtitlePointerDown}
				onpointermove={onSubtitlePointerMove}
				onpointerup={onSubtitlePointerUp}
				role="status"
				aria-live="polite"
			>
				{activeCue.text}
			</div>
		{/if}
	{/if}

	<div
		class="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-44 bg-gradient-to-t from-black/80 via-black/25 to-transparent transition-opacity duration-300"
		class:opacity-0={!controlsVisible}
		class:opacity-100={controlsVisible}
	></div>

	<!-- Тонкая полоса прогресса остаётся видимой, когда основные элементы управления скрыты. -->
	<div
		class="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[3px] overflow-hidden bg-black/25 transition-opacity duration-500"
		class:opacity-0={controlsVisible || !playing}
		class:opacity-100={!controlsVisible && playing}
		aria-hidden="true"
	>
		<div class="absolute inset-y-0 left-0 bg-white/75 shadow-[0_0_10px_rgba(255,255,255,0.55)]" style="width:{playedPercent}%"></div>
	</div>

	<div
		class="control-dock absolute inset-x-4 bottom-3 z-20 text-white transition-all duration-300 sm:inset-x-5"
		class:opacity-0={!controlsVisible}
		class:translate-y-3={!controlsVisible}
		class:pointer-events-none={!controlsVisible}
	>
		<div
			bind:this={seekBar}
			class="group/seek relative flex h-7 touch-none cursor-pointer items-center"
			onpointerdown={live ? undefined : onSeekPointerDown}
			onpointermove={onSeekPointerMove}
			onpointerleave={() => (hoverTime = null)}
			role="slider"
			aria-label="Позиция видео"
			aria-valuemin={0}
			aria-valuemax={Math.floor(duration)}
			aria-valuenow={Math.floor(currentTime)}
			tabindex="0"
		>
			<div class="seek-track relative h-1.5 w-full rounded-full bg-white/20 shadow-[inset_0_1px_2px_rgba(0,0,0,0.6)] transition-all duration-200 group-hover/seek:h-2" class:h-2={seeking}>
				<div class="seek-buffer absolute inset-y-0 left-0 rounded-full bg-white/25" style="width:{buffered}%"></div>
				<div class="seek-progress absolute inset-y-0 left-0 rounded-full bg-linear-to-r from-white/80 to-white shadow-[0_0_12px_rgba(255,255,255,0.35)]" style="width:{playedPercent}%"></div>
				<div
					class="seek-thumb absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_2px_12px_rgba(0,0,0,0.85),0_0_0_4px_rgba(255,255,255,0.1)] transition-transform duration-200 group-hover/seek:scale-125"
					class:scale-150={seeking}
					style="left:{playedPercent}%"
				></div>
			</div>

			{#if hoverTime !== null}
				<div
					class="pointer-events-none absolute -top-30 -translate-x-1/2 overflow-hidden rounded-[14px] border border-white/12 bg-black/70 shadow-[0_18px_45px_rgba(0,0,0,0.7)] backdrop-blur-xl"
					style="left:{clamp(hoverX, 84, (seekBar?.clientWidth ?? 300) - 84)}px"
					transition:fly={{ y: 8, duration: 160 }}
				>
					{#if previewUrl}
						<img src={previewUrl} alt="" class="h-[84px] w-[150px] object-cover brightness-105" />
					{:else}
						<div class="h-[84px] w-[150px] animate-pulse bg-white/10"></div>
					{/if}
					<div class="border-t border-white/10 bg-gradient-to-b from-white/8 to-transparent px-2 py-1.5 text-center text-[11px] font-bold tabular-nums tracking-wide text-white">
						{formatDuration(hoverTime)}
					</div>
				</div>
			{/if}
		</div>

		<div class="mt-1.5 flex items-center gap-2">
			<button class="play-toggle control-pod play-pod" onclick={togglePlay} aria-label={playing ? 'Пауза' : 'Играть'} title={playing ? 'Пауза (K)' : 'Играть (K)'}>
				<Icon name={playing ? 'pause' : 'play'} size={28} filled strokeWidth={2.6} />
			</button>

			<div class="control-pod volume-pod group/volume hidden items-center sm:flex">
				<button class="ctrl-btn" onclick={toggleMute} aria-label={muted ? 'Включить звук' : 'Выключить звук'} title="Звук (M)">
					<Icon name={muted || volume === 0 ? 'volumeX' : 'volume'} size={20} strokeWidth={2.6} />
				</button>
				<input
					type="range"
					min="0"
					max="1"
					step="0.01"
					value={muted ? 0 : volume}
					oninput={onVolumeInput}
					style="--volume: {(muted ? 0 : volume) * 100}%"
					class="volume-range h-1 w-0 cursor-pointer appearance-none rounded-full opacity-0 transition-all duration-300 group-hover/volume:w-20 group-hover/volume:opacity-100 group-focus-within/volume:w-20 group-focus-within/volume:opacity-100"
					aria-label="Громкость"
				/>
			</div>

			<div class="control-pod time-pod flex">
				{#if live}
					<span class="inline-flex items-center gap-1.5 text-[11px] font-bold text-white">
						<span class="h-1.5 w-1.5 rounded-full bg-red-500"></span>LIVE
					</span>
				{:else}
					<span class="time-label text-[12px] font-bold tabular-nums text-white">
						{formatDuration(displayTime)} <span class="text-white/45">/ {formatDuration(duration)}</span>
					</span>
				{/if}
			</div>

			<div class="control-pod right-pod ml-auto flex">
				{#if ended}
					<button class="ctrl-pill" onclick={() => { if (videoEl) { videoEl.currentTime = 0; videoEl.play(); } }}>
						<Icon name="history" size={16} strokeWidth={2.6} />
						Смотреть снова
					</button>
				{/if}

				<div class="relative" use:clickOutside={() => (settingsOpen = false)}>
					<button
						class="ctrl-btn relative"
						onclick={() => {
							settingsOpen = !settingsOpen;
							if (settingsOpen) settingsView = 'main';
						}}
						aria-label="Настройки плеера"
						title="Настройки"
					>
						<Icon name="settings" size={22} strokeWidth={2.6} />
						{#if isHd}
							<span class="hd-badge" aria-hidden="true">HD</span>
						{/if}
					</button>

					{#if settingsOpen}
						<div class="settings-panel absolute right-0 bottom-12 w-[300px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[20px] border border-white/12 bg-linear-to-b from-white/8 to-black/55 p-1.5 text-white shadow-[0_22px_60px_-12px_rgba(0,0,0,0.85)] backdrop-blur-2xl" transition:fly={{ y: 10, duration: 180 }}>
							{#if settingsView === 'main'}
								<div class="set-row">
									<Icon name="volume" size={19} strokeWidth={2.6} />
									<span class="set-label">Постоянный уровень громкости</span>
									<button class="switch" class:switch-on={normalize} onclick={() => toggleAudio('normalize')} aria-label="Постоянный уровень громкости"><span></span></button>
								</div>
								<div class="set-row">
									<Icon name="mic" size={19} strokeWidth={2.6} />
									<span class="set-label">Усиление голоса</span>
									<button class="switch" class:switch-on={voiceBoost} onclick={() => toggleAudio('voiceBoost')} aria-label="Усиление голоса"><span></span></button>
								</div>
								<div class="set-row">
									<Icon name="bell" size={19} strokeWidth={2.6} />
									<span class="set-label">Анонсаторы</span>
									<button class="switch" class:switch-on={announcer} onclick={toggleAnnouncer} aria-label="Анонсаторы"><span></span></button>
								</div>
								<div class="my-1 h-px bg-white/10"></div>
								<button class="set-nav" onclick={() => (settingsView = 'subtitles')}>
									<Icon name="captions" size={19} strokeWidth={2.6} />
									<span class="set-label">Субтитры</span>
									<span class="set-value">{subtitles ? 'Вкл.' : 'Выкл.'}</span>
									<Icon name="chevronRight" size={16} strokeWidth={2.6} />
								</button>
								<button class="set-nav" onclick={toggleAutoOff}>
									<Icon name="clock" size={19} strokeWidth={2.6} />
									<span class="set-label">Автовыключение</span>
									<span class="set-value">{autoOff ? formatDuration(sleepLeft) : 'Выкл.'}</span>
									<Icon name="chevronRight" size={16} strokeWidth={2.6} />
								</button>
								<button class="set-nav" onclick={() => (settingsView = 'speed')}>
									<Icon name="clock" size={19} strokeWidth={2.6} />
									<span class="set-label">Скорость воспроизведения</span>
									<span class="set-value">{rate === 1 ? 'Обычная' : `${rate}×`}</span>
									<Icon name="chevronRight" size={16} strokeWidth={2.6} />
								</button>
								{#if !live}
									<button class="set-nav" onclick={() => (settingsView = 'quality')}>
										<Icon name="settings" size={19} strokeWidth={2.6} />
										<span class="set-label">Качество</span>
										<span class="set-value">{qualityChoice}</span>
										<Icon name="chevronRight" size={16} strokeWidth={2.6} />
									</button>
								{/if}
							{:else if settingsView === 'speed'}
								<button class="set-nav" onclick={() => (settingsView = 'main')}>
									<Icon name="arrowLeft" size={18} strokeWidth={2.6} />
									<span class="set-label font-bold">Скорость воспроизведения</span>
								</button>
								<div class="my-1 h-px bg-white/10"></div>
								{#each speeds as speed (speed)}
									<button class="set-nav" onclick={() => setRate(speed)}>
										<span class="set-label">{speed === 1 ? 'Обычная' : `${speed}×`}</span>
										{#if rate === speed}<Icon name="check" size={16} strokeWidth={2.6} />{/if}
									</button>
								{/each}
							{:else if settingsView === 'subtitles'}
								<button class="set-nav" onclick={() => (settingsView = 'main')}>
									<Icon name="arrowLeft" size={18} strokeWidth={2.6} />
									<span class="set-label font-bold">Субтитры</span>
								</button>
								<div class="my-1 h-px bg-white/10"></div>
								<div class="set-row">
									<Icon name="captions" size={19} strokeWidth={2.6} />
									<span class="set-label">Показывать</span>
									<button
										class="switch"
										class:switch-on={subtitles}
										onclick={toggleSubtitles}
										aria-label="Показывать субтитры"
									><span></span></button>
								</div>
								{#if canEdit && subtitleDraft}
									<div class="px-2 pb-2">
										<span class="mb-1.5 block text-[11px] font-semibold text-white/60">Текст субтитров — можно исправить</span>
										<textarea
											bind:value={subtitleDraft}
											rows="5"
											class="w-full resize-y rounded-[10px] bg-white/10 px-2.5 py-2 font-mono text-[10px] leading-snug text-white outline-none"
										></textarea>
										<button
											class="mt-2 w-full rounded-[10px] bg-white/15 py-1.5 text-[12px] font-semibold transition hover:bg-white/25 disabled:opacity-50"
											onclick={saveSubtitles}
											disabled={savingSubtitles}
										>
											{savingSubtitles ? 'Сохраняем…' : 'Сохранить'}
										</button>
									</div>
								{/if}
							{:else}
								<button class="set-nav" onclick={() => (settingsView = 'main')}>
									<Icon name="arrowLeft" size={18} strokeWidth={2.6} />
									<span class="set-label font-bold">Качество</span>
								</button>
								<div class="my-1 h-px bg-white/10"></div>
								{#each availableQualities as item (item.url)}
									<button class="set-nav" onclick={() => setQuality(item)}>
										<span class="set-label">
											{item.quality}
											{#if !item.source}<span class="block text-[10px] font-normal text-white/40">для медленного интернета</span>{/if}
										</span>
										{#if item.width && item.height}
											<span class="set-value tabular-nums">{item.width}×{item.height}</span>
										{/if}
										{#if selectedQualityUrl === item.url}<Icon name="check" size={16} strokeWidth={2.6} />{/if}
									</button>
								{/each}
							{/if}
						</div>
					{/if}
				</div>

				<button
					class="ctrl-btn"
					class:is-active={subtitles && subtitleCues.length > 0}
					onclick={toggleSubtitles}
					aria-label={subtitles ? 'Выключить субтитры' : 'Включить субтитры'}
					title={!subtitlesFound && subtitleCues.length === 0 ? 'Субтитры недоступны' : subtitles ? 'Выключить субтитры' : 'Включить субтитры'}
					disabled={!subtitlesFound && subtitleCues.length === 0}
				>
					<Icon name="captions" size={20} strokeWidth={2.6} />
				</button>

				{#if ontheater}
					<button class="ctrl-btn theater-btn" onclick={ontheater} aria-label="Широкий режим" title="Широкий режим">
						<Icon name="theater" size={20} strokeWidth={2.6} />
					</button>
				{/if}

				<button class="ctrl-btn" onclick={toggleFullscreen} aria-label={fullscreen || rotated ? 'Выйти из полноэкранного режима' : 'На весь экран'} title="Полный экран (F)">
					<Icon name={fullscreen || rotated ? 'exitFullscreen' : 'fullscreen'} size={20} strokeWidth={2.6} />
				</button>
			</div>
		</div>
	</div>
</div>

<style>
	.player:fullscreen {
		aspect-ratio: auto;
		border-radius: 0;
	}
	.player:fullscreen video {
		height: 100%;
		width: 100%;
	}
	.player:fullscreen .control-dock {
		inset-inline: 24px;
		bottom: 24px;
	}

	.player.pull-settling {
		transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.rotate-exit {
		position: absolute;
		top: 12px;
		left: 12px;
		z-index: 30;
		display: inline-flex;
		height: 34px;
		width: 34px;
		align-items: center;
		justify-content: center;
		border-radius: 999px;
		background: rgb(0 0 0 / 0.6);
		color: #fff;
		backdrop-filter: blur(10px);
		filter: drop-shadow(0 2px 6px rgb(0 0 0 / 0.8));
	}

	@media (max-width: 767px) {
		.player { touch-action: pan-x; }
		.player.rotated { touch-action: auto; }
	}

	/* Поворот экрана на телефоне для горизонтальных роликов. */
	@media (max-width: 767px) {
		.player.rotated {
			position: fixed;
			z-index: 9999;
			top: 50%;
			left: 50%;
			width: 100dvh;
			height: 100vw;
			min-height: 100vw;
			max-width: none;
			aspect-ratio: auto;
			border-radius: 0;
			transform: translate(-50%, -50%) rotate(90deg);
			transform-origin: center;
		}
		.player.rotated video {
			object-fit: contain;
		}
		.player.rotated:fullscreen {
			inset: 0;
		}
	}

	@media (max-width: 767px) and (orientation: landscape) {
		.player.rotated {
			inset: 0;
			top: 0;
			left: 0;
			width: 100vw;
			height: 100dvh;
			min-height: 0;
			transform: none;
		}
	}

	/* Отдельные тёмные островки управления: без стекла и без панелей под каждой иконкой. */
	.control-pod {
		height: 48px;
		align-items: center;
		border-radius: 999px;
		background: rgb(0 0 0 / 0.52);
		color: #fff;
		box-shadow: 0 10px 26px -18px rgb(0 0 0 / 0.9);
	}

	.play-pod {
		width: 48px;
		flex: none;
		justify-content: center;
		padding: 0;
	}

	.volume-pod {
		padding: 4px;
	}

	.time-pod {
		padding: 0 16px;
	}

	.right-pod {
		gap: 0;
		padding: 4px;
	}

	.ctrl-btn {
		display: inline-flex;
		height: 40px;
		width: 40px;
		flex: none;
		align-items: center;
		justify-content: center;
		border-radius: 999px;
		color: rgb(255 255 255 / 0.86);
		filter: drop-shadow(0 2px 5px rgb(0 0 0 / 0.7));
		transition: color 0.18s ease, transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), filter 0.18s ease;
	}
	.ctrl-btn:hover {
		color: #fff;
		transform: scale(1.12);
		filter: drop-shadow(0 0 7px rgb(255 255 255 / 0.5));
	}
	.ctrl-btn:active {
		transform: scale(0.94);
	}
	.ctrl-btn.is-active {
		color: #fff;
		filter: drop-shadow(0 0 7px rgb(255 255 255 / 0.5));
	}
	.ctrl-btn:disabled {
		opacity: 0.32;
		pointer-events: none;
	}
	.ctrl-btn:focus-visible,
	.play-toggle:focus-visible,
	.volume-range:focus-visible {
		outline: 2px solid rgb(255 255 255 / 0.85);
		outline-offset: 2px;
	}

	.play-toggle {
		display: inline-flex;
		height: 48px;
		width: 48px;
		align-items: center;
		justify-content: center;
		color: #fff;
		filter: drop-shadow(0 4px 10px rgb(0 0 0 / 0.95));
		transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1), filter 0.2s ease;
	}
	.play-toggle:hover {
		transform: scale(1.06);
		filter: drop-shadow(0 6px 16px rgb(0 0 0 / 1));
	}
	.play-toggle:active {
		transform: scale(0.94);
	}

	.volume-range {
		-webkit-appearance: none;
		appearance: none;
		border-radius: 999px;
		background: linear-gradient(
			to right,
			#fff var(--volume, 60%),
			rgb(255 255 255 / 0.28) var(--volume, 60%)
		);
	}
	.volume-range::-webkit-slider-thumb {
		-webkit-appearance: none;
		height: 12px;
		width: 12px;
		border: 0;
		border-radius: 999px;
		background: #fff;
		box-shadow: 0 1px 4px rgb(0 0 0 / 0.55);
	}
	.volume-range::-moz-range-thumb {
		height: 12px;
		width: 12px;
		border: 0;
		border-radius: 999px;
		background: #fff;
		box-shadow: 0 1px 4px rgb(0 0 0 / 0.55);
	}
	.volume-range::-moz-range-track {
		background: transparent;
	}

	@media (max-width: 639px) {
		.control-pod {
			height: 44px;
		}
		.play-pod {
			width: 44px;
		}
		.play-toggle {
			height: 44px;
			width: 44px;
		}
		.ctrl-btn {
			height: 36px;
			width: 36px;
		}
		.right-pod {
			padding: 4px;
		}
		.time-pod {
			padding: 0 12px;
		}
		.theater-btn {
			display: none;
		}
	}

	.hd-badge {
		position: absolute;
		top: -1px;
		right: -5px;
		display: inline-flex;
		height: 15px;
		align-items: center;
		justify-content: center;
		border-radius: 4px;
		background: #e11d2e;
		padding: 0 4px;
		color: #fff;
		font-size: 9px;
		font-weight: 800;
		line-height: 1;
		letter-spacing: 0.01em;
		box-shadow: 0 2px 8px rgb(0 0 0 / 0.45);
	}

	.time-label,
	.seek-track,
	.ctrl-pill {
		text-shadow: 0 1px 6px rgb(0 0 0 / 0.9);
	}

	.set-row,
	.set-nav {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 12px;
		min-height: 40px;
		border-radius: 11px;
		padding: 8px 10px;
		text-align: left;
		transition: background-color 0.18s ease;
	}
	.set-nav:hover,
	.set-row:hover {
		background: rgb(255 255 255 / 0.1);
	}
	.set-label {
		flex: 1;
		min-width: 0;
		font-size: 13px;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.set-value {
		flex-shrink: 0;
		font-size: 12px;
		font-weight: 600;
		color: rgb(255 255 255 / 0.55);
	}
	.switch {
		display: inline-flex;
		align-items: center;
		width: 38px;
		height: 22px;
		flex-shrink: 0;
		border-radius: 999px;
		background: rgb(255 255 255 / 0.2);
		padding: 3px;
		transition: background-color 0.2s ease;
	}
	.switch span {
		height: 16px;
		width: 16px;
		border-radius: 999px;
		background: #fff;
		transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
	}
	.switch-on {
		background: #fff;
	}
	.switch-on span {
		background: #050505;
		transform: translateX(16px);
	}
	.seek-buffer {
		transition: width 0.45s cubic-bezier(0.22, 1, 0.36, 1);
		will-change: width;
	}

	.seek-progress {
		transition: width 0.18s ease-out;
		will-change: width;
	}

	.seek-thumb {
		box-shadow:
			0 2px 12px rgb(0 0 0 / 0.85),
			0 0 0 4px rgb(255 255 255 / 0.1);
		transition: left 0.18s ease-out, transform 0.2s ease;
		will-change: left;
	}

	/* Во время воспроизведения полоса обновляется каждый кадр — CSS-переход только мешал бы. */
	.player.is-playing .seek-progress,
	.player.is-playing .seek-thumb {
		transition: transform 0.2s ease;
	}

	.ctrl-pill {
		display: inline-flex;
		height: 36px;
		align-items: center;
		gap: 8px;
		border-radius: 10px;
		padding: 0 12px;
		font-size: 12px;
		font-weight: 700;
		transition: background-color 0.18s ease, transform 0.18s ease;
	}
	.ctrl-pill:hover {
		background: rgb(255 255 255 / 0.15);
	}
	.ctrl-pill:active {
		transform: scale(0.97);
	}

	.center-play {
		display: inline-flex;
		color: #fff;
		filter: drop-shadow(0 10px 30px rgb(0 0 0 / 0.95));
		animation: play-pop 0.4s cubic-bezier(0.16, 1, 0.3, 1) both;
		transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
	}
	.center-play:hover {
		transform: scale(1.12);
	}
	.center-play:active {
		transform: scale(0.94);
	}
	@keyframes play-pop {
		from {
			opacity: 0;
			transform: scale(0.7);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}

	.loader-ring {
		height: 48px;
		width: 48px;
		border-radius: 999px;
		border: 4px solid rgb(255 255 255 / 0.18);
		border-top-color: #fff;
		animation: spin 0.8s linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	input[type='range']::-webkit-slider-thumb {
		appearance: none;
		height: 14px;
		width: 14px;
		border-radius: 999px;
		background: #fff;
		box-shadow: 0 2px 8px rgb(0 0 0 / 0.5);
		cursor: pointer;
	}
</style>
