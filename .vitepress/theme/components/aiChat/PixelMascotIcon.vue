<template>
  <svg
    class="pixel-mascot-svg"
    :width="size"
    :height="size"
    viewBox="0 0 16 16"
    fill="none"
    shape-rendering="crispEdges"
    aria-hidden="true"
  >
    <rect x="3" y="1" width="10" height="1" fill="#1D4ED8" />
    <rect x="2" y="2" width="1" height="1" fill="#1D4ED8" />
    <rect x="3" y="2" width="10" height="1" fill="#60A5FA" />
    <rect x="13" y="2" width="1" height="1" fill="#1D4ED8" />
    <rect x="1" y="3" width="1" height="1" fill="#1D4ED8" />
    <rect x="2" y="3" width="1" height="1" fill="#60A5FA" />
    <rect x="3" y="3" width="11" height="1" fill="#3B82F6" />
    <rect x="14" y="3" width="1" height="1" fill="#1D4ED8" />
    <rect x="1" y="4" width="1" height="1" fill="#1D4ED8" />
    <rect x="2" y="4" width="4" height="1" fill="#3B82F6" />
    <rect x="6" y="4" width="4" height="1" fill="#FFFFFF" />
    <rect x="10" y="4" width="4" height="1" fill="#3B82F6" />
    <rect x="14" y="4" width="1" height="1" fill="#1D4ED8" />
    <rect x="1" y="5" width="1" height="1" fill="#1D4ED8" />
    <rect x="2" y="5" width="3" height="1" fill="#3B82F6" />
    <rect x="5" y="5" width="2" height="1" fill="#FFFFFF" />
    <rect x="7" y="5" width="2" height="1" fill="#3B82F6" />
    <rect x="9" y="5" width="2" height="1" fill="#FFFFFF" />
    <rect x="11" y="5" width="3" height="1" fill="#3B82F6" />
    <rect x="14" y="5" width="1" height="1" fill="#1D4ED8" />
    <rect x="1" y="6" width="1" height="1" fill="#1D4ED8" />
    <rect x="2" y="6" width="7" height="1" fill="#3B82F6" />
    <rect x="9" y="6" width="2" height="1" fill="#FFFFFF" />
    <rect x="11" y="6" width="3" height="1" fill="#3B82F6" />
    <rect x="14" y="6" width="1" height="1" fill="#1D4ED8" />
    <rect x="1" y="7" width="1" height="1" fill="#1D4ED8" />
    <rect x="2" y="7" width="6" height="1" fill="#3B82F6" />
    <rect x="8" y="7" width="2" height="1" fill="#FFFFFF" />
    <rect x="10" y="7" width="4" height="1" fill="#3B82F6" />
    <rect x="14" y="7" width="1" height="1" fill="#1D4ED8" />
    <rect x="1" y="8" width="1" height="1" fill="#1D4ED8" />
    <rect x="2" y="8" width="5" height="1" fill="#3B82F6" />
    <rect x="7" y="8" width="2" height="1" fill="#FFFFFF" />
    <rect x="9" y="8" width="5" height="1" fill="#3B82F6" />
    <rect x="14" y="8" width="1" height="1" fill="#1D4ED8" />
    <rect x="1" y="9" width="1" height="1" fill="#1D4ED8" />
    <rect x="2" y="9" width="12" height="1" fill="#3B82F6" />
    <rect x="14" y="9" width="1" height="1" fill="#1D4ED8" />
    <rect x="1" y="10" width="1" height="1" fill="#1D4ED8" />
    <rect x="2" y="10" width="5" height="1" fill="#3B82F6" />
    <rect x="7" y="10" width="2" height="1" fill="#FFFFFF" />
    <rect x="9" y="10" width="4" height="1" fill="#3B82F6" />
    <rect x="13" y="10" width="1" height="1" fill="#2563EB" />
    <rect x="14" y="10" width="1" height="1" fill="#1D4ED8" />
    <rect x="1" y="11" width="1" height="1" fill="#1D4ED8" />
    <rect x="2" y="11" width="12" height="1" fill="#2563EB" />
    <rect x="14" y="11" width="1" height="1" fill="#1D4ED8" />
    <rect x="2" y="12" width="3" height="1" fill="#1D4ED8" />
    <rect x="5" y="12" width="2" height="1" fill="#2563EB" />
    <rect x="7" y="12" width="7" height="1" fill="#1D4ED8" />
    <rect x="3" y="13" width="2" height="1" fill="#1D4ED8" />
    <rect x="5" y="13" width="1" height="1" fill="#2563EB" />
    <rect x="6" y="13" width="1" height="1" fill="#1D4ED8" />
    <rect x="3" y="14" width="3" height="1" fill="#1D4ED8" />
  </svg>
</template>

<script setup>
defineProps({
  size: {
    type: [Number, String],
    default: 20
  }
})
</script>

<style scoped>
.pixel-mascot-svg {
  display: block;
  flex-shrink: 0;
  image-rendering: pixelated;
}
</style>
