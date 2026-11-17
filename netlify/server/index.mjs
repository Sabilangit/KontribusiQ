// Netlify Server entrypoint: the Express app handles every /api request.
// Pages and assets are served as static files from the `public` folder.
import app from "../../app.js";

export const config = {
  path: "/api/*",
};

export default app;
