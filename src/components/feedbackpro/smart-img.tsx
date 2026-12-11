'use client'

/**
 * smart-img.tsx — Composant image à chaîne de secours partagé.
 * ------------------------------------------------------------
 * Utilisé par toutes les applications FeedbackPro (hôtel, ville,
 * aéroport, restaurant) pour afficher de VRAIES PHOTOS Unsplash
 * à la place des icônes / émojis.
 *
 * Si une image échoue, la suivante de la chaîne est tentée.
 * Si toutes échouent, un dégradé élégant avec les initiales est
 * affiché — jamais d'image cassée à l'écran.
 */

import { useState } from 'react'
import { cn } from '@/lib/utils'

export function SmartImg({ sources, alt, className, imgClassName }: {
  sources: string[]
  alt: string
  className?: string
  imgClassName?: string
}) {
  const [idx, setIdx] = useState(0)
  if (idx >= sources.length) {
    return (
      <div
        className={cn('flex items-center justify-center bg-gradient-to-br from-[#06B6D4]/40 via-[#0891B2]/30 to-[#F87171]/40', className)}
        aria-label={alt}
        role="img"
      >
        <span className="text-[10px] font-bold text-white/90">{alt.slice(0, 3).toUpperCase()}</span>
      </div>
    )
  }
  return (
    <div className={cn('relative overflow-hidden', className)}>
      <img
        src={sources[idx]}
        alt={alt}
        className={cn('size-full object-cover', imgClassName)}
        loading="lazy"
        onError={() => setIdx((i) => i + 1)}
      />
    </div>
  )
}
