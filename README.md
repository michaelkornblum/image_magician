# ImageWiz

ImageWiz is a lightweight image editor powered by ImageMagick. Upload an image, preview adjustments, and download the result. Save presets in SQLite to reuse later.

## Quick start (local)

1. Install ImageMagick on your machine.
2. Install dependencies.

```bash
cd server && npm install
cd ../client && npm install
```

3. Start the API.

```bash
cd server && npm run dev
```

4. Start the client.

```bash
cd client && npm run dev
```

Open http://localhost:5173

## Docker

```bash
docker compose up --build
```

Open http://localhost:4000
