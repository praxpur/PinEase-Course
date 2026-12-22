<script setup>
import { onMounted,ref } from 'vue';
import Logo from '../layout/Logo.vue';

const visible = ref(true)
const leaving = ref(false)

onMounted(()=>{
    setTimeout(()=>{
        leaving.value = true
    },1800)
    setTimeout(()=>{
        visible.value=false
    },2500)
})
</script>

<template>
    <div v-if="visible" class="splash-screen" :class="{leaving}" @click="leaving=true">
        <div class="splash-mark">
            <div class="pine-mark"><Logo animated :size="50" /> </div>
            <div class="splash-word">青松坐姿 · PinEase</div>
            <div class="splash-caption"></div>
        </div>
    </div>
</template>