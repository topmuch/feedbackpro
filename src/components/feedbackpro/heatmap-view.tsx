'use client'

// ============================================================
// HeatmapView — Carte des interventions de la journée
// ------------------------------------------------------------
// Affiche toutes les interventions (signalements + urgences) du jour
// sur une carte interactive Leaflet (OpenStreetMap, sans clé API).
//
// Chaque marqueur représente une intervention, positionnée sur la
// PLAQUE (GPS renseigné à la création de la plaque). La couleur du
// marqueur indique le statut :
//   - rouge    = pending (nouveau)
//   - orange   = in_progress (pris en charge)
//   - vert     = resolved (résolu)
// ============================================================

import { useEffect, useMemo } from 'react'
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MapPin, Navigation, AlertTriangle } from 'lucide-react'

// Corrige les icônes Leaflet (problème connu avec les bundlers)
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
})

type IncidentForMap = {
  id: string
  type: string
  category: string | null
  description: string | null
  status: string
  assignedTo: string | null
  createdAt: string
  plate: {
    id: string
    plateNumber: string
    label: string
    district: string | null
    lat: number | null
    lng: number | null
    address: string | null
  } | null
}

function makeIcon(color: string): L.DivIcon {
  return L.divIcon({
    className: 'custom-heat-marker',
    html: `<div style="width:24px;height:24px;border-radius:50%;background:${color};border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12],
  })
}

const ICON_PENDING = makeIcon('#DC2626')
const ICON_PROGRESS = makeIcon('#F97316')
const ICON_RESOLVED = makeIcon('#059669')
const ICON_OTHER = makeIcon('#0D4FA5')

function iconForStatus(status: string): L.DivIcon {
  if (status === 'resolved') return ICON_RESOLVED
  if (status === 'in_progress') return ICON_PROGRESS
  if (status === 'pending') return ICON_PENDING
  return ICON_OTHER
}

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

function statusInfo(status: string): { label: string; color: string; emoji: string } {
  if (status === 'resolved') return { label: 'Résolu', color: '#059669', emoji: '✅' }
  if (status === 'in_progress') return { label: 'En cours', color: '#F97316', emoji: '🔄' }
  if (status === 'pending') return { label: 'Nouveau', color: '#DC2626', emoji: '🆕' }
  return { label: status, color: '#0D4FA5', emoji: '📍' }
}

export function HeatmapView({ incidents }: { incidents: IncidentForMap[] }) {
  const todayIncidents = useMemo(() => {
    return incidents.filter(
      (i) => isToday(i.createdAt) && i.plate?.lat != null && i.plate?.lng != null,
    )
  }, [incidents])

  const markers = useMemo(
    () => todayIncidents.map((i) => [i.plate!.lat!, i.plate!.lng!] as [number, number]),
    [todayIncidents],
  )

  const DEFAULT_CENTER: [number, number] = [14.6707, -17.4393]

  const stats = useMemo(() => {
    const pending = todayIncidents.filter((i) => i.status === 'pending').length
    const inProgress = todayIncidents.filter((i) => i.status === 'in_progress').length
    const resolved = todayIncidents.filter((i) => i.status === 'resolved').length
    return { total: todayIncidents.length, pending, inProgress, resolved }
  }, [todayIncidents])

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <MapPin className="size-5 text-[#0D4FA5]" />
          <h2 className="text-sm font-bold uppercase tracking-wide text-[#0D4FA5]">
            Carte des interventions du jour
          </h2>
        </div>
        <div className="grid grid-cols-4 gap-2">
          <StatCard label="Total" value={stats.total} color="#0D4FA5" />
          <StatCard label="Nouveaux" value={stats.pending} color="#DC2626" />
          <StatCard label="En cours" value={stats.inProgress} color="#F97316" />
          <StatCard label="Résolus" value={stats.resolved} color="#059669" />
        </div>
      </div>

      {todayIncidents.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
          <AlertTriangle className="mx-auto size-10 text-[#1A1A1A]/30" />
          <p className="mt-3 text-sm font-semibold text-[#1A1A1A]">
            Aucune intervention aujourd&apos;hui
          </p>
          <p className="mt-1 text-xs text-[#1A1A1A]/50">
            Les interventions de la journée apparaîtront ici sur la carte.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          <MapContainer
            center={DEFAULT_CENTER}
            zoom={13}
            style={{ height: '450px', width: '100%' }}
            scrollWheelZoom={false}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FitBounds markers={markers} />
            {todayIncidents.map((inc) => {
              const st = statusInfo(inc.status)
              return (
                <Marker
                  key={inc.id}
                  position={[inc.plate!.lat!, inc.plate!.lng!]}
                  icon={iconForStatus(inc.status)}
                >
                  <Popup>
                    <div style={{ minWidth: '180px' }}>
                      <p style={{ fontWeight: 700, fontSize: '13px', color: st.color }}>
                        {st.emoji} {inc.category ?? inc.type}
                      </p>
                      <p style={{ fontSize: '11px', color: '#666', margin: '4px 0' }}>
                        Plaque {inc.plate?.plateNumber} · {inc.plate?.district ?? 'N/A'}
                      </p>
                      {inc.description && (
                        <p style={{ fontSize: '11px', color: '#333', margin: '4px 0' }}>
                          {inc.description.slice(0, 80)}
                        </p>
                      )}
                      <p style={{ fontSize: '10px', color: '#999', margin: '4px 0' }}>
                        {timeLabel(inc.createdAt)} · {st.label}
                      </p>
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${inc.plate!.lat},${inc.plate!.lng}`}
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
              )
            })}
          </MapContainer>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4 rounded-xl bg-white px-4 py-3 shadow-sm">
        <span className="text-xs font-bold uppercase tracking-wide text-[#1A1A1A]/60">
          Légende :
        </span>
        <span className="flex items-center gap-1.5 text-xs text-[#1A1A1A]/70">
          <span className="size-3 rounded-full bg-[#DC2626]" /> Nouveau
        </span>
        <span className="flex items-center gap-1.5 text-xs text-[#1A1A1A]/70">
          <span className="size-3 rounded-full bg-[#F97316]" /> En cours
        </span>
        <span className="flex items-center gap-1.5 text-xs text-[#1A1A1A]/70">
          <span className="size-3 rounded-full bg-[#059669]" /> Résolu
        </span>
      </div>

      {todayIncidents.length > 0 && (
        <div className="rounded-2xl bg-white shadow-sm">
          <div className="border-b border-[#EAE5DC] px-4 py-3">
            <h3 className="text-sm font-bold text-[#1A1A1A]">
              Interventions du jour ({todayIncidents.length})
            </h3>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {todayIncidents.map((inc) => {
              const st = statusInfo(inc.status)
              return (
                <div
                  key={inc.id}
                  className="flex items-start gap-3 border-b border-[#EAE5DC] px-4 py-3 last:border-0"
                >
                  <span
                    className="mt-0.5 size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: st.color }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#1A1A1A]">
                      {inc.category ?? inc.type}
                    </p>
                    <p className="text-xs text-[#1A1A1A]/55">
                      {inc.plate?.plateNumber} · {inc.plate?.district ?? 'N/A'} · {timeLabel(inc.createdAt)}
                    </p>
                    {inc.description && (
                      <p className="mt-0.5 truncate text-xs text-[#1A1A1A]/45">
                        {inc.description}
                      </p>
                    )}
                  </div>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${inc.plate!.lat},${inc.plate!.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#0D4FA5]/10 px-2 py-1 text-[10px] font-bold text-[#0D4FA5] transition hover:bg-[#0D4FA5]/20"
                  >
                    <Navigation className="size-3" />
                    Itinéraire
                  </a>
                </div>
              )
            })}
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
