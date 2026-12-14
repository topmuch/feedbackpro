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

const IMAGE_SUBTYPES = new Set([
  'jpeg', 'jpg', 'png', 'webp', 'gif', 'avif', 'heic', 'heif',
])
// Sous-types audio acceptés — liste large car les navigateurs varient
// (Firefox → audio/ogg;codecs=opus, Safari → audio/mp4 voire blob vide,
//  Chrome → audio/webm;codecs=opus…).
const AUDIO_SUBTYPES = new Set([
  'webm', 'mp3', 'mpeg', 'ogg', 'oga', 'm4a', 'mp4', 'wav', 'x-wav', 'aac', 'opus', 'flac', '3gp', 'amr',
])
// Quirks navigateurs : certains MediaRecorder audio-only renvoient video/*.
const AUDIO_VIDEO_QUIRKS = new Set(['video/mp4', 'video/webm', 'application/ogg'])

const EXT_BY_SUBTYPE: Record<string, string> = {
  jpeg: 'jpg', jpg: 'jpg', png: 'png', webp: 'webp', gif: 'gif',
  webm: 'webm', mp3: 'mp3', mpeg: 'mp3', ogg: 'ogg', oga: 'ogg',
  m4a: 'm4a', mp4: 'm4a', wav: 'wav', 'x-wav': 'wav', aac: 'aac',
  opus: 'ogg', flac: 'flac', '3gp': '3gp', amr: 'amr',
}

/**
 * Détermine si le fichier est une image ou un audio.
 * Tolérant : normalise le mime (supprime ";codecs=…"), accepte les quirks
 * navigateurs et retombe sur l'extension du nom de fichier si le mime est vide.
 */
function classifyFile(mime: string, filename: string): 'image' | 'audio' | null {
  const base = (mime || '').toLowerCase().split(';')[0].trim()
  if (base.startsWith('image/')) {
    return IMAGE_SUBTYPES.has(base.slice(6)) ? 'image' : null
  }
  if (base.startsWith('audio/')) {
    return AUDIO_SUBTYPES.has(base.slice(6)) ? 'audio' : 'audio'
  }
  if (AUDIO_VIDEO_QUIRKS.has(base)) return 'audio'
  // Mime vide ou inconnu → détection par extension
  const ext = (filename.toLowerCase().split('.').pop() ?? '').trim()
  if (!ext) return null
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'].includes(ext)) return 'image'
  if (AUDIO_SUBTYPES.has(ext)) return 'audio'
  return null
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
  const filename = file.name || ''
  const kind = classifyFile(mime, filename)
  if (!kind) {
    return fail('Type de fichier non supporté (image ou audio uniquement)', 415)
  }

  const base = (mime || '').toLowerCase().split(';')[0].trim()
  const ext =
    EXT_BY_SUBTYPE[base.slice(base.indexOf('/') + 1)] ??
    EXT_BY_SUBTYPE[(filename.toLowerCase().split('.').pop() ?? '').trim()] ??
    (kind === 'image' ? 'jpg' : 'webm')
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`

  try {
    // Lire le buffer UNE FOIS (arrayBuffer ne peut être consommé qu'une fois)
    const buffer = Buffer.from(await file.arrayBuffer())

    // En production Docker (Coolify), /app/data est un VOLUME PERSISTANT
    // qui survit aux rebuilds. On y stocke les uploads pour qu'ils ne
    // soient pas effacés à chaque mise à jour (le Dockerfile fait
    // `find /app -mindepth 1 -delete` puis re-télécharge le code).
    // En dev local, on retombe sur public/uploads/.
    const dirs = [
      '/app/data/uploads',                                    // production (persistant)
      path.join(process.cwd(), 'public', 'uploads'),          // dev local
      path.join(process.cwd(), '.next', 'standalone', 'public', 'uploads'), // standalone fallback
    ]
    for (const dir of dirs) {
      try {
        await mkdir(dir, { recursive: true })
        await writeFile(path.join(dir, safeName), buffer)
      } catch { /* ce répertoire n'existe peut-être pas en dev — ignore */ }
    }
  } catch {
    return fail('Écriture du fichier impossible', 500)
  }

  return ok({ url: `/api/uploads/${safeName}`, kind }, 201)
}
