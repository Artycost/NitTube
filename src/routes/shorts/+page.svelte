<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { fly, fade } from 'svelte/transition';
	import Avatar from '#lib/components/Avatar.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import ShortIcon from '#lib/components/ShortIcon.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import FormattedDescription from '#lib/components/FormattedDescription.svelte';
	import CommentMenu from '#lib/components/CommentMenu.svelte';
	import VerifiedBadge from '#lib/components/VerifiedBadge.svelte';
	import { clickOutside } from '#lib/actions/clickOutside';
	import { toasts } from '#lib/stores/toast.svelte';
	import { settingsStore } from '#lib/stores/settings.svelte';
	import { searchStore } from '#lib/stores/search.svelte';
	import { formatCompact, formatViews, timeAgo } from '#lib/utils/format';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const user = $derived(page.data.user);

	const initialIndex = $derived(
		data.initialId ? Math.max(0, data.shorts.findIndex((s) => s.id === data.initialId)) : 0
	);
	let index = $state(0);
	let initialized = false;
	$effect(() => {
		if (!initialized && data.shorts.length) {
			index = initialIndex;
			initialized = true;
		}
	});

	let hiddenIds = $state<string[]>([]);
	let hiddenChannels = $state<string[]>([]);
	const visibleShorts = $derived(
		data.shorts.filter((s) => !hiddenIds.includes(s.id) && !hiddenChannels.includes(s.user.id))
	);
	const current = $derived(visibleShorts[index]);
	let videoEl = $state<HTMLVideoElement>();
	let viewSessionId = '';
	let lastTelemetryTime = 0;
	let pendingWatchedSeconds = 0;
	let lastTelemetrySentAt = 0;
	let frameEl = $state<HTMLDivElement>();
	let direction = $state(1);
	let touchStartY = $state(0);
	let touchStartX = $state(0);
	let touchStartTime = 0;
	let dragY = $state(0);
	let outgoingThumb = $state<string | null>(null);
	let isLandscape = $state(false);
	let dragging = $state(false);
	let dragSettling = $state(false);
	let suppressClick = $state(false);
	let commentsOpen = $state(false);
	let comments = $state<{ id: string; content: string; createdAt: string; likeCount: number; user: { name: string; image: string | null; id: string; verified?: boolean; creator?: boolean }; pinned?: boolean; replies: { id: string; content: string; createdAt: string; user: { name: string; image: string | null; id: string; verified?: boolean } }[] }[]>([]);
	let commentText = $state('');
	let replyTo = $state<string | null>(null);
	let replyText = $state('');
	let expandedReplies = $state<string[]>([]);
	let likedComments = $state<Record<string, boolean>>({});
	let dislikedComments = $state<Record<string, boolean>>({});
	let playing = $state(false);
	let liked = $state(false);
	let disliked = $state(false);
	let likeBurst = $state(false);
	let centerLikeBurst = $state(false);
	let subscribePulse = $state(false);
	let reposted = $state(false);
	let sheet = $state<'share' | 'repost' | null>(null);
	let likeCount = $state(0);
	let progress = $state(0);
	let shortTime = $state(0);
	let wheelLock = false;
	let subscribed = $state(false);
	let subscriberCount = $state(0);
	let subscribeLoading = $state(false);
	let menuOpen = $state(false);
	let menuView = $state<'main' | 'speed' | 'report'>('main');
	let rate = $state(1);
	let descriptionOpen = $state(false);
	let saved = $state(false);
	let captionsOn = $state(false);
	let shortCues = $state<{ start: number; end: number; text: string }[]>([]);
	let captionText = $state('');
	const isOwn = $derived(Boolean(user && current && user.id === current.user.id));

	// Шортсы играют со звуком, горизонтальные полные ролики — без звука.
	$effect(() => {
		if (!videoEl) return;
		videoEl.muted = isLandscape;
		videoEl.volume = 1;
	});

	$effect(() => {
		if (!current) return;
		viewSessionId = crypto.randomUUID();
		lastTelemetryTime = 0;
		pendingWatchedSeconds = 0;
		lastTelemetrySentAt = 0;
		fetch('/api/analytics/view-session', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ videoId: current.id, sessionId: viewSessionId, seconds: 0, source: 'short' }),
			keepalive: true
		}).catch(() => {});
		liked = false;
		centerLikeBurst = false;
		commentsOpen = false;
		comments = [];
		likeCount = current.likeCount;
		progress = 0;
		loadReaction();
		if (videoEl) {
			videoEl.currentTime = 0;
			videoEl.muted = isLandscape;
			videoEl.volume = 1;
			videoEl.play().catch(() => {});
		}
	});

	$effect(() => {
		if (index >= visibleShorts.length) index = Math.max(0, visibleShorts.length - 1);
	});

	$effect(() => {
		// Ориентацию определяем заново для каждого ролика.
		current?.id;
		isLandscape = false;
	});

	$effect(() => {
		if (!current) return;
		descriptionOpen = false;
		menuOpen = false;
		menuView = 'main';
		captionsOn = false;
		captionText = '';
		shortCues = [];
		saved = Boolean(localStorage.getItem(`vuetube:saved:${current.id}`));
		reposted = Boolean(localStorage.getItem(`vuetube:reposted:${current.id}`));
		likeBurst = false;
		subscribed = false;
		subscriberCount = 0;
		if (videoEl) videoEl.playbackRate = rate;
		if (!user || user.id === current.user.id) return;
		fetch(`/api/channels/${current.user.id}/subscribe`)
			.then((res) => (res.ok ? res.json() : null))
			.then((data: { subscribed?: boolean; count?: number } | null) => {
				if (data) {
					subscribed = Boolean(data.subscribed);
					subscriberCount = Number(data.count ?? 0);
				}
			})
			.catch(() => {});
		fetch(`/api/videos/${current.id}/subtitles`)
			.then((res) => (res.ok ? res.text() : ''))
			.then((text) => {
				if (!text) return;
				shortCues = parseShortVtt(text);
			})
			.catch(() => {});
	});

	let slideFrom: number | null = null;

	$effect(() => {
		const i = index;
		const el = frameEl;
		if (i < 0 || !el || !initialized) return;
		const height = typeof window !== 'undefined' ? window.innerHeight : 800;
		// Если листали пальцем — новый ролик выезжает с той стороны,
		// где уже был виден его край, без скачков.
		const from =
			slideFrom !== null ? slideFrom + (slideFrom < 0 ? height : -height) : direction * 120;
		slideFrom = null;
		el.animate(
			[
				{ transform: `translate3d(0, ${from}px, 0)` },
				{ transform: 'translate3d(0, 0, 0)' }
			],
			{ duration: 380, easing: 'cubic-bezier(0.22, 1.05, 0.3, 1)' }
		);
	});

	function shortUrl(i: number) {
		return `/shorts?v=${visibleShorts[i].id}`;
	}

	function syncIndexFromUrl() {
		const id = new URL(window.location.href).searchParams.get('v');
		if (!id) return;
		const i = visibleShorts.findIndex((s) => s.id === id);
		if (i >= 0 && i !== index) {
			direction = i > index ? 1 : -1;
			index = i;
		}
	}

	let wasPlayingBeforeHide = false;

	function onVisibilityChange() {
		if (!videoEl) return;
		if (document.hidden) {
			wasPlayingBeforeHide = !videoEl.paused;
			videoEl.pause();
		} else if (wasPlayingBeforeHide) {
			wasPlayingBeforeHide = false;
			videoEl.play().catch(() => {});
		}
	}

	onMount(() => {
		// Синхронизируем индекс с ?v=, затем запоминаем ролик в истории,
		// чтобы «назад» возвращал к предыдущему, а не уводил со страницы.
		const id = new URL(window.location.href).searchParams.get('v');
		if (id) {
			const i = visibleShorts.findIndex((s) => s.id === id);
			if (i >= 0) index = i;
		}
		history.replaceState({ ...history.state, short: index }, '', shortUrl(index));
		window.addEventListener('popstate', syncIndexFromUrl);
		document.addEventListener('visibilitychange', onVisibilityChange);
		return () => {
			window.removeEventListener('popstate', syncIndexFromUrl);
			document.removeEventListener('visibilitychange', onVisibilityChange);
			// Освобождаем декодер при уходе со страницы — иначе после возврата
			// видео может зависнуть или начать лагать.
			videoEl?.pause();
			videoEl?.removeAttribute('src');
			videoEl?.load();
		};
	});

	function rememberOutgoing() {
		outgoingThumb = current?.thumbnail ?? null;
		setTimeout(() => (outgoingThumb = null), 480);
	}

	function next() {
		if (index < visibleShorts.length - 1) {
			rememberOutgoing();
			direction = 1;
			index += 1;
			history.pushState({ ...history.state, short: index }, '', shortUrl(index));
		} else {
			slideFrom = null;
		}
	}

	function prev() {
		if (index <= 0) {
			slideFrom = null;
			return;
		}
		direction = -1;
		if ((history.state?.short ?? 0) > 0) {
			// Возвращаемся по истории — тогда работает и системная кнопка «назад».
			rememberOutgoing();
			history.back();
			return;
		}
		rememberOutgoing();
		index -= 1;
		history.replaceState({ ...history.state, short: index }, '', shortUrl(index));
	}

	function onWheel(event: WheelEvent) {
		if (wheelLock) return;
		wheelLock = true;
		setTimeout(() => (wheelLock = false), 450);
		if (event.deltaY > 0) next();
		else prev();
	}

	function onTouchStart(event: TouchEvent) {
		if (event.touches.length !== 1) return;
		const target = event.target as HTMLElement | null;
		if (target?.closest('.comments-sheet, .comments-panel, .comments-backdrop, .sheet-backdrop, .short-actions, input, textarea')) {
			dragging = false;
			return;
		}
		const touch = event.touches[0];
		touchStartY = touch.clientY;
		touchStartX = touch.clientX;
		touchStartTime = performance.now();
		dragY = 0;
		dragSettling = false;
		dragging = true;
	}

	function onTouchMove(event: TouchEvent) {
		if (!dragging) return;
		const touch = event.touches[0];
		if (!touch) return;
		const dy = touch.clientY - touchStartY;
		const dx = touch.clientX - touchStartX;
		if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy)) {
			dragging = false;
			dragY = 0;
			return;
		}
		const atStart = index <= 0 && dy > 0;
		const atEnd = index >= visibleShorts.length - 1 && dy < 0;
		dragY = atStart || atEnd ? dy * 0.28 : dy;
		if (Math.abs(dragY) > 2) event.preventDefault();
	}

	function onTouchEnd() {
		if (!dragging) return;
		dragging = false;
		const moved = Math.abs(dragY);
		if (moved > 8) {
			suppressClick = true;
			setTimeout(() => (suppressClick = false), 320);
		}
		const height = typeof window !== 'undefined' ? window.innerHeight : 800;
		const threshold = Math.min(90, height * 0.1);
		const elapsed = Math.max(1, performance.now() - touchStartTime);
		const fling = Math.abs(dragY) / elapsed > 0.55 && Math.abs(dragY) > 24;
		if (dragY <= -threshold || (fling && dragY < 0)) {
			slideFrom = dragY;
			dragY = 0;
			dragSettling = true;
			next();
			setTimeout(() => (dragSettling = false), 480);
			return;
		}
		if (dragY >= threshold || (fling && dragY > 0)) {
			slideFrom = dragY;
			dragY = 0;
			dragSettling = true;
			prev();
			setTimeout(() => (dragSettling = false), 480);
			return;
		}
		dragSettling = true;
		dragY = 0;
		setTimeout(() => (dragSettling = false), 340);
	}

	function onTouchCancel() {
		if (!dragging) return;
		dragging = false;
		dragSettling = true;
		dragY = 0;
		setTimeout(() => (dragSettling = false), 340);
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
		if (event.key === 'ArrowDown') { event.preventDefault(); next(); }
		if (event.key === 'ArrowUp') { event.preventDefault(); prev(); }
	}

	function togglePlay() {
		if (!videoEl || suppressClick) return;
		if (videoEl.paused) videoEl.play().catch(() => {});
		else videoEl.pause();
	}

	function onTimeUpdate() {
		if (!videoEl || !videoEl.duration) return;
		const now = videoEl.currentTime;
		if (!videoEl.paused && !document.hidden && lastTelemetryTime > 0) {
			const delta = now - lastTelemetryTime;
			if (delta > 0 && delta <= 1.5) pendingWatchedSeconds += delta;
		}
		lastTelemetryTime = now;
		shortTime = videoEl.currentTime;
		progress = (videoEl.currentTime / videoEl.duration) * 100;
		if (pendingWatchedSeconds >= 10 && Date.now() - lastTelemetrySentAt >= 9000 && current) {
			const seconds = Math.floor(pendingWatchedSeconds);
			pendingWatchedSeconds -= seconds;
			lastTelemetrySentAt = Date.now();
			fetch('/api/analytics/view-session', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ videoId: current.id, sessionId: viewSessionId, seconds, source: 'short' }),
				keepalive: true
			}).catch(() => {});
		}
	}

	function onVideoMeta() {
		if (!videoEl) return;
		isLandscape = videoEl.videoWidth > videoEl.videoHeight;
	}

	function parseShortVtt(text: string) {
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
			const text = lines.slice(index + 1).join(' ').trim();
			if (text) cues.push({ start: toSeconds(from), end: toSeconds(to), text });
		}
		return cues;
	}

	const activeCaption = $derived(
		captionsOn ? (shortCues.find((cue) => shortTime >= cue.start && shortTime < cue.end)?.text ?? '') : ''
	);

	async function toggleSubscribe() {
		if (!user || !current || isOwn || subscribeLoading) return;
		const next = !subscribed;
		subscribeLoading = true;
		subscribed = next;
		subscribePulse = next;
		if (next) setTimeout(() => (subscribePulse = false), 520);
		subscriberCount = Math.max(0, subscriberCount + (next ? 1 : -1));
		try {
			const res = await fetch(`/api/channels/${current.user.id}/subscribe`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ subscribed: next })
			});
			if (!res.ok) throw new Error('failed');
			const data = (await res.json()) as { subscribed: boolean; count: number };
			subscribed = data.subscribed;
			subscriberCount = Number(data.count ?? 0);
			toasts.success(subscribed ? 'Вы подписались на канал' : 'Вы отписались от канала');
		} catch {
			subscribed = !next;
			subscriberCount = Math.max(0, subscriberCount + (next ? -1 : 1));
			toasts.error('Не удалось изменить подписку');
		} finally {
			subscribeLoading = false;
		}
	}

	function toggleRepost() {
		if (!current) return;
		sheet = null;
		const key = `vuetube:reposted:${current.id}`;
		if (reposted) {
			localStorage.removeItem(key);
			reposted = false;
			toasts.success('Репост удалён');
		} else {
			localStorage.setItem(key, '1');
			reposted = true;
			toasts.success('Репост сохранён');
		}
	}

	function openSheet(type: 'share' | 'repost') {
		sheet = sheet === type ? null : type;
	}

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(window.location.href);
			toasts.success('Ссылка скопирована');
		} catch {
			toasts.error('Не удалось скопировать ссылку');
		}
		sheet = null;
	}

	function downloadVideo() {
		if (!current) return;
		if (!settingsStore.values.downloads) {
			toasts.error('Скачивание видео отключено в настройках');
			sheet = null;
			return;
		}
		const link = document.createElement('a');
		link.href = current.videoUrl;
		link.download = `${current.title.slice(0, 60) || 'short'}.mp4`;
		document.body.appendChild(link);
		link.click();
		link.remove();
		toasts.success('Скачивание началось');
		sheet = null;
	}

	async function react(type: -1 | 0 | 1) {
		if (!current) return;
		const res = await fetch(`/api/videos/${current.id}/reaction`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ type })
		});
		if (res.ok) {
			const data = (await res.json()) as { likes: number; reaction: number };
			likeCount = data.likes;
			liked = data.reaction === 1;
			disliked = data.reaction === -1;
			if (liked) {
				likeBurst = true;
				setTimeout(() => (likeBurst = false), 900);
			}
		}
		sheet = null;
	}

	function toggleSaved() {
		if (!current) return;
		sheet = null;
		const key = `vuetube:saved:${current.id}`;
		if (saved) {
			localStorage.removeItem(key);
			saved = false;
			toasts.success('Удалено из сохранённого');
		} else {
			localStorage.setItem(key, '1');
			saved = true;
			toasts.success('Видео сохранено');
		}
		menuOpen = false;
	}

	function setRate(value: number) {
		rate = value;
		if (videoEl) videoEl.playbackRate = value;
		menuView = 'main';
		menuOpen = false;
		toasts.success(value === 1 ? 'Обычная скорость' : `Скорость ${value}×`);
	}

	function notInterested() {
		if (!current) return;
		hiddenIds = [...hiddenIds, current.id];
		menuOpen = false;
		toasts.success('Видео скрыто из ленты');
		if (index >= visibleShorts.length) index = Math.max(0, visibleShorts.length - 1);
	}

	function hideChannel() {
		if (!current) return;
		hiddenChannels = [...hiddenChannels, current.user.id];
		menuOpen = false;
		toasts.success('Видео этого канала больше не будут рекомендоваться');
		if (index >= visibleShorts.length) index = Math.max(0, visibleShorts.length - 1);
	}

	async function report(reason: string) {
		if (!current) return;
		const res = await fetch(`/api/videos/${current.id}/report`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ reason })
		});
		menuOpen = false;
		menuView = 'main';
		toasts.success(res.ok ? 'Жалоба отправлена' : 'Не удалось отправить жалобу');
	}

	function toggleLike() {
		if (!current) return;
		const nextLiked = !liked;
		liked = nextLiked;
		likeCount += nextLiked ? 1 : -1;
		if (nextLiked) {
			likeBurst = true;
			centerLikeBurst = true;
			setTimeout(() => (likeBurst = false), 900);
			setTimeout(() => (centerLikeBurst = false), 760);
		}
		fetch(`/api/videos/${current.id}/reaction`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ type: nextLiked ? 1 : 0 })
		})
			.then((res) => (res.ok ? res.json() : null))
			.then((data: { likes?: number } | null) => {
				if (data && typeof data.likes === 'number') likeCount = data.likes;
			})
			.catch(() => {});
	}

	async function loadComments() {
		if (!current) return;
		const res = await fetch(`/api/videos/${current.id}/comments`);
		if (res.ok) comments = (await res.json()).comments;
	}

	async function loadReaction() {
		if (!current) return;
		const res = await fetch(`/api/videos/${current.id}/reaction`);
		if (res.ok) {
			const reaction = (await res.json()).reaction as number;
			liked = reaction === 1;
			disliked = reaction === -1;
		}
	}

	async function likeComment(comment: { id: string; likeCount: number }) {
		if (!user) return;
		const liked = !likedComments[comment.id];
		likedComments = { ...likedComments, [comment.id]: liked };
		comment.likeCount = Math.max(0, comment.likeCount + (liked ? 1 : -1));
		comments = [...comments];
		try {
			const res = await fetch(`/api/comments/${comment.id}/reaction`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ liked })
			});
			if (!res.ok) throw new Error('failed');
			const data = (await res.json()) as { liked: boolean; count: number };
			likedComments = { ...likedComments, [comment.id]: data.liked };
			comment.likeCount = data.count;
			comments = [...comments];
		} catch {
			likedComments = { ...likedComments, [comment.id]: !liked };
			comment.likeCount = Math.max(0, comment.likeCount + (liked ? -1 : 1));
			comments = [...comments];
		}
	}

	function dislikeComment(id: string) {
		if (!user) return;
		const next = !dislikedComments[id];
		dislikedComments = { ...dislikedComments, [id]: next };
		if (next && likedComments[id]) {
			likedComments = { ...likedComments, [id]: false };
		}
		toasts.success('Спасибо за оценку');
	}

	function toggleReplies(id: string) {
		expandedReplies = expandedReplies.includes(id)
			? expandedReplies.filter((item) => item !== id)
			: [...expandedReplies, id];
	}

	let sheetDrag = $state(0);
	let sheetDragging = $state(false);
	let sheetSettling = $state(false);
	let sheetStart = 0;

	async function openComments() {
		sheetDrag = 0;
		commentsOpen = true;
		await Promise.all([loadComments(), loadReaction()]);
	}

	function closeComments() {
		commentsOpen = false;
		sheetDrag = 0;
	}

	function sheetDown(event: PointerEvent) {
		sheetDragging = true;
		sheetSettling = false;
		sheetStart = event.clientY;
		try {
			(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		} catch {
			// synthetic pointers may not support capture
		}
	}

	function sheetMove(event: PointerEvent) {
		if (!sheetDragging) return;
		sheetDrag = Math.max(0, event.clientY - sheetStart);
	}

	function sheetUp(event: PointerEvent) {
		if (!sheetDragging) return;
		sheetDragging = false;
		try {
			(event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId);
		} catch {
			// pointer capture may already be gone
		}
		if (sheetDrag > 100) {
			closeComments();
			return;
		}
		sheetSettling = true;
		sheetDrag = 0;
		setTimeout(() => (sheetSettling = false), 320);
	}

	async function postComment(parentId?: string) {
		const body = parentId ? replyText.trim() : commentText.trim();
		if (!current || !body) return;
		const res = await fetch(`/api/videos/${current.id}/comments`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(parentId ? { content: body, parentId } : { content: body })
		});
		if (res.ok) {
			commentText = '';
			replyText = '';
			replyTo = null;
			await loadComments();
		}
	}

</script>

<svelte:head>
	<title>Shorts — VueTube</title>
</svelte:head>

<svelte:window onkeydown={onKeydown} />

{#if current}
	<div
		class="relative flex h-[calc(100dvh-62px)] min-h-[calc(100dvh-62px)] w-full items-center justify-center overflow-hidden overscroll-none md:h-auto md:min-h-[calc(100dvh-3.5rem)] md:gap-5 md:px-3 md:py-3"
		class:short-settling={dragSettling}
		style="--short-drag:{dragY}px"
		role="region"
		aria-label="Shorts"
		onwheel={onWheel}
		ontouchstart={onTouchStart}
		ontouchmove={onTouchMove}
		ontouchend={onTouchEnd}
		ontouchcancel={onTouchCancel}
	>
		{#if outgoingThumb}
			<div class="short-outgoing md:hidden" aria-hidden="true">
				<img src={outgoingThumb} alt="" />
				<span class="short-neighbor-shade"></span>
			</div>
		{/if}

		{#if dragY !== 0}
			{@const neighbor = dragY < 0 ? visibleShorts[index + 1] : visibleShorts[index - 1]}
			{#if neighbor}
				<div
					class="short-neighbor md:hidden"
					style="transform: translate3d(0, {dragY < 0 ? `calc(100% - ${Math.abs(dragY)}px)` : `calc(-100% + ${dragY}px)`}, 0)"
				>
					{#if neighbor.thumbnail}
						<img src={neighbor.thumbnail} alt="" />
					{:else}
						<video src={neighbor.videoUrl} muted playsinline preload="metadata"></video>
					{/if}
					<span class="short-neighbor-shade"></span>
				</div>
			{/if}
		{/if}

		<div bind:this={frameEl} class="short-frame relative flex h-full w-full overflow-hidden bg-black md:h-[calc(100dvh-5.5rem)] md:max-h-[940px] md:w-auto md:rounded-[16px] md:shadow-2xl" class:landscape-frame={isLandscape}>
			{#if isLandscape}
				<div class="short-backdrop" aria-hidden="true">
					{#if current.thumbnail}
						<img src={current.thumbnail} alt="" />
					{/if}
					<span class="short-backdrop-shade"></span>
				</div>
			{/if}

			<video
				bind:this={videoEl}
				src={current.videoUrl}
				poster={current.thumbnail ?? undefined}
				autoplay
				loop
				playsinline
				muted={isLandscape}
				class="short-video h-full w-full"
				class:landscape={isLandscape}
				onloadedmetadata={onVideoMeta}
				oncanplay={onVideoMeta}
				onplay={() => (playing = true)}
				onpause={() => (playing = false)}
				ontimeupdate={onTimeUpdate}
				onclick={togglePlay}
			></video>

			{#if centerLikeBurst}
				<div class="short-like-center" aria-hidden="true">
					<ShortIcon name="heart" size={82} active />
				</div>
			{/if}

			<div class="absolute inset-x-2 top-2 z-20 flex items-center justify-between gap-2">
				<div class="flex items-center gap-1.5">
					<button class="short-back md:hidden" onclick={() => (index > 0 ? prev() : window.history.back())} aria-label="Назад">
						<Icon name="arrowLeft" size={21} strokeWidth={2.6} />
					</button>
				</div>
				<div class="flex items-center gap-1.5">
				<button class="top-glass" onclick={() => searchStore.show()} aria-label="Поиск" title="Поиск">
					<Icon name="search" size={18} strokeWidth={2.6} />
				</button>
				<button class="top-glass" class:active={captionsOn} onclick={() => (captionsOn = !captionsOn)} aria-label="Субтитры" title="Субтитры">
					<Icon name="captions" size={17} strokeWidth={2.6} />
				</button>
				<div class="relative" use:clickOutside={() => (menuOpen = false)}>
					<button class="top-glass" onclick={() => { menuOpen = !menuOpen; if (menuOpen) menuView = 'main'; }} aria-label="Ещё" aria-expanded={menuOpen} title="Ещё">
						<Icon name="moreVertical" size={18} strokeWidth={2.6} />
					</button>
					{#if menuOpen}
						<div class="short-menu absolute top-10 right-0 z-40 w-[268px] overflow-hidden rounded-[16px] border border-white/10 bg-black/85 p-1.5 text-white shadow-2xl backdrop-blur-2xl" transition:fly={{ y: 8, duration: 160 }}>
							{#if menuView === 'main'}
								<button class="short-menu-item" onclick={() => { descriptionOpen = !descriptionOpen; menuOpen = false; }}>
									<Icon name="info" size={17} /> <span>Описание</span>
								</button>
								<button class="short-menu-item" onclick={toggleSaved}>
									<Icon name={saved ? 'check' : 'save'} size={17} /> <span>{saved ? 'Удалить из сохранённого' : 'Добавить в плейлист'}</span>
								</button>
								<button class="short-menu-item" onclick={() => (captionsOn = !captionsOn)}>
									<Icon name="captions" size={17} /> <span>Субтитры</span>
									<span class="menu-value">{captionsOn ? 'Вкл.' : 'Выкл.'}</span>
								</button>
								<button class="short-menu-item" onclick={() => (menuView = 'speed')}>
									<Icon name="clock" size={17} /> <span>Скорость воспроизведения</span>
									<span class="menu-value">{rate === 1 ? 'Обычная' : `${rate}×`}</span>
									<Icon name="chevronRight" size={14} />
								</button>
								<div class="my-1 h-px bg-white/10"></div>
								<button class="short-menu-item" onclick={notInterested}>
									<Icon name="thumbDown" size={17} /> <span>Не интересно</span>
								</button>
								<button class="short-menu-item" onclick={hideChannel}>
									<Icon name="eyeOff" size={17} /> <span>Не рекомендовать канал</span>
								</button>
								<button class="short-menu-item" onclick={() => (menuView = 'report')}>
									<Icon name="info" size={17} /> <span>Пожаловаться</span>
									<Icon name="chevronRight" size={14} />
								</button>
								<a class="short-menu-item" href="/help" onclick={() => (menuOpen = false)}>
									<Icon name="message" size={17} /> <span>Отправить отзыв</span>
								</a>
							{:else if menuView === 'speed'}
								<button class="short-menu-item" onclick={() => (menuView = 'main')}><Icon name="arrowLeft" size={16} /><span class="font-bold">Скорость</span></button>
								<div class="my-1 h-px bg-white/10"></div>
								{#each [0.5, 0.75, 1, 1.25, 1.5, 2] as value (value)}
									<button class="short-menu-item" onclick={() => setRate(value)}>
										<span>{value === 1 ? 'Обычная' : `${value}×`}</span>
										{#if rate === value}<Icon name="check" size={15} class="ml-auto" />{/if}
									</button>
								{/each}
							{:else}
								<button class="short-menu-item" onclick={() => (menuView = 'main')}><Icon name="arrowLeft" size={16} /><span class="font-bold">Пожаловаться</span></button>
								<div class="my-1 h-px bg-white/10"></div>
								<button class="short-menu-item" onclick={() => report('sexual')}>Сексуальный контент</button>
								<button class="short-menu-item" onclick={() => report('violence')}>Насилие или шок</button>
								<button class="short-menu-item" onclick={() => report('copyright')}>Авторские права</button>
								<button class="short-menu-item" onclick={() => report('spam')}>Спам</button>
								<button class="short-menu-item" onclick={() => report('other')}>Другое</button>
							{/if}
						</div>
					{/if}
				</div>
				</div>
			</div>

			<div class="pointer-events-none absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-black/80 via-black/25 to-transparent"></div>

			{#if activeCaption}
				<div class="pointer-events-none absolute inset-x-0 bottom-[156px] z-10 flex justify-center px-6">
					<span class="max-w-[90%] rounded-[12px] bg-black/45 px-3 py-2 text-center text-[14px] font-semibold leading-snug text-white shadow-lg backdrop-blur-md">{activeCaption}</span>
				</div>
			{/if}

			{#if descriptionOpen}
				<div class="short-description absolute inset-x-3 bottom-[156px] z-20 rounded-[16px] bg-black/85 p-4 text-white shadow-2xl backdrop-blur-xl" transition:fly={{ y: 10, duration: 180 }}>
					<div class="mb-2 flex items-center justify-between">
						<span class="text-[12px] font-bold">Описание</span>
						<button class="text-white/60 hover:text-white" onclick={() => (descriptionOpen = false)} aria-label="Закрыть"><Icon name="x" size={16} /></button>
					</div>
					<p class="text-[13px] font-semibold">{current.title}</p>
					{#if current.description}
						<div class="mt-2 max-h-32 overflow-y-auto text-[12px] text-white/70">
							<FormattedDescription text={current.description} />
						</div>
					{:else}
						<p class="mt-2 text-[12px] text-white/60">Описание не добавлено.</p>
					{/if}
					<div class="mt-3 flex flex-wrap items-center gap-4">
						<a href="/watch/{current.id}" class="inline-flex items-center gap-1 text-[11px] font-bold text-white/80">Открыть видео <Icon name="chevronRight" size={13} /></a>
						{#if user?.id === current.userId}
							<a href="/edit/{current.id}" class="inline-flex items-center gap-1 text-[11px] font-bold text-sky-400">Настроить видео <Icon name="edit" size={13} /></a>
						{/if}
					</div>
				</div>
			{/if}

			<div class="short-bottom-info pointer-events-none absolute inset-x-0 bottom-0 px-4 pb-4 text-white">
				<div class="mb-3 flex items-center gap-2.5">
					<a href="/channel/{current.user.id}" class="pointer-events-auto"><Avatar name={current.user.name} image={current.user.image} id={current.user.id} size={34} /></a>
					<a href="/channel/{current.user.id}" class="pointer-events-auto text-[13px] font-bold">@{current.user.name.toLowerCase().replace(/\s+/g, '')}</a>
					{#if current.user.verified}<VerifiedBadge size={15} label="Подтверждённый канал" />{/if}
					{#if user && !isOwn}
						<button
							class="bottom-subscribe pointer-events-auto"
							class:subscribed
							class:subscribe-pulse={subscribePulse}
							onclick={toggleSubscribe}
							disabled={subscribeLoading}
							aria-label={subscribed ? 'Отписаться' : 'Подписаться'}
						>
							<Icon name={subscribed ? 'check' : 'plus'} size={12} strokeWidth={3} />
							<span>{subscribed ? 'Вы подписаны' : 'Подписаться'}</span>
						</button>
					{/if}
				</div>
				<p class="line-clamp-2 text-[13px] font-medium leading-snug drop-shadow-lg">
					{#if current.hasMusic}<Icon name="music" size={13} class="!inline-block mr-1 align-[-2px]" />{/if}{current.title}
				</p>
			</div>

			<div class="short-progress absolute inset-x-0 bottom-0 h-[3px] bg-white/25">
				<div class="h-full bg-white transition-[width] duration-200" style="width:{progress}%"></div>
			</div>

			{#if !playing}
				<button class="absolute inset-0 flex items-center justify-center" onclick={togglePlay} aria-label="Играть">
					<span class="flex h-16 w-16 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md">
						<Icon name="play" size={28} filled strokeWidth={2.6} />
					</span>
				</button>
			{/if}

			{#if sheet}
				<div class="sheet-backdrop absolute inset-0 z-50 flex items-end" transition:fly={{ y: 20, duration: 160 }} role="presentation" onclick={() => (sheet = null)}>
					<div class="sheet-panel w-full rounded-t-[24px] border-t border-white/10 bg-[#101010]/95 p-3 pb-5 text-white shadow-[0_-20px_60px_rgba(0,0,0,0.8)] backdrop-blur-2xl" onclick={(event) => event.stopPropagation()}>
						<div class="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25"></div>

						{#if sheet === 'share' || sheet === 'repost'}
							<h3 class="mb-2 px-2 text-[13px] font-bold">{sheet === 'repost' ? 'Репост и сохранение' : 'Поделиться видео'}</h3>
							{#if sheet === 'repost'}
								<button class="sheet-item" class:active={reposted} onclick={toggleRepost}><Icon name="repost" size={20} /> <span>{reposted ? 'Убрать репост' : 'Сохранить репост'}</span>{#if reposted}<Icon name="check" size={16} class="ml-auto" />{/if}</button>
								<button class="sheet-item" onclick={() => (sheet = 'share')}><Icon name="share" size={20} /> <span>Поделиться</span><Icon name="chevronRight" size={16} class="ml-auto" /></button>
							{/if}
							<button class="sheet-item" onclick={copyLink}><Icon name="link" size={20} /> <span>Копировать ссылку</span></button>
							<button class="sheet-item" onclick={downloadVideo}><Icon name="download" size={20} /> <span>Скачать видео</span></button>
							<button class="sheet-item" onclick={toggleSaved}><Icon name={saved ? 'check' : 'save'} size={20} /> <span>{saved ? 'Удалить из сохранённого' : 'Сохранить видео'}</span></button>
							<a class="sheet-item" href="/watch/{current.id}" onclick={() => (sheet = null)}><Icon name="external" size={20} /> <span>Открыть видео</span></a>
						{/if}

						<button class="mt-2 w-full rounded-[12px] bg-white/10 py-2.5 text-[12px] font-bold text-white/80 transition hover:bg-white/15" onclick={() => (sheet = null)}>Отмена</button>
					</div>
				</div>
			{/if}
		</div>

		{#key current.id}
		<div class="short-actions mb-8 flex shrink-0 flex-col items-center gap-5 self-end">
			{#if user && !isOwn}
				<button class="short-action short-avatar-sub md:hidden" class:subscribe-pulse={subscribePulse} onclick={toggleSubscribe} disabled={subscribeLoading} aria-label={subscribed ? 'Отписаться' : 'Подписаться'}>
					<span class="avatar-wrap">
						<Avatar name={current.user.name} image={current.user.image} id={current.user.id} size={48} />
						<span class="avatar-plus"><ShortIcon name={subscribed ? 'check' : 'plus'} size={14} /></span>
					</span>
				</button>
			{/if}
			<button class="short-action" class:liked onclick={toggleLike} aria-label="Нравится" aria-pressed={liked}>
				<span class="action-icon like-wrap" class:pop={likeBurst}>
					<ShortIcon name="heart" size={34} active={liked} />
					{#if likeBurst}
						<span class="like-ring"></span>
						<span class="like-particles" aria-hidden="true">
							{#each [0, 1, 2, 3, 4, 5] as i (i)}
								<span class="fly-heart" style="--i:{i}">
									<ShortIcon name="heart" size={12} active />
								</span>
							{/each}
						</span>
					{/if}
				</span>
				<span class="action-count text-[11px] font-semibold">{formatCompact(likeCount)}</span>
			</button>
			<button class="short-action" onclick={openComments} aria-label="Комментарии">
				<span class="action-icon"><ShortIcon name="comment" size={34} /></span>
				<span class="action-count text-[11px] font-semibold">{formatCompact(current.commentCount)}</span>
			</button>
			<button class="short-action" class:save-active={saved} onclick={toggleSaved} aria-label="Сохранить" aria-pressed={saved}>
				<span class="action-icon" class:save-beat={saved}><ShortIcon name="bookmark" size={32} active={saved} /></span>
				<span class="action-count text-[11px] font-semibold">{saved ? 'Сохранено' : 'Сохранить'}</span>
			</button>
			<button class="short-action" onclick={() => openSheet('share')} aria-label="Поделиться">
				<span class="action-icon"><ShortIcon name="share" size={33} /></span>
				<span class="action-count text-[11px] font-semibold">Поделиться</span>
			</button>
		</div>
		{/key}

		{#snippet commentsContent()}
			<div class="comments-list flex-1 space-y-5 overflow-y-auto pr-1 no-scrollbar">
					{#each comments as comment (comment.id)}
						<div class="flex gap-3">
							<a href="/channel/{comment.user.id}" class="mt-0.5 shrink-0"><Avatar name={comment.user.name} image={comment.user.image} id={comment.user.id} size={36} /></a>
							<div class="min-w-0 flex-1">
								<div class="flex items-start gap-2">
									<div class="min-w-0 flex-1">
										<div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
											<a href="/channel/{comment.user.id}" class="text-[13px] font-bold hover:text-(--text)">@{comment.user.name.toLowerCase().replace(/\s+/g, '')}</a>
											{#if comment.user.verified}<VerifiedBadge size={12} />{/if}
											{#if comment.user.creator}<span class="rounded-[5px] bg-(--bg-subtle) px-1 text-[9px] font-bold">Создатель</span>{/if}
											{#if comment.user.id === current.user.id}<span class="rounded-[5px] bg-(--text) px-1.5 py-0.5 text-[9px] font-bold text-(--bg)">Автор</span>{/if}
											{#if comment.pinned}<span class="rounded-[5px] bg-(--bg-subtle) px-1 text-[9px] font-bold">Закреплён</span>{/if}
											<span class="text-[11px] text-(--text-tertiary)">{timeAgo(comment.createdAt)}</span>
										</div>
										<p class="mt-1.5 text-[13px] leading-relaxed whitespace-pre-wrap">{comment.content}</p>
									</div>
									<CommentMenu commentId={comment.id} authorId={comment.user.id} ownerId={current.user.id} currentUserId={user?.id} pinned={comment.pinned} onupdate={loadComments} />
								</div>

								<div class="mt-2 flex items-center gap-1">
									<button class="comment-action" class:active={likedComments[comment.id]} onclick={() => likeComment(comment)}>
										<Icon name="thumbUp" size={15} filled={!!likedComments[comment.id]} />
										{#if comment.likeCount > 0}<span class="tabular-nums">{formatCompact(comment.likeCount)}</span>{/if}
									</button>
									<button class="comment-action" class:active={dislikedComments[comment.id]} onclick={() => dislikeComment(comment.id)} aria-label="Не нравится">
										<Icon name="thumbDown" size={15} filled={!!dislikedComments[comment.id]} />
									</button>
									{#if user}
										<button class="comment-action" onclick={() => (replyTo = replyTo === comment.id ? null : comment.id)}>Ответить</button>
									{/if}
								</div>

								{#if replyTo === comment.id}
									<form class="mt-2 flex gap-2" onsubmit={(event) => { event.preventDefault(); postComment(comment.id); }}>
										<input bind:value={replyText} class="field h-9 min-w-0 flex-1 px-3 text-[12px]" placeholder="Ответить..." />
										<button type="submit" class="btn-primary !h-9 !px-3 !rounded-[10px] text-[12px]">Ответить</button>
									</form>
								{/if}

								{#if (comment.replies ?? []).length > 0}
									<button class="mt-2 flex items-center gap-1.5 text-[12px] font-semibold text-(--text-secondary) transition hover:text-(--text)" onclick={() => toggleReplies(comment.id)}>
										<Icon name={expandedReplies.includes(comment.id) ? 'chevronUp' : 'chevronDown'} size={15} />
										{(comment.replies ?? []).length} ответов
									</button>
									{#if expandedReplies.includes(comment.id)}
										<div class="mt-3 flex flex-col gap-3 border-l-2 border-(--border) pl-3">
											{#each comment.replies ?? [] as reply (reply.id)}
												<div class="flex gap-2.5">
													<Avatar name={reply.user.name} image={reply.user.image} id={reply.user.id} size={28} />
													<div class="min-w-0 flex-1">
														<div class="flex flex-wrap items-center gap-x-1.5">
															<a href="/channel/{reply.user.id}" class="text-[12px] font-bold">@{reply.user.name.toLowerCase().replace(/\s+/g, '')}</a>
																	{#if reply.user.verified}<VerifiedBadge size={12} />{/if}
															<span class="text-[10px] text-(--text-tertiary)">{timeAgo(reply.createdAt)}</span>
														</div>
														<p class="mt-1 text-[12px] leading-relaxed whitespace-pre-wrap">{reply.content}</p>
													</div>
												</div>
											{/each}
										</div>
									{/if}
								{/if}
							</div>
						</div>
					{:else}
						<p class="py-8 text-center text-[12px] text-(--text-tertiary)">Комментариев пока нет</p>
					{/each}
			</div>

			{#if user}
				<form class="mt-3 flex gap-2 border-t border-(--border) pt-3" onsubmit={(event) => { event.preventDefault(); postComment(); }}>
					<input bind:value={commentText} class="field h-10 min-w-0 flex-1 px-3" placeholder="Добавить комментарий" />
					<button type="submit" class="icon-btn !h-10 !w-10" aria-label="Отправить"><Icon name="send" size={18} /></button>
				</form>
			{:else}
				<a href="/login" class="btn-secondary mt-3 h-10 w-full text-[12px]">Войдите, чтобы комментировать</a>
			{/if}
		{/snippet}

		{#if commentsOpen}
			<!-- Десктоп: боковая панель -->
			<aside class="comments-panel hidden h-[calc(100dvh-5.5rem)] max-h-[940px] w-[340px] shrink-0 flex-col rounded-[20px] bg-(--bg-elevated) p-4 md:flex" transition:fly={{ x: 30, duration: 200 }}>
				<div class="mb-3 flex items-center justify-between">
					<h2 class="font-display text-[15px] font-extrabold">Комментарии</h2>
					<button class="icon-btn !h-8 !w-8" onclick={closeComments} aria-label="Закрыть"><Icon name="x" size={17} /></button>
				</div>
				{@render commentsContent()}
			</aside>

			<!-- Телефон: нижняя шторка, видео остаётся видно сверху -->
			<div class="comments-backdrop md:hidden" transition:fade={{ duration: 180 }} onclick={closeComments} role="presentation"></div>

			<aside
				class="comments-sheet md:hidden"
				class:dragging={sheetDragging}
				class:settling={sheetSettling}
				style={sheetDrag ? `transform: translateY(${sheetDrag}px)` : ''}
				transition:fly={{ y: 640, duration: 320, opacity: 0 }}
				aria-label="Комментарии"
			>
				<div
					class="sheet-grip"
					onpointerdown={sheetDown}
					onpointermove={sheetMove}
					onpointerup={sheetUp}
					onpointercancel={sheetUp}
					role="presentation"
				>
					<span class="grip-bar"></span>
					<div class="flex items-center justify-between px-4 pb-2">
						<h2 class="font-display text-[15px] font-extrabold">
							Комментарии
							<span class="ml-1 text-[12px] font-bold text-(--text-tertiary)">{comments.length}</span>
						</h2>
						<button class="icon-btn !h-8 !w-8" onclick={closeComments} aria-label="Закрыть"><Icon name="x" size={17} /></button>
					</div>
				</div>
				<div class="flex min-h-0 flex-1 flex-col px-4 pb-[max(12px,env(safe-area-inset-bottom))]">
					{@render commentsContent()}
				</div>
			</aside>
		{/if}

		<button
			class="fixed right-4 top-1/2 z-30 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-(--bg-elevated) text-(--text-secondary) shadow-lg transition hover:scale-110 hover:text-(--text) disabled:opacity-30 md:flex"
			onclick={next}
			disabled={index >= visibleShorts.length - 1}
			aria-label="Следующий Shorts"
		>
			<Icon name="chevronDown" size={22} strokeWidth={2.6} />
		</button>
	</div>
{:else}
	<div class="flex min-h-[calc(100dvh-3.5rem)] items-center justify-center px-4">
		<EmptyState icon="video" title="Shorts пока нет" description="Загрузите вертикальное видео — оно появится здесь." />
	</div>
{/if}

<style>
	.short-frame {
		aspect-ratio: 9 / 16;
		height: auto;
		width: min(100%, calc((100dvh - 5.5rem) * 9 / 16));
		max-height: calc(100dvh - 5.5rem);
		border-radius: 20px;
		box-shadow: 0 30px 90px -30px rgb(0 0 0 / 0.95), 0 0 0 1px rgb(255 255 255 / 0.04);
	}

	.short-video {
		position: relative;
		z-index: 1;
		object-fit: cover;
	}

	.short-video.landscape {
		object-fit: contain;
		animation: landscape-in 0.42s cubic-bezier(0.16, 1, 0.3, 1) both;
	}

	@keyframes landscape-in {
		from { opacity: 0; transform: scale(1.05); }
		to { opacity: 1; transform: scale(1); }
	}

	@media (min-width: 768px) {
		.short-video {
			object-fit: contain;
		}

		/* Горизонтальный ролик раскрывается на весь экран, а не в узкой рамке шортса. */
		.short-frame.landscape-frame {
			aspect-ratio: 16 / 9;
			height: auto;
			width: min(calc(100vw - 116px), calc((100dvh - 5.5rem) * 16 / 9));
			max-height: calc(100dvh - 5.5rem);
		}
	}

	.short-backdrop {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: #000;
	}

	.short-backdrop img {
		height: 100%;
		width: 100%;
		object-fit: cover;
		transform: scale(1.25);
		filter: blur(34px) brightness(0.5) saturate(0.9);
	}

	.short-backdrop-shade {
		position: absolute;
		inset: 0;
		background: linear-gradient(180deg, rgb(0 0 0 / 0.35), rgb(0 0 0 / 0.1) 45%, rgb(0 0 0 / 0.65));
	}

	.short-outgoing {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: #000;
	}

	.short-outgoing img {
		height: 100%;
		width: 100%;
		object-fit: cover;
	}

	.short-neighbor {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: #000;
		will-change: transform;
	}

	.short-neighbor img,
	.short-neighbor video {
		height: 100%;
		width: 100%;
		object-fit: cover;
	}

	.short-neighbor-shade {
		position: absolute;
		inset: 0;
		background: linear-gradient(180deg, rgb(0 0 0 / 0.25), rgb(0 0 0 / 0.55));
	}
	.top-glass {
		display: inline-flex;
		height: 30px;
		width: 30px;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		border-radius: 999px;
		background: transparent;
		color: rgb(255 255 255 / 0.9);
		text-shadow: 0 1px 6px rgb(0 0 0 / 0.9);
		transition: transform 0.18s ease, color 0.18s ease;
	}
	.top-glass:hover { transform: scale(1.1); color: #fff; }
	.top-glass.active { color: #fff; }
	.short-menu { font-size: 12px; }
	.short-menu-item {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 11px;
		border-radius: 10px;
		padding: 9px 10px;
		text-align: left;
		transition: background-color 0.16s ease;
	}
	.short-menu-item:hover { background: rgb(255 255 255 / 0.1); }
	.short-menu-item span:not(.menu-value) { flex: 1; }
	.menu-value { font-size: 11px; color: rgb(255 255 255 / 0.5); }
	.bottom-subscribe {
		display: inline-flex;
		height: 26px;
		align-items: center;
		gap: 4px;
		border-radius: 999px;
		background: #ededed;
		padding: 0 10px;
		font-size: 10px;
		font-weight: 800;
		color: #050505;
		box-shadow: 0 6px 16px -8px rgb(0 0 0 / 0.9);
		transition: transform 0.18s ease, background-color 0.18s ease;
	}
	.bottom-subscribe:hover { transform: scale(1.04); background: #fff; }
	.bottom-subscribe.subscribed { background: rgb(255 255 255 / 0.16); color: #fff; }
	.bottom-subscribe.subscribe-pulse { animation: subscribe-pop 520ms cubic-bezier(0.2, 0.9, 0.3, 1.2); }
	.short-like-center { position: absolute; top: 50%; left: 50%; z-index: 10; display: flex; color: #fe2c55; filter: drop-shadow(0 8px 28px rgb(0 0 0 / 0.55)); pointer-events: none; animation: center-heart 760ms cubic-bezier(0.16, 1, 0.3, 1) both; }
	@keyframes center-heart { 0% { opacity: 0; transform: translate(-50%, -50%) scale(0.2) rotate(-16deg); } 28% { opacity: 1; transform: translate(-50%, -50%) scale(1.12) rotate(5deg); } 55% { opacity: 1; transform: translate(-50%, -50%) scale(0.96) rotate(0); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(1.3) rotate(0); } }
	@keyframes subscribe-pop { 0% { transform: scale(1); } 42% { transform: scale(1.12); } 100% { transform: scale(1); } }
	.short-action {
		display: inline-flex;
		flex-direction: column;
		align-items: center;
		gap: 5px;
		color: #ffffff;
		transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
	}
	.short-actions > .short-action {
		animation: rail-in 0.42s cubic-bezier(0.16, 1, 0.3, 1) backwards;
	}
	.short-actions > .short-action:nth-child(1) { animation-delay: 0.02s; }
	.short-actions > .short-action:nth-child(2) { animation-delay: 0.05s; }
	.short-actions > .short-action:nth-child(3) { animation-delay: 0.08s; }
	.short-actions > .short-action:nth-child(4) { animation-delay: 0.11s; }
	.short-actions > .short-action:nth-child(5) { animation-delay: 0.14s; }
	.short-actions > .short-action:nth-child(6) { animation-delay: 0.17s; }

	@keyframes rail-in {
		from { opacity: 0; transform: translateX(22px) scale(0.82); }
		to { opacity: 1; transform: translateX(0) scale(1); }
	}

	.short-action > :first-child,
	.action-icon {
		position: relative;
		display: inline-flex;
		height: 48px;
		width: 48px;
		align-items: center;
		justify-content: center;
		border-radius: 999px;
		background: transparent;
		filter: drop-shadow(0 3px 8px rgb(0 0 0 / 0.9));
		transition: color 0.25s ease, transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), filter 0.2s ease;
	}
	.short-action:hover { transform: translateY(-2px) scale(1.06); }
	.short-action:hover > :first-child,
	.short-action:hover .action-icon { filter: drop-shadow(0 5px 12px rgb(0 0 0 / 0.95)); }

	.short-action:active .action-icon {
		transform: scale(0.9);
		transition-duration: 0.08s;
	}

	.short-action.liked .action-icon {
		color: #fe2c55;
	}
	.short-action.save-active .action-icon {
		color: #ffd229;
	}

	@keyframes save-beat {
		0% { transform: scale(1); }
		25% { transform: scale(1.28); }
		45% { transform: scale(0.92); }
		65% { transform: scale(1.16); }
		100% { transform: scale(1); }
	}

	.save-beat {
		animation: save-beat 0.72s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.action-count {
		font-size: 11px;
		font-weight: 700;
		text-shadow: 0 2px 7px rgb(0 0 0 / 0.95);
	}
	.like-wrap.pop { animation: like-pop 0.6s cubic-bezier(0.16, 1, 0.3, 1); }
	.like-ring {
		position: absolute;
		inset: -4px;
		border-radius: 999px;
		border: 2px solid rgb(255 255 255 / 0.85);
		animation: like-ring 0.65s ease-out forwards;
		pointer-events: none;
	}

	.like-particles {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.fly-heart {
		position: absolute;
		left: 50%;
		top: 50%;
		color: #fe2c55;
		opacity: 0;
		filter: drop-shadow(0 1px 3px rgb(0 0 0 / 0.6));
		animation: fly-heart 0.85s cubic-bezier(0.22, 0.9, 0.32, 1) forwards;
		animation-delay: calc(var(--i) * 20ms);
	}

	.fly-heart:nth-child(1) { --tx: -34px; --ty: -52px; --rot: -34deg; }
	.fly-heart:nth-child(2) { --tx: -14px; --ty: -68px; --rot: -12deg; }
	.fly-heart:nth-child(3) { --tx: 10px; --ty: -62px; --rot: 14deg; }
	.fly-heart:nth-child(4) { --tx: 32px; --ty: -46px; --rot: 32deg; }
	.fly-heart:nth-child(5) { --tx: -26px; --ty: -32px; --rot: -20deg; }
	.fly-heart:nth-child(6) { --tx: 24px; --ty: -26px; --rot: 22deg; }

	@keyframes fly-heart {
		0% { opacity: 0; transform: translate(-50%, -50%) scale(0.2); }
		18% { opacity: 1; }
		100% {
			opacity: 0;
			transform: translate(calc(-50% + var(--tx)), calc(-50% + var(--ty))) scale(1.15)
				rotate(var(--rot));
		}
	}
	@keyframes like-pop {
		0% { transform: scale(1); }
		30% { transform: scale(1.45) rotate(-8deg); }
		55% { transform: scale(0.85) rotate(4deg); }
		100% { transform: scale(1); }
	}
	@keyframes like-ring {
		0% { opacity: 0.9; transform: scale(0.5); }
		100% { opacity: 0; transform: scale(1.8); }
	}
	.sheet-backdrop { background: rgb(0 0 0 / 0.45); }
	.sheet-panel { max-height: 78%; overflow-y: auto; }
	.sheet-item {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 12px;
		border-radius: 13px;
		padding: 13px 14px;
		font-size: 13px;
		font-weight: 600;
		text-align: left;
		transition: background-color 0.16s ease;
	}
	.sheet-item:hover { background: rgb(255 255 255 / 0.09); }
	.sheet-item.active { background: rgb(255 255 255 / 0.12); color: #fff; }
	.comment-action {
		display: inline-flex;
		height: 30px;
		align-items: center;
		gap: 5px;
		border-radius: 999px;
		padding: 0 9px;
		font-size: 11px;
		font-weight: 600;
		color: var(--text-tertiary);
		transition: background-color 0.16s ease, color 0.16s ease;
	}
	.comment-action:hover { background: rgb(255 255 255 / 0.07); color: var(--text); }
	.comment-action.active { color: var(--text); }

	.comments-backdrop {
		position: fixed;
		inset: 0;
		z-index: 60;
		background: rgb(0 0 0 / 0.5);
	}

	.comments-sheet {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 70;
		display: flex;
		flex-direction: column;
		height: min(66dvh, 620px);
		border-radius: 22px 22px 0 0;
		border-top: 1px solid var(--border);
		background: var(--bg-elevated);
		box-shadow: 0 -20px 60px -24px rgb(0 0 0 / 0.85);
		overflow: hidden;
		will-change: transform;
	}

	.comments-sheet.settling {
		transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.sheet-grip {
		flex-shrink: 0;
		padding-top: 9px;
		touch-action: none;
		cursor: grab;
	}

	.sheet-grip:active { cursor: grabbing; }

	.grip-bar {
		display: block;
		margin: 0 auto 8px;
		height: 4px;
		width: 40px;
		border-radius: 999px;
		background: var(--text-tertiary);
		opacity: 0.45;
	}

	.comments-list {
		min-height: 0;
		overscroll-behavior: contain;
		-webkit-overflow-scrolling: touch;
	}

	/* Стиль с бóльшей специфичностью, чем md:hidden, поэтому выключаем
	   нижнюю шторку и фон явно — на ПК комментарии только справа. */
	@media (min-width: 768px) {
		.comments-sheet,
		.comments-backdrop {
			display: none;
		}
	}

	.avatar-wrap {
		position: relative;
		display: inline-flex;
		border-radius: 999px;
		box-shadow:
			0 0 0 1.5px rgb(255 255 255 / 0.92),
			0 6px 16px -8px rgb(0 0 0 / 0.95);
	}

	.avatar-plus {
		position: absolute;
		right: -5px;
		bottom: -5px;
		display: flex;
		height: 22px;
		width: 22px;
		align-items: center;
		justify-content: center;
		border: 2px solid #000;
		border-radius: 999px;
		background: radial-gradient(circle at 35% 25%, #ff6b85, #fe2c55 55%, #c8103a);
		color: #fff;
		box-shadow: 0 3px 9px -2px rgb(0 0 0 / 0.9), inset 0 1px 1px rgb(255 255 255 / 0.45);
		transition: transform 0.18s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.short-avatar-sub:active .avatar-plus { transform: scale(0.86); }
	.short-avatar-sub.subscribe-pulse .avatar-plus { animation: subscribe-pop 520ms cubic-bezier(0.2, 0.9, 0.3, 1.2); }
	@media (prefers-reduced-motion: reduce) { .short-like-center, .subscribe-pulse, .short-avatar-sub.subscribe-pulse .avatar-plus { animation: none !important; } }

	.short-avatar-sub { margin-bottom: 2px; }

	@media (max-width: 640px) {
		.short-action { gap: 5px; }
		.short-action span { font-size: 11px; }
	}

	/* Телефон: видео без отступов и скруглений, ровно до нижней панели. */
	@media (max-width: 767px) {
		.short-frame {
			aspect-ratio: auto;
			height: 100%;
			width: 100%;
			max-height: none;
			border-radius: 0;
			box-shadow: none;
		}

		.short-frame {
			touch-action: none;
		}

		/* Телефон: горизонтальный ролик занимает весь экран без чёрных полей. */
		.short-video.landscape {
			object-fit: cover;
			object-position: center;
		}

		.short-backdrop-shade {
			background: linear-gradient(180deg, rgb(0 0 0 / 0.3), transparent 35%, rgb(0 0 0 / 0.6));
		}

		.short-frame,
		.short-actions {
			transform: translate3d(0, var(--short-drag, 0px), 0);
			will-change: transform;
		}

		.short-settling .short-frame,
		.short-settling .short-actions {
			transition: transform 0.3s cubic-bezier(0.22, 1.05, 0.3, 1);
		}

		.short-back {
			display: inline-flex;
			height: 34px;
			width: 34px;
			align-items: center;
			justify-content: center;
			border-radius: 999px;
			color: #fff;
			filter: drop-shadow(0 2px 6px rgb(0 0 0 / 0.85));
		}

		.top-glass {
			background: transparent;
			box-shadow: none;
			backdrop-filter: none;
			filter: drop-shadow(0 2px 6px rgb(0 0 0 / 0.85));
		}

		.short-actions {
			position: absolute;
			right: 6px;
			bottom: 104px;
			z-index: 30;
			margin: 0;
			gap: 12px;
		}

		.short-action > :first-child,
		.action-icon,
		.short-action:hover > :first-child,
		.short-action:hover .action-icon,
		.short-action.liked .action-icon,
		.short-action.active .action-icon {
			background: transparent;
			box-shadow: none;
			filter: drop-shadow(0 2px 6px rgb(0 0 0 / 0.9));
		}

		.short-action.liked .action-icon {
			color: #fe2c55;
		}

		.short-action.save-active .action-icon {
			color: #ffd229;
		}

		.action-count { font-size: 10px; }
		.bottom-subscribe { display: none; }

		/* Видео заканчивается перед нижней панелью — служебные элементы внутри кадра. */
		.short-progress { bottom: 0; }
		.short-bottom-info { bottom: 0; padding-bottom: 12px; }
		.short-actions { bottom: 14px; }

		.short-description {
			background: transparent;
			backdrop-filter: none;
			box-shadow: none;
			padding: 0;
		}

	}

</style>
