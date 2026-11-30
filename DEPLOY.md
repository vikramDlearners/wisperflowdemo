# Deploying CareCircle on an Ubuntu server (IP address, no domain)

This guide puts the prototype on one Ubuntu server so people can open it at `http://<server-ip>` or
`https://<server-ip>`. It uses the same Docker setup as local development. Everything runs in
three containers on the one server:

| Container  | What it is                                         | Reachable from outside? |
|------------|----------------------------------------------------|-------------------------|
| `frontend` | nginx. It serves the website and forwards `/api` to the backend | Yes, ports 80 (and 443) |
| `backend`  | The FastAPI server. It runs database migrations on every start | No                      |
| `db`       | PostgreSQL 16. Data lives in the Docker volume `db-data`        | No                      |

Throughout this guide, replace `203.0.113.10` with your server's public IP address.

---

## 0. Read this first: what changes when you use an IP address

**Browsers turn some features off on plain `http://`.** The microphone, the camera and copying to
the clipboard work only on `https://` or `localhost`. On `http://203.0.113.10`:

- The parent's voice chat can't record. The microphone button doesn't work.
- Video calls can't start.
- The "Copy link" buttons for invites, task links and medical-file share links do nothing.

Everything else works. If you need these features, follow **Option B (HTTPS with a self-signed
certificate)** in step 5. Visitors see a "Your connection is not private" warning once and must
click through it. After that, the microphone, camera and copy buttons work.

**Anyone who can reach the server can log in.** The login code is always `123456`. It is set in
`create_otp` in `backend/app/services/auth.py`, and the `DEV_FIXED_OTP` setting doesn't change it.
Anyone who opens the site can sign up, or log in as any email they can guess. That is fine for a
prototype with made-up data. **Do not put real people's health data on it.** To keep strangers
out, limit who can reach the server in your cloud provider's firewall (step 9).

---

## 1. What you need

- **A server running Ubuntu 22.04 or 24.04**, with a public IP address.
  - Minimum: 2 vCPU, **4 GB RAM** and 20 GB of disk.
  - With 2 GB RAM, the frontend build can run out of memory. Add swap (step 2.3) if your server
    has less than 4 GB.
- **SSH access** with a user that can run `sudo`.
- **Your cloud provider's firewall** (AWS Security Group, DigitalOcean Cloud Firewall and so on)
  must allow inbound TCP **22** (SSH), **80** (HTTP) and, for Option B, **443** (HTTPS).
- **Access to the GitHub repository** `vikramDlearners/wisperflowdemo`. If it is private, you
  need a GitHub personal access token with read access, or a deploy key (step 3).
- **Optional:** a Gemini API key for AI answers and an ElevenLabs API key for the parent's voice.
  Without them, the app still runs, and those features say they are not set up.

---

## 2. Prepare the server

Connect to the server:

```bash
ssh <your-user>@203.0.113.10
```

### 2.1 Update the system

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl openssl ca-certificates
```

### 2.2 Install Docker and Docker Compose

Use Docker's official repository. Ubuntu's own `docker.io` package ships an older Compose that
doesn't understand the `!override` tag used in step 5.

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

Let your user run Docker without `sudo`, then log out and back in so it takes effect:

```bash
sudo usermod -aG docker $USER
exit
```

```bash
ssh <your-user>@203.0.113.10
docker version
docker compose version
```

`docker compose version` must be **2.24.4 or newer**.

### 2.3 Add swap (only if the server has less than 4 GB RAM)

```bash
sudo fallocate -l 4G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

---

## 3. Get the code

```bash
sudo mkdir -p /opt/carecircle
sudo chown $USER:$USER /opt/carecircle
git clone https://github.com/vikramDlearners/wisperflowdemo.git /opt/carecircle
cd /opt/carecircle
```

If the repository is private, Git asks for a username and password. Enter your GitHub username,
and paste a **personal access token** as the password. Your GitHub password won't work here.

From here on, run every command from `/opt/carecircle`.

---

## 4. Create the settings file

Docker Compose reads `/opt/carecircle/.env`. Git ignores this file, so it never gets committed.

```bash
cp .env.example .env
nano .env
```

Make it look like this:

```dotenv
# The server's public IP address (no http://, no trailing slash).
PUBLIC_HOST=203.0.113.10

# Use http for Option A, https for Option B (step 5).
PUBLIC_SCHEME=http

# Signs login sessions and links. Generate one with:  openssl rand -hex 32
SECRET_KEY=paste-the-64-character-value-here

# Has no effect today: the login code is always 123456 (see step 0).
DEV_FIXED_OTP=123456

# Optional. Leave empty to turn these features off.
GEMINI_API_KEY=
ELEVENLABS_API_KEY=
```

Generate the secret and paste it in:

```bash
openssl rand -hex 32
```

Make the file readable only by you:

```bash
chmod 600 .env
```

> If you change `SECRET_KEY` later, everyone is logged out and old task links stop working.

---

## 5. Set up how the site is served

`docker-compose.yml` is written for a laptop. It serves the site on port 3000, and its links point
at `http://localhost:3000`. To change this on the server without editing tracked files, create
`docker-compose.override.yml`. Docker Compose loads it automatically, next to
`docker-compose.yml`.

Pick **one** option.

### Option A: plain HTTP on port 80 (simplest)

The site is at `http://203.0.113.10`. The microphone, camera and copy buttons don't work (see step 0).

```bash
cat > docker-compose.override.yml <<'EOF'
# Server-only settings. Loaded automatically by `docker compose`.
services:
  db:
    restart: unless-stopped

  backend:
    restart: unless-stopped
    environment:
      LOGIN_LINK_BASE_URL: ${PUBLIC_SCHEME}://${PUBLIC_HOST}/auth/verify
      PARENT_INVITE_BASE_URL: ${PUBLIC_SCHEME}://${PUBLIC_HOST}/parent/accept-invite

  frontend:
    restart: unless-stopped
    # Replace the laptop's 3000:80 with port 80, so the site is at http://<ip>.
    ports: !override
      - "80:80"
EOF
```

Keep `PUBLIC_SCHEME=http` in `.env`. Go on to step 6.

### Option B: HTTPS with a self-signed certificate (recommended)

The site is at `https://203.0.113.10`, and `http://` redirects there. All features work. Each
visitor sees a certificate warning once, until they accept it (step 7).

**B.1** Create the certificate. It's valid for 2 years, and it's issued for the IP address itself:

```bash
mkdir -p deploy/certs
IP=$(grep '^PUBLIC_HOST=' .env | cut -d= -f2)
openssl req -x509 -nodes -newkey rsa:2048 -days 730 \
  -keyout deploy/certs/server.key -out deploy/certs/server.crt \
  -subj "/CN=$IP" -addext "subjectAltName=IP:$IP"
chmod 600 deploy/certs/server.key
```

**B.2** Create the nginx configuration. It is the same as `frontend/nginx.conf`, plus HTTPS:

```bash
cat > deploy/nginx-https.conf <<'EOF'
# http:// sends everyone to https://
server {
    listen 80;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    ssl_certificate     /etc/nginx/certs/server.crt;
    ssl_certificate_key /etc/nginx/certs/server.key;
    ssl_protocols TLSv1.2 TLSv1.3;

    root /usr/share/nginx/html;
    index index.html;

    # Photos, prescriptions and voice clips are uploaded through /api.
    client_max_body_size 25m;

    location /api/ {
        proxy_pass http://backend:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_read_timeout 120s;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
EOF
```

**B.3** Create the override file:

```bash
cat > docker-compose.override.yml <<'EOF'
# Server-only settings. Loaded automatically by `docker compose`.
services:
  db:
    restart: unless-stopped

  backend:
    restart: unless-stopped
    environment:
      LOGIN_LINK_BASE_URL: ${PUBLIC_SCHEME}://${PUBLIC_HOST}/auth/verify
      PARENT_INVITE_BASE_URL: ${PUBLIC_SCHEME}://${PUBLIC_HOST}/parent/accept-invite

  frontend:
    restart: unless-stopped
    ports: !override
      - "80:80"
      - "443:443"
    volumes:
      - ./deploy/nginx-https.conf:/etc/nginx/conf.d/default.conf:ro
      - ./deploy/certs:/etc/nginx/certs:ro
EOF
```

**B.4** Set `PUBLIC_SCHEME=https` in `.env`.

### Check the result

Either option. This prints the final configuration, or an error if something is wrong:

```bash
docker compose config | grep -E 'published|LOGIN_LINK|PARENT_INVITE'
```

You should see port 80 (and 443 for Option B), and links that start with your IP address. Port 3000
should not be listed.

---

## 6. Build and start

```bash
docker compose up -d --build
```

The first build takes 5 to 10 minutes. On later starts, the backend applies database migrations
(`alembic upgrade head`) before it starts the API, so the schema is always current.

Check that all three containers are up:

```bash
docker compose ps
```

All three should show `Up`, and `db` should also show `(healthy)`. Watch the backend start:

```bash
docker compose logs -f backend
```

Wait for `Application startup complete.`, then press `Ctrl+C`. This stops following the log. The
app keeps running.

### Load the sample data (optional)

This creates a demo caregiver, a family, a parent, medicines, and 8 weeks of appointments, tasks,
notes and readings. All of it is made up. It is safe to run again, because it does nothing the
second time.

```bash
docker compose exec backend python -m app.seed
```

The demo login is `demo.caregiver@example.com`, with the code `123456`.

#### Or load it from the SQL files

`deploy/sql/` holds the same data as plain SQL, for when you would rather use `psql`:

- `01_schema.sql` creates every table, the same as `alembic upgrade head`.
- `02_sample_data.sql` inserts the sample rows. Its dates are fixed to the day it was made, so
  the seed command above gives fresher data. It skips rows that are already there.

With Docker the backend already creates the tables when it starts, so load only the data:

```bash
docker compose exec -T db psql -U carecircle -d carecircle -v ON_ERROR_STOP=1 < deploy/sql/02_sample_data.sql
```

On a Postgres server without Docker, run both files in order on an empty database:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f deploy/sql/01_schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f deploy/sql/02_sample_data.sql
```

To make fresh files after the code changes, run `alembic upgrade head --sql` for the schema, and
`pg_dump --data-only --column-inserts --on-conflict-do-nothing` on a newly seeded database for
the data.

---

## 7. Check that it works

**From the server:**

```bash
# Option A
curl -s -o /dev/null -w "%{http_code}\n" http://localhost/
curl -s http://localhost/api/auth/me
# Option B (-k accepts the self-signed certificate)
curl -sk -o /dev/null -w "%{http_code}\n" https://localhost/
curl -sk https://localhost/api/auth/me
```

The first command of each pair prints `200`. The second prints `{"detail":"Sign in required"}`.
That error is what you want, because it means nginx reached the backend.

**From your own computer or phone:**

1. Open `http://203.0.113.10` (Option A) or `https://203.0.113.10` (Option B).
2. For Option B, the browser warns that the connection is not private, because it doesn't know the
   certificate.
   - **Chrome and Edge:** click **Advanced**, then **Proceed to 203.0.113.10 (unsafe)**.
   - **Firefox:** click **Advanced**, then **Accept the Risk and Continue**.
   - **Safari and iPhone:** tap **Show Details**, then **visit this website**.

   The browser remembers this choice. Tell your testers to expect the warning.
3. Log in with `demo.caregiver@example.com` and the code `123456`. You can also sign up with any
   `@example.com` email.
4. For Option B, open the parent chat and tap the microphone. The browser should ask for permission
   to use it.

---

## 8. Day-to-day operations

### Deploy a new version

```bash
cd /opt/carecircle
git pull
docker compose up -d --build
docker image prune -f
```

`git pull` doesn't touch `.env`, `docker-compose.override.yml` or `deploy/`, because Git doesn't
track them. Migrations run automatically when the backend restarts.

### See logs

```bash
docker compose logs --tail 100 backend
docker compose logs --tail 100 frontend
```

The emails and SMS the app would send are not sent. They are written to the backend log as
`MOCK EMAIL`, `MOCK SMS` and so on, because no mail server is configured.

### Restart, stop, start

```bash
docker compose restart backend
docker compose stop
docker compose start
```

Because of `restart: unless-stopped`, the containers come back by themselves after a server reboot.

### Back up the database

```bash
mkdir -p ~/backups
docker compose exec -T db pg_dump -U carecircle -d carecircle | gzip > ~/backups/carecircle-$(date +%F).sql.gz
ls -lh ~/backups
```

To make a backup every night at 02:00, run `crontab -e` and add this line:

```cron
0 2 * * * cd /opt/carecircle && docker compose exec -T db pg_dump -U carecircle -d carecircle | gzip > $HOME/backups/carecircle-$(date +\%F).sql.gz
```

### Restore a backup

This **replaces all current data**.

```bash
docker compose stop backend
docker compose exec -T db psql -U carecircle -d postgres -c "DROP DATABASE carecircle WITH (FORCE);" -c "CREATE DATABASE carecircle OWNER carecircle;"
gunzip -c ~/backups/carecircle-2026-11-30.sql.gz | docker compose exec -T db psql -U carecircle -d carecircle
docker compose start backend
```

### Start again with an empty database

This **deletes all data** for good.

```bash
docker compose down -v
docker compose up -d --build
```

---

## 9. Security for a public prototype

- **Limit who can reach the site.** Login is open to anyone (step 0), so this is the most useful
  step. In your cloud provider's firewall, allow ports 80 and 443 only from your testers' IP
  addresses, and port 22 only from yours.
- **Don't rely on `ufw` for Docker ports.** Docker writes its own firewall rules. A port listed under
  `ports:` is open to the internet **even if `ufw` blocks it**. Use the cloud firewall instead. You
  can still use `ufw` to protect SSH:

  ```bash
  sudo ufw allow OpenSSH
  sudo ufw enable
  ```

- **The database and backend are not exposed.** Only `frontend` publishes ports. PostgreSQL uses
  the password `carecircle`, which is only reachable inside Docker's private network. Don't add
  `ports:` to `db` or `backend`.
- **Keep secrets on the server only.** `.env` and `deploy/certs/server.key` must never be
  committed or shared. Git already ignores `.env`. `deploy/` is untracked, so don't `git add` it.
- **Use made-up data only.** Anyone who guesses an email address can log in.
- **Keep the server updated.** Run `sudo apt update && sudo apt upgrade -y` from time to time, then
  `docker compose up -d --build`.

---

## 10. Troubleshooting

| What you see | Likely cause | Fix |
|---|---|---|
| The browser can't connect at all | The cloud firewall blocks port 80/443, or the containers are down | Check the cloud firewall. Run `docker compose ps` |
| `docker compose config` says `!override` is unknown | Compose is older than 2.24.4 | Install Docker from Docker's repository (step 2.2) |
| The build stops with `Killed` or exit code 137 during `npm ci` / `npm run build` | Not enough memory | Add swap (step 2.3), then run `docker compose up -d --build` again |
| `Bind for 0.0.0.0:80 failed: port is already allocated` | Another web server (often Apache or a system nginx) uses port 80 | `sudo systemctl disable --now apache2 nginx`, then start again |
| The site loads, but every action fails with `502 Bad Gateway` | The backend is not running or still starting | `docker compose logs backend`. Look for a migration or Python error |
| A blank page after an update | The browser cached the old files | Reload with `Ctrl+Shift+R` |
| The microphone or video call does nothing | The site is on `http://` | Use Option B (HTTPS) |
| "Copy link" does nothing | Same: clipboard access needs `https://` | Use Option B, or select and copy the link by hand |
| Invite links point to `localhost` | `PUBLIC_HOST` is missing in `.env`, or the override file wasn't loaded | Check step 5's `docker compose config` output, then `docker compose up -d` |
| AI answers say "not set up" | `GEMINI_API_KEY` is empty | Add the key to `.env`, then `docker compose up -d backend` |
| The certificate expired (after 2 years) | The self-signed certificate is valid for 730 days | Repeat step B.1, then `docker compose restart frontend` |
| The IP address changed | Links and the certificate still name the old IP | Update `PUBLIC_HOST` in `.env`. For Option B, repeat B.1. Then `docker compose up -d` |

---

## 11. Moving to a domain later

When you have a domain name:

1. Point an `A` record at the server's IP address.
2. Set `PUBLIC_HOST=your.domain` and `PUBLIC_SCHEME=https` in `.env`.
3. Replace the self-signed certificate with a free Let's Encrypt one, for example with `certbot`.
   Put it in `deploy/certs/` under the same file names.

The browser warning goes away, and nothing else changes.

---

## Files on the server that are not in Git

| File | Made in | Holds |
|---|---|---|
| `/opt/carecircle/.env` | Step 4 | IP address, secret key, API keys |
| `/opt/carecircle/docker-compose.override.yml` | Step 5 | Port 80/443, restart policy, links |
| `/opt/carecircle/deploy/nginx-https.conf` | Step 5, Option B | nginx with HTTPS |
| `/opt/carecircle/deploy/certs/server.{crt,key}` | Step 5, Option B | Self-signed certificate and its private key |

Back these up along with the database. They are what make this server different from a fresh clone.
