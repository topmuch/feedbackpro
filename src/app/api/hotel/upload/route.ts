// ============================================================
// /api/hotel/upload
// ------------------------------------------------------------
// Hôtellerie Connectée — Upload de fichiers (images + notes vocales)
//
// POST (multipart/form-data) — champ "file"
//   Auth : session hotelier (dashboard : photos de plats, bannières QR)
//          OU qrToken valide (PWA client : messages vocaux "Avis vocal").
//   - Images : jpeg / png / webp / gif (max 8 Mo)
//   - Audio  : webm / mp3 / ogg / m4a / wav (max 8 Mo)
//   - Fichier stocké dans public/uploads/ → servi en statique.
//   - Retourne { url: "/uploads/<nom>" }.
// ============================================================

import { NextRequest } from 'next/server'
import { mkdir, writeFile } from 'fs/promises'
import path from 'path'
import { db } from '@/lib/db'
import { ok, fail } from '@/lib/session'
import { requireHotelStaff } from '@/lib/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_SIZE = 8 * 1024 * 1024 // 8 Mo

const IMAGE_TYPES = new Set([
  'image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif',
])
const AUDIO_TYPES = new Set([
  'audio/webm', 'audio/mp3', 'audio/mpeg', 'audio/ogg', 'audio/m4a', 'audio/mp4', 'audio/wav', 'audio/x-wav', 'audio/aac',
])

const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'audio/webm': 'webm',
  'audio/mp3': 'mp3',
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
  'audio/m4a': 'm4a',
  'audio/mp4': 'm4a',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/aac': 'aac',
}

export async function POST(req: NextRequest) {
  // --- Auth : session hotelier OU qrToken valide (client PWA) ---
  const staff = await requireHotelStaff(req)
  if (!staff) {
    // Branche PWA : le client envoie son qrToken pour un message vocal
    let qrToken = ''
    try {
      const form = await req.formData()
      qrToken = (form.get('qrToken') as string | null) ?? ''
      // On re-sauvegarde le form pour la lecture du fichier plus bas :
      // formData est consommé — on le remet dans la requête via un clone.
      ;(req as unknown as { __formData?: FormData }).__formData = form
    } catch {
      return fail('Authentification requise', 401)
    }
    if (!qrToken.trim()) return fail('Authentification requise (session ou qrToken)', 401)
    const loc = await db.hotelLocation.findUnique({ where: { qrToken: qrToken.trim() } })
    if (!loc) return fail('qrToken invalide', 401)
  }

  // --- Lecture du fichier (formData éventuellement déjà lu ci-dessus) ---
  let form: FormData
  const cached = (req as unknown as { __formData?: FormData }).__formData
  if (cached) {
    form = cached
  } else {
    try {
      form = await req.formData()
    } catch {
      return fail('Formulaire invalide', 400)
    }
  }

  const file = form.get('file')
  if (!(file instanceof File)) return fail('Fichier requis (champ "file")', 400)

  if (file.size > MAX_SIZE) return fail('Fichier trop volumineux (max 8 Mo)', 413)

  const mime = file.type.toLowerCase()
  const isImage = IMAGE_TYPES.has(mime)
  const isAudio = AUDIO_TYPES.has(mime)
  if (!isImage && !isAudio) {
    return fail('Type de fichier non supporté (image ou audio uniquement)', 415)
  }

  const ext = EXT_BY_TYPE[mime] ?? 'bin'
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`

  try {
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads')
    await mkdir(uploadsDir, { recursive: true })
    const buffer = Buffer.from(await file.arrayBuffer())
    await writeFile(path.join(uploadsDir, safeName), buffer)
  } catch {
    return fail('Écriture du fichier impossible', 500)
  }

  return ok({ url: `/uploads/${safeName}`, kind: isImage ? 'image' : 'audio' }, 201)
}
