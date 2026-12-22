/* POST /api/unlock {password}. Guessing is limited to 5 tries a minute per address. */
import { unlock } from '../../scanner/access.mjs';
export default (req) => unlock(req, process.env.LUMEN_PASSWORD);
export const config = { path: '/api/unlock', method: 'POST', rateLimit: { windowLimit: 5, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
