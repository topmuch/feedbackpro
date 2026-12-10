'use client'

// ============================================================
// HeatmapView — Carte des interventions de la journée
// ------------------------------------------------------------
// Affiche TOUTES les interventions du jour sur une carte interactive
// Leaflet (OpenStreetMap, sans clé API) :
//
//   🟠 Signalements (incidents)   — marqueur rond
//   🔵 Projets municipaux          — marqueur carré
//   🟡 Taxes urbaines (anti-fraude) — marqueur diamant
//
// Chaque marqueur est positionné sur la PLAQUE (GPS renseigné à la
// création de la plaque). La couleur indique le statut :
//   - rouge    = nouveau / pending / reported
//   - orange   = en cours / in_progress / verified
//   - vert     = résolu / resolved / completed / rewarded
//   - bleu     = planifié (projets)
// ============================================================

import { useEffect, useMemo } from 'react'
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MapPin, Navigation, AlertTriangle, Briefcase, Receipt } from 'lucide-react'

// Corrige les icônes Leaflet (problème connu avec les bundlers)
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
})

// --- Types ---

type PlateInfo = {
  id: string
  plateNumber: string
  label: string
  district: string | null
  lat: number | null
  lng: number | null
  address: string | null
} | null

type IncidentForMap = {
  id: string
  type: string
  category: string | null
  description: string | null
  status: string
  assignedTo: string | null
  createdAt: string
  plate: PlateInfo
}

type ProjectForMap = {
  id: string
  title: string
  description?: string | null
  sector: string
  status: string
  location?: string | null
  district?: string | null
  createdAt: string
}

type TaxReportForMap = {
  id: string
  vehiclePlate: string | null
  description: string | null
  status: string
  createdAt: string
  plate: PlateInfo
}

type PlateForMatch = {
  id: string
  plateNumber: string
  label: string
  district: string | null
  lat: number | null
  lng: number | null
  address: string | null
}

// --- Type de point unifié pour la carte ---

type MapPoint = {
  id: string
  kind: 'incident' | 'project' | 'tax'
  lat: number
  lng: number
  title: string
  subtitle: string
  description: string | null
  time: string
  statusLabel: string
  statusColor: string
  plateNumber: string
  plateDistrict: string | null
}

// --- Helpers ---

function isToday(iso: string): boolean {
  const d = new Date(iso)
  const now = new Date()
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  )
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

// --- Icônes par type + statut ---

function makeRoundIcon(color: string): L.DivIcon {
  return L.divIcon({
    className: 'custom-heat-marker',
    html: `<div style="width:22px;height:22px;border-radius:50%;background:${color};border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -11],
  })
}

function makeSquareIcon(color: string): L.DivIcon {
  return L.divIcon({
    className: 'custom-heat-marker',
    html: `<div style="width:20px;height:20px;background:${color};border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);transform:rotate(0deg);"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    popupAnchor: [0, -10],
  })
}

function makeDiamondIcon(color: string): L.DivIcon {
  return L.divIcon({
    className: 'custom-heat-marker',
    html: `<div style="width:20px;height:20px;background:${color};border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);transform:rotate(45deg);"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    popupAnchor: [0, -10],
  })
}

function incidentStatusInfo(status: string): { label: string; color: string } {
  if (status === 'resolved') return { label: 'Résolu', color: '#059669' }
  if (status === 'in_progress') return { label: 'En cours', color: '#F97316' }
  return { label: 'Nouveau', color: '#DC2626' }
}

function projectStatusInfo(status: string): { label: string; color: string } {
  if (status === 'completed') return { label: 'Terminé', color: '#059669' }
  if (status === 'ongoing') return { label: 'En cours', color: '#F97316' }
  if (status === 'planned') return { label: 'Planifié', color: '#0D4FA5' }
  return { label: status, color: '#0D4FA5' }
}

function taxStatusInfo(status: string): { label: string; color: string } {
  if (status === 'rewarded') return { label: 'Récompensé', color: '#059669' }
  if (status === 'tax_collected') return { label: 'Taxe encaissée', color: '#059669' }
  if (status === 'verified') return { label: 'Vérifié', color: '#F97316' }
  return { label: 'Signalé', color: '#DC2626' }
}

function iconForPoint(p: MapPoint): L.DivIcon {
  if (p.kind === 'project') return makeSquareIcon(p.statusColor)
  if (p.kind === 'tax') return makeDiamondIcon(p.statusColor)
  return makeRoundIcon(p.statusColor)
}

function kindLabel(kind: string): string {
  if (kind === 'project') return 'Projet'
  if (kind === 'tax') return 'Taxe urbaine'
  return 'Signalement'
}

function kindEmoji(kind: string): string {
  if (kind === 'project') return '🏗️'
  if (kind === 'tax') return '💰'
  return '📢'
}

// --- Composant pour recentrer la carte ---

function FitBounds({ markers }: { markers: Array<[number, number]> }) {
  const map = useMap()
  useEffect(() => {
    if (markers.length === 0) return
    if (markers.length === 1) {
      map.setView(markers[0], 15)
      return
    }
    const bounds = L.latLngBounds(markers)
    map.fitBounds(bounds, { padding: [40, 40] })
  }, [markers, map])
  return null
}

// --- Trouve une plaque par district (pour les projets sans plate direct) ---

function findPlateByDistrict(plates: PlateForMatch[], district?: string | null): PlateForMatch | null {
  if (!district) return null
  const lower = district.toLowerCase().split('-')[0].trim()
  return (
    plates.find((p) => p.district && p.district.toLowerCase().includes(lower)) ??
    null
  )
}

// ============================================================
// Composant principal
// ============================================================

export function HeatmapView({
  incidents = [],
  projects = [],
  taxReports = [],
  plates = [],
}: {
  incidents?: IncidentForMap[]
  projects?: ProjectForMap[]
  taxReports?: TaxReportForMap[]
  plates?: PlateForMatch[]
}) {
  // Construit la liste unifiée de points pour la carte
  const points = useMemo<MapPoint[]>(() => {
    const result: MapPoint[] = []

    // 1. Incidents (signalements + urgences) du jour
    for (const inc of incidents) {
      if (!isToday(inc.createdAt)) continue
      if (!inc.plate || inc.plate.lat == null || inc.plate.lng == null) continue
      const st = incidentStatusInfo(inc.status)
      result.push({
        id: `inc-${inc.id}`,
        kind: 'incident',
        lat: inc.plate.lat,
        lng: inc.plate.lng,
        title: inc.category ?? inc.type,
        subtitle: kindLabel('incident'),
        description: inc.description,
        time: timeLabel(inc.createdAt),
        statusLabel: st.label,
        statusColor: st.color,
        plateNumber: inc.plate.plateNumber,
        plateDistrict: inc.plate.district,
      })
    }

    // 2. Projets municipaux du jour (créés aujourd'hui)
    //    Les projets n'ont pas de plate direct — on trouve la plaque par district
    for (const proj of projects) {
      if (!isToday(proj.createdAt)) continue
      const plate = findPlateByDistrict(plates, proj.district)
      if (!plate || plate.lat == null || plate.lng == null) continue
      const st = projectStatusInfo(proj.status)
      result.push({
        id: `proj-${proj.id}`,
        kind: 'project',
        lat: plate.lat,
        lng: plate.lng,
        title: proj.title,
        subtitle: `${kindLabel('project')} · ${proj.sector}`,
        description: proj.description,
        time: timeLabel(proj.createdAt),
        statusLabel: st.label,
        statusColor: st.color,
        plateNumber: plate.plateNumber,
        plateDistrict: plate.district,
      })
    }

    // 3. Taxes urbaines (rapports fiscaux) du jour
    for (const tax of taxReports) {
      if (!isToday(tax.createdAt)) continue
      if (!tax.plate || tax.plate.lat == null || tax.plate.lng == null) continue
      const st = taxStatusInfo(tax.status)
      result.push({
        id: `tax-${tax.id}`,
        kind: 'tax',
        lat: tax.plate.lat,
        lng: tax.plate.lng,
        title: tax.vehiclePlate ? `Véhicule ${tax.vehiclePlate}` : 'Signalement fiscal',
        subtitle: kindLabel('tax'),
        description: tax.description,
        time: timeLabel(tax.createdAt),
        statusLabel: st.label,
        statusColor: st.color,
        plateNumber: tax.plate.plateNumber,
        plateDistrict: tax.plate.district,
      })
    }

    return result
  }, [incidents, projects, taxReports, plates])

  const markers = useMemo(
    () => points.map((p) => [p.lat, p.lng] as [number, number]),
    [points],
  )

  const DEFAULT_CENTER: [number, number] = [14.6707, -17.4393]

  // Stats par type
  const stats = useMemo(() => {
    const inc = points.filter((p) => p.kind === 'incident')
    const proj = points.filter((p) => p.kind === 'project')
    const tax = points.filter((p) => p.kind === 'tax')
    return {
      total: points.length,
      incidents: inc.length,
      projects: proj.length,
      taxes: tax.length,
      pending: points.filter((p) => p.statusColor === '#DC2626').length,
      inProgress: points.filter((p) => p.statusColor === '#F97316').length,
      resolved: points.filter((p) => p.statusColor === '#059669').length,
    }
  }, [points])

  return (
    <div className="space-y-4">
      {/* En-tête + stats */}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <MapPin className="size-5 text-[#0D4FA5]" />
          <h2 className="text-sm font-bold uppercase tracking-wide text-[#0D4FA5]">
            Carte des interventions du jour
          </h2>
        </div>
        <div className="grid grid-cols-4 gap-2">
          <StatCard label="Total" value={stats.total} color="#0D4FA5" />
          <StatCard label="Signalements" value={stats.incidents} color="#F97316" />
          <StatCard label="Projets" value={stats.projects} color="#0D4FA5" />
          <StatCard label="Taxes" value={stats.taxes} color="#EAB308" />
        </div>
      </div>

      {/* Carte Leaflet */}
      {points.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
          <AlertTriangle className="mx-auto size-10 text-[#1A1A1A]/30" />
          <p className="mt-3 text-sm font-semibold text-[#1A1A1A]">
            Aucune intervention aujourd&apos;hui
          </p>
          <p className="mt-1 text-xs text-[#1A1A1A]/50">
            Les signalements, projets et taxes du jour apparaîtront ici sur la carte.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          <MapContainer
            center={DEFAULT_CENTER}
            zoom={13}
            style={{ height: '500px', width: '100%' }}
            scrollWheelZoom={false}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FitBounds markers={markers} />
            {points.map((p) => (
              <Marker key={p.id} position={[p.lat, p.lng]} icon={iconForPoint(p)}>
                <Popup>
                  <div style={{ minWidth: '200px' }}>
                    <p style={{ fontWeight: 700, fontSize: '13px', color: p.statusColor }}>
                      {kindEmoji(p.kind)} {p.title}
                    </p>
                    <p style={{ fontSize: '10px', color: '#999', margin: '3px 0' }}>
                      {p.subtitle}
                    </p>
                    <p style={{ fontSize: '11px', color: '#666', margin: '3px 0' }}>
                      Plaque {p.plateNumber}
                      {p.plateDistrict ? ` · ${p.plateDistrict}` : ''}
                    </p>
                    {p.description && (
                      <p style={{ fontSize: '11px', color: '#333', margin: '3px 0' }}>
                        {p.description.slice(0, 100)}
                      </p>
                    )}
                    <p style={{ fontSize: '10px', color: '#999', margin: '3px 0' }}>
                      {p.time} · {p.statusLabel}
                    </p>
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-block',
                        marginTop: '4px',
                        padding: '4px 10px',
                        background: '#0D4FA5',
                        color: 'white',
                        borderRadius: '6px',
                        fontSize: '11px',
                        fontWeight: 600,
                        textDecoration: 'none',
                      }}
                    >
                      Itinéraire →
                    </a>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      )}

      {/* Légende */}
      <div className="flex flex-wrap items-center gap-4 rounded-xl bg-white px-4 py-3 shadow-sm">
        <span className="text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/60">
          Légende :
        </span>
        <span className="flex items-center gap-1.5 text-xs text-[#1A1A1A]/70">
          <span className="size-3 rounded-full bg-[#F97316]" /> Signalement
        </span>
        <span className="flex items-center gap-1.5 text-xs text-[#1A1A1A]/70">
          <span className="size-3 bg-[#0D4FA5]" /> Projet
        </span>
        <span className="flex items-center gap-1.5 text-xs text-[#1A1A1A]/70">
          <span className="size-3 bg-[#EAB308]" style={{ transform: 'rotate(45deg)' }} /> Taxe
        </span>
        <span className="ml-auto flex items-center gap-3 text-[10px] text-[#1A1A1A]/50">
          <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-[#DC2626]" /> Nouveau</span>
          <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-[#F97316]" /> En cours</span>
          <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-[#059669]" /> Résolu</span>
        </span>
      </div>

      {/* Liste détaillée des interventions du jour */}
      {points.length > 0 && (
        <div className="rounded-2xl bg-white shadow-sm">
          <div className="border-b border-[#EAE5DC] px-4 py-3">
            <h3 className="text-sm font-bold text-[#1A1A1A]">
              Interventions du jour ({points.length})
            </h3>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {points.map((p) => (
              <div
                key={p.id}
                className="flex items-start gap-3 border-b border-[#EAE5DC] px-4 py-3 last:border-0"
              >
                <span
                  className="mt-1 size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: p.statusColor }}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#1A1A1A]">
                    {kindEmoji(p.kind)} {p.title}
                  </p>
                  <p className="text-xs text-[#1A1A1A]/55">
                    {p.subtitle} · Plaque {p.plateNumber}
                    {p.plateDistrict ? ` · ${p.plateDistrict}` : ''}
                    {' · '}
                    {p.time}
                  </p>
                  {p.description && (
                    <p className="mt-0.5 truncate text-xs text-[#1A1A1A]/45">
                      {p.description}
                    </p>
                  )}
                </div>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#0D4FA5]/10 px-2 py-1 text-[10px] font-bold text-[#0D4FA5] transition hover:bg-[#0D4FA5]/20"
                >
                  <Navigation className="size-3" />
                  Itinéraire
                </a>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="rounded-xl p-3 text-center" style={{ backgroundColor: `${color}10` }}>
      <p className="text-2xl font-bold" style={{ color }}>
        {value}
      </p>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[#1A1A1A]/55">
        {label}
      </p>
    </div>
  )
}
