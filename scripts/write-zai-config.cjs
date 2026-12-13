// scripts/write-zai-config.cjs
// Écrit /etc/.z-ai-config et /app/.z-ai-config depuis process.env.Z_AI_CONFIG
// en utilisant Node.js (évite les problèmes d'échappement shell)
const fs = require('fs')

const raw = (process.env.Z_AI_CONFIG || '').trim()
if (!raw) {
  console.log('[zai-config] Z_AI_CONFIG not set — skipping')
  process.exit(0)
}

// Retirer guillemets externes éventuels (Coolify peut en ajouter)
let clean = raw
if ((clean.startsWith("'") && clean.endsWith("'")) || (clean.startsWith('"') && clean.endsWith('"'))) {
  clean = clean.slice(1, -1)
}
// Retirer backslashes d'échappement éventuels
if (clean.includes('\\"')) {
  clean = clean.replace(/\\"/g, '"')
}

try {
  const parsed = JSON.parse(clean)
  const jsonStr = JSON.stringify(parsed)
  
  // Écrire dans tous les emplacements que le SDK vérifie
  const paths = [
    '/etc/.z-ai-config',
    '/app/.z-ai-config',
    '/app/.next/standalone/.z-ai-config',  // process.cwd() du serveur standalone
    '/root/.z-ai-config',
  ]
  for (const p of paths) {
    try {
      fs.writeFileSync(p, jsonStr)
      console.log(`[zai-config] Written to ${p} (${jsonStr.length} chars)`)
    } catch (e) {
      console.log(`[zai-config] Failed to write ${p}: ${e.message}`)
    }
  }
} catch (e) {
  console.error(`[zai-config] JSON parse error: ${e.message}`)
  console.error(`[zai-config] Raw value (first 100): ${clean.slice(0, 100)}`)
}
