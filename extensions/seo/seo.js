// @ts-check
/**
 * SEO extension
 *
 * Sets the canonical link, description, robots, Open Graph and article tags
 * and one JSON-LD script in the <head> of rendered pages. Active only when the
 * application lists it and settings.extensions.seo holds a baseUrl. Per-page
 * values come from the "seo" object in DATA.json, keyed by route path; config
 * supplies site-wide fallbacks. A tag whose value is missing is left as the
 * template wrote it. Existing tags are replaced, never duplicated. Error pages
 * are left alone.
 */

import { defineExtension } from '../../altair/extensions.js';
import { optionalString, resolveBaseUrl } from '../_shared/config.js';

const TWITTER_CARDS = new Set(['summary', 'summary_large_image']);
const JSON_LD_ID = 'seo-json-ld';

/**
 * isPlainObject : a JSON object, not an array or null
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * dimension : a positive whole number of pixels (a number or a string of digits) as text, else undefined
 * @param {unknown} value
 */
const dimension = (value) => {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && /^[1-9]\d*$/.test(value)) return value;
  return undefined;
};

/**
 * jsonLdItems : the JSON-LD objects in a value (one object or an array of them); anything else gives none
 * @param {unknown} value
 * @returns {Record<string, unknown>[]}
 */
const jsonLdItems = (value) => (Array.isArray(value) ? value : [value]).filter(isPlainObject);

/**
 * jsonLdScript : one script holding the items, each with a schema.org @context unless it names its own;
 * <, >, & and the two JavaScript line separators are escaped so no value can end the script
 * @param {Record<string, unknown>[]} items
 */
export const jsonLdScript = (items) => {
  const withContext = items.map((item) => ({ '@context': 'https://schema.org', ...item }));
  const json = JSON.stringify(withContext.length === 1 ? withContext[0] : withContext)
    .replace(/[<>&\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  return `<script type="application/ld+json" id="${JSON_LD_ID}">${json}</script>`;
};

/**
 * escapeAttribute : escape text for a double-quoted HTML attribute
 * @param {string} value
 */
export const escapeAttribute = (value) => value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

/**
 * attribute : one attribute value from an HTML tag, quoted or not
 * @param {string} tag
 * @param {string} name
 */
const attribute = (tag, name) => {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return match ? match.slice(1).find((value) => value !== undefined) : undefined;
};

/**
 * tagKey : which head tag this is ("canonical", "description", "og:title", ...) or null
 * @param {string} tag
 */
const tagKey = (tag) => {
  if (/^<script\b/i.test(tag)) return attribute(/** @type {string} */ (tag.match(/^<script\b[^>]*>/i)?.[0]), 'id') === JSON_LD_ID ? 'json-ld' : null;
  if (/^<link\b/i.test(tag)) return (attribute(tag, 'rel') ?? '').toLowerCase().split(/\s+/).includes('canonical') ? 'canonical' : null;
  const key = attribute(tag, 'property') ?? attribute(tag, 'name');
  return key ? key.toLowerCase() : null;
};

/**
 * resolveSeo : validate the config block; return the active settings or { inactive: reason }
 * @param {Readonly<Record<string, any>>} config
 */
export const resolveSeo = (config) => {

  if (config.baseUrl === undefined) return { inactive: 'no baseUrl configured' };
  const baseUrl = resolveBaseUrl(config.baseUrl, 'extensions.seo.baseUrl');
  if (config.twitterCard !== undefined && !TWITTER_CARDS.has(config.twitterCard)) {
    throw new Error('extensions.seo.twitterCard must be "summary" or "summary_large_image"');
  }
  for (const key of ['imageWidth', 'imageHeight']) {
    if (config[key] !== undefined && dimension(config[key]) === undefined) {
      throw new Error(`extensions.seo.${key} must be a positive whole number of pixels`);
    }
  }
  for (const key of ['imageAlt', 'imageWidth', 'imageHeight']) {
    if (config[key] !== undefined && config.image === undefined) {
      throw new Error(`extensions.seo.${key} describes extensions.seo.image, which is not set`);
    }
  }
  if (config.jsonLd !== undefined && (jsonLdItems(config.jsonLd).length === 0 || (Array.isArray(config.jsonLd) && jsonLdItems(config.jsonLd).length !== config.jsonLd.length))) {
    throw new Error('extensions.seo.jsonLd must be a JSON-LD object or an array of them');
  }
  return {
    baseUrl,
    siteName: optionalString(config.siteName, 'extensions.seo.siteName'),
    description: optionalString(config.description, 'extensions.seo.description'),
    image: optionalString(config.image, 'extensions.seo.image'),
    imageAlt: optionalString(config.imageAlt, 'extensions.seo.imageAlt'),
    imageWidth: dimension(config.imageWidth),
    imageHeight: dimension(config.imageHeight),
    type: optionalString(config.type, 'extensions.seo.type'),
    twitterCard: config.twitterCard,
    robots: optionalString(config.robots, 'extensions.seo.robots'),
    jsonLd: config.jsonLd === undefined ? [] : jsonLdItems(config.jsonLd)
  };

} // resolveSeo

/**
 * pageValues : the head tag values for one page; tags without a value are omitted
 * @param {{ baseUrl: string, siteName?: string, description?: string, image?: string, imageAlt?: string, imageWidth?: string, imageHeight?: string, type?: string, twitterCard?: string, robots?: string, jsonLd?: Record<string, unknown>[] }} options
 * @param {{ path: string, html: string, entry: unknown }} page
 * @returns {Map<string, string>} tag key → complete tag
 */
export const pageValues = (options, { path, html, entry }) => {

  const own = isPlainObject(entry) ? entry : {};
  const text = (/** @type {string} */ key) => (typeof own[key] === 'string' && own[key] !== '' ? /** @type {string} */ (own[key]) : undefined);
  const absolute = (/** @type {string | undefined} */ value) => (value === undefined ? undefined : new URL(value, options.baseUrl).href);
  // Dates must start with an ISO 8601 date (2026-12-02 or 2026-12-02T09:30:00Z); they are written as given
  const date = (/** @type {string} */ key) => {
    const value = text(key);
    return value !== undefined && /^\d{4}-\d{2}-\d{2}/.test(value) && !Number.isNaN(Date.parse(value)) ? value : undefined;
  };
  // The image's alt text and size come from the same place as the image: the page or the config fallback
  const image = text('image') !== undefined
    ? { url: text('image'), alt: text('imageAlt'), width: dimension(own.imageWidth), height: dimension(own.imageHeight) }
    : { url: options.image, alt: options.imageAlt, width: options.imageWidth, height: options.imageHeight };

  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
  const pageTitle = titleMatch ? titleMatch[1].trim() : '';
  const canonical = absolute(text('canonical') ?? path);
  const description = text('description') ?? options.description;
  const values = /** @type {Array<[string, string | undefined]>} */ ([
    ['description', description],
    ['robots', text('robots') ?? options.robots],
    ['og:title', text('title') ?? (pageTitle || undefined)],
    ['og:description', description],
    ['og:url', canonical],
    ['og:image', absolute(image.url)],
    ['og:image:alt', image.url === undefined ? undefined : image.alt],
    ['og:image:width', image.url === undefined ? undefined : image.width],
    ['og:image:height', image.url === undefined ? undefined : image.height],
    ['og:type', text('type') ?? options.type],
    ['article:published_time', date('published')],
    ['article:modified_time', date('modified')],
    ['og:site_name', options.siteName],
    ['twitter:card', options.twitterCard]
  ]);

  const tags = new Map([['canonical', `<link rel="canonical" href="${escapeAttribute(/** @type {string} */ (canonical))}">`]]);
  for (const [key, value] of values) {
    if (value === undefined) continue;
    // og:title may come from the page's own <title>, which is already HTML text: decode nothing, escape quotes only
    const content = key === 'og:title' && text('title') === undefined ? value.replace(/"/g, '&quot;') : escapeAttribute(value);
    const attributeName = /^(?:og|article):/.test(key) ? 'property' : 'name';
    tags.set(key, `<meta ${attributeName}="${key}" content="${content}">`);
  }
  const jsonLd = [...(options.jsonLd ?? []), ...jsonLdItems(own.jsonLd)];
  if (jsonLd.length > 0) tags.set('json-ld', jsonLdScript(jsonLd));
  return tags;

} // pageValues

/**
 * setHeadTags : replace each existing tag with the same key, remove duplicates,
 * and insert missing tags before </head>; pages without </head> are unchanged
 * @param {string} html
 * @param {Map<string, string>} tags
 */
export const setHeadTags = (html, tags) => {

  const headEnd = html.search(/<\/head\s*>/i);
  if (headEnd === -1) return html;
  const headStart = Math.max(0, html.search(/<head\b[^>]*>/i));
  const placed = new Set();
  // Scripts are matched whole, so a tag inside one is never touched; only the extension's own JSON-LD script is replaced
  const head = html.slice(headStart, headEnd).replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>|<(?:link|meta)\b[^>]*>/gi, (tag) => {
    const key = tagKey(tag);
    if (key === null || !tags.has(key)) return tag;
    if (placed.has(key)) return '';
    placed.add(key);
    return /** @type {string} */ (tags.get(key));
  });
  // New tags take the indentation of the head's first indented line
  const indent = head.match(/\n([ \t]+)</)?.[1] ?? '';
  const missing = [...tags].filter(([key]) => !placed.has(key)).map(([, tag]) => `${indent}${tag}\n`);
  return `${html.slice(0, headStart)}${head}${missing.join('')}${html.slice(headEnd)}`;

} // setHeadTags

export const seo = defineExtension({
  name: 'seo',
  apiVersion: 1,
  configKey: 'seo',
  setup({ config, site, log }) {

    const resolved = resolveSeo(config);
    if ('inactive' in resolved) {
      log(`inactive (${resolved.inactive})`);
      return {};
    }
    log(`active (${resolved.baseUrl})`);

    return {
      // Route-cached: the output depends only on path, content, config and DATA,
      // and a DATA change clears the route cache
      transformHTML: ({ content, path, kind }) => {
        if (kind === 'error') return content;
        const entries = site.data().seo;
        const entry = entries !== null && typeof entries === 'object' && Object.hasOwn(entries, path) ? entries[path] : undefined;
        return setHeadTags(content, pageValues(resolved, { path, html: content, entry }));
      }
    };

  } // setup
});
