import { defineConfig } from "vite"
import vue from '@vitejs/plugin-vue'
import vueDevToold from 'vite-plugin-vue-devtools'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// 文件内容变化时更换浏览器缓存键。长度取未压缩文件大小，gzip 下也能显示进度。
function visionAssets() {
    const assets = {}
    for (const dir of ['wasm', 'models']) {
        for (const name of readdirSync(join('public', dir))) {
            if (!/\.(js|wasm|task)$/.test(name)) continue
            const data = readFileSync(join('public', dir, name))
            assets[name] = { size: data.length, hash: createHash('sha256').update(data).digest('hex') }
        }
    }
    return assets
}

export default defineConfig({
    plugins:[vue(),vueDevToold()],
    base: './',
    define: { __VISION_ASSETS__: JSON.stringify(visionAssets()) },
    worker:{
        format:'es',
    },
})
