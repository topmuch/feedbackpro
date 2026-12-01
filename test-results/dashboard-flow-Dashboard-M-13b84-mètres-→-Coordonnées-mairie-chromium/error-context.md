# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: dashboard-flow.spec.ts >> Dashboard Mairie Ville Connectée >> 4. Onglet Paramètres → Coordonnées mairie
- Location: tests/e2e/dashboard-flow.spec.ts:57:3

# Error details

```
Test timeout of 30000ms exceeded.
```

# Page snapshot

```yaml
- generic [active] [ref=f1e1]:
  - main [ref=f1e2]:
    - generic [ref=f1e3]:
      - complementary [ref=f1e4]:
        - generic [ref=f1e5]:
          - generic [aria-hidden] [ref=f1e6]: 🏙️
          - generic [ref=f1e7]:
            - heading "FeedVoice · Ville Connectée" [level=1] [ref=f1e8]
            - paragraph [ref=f1e9]: Dakar · Centre de Supervision
        - navigation "Navigation principale" [ref=f1e10]:
          - generic [ref=f1e11]:
            - paragraph [ref=f1e12]: Supervision
            - list [ref=f1e13]:
              - listitem [ref=f1e14]:
                - button "Vue d'ensemble" [ref=f1e15]
              - listitem [ref=f1e19]:
                - button "Carte des plaques 1" [ref=f1e20]:
                  - generic [ref=f1e24]: Carte des plaques
                  - generic [ref=f1e25]: "1"
              - listitem [ref=f1e26]:
                - button "Urgences" [ref=f1e27]
              - listitem [ref=f1e31]:
                - button "Signalements" [ref=f1e32]
              - listitem [ref=f1e37]:
                - button "Historique" [ref=f1e38]
              - listitem [ref=f1e42]:
                - button "SLA & Performance" [ref=f1e43]
              - listitem [ref=f1e48]:
                - button "Wallboard TV" [ref=f1e49]
          - generic [ref=f1e53]:
            - paragraph [ref=f1e54]: Services
            - list [ref=f1e55]:
              - listitem [ref=f1e56]:
                - button "Artisans vérifiés" [ref=f1e57]
              - listitem [ref=f1e61]:
                - button "Transports" [ref=f1e62]
              - listitem [ref=f1e68]:
                - button "Mairie dynamique" [ref=f1e69]
              - listitem [ref=f1e73]:
                - button "Chefs de Quartier" [ref=f1e74]
          - generic [ref=f1e80]:
            - paragraph [ref=f1e81]: Administration
            - list [ref=f1e82]:
              - listitem [ref=f1e83]:
                - button "Équipes terrain" [ref=f1e84]
              - listitem [ref=f1e90]:
                - button "Gestion plaques" [ref=f1e91]
              - listitem [ref=f1e99]:
                - button "Commerces" [ref=f1e100]
              - listitem [ref=f1e105]:
                - button "Tarifs" [ref=f1e106]
              - listitem [ref=f1e111]:
                - button "QR Code" [ref=f1e112]
              - listitem [ref=f1e120]:
                - button "Annonces" [ref=f1e121]
              - listitem [ref=f1e126]:
                - button "Rendez-vous" [ref=f1e127]
              - listitem [ref=f1e131]:
                - button "Revenus" [ref=f1e132]
              - listitem [ref=f1e137]:
                - button "Taxes Urbains" [ref=f1e138]
              - listitem [ref=f1e143]:
                - button "Paramètres" [ref=f1e144]
        - generic [ref=f1e149]:
          - generic [ref=f1e150]:
            - generic [ref=f1e151]: OD
            - generic [ref=f1e152]:
              - paragraph [ref=f1e153]: Ousmane Diallo
              - paragraph [ref=f1e154]: Directeur Supervision
          - button "Déconnexion" [ref=f1e155]
      - generic [ref=f1e157]:
        - generic [ref=f1e158]:
          - generic [ref=f1e160]:
            - generic [aria-hidden] [ref=f1e161]: 🏙️
            - generic [ref=f1e162]:
              - heading "Centre de Supervision Urbaine" [level=2] [ref=f1e163]
              - paragraph [ref=f1e164]: mardi 01 décembre 2026 · 22:48:08
          - generic [ref=f1e165]:
            - button "Son OFF" [ref=f1e166]
            - button "Actualiser" [ref=f1e168]
            - button "Exporter rapport" [ref=f1e170]
            - button "Déconnexion" [ref=f1e172]
        - main [ref=f1e174]:
          - generic [ref=f1e175]:
            - generic [ref=f1e176]:
              - heading "Vue d'ensemble" [level=2] [ref=f1e177]
              - paragraph [ref=f1e178]: Supervision temps réel · Dakar
            - generic [ref=f1e179]:
              - generic [ref=f1e183]: En direct
              - generic [ref=f1e184]: 22:48:08
          - generic [ref=f1e185]:
            - generic [ref=f1e186]:
              - paragraph [ref=f1e189]: "0"
              - paragraph [ref=f1e190]: Urgences
              - paragraph [ref=f1e191]: Police notifiée
            - generic [ref=f1e192]:
              - paragraph [ref=f1e196]: "0"
              - paragraph [ref=f1e197]: Signalements
              - paragraph [ref=f1e198]: En cours
            - generic [ref=f1e199]:
              - paragraph [ref=f1e203]: "1"
              - paragraph [ref=f1e204]: Plaques QR
              - paragraph [ref=f1e205]: 1 au total
            - generic [ref=f1e206]:
              - paragraph [ref=f1e209]: "14"
              - paragraph [ref=f1e210]: Artisans
              - paragraph [ref=f1e211]: 0 contacts
            - generic [ref=f1e212]:
              - paragraph [ref=f1e215]: "5"
              - paragraph [ref=f1e216]: /5 Satisfaction
              - paragraph [ref=f1e217]: Évaluation citoyenne
            - generic [ref=f1e218]:
              - paragraph [ref=f1e222]: "0"
              - paragraph [ref=f1e223]: Revenus FCFA
              - paragraph [ref=f1e224]: "Mairie: 0"
          - generic [ref=f1e225]:
            - generic [ref=f1e226]:
              - heading "Incidents récents" [level=3] [ref=f1e229]
              - generic [ref=f1e230]: 0 total
            - paragraph [ref=f1e232]: Aucun incident pour le moment.
          - generic [ref=f1e233]:
            - generic [ref=f1e234]: FeedVoice · Ville Connectée — Mairie de Dakar, Centre de Supervision
            - generic [ref=f1e240]:
              - generic [ref=f1e241]: 22:48:08
              - generic [ref=f1e242]: ·
              - generic [ref=f1e243]: "Vue : overview"
  - region "Notifications (F8)":
    - list
  - button "Open Next.js Dev Tools" [ref=f1e249] [cursor=pointer]
  - alert [ref=f1e253]
```