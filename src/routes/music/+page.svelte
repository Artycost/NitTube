<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
</script>

<svelte:head>
	<title>VueTube Music (Beta)</title>
	<meta name="description" content="Музыкальный раздел VueTube скоро появится." />
</svelte:head>

<section class="music-page">
	<div class="music-panel">
		<div class="music-icon"><Icon name="music" size={34} strokeWidth={2} /></div>
		<div class="beta-tag">BETA</div>
		<h1 class="font-display">VueTube Music</h1>
		<p>Музыка на VueTube — скоро здесь.</p>
		<div class="coming-soon"><span></span> Раздел готовится к запуску</div>
	</div>
</section>

<style>
	.music-page { display: grid; min-height: calc(100dvh - 3.5rem); place-items: center; padding: 28px; }
	.music-panel { position: relative; display: flex; width: min(100%, 660px); min-height: 360px; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; border: 1px solid var(--border-strong); border-radius: 30px; background: radial-gradient(70% 80% at 50% 0%, var(--accent-soft), transparent 75%), var(--bg-elevated); padding: 48px 24px; text-align: center; box-shadow: var(--card-shadow); }
	.music-icon { display: grid; width: 78px; height: 78px; place-items: center; border: 1px solid var(--border-strong); border-radius: 24px; background: var(--bg-hover); color: var(--text); }
	.beta-tag { margin-top: 20px; border: 1px solid var(--border-strong); border-radius: 999px; padding: 5px 10px; color: var(--text-secondary); font-size: 10px; font-weight: 800; letter-spacing: 0.14em; }
	h1 { margin-top: 14px; font-size: clamp(26px, 5vw, 38px); font-weight: 800; letter-spacing: -0.04em; }
	.music-panel > p { margin-top: 8px; color: var(--text-secondary); font-size: 14px; }
	.coming-soon { display: inline-flex; align-items: center; gap: 8px; margin-top: 28px; border-radius: 999px; background: var(--bg-hover); padding: 9px 13px; color: var(--text-secondary); font-size: 11px; font-weight: 700; }
	.coming-soon span { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 12px var(--accent-glow); }
	@media (max-width: 640px) { .music-page { padding: 16px; } .music-panel { min-height: 320px; border-radius: 24px; } }
</style>
