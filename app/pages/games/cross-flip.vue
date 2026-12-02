<script setup lang="ts">
definePageMeta({ layout: false })
useHead({ title: '交叉翻燈 Cross Flip · 遊樂場' })
const route = useRoute()
const seed = computed(() => typeof route.query.seed === 'string' ? route.query.seed : undefined)
</script>

<template><CrossFlipGame :seed="seed" /></template>
