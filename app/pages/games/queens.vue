<script setup lang="ts">
definePageMeta({ layout: false })
useHead({ title: '分區皇后 Region Queens · 遊樂場' })
const route = useRoute()
const seed = computed(() => typeof route.query.seed === 'string' ? route.query.seed : undefined)
</script>

<template><QueensGame :seed="seed" /></template>
