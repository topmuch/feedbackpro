// ============================================================
// /api/uploads/[file] — Sert les fichiers uploadés (images + audio)
// ------------------------------------------------------------
// En production (standalone), le serveur Next.js ne sert pas les
// fichiers créés au runtime dans public/uploads/. Cette API
// lit le fichier depuis le disque et le retourne avec le bon
// Content-Type.
// ============================================================

import { NextRequest, NextResponse } from 'next/server'
import { readFile } from 'fs/promises'
import path from 'path'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  webp: 'image/webp', gif: 'image/gif', avif: 'image/avif',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg',
  m4a: 'audio/mp4', webm: 'audio/webm',
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params

  // Sécurité: empêcher les path traversal (../ etc.)
  if (file.includes('..') || file.includes('/') || file.includes('\\')) {
    return new NextResponse('Not found', { status: 404 })
  }

  // Déterminer l'extension pour le Content-Type
  const ext = (file.split('.').pop() ?? '').toLowerCase()
  const mimeType = MIME_BY_EXT[ext] ?? 'application/octet-stream'

  // Chercher le fichier dans les répertoires possibles
  // /app/data/uploads = volume persistant Docker (survit aux rebuilds)
  const possiblePaths = [
    '/app/data/uploads/' + file,
    path.join(process.cwd(), 'public', 'uploads', file),
    path.join(process.cwd(), '.next', 'standalone', 'public', 'uploads', file),
  ]

  for (const filePath of possiblePaths) {
    try {
      const buffer = await readFile(filePath)
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          'Content-Type': mimeType,
          'Content-Length': buffer.length.toString(),
          'Cache-Control': 'public, max-age=86400',
        },
      })
    } catch {
      // try next path
    }
  }

  return new NextResponse('File not found', { status: 404 })
}
