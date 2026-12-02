<script setup lang="ts">
definePageMeta({ layout: false })
useHead({ title: '四格旋盤 Quarter Turn · 遊樂場' })
const route = useRoute()
const seed = computed(() => typeof route.query.seed === 'string' ? route.query.seed : undefined)
</script>

<template><QuarterTurnGame :seed="seed" /></template>
