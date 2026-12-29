import { siteBase } from '@/lib/seo';

/**
 * The MCP Server Card: how an agent finds the server above without being
 * told where it is.
 *
 * Served at /.well-known/mcp/server-card.json through a rewrite in
 * next.config, because Next will not route a folder whose name starts with
 * a dot.
 *
 * A word on how settled this is: SEP-1649 is a young proposal and the
 * published examples disagree with each other - some put the address in
 * `transport.endpoint`, others in `transport.url`, and the `$schema` link
 * varies. Both spellings are given here, which costs nothing and means a
 * client reading either one finds the server. Worth revisiting once the
 * proposal lands, and nothing breaks in the meantime: the card is a
 * convenience, and the endpoint works whether or not anything reads it.
 */
export const revalidate = 86400;

export async function GET() {
  const base = siteBase();
  const endpoint = `${base}/api/mcp`;

  const card = {
    $schema: 'https://static.modelcontextprotocol.io/schemas/mcp-server-card/v1.json',
    version: '1.0.0',
    // The newest revision the server answers; it accepts the one before it too.
    protocolVersion: '2025-06-18',
    serverInfo: {
      name: 'design-sportswear',
      title: 'Design Sportswear',
      version: '1.0.0',
      description:
        'The catalogue of a custom baseball and softball uniform shop: search designs, read one ' +
        'in full, list collections, and get the shop\u2019s contact details and how an order runs.',
      websiteUrl: base,
    },
    transport: {
      type: 'streamable-http',
      // The same address twice, under both names the drafts use.
      endpoint,
      url: endpoint,
    },
    capabilities: { tools: { listChanged: false } },
    // No key, no account, nothing to configure: the catalogue is public and
    // so is this.
    authentication: { type: 'none' },
    // Everything here reads. Nothing writes, and nothing takes an order.
    readOnly: true,
  };

  return Response.json(card, {
    headers: {
      'cache-control': 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800',
      'access-control-allow-origin': '*',
    },
  });
}
