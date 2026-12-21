<script setup>
defineProps({
    size:{type:[Number,String],default:30},
    animated:{type:Boolean,default:false},
})
</script>

<template>
    <svg :width="size" :height="size" viewBox="0 0 28 36" fill="none">
        <path
            d="M14 32V10M14 4L5 17H10L3 26H25L18 17H23L14 4Z"
			pathLength="100"
			stroke="currentColor"
			stroke-width="2"
			stroke-linejoin="round"
			stroke-linecap="round"
			:class="{ 'pine-draw': animated }"
         />     
    </svg>
</template> 

<style scoped>
	.pine-draw{
		stroke-dasharray: 100;
		animation: pine-stroke-draw 2.5s cubic-bezier(0.22,1,0.36,1) backwards;
	}

	@keyframes pine-stroke-draw{
		from{
			stroke-dashoffset: 100;
			opacity: 0;
		}to{
			stroke-dashoffset: 0;
			opacity:1;
		}
	}
</style>