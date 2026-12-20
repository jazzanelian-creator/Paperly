# Deploying Paperly

Paperly needs:

1. **Node.js ≥ 22.13** (the `Dockerfile` uses Node 24).
2. A **persistent disk/volume** mounted where `DATA_DIR` points (`/data` in the Docker image). The SQLite file `paperly.db` and the uploaded images live there. Without it, every redeploy would reset the database.
3. **HTTPS**, which all the platforms below provide automatically.

On the first start, the server creates the tables and the demo data by itself.

## Environment variables

| Variable | Value on the server |
| --- | --- |
| `NODE_ENV` | `production` (Secure cookies, trust proxy, HTTPS upgrade) |
| `DATA_DIR` | `/data` (already set in the Dockerfile) |
| `PORT` | usually set by the platform; default 3000 |
| `ADMIN_PASSWORD` | **required for the public site**: a strong administrator password, set only in the platform dashboard (never in Git). It is used once, when the database is first created on the volume. Without it, the local demo default would be used. |
| `CUSTOMER_PASSWORD` | optional: password of the demo customer account (default `Customer123!`, which is documented publicly) |

Never commit a real `.env` file. Set the values in the platform's dashboard.

---

## Step 0 — Push the code to GitHub

```bash
git remote add origin https://github.com/jazzanelian-creator/Paperly.git
git push -u origin main
```

Make the repository public, or add the professor as a collaborator.

## Option A — Railway (Docker + volume)

1. Sign in at https://railway.com with GitHub → **New Project** → **Deploy from GitHub repo** → choose `paperly`. Railway detects the `Dockerfile`.
2. Service → **Variables**: add `NODE_ENV=production` and `ADMIN_PASSWORD=<your strong password>` (typed only in Railway, never committed). Do this **before** the volume is attached and the app is redeployed, because the password is only used when the database is first created.
3. Service → **Settings → Volumes** (or right-click the service → *Attach volume*): mount path **`/data`**.
4. Service → **Settings → Networking → Generate Domain**. You get `https://<name>.up.railway.app`.
5. Optionally set the health check path to `/api/health`.

## Option B — Render (Blueprint, `render.yaml`)

1. Sign in at https://render.com with GitHub → **New → Blueprint** → select the repository. Render reads `render.yaml` (Docker web service + 1 GB disk mounted at `/data`).
2. Enter values for `ADMIN_PASSWORD` / `CUSTOMER_PASSWORD` when asked (or keep the documented demo values).
3. Deploy. The URL is `https://paperly-<id>.onrender.com`.

Note: on Render, persistent disks are only available on paid instance types. A free instance would lose the database on every restart.

## Option C — Any VPS or other Docker host

```bash
docker build -t paperly .
docker run -d -p 3000:3000 -e NODE_ENV=production -v paperly-data:/data --name paperly paperly
```

Put an HTTPS reverse proxy (e.g. Caddy or Nginx with Let's Encrypt) in front of port 3000.

---

## After deployment — verification checklist

- [ ] `https://<your-url>/api/health` returns `{"status":"ok"}`
- [ ] The homepage loads over **HTTPS** (padlock icon) and the products are visible
- [ ] Log in as the customer, place an order, then **redeploy/restart** the service: the order is still there (persistent disk works)
- [ ] `/admin` works for `admin@paperly.test` and returns 403 for the customer
- [ ] `/api-docs` loads
- [ ] Add the URL and the platform name to `README.md` (sections at the top and §5)

## Resetting the online database

Delete `paperly.db` from the volume (or the whole volume) and restart. The demo data is created again on start.

Pricing and free-tier rules of these platforms change often. Check the platform's current pricing page before choosing.
