'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Play,
  Calendar,
  X,
  ChevronUp,
  ChevronDown,
  Volume2,
  VolumeX,
  Video as VideoIcon,
} from 'lucide-react'
import { useLanguage } from '@/components/LanguageContext'
import { urlFor } from '@/sanity/lib/image'

export interface VideoPostItem {
  _id: string
  slug?: { current: string }
  title: any
  date: string
  summary?: any
  videoUrl?: string
  posterImage?: any
  body?: any[]
}

interface VideosClientProps {
  videos: VideoPostItem[]
  activeId?: string | null
}

export default function VideosClient({ videos, activeId }: VideosClientProps) {
  const { tContent } = useLanguage()
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const [isMuted, setIsMuted] = useState(false)
  const [descExpanded, setDescExpanded] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [progress, setProgress] = useState(0)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const overlayRef = useRef<HTMLDivElement | null>(null)
  const cardRefs = useRef<(HTMLAnchorElement | null)[]>([])
  const lastViewedIndexRef = useRef<number | null>(null)
  const wheelLockRef = useRef<number>(0)
  const touchStartYRef = useRef<number | null>(null)

  const activeVideo = activeIndex !== null ? videos[activeIndex] : null

  const openVideo = useCallback(
    (idx: number) => {
      setActiveIndex(idx)
      lastViewedIndexRef.current = idx
      setDescExpanded(false)
      setIsPaused(false)
      setProgress(0)
      const item = videos[idx]
      if (item && typeof window !== 'undefined') {
        const slugOrId = item.slug?.current || item._id
        window.history.pushState({ type: 'activeVideo' }, '', `/videos/${slugOrId}`)
      }
    },
    [videos]
  )

  const closeVideo = useCallback(() => {
    setActiveIndex(null)
    setDescExpanded(false)
    if (typeof window !== 'undefined' && window.location.pathname !== '/videos') {
      window.history.pushState({}, '', '/videos')
    }
  }, [])

  const goPrev = useCallback(() => {
    setDescExpanded(false)
    setIsPaused(false)
    setProgress(0)
    setActiveIndex((prev) => {
      if (prev === null || videos.length === 0) return null
      const next = (prev - 1 + videos.length) % videos.length
      lastViewedIndexRef.current = next
      const item = videos[next]
      if (item && typeof window !== 'undefined') {
        window.history.replaceState({ type: 'activeVideo' }, '', `/videos/${item.slug?.current || item._id}`)
      }
      return next
    })
  }, [videos])

  const goNext = useCallback(() => {
    setDescExpanded(false)
    setIsPaused(false)
    setProgress(0)
    setActiveIndex((prev) => {
      if (prev === null || videos.length === 0) return null
      const next = (prev + 1) % videos.length
      lastViewedIndexRef.current = next
      const item = videos[next]
      if (item && typeof window !== 'undefined') {
        window.history.replaceState({ type: 'activeVideo' }, '', `/videos/${item.slug?.current || item._id}`)
      }
      return next
    })
  }, [videos])

  // Deep-link activeId on mount
  useEffect(() => {
    if (!activeId || videos.length === 0) return
    const idx = videos.findIndex(
      (v) => v.slug?.current === activeId || v._id === activeId || v._id.startsWith(activeId)
    )
    if (idx !== -1) {
      setActiveIndex(idx)
      lastViewedIndexRef.current = idx
    }
  }, [activeId, videos])

  // Hard-lock background scroll (position: fixed) while Reels modal is open,
  // and scroll the grid directly to the last viewed reel card on close.
  useEffect(() => {
    if (activeIndex === null) return
    const scrollY = window.scrollY
    const prevStyle = {
      position: document.body.style.position,
      top: document.body.style.top,
      left: document.body.style.left,
      right: document.body.style.right,
      overflow: document.body.style.overflow,
      htmlOverflow: document.documentElement.style.overflow,
    }
    document.documentElement.style.overflow = 'hidden'
    document.body.style.position = 'fixed'
    document.body.style.top = `-${scrollY}px`
    document.body.style.left = '0'
    document.body.style.right = '0'
    document.body.style.overflow = 'hidden'

    return () => {
      document.documentElement.style.overflow = prevStyle.htmlOverflow
      document.body.style.position = prevStyle.position
      document.body.style.top = prevStyle.top
      document.body.style.left = prevStyle.left
      document.body.style.right = prevStyle.right
      document.body.style.overflow = prevStyle.overflow

      const targetIdx = lastViewedIndexRef.current
      const cardEl = targetIdx !== null ? cardRefs.current[targetIdx] : null
      if (cardEl) {
        cardEl.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior })
      } else {
        window.scrollTo({ top: scrollY, behavior: 'instant' as ScrollBehavior })
      }
    }
  }, [activeIndex !== null])

  // Non-passive wheel & touchmove listeners on modal overlay so scroll switches reels and never leaks
  useEffect(() => {
    const el = overlayRef.current
    if (!el || activeIndex === null) return

    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (videos.length <= 1) return
      const now = Date.now()
      if (now - wheelLockRef.current < 420) return
      if (Math.abs(e.deltaY) < 20) return
      wheelLockRef.current = now
      if (e.deltaY > 0) goNext()
      else goPrev()
    }

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault()
    }

    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchmove', onTouchMove)
    }
  }, [activeIndex !== null, videos.length, goNext, goPrev])

  // Native browser/mobile Back button closes the active reel
  useEffect(() => {
    const onPop = () => {
      setActiveIndex(null)
      setDescExpanded(false)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // Keyboard navigation when modal is open
  useEffect(() => {
    if (activeIndex === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeVideo()
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        goNext()
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        goPrev()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeIndex, closeVideo, goNext, goPrev])

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null
  }

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null || videos.length <= 1) return
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current
    const diff = touchStartYRef.current - endY
    touchStartYRef.current = null
    if (Math.abs(diff) < 45) return
    if (diff > 0) goNext()
    else goPrev()
  }

  const togglePlayPause = () => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) v.play().catch(() => {})
    else v.pause()
  }

  return (
    <div className="py-16 bg-slate-50 min-h-screen">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="text-center mb-12 relative pb-4">
          <span className="text-xs font-bold text-saffron-600 tracking-widest uppercase block mb-2">
            Reels & Video Gallery
          </span>
          <h1 className="text-4xl font-extrabold text-navy-900 tracking-tight mb-4">
            Videos & Reels
          </h1>
          <p className="text-slate-600 text-base max-w-2xl mx-auto">
            Short-form highlights, public engagements, and Rajya Sabha moments from Shri Bhashyam Rama Krishna.
          </p>
          <div className="w-24 h-1 bg-saffron-500 mx-auto mt-4 rounded-full" />
        </div>

        {/* 9:16 Reels Grid */}
        {videos.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5">
            {videos.map((item, idx) => {
              const title = tContent(item.title)
              const posterUrl = item.posterImage
                ? urlFor(item.posterImage).width(540).height(960).fit('crop').url()
                : undefined

              return (
                <a
                  key={item._id}
                  ref={(el) => {
                    cardRefs.current[idx] = el
                  }}
                  href={`/videos/${item.slug?.current || item._id}`}
                  onClick={(e) => {
                    e.preventDefault()
                    openVideo(idx)
                  }}
                  className="group relative aspect-[9/16] rounded-2xl overflow-hidden bg-navy-950 shadow-sm hover:shadow-xl border border-slate-200/70 hover:border-saffron-400 transition-all duration-300 cursor-pointer block"
                >
                  {posterUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={posterUrl}
                      alt={title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-navy-800 to-navy-950">
                      <VideoIcon className="w-10 h-10 text-saffron-400/70" />
                    </div>
                  )}

                  {/* Top-right play badge */}
                  <div className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/55 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white group-hover:bg-saffron-500 group-hover:text-navy-950 transition-colors">
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </div>

                  {/* Bottom gradient overlay */}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-3.5 pt-10 text-left">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-saffron-300 uppercase tracking-wider mb-1">
                      <Calendar className="w-3 h-3" />
                      <span>{new Date(item.date).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span>
                    </div>
                    <h2 className="text-xs sm:text-sm font-bold text-white leading-snug line-clamp-2 group-hover:text-saffron-300 transition-colors">
                      {title}
                    </h2>
                  </div>
                </a>
              )
            })}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-sm">
            <VideoIcon className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-500 text-sm font-semibold">No videos published yet.</p>
          </div>
        )}
      </div>

      {/* Instagram Reels / YouTube Shorts Style Fullscreen Player */}
      <AnimatePresence>
        {activeVideo && (
          <motion.div
            ref={overlayRef}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="fixed inset-0 z-50 bg-black sm:bg-black/92 sm:backdrop-blur-md flex items-center justify-center p-0 sm:p-4 overscroll-none touch-none"
            onClick={closeVideo}
          >
            <div
              className="relative flex items-center gap-4 w-full sm:w-auto h-full sm:h-auto justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              {/* 9:16 Video Frame (true fullscreen on mobile) */}
              <motion.div
                key={activeVideo._id}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -24 }}
                transition={{ duration: 0.2 }}
                className="relative w-screen h-[100dvh] sm:w-[min(92vw,420px)] sm:h-[min(90vh,750px)] sm:aspect-[9/16] rounded-none sm:rounded-3xl overflow-hidden bg-black shadow-2xl sm:border sm:border-white/15"
              >
                {activeVideo.videoUrl ? (
                  <>
                    <video
                      ref={videoRef}
                      src={activeVideo.videoUrl}
                      poster={
                        activeVideo.posterImage
                          ? urlFor(activeVideo.posterImage).width(720).url()
                          : undefined
                      }
                      autoPlay
                      loop
                      playsInline
                      muted={isMuted}
                      onPlay={() => setIsPaused(false)}
                      onPause={() => setIsPaused(true)}
                      onTimeUpdate={(e) => {
                        const v = e.currentTarget
                        if (v.duration) setProgress((v.currentTime / v.duration) * 100)
                      }}
                      onClick={togglePlayPause}
                      className="w-full h-full object-contain bg-black cursor-pointer"
                    />
                    {isPaused && (
                      <div
                        onClick={togglePlayPause}
                        className="absolute inset-0 flex items-center justify-center bg-black/20 cursor-pointer z-10"
                      >
                        <div className="w-16 h-16 rounded-full bg-black/60 backdrop-blur-sm border border-white/25 flex items-center justify-center text-white">
                          <Play className="w-7 h-7 fill-current ml-1" />
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white/60 text-xs">
                    Video unavailable
                  </div>
                )}

                {/* Desktop-only Top Bar: Count on left, Mute + Close side-by-side on right (hidden on mobile) */}
                <div className="hidden sm:flex absolute top-3 left-3 right-3 items-center justify-between pointer-events-none z-20">
                  <span className="px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-sm text-[11px] font-bold text-white border border-white/15">
                    {(activeIndex ?? 0) + 1} / {videos.length}
                  </span>
                  <div className="flex items-center gap-2 pointer-events-auto">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setIsMuted((m) => !m)
                      }}
                      aria-label={isMuted ? 'Unmute' : 'Mute'}
                      className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center border border-white/20 cursor-pointer"
                    >
                      {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={closeVideo}
                      aria-label="Close video"
                      className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center border border-white/20 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Bottom Embedded Title & Description Overlay (Instagram Reels style) */}
                <div
                  className={`absolute inset-x-0 bottom-0 z-10 px-4 pt-16 pb-5 bg-gradient-to-t from-black/95 via-black/65 to-transparent text-left pointer-events-none ${
                    descExpanded ? 'max-h-[60%] overflow-y-auto pointer-events-auto bg-black/85' : ''
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-saffron-300 uppercase tracking-wider mb-1">
                    <Calendar className="w-3 h-3" />
                    <span>{new Date(activeVideo.date).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span>
                  </div>

                  <h2 className="text-sm sm:text-base font-extrabold text-white leading-snug drop-shadow mb-1.5">
                    {tContent(activeVideo.title)}
                  </h2>

                  {activeVideo.summary && (
                    <div className="pointer-events-auto">
                      <p
                        className={`text-xs text-white/90 leading-relaxed drop-shadow ${
                          descExpanded ? '' : 'line-clamp-2'
                        }`}
                      >
                        {tContent(activeVideo.summary)}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setDescExpanded((v) => !v)
                        }}
                        className="text-[11px] font-bold text-saffron-300 hover:text-saffron-200 mt-1 cursor-pointer"
                      >
                        {descExpanded ? 'Show less' : 'more'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Thin Reels-style progress bar at very bottom */}
                <div className="absolute inset-x-0 bottom-0 h-0.5 bg-white/20 z-20 pointer-events-none">
                  <div
                    className="h-full bg-saffron-400 transition-[width] duration-150"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </motion.div>

              {/* Desktop Up / Down Reel Scroll Buttons */}
              {videos.length > 1 && (
                <div className="hidden sm:flex flex-col items-center gap-3">
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Previous reel"
                    className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center transition-colors cursor-pointer border border-white/15"
                    title="Previous reel (Scroll Up)"
                  >
                    <ChevronUp className="w-6 h-6" />
                  </button>
                  <span className="text-[10px] font-bold text-white/60 uppercase tracking-widest">
                    Scroll
                  </span>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Next reel"
                    className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center transition-colors cursor-pointer border border-white/15"
                    title="Next reel (Scroll Down)"
                  >
                    <ChevronDown className="w-6 h-6" />
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
