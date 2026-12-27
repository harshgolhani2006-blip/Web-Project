# CutStrip — Full Stack Medicine Expiry Tracker

A responsive web app rebuilt from the original CutStrip Flutter feature set.

## Features
- User registration and login (JWT + bcrypt password hashing)
- Private medicine inventory per account
- Add, edit, delete, search and filter medicines
- Expiry status: Expired, Expiring Soon (within 30 days), Safe
- Dashboard totals
- QR code for each medicine record
- Browser OCR helper for expiry text (Tesseract.js); date must be verified manually
- Responsive mobile layout for Android Chrome and desktop

## Requirements
- Node.js 18+
- MongoDB Community running locally, or a MongoDB Atlas connection string

## Run locally (Windows PowerShell)
1. Extract this ZIP and open PowerShell in the `CutStrip-FullStack` folder.
2. Install packages:
   ```powershell
   npm install
   ```
3. Create backend environment file:
   ```powershell
   Copy-Item server/.env.example server/.env
   ```
4. Edit `server/.env` and set a strong `JWT_SECRET`. Set `MONGODB_URI` to your MongoDB connection string.
5. Start both apps:
   ```powershell
   npm run dev
   ```
6. Open `http://localhost:5173`.

Backend health check: `http://localhost:5000/api/health`

## Open it on your Redmi Y3
For a phone on the same Wi-Fi as your PC, start Vite with `npm run dev` (already binds to `0.0.0.0`), find your PC's local IPv4 using `ipconfig`, then open `http://PC-IP:5173` in Chrome. For API access from the phone, create `client/.env` with:
```
VITE_API_URL=http://localhost:5000/api
```
Restart `npm run dev`. Allow Node.js through Windows Firewall on private networks. This local Wi-Fi method works only while the PC and server are running.

## Production deployment
- Create a MongoDB Atlas database and use its connection string as `MONGODB_URI`.
- Deploy `server` to Render (Root Directory `server`, Build `npm install`, Start `npm start`). Set `JWT_SECRET`, `MONGODB_URI`, `CLIENT_ORIGIN`.
- Deploy `client` to Vercel (Root Directory `client`, Build `npm run build`, Output `dist`). Set `VITE_API_URL=https://YOUR-API-HOST/api`.
- Add the Vercel domain to backend `CLIENT_ORIGIN`.

## Important safety note
CutStrip stores and tracks dates entered or extracted by the user. OCR can misread packaging, and this app does not identify medicines or confirm whether a medicine is safe. Always check the expiry date printed on the original packaging and follow a pharmacist's or clinician's advice. Browser notifications are best-effort and depend on browser permission and the app being available; they are not a guaranteed reminder service.
