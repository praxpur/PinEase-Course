import { defineConfig } from "vite"
import vue from '@vitejs/plugin-vue'
import vueDevToold from 'vite-plugin-vue-devtools'

export default defineConfig({
    plugins:[vue(),vueDevToold()],
    base: './',
    worker:{
        format:'es',
    },
})