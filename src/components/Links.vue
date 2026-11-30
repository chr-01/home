<template>
  <div v-if="siteLinks[0]" class="links">
    <div class="line">
      <Icon size="20">
        <Link />
      </Icon>
      <span class="title">网站列表</span>
    </div>
    <!-- 网站列表 -->
    <Swiper
      v-if="siteLinks[0]"
      :modules="[Pagination, Mousewheel]"
      :slides-per-view="1"
      :space-between="40"
      :pagination="{
        el: '.swiper-pagination',
        clickable: true,
        bulletElement: 'div',
      }"
      :mousewheel="true"
    >
      <SwiperSlide v-for="site in siteLinksList" :key="site">
        <el-row class="link-all" :gutter="20">
          <el-col v-for="(item, index) in site" :span="8" :key="item">
            <div
              class="item cards"
              :style="index < 3 ? 'margin-bottom: 20px' : null"
              @click="jumpLink(item)"
            >
              <Icon size="26">
                <component :is="siteIcon[item.icon] || Link" />
              </Icon>
              <span class="name text-hidden">{{ item.name }}</span>
            </div>
          </el-col>
        </el-row>
      </SwiperSlide>
      <div class="swiper-pagination" />
    </Swiper>
  </div>
</template>

<script setup>
import { Icon } from "@vicons/utils";
// 可前往 https://www.xicons.org 自行挑选并在此处引入
import {
  Link, Blog, CompactDisc, Cloud, Compass, Book, Fire, LaptopCode,
  Home, User, Music, Video, Camera, Gamepad, Code, Terminal, Database,
  Server, Globe, Folder, Star, Heart, Rocket, ShoppingBag, Newspaper,
  GraduationCap, Flask, Leaf, Coffee, Gift, Tag, Flag, Bell, Lock,
  Key, Search, Comments, Envelope, Phone, Image, Palette, Wrench,
  Bug, Wifi, Microchip, Briefcase, Boxes, Bookmark, Trophy, PuzzlePiece,
  Film, Print, Qrcode, Map, ShoppingCart, Microphone, PaintBrush,
} from "@vicons/fa";
import { mainStore } from "@/store";
import { Swiper, SwiperSlide } from "swiper/vue";
import { Pagination, Mousewheel } from "swiper";
import defaultSiteLinks from "@/assets/siteLinks.json";
import "swiper/scss";
import "swiper/scss/pagination";

const store = mainStore();

// 网站链接（后台可管理，后台不可用时回退内置数据）
const siteLinks = ref([...defaultSiteLinks]);

// 计算网站链接
const siteLinksList = computed(() => {
  const result = [];
  for (let i = 0; i < siteLinks.value.length; i += 6) {
    const subArr = siteLinks.value.slice(i, i + 6);
    result.push(subArr);
  }
  return result;
});

// 网站链接图标（后台 icon 字段填对应名称，未匹配时回退 Link 图标）
const siteIcon = {
  Blog, Cloud, CompactDisc, Compass, Book, Fire, LaptopCode,
  Home, User, Music, Video, Camera, Gamepad, Code, Terminal, Database,
  Server, Globe, Folder, Star, Heart, Rocket, ShoppingBag, Newspaper,
  GraduationCap, Flask, Leaf, Coffee, Gift, Tag, Flag, Bell, Lock,
  Key, Search, Comments, Envelope, Phone, Image, Palette, Wrench,
  Bug, Wifi, Microchip, Briefcase, Boxes, Bookmark, Trophy, PuzzlePiece,
  Film, Print, Qrcode, Map, ShoppingCart, Microphone, PaintBrush,
};

// 链接跳转
const jumpLink = (data) => {
  window.open(data.link, "_blank");
};

// 从后台拉取网站列表
const loadLinks = async () => {
  try {
    const res = await fetch("/api/links");
    if (!res.ok) throw new Error("bad response");
    const data = await res.json();
    if (Array.isArray(data) && data.length) siteLinks.value = data;
  } catch {
    // 后台未启动时使用内置列表
  }
};

onMounted(() => {
  loadLinks();
});
</script>

<style lang="scss" scoped>
.links {
  .line {
    margin: 2rem 0.25rem 1rem;
    font-size: 1.1rem;
    display: flex;
    align-items: center;
    animation: fade 0.5s;
    .title {
      margin-left: 8px;
      font-size: 1.15rem;
      text-shadow: 0 0 5px #00000050;
    }
    .admin-entry {
      margin-left: 10px;
      display: flex;
      align-items: center;
      color: rgba(255, 255, 255, 0.45);
      transition: color 0.25s;
      &:hover {
        color: rgba(255, 255, 255, 0.9);
      }
    }
  }
  .swiper {
    left: -10px;
    width: calc(100% + 20px);
    padding: 5px 10px 0;
    z-index: 0;
    .swiper-slide {
      height: 100%;
    }
    .swiper-pagination {
      position: static;
      margin-top: 4px;
      :deep(.swiper-pagination-bullet) {
        background-color: #fff;
        width: 18px;
        height: 4px;
        border-radius: 4px;
        transition: opacity 0.3s;
        &:hover {
          opacity: 1;
        }
      }
    }
  }
  .link-all {
    height: 220px;
    .item {
      height: 100px;
      width: 100%;
      display: flex;
      align-items: center;
      flex-direction: row;
      justify-content: center;
      padding: 0 10px;
      animation: fade 0.5s;

      // 触屏禁用悬停缩放，防止 :hover 粘住导致点按后元素乱动
      @media (hover: hover) {
        &:hover {
          transform: scale(1.02);
          background: rgb(0 0 0 / 40%);
          transition: 0.3s;
        }
      }

      &:active {
        transform: scale(1);
      }

      .name {
        font-size: 1.1rem;
        margin-left: 8px;
      }
      @media (min-width: 720px) and (max-width: 820px) {
        .name {
          display: none;
        }
      }
      @media (max-width: 720px) {
        height: 80px;
      }
      @media (max-width: 460px) {
        flex-direction: column;
        .name {
          font-size: 1rem;
          margin-left: 0;
          margin-top: 8px;
        }
      }
    }
    @media (max-width: 720px) {
      height: 180px;
    }
  }
}
</style>
