# Audit — Overhaul direzione “The Listening Notch”

> Documento di direzione, non un elenco di feature.
> Base: Audit desktop full-screen, temi esistenti, player locale/online, download integrato.
> Metodo: critica Impeccable + riferimenti musicali + prototipo notch.

---

## 1. Cosa dice Impeccable della UI attuale

Ho eseguito il detector sulla app in esecuzione:

```bash
npx impeccable detect http://localhost:3000
```

Risultato: **14 anti-pattern**, più un advisory.

Problemi reali trovati:

- **Contrasto insufficiente**: 1.4:1, 1.9:1, 2.2:1, 2.4:1 su testi secondari.
- **Testo a 10px** in etichette funzionali: `Browse`, `Workspace`, `Theme: Default`, versione,
  `local player`.
- **Card dentro card**: la shell glass contiene PlayerSection, che contiene altre card glass.
- **Repeating-gradient decorative stripes** (advisory): le onde di sfondo vengono lette come
  decorazione generata, non come materiale del prodotto.
- Pattern impliciti che il detector segnala nella categoria “slop”:
  - kicker sopra il titolo (`AUDIT WORKSPACE`),
  - icon tile stack (le quattro card con icona sopra il titolo),
  - griglia di card identiche,
  - side-tab navigation,
  - glassmorphism ovunque,
  - radius estremo sui contenitori.

La UI attuale è **una dashboard con un player dentro**, non un’app musicale. La home non contiene
musica: contiene quattro scorciatoie. La sidebar occupa spazio che dovrebbe appartenere alla
libreria. Il player è un’altra superficie, staccata dal resto.

Impeccable direbbe: *choosing a direction is the work*. Qui la direzione è una sola:
**la player identity deve diventare la struttura della app**.

---

## 2. Tesi di design

> **Audit è uno strumento di ascolto, non una dashboard.**
> La notch è il punto in cui il sistema, il player e la libreria si incontrano.

La notch non è un widget decorativo. È:

- il **mini player** quando c’è una traccia;
- il **controllo** quando la traccia suona;
- il **punto di espansione** verso coda, testi e dettagli;
- l’**indicatore di stato** per download, offline, sincronizzazione;
- la **firma visiva** dell’app, come il notch di un telefono ma applicato al desktop.

La bottom player bar non sparisce per caso: viene **assorbita** dalla notch. La Now Playing completa
si apre dalla notch, non è una pagina separata.

---

## 3. Tre direzioni, una scelta

### A. The Listening Notch — scelta

Una app full-screen con una **spina laterale minimale**, una **notch centrale** e una **stanza
d’ascolto** che cambia con la musica.

- Notch = player + stato.
- Spine = navigazione, 64px, icone, niente etichette permanenti.
- Content = una superficie continua, senza card annidate.
- Album art = la stanza: colore, luce, materia.
- Download = “pressing”: il brano viene inciso nella libreria offline.

È la direzione più originale e la più coerente con un’app musicale desktop.

### B. The Record Room — non scelta

Un’interfaccia calda ed editoriale: scaffali, copertine grandi, tipografia da rivista, player come
mobile basso. Molto bella, ma rischia di diventare un museo: la musica è più difficile da avviare e
la notch non avrebbe un ruolo strutturale.

### C. The Signal Desk — non scelta

Una console tecnica: waveform, mono, indicatori, tagli netti, estetica da broadcast. Interessante per
un visualizer o una modalità “studio”, ma troppo fredda per l’uso quotidiano e troppo vicina a un
tool per audiofili.

**Scelta: A, con innesti di B (crate/shelf) e C (linea di segnale, non neon).**

---

## 4. La notch: specifica

### 4.1 Posizione e forma

- Desktop: **top center**, attaccata al bordo superiore della finestra.
- Larghezza collapsed: ~320px; altezza 40–44px.
- Larghezza expanded: ~560px; altezza fino a ~260px.
- Bordo superiore **piatto** (è il taglio nella finestra), angoli inferiori arrotondati (22–28px).
- Materiale: nero quasi pieno, un solo hairline chiaro sul bordo inferiore, ombra morbida.
- Non è una card flottante: è **parte del chrome**.
- Sopra la top bar, non dentro; la top bar diventa un’area di trascinamento silenziosa.

### 4.2 Stati

| Stato | Cosa mostra | Trigger |
|---|---|---|
| Dormant | Capsule minima, solo un segno Audit/waveform | Nessuna traccia |
| Playing | Art 26px, titolo, artista, prev/play/next | Traccia attiva |
| Expanded | Art grande, titolo, seek, controlli, “Open library”, volume | Click sulla notch |
| Downloading | Anello di progresso sull’art, “Pressing…” | Download attivo |
| Offline | Bordo ambra, icona locale | Rete assente |
| Error | Bordo rosso, messaggio breve | Download/stream fallito |

### 4.3 Interazione

- Click sulla info → espande/collassa.
- Click fuori → collassa (non chiude la musica).
- Play/pause, prev/next, seek e volume funzionano dalla notch.
- Swipe/trascinamento laterale sulla notch → prev/next (desktop trackpad; mobile swipe).
- Drag verso il basso → apre la coda come “drawer” sotto la notch.
- `Space` play/pause, `←/→` seek, `↑/↓` volume quando la finestra ha focus.
- La notch non ruba il focus durante la riproduzione.

### 4.4 Notch staccata

La mini finestra esistente diventa una **notch detached**:

- sempre-on-top, attaccata al bordo superiore dello schermo, centrata;
- stessa forma e stato della notch in-app;
- click → espande in una finestra 560×~300 con copertina, coda e controlli;
- `Esc` o click fuori → torna alla forma collapsed;
- opzione “Pin to screen” nelle impostazioni;
- sincronizzazione tema via `data-audit-theme` / snapshot condiviso.

Questo sostituisce il mini player rettangolare: non due player, ma **due forme della stessa notch**.

### 4.5 Temi

La notch è la superficie che rende i temi riconoscibili senza glass ovunque:

- **Default**: nero/glass, hairline freddo, accento Audit.
- **Vista Aero**: capsula di vetro azzurro, riflesso, testo blu scuro.
- **Pixel**: notch squadrata, bordo pixel, nessun blur.
- **Retro 98**: slot incassato, bevel, testo nero.
- **Liquid Glass custom**: rifrazione e highlight sul bordo inferiore.

La notch non deve mai diventare illeggibile: contrasto 4.5:1, testo minimo 12px, icone 16px.

---

## 5. La shell

### 5.1 Da sidebar a spine

```text
┌──────────────────────────────────────────────────────────────────┐
│                         [ NOTCH ]                    – □ ×      │
├────┬─────────────────────────────────────────────────────────────┤
│  ⌂ │                                                             │
│  ⌕ │                    contenuto full-bleed                     │
│  ▤ │                                                             │
│  ↓ │                                                             │
│  ⚙ │                                                             │
└────┴─────────────────────────────────────────────────────────────┘
```

- Spine 64px, icone 20px, tooltip al hover.
- Niente etichette permanenti; il titolo della sezione appare nel contenuto.
- Niente top bar con breadcrumb: la notch è il centro.
- Window controls a destra, sobri.
- La spine può collassare a 48px o nascondersi in full-screen puro.

### 5.2 Superfici

- **Una sola** superficie glass: la notch (e la sua versione detached).
- Il contenuto è su ink/paper, con divisori hairline.
- Niente card dentro card: una card per sezione, oppure nessuna card.
- Niente “glass on glass”: i controlli dentro la notch sono simboli pieni, non altri pannelli.
- Il wallpaper del tema resta dietro, ma con uno scrim controllato dal tema.
- Le onde/waves non sono più la firma: la firma è la notch e la stanza dell’album.

### 5.3 Home: “record room”

Non quattro card. Una composizione:

1. **Continue** — grande, con l’ultima traccia e un play diretto.
2. **Recently pressed** — una mensola orizzontale di copertine (download recenti).
3. **From the wire** — risultati online/cache, se connesso.
4. **Your crates** — cartelle e playlist come cassette/spine, non tile.
5. **Empty state** — “Metti un disco” / “Aggiungi una cartella”; nessun testo generico.

### 5.4 Online / ricerca

- La ricerca è un **command surface**: `Ctrl+K` apre un campo grande, con risultati divisi in
  “In libreria”, “Online”, “Playlist”.
- I risultati online sono un **record bin**: righe con copertina, titolo, artista, durata, azione.
- Hover/focus su un risultato → la notch mostra un preview (solo se non c’è già una traccia).
- 3 tap: search → result → play/download.
- Nessuna WebView; la UI è tutta Audit.

### 5.5 Libreria

- “Crate” orizzontale per album/artisti; lista densa per brani.
- Filtri come linguette testuali, non pillole ovunque.
- La coda è un **right rail** che si apre dalla notch, non una pagina.
- Context menu: Play, Play next, Queue, Download, Find cover, Edit tags.
- Il download è un’azione, non una destinazione: la voce “Download” è ovunque.

### 5.6 Download = pressing

Un’idea originale e music-native:

- quando scarichi, l’artwork riceve un **anello di solchi** (groove) che si completa;
- lo stato è “Pressing…” → “Pressed”;
- il Download Center è una **pressing line**: job in fila, non card.
- “Disponibile offline” è un timbro sul bordo della copertina, non un badge generico.
- La cache temporanea è distinta: “In ascolto” vs “In libreria”.

### 5.7 Now Playing

- Si apre dalla notch come una **stanza** sotto la notch, non un modal con un’altra card.
- Cover grande, titolo, artista, seek lineare (non circolare: la precisione batte l’estetica).
- Controlli come simboli pieni; nessun glass sui bottoni.
- Coda a destra; testi sotto; EQ in un pannello separato.
- Sfondo: colore estratto dall’album, con una linea di orizzonte; niente radial glow.

---

## 6. Sistema visivo

### 6.1 Tipografia

- Display: **Bricolage Grotesque** (OFL) per titoli e numeri grandi.
- UI: **Manrope** (OFL) per body, label, controlli.
- Numeri/tempo: **Geist Mono** (OFL) o Manrope tabular.
- Floor: **12px** per testo funzionale; 11px solo per metadati non critici.
- Niente kicker sopra i titoli, niente italic serif, niente tutto maiuscolo nel body.

### 6.2 Colore

Base calda, non il nero blu di Spotify:

```text
ink        #08090A
ink-2      #101113
paper      #F3EEE4
paper-muted#B9B1A5
ember      #FF5A36   (azione, play, pressing)
signal     #F5C451   (stato, download, warning)
line       rgba(243,238,228,0.12)
```

L’accento non è decorativo: play, seek, download, focus. L’album art dà il colore ambientale.
I temi sovrascrivono i token, non la struttura.

### 6.3 Superfici e profondità

- Notch: unico vetro.
- Contenuto: flat, con divisori.
- Un solo livello di elevazione: notch e detached notch.
- Ombre basse e larghe, non “hairline + wide shadow” generico.
- Niente bordi accent su elementi arrotondati.

### 6.4 Motion

- Notch morph: 240–300ms, spring moderata.
- Album art: scala 1.0→1.02 al play, non loop.
- Coda: slide, non bounce.
- Download: progress ring, non pulsing dot.
- Rispetta reduced motion; nessun contenuto essenziale solo in animazione.

---

## 7. Cosa eliminare

- Sidebar larga con etichette duplicate.
- Top bar breadcrumb e kicker “AUDIT WORKSPACE”.
- Quattro card identiche con icon tile.
- Card dentro card.
- Glass su ogni superficie.
- Testi a 10px e grigi a basso contrasto.
- Onde decorative come sfondo predefinito.
- Pulsing dot, marquee automatico, bounce easing.
- Player bar e notch che duplicano gli stessi controlli: la notch è il player.

---

## 8. Implementazione nel codebase attuale

### Fase 0 — Notch prototype (questa)

- `NotchPlayer` in `src/components/shell/NotchPlayer.tsx`.
- CSS `.audit-notch` con stati collapsed/expanded e varianti tema.
- Sostituisce la GlobalPlayerBar; usa lo snapshot `playerState` già esistente.
- Nessuna modifica al motore audio.

Screenshot del prototipo (tema Vista Aero, traccia demo iniettata):

![Notch collapsed](./screenshots/notch-collapsed.png)

![Notch expanded](./screenshots/notch-expanded.png)

Il prototipo è volutamente minimale: serve a testare forma, gerarchia, leggibilità e materiale.
Non è ancora la versione finale della stanza d’ascolto.

### Fase 1 — Shell

- Spine 64px al posto della sidebar 220px.
- Rimuovere top bar breadcrumb; notch al centro.
- Flatten delle card; eliminare i nested card nel player.
- Testo minimo 12px; contrasto 4.5:1.

### Fase 2 — Record room

- Home con continue + recently pressed + crate.
- Album art come colore ambientale, non waves.
- Command palette `Ctrl+K`.

### Fase 3 — Online + pressing

- Search overlay e record bin.
- Download ring/pressing line.
- Coda come right rail.

### Fase 4 — Temi + rifinitura

- Notch per Default/Aero/Pixel/Win98.
- Detached notch window.
- Impeccable detector a 0 findings (o solo advisory motivati).
- Test tastiera, contrasto, reduced motion.

---

## 9. Riferimenti

- **ytm-rs** — UI nativa, home/library/search/upload, EQ, temi, mini player; GPL, solo ispirazione.
- **Apple Music / Liquid Glass** — la regola: il vetro è per il chrome, non per il contenuto.
- **Dynamic Island** — morphing, stato, presenza discreta.
- **Awwwards Music Interfaces** — il valore dell’immagine e del movimento, non della dashboard.
- **Impeccable** — 68 anti-pattern; il detector è il gate, non il gusto.

---

## 10. La frase da tenere

> **La musica è il contenuto. La notch è il controllo. Tutto il resto è spazio.**

Se una schermata non serve ad ascoltare, cercare, scaricare o organizzare, non merita una card.
