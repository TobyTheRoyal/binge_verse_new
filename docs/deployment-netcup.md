# BingeVerse auf netcup veröffentlichen

Du betreibst eine Website mit zwei Zugängen. Firmen schickst du `https://binge.deinedomain.at/demo`. Sie klicken auf **Demo starten** und bekommen für bis zu 24 Stunden eigene Beispieldaten. Du selbst meldest dich unter `/auth` an. Die Registrierung bleibt gesperrt. Der Server trennt die Daten anhand des angemeldeten Kontos, auch bei den Match-Berechnungen. Beide Zugänge verwenden dieselbe App und dieselbe MongoDB-Datenbank.

Diese Anleitung geht von einem neuen, leeren VPS aus. Alle Namen mit `deinedomain.at` und die IP `203.0.113.10` sind Beispiele. Verwende überall denselben echten Hostnamen. Für jeden Abschnitt steht dabei, wo du ihn ausführst. Die Einrichtung erfolgt einmal. Danach werden geprüfte Änderungen am Branch `portfolio_demo` automatisch ausgerollt.

**Reihenfolge**

1. Lokalen Export prüfen und alte Zugangsdaten ersetzen
2. VPS und Domain bestellen, DNS setzen und Server vorbereiten
3. Atlas, GitHub und HTTPS einrichten
4. Privates Konto anlegen, Daten importieren und Demo prüfen
5. Backup einrichten und Wiederherstellung testen

Zum Kopieren von Codeblöcken mit Kommentaren kannst du im Mac-Terminal mit zsh einmal `setopt interactivecomments` eingeben. Führe die Blöcke der Reihe nach aus und ersetze Beispielwerte vorab.

## 1. Bestehende Daten sichern und Schlüssel prüfen · Mac

1. Öffne den Projektordner im Mac-Terminal. Auf einem neuen Rechner installierst du zuerst Node 22.22.2 oder neuer aus der 22er-Reihe sowie die Pakete mit `npm ci --legacy-peer-deps`. Starte die aktualisierte lokale App mit `npm run dev`. Melde dich mit deinem bisherigen echten Konto an. Öffne [Meine Bibliothek](http://localhost:8080/library) und wähle unten **JSON herunterladen**. Die Datei enthält private Notizen. Bewahre sie außerhalb des Projekts auf, am besten auf einem verschlüsselten Laufwerk. Prüfe unten die Anzahlen. Bei unerwartet leeren Daten zuerst die bisherige Datenbankverbindung prüfen. Lass deine bisherige Datenbank bestehen.
2. Laut README waren früher Zugangsdaten in der Git-Historie. Falls noch offen, **widerrufe die alten TMDB- und OMDb-Schlüssel und ersetze das alte Datenbankpasswort**. Aktualisiere auch die lokale `.env`. Für die Website brauchst du einen [TMDB API Key](https://www.themoviedb.org/settings/api) (v3, kein Bearer-Token). [OMDb](https://www.omdbapi.com/apikey.aspx) ist optional.
3. Verwende für die neue Installation eine eigene Atlas-Datenbank. Wenn du noch keine eigenen Daten hast, kannst du den Export und die folgende Prüfung überspringen.

```sh
# Mac, im Terminal mit zsh. Passe den Dateinamen an.
ARCHIV="$HOME/Downloads/bingeverse-2026-12-17.json"
chmod 600 "$ARCHIV"
node -e 'const a=require(process.argv[1]); console.log(a.format); for (const [k,v] of Object.entries(a.data)) console.log(k,v.length)' "$ARCHIV"
```

Erwartet wird `bingeverse-library-v1`. Die Anzahl unter `ratings` umfasst auch einzelne Staffeln und gegebenenfalls die Serien-Gesamtwertung.

## 2. Schlüssel, Server und Domain · Mac und netcup

Erstelle auf deinem Mac zwei **neue** SSH-Schlüssel. Überschreibe keine vorhandenen Schlüssel. Für den ersten wählst du eine Passphrase. Der zweite ist ausschließlich für GitHub Actions bestimmt.

```sh
mkdir -p ~/.ssh
chmod 700 ~/.ssh
ssh-keygen -t ed25519 -f ~/.ssh/binge-admin -C binge-admin
ssh-keygen -t ed25519 -N '' -f ~/.ssh/binge-deploy -C binge-deploy
pbcopy < ~/.ssh/binge-admin.pub
```

- Bestelle den [VPS nano G11.5s, Nürnberg](https://www.netcup.com/de/server/vps/vps-nano-g11.5s-6m-nue) mit **IPv4 + IPv6 Connectivity**, 2 vCore, 2 GB RAM und 60 GB SSD. Der Build läuft auf GitHub, die Datenbank bei Atlas. Prüfe im Warenkorb Laufzeit, Verlängerung und Endpreis für Österreich.
- Registriere eine freie [Domain bei netcup](https://www.netcup.com/de/domain) oder nutze eine vorhandene. Du brauchst kein zusätzliches Webhosting. Die Beispieladresse ist keine Verfügbarkeitsprüfung. Aktiviere Zwei-Faktor-Anmeldung für deine Konten.
- Öffne im [Server Control Panel](https://www.servercontrolpanel.de/) deinen VPS. Hinterlege den kopierten **öffentlichen** Admin-Schlüssel. Unter **Medien → Images** wählst du Ubuntu 24.04 LTS, amd64, das Standardlayout und den Schlüssel. **Eine Neuinstallation löscht die Serverplatte.** Diesen Schritt nur bei einem leeren VPS durchführen. Details stehen in der [netcup-Anleitung für Images](https://www.netcup.com/de/helpcenter/dokumentation/server/medien).
- Notiere im SCP unter **Netzwerk** die öffentliche IPv4. Falls du dort eine zusätzliche Firewall aktivierst, erlaube eingehend TCP 22, 80 und 443. GitHub benötigt für die automatische Übertragung Zugriff auf Port 22.

## 3. Domain verbinden · DNS-Verwaltung

Bei netcup öffnest du das [Customer Control Panel](https://www.customercontrolpanel.de/) und klickst unter **Domains** auf die Lupe deiner Domain. Öffne [CloudDNS für neue Domains](https://www.netcup.com/de/helpcenter/dokumentation/domain/dns-einstellungen-cloud-dns) bzw. [DNS für Bestandsdomains](https://www.netcup.com/de/helpcenter/dokumentation/domain/dns-einstellungen). Bei anderen Nameservern ändere die Einträge beim zuständigen DNS-Anbieter.

Wähle **eine** Variante und speichere den passenden A-Eintrag. Die erste lässt deine bestehende Hauptseite unberührt.

| Gewünschte Adresse | Host | Typ | Ziel | DOMAIN auf dem Server |
| --- | --- | --- | --- | --- |
| binge.deinedomain.at | binge | A | IPv4 des VPS | binge.deinedomain.at |
| deinedomain.at | @ | A | IPv4 des VPS | deinedomain.at |

Lass die TTL auf dem Standard. Prüfe für genau diesen Host alte A-, AAAA- und CNAME-Einträge. Es darf keine zweite Zieladresse auf einen anderen Server zeigen. Starte ohne AAAA, bis IPv6 auf diesem VPS geprüft ist. Bestehende Mail-Einträge wie MX und TXT bleiben erhalten. `www` wird hier nicht eingerichtet. Betreibe den Eintrag direkt, ohne weiteren Proxy.

```sh
# Mac. Im selben Terminal für die nächsten Schritte lassen.
VPS=203.0.113.10
DOMAIN=binge.deinedomain.at
dig +short A "$DOMAIN"
dig +short AAAA "$DOMAIN"
```

Warte vor dem ersten Start, bis die erste Abfrage deine VPS-IPv4 liefert und die zweite leer ist. Die Verteilung kann Stunden dauern. Inzwischen kannst du fortfahren.

## 4. Zugriff prüfen und VPS einrichten

Öffne im SCP die Bildschirmkonsole und prüfe dort den Fingerabdruck des Server-Schlüssels mit `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`. Falls der Login dort nur per SSH-Schlüssel möglich ist, lies den Fingerabdruck aus der vertrauenswürdigen Installationsausgabe im SCP ab, sofern vorhanden. Vergleiche ihn vor dem ersten SSH-Login mit der folgenden Ausgabe auf dem Mac.

```sh
# Mac
ssh-keyscan -t ed25519 "$VPS" > ~/.ssh/binge-host
ssh-keygen -lf ~/.ssh/binge-host
```

Nur bei Übereinstimmung fortfahren. Ohne vertrauenswürdigen Vergleich den Hostschlüssel über den netcup-Zugang klären. Die Datei dient später auch GitHub zur Serverprüfung.

```sh
# Mac. Die Funktionen gelten im aktuellen Terminal.
binge_ssh() {
  ssh -i ~/.ssh/binge-admin -o IdentitiesOnly=yes -o UserKnownHostsFile="$HOME/.ssh/binge-host" -o StrictHostKeyChecking=yes "root@$VPS" "$@"
}
binge_copy() {
  scp -i ~/.ssh/binge-admin -o IdentitiesOnly=yes -o UserKnownHostsFile="$HOME/.ssh/binge-host" -o StrictHostKeyChecking=yes "$1" "root@$VPS:$2"
}
binge_ssh 'whoami && uname -m'
```

Erwartet sind `root` und `x86_64`. Falls das Image nur ein initiales Root-Passwort eingerichtet hat, kopiere nach verifiziertem Erstlogin zunächst den Admin-Schlüssel mit `cat ~/.ssh/binge-admin.pub | binge_ssh 'umask 077; mkdir -p ~/.ssh; cat >> ~/.ssh/authorized_keys'`. Teste einen zweiten Login mit `ssh -i ~/.ssh/binge-admin -o IdentitiesOnly=yes -o UserKnownHostsFile="$HOME/.ssh/binge-host" -o StrictHostKeyChecking=yes -o PreferredAuthentications=publickey "root@$VPS"`. Lass die Sitzung offen. Führe die nächsten Mac-Befehle im ursprünglichen Terminal aus.

```sh
# Mac, im Projektordner. Es werden nur die aufgelisteten Dateien übertragen.
cd ~/dev/binge_verse_new
binge_ssh 'install -d -m 700 /opt/binge'
COPYFILE_DISABLE=1 tar -C deploy -cf - .env.example Caddyfile compose.yaml setup.sh release.sh backup.sh bingeverse-backup.service bingeverse-backup.timer | binge_ssh 'tar -xf - -C /opt/binge'
binge_ssh 'bash /opt/binge/setup.sh'
```

Das Skript installiert [Docker und Compose](https://docs.docker.com/engine/install/ubuntu/), aktiviert die Ubuntu-Sicherheitsupdates und die Firewall, erzeugt ein Redis-Passwort und installiert die Backup-Einheiten. Nur SSH und Caddy benötigen öffentliche Ports. Docker kann Firewallregeln für veröffentlichte Ports umgehen. Veröffentliche deshalb keine weiteren Containerports. Kontrolliere nach dem Setup einen zweiten Login. Installiere ausstehende Systemupdates und starte bei Bedarf neu.

```sh
# Mac
binge_ssh
```

```sh
# VPS, als root. Nur nach erfolgreichem Login per Schlüssel.
apt-get upgrade
printf '%s\n' 'PasswordAuthentication no' 'KbdInteractiveAuthentication no' 'PermitRootLogin prohibit-password' > /etc/ssh/sshd_config.d/00-binge.conf
sshd -t && systemctl reload ssh
sshd -T | grep -E '^(passwordauthentication|kbdinteractiveauthentication|permitrootlogin) '
ufw status
test ! -f /var/run/reboot-required || echo "Neustart erforderlich"
```

Teste in einem zweiten Mac-Terminal den Zugriff erneut, bevor du die Sitzung schließt. Dazu `VPS` und die beiden Funktionen aus diesem Abschnitt dort erneut setzen. Nach erfolgreicher Prüfung bei Bedarf `reboot` auf dem VPS ausführen. Für die weiteren Mac-Befehle kehrst du mit `exit` ins lokale Terminal zurück.

## 5. Private Datenbank und Serverkonfiguration

1. Erstelle in [MongoDB Atlas](https://www.mongodb.com/docs/atlas/getting-started/) ein eigenes Projekt und einen Free-Cluster, wenn verfügbar in Frankfurt. Für deine Bibliothek ist `binge_portfolio` der Datenbankname. Den Cluster kannst du anders nennen.
2. Erstelle unter **Security → Database & Network Access** einen [Datenbankbenutzer](https://www.mongodb.com/docs/atlas/security-add-mongodb-users/) mit Passwort. Gewähre ihm `readWrite` ausschließlich für `binge_portfolio`. Verwende etwa `binge_app` und ein langes zufälliges Passwort aus einem Passwortmanager. Ein Hex-Passwort vermeidet Sonderzeichen in der URL.
3. Trage in der [IP Access List](https://www.mongodb.com/docs/atlas/security/add-ip-address-to-list/) nur die öffentliche VPS-IPv4 als `/32` ein. Keine globale Freigabe mit `0.0.0.0/0`. Der Datentransfer vom Mac läuft über SSH.
4. Öffne beim Cluster **Connect → Drivers → Node.js**. Kopiere die `mongodb+srv://`-Adresse. Ersetze den Passwortplatzhalter samt Klammern. Sonderzeichen im Passwort müssen URL-kodiert sein. Belasse die von Atlas vorgegebenen Verbindungsoptionen.
5. Öffne vom Mac aus `binge_ssh` und dann auf dem VPS die Konfiguration.

```sh
cd /opt/binge
nano .env
```

| Feld | Eintrag |
| --- | --- |
| `DOMAIN` | Derselbe DNS-Name wie in Schritt 3, ohne https, Pfad oder Slash |
| `MONGODB_URI` | Vollständige Atlas-URL in einfachen Anführungszeichen |
| `MONGODB_DB` | `binge_portfolio` |
| `TMDB_API_KEY` | Dein neuer v3-Key |
| `OMDB_API_KEY` | Dein optionaler OMDb-Key oder leer |
| `OWNER_NAME` | Dein Anzeigename |
| `OWNER_EMAIL` | Deine private Login-Adresse, zugleich das zu sichernde Konto |
| `REDIS_PASSWORD` | Automatisch erzeugten Wert stehen lassen |

Speichere mit Ctrl+O, Enter und verlasse nano mit Ctrl+X. Das Login-Passwort wird erst später verdeckt abgefragt.

```sh
# VPS
chmod 600 .env
docker compose config -q
docker compose pull redis caddy
exit
```

`config -q` sollte ohne Fehler durchlaufen. Die Ausgabe von `docker compose config` ohne `-q` enthält Geheimnisse. Teile sie nicht. Die Anwendung startet erst in Schritt 6.

## 6. GitHub mit dem VPS verbinden und veröffentlichen

```sh
# Mac. Diesen Schlüssel genau einmal und nur mit der Einschränkung hinterlegen.
{ printf 'restrict,command="/opt/binge/release.sh" '; cat ~/.ssh/binge-deploy.pub; } | binge_ssh 'umask 077; mkdir -p /root/.ssh; cat >> /root/.ssh/authorized_keys; chmod 600 /root/.ssh/authorized_keys'
```

Öffne in [GitHub → Settings → Secrets and variables → Actions](https://github.com/TobyTheRoyal/binge_verse_new/settings/secrets/actions) den Reiter **Secrets**. Lege drei [Repository Secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets) an.

| Name | Wert |
| --- | --- |
| `NETCUP_HOST` | VPS-IPv4 ohne `root@` |
| `NETCUP_KNOWN_HOSTS` | Geprüfte Zeile aus `pbcopy < ~/.ssh/binge-host` |
| `NETCUP_SSH_KEY` | Ganzer privater Deploy-Schlüssel samt Anfang und Ende aus `pbcopy < ~/.ssh/binge-deploy` |

Leere anschließend die Zwischenablage mit `pbcopy < /dev/null`. Der private Admin-Schlüssel, die MongoDB-URL, Zugangsdaten der API und der Backup-Schlüssel bleiben außerhalb von GitHub. Der Deploy-Schlüssel ist auf den Image-Empfang beschränkt. Wer neue Images ausliefern kann, kann trotzdem Code mit Zugriff auf Anwendungsdaten ausführen. Begrenze Schreibrechte auf vertrauenswürdige Personen und schütze den Branch und die Workflow-Datei vor ungeprüften Änderungen.

Unter **Variables → New repository variable** legst du [die Variable](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-variables) `NETCUP_DEPLOY_ENABLED` mit dem Wert `true` an. Aktiviere sie erst, wenn die vorherigen Schritte inklusive DNS abgeschlossen sind. Wenn du sie auf `false` setzt, laufen weiter Tests, aber keine neuen Deployments.

```sh
# Mac, im Projektordner. Die erste Veröffentlichung erfolgt durch den Push.
git branch --show-current
git status --short
# Nur auf portfolio_demo und nach Sichtprüfung fortfahren.
git add .dockerignore .gitignore Dockerfile .github/workflows/ci.yml README.md docs/deployment-netcup.md deploy/.env.example deploy/Caddyfile deploy/compose.yaml deploy/setup.sh deploy/release.sh deploy/backup.sh deploy/bingeverse-backup.service deploy/bingeverse-backup.timer package.json package-lock.json scripts/test-integration.ts scripts/deployment-test.yaml scripts/test-deployment.sh server/account.ts server/auth.ts server/http/app.ts server/server.ts server/services/archive.ts server/services/social-match.ts server/tests/archive.integration.test.ts server/tests/portfolio.integration.test.ts src/routes/library.tsx
git diff --cached --stat
git diff --cached --check
git commit -m "Prepare BingeVerse for netcup with private library backups"
git push origin portfolio_demo
```

Prüfe vor dem Commit besonders, dass keine echte `.env`, privaten Schlüssel oder JSON-Exporte enthalten sind. Falls die Änderungen bereits committed sind, genügt der Push. Ist der Stand schon auf GitHub, starte **Actions → Quality Checks → Run workflow → portfolio_demo**, sofern der Workflow auch auf dem Standardbranch liegt. Andernfalls löst ein neuer Commit auf `portfolio_demo` den Start aus.

Unter [Actions](https://github.com/TobyTheRoyal/binge_verse_new/actions) müssen **verify** und **deploy** grün werden. GitHub baut und testet das Linux-Image und sendet es per SSH. Der Server wartet auf MongoDB und Redis. [Caddy](https://caddyserver.com/docs/automatic-https) ruft das öffentliche HTTPS-Zertifikat ab und erneuert es automatisch. Ein grüner Build ersetzt die externe HTTPS-Prüfung nicht.

```sh
# Mac. Bei der Erstausstellung gegebenenfalls nach einer Minute erneut versuchen.
curl -fsS "https://$DOMAIN/ready"
curl -fsS "https://$DOMAIN/api/me"
```

Erwartet werden `{"ready":true}` und eine anonyme Antwort mit `user:null`, `demoEnabled:true` und `registrationEnabled:false`.

## 7. Privates Konto anlegen und Daten übernehmen

```sh
# Mac
binge_ssh
```

```sh
# VPS. Das Passwort steht weder in der Befehlszeile noch in der .env.
cd /opt/binge
read -rsp 'Neues Login-Passwort: ' pass; echo
read -rsp 'Passwort wiederholen: ' check; echo
if [[ "$pass" == "$check" ]]; then
  printf '%s' "$pass" | docker compose exec -T app node dist-server/server/account.js create
else
  echo 'Passwörter stimmen nicht überein.'
fi
unset pass check
exit
```

Wähle mindestens 15 Zeichen und höchstens 72 UTF-8-Bytes und speichere das Passwort im Passwortmanager. Das Konto erhält die normale Benutzerrolle. **Vor der ersten Anmeldung** kannst du jetzt das Archiv aus Schritt 1 einspielen. Beim Start ohne bisherige Daten lässt du den nächsten Befehl aus.

```sh
# Mac, mit ARCHIV aus Schritt 1
binge_ssh 'cd /opt/binge && docker compose exec -T app node dist-server/server/account.js restore' < "$ARCHIV"
```

Vergleiche die gemeldeten Anzahlen mit Schritt 1. Der Import ordnet die Datensätze dem konfigurierten Konto zu. Er verweigert ein befülltes Ziel und schreibt alle Bereiche gemeinsam in einer Transaktion. Bei einem Fehler nichts löschen. Prüfe das ausgewählte Konto, das Format und die Datenbank. Die Dateigrenze für die Wiederherstellung liegt bei 64 MiB.

- Melde dich auf `https://DEIN-HOST/auth` an. Prüfe mehrere Bewertungen, Staffeljahre, Watchlist, Episoden und Notizen. Lade einen neuen Export herunter und vergleiche ihn mit der Sicherung.
- Öffne `https://DEIN-HOST/demo` in einem privaten Browserfenster. Starte die Demo, ändere eine Bewertung und prüfe dein echtes Konto im normalen Fenster. Für einen zweiten Gast verwende einen anderen Browser oder ein separates Profil.
- Prüfe Suche, Bilder, Titelansicht, Match-Erklärung und mobile Navigation mit deiner echten TMDB-Konfiguration. Erst danach gibst du den Link mit `/demo` an Firmen weiter.
- Prüfe vor dem Teilen, welche Anbieter- und Datenschutzhinweise und Nutzungsrechte du für deine konkrete Veröffentlichung brauchst. Berücksichtige insbesondere externe Bilder, Schriften, Trailer, Datenbank und Metadatenanbieter. Das Paket enthält keine individuellen Rechtstexte.

## 8. Tägliche Sicherung außerhalb des VPS

Die Anleitung nutzt ein separates Google-Drive-Konto mit freiem Speicherplatz. Die Mac-Befehle setzen [Homebrew](https://brew.sh/de/) voraus. Die Sicherung enthält nur die private Bibliothek von `OWNER_EMAIL`. Gesichert werden Bewertungen und Staffeln, Watchlist, Film- und Serienfortschritt, Episoden, Listen, Notizen, Rezensionen und Bibliothekseinstellungen. Das Geschmacksprofil berechnet die App neu. Konten, Passwörter, Sitzungen, Schlüssel, Demodaten und redaktionelle Kalendereinträge fehlen bewusst. Sichere die Serverkonfiguration separat im Passwortmanager.

```sh
# Mac, mit installiertem Homebrew
brew install age rclone
umask 077
mkdir -p ~/.config/binge
age-keygen -o ~/.config/binge/private.agekey
age-keygen -y ~/.config/binge/private.agekey > ~/.config/binge/backup.recipient
binge_copy ~/.config/binge/backup.recipient /opt/binge/backup.recipient
rclone --config "$HOME/.config/binge/drive.conf" config
```

Sichere `private.agekey` zusätzlich offline. Bei Verlust kann niemand die [age-Sicherungen](https://github.com/FiloSottile/age) entschlüsseln. Nur der öffentliche Empfängerschlüssel kommt auf den VPS.

Im [rclone-Dialog für Google Drive](https://rclone.org/drive/) erstellst du mit `n` ein Ziel namens `binge`. Wähle als Typ `drive`, lass Client-ID und Secret leer, wähle den eingeschränkten Umfang `drive.file`, keine Service-Account-Datei, keine erweiterten Einstellungen. Autorisiere das Backup-Konto im Mac-Browser. Wähle kein Shared Drive, bestätige mit `y` und beende mit `q`. Verwende die angegebene separate Konfigurationsdatei, damit keine anderen Cloud-Zugänge übertragen werden.

```sh
# Mac
binge_copy ~/.config/binge/drive.conf /root/.config/rclone/binge.conf
binge_ssh
```

```sh
# VPS
chmod 600 /root/.config/rclone/binge.conf
systemctl start bingeverse-backup.service
journalctl -u bingeverse-backup.service -n 15 --no-pager
rclone --config /root/.config/rclone/binge.conf lsf binge:BingeVerse-Backups
```

Erst wenn `Sicherung geprüft` erscheint und die Datei sichtbar ist, aktiviere den Timer.

```sh
# VPS
systemctl enable --now bingeverse-backup.timer
systemctl list-timers bingeverse-backup.timer
exit
```

Die Sicherung startet täglich zwischen 03:15 und 03:20 Uhr Wiener Zeit. Der Server verschlüsselt direkt beim Export, lädt die Datei hoch und vergleicht den erneut heruntergeladenen verschlüsselten Inhalt. Erst danach entfernt er [passende Dateien älter als 35 Tage](https://rclone.org/commands/rclone_delete/) aus diesem Backup-Ordner. Bewahre gelegentlich eine zusätzliche Kopie offline auf. Ein Server mit Zugriff auf das Cloud-Ziel kann dort Dateien löschen. Bei täglichem Intervall können seit der letzten erfolgreichen Sicherung Änderungen verloren gehen.

### Entschlüsselung testen und wiederherstellen

Lade die neueste `.json.age` aus dem Ordner `BingeVerse-Backups` in Google Drive auf den Mac. Setze ihren tatsächlichen Namen ein.

```sh
# Mac. Zeigt nur Format und Anzahl der Datensätze an.
set -o pipefail
SICHERUNG="$HOME/Downloads/bingeverse-20261217T021500Z.json.age"
age -d -i ~/.config/binge/private.agekey "$SICHERUNG" |
  node -e 'let s=""; process.stdin.on("data",b=>s+=b).on("end",()=>{const a=JSON.parse(s);console.log(a.format);for(const [k,v] of Object.entries(a.data))console.log(k,v.length)})'
```

Für eine echte Wiederherstellung benötigst du ein **leeres Zielkonto**. Bei Datenverlust nutze eine neue Datenbank mit den passenden Atlas-Rechten, passe `MONGODB_DB` an, starte `docker compose up -d --wait` in `/opt/binge` und lege das Konto wie in Schritt 7 an. Lass den bisherigen Datenbestand unverändert. Erst nach erfolgreichem Entschlüsselungstest überträgst du das Archiv.

```sh
# Mac, nur für eine tatsächliche Wiederherstellung
age -d -i ~/.config/binge/private.agekey "$SICHERUNG" |
  binge_ssh 'cd /opt/binge && docker compose exec -T app node dist-server/server/account.js restore'
```

Prüfe anschließend die Daten wie in Schritt 7. Starte eine manuelle Sicherung und kontrolliere, ob der Timer aktiv ist. Nach einem reinen VPS-Ausfall mit intakter Atlas-Datenbank installierst du den VPS erneut, aktualisierst DNS, Atlas-IP und SSH-Schlüssel, verwendest dieselbe Datenbank und richtest den Backup-Timer wieder ein. Konto und Daten sind dann schon vorhanden.

## 9. Spätere Änderungen, Wartung und Fehler

- **App aktualisieren** – Ein Push auf `portfolio_demo` startet die Tests. Wenn sie erfolgreich sind und der Commit noch aktuell ist, überträgt GitHub das Image. Beim Neustart kann die Website kurz unterbrochen sein. Die private Datenbank bleibt bestehen. Skripte und Konfiguration unter `deploy/` werden separat wie in Schritt 4 übertragen. Prüfe diese Änderungen vor dem nächsten Push. `setup.sh` lässt eine vorhandene `.env` bestehen.
- **Updates** – [Ubuntu-Sicherheitsupdates](https://documentation.ubuntu.com/server/how-to/software/automatic-updates/) laufen über APT. Kontrolliere monatlich Systemupdates inklusive Docker und erforderliche Neustarts. Aktualisiere Caddy und Redis nach einer Sicherung mit `docker compose pull caddy redis && docker compose up -d --wait`. Bei Änderungen am Caddyfile zusätzlich `docker compose restart caddy` ausführen. Für Node und die App regelmäßig einen frischen Build mit den aktuellen Abhängigkeiten auslösen. Überwache freien Speicher im Atlas-Projekt und auf dem VPS.
- **Verfügbarkeit** – Lass einen externen HTTPS-Monitor `https://DEIN-HOST/ready` auf Status 200 prüfen. Beobachte zusätzlich das Datum der letzten Drive-Datei und das Backup-Journal. Es ist kein Benachrichtigungskonto eingerichtet. `/ready` prüft die Verbindung von MongoDB und Redis, keine externen Metadatenanbieter oder Backups.
- **Fehlersuche** – Bei einem fehlgeschlagenen GitHub-Lauf zuerst den roten Schritt lesen. Bei HTTPS-Problemen A/AAAA, Firewall und Caddy-Logs prüfen. Bei MongoDB-Problemen Atlas-IP, Clusterstatus, Datenbankname, Rechte und Passwort prüfen. Bei einem falschen Host-Fingerabdruck erst mit der SCP-Konsole vergleichen. Gib keine unbereinigten Logs, Zugangsdaten oder Datenexports weiter.

```sh
# VPS
cd /opt/binge
docker compose ps
docker compose logs --tail 60 app caddy redis
docker stats --no-stream
df -h /
systemctl list-timers bingeverse-backup.timer apt-daily-upgrade.timer
journalctl -u bingeverse-backup.service -n 20 --no-pager
```

**Rollback** – Wenn ein neuer Container beim Deployment nicht betriebsbereit wird, versucht das Skript, das vorherige App-Image wieder zu starten. Beim allerersten Start gibt es noch keinen Vorgänger. Bei einem später entdeckten Problem deaktiviere zunächst die GitHub-Variable und führe auf dem VPS `/opt/binge/release.sh rollback` aus. Prüfe danach die externe URL und den Login. Der Wechsel betrifft nur das App-Image. Er macht keine Datenbankänderungen rückgängig. Korrigiere den Fehler im Repository und aktiviere die Variable wieder, bevor du den korrigierten Stand veröffentlichst.
