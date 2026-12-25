export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const targetUrl = req.query.url || 'https://geil.win/live/play/2727132226';

  try {
    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'VAVOO/2.6',
        'Accept': '*/*',
        'Connection': 'keep-alive'
      },
      redirect: 'follow'
    });

    if (!response.ok) {
      const errorBody = await response.text();
      return res.status(response.status).send(
        `Status: ${response.status} (${response.statusText})\nURL: ${response.url}\nResponse: ${errorBody.slice(0, 300)}`
      );
    }

    const effectiveUrl = response.url;
    const contentType = response.headers.get('content-type') || '';
    const buffer = Buffer.from(await response.arrayBuffer());
    const textPreview = buffer.toString('utf8', 0, 20);

    if (
      contentType.includes('mpegurl') ||
      effectiveUrl.includes('.m3u8') ||
      textPreview.trim().startsWith('#EXTM3U')
    ) {
      const text = buffer.toString('utf8');
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');

      const baseUrl = effectiveUrl.substring(0, effectiveUrl.lastIndexOf('/') + 1);
      const urlObj = new URL(effectiveUrl);
      const parsedHost = `${urlObj.protocol}//${urlObj.host}`;

      const protocol = req.headers['x-forwarded-proto'] || 'https';
      const host = req.headers.host;
      const proxyBase = `${protocol}://${host}/api/proxy?url=`;

      const resolveUrl = (rel) => {
        if (/^https?:\/\//i.test(rel)) return rel;
        if (rel.startsWith('//')) return 'https:' + rel;
        if (rel.startsWith('/')) return parsedHost + rel;
        return baseUrl + rel;
      };

      const lines = text.split('\n');
      const output = lines.map((line) => {
        const trimmed = line.trim();
        if (!trimmed || (trimmed.startsWith('#') && !trimmed.includes('URI="'))) {
          return line;
        }
        if (trimmed.startsWith('#') && trimmed.includes('URI="')) {
          return line.replace(/URI="([^"]+)"/i, (_, uri) => {
            return `URI="${proxyBase}${encodeURIComponent(resolveUrl(uri))}"`;
          });
        }
        return `${proxyBase}${encodeURIComponent(resolveUrl(trimmed))}`;
      });

      return res.status(200).send(output.join('\n'));
    } else {
      res.setHeader('Content-Type', contentType || 'video/mp2t');
      return res.status(200).send(buffer);
    }
  } catch (error) {
    return res.status(502).send("Proxy error: " + error.message);
  }
}
