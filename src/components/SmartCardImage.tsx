'use client'

import { useState, useRef, useEffect } from 'react'

interface SmartCardImageProps {
  src: string
  alt: string
  className?: string
  containerClassName?: string
}

export default function SmartCardImage({
  src,
  alt,
  className = '',
  containerClassName = ''
}: SmartCardImageProps) {
  const [fitMode, setFitMode] = useState<'contain' | 'cover' | null>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)

  const evaluateFit = (img: HTMLImageElement) => {
    if (!img.naturalWidth || !img.naturalHeight) return
    // Portrait or square-ish images use object-contain so heads/subjects are never cropped;
    // wide landscape images use object-cover object-top.
    const ratio = img.naturalHeight / img.naturalWidth
    setFitMode(ratio >= 0.82 ? 'contain' : 'cover')
  }

  useEffect(() => {
    setFitMode(null)
    const img = imgRef.current
    if (img && img.complete && img.naturalWidth > 0) {
      evaluateFit(img)
    }
  }, [src])

  const useContain = fitMode !== 'cover'

  return (
    <div
      className={`mb-4 rounded-xl overflow-hidden h-48 relative shadow-sm shrink-0 flex items-center justify-center transition-all duration-300 ${
        useContain
          ? 'bg-white p-1.5 border border-slate-200'
          : 'bg-slate-100 border border-slate-200/80'
      } ${containerClassName}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        onLoad={(e) => evaluateFit(e.currentTarget)}
        className={`w-full h-full transition-transform duration-500 ease-out group-hover:scale-105 ${
          useContain ? 'object-contain' : 'object-cover object-top'
        } ${className}`}
      />
    </div>
  )
}
