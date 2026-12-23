# Say It: voice idea catcher

Speak an idea, and it is transcribed and stored in your PostgreSQL database.

## Stack
| Layer | Technology |
|---|---|
| Front end | Plain HTML, CSS, JavaScript (no React, no build step) |
| Voice to text | Browser Web Speech API |
| Back end | Node.js (18+) with Express |
| Database | PostgreSQL, via pg |
| Config | dotenv (.env file) |

Flow: browser mic -> text -> REST API -> PostgreSQL

## Files
    server.js          API, password check, serves the site
    schema.sql         table definition (created automatically on start)
    .env.example       copy to .env and fill in
    public/index.html  page layout
    public/style.css   design
    public/app.js      voice, saving, search, export

## Run on your computer
1. Create a database: `CREATE DATABASE sayit;`
2. `cp .env.example .env` and fill in the values
3. `npm install`
4. `npm start`, then open http://localhost:3000

## Deploy on your domain
Your host must run Node.js. Static-only hosting will not work.

cPanel or similar:
1. Create a PostgreSQL database and user (your host must offer PostgreSQL), and grant the user access.
2. Upload and extract the zip into a folder outside public_html.
3. Open "Setup Node.js App", choose that folder, startup file `server.js`.
4. Create `.env`, run npm install, start the app.

VPS:
1. Extract, create `.env`, run `npm install --omit=dev`
2. `npx pm2 start server.js --name say-it`
3. Point Nginx at port 3000 and add HTTPS (certbot).

HTTPS is required: browsers block the microphone on plain HTTP (localhost is exempt).

## API
All requests need the header `x-app-key: <APP_KEY>`.

| Method | Path | Body |
|---|---|---|
| GET | /api/ideas | |
| POST | /api/ideas | text, project, done |
| PUT | /api/ideas/:id | text, project, done |
| DELETE | /api/ideas/:id | |

## Good to know
- Single user: one shared password, kept in your browser after first entry.
- Voice works in Chrome, Edge and Safari; support varies elsewhere. Some browsers send audio to their own speech service for transcription.
- Text is stored, audio is not.
- Back up with `pg_dump`.
- Opening public/index.html directly gives a preview that saves only in that browser.

## Troubleshooting
- "Database connection failed": check DB_ values in .env
- Mic does nothing: check HTTPS and the site's microphone permission
- "Too many attempts": wait one minute
