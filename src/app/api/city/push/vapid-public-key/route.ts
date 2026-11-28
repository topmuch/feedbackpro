// ============================================================
// GET /api/city/push/vapid-public-key
// ------------------------------------------------------------
// Expose la clé publique VAPID (NEXT_PUBLIC_VAPID_PUBLIC_KEY) au client
// pour pushManager.subscribe({ applicationServerKey }).
// Sans clé configurée → 503 pour que le client affiche un message clair.
// ============================================================

import { NextRequest } from 'next/server'
import { ok, fail } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_req: NextRequest) {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  if (!publicKey) {
    return fail('VAPID non configuré — contactez l administrateur', 503)
  }
  return ok({ publicKey })
}
