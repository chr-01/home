<template>
  <div :class="store.mobileOpenState ? 'left hidden' : 'left'">
    <Message />
    <SocialLinks />
    <!-- 播放器：外显模式内嵌；一言打开模式弹窗（Teleport 到 body 避免 transform 定位问题） -->
    <Teleport to="body" :disabled="!isPopup">
      <div v-if="store.uiPlayerMode === 'external' || store.playerPopup" :class="isPopup ? 'player-popup-mask' : 'player-anchor'" @click.self="closePopup">
        <MiniPlayer />
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { mainStore } from "@/store";
import Message from "@/components/Message.vue";
import SocialLinks from "@/components/SocialLinks.vue";
import MiniPlayer from "@/components/MiniPlayer.vue";
const store = mainStore();

const isPopup = computed(
  () => store.uiPlayerMode === "hitokoto" && store.playerPopup
);

const closePopup = () => {
  store.playerPopup = false;
};

// Esc 关闭弹窗
const onKeydown = (e) => {
  if (e.key === "Escape" && store.playerPopup) store.playerPopup = false;
};
onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<style lang="scss" scoped>
.left {
  // flex: 1 0 0%;
  width: 50%;
  margin-right: 10px;
  // 整体上移，为下方播放器腾出空间
  transform: translateY(-24px);
  &.hidden {
    display: none;
  }
  @media (max-width: 720px) {
    margin-right: 0;
    width: 100%;
    transform: translateY(-20px);
  }
}

/* 播放器外显 / 一言打开弹窗 */
.player-anchor {
  width: 100%;
}
.player-popup-mask {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(12, 14, 18, 0.5);
}
</style>
