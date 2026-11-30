# MedGuard Cloud Deployment & Production Guide

This guide details the steps required to deploy the complete MedGuard stack (PostgreSQL Database, Node.js Express 5 API, and React Vite Frontend) on 100% free-tier cloud infrastructure.

```mermaid
flowchart LR
    Vercel["Frontend UI (Vercel)<br/>https://medguard-caregiver.vercel.app"] 
    -->|HTTPS API Calls| Render["Backend API (Render.com)<br/>https://medguard-api-8cz1.onrender.com"]
    Render -->|IPv4 Supavisor Pooler :5432| Supabase["Database (Supabase PostgreSQL)<br/>aws-0-ap-south-1.pooler.supabase.com"]
```

---

## 1. Database Tier: Supabase PostgreSQL

MedGuard utilizes PostgreSQL 15+ with Row-Level Security (RLS).

### Important: IPv4 Connection Pooler Requirement
Cloud platforms such as Render operate over IPv4 on their free tier. Supabase's direct database hostname (`db.[project-ref].supabase.co`) resolves only to IPv6, which causes a network failure:
```text
connect ENETUNREACH 2a05:d018:...:5432
```
To prevent this, **always use the Supabase Connection Pooler** (Supavisor) on port `5432` (Session mode) or `6543` (Transaction mode).

#### How to obtain your connection pooler URL:
1. Log in to [Supabase Dashboard](https://supabase.com/dashboard).
2. Click **Connect** in the top navigation bar.
3. Select the **URI** tab & set mode to **Session** (Port 5432).
4. The connection string format is:
   ```text
   postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres
   ```

---

## 2. Backend API Tier: Render.com

### Step-by-Step Setup:
1. Sign up / Log in to [Render.com](https://render.com).
2. Click **New +** &rarr; select **Web Service**.
3. Connect your repository: `MedGuard-Drug-Interaction-Polypharmacy-Safety-Checker`.
4. Configure service settings:
   - **Name**: `medguard-api`
   - **Environment**: `Node`
   - **Region**: Choose the region closest to your Supabase DB (e.g. Frankfurt or Singapore).
   - **Branch**: `main`
   - **Root Directory**: Leave blank (root `.`)
   - **Build Command**: `npm install`
   - **Start Command**: `node server/server.js`
   - **Instance Type**: **Free**

### Environment Variables on Render:

| Key | Recommended Value | Note |
|---|---|---|
| `NODE_ENV` | `production` | Enforces production security checks |
| `DATABASE_URL` | `postgresql://postgres.[REF]:[PASS]@aws-0-[REGION].pooler.supabase.com:5432/postgres` | Supabase IPv4 Pooler URL |
| `JWT_ACCESS_SECRET` | *(32+ random characters)* | Signs 15-minute access tokens |
| `JWT_REFRESH_SECRET` | *(32+ random characters)* | Signs rotated 7-day refresh tokens |
| `CORS_ORIGIN` | `*` *(or your Vercel URL)* | Backend automatically permits `*.vercel.app` |

### Verifying Backend Health:
Once deployed, open your browser to:
```text
https://<your-render-subdomain>.onrender.com/api/health
```
It should return:
```json
{"status":"ok","service":"medguard-api"}
```

---

## 3. Frontend Client Tier: Vercel

### Step-by-Step Setup:
1. Sign up / Log in to [Vercel](https://vercel.com) using GitHub.
2. Click **Add New...** &rarr; select **Project**.
3. Import `MedGuard-Drug-Interaction-Polypharmacy-Safety-Checker`.
4. Configure the project:
   - **Project Name**: `medguard-caregiver` (or any unique name)
   - **Framework Preset**: `Vite`
   - **Root Directory**: Click **Edit** &rarr; select the **`client`** folder &rarr; click **Continue**.
   - **Build and Output Settings**: Leave all defaults untouched (`npm run build` and `dist`).

### Environment Variables on Vercel:

| Key | Value |
|---|---|
| `VITE_API_BASE` | `https://<YOUR-RENDER-BACKEND-URL>.onrender.com/api` |

*(Example: `https://medguard-api-8cz1.onrender.com/api`)*

5. Click **Deploy**. Vercel will build the frontend and provide your live URL in ~45 seconds.

---

## 4. Single-Page Application (SPA) Routing Note

In Vite/React Single Page Applications, navigating directly or refreshing URLs like `/patients/1` or `/schedule` can cause HTTP 404 errors on static hosts.

MedGuard handles this automatically out-of-the-box:
- **For Vercel**: [`client/vercel.json`](file:///d:/MedGaurd/client/vercel.json) rewrites all routes `/(.*)` to `/index.html`.
- **For Netlify / Render Static**: [`client/public/_redirects`](file:///d:/MedGaurd/client/public/_redirects) maps `/*` to `/index.html 200`.

---

## 5. Troubleshooting Common Production Issues

### Issue 1: `getaddrinfo ENOTFOUND db.xxxx.supabase.co`
- **Cause**: The Supabase free-tier project is paused due to inactivity.
- **Solution**: Open the Supabase dashboard and click **Restore Project**.

### Issue 2: `connect ENETUNREACH 2a05:d018:...:5432`
- **Cause**: Render free tier does not support IPv6 routing.
- **Solution**: Switch `DATABASE_URL` from direct `db.xxxx.supabase.co` to the Supabase connection pooler domain `aws-0-[region].pooler.supabase.com`.

### Issue 3: `Cannot GET /`
- **Cause**: Opening the bare root URL of the Express API backend.
- **Solution**: The backend serves API endpoints. Visit `/api/health` to test API status, or visit the Vercel frontend URL for the visual app interface.
