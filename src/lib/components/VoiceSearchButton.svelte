<script lang="ts">
	import { onDestroy } from 'svelte';
	import { toasts } from '#lib/stores/toast.svelte';
	import Icon from './Icon.svelte';

	type SpeechResultEvent = Event & {
		results: ArrayLike<ArrayLike<{ transcript: string }>>;
	};
	type SpeechEngine = {
		lang: string;
		interimResults: boolean;
		continuous: boolean;
		onresult: ((event: Event) => void) | null;
		onerror: ((event: Event & { error?: string }) => void) | null;
		onend: (() => void) | null;
		start: () => void;
		stop: () => void;
	};
	type SpeechWindow = Window & {
		SpeechRecognition?: new () => SpeechEngine;
		webkitSpeechRecognition?: new () => SpeechEngine;
	};

	let { value = $bindable('') }: { value?: string } = $props();
	let language = $state<'ru-RU' | 'en-US'>('ru-RU');
	let listening = $state(false);
	let engine: SpeechEngine | null = null;

	function toggleLanguage() {
		language = language === 'ru-RU' ? 'en-US' : 'ru-RU';
	}

	function toggleListening() {
		if (listening) {
			engine?.stop();
			return;
		}

		const browser = window as SpeechWindow;
		const Recognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
		if (!Recognition) {
			toasts.error('Голосовой поиск не поддерживается этим браузером');
			return;
		}

		const recognition = new Recognition();
		engine = recognition;
		recognition.lang = language;
		recognition.interimResults = true;
		recognition.continuous = false;
		recognition.onresult = (event) => {
			const results = (event as SpeechResultEvent).results;
			value = Array.from(results, (result) => result[0]?.transcript ?? '').join(' ').trim();
		};
		recognition.onerror = (event) => {
			if (event.error !== 'no-speech' && event.error !== 'aborted') {
				toasts.error(event.error === 'not-allowed' ? 'Разрешите доступ к микрофону в браузере' : 'Не удалось распознать речь');
			}
			listening = false;
			engine = null;
		};
		recognition.onend = () => {
			listening = false;
			engine = null;
		};

		try {
			listening = true;
			recognition.start();
		} catch {
			listening = false;
			engine = null;
			toasts.error('Не удалось запустить голосовой поиск');
		}
	}

	onDestroy(() => engine?.stop());
</script>

<div class="voice-search">
	<button
		type="button"
		class="voice-button"
		class:listening
		onclick={toggleListening}
		aria-label={listening ? 'Остановить голосовой поиск' : 'Голосовой поиск'}
		title={listening ? 'Остановить запись' : `Голосовой поиск · ${language === 'ru-RU' ? 'Русский' : 'English'}`}
	>
		<Icon name="mic" size={19} strokeWidth={2.1} />
	</button>
	<button
		type="button"
		class="voice-language"
		onclick={toggleLanguage}
		aria-label={`Язык голосового поиска: ${language === 'ru-RU' ? 'русский' : 'английский'}. Нажмите, чтобы переключить`}
		title="Переключить язык распознавания"
	>{language === 'ru-RU' ? 'RU' : 'EN'}</button>
</div>

<style>
	.voice-search { display: inline-flex; flex: none; align-items: center; gap: 4px; }
	.voice-button { display: inline-flex; width: 40px; height: 40px; align-items: center; justify-content: center; border-radius: 999px; background: var(--bg-hover); color: var(--text); transition: background 180ms ease, color 180ms ease, transform 180ms ease; }
	.voice-button:hover { background: var(--bg-active); transform: scale(1.04); }
	.voice-button.listening { background: #d82848; color: white; animation: voice-pulse 1.25s ease-in-out infinite; }
	.voice-language { min-width: 28px; border-radius: 999px; padding: 5px 4px; color: var(--text-tertiary); font-size: 9px; font-weight: 800; letter-spacing: 0.03em; transition: color 160ms ease, background 160ms ease; }
	.voice-language:hover { background: var(--bg-hover); color: var(--text); }
	@keyframes voice-pulse { 50% { box-shadow: 0 0 0 6px rgb(216 40 72 / 0.18); } }
	@media (prefers-reduced-motion: reduce) { .voice-button, .voice-language { transition: none; } .voice-button.listening { animation: none; } }
</style>
