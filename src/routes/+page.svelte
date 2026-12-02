<script lang="ts">
 import { onMount } from 'svelte';
 import markup from '$lib/game-markup.html?raw';
 import { initGame } from '$lib/game.js';
 import '$lib/game.css';
 let host: HTMLDivElement;
 onMount(() => { const root = host.querySelector<HTMLElement>('#tiny-clash'); if (root) return initGame(root); });
</script>
<svelte:head><title>Tiny Clash — Small heroes. Big battles.</title></svelte:head>
<div bind:this={host}>{@html markup}</div>
<style>:global(html),:global(body){margin:0;min-height:100%;background:#fff8ef}</style>
