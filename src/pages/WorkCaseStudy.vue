<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { motion } from 'motion-v'

import { getWorkCaseStudy } from '@/data/work'

const route = useRoute()
const router = useRouter()
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

const caseStudy = computed(() => {
  const id = typeof route.params.id === 'string' ? route.params.id : ''
  return getWorkCaseStudy(id)
})

const enterEase = [0.22, 1, 0.36, 1] as const

const fadeUpTransition = (delay = 0) =>
  prefersReducedMotion
    ? { duration: 0 }
    : { duration: 0.58, ease: enterEase, delay }

const fadeUpInitial = prefersReducedMotion ? false : { opacity: 0, y: 28 }
const fadeUpAnimate = { opacity: 1, y: 0 }

const titleInitial = prefersReducedMotion ? false : { opacity: 0, x: 32, y: 12 }
const titleAnimate = { opacity: 1, x: 0, y: 0 }
const titleTransition = prefersReducedMotion
  ? { duration: 0 }
  : { duration: 0.72, ease: enterEase, delay: 0.12 }

const inViewOptions = { once: true }

const inViewInitial = prefersReducedMotion ? false : { opacity: 0, y: 40 }
const inViewAnimate = { opacity: 1, y: 0 }
const inViewTransition = prefersReducedMotion
  ? { duration: 0 }
  : { duration: 0.68, ease: enterEase }

const galleryInitial = prefersReducedMotion ? false : { opacity: 0, y: 48, scale: 0.985 }
const galleryAnimate = { opacity: 1, y: 0, scale: 1 }

function galleryTransition(index: number) {
  return prefersReducedMotion
    ? { duration: 0 }
    : { duration: 0.72, ease: enterEase, delay: index * 0.06 }
}

onMounted(() => {
  if (!caseStudy.value) {
    router.replace('/')
    return
  }

  document.querySelector('.case-study-overlay')?.scrollTo({ top: 0, left: 0 })
})
</script>

<template>
  <main
    v-if="caseStudy"
    :key="caseStudy.id"
    class="min-h-dvh bg-[#f4f4f1] px-4 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-[calc(5rem+env(safe-area-inset-top))] sm:px-6 md:px-12 lg:px-20"
  >
    <div class="mx-auto w-full max-w-5xl">
      <motion.div
        :initial="fadeUpInitial"
        :animate="fadeUpAnimate"
        :transition="fadeUpTransition(0.04)"
      >
        <RouterLink
          to="/"
          class="inline-flex items-center gap-2 text-sm font-medium text-black/60 transition-colors hover:text-black"
        >
          <svg viewBox="0 0 24 24" class="h-4 w-4 fill-none stroke-current stroke-2">
            <path d="M15 18l-6-6 6-6" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          Back to work
        </RouterLink>
      </motion.div>

      <motion.p
        class="m-0 mt-8 font-mono text-[0.65rem] tracking-[0.18em] text-black/40 uppercase"
        :initial="fadeUpInitial"
        :animate="fadeUpAnimate"
        :transition="fadeUpTransition(0.08)"
      >
        Case Study
      </motion.p>

      <div class="mt-3 flex flex-wrap items-start justify-between gap-4 sm:gap-6">
        <motion.h1
          class="m-0 min-w-0 flex-1 text-[clamp(2rem,5.5vw,3.25rem)] leading-[1.05] font-bold tracking-tight text-black uppercase"
          :initial="titleInitial"
          :animate="titleAnimate"
          :transition="titleTransition"
        >
          {{ caseStudy.title }}
        </motion.h1>

        <motion.a
          v-if="caseStudy.liveUrl"
          :href="caseStudy.liveUrl"
          class="inline-flex shrink-0 items-center gap-2 rounded-full border border-black/30 px-5 py-2.5 text-sm font-medium text-black transition-colors hover:border-black sm:ml-auto"
          :target="caseStudy.liveUrl === '#' ? undefined : '_blank'"
          :rel="caseStudy.liveUrl === '#' ? undefined : 'noopener noreferrer'"
          :initial="fadeUpInitial"
          :animate="fadeUpAnimate"
          :transition="fadeUpTransition(0.18)"
        >
          View Live
          <svg viewBox="0 0 24 24" class="h-4 w-4 fill-none stroke-current stroke-2">
            <path d="M7 17L17 7" stroke-linecap="round" />
            <path d="M9 7h8v8" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </motion.a>
      </div>

      <motion.ul
        class="m-0 mt-5 flex list-none flex-wrap items-center gap-2 p-0"
        :initial="prefersReducedMotion ? false : { opacity: 0 }"
        :animate="{ opacity: 1 }"
        :transition="fadeUpTransition(0.22)"
      >
        <motion.li
          v-for="(tag, index) in caseStudy.tags"
          :key="tag.label"
          :initial="prefersReducedMotion ? false : { opacity: 0, scale: 0.88, y: 10 }"
          :animate="{ opacity: 1, scale: 1, y: 0 }"
          :transition="
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.42, ease: enterEase, delay: 0.24 + index * 0.05 }
          "
        >
          <span
            class="inline-flex rounded-full px-3 py-1 text-xs font-medium tracking-wide uppercase"
            :class="
              tag.filled
                ? 'bg-black text-[#f4f4f1]'
                : 'border border-black/30 text-black/70'
            "
          >
            {{ tag.label }}
          </span>
        </motion.li>
      </motion.ul>

      <motion.dl
        class="mt-10 grid gap-6 border-y border-black/15 py-6 text-sm sm:grid-cols-2 lg:grid-cols-4"
        :initial="prefersReducedMotion ? false : { opacity: 0, y: 24 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="fadeUpTransition(0.28)"
      >
        <motion.div
          v-for="(item, index) in [
            { label: 'Client', value: caseStudy.client },
            { label: 'Role', value: caseStudy.role },
            { label: 'Year', value: caseStudy.year },
            { label: 'Tech stack', value: caseStudy.techStack.join(', ') },
          ]"
          :key="item.label"
          :initial="prefersReducedMotion ? false : { opacity: 0, y: 16 }"
          :animate="{ opacity: 1, y: 0 }"
          :transition="
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.48, ease: enterEase, delay: 0.32 + index * 0.06 }
          "
        >
          <dt class="m-0 text-xs tracking-wide text-black/40 uppercase">{{ item.label }}</dt>
          <dd class="m-0 mt-1 font-medium text-black">{{ item.value }}</dd>
        </motion.div>
      </motion.dl>

      <motion.p
        class="m-0 mt-10 max-w-3xl text-lg leading-relaxed text-black/70"
        :initial="fadeUpInitial"
        :animate="fadeUpAnimate"
        :transition="fadeUpTransition(0.38)"
      >
        {{ caseStudy.overview }}
      </motion.p>

      <section class="mt-12 grid gap-10 md:grid-cols-2">
        <motion.div
          :initial="inViewInitial"
          :while-in-view="inViewAnimate"
          :in-view-options="inViewOptions"
          :transition="inViewTransition"
        >
          <h2 class="m-0 text-sm font-semibold tracking-wide text-black uppercase">
            The challenge
          </h2>
          <p class="m-0 mt-3 text-base leading-relaxed text-black/60">
            {{ caseStudy.challenge }}
          </p>
        </motion.div>

        <motion.div
          :initial="inViewInitial"
          :while-in-view="inViewAnimate"
          :in-view-options="inViewOptions"
          :transition="
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.68, ease: enterEase, delay: 0.08 }
          "
        >
          <h2 class="m-0 text-sm font-semibold tracking-wide text-black uppercase">
            The solution
          </h2>
          <p class="m-0 mt-3 text-base leading-relaxed text-black/60">
            {{ caseStudy.solution }}
          </p>
        </motion.div>
      </section>

      <section class="mt-12">
        <motion.h2
          class="m-0 text-sm font-semibold tracking-wide text-black uppercase"
          :initial="inViewInitial"
          :while-in-view="inViewAnimate"
          :in-view-options="inViewOptions"
          :transition="inViewTransition"
        >
          Product screens
        </motion.h2>

        <div class="mt-6 flex flex-col gap-10">
          <motion.figure
            v-for="(item, index) in caseStudy.gallery"
            :key="item.caption"
            class="m-0 overflow-hidden rounded-2xl border border-black/15 bg-[#f4f4f1]"
            :initial="galleryInitial"
            :while-in-view="galleryAnimate"
            :in-view-options="inViewOptions"
            :transition="galleryTransition(index)"
          >
            <img
              :src="item.image"
              :alt="item.alt"
              class="block w-full object-cover"
              loading="lazy"
            />
            <figcaption class="border-t border-black/15 px-4 py-3 text-sm text-black/60 sm:px-5">
              {{ item.caption }}
            </figcaption>
          </motion.figure>
        </div>
      </section>

      <section v-if="caseStudy.features?.length" class="mt-12">
        <h2 class="m-0 text-sm font-semibold tracking-wide text-black uppercase">
          More features
        </h2>
        <ul class="m-0 mt-6 grid list-none gap-x-10 gap-y-8 border-t border-black/15 p-0 pt-6 md:grid-cols-2">
          <motion.li
            v-for="feature in caseStudy.features"
            :key="feature.id"
            :initial="inViewInitial"
            :while-in-view="inViewAnimate"
            :in-view-options="inViewOptions"
            :transition="inViewTransition"
          >
            <img
              v-if="feature.image"
              :src="feature.image"
              :alt="`${caseStudy.title}: ${feature.title}`"
              class="mb-4 block w-full rounded-2xl border border-black/15 object-cover"
              loading="lazy"
            />
            <h3 class="m-0 text-base font-medium text-black">{{ feature.title }}</h3>
            <p class="m-0 mt-2 text-base leading-relaxed text-black/60">{{ feature.description }}</p>
          </motion.li>
        </ul>
      </section>

      <motion.section
        class="mt-12 rounded-2xl bg-[#f4f4f1] px-5 py-8 sm:px-8"
        :initial="inViewInitial"
        :while-in-view="inViewAnimate"
        :in-view-options="inViewOptions"
        :transition="inViewTransition"
      >
        <h2 class="m-0 text-sm font-semibold tracking-wide text-black uppercase">
          Outcome
        </h2>
        <p class="m-0 mt-3 max-w-3xl text-base leading-relaxed text-black/70">
          {{ caseStudy.outcome }}
        </p>
      </motion.section>

      <motion.div
        class="mt-12 flex flex-wrap items-center gap-3"
        :initial="prefersReducedMotion ? false : { opacity: 0, y: 20 }"
        :while-in-view="prefersReducedMotion ? undefined : { opacity: 1, y: 0 }"
        :in-view-options="inViewOptions"
        :transition="prefersReducedMotion ? { duration: 0 } : { duration: 0.55, ease: enterEase }"
      >
        <RouterLink
          to="/"
          class="inline-flex items-center gap-2 rounded-full border border-black/30 px-5 py-2.5 text-sm font-medium text-black transition-colors hover:border-black"
        >
          Back to work
        </RouterLink>
        <RouterLink
          to="/#contact"
          class="inline-flex items-center gap-2 rounded-full bg-black px-5 py-2.5 text-sm font-medium text-[#f4f4f1] transition-opacity hover:opacity-85"
        >
          Start a project
        </RouterLink>
      </motion.div>
    </div>
  </main>
</template>
