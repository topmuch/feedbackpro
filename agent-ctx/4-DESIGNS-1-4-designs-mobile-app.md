# 4-DESIGNS-1 — 4 designs mobile app (Classique + Éditorial + Artisan + Beauty)

## Task
Replace the 3 existing templates (palace, tropical, minimal) with 4 new mobile-app-like designs for a hotel PWA:
- **classic** (RESTORE) — existing qrTheme routing (mint → MintHome, else → classic home). Default.
- **editorial** (NEW) — dark luxury fashion editorial: charcoal #0F0F0F, red #B01E23, Playfair Display, circular cards, glassmorphism, floating bell.
- **artisan** (NEW) — warm marketplace: cream #F6F1EC, crimson #A93226, serif headlines, 2-col grid, bottom tab bar.
- **beauty** (NEW) — black on cream luxury minimalism: cream #E8E4DC, black #0D0D0D, Playfair + sparkles ✦, underscore motif, black pill nav.

## Files changed
1. `src/lib/hotel-templates.ts` — replace palace/tropical/minimal with classic/editorial/artisan/beauty
2. `src/components/feedbackpro/hotel-scan-view.tsx` — update routing + replace PalaceHome/TropicalHome/MinimalHome with EditorialHome/ArtisanHome/BeautyHome
3. `src/app/globals.css` — remove `.tpl-palace/.tpl-tropical/.tpl-minimal` blocks, add `.tpl-editorial/.tpl-artisan/.tpl-beauty`
4. `src/components/feedbackpro/hotel-dashboard.tsx` — SettingsTab default 'classic', grid `sm:grid-cols-2 lg:grid-cols-4`
5. `prisma/schema.prisma` — `designTemplate String @default("classic")`
6. `src/app/api/hotel/settings/route.ts` — valid values `['classic','editorial','artisan','beauty']`
7. `Dockerfile` — `CACHEBUST=v62-4-designs-mobile-app`

## Routing logic (hotel-scan-view.tsx)
```tsx
const tplId = config.designTemplate ?? 'classic'
if (tplId === 'editorial') return <EditorialHome .../>
if (tplId === 'artisan')   return <ArtisanHome .../>
if (tplId === 'beauty')    return <BeautyHome .../>
// classic (default): existing qrTheme routing
if (config.qrTheme === 'mint') return <MintHome .../>
// ... existing classic home code (unchanged)
```

## Visual layout per template
- **EditorialHome**: centered logo top, Playfair greeting centered (red hotel name accent), horizontal scroll of circular service icons (initials), grid of large circular cards with photo + name overlay, full-width black pill button, floating bell button (glassmorphic), dark #0F0F0F bg.
- **ArtisanHome**: header (avatar + "Bienvenue, [name]" + search + bell icons), dark promo banner card with flash message + "Réserver" pill, serif section "Services" + "Voir tout ›", 2-col grid of rounded colored cards (cream/crimson tones) with floating heart, bottom tab bar (5 icons: home, concierge, orders, events, settings).
- **BeautyHome**: vertical rotated label on left edge, centered serif logo "✦ [hotelName] ✦", large serif hero with "_" underscore motif, full-width black CTA bar with diagonal arrow, "Services ✦" header, list of black info cards with white serif text + arrow icon ↙, black pill bottom nav with white icons.

## Notes
- All text in French
- max-w-md mobile-first, touch-friendly (44px+)
- Each template has a completely different layout (not just colors)
- classic = restore existing MintHome/classic home code (no changes)
