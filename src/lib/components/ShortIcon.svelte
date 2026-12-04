<script lang="ts">
	type Name = 'heart' | 'comment' | 'bookmark' | 'share' | 'sound' | 'plus' | 'check';

	let {
		name,
		size = 32,
		active = false,
		class: className = ''
	}: {
		name: Name;
		size?: number;
		active?: boolean;
		class?: string;
	} = $props();

	const heartPath =
		'M12 21.1l-1.35-1.23C5.6 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.6 6.86-8.65 11.37L12 21.1z';

	const commentPath =
		'M12 2.6c-5.52 0-10 3.8-10 8.5 0 2.5 1.28 4.73 3.3 6.26L4.5 21.2c-.15.44.34.8.73.55l4.05-2.6c.86.16 1.77.25 2.72.25 5.52 0 10-3.8 10-8.5s-4.48-8.5-10-8.5Z';

	const commentDots = [
		'M8.4 9.8a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 1 0 0-2.2Z',
		'M12 9.8a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 1 0 0-2.2Z',
		'M15.6 9.8a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 1 0 0-2.2Z'
	].join(' ');

	const bookmarkPath =
		'M6.4 2.8h11.2c.9 0 1.6.72 1.6 1.6v16.2c0 .93-1.06 1.45-1.8.9L12 18.2l-5.4 3.3c-.74.55-1.8.03-1.8-.9V4.4c0-.88.72-1.6 1.6-1.6Z';

	const sharePath =
		'M14 5.6V2.5c0-.66.8-1 1.27-.53l7.5 7.05c.3.28.3.75 0 1.03l-7.5 7.05c-.47.47-1.27.13-1.27-.53V13c-5.9 0-9 1.1-10.6 3.5-.38.55-1.2.2-1.08-.45C3.4 9.9 7.6 6.2 14 5.6Z';

	const soundPath =
		'M9.8 19a2.9 2.9 0 1 1-2-2.75V5.6c0-.4.28-.75.67-.83l9.4-1.88c.55-.11 1.07.3 1.07.86v9.7a2.9 2.9 0 1 1-2-2.75V6.3l-7.14 1.43V19Z';
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	class="block shrink-0 {className}"
	aria-hidden="true"
	focusable="false"
>
	{#if name === 'heart'}
		<path
			d={heartPath}
			fill={active ? 'currentColor' : 'none'}
			stroke="currentColor"
			stroke-width={active ? 0 : 2.1}
			stroke-linejoin="round"
		/>
	{:else if name === 'comment'}
		<path d="{commentPath} {commentDots}" fill="currentColor" fill-rule="evenodd" />
	{:else if name === 'bookmark'}
		<path
			d={bookmarkPath}
			fill={active ? 'currentColor' : 'none'}
			stroke="currentColor"
			stroke-width={active ? 0 : 2.1}
			stroke-linejoin="round"
		/>
	{:else if name === 'share'}
		<path d={sharePath} fill="currentColor" />
	{:else if name === 'sound'}
		<path d={soundPath} fill="currentColor" />
	{:else if name === 'plus'}
		<path
			d="M12 5v14M5 12h14"
			stroke="currentColor"
			stroke-width="3.6"
			stroke-linecap="round"
			fill="none"
		/>
	{:else if name === 'check'}
		<path
			d="M4.5 12.5l5 5L20 6.5"
			stroke="currentColor"
			stroke-width="3.2"
			stroke-linecap="round"
			stroke-linejoin="round"
			fill="none"
		/>
	{/if}
</svg>
