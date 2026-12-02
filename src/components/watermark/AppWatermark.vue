<script setup lang="ts">
import { onMounted, watchEffect } from 'vue';

const props = defineProps<{ enabled: boolean; lines: readonly string[] }>();

// AI modified: one non-interactive tile covers the workspace and its portalled dialogs.
onMounted(() =>
  watchEffect((onCleanup) => {
    if (!props.enabled) return;
    const lines = props.lines.filter(Boolean);
    if (!lines.length) return;
    const layer = document.createElement('div');
    layer.setAttribute('aria-hidden', 'true');
    layer.dataset.slot = 'app-watermark';
    const host = document.body;
    const styles = document.createElement('div').style;
    styles.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:2147483645;background-repeat:repeat';
    function draw() {
      const canvas = document.createElement('canvas');
      const width = 310,
        height = Math.max(160, lines.length * 30 + 70);
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ink = canvas.getContext('2d');
      if (!ink) return;
      ink.scale(scale, scale);
      ink.translate(width / 2, height / 2);
      ink.rotate(-Math.PI / 8);
      ink.font = '14px system-ui, sans-serif';
      ink.fillStyle = document.documentElement.classList.contains('dark')
        ? 'rgba(255, 255, 255, .14)'
        : 'rgba(32, 40, 53, .14)';
      ink.textAlign = 'center';
      ink.textBaseline = 'middle';
      lines.forEach((line, index) =>
        ink.fillText(line, 0, (index - (lines.length - 1) / 2) * 21, width - 44),
      );
      styles.backgroundImage = 'url("' + canvas.toDataURL() + '")';
      styles.backgroundSize = width + 'px ' + height + 'px';
      layer.style.cssText = styles.cssText;
    }
    draw();
    host.append(layer);
    const integrity = new MutationObserver(() => {
      if (layer.parentNode !== host) host.append(layer);
      if (layer.style.cssText !== styles.cssText) layer.style.cssText = styles.cssText;
      if (layer.hidden) layer.hidden = false;
      if (layer.hasAttribute('class')) layer.removeAttribute('class');
    });
    integrity.observe(host, { childList: true });
    integrity.observe(layer, { attributes: true, attributeFilter: ['style', 'hidden', 'class'] });
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    onCleanup(() => {
      integrity.disconnect();
      theme.disconnect();
      layer.remove();
    });
  }),
);
</script>

<template></template>
