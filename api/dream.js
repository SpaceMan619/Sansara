/* Vercel serverless function: POST /api/dream { prompt } -> { spec }.
   Needs ANTHROPIC_API_KEY in the project's environment variables. */
import { handleDream } from '../server/dream.js';

export default async function handler(req, res){
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const result = await handleDream({
    method: req.method,
    body: req.body,
    ip: forwarded || req.socket?.remoteAddress || 'unknown',
    origin: req.headers.origin || '',
  });
  for (const [k, v] of Object.entries(result.headers)) res.setHeader(k, v);
  res.statusCode = result.status;
  res.end(result.json === null ? '' : JSON.stringify(result.json));
}
