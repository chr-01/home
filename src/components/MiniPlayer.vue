<template>
  <div class="mini-player">
    <!-- 第一排：歌曲名 / 歌手（居中） -->
    <div class="info">
      <div class="name text-hidden">{{ songName }}</div>
      <div class="artist text-hidden">{{ songArtist }}</div>
    </div>

    <!-- 第二排：播放进度滑条 -->
    <div class="progress">
      <input
        class="slider"
        type="range"
        min="0"
        max="1000"
        step="1"
        :value="progressVal"
        :disabled="!playlist.length"
        :style="{ '--p': progressVal / 10 + '%' }"
        @input="onSeek"
      />
    </div>

    <!-- 第三排：循环（最左） 上一首 播放 下一首（居中） …… 歌单（最右） -->
    <div class="controls">
      <button class="btn loop-btn" :title="loopTitle" @click="cycleLoop">
        <!-- 不循环 -->
        <svg v-if="loopMode === 'none'" viewBox="0 0 24 24" class="i-svg dim">
          <path
            d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"
            fill="currentColor"
          />
        </svg>
        <!-- 列表循环 -->
        <svg v-else-if="loopMode === 'list'" viewBox="0 0 24 24" class="i-svg">
          <path
            d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"
            fill="currentColor"
          />
        </svg>
        <!-- 单曲循环 -->
        <svg v-else viewBox="0 0 24 24" class="i-svg">
          <path
            d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"
            fill="currentColor"
          />
          <text x="12" y="15.5" text-anchor="middle" font-size="8.5" font-weight="bold" fill="currentColor">1</text>
        </svg>
      </button>
      <div class="btns">
        <button class="btn" title="上一首" @click="prev">
          <Icon size="18"><GoStart theme="filled" /></Icon>
        </button>
        <button class="btn main" :title="playing ? '暂停' : '播放'" @click="toggle">
          <Icon size="22">
            <Pause v-if="playing" theme="filled" />
            <PlayOne v-else theme="filled" />
          </Icon>
        </button>
        <button class="btn" title="下一首" @click="next">
          <Icon size="18"><GoEnd theme="filled" /></Icon>
        </button>
      </div>
      <button class="btn list-btn" title="播放列表" @click="listShow = !listShow">
        <Icon size="18"><MusicMenu theme="filled" /></Icon>
      </button>
    </div>

    <!-- 歌单弹出层 -->
    <Transition name="pop">
      <div class="playlist" v-show="listShow">
        <div class="pl-head">
          <span>播放列表（{{ playlist.length }}）</span>
          <span class="close" @click="listShow = false">×</span>
        </div>
        <div class="pl-body">
          <div
            class="pl-item"
            v-for="(s, i) in playlist"
            :key="i"
            :class="{ active: i === index }"
            @click="playAt(i)"
          >
            <span class="pl-name text-hidden">{{ s.name }}</span>
            <span class="pl-artist text-hidden">{{ s.artist }}</span>
          </div>
          <div v-if="!playlist.length" class="pl-empty">
            暂无歌曲，请在后台配置音乐
          </div>
        </div>
      </div>
    </Transition>

    <audio ref="audioEl" preload="auto"></audio>
  </div>
</template>

<script setup>
import { Icon } from "@vicons/utils";
import { GoStart, GoEnd, PlayOne, Pause, MusicMenu } from "@icon-park/vue-next";
import { mainStore } from "@/store";

const store = mainStore();
const audioEl = ref(null);

// 播放数据
const playlist = ref([]);
const index = ref(0);
const playing = ref(false);
const progressVal = ref(0); // 0 ~ 1000
const loopMode = ref("list"); // list | one | none
const listShow = ref(false);

const songName = computed(() => playlist.value[index.value]?.name || "暂无歌曲");
const songArtist = computed(() => playlist.value[index.value]?.artist || "请在后台配置");

const loopTitle = computed(
  () =>
    ({
      list: "列表循环",
      one: "单曲循环",
      none: "不循环",
    })[loopMode.value],
);

// 用模板 + 变量还原歌曲地址（直链优先）
const resolveSrc = (song, tpl) => {
  if (song.url && song.url.trim()) return song.url.trim();
  if (!tpl) return "";
  return String(tpl).replace(/\{(\w+)\}/g, (m, k) =>
    song.vars && song.vars[k] != null ? String(song.vars[k]) : m,
  );
};

// 载入后台音乐配置
const loadMusic = async () => {
  try {
    const res = await fetch("/api/music");
    if (!res.ok) throw new Error("bad response");
    const cfg = await res.json();
    const tpl = cfg.apiTemplate || "";
    playlist.value = (cfg.songs || [])
      .map((s) => ({
        name: s.name || "未知歌曲",
        artist: s.artist || "未知歌手",
        src: resolveSrc(s, tpl),
      }))
      .filter((s) => s.src);
    if (playlist.value.length) {
      index.value = Math.min(index.value, playlist.value.length - 1);
      loadCurrent(false);
    }
  } catch {
    // 后台未启动时静默，保持界面可用
  }
};

// 载入当前曲目
const loadCurrent = (autoPlay = true) => {
  const audio = audioEl.value;
  if (!audio || !playlist.value[index.value]) return;
  audio.src = playlist.value[index.value].src;
  progressVal.value = 0;
  if (autoPlay) {
    audio.play().catch(() => {
      playing.value = false;
    });
  }
};

// 播放 / 暂停
const toggle = () => {
  const audio = audioEl.value;
  if (!audio || !playlist.value.length) return;
  if (audio.paused) {
    if (!audio.src) loadCurrent(true);
    else audio.play().catch(() => {});
  } else {
    audio.pause();
  }
};

const playAt = (i) => {
  index.value = i;
  listShow.value = false;
  loadCurrent(true);
};

const prev = () => {
  if (!playlist.value.length) return;
  index.value = (index.value - 1 + playlist.value.length) % playlist.value.length;
  loadCurrent(true);
};

const next = () => {
  if (!playlist.value.length) return;
  index.value = (index.value + 1) % playlist.value.length;
  loadCurrent(true);
};

const cycleLoop = () => {
  loopMode.value = { list: "one", one: "none", none: "list" }[loopMode.value];
};

// 进度条拖动
const onSeek = (e) => {
  const audio = audioEl.value;
  if (!audio || !audio.duration) return;
  progressVal.value = Number(e.target.value);
  audio.currentTime = (progressVal.value / 1000) * audio.duration;
};

// 同步播放状态到全局 store（页脚歌词位显示当前歌曲）
const syncStore = () => {
  const cur = playlist.value[index.value];
  if (cur) {
    store.setPlayerData(cur.name, cur.artist);
    store.setPlayerLrc(`${cur.name} - ${cur.artist}`);
  }
};

onMounted(() => {
  const audio = audioEl.value;

  audio.addEventListener("timeupdate", () => {
    if (audio.duration) {
      progressVal.value = Math.round((audio.currentTime / audio.duration) * 1000);
    }
  });

  audio.addEventListener("play", () => {
    playing.value = true;
    store.setPlayerState(false);
    syncStore();
  });

  audio.addEventListener("pause", () => {
    playing.value = false;
    store.setPlayerState(true);
  });

  audio.addEventListener("ended", () => {
    if (loopMode.value === "one") {
      audio.currentTime = 0;
      audio.play().catch(() => {});
    } else if (loopMode.value === "list") {
      next();
    } else {
      // 不循环：到末首停住，否则顺延
      if (index.value < playlist.value.length - 1) next();
      else playing.value = false;
    }
  });

  loadMusic();
});

onBeforeUnmount(() => {
  audioEl.value?.pause();
});

defineExpose({ loadMusic });
</script>

<style lang="scss" scoped>
.mini-player {
  position: relative;
  width: 100%;
  max-width: 460px;
  margin-top: 1.25rem;
  padding: 14px 18px 12px;
  border-radius: 14px;
  /* 非常淡的玻璃：能看透背面，但边界与高光提示它是一块玻璃 */
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(12px) saturate(1.15);
  -webkit-backdrop-filter: blur(12px) saturate(1.15);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    0 8px 24px rgba(0, 0, 0, 0.12);
  animation: fade 0.5s;

  @media (max-width: 720px) {
    max-width: 100%;
  }

  /* ---- 第一排：歌曲信息 ---- */
  .info {
    text-align: center;
    .name {
      font-size: 1.15rem;
      font-weight: 600;
      letter-spacing: 0.5px;
    }
    .artist {
      margin-top: 2px;
      font-size: 0.85rem;
      color: rgba(255, 255, 255, 0.62);
    }
  }

  /* ---- 第二排：进度滑条 ---- */
  .progress {
    margin: 12px 2px 4px;
    .slider {
      --p: 0%;
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      height: 4px;
      border-radius: 4px;
      background: linear-gradient(
        to right,
        rgba(255, 255, 255, 0.85) var(--p),
        rgba(255, 255, 255, 0.22) var(--p)
      );
      outline: none;
      cursor: pointer;

      &::-webkit-slider-thumb {
        -webkit-appearance: none;
        width: 11px;
        height: 11px;
        border-radius: 50%;
        background: #ffffff;
        border: none;
        box-shadow: 0 0 6px rgba(0, 0, 0, 0.3);
        cursor: pointer;
      }
      &::-moz-range-thumb {
        width: 11px;
        height: 11px;
        border-radius: 50%;
        background: #ffffff;
        border: none;
        cursor: pointer;
      }
      &:disabled {
        opacity: 0.4;
        cursor: default;
      }
    }
  }

  /* ---- 第三排：控制按钮 ---- */
  .controls {
    position: relative;
    display: flex;
    justify-content: center;
    align-items: center;
    padding-top: 4px;

    .btns {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 34px;
      border-radius: 10px;
      border: none;
      background: transparent;
      color: rgba(255, 255, 255, 0.9);
      cursor: pointer;
      transition: background 0.25s, transform 0.2s;
      padding: 0;

      &:hover {
        background: rgba(255, 255, 255, 0.14);
      }
      &:active {
        transform: scale(0.92);
      }

      &.main {
        width: 40px;
        height: 40px;
        border-radius: 12px;
        background: rgba(255, 255, 255, 0.12);
        &:hover {
          background: rgba(255, 255, 255, 0.2);
        }
      }

      .i-svg {
        width: 17px;
        height: 17px;
        display: block;
        &.dim {
          opacity: 0.42;
        }
      }

      :deep(.i-icon) {
        display: flex;
        align-items: center;
        justify-content: center;
      }
    }

    /* 循环按钮：第三排最左端（与右端歌单对称） */
    .loop-btn {
      position: absolute;
      left: 0;
      color: rgba(255, 255, 255, 0.62);
      &:hover {
        color: rgba(255, 255, 255, 0.92);
      }
    }

    /* 歌单按钮：第三排右端 */
    .list-btn {
      position: absolute;
      right: 0;
      color: rgba(255, 255, 255, 0.62);
      &:hover {
        color: rgba(255, 255, 255, 0.92);
      }
    }
  }

  /* ---- 歌单弹层：玻璃透色彩不透字 ---- */
  .playlist {
    position: absolute;
    left: 0;
    bottom: calc(100% + 10px);
    width: 100%;
    border-radius: 12px;
    background: rgba(24, 26, 33, 0.74);
    backdrop-filter: blur(30px) saturate(1.2);
    -webkit-backdrop-filter: blur(30px) saturate(1.2);
    border: 1px solid rgba(255, 255, 255, 0.16);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.12),
      0 12px 32px rgba(0, 0, 0, 0.22);
    overflow: hidden;
    z-index: 5;

    .pl-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 14px 8px;
      font-size: 0.9rem;
      color: rgba(255, 255, 255, 0.85);
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      .close {
        cursor: pointer;
        font-size: 1.1rem;
        line-height: 1;
        color: rgba(255, 255, 255, 0.6);
        padding: 0 4px;
        &:hover {
          color: #fff;
        }
      }
    }

    .pl-body {
      max-height: 224px;
      overflow-y: auto;
      padding: 6px;

      &::-webkit-scrollbar {
        width: 4px;
      }
      &::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.25);
        border-radius: 4px;
      }

      .pl-item {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 10px;
        padding: 8px 10px;
        border-radius: 8px;
        cursor: pointer;
        transition: background 0.2s;

        &:hover {
          background: rgba(255, 255, 255, 0.12);
        }
        &.active {
          background: rgba(255, 255, 255, 0.16);
        }

        .pl-name {
          font-size: 0.92rem;
          flex: 1;
        }
        .pl-artist {
          font-size: 0.78rem;
          color: rgba(255, 255, 255, 0.55);
          max-width: 40%;
          text-align: right;
        }
      }

      .pl-empty {
        padding: 22px 10px;
        text-align: center;
        font-size: 0.85rem;
        color: rgba(255, 255, 255, 0.5);
      }
    }
  }
}

// 弹出动画
.pop-enter-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}
.pop-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.pop-enter-from,
.pop-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
