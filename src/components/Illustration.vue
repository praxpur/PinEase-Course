<script setup>
import { computed } from 'vue'

const props = defineProps({
  bad: { type: Boolean, default: false },
})

const front = computed(() =>
  props.bad
    ? { nose: [262, 163], earL: [230, 149], earR: [296, 156], shL: [196, 205], shR: [324, 205] }
    : { nose: [260, 143], earL: [227, 132], earR: [293, 132], shL: [196, 214], shR: [324, 214] },
)

const tone = computed(() => (props.bad ? 'var(--illustration-warn, #e69d45)' : 'var(--illustration-ok, #6750a4)'))
const frontLine = computed(
  () => `M${front.value.earL.join(' ')}L${front.value.shL.join(' ')}L${front.value.shR.join(' ')}L${front.value.earR.join(' ')}`,
)
const frontDots = computed(() => Object.values(front.value))
</script>

<template>
  <svg
    viewBox="0 0 520 360"
    fill="none"
    class="posture-illustration"
  >
    <circle cx="260" cy="178" r="132" fill="var(--illustration-halo, #eaddff)" />

    <path
      d="M112 58V34H136M384 34H408V58M112 302V326H136M384 326H408V302"
      stroke="var(--illustration-line, #79747e)"
      stroke-width="2.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      opacity=".55"
    />

    <g :key="'front-' + bad" class="illustration-person">
      <path d="M247 130H273V202Q273 212 260 214Q247 212 247 202Z" fill="var(--illustration-skin-shade, #c9a584)" />
      <g :transform="bad ? 'translate(0 -9)' : undefined">
        <path
          d="M176 300L178 242Q180 214 208 208L246 198Q260 207 274 198L312 208Q340 214 342 242L344 300Z"
          fill="var(--illustration-top, #6750a4)"
        />
        <path
          d="M204 236L202 296M316 236L318 296"
          stroke="var(--illustration-top-light, #8a73c8)"
          stroke-width="2.5"
          stroke-linecap="round"
          opacity=".7"
        />
        <path
          d="M246 198Q260 207 274 198"
          stroke="var(--illustration-top-light, #8a73c8)"
          stroke-width="3"
          stroke-linecap="round"
        />
      </g>
      <g :transform="bad ? 'translate(0 30) rotate(6 260 150)' : 'translate(0 10)'">
        <ellipse cx="227" cy="122" rx="5.5" ry="9" fill="var(--illustration-skin-shade, #c9a584)" />
        <ellipse cx="293" cy="122" rx="5.5" ry="9" fill="var(--illustration-skin-shade, #c9a584)" />
        <ellipse cx="260" cy="120" rx="33" ry="40" fill="var(--illustration-skin, #dcbfa4)" />
        <path
          v-if="!bad"
          d="M227 112C224 82 242 74 260 74C280 74 296 82 293 112C286 98 276 92 262 92C246 92 234 98 227 112Z"
          fill="var(--illustration-hair, #382c4f)"
        />
        <path
          v-else
          d="M226 118C220 80 242 72 260 72C282 72 300 80 294 118C288 108 278 104 262 104C246 104 234 108 226 118Z"
          fill="var(--illustration-hair, #382c4f)"
        />
        <path
          v-if="!bad"
          d="M242 123Q247 119 252 123M268 123Q273 119 278 123M252 142Q260 147 268 142"
          stroke="var(--illustration-hair, #382c4f)"
          stroke-width="2"
          stroke-linecap="round"
        />
        <path
          v-else
          d="M242 128Q247 132 252 128M268 128Q273 132 278 128M254 145H266"
          stroke="var(--illustration-hair, #382c4f)"
          stroke-width="2"
          stroke-linecap="round"
        />
      </g>
    </g>

    <rect x="116" y="286" width="288" height="14" rx="7" fill="var(--illustration-line, #79747e)" />
    <rect x="142" y="300" width="236" height="26" fill="var(--illustration-line, #79747e)" opacity=".22" />

    <g :key="'front-overlay-' + bad" class="illustration-overlay">
      <path
        d="M260 48V284"
        stroke="var(--illustration-line, #79747e)"
        stroke-width="1.5"
        stroke-dasharray="3 7"
        stroke-linecap="round"
        opacity=".5"
      />
      <path :d="frontLine" :stroke="tone" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" opacity=".9" />
      <circle
        v-for="(p, i) in frontDots"
        :key="i"
        :cx="p[0]"
        :cy="p[1]"
        r="5"
        :fill="tone"
        stroke="var(--illustration-halo, #eaddff)"
        stroke-width="2.5"
      />
    </g>
  </svg>
</template>
