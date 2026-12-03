# Nornavind Streaming frontend

Run `npm install` and `npm run dev` from this directory. The Vite server proxies `/api` requests to the backend at `http://localhost:8000`. Configure the backend's TMDB token to load movie lists; errors are displayed in each row.

The shared Axios client and movie helpers live in `src/services/api.js`. Reusable layout and movie components are in `src/components/`. The home page loads the backend's trending and popular movie endpoints; movie details, search, and authentication routes are not implemented in the frontend yet.

Run `npm run lint`, `npm run build`, and `npx vitest run` to validate changes.
