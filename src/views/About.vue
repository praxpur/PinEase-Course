<script setup>
    import { computed, onMounted } from 'vue'
    import { langColor, profile, refreshFromGitHub, repos } from '../lib/profile.js'
    import { vTilt } from '../lib/tilt.js'
    import SplitText from '../components/effects/Split.vue'

    onMounted(() => {
      void refreshFromGitHub()
    })

    const picks = computed(() => repos.slice(0, 4))
    const stats = computed(() => [
      { numbers: profile.publicRepos, name: '公开仓库' },
      { numbers: profile.followers, name: '关注者' },
      { numbers: profile.following, name: '正在关注' },
      { numbers: picks.value.length, name: '精选项目' },
    ])

    //拉取GH失败用青松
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
      <div class="about-avatar-glow"></div>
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

      <div class="about-contact">
        <a 
          :href="profile.url" 
          target="_blank" 
          rel="noopener" 
          class="filled-button state about-link">
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
          </svg>
          <span>GitHub</span>
        </a>

        <a
          v-if="profile.twitter"
          :href="`https://x.com/${profile.twitter}`"
          target="_blank"
          rel="noopener"
          class="tonal-button state about-link"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
          </svg>
          <span>@{{ profile.twitter }}</span>
        </a>

        <a v-if="profile.blog" :href="profile.blog" target="_blank" rel="noopener" class="outlined-button state about-link">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M3.6 9h16.8M3.6 15h16.8" />
            <path d="M12 3a13.5 13.5 0 0 0 0 18 13.5 13.5 0 0 0 0-18Z" />
          </svg>
          <span>博客</span>
        </a>
        
      </div>
    </div>


    
    <div class="about-stats">
      <article v-for="s in stats" :key="s.name">
        <strong>{{ s.numbers }}</strong>
        <span>{{ s.name }}</span>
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