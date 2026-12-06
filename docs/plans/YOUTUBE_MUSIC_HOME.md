# Audit — YouTube Music Account Home

> Obiettivo: la Home di Audit mostra il feed personalizzato dell’account YouTube Music,
> con la UI Audit. Non una WebView, non un clone della home web.

---

## 1. Risposta breve

**Sì, tecnicamente si può.** Ma con tre precisioni:

1. **Non esiste una API ufficiale** per la home personale di YouTube Music.
2. `ytmusicapi` espone `get_home()` e, con autenticazione browser, restituisce scaffali
   personalizzati (ascoltati di recente, mix, consigliati, artisti, playlist).
3. **La home non sarà identica al pixel a Chrome**: dipende da client, regione, account, esperimenti
   Google e dal momento della richiesta. Sarà la stessa *famiglia* di contenuti, con la nostra UI.

Se l’obiettivo è “vedere esattamente la home di Chrome”, l’unica strada è una WebView del sito
ufficiale. Ma perdiamo temi, player, download e controllo dell’interfaccia. Non la consiglio.

---

## 2. Due modalità per la Home

### Guest Home (default)

- ricerca online;
- risultati recenti;
- libreria locale;
- download;
- nessun account, nessun cookie.

### Account Home (opt-in, desktop)

- feed personalizzato da `get_home()`;
- playlist e artisti dell’account;
- “Continua ad ascoltare”;
- raccomandazioni;
- pulsante “Disconnetti” e “Aggiorna feed”;
- cache locale con TTL breve.

La Home cambia stato, non diventa un’altra app. Il resto della shell resta identico.

---

## 3. Autenticazione: la parte delicata

### Metodo consigliato: login nel browser di sistema, sessione isolata

1. L’utente clicca **Connetti YouTube Music**.
2. Audit apre una `BrowserWindow` dedicata su `https://music.youtube.com/`.
3. L’utente fa login manualmente; Audit non vede né chiede la password.
4. Audit usa una sessione Electron persistente e isolata (`persist:audit-youtube-music`).
5. Al termine, il main process legge i cookie necessari e costruisce gli header per `ytmusicapi`:
   - `Cookie`,
   - `Authorization: SAPISIDHASH …`,
   - `X-Goog-AuthUser: 0`,
   - `Origin: https://music.youtube.com`.
6. Gli header vengono passati al sidecar Python via **stdin**, non scritti su disco.
7. “Disconnetti” cancella la sessione/partizione e la cache della home.

### Metodo fallback: headers incollati

Per power user o ambienti dove il login embedded non funziona:

- l’utente incolla gli header di una richiesta `youtubei/v1/browse` da DevTools;
- Audit li valida e li usa una volta;
- non li salva in chiaro oltre la sessione;
- avviso esplicito: sono credenziali di sessione.

### Cosa non fare

- Non chiedere la password Google dentro Audit.
- Non salvare cookie in `localStorage`, nel DB o nei log.
- Non sincronizzare i cookie tra dispositivi.
- Non usare il login su mobile in v1: non c’è Python e il rischio è troppo alto.
- Non promettere “API ufficiale”: non esiste.

---

## 4. Backend

### Sidecar Python

Nuovo `python/ytmusic_home.py`:

```text
input:  JSON da stdin { auth: {...}, language, location, limit }
output: JSON { success, shelves: [...], error? }
```

- Inizializza `YTMusic(auth=auth, language=..., location=...)`.
- Chiama `get_home(limit=...)`.
- Mappa i risultati in un modello Audit stabile:
  - `shelf.title`
  - `shelf.items[]`: `title`, `subtitle`, `videoId`, `playlistId`, `browseId`, `thumbnails`,
    `kind` (`song` | `album` | `artist` | `playlist` | `video`).
- Non restituisce URL di stream.
- Timeout breve, errori normalizzati.
- Cache su disco con TTL 5–10 minuti; la home cambia spesso.

### Main process

`src/main/ytmusic-auth.ts`:

- crea la BrowserWindow di login;
- gestisce la sessione isolata;
- legge i cookie;
- calcola `SAPISIDHASH`;
- chiama il sidecar;
- non logga header/cookie;
- espone solo stato connesso, nome account (se disponibile) e feed.

IPC:

```text
ytmusic:connect
ytmusic:disconnect
ytmusic:status
ytmusic:getHome
ytmusic:refreshHome
```

### Renderer

- `HomeView` con due stati: guest/account.
- Shelf orizzontali con cover, titolo, sottotitolo, play/download.
- Skeleton durante il caricamento; errore con “Riprova” e “Disconnetti”.
- La cache mostra l’ultima home quando si è offline.
- Nessuna WebView nella UI.

---

## 5. Modello dati

```ts
type HomeItemKind = 'song' | 'album' | 'artist' | 'playlist' | 'video';

type HomeItem = {
  id: string;                 // videoId / playlistId / browseId
  kind: HomeItemKind;
  title: string;
  subtitle?: string;
  thumbnail?: string;
  duration?: number;
};

type HomeShelf = {
  id: string;
  title: string;
  items: HomeItem[];
};

type AccountHome = {
  connected: boolean;
  accountName?: string;
  fetchedAt: number;
  shelves: HomeShelf[];
};
```

Cache:

- `userData/cache/ytmusic-home.json` (shelves + fetchedAt);
- TTL 5–10 min;
- invalidata su disconnect;
- nessuna cronologia di ascolto salvata oltre al feed.

---

## 6. UI

### Home con account

```text
Buonasera
[avatar] Connected as …

Continua ad ascoltare     [cover] [cover] [cover]
I tuoi mix                [cover] [cover] [cover]
Nuove uscite              [cover] [cover] [cover]
Playlist per te           [cover] [cover] [cover]
```

- Le shelf mantengono l’ordine restituito dal provider, con filtro per tipo.
- Hover/focus su una card: play/download/queue.
- “Aggiorna” in alto; “Disconnetti” in Settings.
- Stato offline: ultima cache + banner; nessun refresh automatico.
- Se una shelf è vuota, non mostrarla (niente placeholder finti).

### Home senza account

- Search online dominante.
- “Riprova a connettere” come azione secondaria.
- Nessun finto feed “personalizzato”.

---

## 7. Rischi

| Rischio | Mitigazione |
|---|---|
| API non ufficiale | opt-in desktop, feature flag, cache, messaggio chiaro |
| Rottura di `get_home` | fallback guest, errori normalizzati, aggiornamento dipendenza |
| Cookie sensibili | sessione isolata, niente log/DB, disconnect cancella |
| Home diversa da Chrome | copy onesto: “feed del tuo account”, non “identica a Chrome” |
| ToS/account risk | nessuna automazione massiva, nessun upload, rate limit, documentazione |
| Mobile | non in v1; richiede architettura separata |
| Store | desktop via GitHub/F-Droid prima di qualsiasi store |

---

## 8. Fasi

### Fase 0 — Spike auth (1–2 giorni)

- BrowserWindow login su music.youtube.com.
- Lettura cookie + SAPISIDHASH.
- `ytmusicapi.get_home()` con headers via stdin.
- Verifica su account reale, senza loggare credenziali.

**Gate:** il feed torna e la sessione si può revocare.

### Fase 1 — Sidecar + cache

- `ytmusic_home.py`, mapping, timeout, cache TTL.
- IPC e tipi.
- Test con account connesso e non.

### Fase 2 — UI Home

- Due stati guest/account.
- Shelf, skeleton, errore, offline cache.
- “Connetti” in Settings, “Disconnetti” con conferma.

### Fase 3 — Hardening

- Nessun header nei log.
- Clear session su logout.
- Rate limit/refresh manuale.
- Test con account senza cronologia, con playlist vuote, con rete assente.
- Rerun Impeccable su Home.

---

## 9. Decisione consigliata

**Sì alla Home account, desktop-only, opt-in, con UI Audit.**

- Non è “la home di Chrome”: è “la tua home YouTube Music, resa da Audit”.
- La WebView resta fuori.
- Il guest mode resta il default finché l’utente non connette l’account.
- Il mobile resta fuori da questa fase.

La frase da usare nella UI:

> “Connetti YouTube Music per vedere i tuoi mix e le tue playlist qui. Audit non vede la tua password.”
