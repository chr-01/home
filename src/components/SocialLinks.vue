<template>
  <!-- 社交链接 -->
  <div class="social">
    <div class="link">
      <a
        v-for="item in socialLinks"
        :key="item.name"
        :href="item.type === 'contact' ? undefined : item.url"
        :target="item.type === 'contact' ? undefined : '_blank'"
        @click="onClick($event, item)"
        @mouseenter="socialTip = item.tip"
        @mouseleave="socialTip = '通过这里联系我吧'"
      >
        <img class="icon" :src="item.icon" height="24" />
      </a>
    </div>
    <span class="tip">{{ socialTip }}</span>
  </div>

  <!-- 内嵌玻璃联系弹窗（非浏览器弹窗） -->
  <Teleport to="body">
    <Transition name="pop">
      <div v-if="contactShow" class="contact-mask" @click.self="closeContact">
        <div class="contact-card">
          <img class="c-icon" :src="contactItem.icon" height="42" alt="" />
          <div class="c-name">{{ contactItem.name }}</div>

          <div v-if="contactItem.info" class="c-info">
            <span class="c-text">{{ contactItem.info }}</span>
            <button class="c-copy" @click="copyInfo">{{ copyText }}</button>
          </div>
          <div v-else class="c-info empty">请在后台填写显示内容</div>

          <img
            v-if="contactItem.qr"
            class="c-qr"
            :src="contactItem.qr"
            alt="二维码"
            draggable="false"
          />

          <button class="c-close" @click="closeContact">关闭</button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import defaultSocialLinks from "@/assets/socialLinks.json";

// 社交链接（后台可管理，后台不可用时回退内置数据）
const socialLinks = ref([...defaultSocialLinks]);

// 社交链接提示
const socialTip = ref("通过这里联系我吧");

// 联系弹窗
const contactShow = ref(false);
const contactItem = ref({});
const copyText = ref("复制");

// 点击分流：contact 类型弹内嵌小窗，其余走普通链接
const onClick = (e, item) => {
  if (item.type === "contact") {
    e.preventDefault();
    contactItem.value = item;
    copyText.value = "复制";
    contactShow.value = true;
  }
};

const closeContact = () => {
  contactShow.value = false;
};

// 复制联系信息
const copyInfo = async () => {
  const text = contactItem.value.info || "";
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    copyText.value = "已复制";
    setTimeout(() => (copyText.value = "复制"), 1500);
  } catch {
    // 剪贴板不可用时允许手动选择文本
  }
};

// Esc 关闭
const onKeydown = (e) => {
  if (e.key === "Escape" && contactShow.value) closeContact();
};

// 从后台拉取联系方式
const loadSocial = async () => {
  try {
    const res = await fetch("/api/social");
    if (!res.ok) throw new Error("bad response");
    const data = await res.json();
    if (Array.isArray(data) && data.length) socialLinks.value = data;
  } catch {
    // 后台未启动时使用内置列表
  }
};

onMounted(() => {
  loadSocial();
  window.addEventListener("keydown", onKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
});
</script>

<style lang="scss" scoped>
.social {
  margin-top: 1rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  max-width: 460px;
  width: 100%;
  height: 42px;
  background-color: transparent;
  border-radius: 6px;
  backdrop-filter: blur(0);
  animation: fade 0.5s;
  transition:
    background-color 0.3s,
    backdrop-filter 0.3s;
  @media (max-width: 840px) {
    max-width: 100%;
    justify-content: center;
    .link {
      justify-content: space-evenly !important;
      width: 90%;
    }
    .tip {
      display: none !important;
    }
  }

  .link {
    display: flex;
    align-items: center;
    justify-content: center;
    a {
      display: inherit;
      margin: 0 6px;
      border-radius: 8px;
      transition: transform 0.3s;
      &:hover {
        transform: scale(1.15);
      }
      &:active {
        transform: scale(0.95);
      }
      .icon {
        border-radius: 6px;
      }
    }
  }
  .tip {
    transition: opacity 0.3s;
    font-size: 0.95rem;
    margin-left: 12px;
  }
}

/* ---- 内嵌玻璃弹窗：重模糊不透字，只透色彩 ---- */
.contact-mask {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  /* 压暗底层，文字彻底不可读，色彩仍透出 */
  background: rgba(12, 14, 18, 0.5);
}
.contact-card {
  width: min(300px, 86vw);
  padding: 24px 22px 18px;
  border-radius: 16px;
  text-align: center;
  /* 与页面一致的玻璃质感，纯透明度即保证不透文字，模糊只是加分 */
  background: rgba(24, 26, 33, 0.74);
  backdrop-filter: blur(32px) saturate(1.2);
  -webkit-backdrop-filter: blur(32px) saturate(1.2);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    0 20px 48px rgba(0, 0, 0, 0.4);

  .c-icon {
    display: block;
    margin: 0 auto 8px;
  }
  .c-name {
    font-size: 1.15rem;
    font-weight: 600;
    margin-bottom: 14px;
  }
  .c-info {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 10px;
    padding: 10px 14px;
    margin-bottom: 12px;

    .c-text {
      font-size: 1.08rem;
      letter-spacing: 0.5px;
      user-select: text;
      -webkit-user-select: text;
      word-break: break-all;
    }
    &.empty {
      color: rgba(255, 255, 255, 0.55);
      font-size: 0.9rem;
    }
    .c-copy {
      flex-shrink: 0;
      padding: 4px 12px;
      font-size: 0.82rem;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.2);
      background: rgba(255, 255, 255, 0.14);
      color: #fff;
      cursor: pointer;
      transition:
        background 0.25s,
        transform 0.2s;
      &:hover {
        background: rgba(255, 255, 255, 0.26);
      }
      &:active {
        transform: scale(0.94);
      }
    }
  }
  .c-qr {
    display: block;
    max-width: 176px;
    width: 60%;
    margin: 4px auto 14px;
    border-radius: 10px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: #fff;
  }
  .c-close {
    width: 100%;
    padding: 9px 0;
    border-radius: 10px;
    border: 1px solid rgba(255, 255, 255, 0.18);
    background: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.9);
    font-size: 0.92rem;
    cursor: pointer;
    transition:
      background 0.25s,
      transform 0.2s;
    &:hover {
      background: rgba(255, 255, 255, 0.2);
    }
    &:active {
      transform: scale(0.97);
    }
  }
}

/* 弹出/收起：不对玻璃做 opacity 淡入（backdrop-filter 渐变会跳变），
   玻璃始终不透明，用遮罩底色渐入 + 卡片缩放滑入实现柔和过渡 */
.pop-enter-active {
  animation: mask-dim 0.4s ease;
}
.pop-leave-active {
  animation: mask-dim 0.3s ease reverse;
}
.pop-enter-active .contact-card {
  animation: card-in 0.35s ease;
}
.pop-leave-active .contact-card {
  animation: card-in 0.25s ease reverse;
}
@keyframes mask-dim {
  from {
    background-color: rgba(12, 14, 18, 0);
  }
  to {
    background-color: rgba(12, 14, 18, 0.5);
  }
}
@keyframes card-in {
  from {
    transform: scale(0.94) translateY(12px);
  }
  to {
    transform: scale(1) translateY(0);
  }
}
</style>
