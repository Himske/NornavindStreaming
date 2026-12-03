---
applyTo: "frontend/**"
---

# Frontend instructions

- Keep frontend changes within `frontend/`; this app uses React 19, JavaScript/JSX, Vite, and ES modules. Follow the existing component and CSS patterns rather than introducing a new framework or TypeScript without a request.
- Use the existing Material UI components and Axios dependency where appropriate. Keep API requests on relative `/api/...` URLs: the Vite development server proxies `/api` to `http://localhost:8000` and removes the prefix before forwarding.
- Coordinate API path or response-shape changes with the FastAPI backend. Handle loading and request errors visibly in the UI; do not silently swallow failures.
- Keep components accessible and responsive, and preserve the existing React Hooks and Fast Refresh lint rules.
- Run frontend commands from `frontend/`: `npm run lint`, `npm run build`, and `npx vitest run` for the Vitest suite. There is currently no `test` script; do not claim tests were run if they were not.
