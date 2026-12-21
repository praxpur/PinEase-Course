<script setup>
    import { computed, onMounted } from 'vue'
    import { langColor, profile, refreshFromGitHub, repos } from '../lib/profile.js'
    import { vTilt } from '../lib/tilt.js'
    import SplitText from './Split.vue'

    onMounted(() => {
      void refreshFromGitHub()
    })

    const picks = computed(() => repos.slice(0, 4))
    const stats = computed(() => [
      { n: profile.publicRepos, l: '公开仓库' },
      { n: profile.followers, l: '关注者' },
      { n: profile.following, l: '正在关注' },
      { n: picks.value.length, l: '精选项目' },
    ])

    function onAvatarError(event) {
      event.target.src = './icon.svg'
    }
</script>

<template>
    <section class="view about-view">
    <header class="page-head">
      <div>
        <h1><SplitText text="关于我" :stagger="50" /></h1>
        <p class="page-sub">个人简介、GitHub 动态与精选开源项目。</p>
      </div>
    </header>

    <div class="about-body">
      <div v-tilt="5" class="about-hero">
      <div class="about-glow"></div>
      <img
        :src="profile.avatar"
        :alt="profile.name"
        class="about-avatar-img"
        @error="onAvatarError"
      />
      <h2><SplitText :text="profile.name" :stagger="60" /></h2>
      <p class="about-sub">@{{ profile.login }} · {{ profile.bio }}</p>

      <div class="about-meta">
        <span v-if="profile.company">{{ profile.company }}</span>
        <span v-if="profile.location">{{ profile.location }}</span>
        <span>{{ profile.since }} 年加入 GitHub</span>
      </div>

      <div class="about-actions">
        <a :href="profile.url" target="_blank" rel="noopener" class="filled-button state about-link">
          GitHub
        </a>
        <a
          v-if="profile.twitter"
          :href="`https://x.com/${profile.twitter}`"
          target="_blank"
          rel="noopener"
          class="tonal-button state about-link"
        >
          @{{ profile.twitter }}
        </a>
        <a v-if="profile.blog" :href="profile.blog" target="_blank" rel="noopener" class="outlined-button state about-link">
          博客
        </a>
      </div>
    </div>

    <div class="about-stats">
      <article v-for="s in stats" :key="s.l">
        <strong>{{ s.n }}</strong>
        <span>{{ s.l }}</span>
      </article>
    </div>

    <div class="about-section-head">
      <h3>精选项目</h3>
      <a :href="`${profile.url}?tab=repositories`" target="_blank" rel="noopener" class="text-button about-all-link">
        全部项目 <span>→</span>
      </a>
    </div>

    <div class="about-cards">
      <a
        v-for="r in picks"
        :key="r.name"
        v-tilt
        :href="r.url"
        target="_blank"
        rel="noopener"
        class="about-card state"
      >
        <strong>{{ r.name }}</strong>
        <p>{{ r.desc }}</p>
        <span v-if="r.lang" class="repo-lang">
          <i :style="{ background: langColor[r.lang] ?? 'currentColor' }"></i>
          {{ r.lang }}
        </span>
      </a>
      </div>
    </div>
  </section>
</template>