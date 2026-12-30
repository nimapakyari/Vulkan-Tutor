import { lookup } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";
import { Readable } from "node:stream";

const nonPublic = new BlockList();
for (const [ip, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
]) nonPublic.addSubnet(ip, bits, "ipv4");
for (const [ip, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]]) {
  nonPublic.addSubnet(ip, bits, "ipv6");
}
const publicIPv6 = new BlockList();
publicIPv6.addSubnet("2000::", 3, "ipv6");

export function isPublicAddress(address) {
  const family = isIP(address);
  if (family === 4) return !nonPublic.check(address, "ipv4");
  return family === 6 && publicIPv6.check(address, "ipv6") && !nonPublic.check(address, "ipv6");
}

export function documentURL(input) {
  const url = URL.canParse(input) ? new URL(input) : null;
  if (!url || url.protocol !== "https:" || url.port || url.username || url.password || url.href.length > 700) return;
  const host = url.hostname.replace(/\.$/, "");
  if (!host.includes(".") || isIP(host) || /\.(?:localhost|local|internal|invalid|onion)$/i.test(host)) return;
  return url;
}

export function explicitDocumentURLs(request) {
  const urls = new Set();
  for (const [match] of request.matchAll(/https:\/\/[^\s<>"'\]\x60]+/giu)) {
    let text = match.replace(/[.,;!]+$/u, "");
    while (text.endsWith(")") && text.split(")").length > text.split("(").length) text = text.slice(0, -1);
    const url = documentURL(text);
    if (url) urls.add(url.href);
    if (urls.size === 3) break;
  }
  return [...urls];
}

function publicLookup(host, options, done) {
  // The checked answers are the addresses used by the socket, including any connection retry.
  lookup(host, { all: true }, (error, addresses) => {
    if (error) return done(error);
    if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
      return done(new Error("This reference did not resolve to a public address."));
    }
    if (options.all) return done(null, addresses);
    done(null, addresses[0].address, addresses[0].family);
  });
}

function fetchHop(url, signal) {
  return new Promise((resolve, reject) => {
    const req = request(url, {
      signal, agent: false, lookup: publicLookup,
      headers: { "User-Agent": "Vulkan (learning reference lookup)", Accept: "text/html, text/plain, text/markdown",
        "Accept-Encoding": "identity" },
    }, resolve);
    req.once("error", reject);
    req.end();
  });
}

export async function fetchPublicDocument(value, { signal }) {
  let url = documentURL(value);
  for (let redirects = 0; url && redirects <= 3; redirects++) {
    signal?.throwIfAborted();
    const reply = await fetchHop(url, signal);
    const status = reply.statusCode;
    if ([301, 302, 303, 307, 308].includes(status) && reply.headers.location) {
      reply.destroy();
      url = documentURL(new URL(reply.headers.location, url));
      continue;
    }
    const contentType = reply.headers["content-type"] ?? "";
    if (status !== 200 || !/^(?:text\/(?:html|plain|markdown)|application\/xhtml\+xml)\b/i.test(contentType) ||
        (reply.headers["content-encoding"] && reply.headers["content-encoding"] !== "identity")) {
      reply.destroy();
      return new Response(null, { status: 422 });
    }
    return new Response(Readable.toWeb(reply), { headers: { "content-type": contentType } });
  }
  return new Response(null, { status: 422 });
}
