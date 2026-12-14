// ============================================================
// Page /hotel-staff — PWA employés Hôtellerie Connectée
// ------------------------------------------------------------
// Page standalone (accessible directement via /hotel-staff?hotelId=<id>)
// qui rend le composant <HotelStaffView />.
//
// L'URL de la PWA peut aussi bien être :
//   - /hotel-staff?hotelId=<id>            (page standalone)
//   - /?hotelStaff=1&hotelId=<id>          (vue SPA — voir src/app/page.tsx)
//
// Les deux chemins mènent au même composant. La version SPA
// (?hotelStaff=1) est utile pour l'installation PWA sur un seul
// domaine (les autres routes y cohabitent déjà).
//
// Le composant se charge de :
//   - lire ?hotelId=<id> depuis l'URL (ou recevoir hotelId en prop),
//   - charger la liste du staff,
//   - afficher l'écran de login PIN,
//   - persister la session en localStorage,
//   - démarrer le polling 5s + annonces vocales FR.
// ============================================================

'use client'

export const dynamic = 'force-dynamic'

import dynamicImport from 'next/dynamic'

const HotelStaffView = dynamicImport(
  () =>
    import('@/components/feedbackpro/hotel-staff-view').then(
      (m) => ({ default: m.HotelStaffView }),
    ),
  {
    ssr: false,
    loading: () => (
      <main
        className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#0F0820] via-[#1A0B2E] to-[#0F0820] text-[#E8DFF5]"
        aria-busy="true"
        aria-label="Chargement"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="size-8 animate-spin rounded-full border-2 border-[#A855F7]/30 border-t-[#A855F7]" />
          <p className="text-sm text-[#E8DFF5]/60">Chargement de l'espace employés…</p>
        </div>
      </main>
    ),
  },
)

export default function HotelStaffPage() {
  return <HotelStaffView />
}
