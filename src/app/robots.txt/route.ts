import { siteBase } from '@/lib/seo';

/**
 * robots.txt, written by hand rather than by Next's helper.
 *
 * The helper only emits the fields it knows about - user agent, allow,
 * disallow, sitemap - and there is one more the shop needs to say:
 * Content-Signal. So the file is built here as text instead.
 *
 * The rules themselves are unchanged from the helper's version: everything
 * is open except the admin and the API, and the sitemap is named.
 */
export const revalidate = 86400;

/**
 * What the shop permits its pages to be used for.
 *
 * Three signals, and they are a statement of terms rather than a lock on the
 * door - a crawler that ignores them is on notice, not blocked:
 *
 *  - search=yes      list these pages in a search index, as now.
 *  - ai-input=yes    quote and cite them when answering somebody's question.
 *                    This is how a shop gets named by an assistant that is
 *                    asked where to buy team uniforms, so refusing it would
 *                    cost the shop the referral it is trying to win.
 *  - ai-train=no     do not keep the photographs and copy as training data.
 *                    The designs are the shop's own work and its stock in
 *                    trade, and nothing is gained by handing them over.
 *
 * Any of the three can be changed; they are a business decision, not a
 * technical one.
 */
const CONTENT_SIGNAL = 'search=yes, ai-input=yes, ai-train=no';

export async function GET() {
  const base = siteBase();

  const body = [
    '# What this site permits. See https://contentsignals.org for the terms below.',
    '# search: list in a search index. ai-input: quote when answering a question.',
    '# ai-train: keep as training data.',
    '',
    'User-Agent: *',
    `Content-Signal: ${CONTENT_SIGNAL}`,
    'Allow: /',
    /*
     * The MCP server is under /api, which is otherwise closed. It is named
     * before the Disallow because an agent that checks this file before
     * connecting would otherwise read the catalogue as off limits and not
     * call the one endpoint built for it.
     */
    'Allow: /api/mcp',
    'Disallow: /admin',
    'Disallow: /api',
    '',
    `Sitemap: ${base}/sitemap.xml`,
    '',
  ].join('\n');

  return new Response(body, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800',
    },
  });
}
