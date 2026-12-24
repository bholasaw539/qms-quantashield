# Environment Setup Guide (Beginner-Friendly, Windows)

## 1. Current Tool Requirements (Phase 1 MVP)

- **Node.js** (tested on `v26.15.1` — built-in `node:sqlite` is used, so **no Python or C++ Build Tools needed**).
- **npm** (tested on `v11.21.3`).
- On Windows PowerShell, `npm.ps1` may be blocked by execution policy. Simply use **`npm.cmd`** (or Command Prompt `cmd`).

## 2. Optional Environment Variables (`.env.local`)

Copy `.env.example` to `.env.local` only if you want to override defaults:

| Variable | Default | Purpose |
| --- | --- | --- |
| `QMS_TESTNET_RPC_URL` | `https://rpc.testnet.qms.finance` | Verified read-only QMS Testnet RPC (Chain ID `19480`) |
| `QMS_TESTNET_EXPLORER_API_URL` | `https://testnet.qmsscan.io` | Verified QMS Blockscout Explorer API base URL |
| `QUANTASHIELD_DB_PATH` | `data/quantashield.db` | Local SQLite database file (ignored by Git) |
| `QUANTASHIELD_DEFAULT_RETAIN_SOURCE` | `true` | Whether uploaded Solidity source text is saved locally by default |

> Never place private keys, seed phrases, or wallet passwords in `.env.local`.

## 3. Setting Up Git & Connecting GitHub (Optional Checkpoints)

- **Git** is the program installed on your PC that saves backup checkpoints ("commits").
- **GitHub** is the website where you logged in to store copies of those checkpoints online.

### Step A — Install Git on Windows
Open Command Prompt (`cmd`) or PowerShell and run:
```cmd
winget install --id Git.Git -e --source winget
```
*(Or download the installer from https://git-scm.com/download/win and click Next.)*

Close and reopen your terminal, then verify:
```cmd
git --version
```

### Step B — Set Your Name & Email (One Time)
```cmd
git config --global user.name "Your Name"
git config --global user.email "your-email@example.com"
```

### Step C — Create Your First Checkpoint
Inside `d:\projects\QMS QUANTASHIELD`:
```cmd
git init
git add .
git commit -m "Phase 1: QMS QuantaShield Core MVP"
```
*(Our `.gitignore` automatically keeps `node_modules/`, `.next/`, `.env.local`, and your private `data/` SQLite DB out of Git.)*

### Step D — Connect to GitHub (Optional)
1. On GitHub (in your browser), click **New repository**, name it `qms-quantashield`, choose **Private** or **Public**, and **do NOT** add a README/gitignore.
2. Copy the HTTPS repo URL GitHub shows you, then run:
   ```cmd
   git remote add origin https://github.com/<your-username>/qms-quantashield.git
   git branch -M main
   git push -u origin main
   ```
3. A browser sign-in prompt will open via Git Credential Manager to authorize safely (no password typing needed).

## 4. Common Troubleshooting

- **`npm.ps1 cannot be loaded`:** Use `npm.cmd` instead of `npm`.
- **Port 3000 already in use:** Run `npx next dev --port 3001` or close the previous server terminal.
- **Reset local database:** Go to **Settings → Delete All Stored Scans**, or stop the server and delete `data/quantashield.db`.
