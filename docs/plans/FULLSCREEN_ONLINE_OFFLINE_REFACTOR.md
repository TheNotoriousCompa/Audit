# Audit Full-Screen Refactor — Online-first + Offline Fallback

> **Direzione scelta:** ispirarsi a `ytm-rs` per la UI, trasformare Audit in una app
> **full-screen** con shell propria, player online come esperienza principale, e player offline
> come fallback quando la rete non c’è. I temi, l’EQ, le playlist, la libreria locale e il
> downloader restano.

---

## 1. Principio guida

Non costruire **due app** e non costruire **due player**.

> **Una sola app, un solo player, due sorgenti: `remote` e `local`.**

L’utente vede un’unica esperienza:

- con internet: cerca, sfoglia, ascolta, scarica;
- senza internet: continua con download e file locali, senza cambiare player, coda o temi;
- la UI si adatta, non si spezza.

Questo evita il problema classico del “player online” e “player offline” che hanno stato, coda ed
EQ diversi, e che raddoppiano i bug.

---

## 2. Cosa cambia e cosa resta

### Cambia

- `src/app/page.tsx` monolitico → shell full-screen con route e provider.
- Downloader e libreria locale non sono più “la home”: il download diventa un’azione globale e la
  libreria una sezione dell’app; `/downloads` è solo il centro di controllo.
- La home diventa **Online / Explore** con ricerca, feed, album, artisti, playlist.
- Il player bar e il Now Playing diventano globali, non annidati nella sezione player.
- La finestra desktop diventa frameless/full-screen con controlli custom.
- Il mini player resta, ma diventa una modalità della stessa shell (o finestra separata già esistente).

### Resta

- tema e sistema temi (`Default`, `Pixel`, `Retro 98`, `Vista Aero`, `Liquid Glass`, custom);
- EQ 10 bande, preset e preamp;
- playlist locali;
- libreria locale, scansione cartelle, tag editor, copertine;
- downloader yt-dlp + FFmpeg;
- mini player e sincronizzazione tema;
- aggiornamenti user-controlled;
- tutto il backend Electron e i protocolli `media://`.

### Non cambia

- Il desktop resta Electron/Next; non si riscrive in Tauri/Rust.
- Il mobile resta un progetto separato (Expo/RN), con la stessa IA ma implementazione nativa.
- Le licenze e i vincoli di sicurezza già definiti.

---

## 3. Shell full-screen

### 3.1 Struttura desktop

```text
┌────────────────────────────────────────────────────────────────────┐
│  [logo]  ‹ ›   Search…                         [sync] [account] [– □ ×] │  Top bar
├──────────┬─────────────────────────────────────────────────────────┤
│ Home     │                                                         │
│ Explore  │                  Main content / route                   │
│ Search   │                                                         │
│ Library  │                                                         │
│ Downloads│                                                         │
│ Playlists│                                                         │
│ Settings │                                                         │
├──────────┴─────────────────────────────────────────────────────────┤
│  [art] Title — Artist       ─────●──────   controls   [queue] [vol] │  Player bar
└────────────────────────────────────────────────────────────────────┘
```

- Sidebar collapsible; nav items: Home, Explore, Search, Library, Downloads, Playlists, Settings.
- Top bar: back/forward, global search, connection/account, window controls.
- Main content scrolls independently; no global page scroll.
- Player bar fixed at the bottom; expands to full Now Playing on click/up swipe.
- Queue as a right-side panel or bottom sheet, not a separate window.
- Command palette (`Ctrl+K`) for search/actions; optional but recommended.
- Mini player: existing separate window can remain; the in-app player can collapse to it.

### 3.2 Full-screen / frameless desktop

- `BrowserWindow` with custom title bar (`frame: false` or `titleBarStyle: hidden`), custom
  minimize/maximize/close, drag regions, double-click to maximize, Windows snap preserved.
- Remember window bounds, maximized state and full-screen mode.
- F11 toggles true full-screen; `Esc` exits.
- Respect Windows 11 rounded corners and Mica/Acrylic where the theme allows; do not fight the OS.
- Keep native window controls accessible via keyboard and screen readers.
- On macOS, account for traffic lights and menu bar; do not break the native patterns.
- Test at 1366×768, 1920×1080, 2560×1440 and with display scaling.

### 3.3 Route map

```text
/                 → Home / Online feed
/explore          → Charts, moods, new releases
/search           → Search results (songs/albums/artists/playlists)
/library          → Local library (songs/albums/artists/genres/folders)
/library/folder   → Folder detail
/downloads        → Download Center: queue, history, storage (download starts from anywhere)
/playlists        → Local + online playlists
/playlists/:id    → Playlist detail
/album/:id        → Album detail
/artist/:id       → Artist detail
/settings         → Settings (themes, EQ, account, storage, updates)
/now-playing      → Full-screen Now Playing (modal route)
```

The shell stays mounted across routes; the player never unmounts.

---

## 4. Un solo player, due sorgenti

### 4.1 Modello

```ts
type PlaybackSource =
  | { kind: 'local'; path: string; track: Track }
  | { kind: 'remote'; videoId: string; track: OnlineTrack; cachePath?: string };

type PlayerItem = {
  id: string;
  title: string;
  artist: string;
  album?: string;
  duration: number;
  artwork?: string;
  source: PlaybackSource;
  availability: 'local' | 'streamable' | 'cached' | 'unavailable';
};
```

Flusso:

1. L’utente sceglie un brano (locale o online).
2. `resolveSource(item)`:
   - `local` → già un file;
   - `remote` → se esiste una cache valida, usa quella;
   - altrimenti risolve/scarica con yt-dlp in cache (o stream URL, se si sceglie quella via).
3. Il player riproduce **sempre un file/URL locale** tramite il player esistente.
4. La coda è unica e può contenere brani locali, remoti e cache.
5. Il prossimo brano remoto viene prefetchato quando possibile.

### 4.2 Perché non due player

- Un solo stato `playing/pos/dur/volume`; un solo EQ; una sola coda.
- Il fallback offline è una proprietà della sorgente, non un’altra app.
- I temi non devono essere reimplementati.
- Il mini player continua a funzionare.
- I test esistenti restano validi.

### 4.3 Download vs stream

La scelta consigliata per Audit:

- **Online = stream-to-cache**: yt-dlp risolve e scarica in cache il brano; il player suona il file
  locale. Il primo avvio può richiedere qualche secondo; il prefetch rende i successivi immediati.
- **Download esplicito** = salva permanentemente nella libreria offline.
- **Cache temporanea** = LRU con limite di spazio; l’utente può “Disponibile offline”.
- Se in futuro si vuole streaming diretto, si aggiunge un `RemoteStreamSource` senza cambiare la UI.

Questo mantiene il player esistente e rende il fallback offline naturale.

---

## 5. Modalità online

### 5.1 Provider

- Catalogo/ricerca: provider astratto (`YtMusicProvider`, `YouTubeDataProvider`, `YtDlpSearchProvider`).
- Account: login opzionale per libreria/playlist; pubblico senza login.
- Desktop: `ytmusicapi` (Python già bundled) per il provider ricco; `yt-dlp` per la risoluzione
  audio.
- Il provider non ufficiale resta opt-in, desktop-only, con avviso e rate limit. La UI è la stessa.

### 5.2 Home / Explore

- Feed: “Ascoltati di recente”, “Scelti per te” (solo se provider lo espone), “Nuove uscite”,
  “Grafici”, “Umore”.
- Sezioni con card orizzontali, artwork grandi, titolo/artista.
- “Continua ad ascoltare” con ripresa della posizione.
- Nessun feed inventato: se il provider non lo dà, la sezione non esiste.

### 5.3 Ricerca a 3 tap

```text
Tap 1  →  focus search / paste link
Tap 2  →  tap result (track/album/artist/playlist)
Tap 3  →  Play / Download / Add to queue
```

- Risultati unificati: locale + online, con badge “Già in libreria”, “Offline”, “Stream”.
- Album/artist/playlist hanno pagine proprie.
- Prefetch del brano successivo; “Play” mostra loading breve, non una webview.
- Nessun iframe, nessuna finestra YouTube Music.

### 5.4 Account e playlist

- OAuth ufficiale per playlist pubbliche/possedute, se si sceglie quella strada.
- Cookie/browser auth solo per il provider non ufficiale desktop, in un modulo separato.
- Le playlist locali restano la fonte di verità; l’import/export è esplicito.
- Upload: flusso separato (Upload Assistant / helper desktop); non è il player.

### 5.5 Download integrato — non una sezione separata

Il downloader non è più “la schermata principale” con un campo URL e un pulsante. Diventa una
**azione disponibile ovunque** nella UI online, con un **Download Center** globale per coda,
cronologia e storage.

#### Dove si scarica

- **Risultato di ricerca**: icona download sulla riga/card.
- **Album / artista / playlist**: “Scarica tutto” nell’header, con selezione brani.
- **Now Playing**: “Scarica questo brano” / “Disponibile offline”.
- **Context menu** (tasto destro o long-press): Scarica, Scarica album, Scarica playlist, Scegli
  qualità, Rimuovi download.
- **Multi-select** nella libreria online: scarica selezione, accoda, aggiungi a playlist.
- **Incolla link** (URL YouTube/YouTube Music) dalla top bar, command palette o menu “+”: apre lo
  stesso sheet di download, non una schermata diversa.
- **Trascina un link** nella finestra: precompila il download sheet.
- **Download automatico opzionale** per una playlist/album (“Tieni aggiornato offline”).

#### Download Center

- Pannello laterale/route `/downloads`, sempre raggiungibile dalla sidebar con badge attività.
- Sezioni: **In corso**, **In attesa**, **Completati**, **Falliti**, **In pausa**.
- Per job: titolo, artista, formato, qualità, percentuale, velocità, ETA, dimensione, stato
  (`fetching`, `downloading`, `converting`, `tagging`, `completed`, `failed`, `cancelled`).
- Azioni: pausa/riprendi, annulla, riprova, apri file, apri cartella, rimuovi dalla cronologia.
- “Pausa tutto” / “Riprendi tutto”; limite di concorrenza; Wi-Fi only; notifiche.
- Non è un’app separata e non blocca la navigazione: il download continua mentre si ascolta.

#### Opzioni

- Default globali in Settings: formato (MP3/M4A/FLAC/WAV/Opus/best), qualità, cartella, metadata,
  cover, playlist, skip-existing, Wi-Fi only.
- Override per singolo download nello sheet; l’override non cambia il default globale.
- “Scarica e riproduci” e “Scarica e aggiungi alla libreria” come preset.
- Per playlist: selezione brani, cartella per playlist, numerazione, “salta già scaricati”.
- Per album: cartella album, copertina, tag album/artista.

#### Stato e libreria

- Un download completato viene inserito nella libreria locale e diventa **Disponibile offline**.
- La cache di streaming è separata dai download permanenti:
  - cache = temporanea, LRU, cancellabile;
  - download = permanente, gestito dall’utente, non evictato automaticamente.
- Badge coerenti: `Stream`, `Cached`, `Downloaded`, `Local`.
- Deduplica per `videoId`/path: non scaricare due volte lo stesso brano se già presente.
- Se il brano è già in libreria, il download sheet propone “Già disponibile” e non riparte.
- Download in corso + offline: il job va in pausa con stato “In attesa di rete”; riprende al
  ritorno online, senza perdere la coda.
- Download completato mentre si è offline: il file è locale e riproducibile subito.

#### Motore

- Riusa `yt-dlp` + FFmpeg + Python bridge esistenti; nessun secondo downloader.
- Un’unica coda/DB per job; il player online e il download center leggono lo stesso stato.
- La risoluzione per il player (`resolveAudio`) e il download permanente condividono la stessa
  pipeline di cache, ma con policy diverse.
- Progress events già esistenti; aggiungere stato job e storage nel DB.
- Non esporre path arbitrari; usare le root approvate e la cartella download.

---

## 6. Modalità offline e fallback

### 6.1 States

```ts
type Connectivity =
  | { state: 'online'; checkedAt: number }
  | { state: 'offline'; since: number }
  | { state: 'degraded'; reason: 'timeout' | 'dns' | 'provider' };
```

- `navigator.onLine` non basta: si usa un health check leggero + errori reali del provider.
- Non bloccare la UI mentre si verifica: mostra l’ultimo stato noto.

### 6.2 Comportamento

| Stato | Cosa vedi | Cosa funziona |
|---|---|---|
| Online | Home/Explore/Search online + locale | tutto: stream/cache, download, ricerca, playlist |
| Offline | Banner “Offline — solo contenuti scaricati” | libreria locale, download, playlist, EQ, temi, player |
| Degraded | Banner “Connessione instabile” | prova cache; retry; non svuotare la coda |
| PC/desktop offline | Le route online mostrano cache/stato vuoto | il resto resta utilizzabile |

### 6.3 Fallback di riproduzione

- Brano remoto già in cache → suona dalla cache, anche offline.
- Brano remoto non in cache + offline → non avviare; mostra “Non disponibile offline”.
- Connessione persa durante un brano remoto:
  - se il file è già in cache → continua;
  - altrimenti pausa, messaggio “Connessione persa”, retry quando torna;
  - **non** saltare automaticamente a un altro brano.
- La coda non si svuota; gli elementi non disponibili sono marcati, non rimossi.
- Al ritorno online: i contenuti diventano disponibili; non ripartire automaticamente senza consenso.

### 6.4 Cache e storage

- Cache audio in `userData/cache/audio` con LRU e limite configurabile.
- Cache artwork in `userData/cache/artwork`.
- Metadati/playlist online in SQLite per browse offline.
- “Disponibile offline” è esplicito; la cache temporanea è distinta.
- Pulizia cache manuale e automatica; non cancellare mai i download permanenti.

### 6.5 UX offline

- Icona/stato di connessione nella top bar.
- Banner non invasivo, dismissibile.
- Le card online non disponibili sono disabilitate con tooltip, non nascoste.
- “Riprova” e “Torna alla libreria” nelle empty state.
- La ricerca offline cerca solo locale/cache, con messaggio chiaro.
- Il player e i temi non cambiano aspetto: l’offline è uno stato, non un tema.

---

## 7. Temi nel nuovo shell

- Il `ThemeProvider` avvolge l’intera shell, non solo la pagina player.
- Sidebar, top bar, player bar, now playing, modali e route usano gli stessi token.
- `Default`, `Pixel`, `Retro 98`, `Vista Aero`, `Liquid Glass` restano selezionabili.
- Il tema Win98 non deve rompere il full-screen: la “title bar” diventa una top bar temata, non
  un frame di Windows.
- Il wallpaper del tema resta dietro la shell; le superfici glass/bevel rispettano il tema.
- Il mini player continua a leggere `audit-active-theme` e a sincronizzarsi.
- La modalità online/offline non cambia il tema; cambia solo lo stato dei contenuti.
- Test: ogni tema su Home, Library, Search, Player, Now Playing, Downloads, Settings e stato offline.

---

## 8. Refactor tecnico

### 8.1 Da monolite a shell

- Estrarre da `src/app/page.tsx`:
  - `AppShell` (sidebar, top bar, content, player bar);
  - `ThemeProvider` / `ThemeController`;
  - `PlayerProvider` (coda, stato, trasporto, EQ);
  - `ConnectivityProvider`;
  - `OnlineProvider` (provider astratto, account, cache);
  - `DownloadsProvider` (yt-dlp, progress, history);
  - `LibraryProvider` (scan, DB, playlist).
- `PlayerSection` locale diventa una route/sezione; il player bar e Now Playing sono globali.
- Il downloader esistente diventa `/downloads`, non la home.
- Le impostazioni (temi, EQ, update) diventano `/settings`.
- Il mini player esistente resta un modulo separato; la shell può chiamarlo.

### 8.2 Stato

- Zustand o contesto unico per:
  - player (queue, index, playing, pos, volume, repeat, shuffle);
  - connectivity;
  - online session/account;
  - theme;
  - downloads.
- Evitare prop drilling; evitare duplicare lo stato del player tra route.
- Persistenza: coda/posizione, tema, EQ, playlist, cache metadata.

### 8.3 Main process

- `BrowserWindow` frameless/full-screen + controlli custom; gestire snap/maximize.
- `media://` protocol resta per i file locali; aggiungere cache audio e, se necessario, un proxy
  per URL remoti con headers/cookie (solo se si sceglie lo streaming diretto).
- Nuovi IPC:
  - `online:search`, `online:getAlbum`, `online:getArtist`, `online:getPlaylist`;
  - `online:resolveAudio`, `online:cacheStatus`;
  - `online:connect`, `online:disconnect`;
  - `connectivity:check`.
- Cache/DB migration con backup; non rompere la libreria esistente.
- `npm run verify` resta verde.

### 8.4 Route e Next static export

- Next App Router con route client-side; Electron serve l’export statico.
- Evitare full page reload: la shell e il player restano montati.
- Se il router statico crea problemi con Electron, usare una shell a stati con URL hash, ma
  mantenere la stessa mappa di viste. Preferire route reali se funzionano nell’export.
- Deep link `audit://` opzionali; non necessari per v1.

---

## 9. Fasi di refactor

### Fase 0 — Prototipo shell (1 settimana)

- Shell full-screen con sidebar/top bar/player bar e dati finti.
- 3 tap: search → result → play/download.
- Temi applicati alla shell.
- Test su 1366×768 e 1920×1080.

**Gate:** la shell è convincente e i temi non si rompono.

### Fase 1 — Estrarre il player e l’offline (1–2 settimane)

- `PlayerProvider` globale; coda/stato unici.
- Player bar/Now Playing globali.
- Route local library/downloads/playlists.
- Download Center globale (coda/cronologia) e azioni download nelle righe locali.
- Offline mode con contenuti locali; nessuna regressione.
- `npm run verify`.

**Gate:** l’app locale funziona come prima, ma dentro la nuova shell.

### Fase 2 — Online provider e cache (2–3 settimane)

- Provider astratto; search/album/artist/playlist.
- `resolveAudio` yt-dlp; cache/prefetch.
- 3 tap reali; stati loading/error.
- Azioni download su risultati, album, artisti, playlist e Now Playing.
- Download options sheet con default globali e override per job.
- Cache metadata/artwork.
- Connessione/offline fallback; download in pausa se offline.

**Gate:** search → play in pochi secondi; offline non rompe la coda.

### Fase 3 — Account, playlist, download (2–3 settimane)

- Login opzionale; playlist online/locali.
- Download esplicito integrato in tutta la UI; “Disponibile offline”.
- Download Center completo: pausa/riprendi, retry, cronologia, storage, Wi-Fi only.
- Deduplica, “già disponibile”, download playlist/album, auto-download opzionale.
- Import/export; Takeout.
- Upload Assistant separato (se in scope).

**Gate:** playlist e download convivono; nessuna doppia fonte di verità.

### Fase 4 — Full-screen polish e temi (1–2 settimane)

- Window controls, snap, full-screen, mini player.
- Ogni tema su ogni route/stato.
- Accessibilità, tastiera, command palette.
- Performance: liste, artwork, cache.

**Gate:** l’app sembra una vera app desktop full-screen, non un sito in una finestra.

### Fase 5 — Mobile (separata)

- Stessa IA: tab, mini player, now playing, offline.
- Provider online compatibile; nessun Python su mobile.
- Non blocca la release desktop.

---

## 10. Criteri di accettazione

- La shell è full-screen, con controlli finestra funzionanti e snap/maximize corretti.
- Il player non si smonta cambiando route; coda e posizione restano.
- La ricerca online è a 3 tap e non apre webview.
- Un brano online parte in tempi accettabili; il successivo è prefetchato.
- Si può scaricare da risultato, album, artista, playlist, Now Playing e context menu; non esiste un
  flusso “download separato”.
- Il Download Center mostra coda, progresso, pausa/riprendi, retry, cronologia, storage e stato
  offline; il download continua mentre si naviga o si ascolta.
- Un download completato entra in libreria ed è disponibile offline; cache temporanea e download
  permanente sono distinti.
- Download in pausa quando si è offline; riprende al ritorno online senza perdere la coda.
- Album/playlist download mostra selezione brani, cartella e “salta già scaricati”.
- Offline: la libreria locale e i download funzionano; le viste online mostrano uno stato chiaro.
- Se la connessione cade, il player non salta brano e non perde la coda.
- I 5 temi funzionano su tutte le route e sullo stato offline.
- L’EQ, le playlist e i tag restano invariati.
- `npm run verify` verde; nessuna regressione nel desktop.
- Nessuna credenziale in chiaro; nessun path arbitrario; nessuna webview YT Music.

---

## 11. Rischi

| Rischio | Mitigazione |
|---|---|
| Streaming/API non ufficiale | opt-in desktop, provider astratto, cache, feature flag, avvisi |
| Rottura provider | fallback locale, errori chiari, provider ufficiale/yt-dlp alternativo |
| Doppio player / doppia coda | un solo `PlayerProvider` e un solo `PlaybackSource` |
| Full-screen rompe window management | test snap/maximize/multi-monitor, controlli accessibili |
| Temi rompono layout | test matrix di temi × route × offline |
| Cache troppo grande | LRU, limiti, cleanup, distinzione download/cache |
| Offline ambiguity | banner, stati per item, nessun auto-skip |
| Rischio ToS/account | opt-in, nessun cookie di terzi, documentazione, no stream pubblico |

---

## 12. Decisioni aperte

1. **Online playback**: stream-to-cache (consigliato) o streaming diretto?
2. **Provider v1**: solo pubblico/yt-dlp, oppure account YT Music con login?
3. **Piattaforma**: desktop-first e mobile dopo, o entrambi?
4. **Upload**: dentro questa release o fase separata?
5. **Tema Win98**: top bar temata o preservare una title bar interna?
6. **Mini player**: finestra separata esistente o overlay nella shell?

### Default proposti

- Stream-to-cache con yt-dlp; prefetch del prossimo brano.
- Provider pubblico + yt-dlp in v1; account/YT Music ricco opt-in desktop.
- Desktop-first; mobile dopo con la stessa IA.
- Upload separato.
- Temi applicati a una top bar interna; niente title bar nativa nel full-screen.
- Mini player esistente, richiamabile dalla shell.
- Download sempre disponibile come azione globale; `/downloads` è il centro di controllo, non
  l’unico punto di partenza.
- Download permanente e cache di streaming sono separati; il download non viene evictato.
- Concorrenza download 2–3 job; Wi-Fi only opzionale; auto-download playlist off di default.

---

## 13. Relazione con gli altri piani

- `docs/plans/YOUTUBE_MUSIC_BRIDGE.md` — provider, account, Takeout, upload, rischi.
- Questo documento — shell full-screen, player unico, online/offline, refactor.
- `docs/prompts/AUDIT_ANDROID_RN_AGENT.md` — mobile, se e quando si farà.
- `docs/DESIGN.md` e temi esistenti — base visiva, da adattare alla shell.

**Regola:** nessuna implementazione del player online prima che la shell e il `PlayerProvider`
siano estratti e l’offline sia stabile. Altrimenti si duplicano stato e bug.
