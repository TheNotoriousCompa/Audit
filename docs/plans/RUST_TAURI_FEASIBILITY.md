# Audit — Fattibilità conversione Rust / Tauri

> Domanda: quanto è realistico convertire Audit in Rust con Tauri (o simile), oppure tenere un
> progetto parallelo?
>
> Risposta breve: **tecnicamente sì, ma non conviene farlo adesso come rewrite completo.**
> Conviene prima un **adapter layer** e uno **spike Tauri di 2 settimane**. La conversione completa
> a parità di feature è un progetto da 3–5 mesi, con il player/background audio come rischio principale.

---

## 1. Cosa c’è oggi

Audit Desktop:

- **Renderer**: Next.js 15 + React 19 + Tailwind 4, export statico.
- **Main**: Electron 28 + Node/TypeScript, ~3.400 righe solo in `src/main`.
- **Core**: Python 3.13 + yt-dlp + FFmpeg, SQLite (`better-sqlite3`).
- **Feature**: downloader, libreria, player, EQ WebAudio, playlist, temi, mini player, updater
  Squirrel, tray, protocollo `media://`, path policy.
- **Packaging**: Electron Forge + Squirrel; installer ~195 MB (Python/FFmpeg inclusi).

Tauri non eliminerebbe Python/FFmpeg: il peso maggiore resta lì. Ridurrebbe Electron/Chromium e
sposterebbe il main in Rust.

---

## 2. Tre strade

### A. Tauri 2 + Next.js/React — la più realistica

- Frontend: riuso quasi totale di Next/React, temi e componenti.
- Backend: Rust (Tauri commands/events) al posto di Node main.
- WebView: WebView2 su Windows, WKWebView su macOS, WebKitGTK su Linux.
- Python/FFmpeg: sidecar esterni, come oggi.
- Audio: WebAudio nella WebView o motore Rust (`rodio`/`symphonia`) con bridge.
- Updater/tray/mini player: plugin Tauri + codice platform-specific.

**Pro:** riuso UI, binario più leggero, RAM inferiore, nessun Electron.
**Contro:** differenze tra webview, background audio/media keys, più codice Rust da mantenere.

### B. UI nativa Rust (egui/iced/Slint/Dioxus)

- Come `ytm-rs`: niente webview, tutto nativo.
- UI da riscrivere; temi CSS e liquid glass non si portano direttamente.
- Audio integrato (rodio), EQ/visualizer più naturali.
- Tempi molto più lunghi e perdita del design system React.

**Pro:** controllo totale, RAM/avvio migliori.
**Contro:** rewrite UI completo; 6–12 mesi per parità; non è “conversione”, è un altro prodotto.

### C. Progetto parallelo Tauri

- Stesso motore Python/FFmpeg, stesso schema SQLite, stesso design/contratti.
- UI React riusata in un nuovo shell Tauri.
- Due app da mantenere finché Electron non viene dismesso.

**Pro:** rischio contenuto, si può misurare senza rompere l’app attuale.
**Contro:** doppia manutenzione, doppia release, due pipeline.

---

## 3. Matrice di fattibilità

| Area | Difficoltà | Note |
|---|---|---|
| Frontend React/Next | Bassa | Export statico riusabile; sostituire `window.electronAPI` |
| IPC main ↔ renderer | Media | ~30–40 comandi da portare a Tauri commands/events |
| SQLite | Bassa | `rusqlite`/SQLx; schema riusabile |
| Scansione libreria | Bassa/Media | `walkdir` + `lofty`/`symphonia`, o Python esistente |
| Tag/artwork | Bassa | `lofty` in Rust o mutagen via Python |
| Download yt-dlp | Media | Sidecar yt-dlp/FFmpeg, parsing progress; non riscrivere yt-dlp |
| Player/queue | Media | WebAudio o rodio; stato/coda da portare |
| Background audio / media keys | **Alta** | Nessun equivalente Electron “gratis”; serve codice platform-specific |
| EQ 10 bande | **Alta** | WebAudio nella webview o DSP Rust nativo |
| Temi / liquid glass | Media | WebView2 ok; WebKitGTK/macOS da testare |
| Mini player / notch | Media | Finestre Tauri, always-on-top, trasparenza, click-through |
| Tray / shortcut | Bassa/Media | Plugin Tauri, differenze OS |
| `media://` con Range | Media | Protocollo custom Tauri; test seek |
| Updater | Media | Tauri updater + firma; nuova pipeline, niente Squirrel |
| Packaging Python/FFmpeg | Media | Sidecar/resources; path e permessi |
| Test/CI multipiattaforma | Alta | Windows, macOS, Linux con webview diverse |

---

## 4. Effort realistico

Per una persona che conosce già il codice:

| Blocco | Stima |
|---|---|
| Spike Tauri: shell, una schermata, SQLite, un download, playback | 1–2 settimane |
| Adapter `window.audit` + porting comandi core | 2–3 settimane |
| Libreria, DB, scan, tag/art | 2–3 settimane |
| Download + Python/FFmpeg sidecar + progress | 2–3 settimane |
| Player, coda, background, media keys | 3–5 settimane |
| EQ, visualizer, temi, mini player/notch | 3–4 settimane |
| Updater, tray, packaging, CI | 3–4 settimane |
| QA multipiattaforma e bug | 3–5 settimane |

**Totale parità: 3–5 mesi** a tempo pieno, con rischio concentrato su audio/background e webview.
**MVP Tauri** (libreria + player base + download + temi, senza EQ/updater/parità completa): 6–8
settimane.

---

## 5. Cosa non guadagni automaticamente

- **Non è “Rust = più veloce”**: il rendering resta WebView/JS; il guadagno è RAM/avvio/packaging,
  non miracoli di performance.
- **Non riduce il peso di Python/FFmpeg**: il bundle resta grande.
- **Non semplifica YouTube/YT Music**: l’API non ufficiale resta non ufficiale anche in Rust.
- **Non elimina il rischio ToS**: cambia il linguaggio, non il contratto con Google.
- **Non porta gratis il background audio**: è il punto più delicato.

---

## 6. Rischio specifico: player e background

Oggi il player è HTMLAudio + WebAudio EQ nel renderer Electron. In Tauri:

1. **WebAudio nella WebView** — semplice, riusa EQ/visualizer; ma il background audio e i media
   keys dipendono dalla WebView e dal sistema. Su Windows WebView2 va testato con finestra
   minimizzata; su macOS/Linux può sospendere.
2. **Motore Rust nativo** (`rodio` + `symphonia` + `cpal`) — più controllo, ma coda, seek, output
   device, media session, Bluetooth, notifiche e EQ vanno riscritti.
3. **Ibrido** — playback Rust + UI React; è la strada più solida a lungo termine, ma più codice.

Questo è il motivo per cui uno spike audio è obbligatorio prima di decidere.

---

## 7. Rischio specifico: webview e liquid glass

- Windows: WebView2 è Chromium, `backdrop-filter` e shader CSS funzionano bene.
- macOS: WKWebView/Safari, supporto buono ma differenze di compositing.
- Linux: WebKitGTK, supporto variabile; blur/refraction possono degradare.
- I temi Aero/Pixel/Win98 vanno verificati su tutte e tre le webview.
- Tauri non include Chromium: niente comportamento identico garantito.

Per un’app Windows-first il rischio è accettabile; per cross-platform serio va testato.

---

## 8. Cosa fare adesso

### Non convertire subito

L’app è in mezzo a un overhaul UI e all’integrazione account YouTube Music. Un rewrite ora
duplicherebbe il lavoro e congelerebbe il prodotto.

### 1. Creare un adapter di piattaforma

Nel renderer, sostituire gradualmente `window.electronAPI` con un’interfaccia:

```ts
interface AuditPlatform {
  downloads: {...};
  library: {...};
  player: {...};
  themes: {...};
  updates: {...};
  window: {...};
}
```

Oggi l’implementazione è Electron; domani può essere Tauri. Questo è il vero prerequisito per un
porting pulito, e conviene farlo comunque.

### 2. Spike Tauri separato (2 settimane)

In un branch/worktree `spike/tauri`:

- shell Tauri 2 + export Next;
- una schermata libreria con SQLite;
- un download yt-dlp via sidecar;
- playback WebAudio di un file locale;
- tema/glass;
- misura: RAM, avvio, dimensione, comportamento in background.

**Gate:** se il player in background e il glass sono solidi, si pianifica il porting. Altrimenti si
resta su Electron.

### 3. Progetto parallelo solo se c’è un motivo forte

Un client Tauri parallelo ha senso se:

- vuoi un’app Windows leggerissima;
- accetti due codebase;
- il design/contratti sono già stabili;
- hai tempo per 2 release.

Altrimenti è solo costo.

---

## 9. Decisione consigliata

| Obiettivo | Scelta |
|---|---|
| Massima stabilità e feature velocity | **Restare Electron** |
| Ridurre RAM/size su Windows, mantenendo React | **Tauri 2 + Next + yt-dlp sidecar** |
| Player/audio nativo, zero webview | **egui/iced + rodio**, ma rewrite UI |
| Mobile | Expo/RN o nativo, non Tauri desktop |
| YT Music account/home | `ytmusicapi`/`ytmusicapi-rs`; il linguaggio non cambia il problema API |

**Raccomandazione:** non fare la conversione completa ora. Fai l’adapter e uno spike Tauri. Se lo
spike passa, porta il main a Tauri in 2–3 mesi; altrimenti hai comunque disaccoppiato il renderer e
puoi cambiare idea senza rifare la UI.

---

## 10. Criteri di go/no-go per lo spike

- Avvio a freddo < 1,5 s su Windows.
- RAM a riposo < 120 MB; in playback < 200 MB.
- Download yt-dlp con progress e cancel.
- Playback locale con seek, coda e background per 30 minuti.
- Media keys / lock screen su Windows.
- Temi e glass leggibili su WebView2.
- Packaging con Python/FFmpeg e updater firmato.
- Nessuna regressione su path policy e sicurezza.

Se anche solo background audio o updater falliscono, il porting completo non è pronto.
