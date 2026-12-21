<script setup>
defineProps({
    name:{type:String,required:true},
    filled:{type:Boolean,default:false},
})
</script>

<template>
 <!-- 首页 -->
  <svg v-if="name === 'home'" width="23" height="23" viewBox="0 0 24 24" fill="none">
    <path v-if="filled"
      d="M4 10.2L12 3.8l8 6.4V20a1 1 0 0 1-1 1h-4.8v-6.2h-4.4V21H5a1 1 0 0 1-1-1v-9.8Z"
      fill="currentColor"
    />
    <path v-else
      d="M4 10.2L12 3.8l8 6.4V20a1 1 0 0 1-1 1h-4.8v-6.2h-4.4V21H5a1 1 0 0 1-1-1v-9.8Z"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linejoin="round"
    />
  </svg>

  <!-- 监测 -->
  <svg v-else-if="name === 'monitor'" width="23" height="23" viewBox="0 0 24 24" fill="none">
    <template v-if="filled">
      <circle cx="12" cy="12" r="9" fill="currentColor" />
      <circle cx="12" cy="12" r="3.4" fill="var(--md-secondary-container)" />
    </template>

    <template v-else>
      <circle cx="12" cy="12" r="8.2" stroke="currentColor" stroke-width="1.8" />
      <circle cx="12" cy="12" r="3.2" stroke="currentColor" stroke-width="1.8" />
    </template>
  </svg>

  <!-- 历史 -->
  <svg v-else-if="name === 'history'" width="23" height="23" viewBox="0 0 24 24" fill="none">
    <template v-if="filled">
      <rect x="4" y="10" width="4" height="10" rx="1.4" fill="currentColor" />
      <rect x="10" y="4" width="4" height="16" rx="1.4" fill="currentColor" />
      <rect x="16" y="13" width="4" height="7" rx="1.4" fill="currentColor" />
    </template>
    <template v-else>
      <rect x="4.5" y="10.5" width="3.5" height="9" rx="1" stroke="currentColor" stroke-width="1.7" />
      <rect x="10.25" y="4.5" width="3.5" height="15" rx="1" stroke="currentColor" stroke-width="1.7" />
      <rect x="16" y="13" width="3.5" height="6.5" rx="1" stroke="currentColor" stroke-width="1.7" />
    </template>
  </svg>

  <!-- 浅色模式（太阳） -->
  <svg v-else-if="name === 'sun'" width="22" height="22" viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.8" />
    <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
  </svg>

  <!-- 深色模式（月亮） -->
  <svg v-else-if="name === 'moon'" width="22" height="22" viewBox="0 0 24 24" fill="none">
    <path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
  </svg>

  <!-- 关于 -->
  <svg v-else width="23" height="23" viewBox="0 0 24 24" fill="none">
    <template v-if="filled">
      <circle cx="12" cy="12" r="9" fill="currentColor" />
      <circle cx="12" cy="8.2" r="1.2" fill="var(--md-secondary-container)" />
      <path d="M12 11.4v5.2" stroke="var(--md-secondary-container)" stroke-width="2" stroke-linecap="round" />
    </template>
    
    <template v-else>
      <circle cx="12" cy="12" r="8.2" stroke="currentColor" stroke-width="1.8" />
      <circle cx="12" cy="8.3" r="1" fill="currentColor" />
      <path d="M12 11.5v5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
    </template>
  </svg>
    
</template>