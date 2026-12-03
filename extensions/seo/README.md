# SEO extension

Sets the search and social-sharing tags in the `<head>` of every rendered
page: the canonical link, the description, the robots tag, Open Graph tags
(the preview shown when a page is shared), article dates, and JSON-LD
structured data.

- Off until you list it in code **and** configure the site's `baseUrl`.
- Site-wide values come from config; per-page values from DATA.json.
- Existing tags in your templates are **replaced**, never duplicated. A tag
  with no value is left as the template wrote it, so nothing changes on a
  page until config or DATA.json gives it a value.
- Requires Altair 4.2.0 or later (extension API 1). No extra npm packages.

## Setup

Turning the extension on takes two steps, plus optional per-page values.
There is nothing to put in `.env`.

### 1. List the extension (`web-app/web-app.js`)

```js
import WebServer from '../altair/altair.js';
import { seo } from '../extensions/seo/seo.js';

class WebApp extends WebServer {
  static extensions = [seo];
  // ...existing overrides...
}
```

Listing it alone changes nothing: without step 2 the extension stays inactive.

### 2. Add site-wide values (`config/default.json` or one environment's file)

```json
{
  "extensions": {
    "seo": {
      "baseUrl": "https://example.com",
      "siteName": "Example",
      "description": "What the site is about, in one or two sentences.",
      "image": "/media/share.jpg",
      "imageAlt": "The Example logo on a blue background",
      "imageWidth": 1200,
      "imageHeight": 630,
      "type": "website",
      "twitterCard": "summary_large_image",
      "robots": "max-image-preview:large",
      "jsonLd": {
        "@type": "Organization",
        "name": "Example",
        "url": "https://example.com",
        "logo": "https://example.com/media/logo.png",
        "sameAs": ["https://www.linkedin.com/company/example"]
      }
    }
  }
}
```

Only `baseUrl` is needed to turn it on. Every page then gets a canonical link
such as `<link rel="canonical" href="https://example.com/about">`. Use the
public address of the production site in every environment, so a copy on
staging still points search engines at the real pages.

### 3. Optional: per-page values (`data/DATA.json`)

Add a `seo` object keyed by page path. Each page can set any of `title`,
`description`, `image`, `imageAlt`, `imageWidth`, `imageHeight`, `type`,
`canonical`, `robots`, `published`, `modified` and `jsonLd`:

```json
{
  "seo": {
    "/": { "description": "Welcome to Example." },
    "/about": {
      "title": "About Example",
      "description": "Who we are and how we work.",
      "image": "/media/team.jpg",
      "imageAlt": "The Example team in the office"
    },
    "/blog/launch": {
      "type": "article",
      "published": "2026-11-30",
      "modified": "2026-12-02",
      "jsonLd": {
        "@type": "BlogPosting",
        "headline": "We launched",
        "datePublished": "2026-11-30",
        "author": { "@type": "Person", "name": "Ada Example" }
      }
    },
    "/thank-you": { "robots": "noindex" }
  }
}
```

- Keys are page paths as visitors see them: `/` for the home page,
  `/blog/post` for `pages/blog/post.html`, no trailing slash.
- Content authors can edit these without a code change. Once Altair picks
  up the DATA.json change (DATA watching, a reload or a restart), the new
  values appear on the next render, also with the route cache on.

Restart the app after changing config.

## Verify

1. With `DEBUG=true`, the log shows `[Extension] seo: active (https://example.com)`.
2. View the source of any page. Its `<head>` has exactly one
   `<link rel="canonical">` with the page's full URL, plus the description
   and `og:` tags that have values.
3. Paste a page URL into a social network's link preview or debugging tool
   (for example the Facebook Sharing Debugger or LinkedIn Post Inspector) to
   see the preview.

## Tags it sets

| Tag | Value, in order of preference |
| --- | --- |
| `<link rel="canonical">` | Page `canonical`, else `baseUrl` + the page path |
| `<meta name="description">` | Page `description`, else config `description` |
| `og:title` | Page `title`, else the page's own `<title>` |
| `og:description` | Same as the description |
| `og:url` | Same as the canonical link |
| `<meta name="robots">` | Page `robots`, else config `robots` |
| `og:image` | Page `image`, else config `image` |
| `og:image:alt`, `og:image:width`, `og:image:height` | `imageAlt`, `imageWidth`, `imageHeight` from the same place as the image: the page's when it sets its own `image`, else config's |
| `og:type` | Page `type`, else config `type` |
| `article:published_time`, `article:modified_time` | Page `published`, `modified` |
| `og:site_name` | Config `siteName` |
| `twitter:card` | Config `twitterCard` |
| `<script type="application/ld+json" id="seo-json-ld">` | Config `jsonLd`, then page `jsonLd`, in one script (see below) |

- A tag with no value is not added, and an existing one is left unchanged.
  For example, without any description the template's own
  `<meta name="description">` stays as it is.
- Relative `image` and `canonical` values are made absolute with `baseUrl`;
  a full URL is used as given.
- Values are HTML-escaped. DATA.json values of the wrong type are ignored:
  text values must be strings, `imageWidth` and `imageHeight` positive whole
  numbers, `jsonLd` an object or an array of objects.
- `published` and `modified` must start with an ISO 8601 date, such as
  `2026-12-02` or `2026-12-02T09:30:00Z`; they are written as given, and
  anything else is ignored. They suit pages whose `type` is `article`.
- Existing tags are found in any attribute order or quoting, and extra copies
  are removed. New tags are added just before `</head>`. Pages without
  `</head>` are left unchanged.
- Error pages (404 and 500) are left unchanged.
- The page's `<title>` element itself is not changed; set it in your template.

## Robots tag

`robots` sets `<meta name="robots">`, which tells search engines how to treat
a page. Common values:

- `noindex`: keep the page out of search results, such as a thank-you or
  confirmation page. The [`sitemap`](../sitemap/README.md) extension then
  leaves it out too. A `noindex` takes effect on the next render, so check
  the page path before saving.
- `max-image-preview:large`: allow large image previews in Google results
  and Discover. A good site-wide value in config.
- `nosnippet`: no text snippet in results or AI-generated summaries.

Separate several values with commas: `"noindex, follow"`. A page's own value
replaces the config value entirely; it is not combined with it.

## Structured data (JSON-LD)

`jsonLd` adds [schema.org](https://schema.org) structured data, which search
engines use for rich results and to understand what the site and each page
are about. The extension does not build it from other values; you write the
objects, and it writes them into one script:

- Config `jsonLd` goes on every page: usually one `Organization` (or `Person`)
  and one `WebSite`, given as an array. To describe the organisation on the
  home page only, put it in the `/` entry in DATA.json instead.
- A page's `jsonLd` is added after the config's: an `Article` or
  `BlogPosting`, `Product`, `Event`, `LocalBusiness` or `BreadcrumbList`.
- Each object gets `"@context": "https://schema.org"` unless it has its own.
  One object is written as is; several are written as an array.
- `<`, `>` and `&` are escaped as `\u003c`, `\u003e` and `\u0026`, so no value
  can end the script early. JSON parsers read them back unchanged.
- Structured data must describe what the page visibly shows. Search engines
  ignore, or penalise, markup that doesn't match the page.

The script carries `id="seo-json-ld"` and is replaced like the other tags.
Other JSON-LD scripts in your templates are left as they are, so if a template
already has one, remove it or give it `id="seo-json-ld"` before setting
`jsonLd`, or the page will describe the same thing twice.

Check the result with Google's Rich Results Test or the Schema Markup
Validator (validator.schema.org).

## Settings

All settings go in `extensions.seo`. Leave out any you don't need; a missing
setting means "do nothing".

| Setting | Type | If absent | Purpose |
| --- | --- | --- | --- |
| `baseUrl` | string | Extension inactive | The site's public origin, such as `https://example.com`. A path, query or malformed URL stops startup. |
| `siteName` | string | No `og:site_name` | The site's name in share previews. |
| `description` | string | Template's description kept | Fallback description for pages without their own. |
| `image` | string | No `og:image` | Fallback share image, a path on the site or a full URL. 1200×630 pixels suits most networks. |
| `imageAlt` | string | No `og:image:alt` | Text describing the fallback image. Needs `image`. |
| `imageWidth`, `imageHeight` | positive whole number | No size tags | The fallback image's size in pixels, so a network can lay out the preview before loading it. Needs `image`. |
| `type` | string | No `og:type` | Fallback Open Graph type, usually `website`. |
| `twitterCard` | string | No `twitter:card` | `summary` or `summary_large_image`. X also reads the `og:` tags. |
| `robots` | string | Template's robots tag kept | Site-wide robots value, such as `max-image-preview:large`. See "Robots tag". |
| `jsonLd` | object or array of objects | No JSON-LD | Structured data for every page. See "Structured data (JSON-LD)". |

## Redirects and canonical URLs

Altair already redirects `/about/` to `/about` and `/home` to `/`, so each
page has one URL. To redirect old or moved URLs, use the
[`redirects`](../redirects/README.md) extension. For the list of pages search
engines should crawl, use [`sitemap`](../sitemap/README.md).

## Turning it off

- **Temporarily:** remove the `seo` block (or its `baseUrl`) from the config
  file and restart. The `seo` object in DATA.json can stay; it is ignored.
- **Permanently:** also remove `seo` from `static extensions` in `web-app.js`.

## Troubleshooting

| Symptom | Cause |
| --- | --- |
| Log says `inactive (no extensions.seo config)` | `NODE_ENV` isn't an environment whose config holds the block. |
| Log says `inactive (no baseUrl configured)` | The block exists but has no `baseUrl`. |
| Startup error naming a setting | The value has the wrong type, `twitterCard` isn't one of the two values, or `imageAlt`, `imageWidth` or `imageHeight` is set without `image`. |
| A per-page value isn't used | The DATA.json key doesn't match the path exactly (`/about`, not `about` or `/about/`), the value has the wrong type, or a date doesn't start with `YYYY-MM-DD`. |
| A page's image has no alt text or size | The page sets its own `image` but not its own `imageAlt` or size; the config values describe the config image only. |
| Two JSON-LD scripts on a page | A template has its own JSON-LD script. Remove it, or give it `id="seo-json-ld"` so the extension replaces it. |
| Old description still shows after editing DATA.json | DATA.json changes are picked up when DATA watching is on (`ENABLE_DATA_WATCH=true`) or after a reload or restart. |
| Tags missing, no log line | `seo` isn't in `static extensions`. |

## Tests

```bash
pnpm test:extensions
```
