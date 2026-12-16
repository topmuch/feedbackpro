// ============================================================
// Hôtel — Templates de Design Luxe
// ------------------------------------------------------------
// 3 templates visuels pour la PWA client (QR scan) :
//   • palace   — Violet profond & or fin (Playfair Display)
//   • tropical — Vert profond & sable doré (Cormorant Garamond)
//   • minimal  — Noir charbon & platine (Inter)
//
// Chaque template définit des variables CSS (--tpl-*) appliquées
// au wrapper racine de la PWA. Les classes utilitaires Tailwind
// (bg-[#A855F7] etc.) sont surchargées par .tpl-wrapper dans
// globals.css pour hériter automatiquement de l'accent du template.
// ============================================================

export type DesignTemplate = 'palace' | 'tropical' | 'minimal'

export interface TemplateConfig {
  id: DesignTemplate
  label: string
  description: string
  fontTitle: string // CSS font-family for headings
  fontBody: string // CSS font-family for body
  // CSS custom properties (applied to a wrapper element)
  cssVars: Record<string, string>
  // Preview colors for the selector card
  preview: { bg: string; accent: string; text: string; card: string }
}

export const HOTEL_TEMPLATES: TemplateConfig[] = [
  {
    id: 'palace',
    label: 'Palace Violet & Or',
    description: 'Violet profond, or fin, typographie serif élégante. Inspiré Ritz, Crillon.',
    fontTitle: "'Playfair Display', Georgia, serif",
    fontBody: "'Inter', system-ui, sans-serif",
    cssVars: {
      '--tpl-bg': '#0F0820',
      '--tpl-bg-gradient': 'linear-gradient(180deg, #0F0820, #1A0B2E, #0F0820)',
      '--tpl-card': '#1E1235',
      '--tpl-card-border': 'rgba(201, 169, 97, 0.15)',
      '--tpl-text': '#E8DFF5',
      '--tpl-text-soft': 'rgba(232, 223, 245, 0.6)',
      '--tpl-accent': '#C9A961',
      '--tpl-accent-hover': '#D4B872',
      '--tpl-shadow': '0 8px 32px rgba(201, 169, 97, 0.08)',
      '--tpl-font-title': "'Playfair Display', Georgia, serif",
      '--tpl-font-body': "'Inter', system-ui, sans-serif",
    },
    preview: { bg: '#0F0820', accent: '#C9A961', text: '#E8DFF5', card: '#1E1235' },
  },
  {
    id: 'tropical',
    label: 'Resort Tropical',
    description: 'Vert profond, sable doré, ambiance chaleureuse Sénégal. Typographie Cormorant.',
    fontTitle: "'Cormorant Garamond', Georgia, serif",
    fontBody: "'Inter', system-ui, sans-serif",
    cssVars: {
      '--tpl-bg': '#0A1F16',
      '--tpl-bg-gradient': 'linear-gradient(180deg, #0A1F16, #0C271C, #08130E)',
      '--tpl-card': '#0F2C21',
      '--tpl-card-border': 'rgba(212, 175, 55, 0.12)',
      '--tpl-text': '#E7F5EE',
      '--tpl-text-soft': 'rgba(231, 245, 238, 0.6)',
      '--tpl-accent': '#D4AF37',
      '--tpl-accent-hover': '#E0C048',
      '--tpl-shadow': '0 8px 32px rgba(16, 185, 129, 0.06)',
      '--tpl-font-title': "'Cormorant Garamond', Georgia, serif",
      '--tpl-font-body': "'Inter', system-ui, sans-serif",
    },
    preview: { bg: '#0A1F16', accent: '#D4AF37', text: '#E7F5EE', card: '#0F2C21' },
  },
  {
    id: 'minimal',
    label: 'Minimal Luxe',
    description: 'Noir charbon, platine, épuré. Whitespace maximal. Inspiré Aman Resorts.',
    fontTitle: "'Inter', system-ui, sans-serif",
    fontBody: "'Inter', system-ui, sans-serif",
    cssVars: {
      '--tpl-bg': '#0A0A0A',
      '--tpl-bg-gradient': 'linear-gradient(180deg, #0A0A0A, #141414, #0A0A0A)',
      '--tpl-card': '#161616',
      '--tpl-card-border': 'rgba(229, 228, 226, 0.08)',
      '--tpl-text': '#E5E4E2',
      '--tpl-text-soft': 'rgba(229, 228, 226, 0.5)',
      '--tpl-accent': '#E5E4E2',
      '--tpl-accent-hover': '#FFFFFF',
      '--tpl-shadow': '0 8px 32px rgba(0, 0, 0, 0.3)',
      '--tpl-font-title': "'Inter', system-ui, sans-serif",
      '--tpl-font-body': "'Inter', system-ui, sans-serif",
    },
    preview: { bg: '#0A0A0A', accent: '#E5E4E2', text: '#E5E4E2', card: '#161616' },
  },
]

export function getTemplate(id: string | null | undefined): TemplateConfig {
  return HOTEL_TEMPLATES.find((t) => t.id === id) ?? HOTEL_TEMPLATES[0]
}
