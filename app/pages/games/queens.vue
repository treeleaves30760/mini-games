<script setup lang="ts">
import { SIZES } from '~/games/queens'

definePageMeta({ layout: false })
useHead({ title: '分區皇后 Region Queens · 遊樂場' })
const route = useRoute()
const seed = computed(() => typeof route.query.seed === 'string' ? route.query.seed : undefined)
const initialSize = computed(() => SIZES.find(n => String(n) === route.query.size) ?? 5)
// Public links use one-based puzzle numbers; unknown values open puzzle 1.
const initialRound = computed(() => {
  const value = route.query.round
  return typeof value === 'string' && /^[1-9]\d{0,11}$/.test(value) ? Number(value) - 1 : 0
})
</script>

<template><QueensGame :seed="seed" :initial-size="initialSize" :initial-round="initialRound" /></template>
