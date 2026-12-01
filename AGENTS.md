# Repository Guidelines

## Project Structure

- `backend/src/` contains the Express API. `index.js` registers routes, `controllers/` handles requests, `models/` defines Sequelize models for MySQL, and `middleware/` handles authentication and uploads.
- `frontend/src/` contains the React app. `pages/` groups screens by feature, `components/` holds reusable UI, and `api/axios.js` provides the shared API client. Static assets belong in `frontend/public/`.
- `uploads/` and `escuela_de_conductores/` hold runtime files. Keep real student records and uploaded documents out of Git.

## Build and Development

- From the root, run `Copy-Item .env.example .env` in PowerShell for first-time setup. Replace the placeholder database passwords, `JWT_SECRET`, and `ADMIN_PASSWORD`. Keep `DB_PASSWORD` and `MYSQL_PASSWORD` in sync, and keep `.env` local.
- Run `docker compose up --build` from the root to start MySQL, the API on `http://localhost:5000`, and the frontend on `http://localhost:3000` with hot reload.
- For direct development, use Node 18 to match the Docker images and run `npm ci` in each package. In `backend/`, configure `.env` with a reachable MySQL host and set `CORS_ORIGIN=http://localhost:3000`, then run `npm run dev` for Nodemon. In `frontend/`, set `REACT_APP_API_URL=http://localhost:5000/api` before running `npm start`. Run `npm run build` there to write the production bundle to `frontend/build/`.

## Coding Style

Use two-space indentation and single quotes in JavaScript. Follow CommonJS in the backend and ES modules in the frontend. Name React components and Sequelize models in PascalCase. Use lowercase feature names with the `.routes.js` and `.controller.js` suffixes for API modules. Keep user-facing copy in Spanish. The frontend uses Create React App’s ESLint configuration.

## Testing

Place frontend tests beside the relevant source as `*.test.js` or `*.test.jsx`. Run `npm test` in `frontend/` for Jest watch mode or `npm test -- --watchAll=false` for one run. React Testing Library is available. The repository currently has no checked-in tests, backend test script, or coverage threshold. For API changes, check `/api/health` and manually exercise the affected workflow with sample data.

## Commits and Pull Requests

Use short, descriptive commit subjects. Recent history mostly uses Spanish, for example `mejora en subida de documentos`. In pull requests, summarize the change and verification, link any related issue, and include screenshots for visible UI changes. Call out database, environment, or deployment changes and consult `DEPLOY.md` when modifying deployment.
