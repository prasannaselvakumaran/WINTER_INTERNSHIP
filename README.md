# WINTER_INTERNSHIP
https://drive.google.com/file/d/1zLltYouwcHwO6Y3E1Riad5jSG-V91NSY/view?usp=sharing

## Deploy on Render

Deploy the frontend and API together as a Render **Web Service**:

- **Root Directory:** leave blank (repository root)
- **Build Command:** `npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`

The build command installs the backend and frontend from their lockfiles and
builds the Vite frontend. In production, the backend serves that build and its
API from the same service.

Create a Render PostgreSQL database and set these environment variables on the
Web Service:

- `NODE_ENV` = `production`
- `DATABASE_URL` = the PostgreSQL connection string for the database
- `JWT_SECRET` = a randomly generated secret with at least 32 characters

Run database migrations with `npm run migrate` after setting `DATABASE_URL`
and before using the deployed app. Render provides `PORT` automatically.
