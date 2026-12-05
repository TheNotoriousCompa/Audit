# Audit × YouTube Music — Piano di integrazione

> **Stato:** piano strategico, non ancora implementazione.
> **Obiettivo:** capire cosa è possibile, cosa conviene costruire e in che ordine, senza trasformare
> Audit in un client non ufficiale di YouTube Music.

---

## 1. Executive summary

YouTube Music **non ha una API pubblica ufficiale** dedicata alla musica. Google espone solo la
**YouTube Data API v3**, che è pensata per i video e copre solo in parte playlist e metadati. Non
espone la libreria privata di YouTube Music, i “liked songs”, gli upload, gli streaming audio o i
metadati musicali ricchi.

Di conseguenza:

| Cosa vuoi fare | Fattibilità | Rischio | Raccomandazione |
|---|---|---|---|
| Importare la libreria/playlist da YouTube Music | **Alta** con Google Takeout; **media** con playlist pubbliche | Basso | **Sì, primo passo** |
| Leggere/scrivere playlist pubbliche o possedute | **Media** con YouTube Data API + OAuth | Medio (quota, verifica Google) | **Sì, fase 2** |
| Caricare file locali su YouTube Music | **Solo non ufficiale** via cookie browser; oppure web upload manuale | Alto (ToS, account, fragilità) | **Upload Assistant**, non API core |
| Sincronizzare tutta la libreria privata | **No** con API ufficiali | Alto se non ufficiale | No, usare Takeout |
| Riprodurre/streammare YouTube Music dentro Audit | **No** consigliato | Molto alto (ToS, DRM, legale) | **No** |
| Upload da mobile | **No**, YouTube Music non lo supporta da app mobile | — | Solo desktop/web |

### Direzione consigliata

> **“YouTube Music Bridge”, non “YouTube Music client”.**
>
> Audit importa ed esporta metadati e playlist, aiuta l’utente a caricare i propri file tramite il
> sito ufficiale, e non prova a estrarre stream o a replicare la libreria privata. L’upload
> automatico resta una funzione sperimentale desktop, esplicitamente opt-in, separata dal prodotto
> principale.

Questo mantiene Audit local-first, riduce il rischio legale e permette di rilasciare valore subito
con Google Takeout.

---

## 2. Le quattro integrazioni possibili (da non confondere)

### A. Import da YouTube Music

Portare in Audit:

- playlist create o seguite;
- “liked songs” / libreria musicale;
- upload personali (metadati e, dove disponibili, file);
- cronologia di ascolto.

**Strada sicura:** Google Takeout, export ufficiale dei dati Google. Include “YouTube e YouTube Music”
con playlist, music library e upload. Audit importa CSV/JSON/ZIP localmente, senza login e senza
chiamate non autorizzate.

**Limite:** è un’importazione one-shot, non una sincronizzazione continua. I file audio caricati
possono essere inclusi, ma i metadati possono essere incompleti e alcuni tag ID3 sono stati storicamente
rimossi nell’export. Per le playlist non-upload, Takeout fornisce solo i metadati, non l’audio.

### B. Lettura/scrittura playlist con API ufficiale

Con **YouTube Data API v3 + OAuth** si possono leggere e modificare playlist YouTube/Music pubbliche
o possedute dall’utente:

- `playlists.list`, `playlistItems.list` per leggere;
- `playlists.insert`, `playlistItems.insert/delete` per scrivere;
- ricerca video con `search.list` (costosa in quota).

**Limiti:**

- niente libreria privata YouTube Music, niente “liked songs” diretti;
- niente upload musicali;
- niente stream audio;
- quota giornaliera di default: 10.000 unità per progetto;
- ogni scrittura playlist costa 50 unità → circa 200 operazioni di scrittura al giorno;
- una playlist da 500 brani non si può creare in un solo giorno con la quota di default;
- l’accesso a dati utente può richiedere verifica OAuth, privacy policy e rispetto delle Google API
  Services User Data Policy.

**Uso sensato:** import/export di playlist, non sincronizzazione massiva della libreria.

### C. Upload di file locali su YouTube Music

YouTube Music consente l’upload dal **sito web** (`music.youtube.com`), non dall’app mobile:

- formati: FLAC, M4A, MP3, OGG, WMA;
- massimo 100.000 brani nella libreria;
- limite práctico di 300 MB per file (documentato da `ytmusicapi`);
- non si può caricare su un canale Brand Account;
- l’upload è privato: solo l’utente può riprodurre i propri upload.

**Non esiste un’API ufficiale per l’upload.** L’unica via programmatica è `ytmusicapi`, che:

- emula il client web;
- per l’upload richiede **browser authentication** (cookie/header), non OAuth;
- non è supportata né approvata da Google;
- può rompersi quando YouTube cambia il client;
- può esporre l’account a rate limit o flag;
- non è adatta a un’app mobile o a un flusso “one-click” per tutti.

**Strade possibili:**

1. **Upload Assistant (consigliato):** Audit prepara i file, valida formato/dimensione/tag, apre
   `music.youtube.com` nel browser e guida l’utente al drag-and-drop ufficiale. Nessuna credenziale
   raccolta, nessuna automazione DOM.
2. **Upload sperimentale desktop (opzionale):** un helper separato, opt-in, con avviso chiaro, che usa
   `ytmusicapi` e un profilo browser dell’utente. Desktop only. Non nel core, non su mobile, non
   attivo di default. Da valutare solo se l’upload one-click è un requisito irrinunciabile.
3. **Upload manuale:** l’utente usa il sito ufficiale; Audit esporta una cartella pronta e un report.

### D. Playback/streaming dentro Audit

Tecnicamente esistono client non ufficiali che estraggono stream, ma:

- violano i Termini di servizio di YouTube (accesso automatizzato, uso fuori dai canali ufficiali);
- richiedono endpoint privati e cookie, quindi sono fragili;
- possono violare diritti e policy degli store;
- introdurrebbero DRM/legal risk in un prodotto local-first che già scarica da YouTube.

**Raccomandazione: no.** Se l’utente vuole ascoltare YouTube Music, si apre l’app/sito ufficiale. Audit
può importare metadati e creare playlist, non riprodurre il catalogo YT Music.

---

## 3. Architettura proposta

### 3.1 Principio

Nessun server centrale, nessun account Audit, nessun upload della libreria. Le credenziali Google
restano sul dispositivo dell’utente. Le integrazioni sono moduli separati e disattivabili.

```text
Audit Desktop (Electron)
  ├─ YouTubeMusicBridge
  │   ├─ TakeoutImporter        (locale, nessuna rete)
  │   ├─ YouTubeDataApiClient   (OAuth ufficiale, playlist)
  │   ├─ UploadAssistant        (apre il sito ufficiale, nessuna credenziale)
  │   └─ ExperimentalYtMusic    (opt-in, desktop only, ytmusicapi)
  └─ Audit library/player       (invariato)

Audit Mobile (Expo/RN)
  ├─ Takeout/CSV import         (document picker)
  ├─ Public playlist import     (link/API ufficiale, se disponibile)
  └─ No upload, no YT Music streaming
```

### 3.2 Desktop

Nuovo modulo `src/main/youtube-music/`:

- `takeout-importer.ts` — parsing ZIP/CSV/JSON, mapping verso il DB Audit.
- `youtube-data-api.ts` — OAuth, playlist read/write, quota ledger, retry/backoff.
- `upload-assistant.ts` — validazione file, apertura browser, generazione report/cartella.
- `experimental-ytmusic.ts` — solo se approvato; processo separato/feature flag; nessun token nel
  renderer.
- `types.ts` + `ipc` handlers dedicati, con `assertTrustedSender`.

UI:

- `Settings → Connections → YouTube Music`.
- Card “Importa da Google Takeout”, “Collega playlist YouTube”, “Prepara upload”, “Upload
  sperimentale (beta)”.
- Badge “Ufficiale” vs “Sperimentale”.
- Nessuna richiesta di password Google dentro Audit: OAuth nel browser di sistema; per l’upload
  assistito, login sul sito ufficiale.

### 3.3 Mobile

- Import Takeout/CSV via document picker.
- Import playlist pubbliche via link; se OAuth, token nel SecureStore.
- **Nessun upload**, perché YouTube Music non lo supporta da mobile.
- **Nessuno streaming** YT Music.
- Nessuna dipendenza dal desktop.

### 3.4 Auth e sicurezza

- OAuth 2.0 con PKCE e redirect loopback su desktop; token in `safeStorage` (Electron) o
  `expo-secure-store` (mobile).
- Scope minimi: `youtube.readonly` per la lettura; `youtube` solo se serve scrivere playlist.
- Nessun cookie YouTube/Google salvato nel DB o nel renderer.
- Per l’upload sperimentale: profilo browser isolato, nessuna esportazione di cookie, avviso esplicito,
  pulsante “revoca e cancella dati”.
- Privacy policy e limited-use disclosure se si distribuisce OAuth a terzi.

---

## 4. Modello dati

```text
ytm_accounts(id, provider, display_name, created_at, last_sync_at)
ytm_playlists(id, remote_id, name, description, track_count, owned, updated_at)
ytm_playlist_items(playlist_id, position, video_id, title, artist, album, duration_ms, thumbnail_url)
ytm_links(local_track_id, video_id, match_method, confidence, created_at)
ytm_import_jobs(id, kind, source, status, progress, error, created_at, updated_at)
ytm_upload_jobs(id, file_path, status, remote_video_id, error, created_at, updated_at)
```

Regole:

- `video_id` è la chiave stabile per una traccia YouTube/YT Music.
- Il matching locale usa: `video_id` esatto → ISRC (se disponibile) → titolo/artista/album/durata
  normalizzati. Salvare sempre `confidence` e chiedere conferma sui match ambigui.
- Import idempotente: rieseguire Takeout non duplica playlist/tracce.
- Le playlist locali restano la fonte di verità; la sync con YT Music è esplicita, non automatica.
- Cancellazioni: tombstone, mai delete silenzioso.

---

## 5. UX e flussi

### 5.1 Import da Takeout

1. Settings → YouTube Music → “Importa da Google Takeout”.
2. Link a `takeout.google.com`, istruzioni per selezionare “YouTube e YouTube Music” → “music
   (library and uploads)” e “playlists”.
3. L’utente trascina lo ZIP in Audit.
4. Audit mostra anteprima: playlist, tracce, upload, file audio trovati.
5. L’utente sceglie cosa importare e come risolvere i match mancanti.
6. Report finale: importati, saltati, duplicati, senza file.

### 5.2 Playlist ufficiali

1. “Collega YouTube” → OAuth nel browser.
2. Audit mostra playlist pubbliche/possedute.
3. “Importa in Audit” o “Esporta playlist Audit su YouTube”.
4. Prima di scrivere: anteprima, conteggio quota stimato, conferma.
5. Se la quota non basta: messaggio chiaro e ripresa il giorno dopo.

### 5.3 Upload Assistant

1. Seleziona brani/album dalla libreria Audit.
2. Validazione: formato, dimensione <300 MB, tag e copertina, duplicati.
3. Audit crea una cartella temporanea “YouTube Music Upload” con nomi puliti e un CSV di report.
4. Apre `music.youtube.com/upload` nel browser di sistema.
5. L’utente trascina i file; Audit mostra la checklist e permette di segnare “caricato”.
6. Nessuna password o cookie raccolti da Audit.

### 5.4 Upload sperimentale (solo se approvato)

- Feature flag nascosta, desktop only.
- Avviso: “Non ufficiale, può violare i ToS, può essere bloccato, usalo a tuo rischio”.
- Auth browser dell’utente, profilo isolato, nessun cookie in chiaro.
- Limiti: 300 MB/file, formati supportati, 100k libreria.
- Log locale, pulsante “revoca”.
- Non includerlo nella build mobile; non promuoverlo nella landing.

---

## 6. Vincoli e rischi

### Tecnici

- API non ufficiale = rotture improvvise.
- Quota YouTube Data API: 10k/giorno; scritture 50 unità; sync massiva non sostenibile.
- OAuth richiede progetto Google Cloud, consenso, verifica per scope sensibili.
- Takeout è un export, non una sync continua.
- Upload mobile non esiste.
- Metadati musicali (album, artista, ISRC) spesso assenti nella Data API.

### Legali / policy

- Non estrarre stream audio di YouTube Music.
- Non automatizzare il sito in modo aggressivo; non raccogliere cookie di altri utenti.
- Upload solo di contenuti di cui l’utente detiene i diritti.
- Rispettare YouTube ToS, Google API Terms e User Data Policy.
- Store: un’app che automatizza YouTube Music può essere rifiutata; desktop via GitHub è più sicuro.
- Marchio: nessuna affiliazione o endorsement implicito.

### Prodotto

- Non promettere “sincronizzazione completa della libreria YT Music”.
- Non promettere “upload da mobile”.
- Non mescolare questa integrazione con il downloader yt-dlp: sono flussi diversi.
- Se l’utente vuole ascoltare YT Music, apri l’app ufficiale.

---

## 7. Roadmap consigliata

### Fase 0 — Decisione e spike (1 settimana)

- Chiarire “caricare”: upload su YT Music o import in Audit?
- Testare Takeout reale: file presenti, CSV, upload audio, tag.
- Testare YouTube Data API su una playlist pubblica e una posseduta.
- Testare `ytmusicapi` upload su un account di test, senza dati reali.
- Scrivere `docs/plans/YOUTUBE_MUSIC_DECISION.md` con go/no-go.

**Gate:** se l’upload one-click è obbligatorio, accettare esplicitamente il rischio non ufficiale;
altrimenti si parte con Takeout + Upload Assistant.

### Fase 1 — Import Takeout + export (2–3 settimane)

- Importer ZIP/CSV/JSON.
- Anteprima, mapping, dedupe, report.
- Export playlist Audit in M3U/CSV.
- UI Settings → YouTube Music.
- Test con libreria da 1.000 e 10.000 tracce.

**Valore:** import reale senza login, nessun rischio ToS.

### Fase 2 — Playlist ufficiali (3–4 settimane + verifica Google)

- OAuth desktop/mobile.
- Lettura playlist pubbliche/possedute.
- Scrittura playlist con quota ledger e conferma.
- Cache e sync incrementale.
- Privacy policy, consent screen, verifica se richiesta.

**Valore:** bridge ufficiale per playlist, non per la libreria privata.

### Fase 3 — Upload Assistant (1–2 settimane)

- Validazione file, cartella pronta, report.
- Apertura sito ufficiale e checklist.
- Nessuna credenziale.

**Valore:** upload pratico senza API non ufficiale.

### Fase 4 — Upload sperimentale (2–3 settimane, opzionale)

- `ytmusicapi` in helper desktop isolato.
- Auth browser, avvisi, feature flag, revoca.
- Test su account di test; documentare i limiti.
- Non su mobile, non nel percorso principale.

**Valore:** one-click per power user, con rischio esplicito.

### Fase 5 — Mobile import (2 settimane)

- Takeout/CSV import via document picker.
- Playlist pubbliche.
- Nessun upload.
- Token OAuth in SecureStore solo se si abilita la fase 2 su mobile.

---

## 8. Cosa NON fare

- Non usare endpoint privati di YouTube Music per riprodurre stream.
- Non salvare cookie Google dell’utente in un database o nel renderer.
- Non chiedere la password Google dentro Audit.
- Non automatizzare upload massivi con un account reale senza consenso e rate limit.
- Non dichiarare “API ufficiale YouTube Music”: non esiste.
- Non sincronizzare automaticamente tutta la libreria: è costosa e fragile.
- Non mettere l’upload sperimentale nella build mobile o nella landing pubblica.

---

## 9. Decisioni aperte

1. **“Caricare” significa:**
   - A) importare la libreria YT Music in Audit;
   - B) caricare i file locali di Audit su YT Music;
   - C) entrambe.
2. Se B: ti basta un **Upload Assistant** (sito ufficiale, nessun rischio) o vuoi il **one-click
   sperimentale** (`ytmusicapi`, rischio account/ToS)?
3. Ti serve la **libreria privata** (liked songs, upload) o bastano le **playlist**?
4. L’integrazione deve essere **desktop only** o anche mobile? (L’upload mobile non è possibile.)
5. Sei disposto a passare dalla **verifica OAuth Google** per l’API ufficiale?

---

## 10. Raccomandazione finale

Partirei con:

1. **Takeout Import** (desktop + mobile) — valore immediato, zero rischi.
2. **Export playlist** e **Upload Assistant** (desktop) — upload senza credenziali.
3. **Playlist ufficiali OAuth** solo se le playlist sono il cuore dell’uso.
4. **Upload one-click** solo come feature sperimentale desktop, separata e opt-in.

Questa è la versione che tiene Audit solido, local-first e difendibile, senza promettere una
sincronizzazione completa che YouTube Music non offre.

---

## 11. La UX a 3 tap (interfaccia propria, nessuna webview)

Questa è la parte che può rendere l’integrazione davvero bella: **una esperienza Audit-native**,
non un sito incastrato in una finestra.

### 11.1 Flusso

```text
Tap 1  →  Tocca la barra di ricerca / incolla un link
Tap 2  →  Tocca un risultato (brano, album, playlist, artista)
Tap 3  →  Tocca “Riproduci” oppure “Scarica” / “Aggiungi alla coda”
```

Per un album/playlist:

```text
Tap 1  →  Cerca
Tap 2  →  Apri l’album/playlist
Tap 3  →  “Scarica tutto” / “Metti in coda”
```

Non c’è una finestra YouTube Music, non c’è un browser embedded, non c’è un player web. La UI è
fatta di componenti Audit: card, artwork, ricerca, coda, download, player locale.

### 11.2 Cosa mostra la UI

- Tab **Online** / **Esplora** separata dalla libreria locale.
- Barra di ricerca con suggerimenti e filtri: Brani, Album, Artisti, Playlist.
- Risultati con cover, titolo, artista, album, durata, badge sorgente.
- Dettaglio album/artista/playlist con “Riproduci”, “Scarica”, “Metti in coda”, “Apri artista”.
- Sheet di download: formato, qualità, “Riproduci al termine”, “Salva nella libreria”.
- Coda/download center coerente con il resto dell’app.
- Cache dei risultati e delle copertine; stato “offline” quando non c’è rete.

### 11.3 Il punto tecnico: la UI è tua, il motore dati no

L’interfaccia può essere al 100% Audit. Il problema è da dove arrivano i risultati. Serve un
**provider astratto**:

```text
MusicSearchProvider
  ├─ LocalProvider          → libreria già scansionata
  ├─ YouTubeDataProvider    → API ufficiale YouTube (pubblica, stabile, quota)
  ├─ YtDlpSearchProvider    → ytsearch / yt-dlp (nessuna API key, risultati video)
  ├─ YtMusicProvider        → API interna non ufficiale (catalogo YT Music ricco)
  └─ TakeoutProvider        → libreria/playlist importate da Google Takeout
```

La UI parla solo con un modello comune:

```ts
type SearchResult = {
  id: string;                 // videoId o id locale
  kind: 'track' | 'album' | 'artist' | 'playlist';
  title: string;
  artist?: string;
  album?: string;
  durationMs?: number;
  artworkUrl?: string;
  source: 'local' | 'youtube' | 'ytmusic' | 'takeout';
  playable: boolean;          // nel nostro modello: scaricabile/riproducibile localmente
};
```

### 11.4 Le tre sorgenti, in pratica

| Provider | Cosa dà | Login | Rischi | Piattaforma |
|---|---|---|---|---|
| **YouTube Data API v3** | ricerca video, playlist pubbliche/possedute, metadati | OAuth per playlist private | quota 10k/giorno; niente libreria YT Music/liked | desktop + mobile |
| **yt-dlp search** | ricerca video/audio, download | no | dipende da YouTube; è già il motore di Audit | desktop + mobile (nativo) |
| **ytmusicapi / API interna** | catalogo YT Music, album/artisti, libreria, upload | cookie browser per dati privati/upload | non ufficiale, ToS, rotture, account risk | desktop; mobile sconsigliato |
| **Google Takeout** | libreria, playlist, upload, cronologia | no | one-shot, metadati incompleti | desktop + mobile |

### 11.5 La combinazione consigliata

**Default sicuro e cross-platform:**

- `YouTubeDataProvider` per ricerca/playlist pubbliche, con quota e cache;
- `YtDlpSearchProvider` per ricerca senza API key e per il download;
- `TakeoutProvider` per importare la libreria;
- player locale: si ascolta dopo il download, non si fa streaming da YT Music.

**Modalità “YT Music nativa” opzionale, desktop only:**

- `YtMusicProvider` non ufficiale per search/album/artisti/playlist con la UI Audit;
- nessuno stream: il risultato scelto viene risolto in un `videoId` e scaricato con yt-dlp;
- feature flag, avviso, account di test, rate limit;
- non su mobile, non nella landing, non nel percorso principale.

Questo è il compromesso che dà la sensazione “3 tap, tutto dentro Audit” senza trasformare l’app in
un client non ufficiale obbligatorio.

### 11.6 Cosa non è

- Non è una WebView di `music.youtube.com`.
- Non è un player che streamma il catalogo YT Music.
- Non è una sincronizzazione automatica della libreria.
- Non è un upload automatico: quello resta un flusso separato (Upload Assistant o helper
  sperimentale desktop).

### 11.7 Decisione da prendere

Se l’obiettivo è “3 tap per cercare e scaricare/riprodurre”, la strada cross-platform è:

> **UI Audit + provider ufficiale/yt-dlp + player locale.**

Se l’obiettivo è “3 tap con il catalogo e la libreria YT Music veri”, serve il provider non ufficiale,
almeno su desktop. È una scelta di prodotto e di rischio, non solo tecnica.

---

## 12. Prossimo passo consigliato

1. Decidere quale delle due esperienze è il target:
   - **A. Audit Online (sicura):** ricerca ufficiale/yt-dlp, download, player locale, Takeout per la
     libreria.
   - **B. YT Music nativa (sperimentale):** provider non ufficiale desktop, UI Audit, download locale.
2. Fare uno spike UI con 20 risultati finti per validare i 3 tap e la densità delle card.
3. Fare uno spike provider con una query reale e misurare qualità/limiti.
4. Solo dopo scegliere se il provider non ufficiale entra nella release o resta un esperimento.

**Raccomandazione:** partire da **A**, che è già un’esperienza forte e difendibile; aggiungere **B**
solo come modulo desktop opt-in, dopo aver validato domanda e tolleranza al rischio.

---

## 13. Riferimenti open source

### 13.1 `ytm-rs` — il riferimento principale

Repo: `grapedjuice/ytm-rs` · Rust + egui + rodio/Symphonia · **GPL-3.0** · ~3k stelle (dicembre 2026)

È un client YouTube Music desktop **nativo**, senza Electron e senza webview. È la prova che
l’esperienza “tutta nostra interfaccia, niente finestra web” è realizzabile.

Cosa mostra di utile:

- UI nativa completa: Home, Explore, Search, Library, Liked, Uploads, History, playlist, artisti,
  album;
- ricerca per brani/album/artisti/playlist;
- upload dei propri file (MP3/M4A/FLAC/OGG/WMA) con drag-and-drop e tag dal file;
- coda, shuffle, repeat, radio, gapless, crossfade, sleep timer;
- EQ a 10 bande, normalizzazione, velocità;
- temi multipli, mini player, controlli di sistema;
- download `.m4a`/`.opus` taggati con cover e lyrics;
- login Google con sessione salvata nel keychain;
- architettura diretta su YouTube Music web API (Innertube), non un wrapper del sito.

Cosa **non** copiare:

- È **GPL-3.0**: prendere codice la renderebbe incompatibile con la licenza MIT di Audit. Si possono
  studiare UX, flussi, struttura dei dati e comportamento, non copiare sorgente/assets.
- Fa **streaming** da YouTube Music e decodifica URL firmati con yt-dlp/EJS. Audit ha scelto di non
  streammare: il nostro modello è “download locale → player locale”.
- È desktop (egui), non Android. Non risolve il mobile.
- Usa API interne/cookie: stessa fragilità e rischio ToS del provider `YtMusicProvider`.

**Da prendere:** la mappa delle schermate, la densità delle card, il flusso di ricerca a 3 tap, la
libreria/upload, il mini player, l’EQ e il modo in cui organizza Home/Explore/Library. È il miglior
riferimento di prodotto, non di codice.

### 13.2 `ytmusicapi-rs` — layer API in Rust

Repo: `11philip22/ytmusicapi-rs` · **MIT** · client async Rust per YouTube Music.

- copre playlist, libreria, liked songs, rating, cronologia, upload? (verificare: la README descrive
  playlist/library/rating; l’upload è nel Python `ytmusicapi`, non necessariamente qui);
- usa cookie browser e modelli tipizzati;
- può essere utile se in futuro si vuole un **sidecar Rust** per il desktop, al posto del Python
  `ytmusicapi`;
- non è una UI e non è supportato da Google.

**Da prendere:** il modello di API tipizzato e l’idea di un sidecar isolato. Non è necessario oggi:
Audit Desktop ha già Python, quindi `ytmusicapi` Python è la strada più rapida.

### 13.3 `youtui` — TUI + API

Repo: `nick42d/youtui` · **MIT** · TUI e API YouTube Music in Rust.

- utile per vedere la copertura degli endpoint (search, artist, album, playlist, library, history,
  lyrics);
- non ha la UI che ci serve, ma è una buona reference per il contratto API;
- MIT, quindi più permissivo di `ytm-rs`.

### 13.4 `limusic` e `Cremeplay` — reference desktop/Tauri

- `SimoHypers/limusic` — Tauri + Rust + SvelteKit, GPL-3.0; UI ricca, libmpv, Last.fm, scrobbling.
- `Cremeplay` — Rust + Tauri, MIT (verificare repo), client Innertube leggero; buon riferimento per
  performance e struttura Tauri.
- `YTubic` — Tauri + React + shadcn, GPL-3.0; utile per layout/UX, non per codice.

Sono utili se in futuro valutassimo un frontend Tauri, ma Audit Desktop è Electron/Next: non
conviene riscrivere tutto. Prenderei solo pattern di UI e organizzazione.

### 13.5 Cosa significa per Audit

| Idea da `ytm-rs` | Adattamento Audit |
|---|---|
| UI nativa senza webview | **Sì**: tab Online/Explore costruita con componenti Audit |
| Search + album/artist/playlist pages | **Sì**: stesso modello, provider astratto |
| Uploads con drag-and-drop | **Sì, desktop**: Upload Assistant; opzionale helper `ytmusicapi` |
| Streaming diretto | **No**: Audit scarica e riproduce locale |
| EQ, mini player, code, temi | **Sì**: già nel piano desktop/mobile |
| Login Google/keychain | **Sì, opzionale**: OAuth ufficiale per playlist; cookie solo helper sperimentale |
| GPL code | **No**: clean-room; solo ispirazione |

### 13.6 Conclusione

`ytm-rs` conferma che la cosa “incredibile” è fattibile: **una UI propria, ricca, senza webview**.
La differenza è che Audit può farlo in modo più sicuro e local-first, usando:

- provider ufficiale/yt-dlp per la parte cross-platform;
- Takeout per la libreria;
- provider YT Music non ufficiale solo come modulo desktop opt-in;
- download locale invece di streaming.

Il progetto da guardare per prime è **`ytm-rs`**. Il progetto da guardare per un’eventuale API Rust
è **`ytmusicapi-rs`**. Il codice da non copiare è entrambi, per licenza e per rischio.
