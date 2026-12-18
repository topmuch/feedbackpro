// ============================================================
// Hôtel — Templates de Design (5 applications mobiles)
// ------------------------------------------------------------
// 5 templates visuels pour la PWA client (QR scan) :
//   • classic     — Design historique restauré (qrTheme: classic/mint)
//   • editorial   — Éditorial Luxe : mode sombre #0F0F0F, rouge #B01E23,
//                   Playfair Display, cartes circulaires, glassmorphism
//   • artisan     — Artisan Chaleureux : crème #F6F1EC, cramoisi #A93226,
//                   marketplace 2 colonnes, bottom tab bar
//   • beauty      — Beauty Élégance : crème #E8E4DC, noir #0D0D0D,
//                   Playfair + motifs ✦ (sparkles), underscore "_",
//                   barre noire pleine largeur, navigation pilule noire
//   • roomservice — Room Service Élégance : crème #FAF6EF, violet #7C3AED,
//                   Georgia serif, même design que la page visiteur
//                   (cartes images accordéon, chips, CTA contacter l'hôtel,
//                   mode sombre violet nuit #160D26)
//
// Chaque template définit des variables CSS (--tpl-*) appliquées
// au wrapper racine de la PWA. Le sélecteur de design dans le
// dashboard (SettingsTab) propose les 5 options.
// ============================================================

export type DesignTemplate = 'classic' | 'editorial' | 'artisan' | 'beauty' | 'roomservice'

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
    id: 'classic',
    label: 'Design Classique',
    description: "Design historique restauré. Couleurs turquoise/corail, cartes photo pleine largeur, salutation et flash du jour.",
    fontTitle: "'Inter', system-ui, sans-serif",
    fontBody: "'Inter', system-ui, sans-serif",
    cssVars: {
      '--tpl-bg': '#0C1F17',
      '--tpl-bg-gradient': 'linear-gradient(180deg, #0C1F17, #0F2A20, #0C1F17)',
      '--tpl-card': '#14342A',
      '--tpl-card-border': 'rgba(6, 182, 212, 0.15)',
      '--tpl-text': '#F8FAFC',
      '--tpl-text-soft': 'rgba(248, 250, 252, 0.6)',
      '--tpl-accent': '#06B6D4',
      '--tpl-accent-hover': '#22D3EE',
      '--tpl-shadow': '0 8px 32px rgba(6, 182, 212, 0.08)',
      '--tpl-font-title': "'Inter', system-ui, sans-serif",
      '--tpl-font-body': "'Inter', system-ui, sans-serif",
    },
    preview: { bg: '#0C1F17', accent: '#06B6D4', text: '#F8FAFC', card: '#14342A' },
  },
  {
    id: 'editorial',
    label: 'Éditorial Luxe',
    description: "Mode sombre #0F0F0F, rouge #B01E23, Playfair Display. Cartes circulaires, glassmorphism, bouton cloche flottant. Esthétique Vogue/fashion house.",
    fontTitle: "'Playfair Display', Georgia, serif",
    fontBody: "'Inter', system-ui, sans-serif",
    cssVars: {
      '--tpl-bg': '#0F0F0F',
      '--tpl-bg-gradient': 'linear-gradient(180deg, #0F0F0F, #1A1A1A, #0F0F0F)',
      '--tpl-card': '#1A1A1A',
      '--tpl-card-border': 'rgba(255, 255, 255, 0.08)',
      '--tpl-text': '#F5F5F5',
      '--tpl-text-soft': 'rgba(245, 245, 245, 0.55)',
      '--tpl-accent': '#B01E23',
      '--tpl-accent-hover': '#C9252B',
      '--tpl-shadow': '0 8px 32px rgba(0, 0, 0, 0.5)',
      '--tpl-font-title': "'Playfair Display', Georgia, serif",
      '--tpl-font-body': "'Inter', system-ui, sans-serif",
    },
    preview: { bg: '#0F0F0F', accent: '#B01E23', text: '#F5F5F5', card: '#1A1A1A' },
  },
  {
    id: 'artisan',
    label: 'Artisan Chaleureux',
    description: "Crème #F6F1EC, cramoisi #A93226, marketplace chaleureux. Grille 2 colonnes, promo banner, barre d'onglets bas.",
    fontTitle: "'Playfair Display', Georgia, serif",
    fontBody: "'Inter', system-ui, sans-serif",
    cssVars: {
      '--tpl-bg': '#F6F1EC',
      '--tpl-bg-gradient': 'linear-gradient(180deg, #FAF6F1, #F6F1EC, #F2EBE3)',
      '--tpl-card': '#FFFFFF',
      '--tpl-card-border': 'rgba(169, 50, 38, 0.08)',
      '--tpl-text': '#2A1F1A',
      '--tpl-text-soft': 'rgba(42, 31, 26, 0.6)',
      '--tpl-accent': '#A93226',
      '--tpl-accent-hover': '#C13D2F',
      '--tpl-shadow': '0 4px 20px rgba(42, 31, 26, 0.06)',
      '--tpl-font-title': "'Playfair Display', Georgia, serif",
      '--tpl-font-body': "'Inter', system-ui, sans-serif",
    },
    preview: { bg: '#F6F1EC', accent: '#A93226', text: '#2A1F1A', card: '#FFFFFF' },
  },
  {
    id: 'beauty',
    label: 'Beauty Élégance',
    description: "Crème #E8E4DC, noir #0D0D0D. Luxury minimalism. Playfair + motifs ✦ (sparkles), underscore '_', barres noires pleine largeur, nav pilule noire.",
    fontTitle: "'Playfair Display', Georgia, serif",
    fontBody: "'Inter', system-ui, sans-serif",
    cssVars: {
      '--tpl-bg': '#E8E4DC',
      '--tpl-bg-gradient': 'linear-gradient(180deg, #EDE9E1, #E8E4DC, #E0DCD3)',
      '--tpl-card': '#0D0D0D',
      '--tpl-card-border': 'rgba(13, 13, 13, 0.08)',
      '--tpl-text': '#0D0D0D',
      '--tpl-text-soft': 'rgba(13, 13, 13, 0.55)',
      '--tpl-accent': '#0D0D0D',
      '--tpl-accent-hover': '#262626',
      '--tpl-shadow': '0 4px 24px rgba(13, 13, 13, 0.10)',
      '--tpl-font-title': "'Playfair Display', Georgia, serif",
      '--tpl-font-body': "'Inter', system-ui, sans-serif",
    },
    preview: { bg: '#E8E4DC', accent: '#0D0D0D', text: '#0D0D0D', card: '#0D0D0D' },
  },
  {
    id: 'roomservice',
    label: 'Room Service',
    description: "Crème #FAF6EF, violet #7C3AED. Le même design que la page visiteur : Georgia serif, chips arrondis, cartes images avec accordéon, CTA contacter l'hôtel. Mode sombre violet nuit.",
    fontTitle: 'Georgia, "Times New Roman", serif',
    fontBody: "'Inter', system-ui, sans-serif",
    cssVars: {
      '--tpl-bg': '#FAF6EF',
      '--tpl-bg-gradient': 'linear-gradient(180deg, #FAF6EF, #F5EFE4, #FAF6EF)',
      '--tpl-card': '#FFFFFF',
      '--tpl-card-border': 'rgba(124, 58, 237, 0.10)',
      '--tpl-text': '#241634',
      '--tpl-text-soft': 'rgba(36, 22, 52, 0.6)',
      '--tpl-accent': '#7C3AED',
      '--tpl-accent-hover': '#6D28D9',
      '--tpl-shadow': '0 4px 20px rgba(36, 22, 52, 0.06)',
      '--tpl-font-title': 'Georgia, "Times New Roman", serif',
      '--tpl-font-body': "'Inter', system-ui, sans-serif",
    },
    preview: { bg: '#FAF6EF', accent: '#7C3AED', text: '#241634', card: '#FFFFFF' },
  },
]

export function getTemplate(id: string | null | undefined): TemplateConfig {
  return HOTEL_TEMPLATES.find((t) => t.id === id) ?? HOTEL_TEMPLATES[0]
}
