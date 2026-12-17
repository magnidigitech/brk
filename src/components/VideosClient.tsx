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
  Send,
  Check,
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
  const [copied, setCopied] = useState(false)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const overlayRef = useRef<HTMLDivElement | null>(null)
  const detailsScrollRef = useRef<HTMLDivElement | null>(null)
  const progressBarRef = useRef<HTMLDivElement | null>(null)
  const isSeekingRef = useRef(false)
  const cardRefs = useRef<(HTMLAnchorElement | null)[]>([])
  const activeIndexRef = useRef<number | null>(null)
  const lastViewedIndexRef = useRef<number | null>(null)
  const wheelLockRef = useRef<number>(0)
  const touchStartYRef = useRef<number | null>(null)

  const activeVideo = activeIndex !== null ? videos[activeIndex] : null

  const openVideo = useCallback(
    (idx: number) => {
      activeIndexRef.current = idx
      lastViewedIndexRef.current = idx
      setActiveIndex(idx)
      setDescExpanded(false)
      setIsPaused(false)
      setProgress(0)
      setCopied(false)
      const item = videos[idx]
      if (item && typeof window !== 'undefined') {
        const slugOrId = item.slug?.current || item._id
        window.history.pushState({ type: 'activeVideo' }, '', `/videos/${slugOrId}`)
      }
    },
    [videos]
  )

  const closeVideo = useCallback(() => {
    activeIndexRef.current = null
    setActiveIndex(null)
    setDescExpanded(false)
    setCopied(false)
    if (typeof window !== 'undefined' && window.location.pathname !== '/videos') {
      window.history.pushState({}, '', '/videos')
    }
  }, [])

  const goPrev = useCallback(() => {
    const prev = activeIndexRef.current
    if (prev === null || videos.length === 0) return
    const next = (prev - 1 + videos.length) % videos.length
    activeIndexRef.current = next
    lastViewedIndexRef.current = next
    setDescExpanded(false)
    setIsPaused(false)
    setProgress(0)
    setCopied(false)
    setActiveIndex(next)
    const item = videos[next]
    if (item && typeof window !== 'undefined') {
      window.history.replaceState({ type: 'activeVideo' }, '', `/videos/${item.slug?.current || item._id}`)
    }
  }, [videos])

  const goNext = useCallback(() => {
    const prev = activeIndexRef.current
    if (prev === null || videos.length === 0) return
    const next = (prev + 1) % videos.length
    activeIndexRef.current = next
    lastViewedIndexRef.current = next
    setDescExpanded(false)
    setIsPaused(false)
    setProgress(0)
    setCopied(false)
    setActiveIndex(next)
    const item = videos[next]
    if (item && typeof window !== 'undefined') {
      window.history.replaceState({ type: 'activeVideo' }, '', `/videos/${item.slug?.current || item._id}`)
    }
  }, [videos])

  // Deep-link activeId on mount
  useEffect(() => {
    if (!activeId || videos.length === 0) return
    const idx = videos.findIndex(
      (v) => v.slug?.current === activeId || v._id === activeId || v._id.startsWith(activeId)
    )
    if (idx !== -1) {
      activeIndexRef.current = idx
      lastViewedIndexRef.current = idx
      setActiveIndex(idx)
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
      const detailsEl = detailsScrollRef.current
      if (
        detailsEl &&
        detailsEl.contains(e.target as Node) &&
        detailsEl.scrollHeight > detailsEl.clientHeight
      ) {
        return
      }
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
      const detailsEl = detailsScrollRef.current
      if (
        detailsEl &&
        detailsEl.contains(e.target as Node) &&
        detailsEl.scrollHeight > detailsEl.clientHeight
      ) {
        return
      }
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
      activeIndexRef.current = null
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
      const tag = (e.target as HTMLElement | null)?.tagName
      if (e.key === 'Escape') closeVideo()
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        goNext()
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        goPrev()
      } else if (e.key === ' ' && !['BUTTON', 'A', 'INPUT', 'TEXTAREA'].includes(tag || '')) {
        e.preventDefault()
        const v = videoRef.current
        if (v) {
          if (v.paused) v.play().catch(() => {})
          else v.pause()
        }
      } else if (e.key === 'm' || e.key === 'M') {
        if (!['INPUT', 'TEXTAREA'].includes(tag || '')) {
          setIsMuted((m) => !m)
        }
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

  const seekToClientX = (clientX: number) => {
    const bar = progressBarRef.current
    const v = videoRef.current
    if (!bar || !v || !v.duration || !Number.isFinite(v.duration)) return
    const rect = bar.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    v.currentTime = ratio * v.duration
    setProgress(ratio * 100)
  }

  const getActiveShareUrl = () => {
    if (!activeVideo || typeof window === 'undefined') return ''
    const slugOrId = activeVideo.slug?.current || activeVideo._id
    return `${window.location.origin}/videos/${slugOrId}`
  }

  const handleCopyLink = async () => {
    const url = getActiveShareUrl()
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  const handleShare = async () => {
    if (!activeVideo) return
    const url = getActiveShareUrl()
    const title = tContent(activeVideo.title)
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url })
        return
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return
      }
    }
    await handleCopyLink()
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
            className="fixed inset-0 z-50 bg-black md:bg-black/92 md:backdrop-blur-md flex items-center justify-center p-0 overscroll-none touch-none"
            onClick={closeVideo}
          >
            <div className="relative w-full h-full flex flex-col md:grid md:grid-cols-[1fr_auto_1fr] items-center justify-center pointer-events-none">
              {/* Left empty spacer on desktop to keep video dead-center */}
              <div className="hidden md:block" />

              {/* Center: 9:16 Video Frame (true fullscreen on mobile, centered theater frame on desktop) */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="pointer-events-auto relative w-screen h-[100dvh] md:w-auto md:h-full md:aspect-[9/16] md:max-w-[42vw] lg:max-w-none rounded-none overflow-hidden bg-black md:border-x md:border-white/15 md:shadow-2xl"
              >
                <motion.div
                  key={activeVideo._id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ duration: 0.2 }}
                  className="w-full h-full relative"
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
                          if (isSeekingRef.current) return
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
                </motion.div>

                {/* Top-right Mute & Close controls on the video */}
                <div className="flex absolute top-3 right-3 items-center gap-2 z-20">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setIsMuted((m) => !m)
                    }}
                    aria-label={isMuted ? 'Unmute' : 'Mute'}
                    title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                    className="w-9 h-9 rounded-full bg-black/55 backdrop-blur-sm hover:bg-black/80 text-white flex items-center justify-center border border-white/20 transition-colors cursor-pointer"
                  >
                    {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      closeVideo()
                    }}
                    aria-label="Close video"
                    title="Close (Esc)"
                    className="w-9 h-9 rounded-full bg-black/55 backdrop-blur-sm hover:bg-black/80 text-white flex items-center justify-center border border-white/20 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Bottom-right Instagram Reels-style Share button */}
                <div className="absolute bottom-6 right-3 md:bottom-5 md:right-3 z-20 flex flex-col items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleShare()
                    }}
                    aria-label={copied ? 'Link copied' : 'Share reel'}
                    title={copied ? 'Link copied!' : 'Share reel'}
                    className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-sm hover:bg-black/75 text-white flex items-center justify-center border border-white/15 transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Send className="w-4 h-4 -translate-x-[1px] translate-y-[1px]" />
                    )}
                  </button>
                </div>

                {/* Mobile-only Bottom Embedded Title & Description Overlay */}
                <div
                  className={`md:hidden absolute inset-x-0 bottom-0 z-10 pl-4 pr-16 pt-16 pb-6 bg-gradient-to-t from-black/95 via-black/65 to-transparent text-left pointer-events-none ${
                    descExpanded ? 'max-h-[60%] overflow-y-auto pointer-events-auto bg-black/85' : ''
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-saffron-300 uppercase tracking-wider mb-1">
                    <Calendar className="w-3 h-3" />
                    <span>{new Date(activeVideo.date).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span>
                  </div>

                  <h2 className="text-sm font-extrabold text-white leading-snug drop-shadow mb-1.5">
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

                {/* Seekable Reels-style progress bar at very bottom */}
                <div
                  ref={progressBarRef}
                  role="slider"
                  aria-label="Seek video"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress)}
                  onClick={(e) => {
                    e.stopPropagation()
                    seekToClientX(e.clientX)
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    isSeekingRef.current = true
                    e.currentTarget.setPointerCapture(e.pointerId)
                    seekToClientX(e.clientX)
                  }}
                  onPointerMove={(e) => {
                    if (!isSeekingRef.current) return
                    e.stopPropagation()
                    seekToClientX(e.clientX)
                  }}
                  onPointerUp={(e) => {
                    if (!isSeekingRef.current) return
                    e.stopPropagation()
                    isSeekingRef.current = false
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId)
                    }
                  }}
                  onPointerCancel={() => {
                    isSeekingRef.current = false
                  }}
                  onTouchStart={(e) => e.stopPropagation()}
                  onTouchEnd={(e) => e.stopPropagation()}
                  className="group/progress absolute inset-x-0 bottom-0 h-4 flex items-end cursor-pointer z-30"
                >
                  <div className="w-full h-1 group-hover/progress:h-2 transition-all duration-150 bg-white/25 overflow-hidden">
                    <div
                      className="h-full bg-saffron-400 transition-[width] duration-75"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Right Empty Space: Caption & Details Panel */}
              <div className="hidden md:flex items-center justify-start md:pr-16 lg:pr-20 h-full">
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="pointer-events-auto flex flex-col w-full max-w-[350px] h-full bg-zinc-950/90 backdrop-blur-md text-white rounded-none border-r border-white/15 shadow-2xl overflow-hidden"
                >
                  {/* Panel Header: Date */}
                  <div className="px-5 py-4 border-b border-white/10 flex items-center gap-1.5 text-xs font-bold text-saffron-400 uppercase tracking-wider shrink-0">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span>{new Date(activeVideo.date).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span>
                  </div>

                  {/* Panel Body: Title & Full Summary */}
                  <div
                    ref={detailsScrollRef}
                    className="flex-1 overflow-y-auto px-5 py-5 space-y-3 text-left overscroll-contain"
                  >
                    <h2 className="text-lg font-extrabold text-white leading-snug">
                      {tContent(activeVideo.title)}
                    </h2>
                    {activeVideo.summary && (
                      <p className="text-sm text-white/80 leading-relaxed whitespace-pre-line">
                        {tContent(activeVideo.summary)}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Far-Right Edge: Instagram-style Vertical Up / Down Arrows */}
              {videos.length > 1 && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="pointer-events-auto hidden md:flex flex-col gap-3 fixed right-4 lg:right-6 top-1/2 -translate-y-1/2 z-30"
                >
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Previous reel"
                    title="Previous reel (↑)"
                    className="w-11 h-11 rounded-full bg-white/12 hover:bg-white/25 text-white flex items-center justify-center border border-white/15 backdrop-blur-md shadow-lg transition-all cursor-pointer"
                  >
                    <ChevronUp className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Next reel"
                    title="Next reel (↓)"
                    className="w-11 h-11 rounded-full bg-white/12 hover:bg-white/25 text-white flex items-center justify-center border border-white/15 backdrop-blur-md shadow-lg transition-all cursor-pointer"
                  >
                    <ChevronDown className="w-5 h-5" />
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
