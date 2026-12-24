// Vercel runs this file whenever the page asks for a summary.
import { createHandler } from '../server/handler.js';

export default { fetch: createHandler() };
