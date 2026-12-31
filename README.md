# Marco

A responsive art storefront built with React, Vite, Tailwind CSS, Express, SQLite, JWT authentication, and server-side validation. The sample catalog features original paintings, art prints, and painting supplies with category photography.

## Install

1. Install Node.js 20 or newer.
2. Run `npm install` in this folder.
3. Start both apps with `npm run dev`.
4. Open `http://localhost:5173`.

The Express API runs at `http://localhost:3001`. SQLite data is stored in `server/data/shop.db` and is created automatically.

For a Vercel frontend deployment, set `VITE_API_URL` to the publicly reachable Express API URL. The included frontend deployment keeps the API local by default.

## Demo admin

- Email: `admin@shopease.local`
- Password: `Admin123!`

## Scripts

- `npm run dev` — run frontend and backend in development
- `npm run build` — build the frontend
- `npm start` — run the backend

The first backend start creates 12 sample art products and the demo admin account. Orders and users are stored in SQLite.
