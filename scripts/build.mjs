import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ARTICLE_EDITS, GLOSSARY_EDITS, PAGE_EDITS } from "../source/editorial-edits.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = path.join(ROOT, "source", "wordpress");
const OUTPUT = path.join(ROOT, "_site");
const MEDIA_SOURCE = path.join(ROOT, "src", "media");
const SITE_URL = process.env.SITE_URL || "https://rivka.me";
const WORDPRESS_URL = "https://rivka.me";
const STYLES_CSS = minifyCss(fs.readFileSync(path.join(ROOT, "src", "static", "styles.css"), "utf8"));
const SCRIPT_HREF = `/assets/site.js?${Math.trunc(fs.statSync(path.join(ROOT, "src", "static", "site.js")).mtimeMs)}`;

const readJson = (name) => JSON.parse(fs.readFileSync(path.join(SOURCE, name), "utf8"));
import { posts } from "./posts.mjs";
const generalPosts = [...posts, ...readJson("posts.json")];
const stsPosts = readJson("sts-posts.json");
const pages = readJson("pages.json");
const categories = readJson("categories.json");
const glossary = fs.existsSync(path.join(SOURCE, "glossary.json")) ? readJson("glossary.json") : [];

const uniquePosts = new Map();
for (const post of [...generalPosts, ...stsPosts]) uniquePosts.set(post.id, post);
const allPosts = [...uniquePosts.values()].sort((a, b) => new Date(b.date_gmt || b.date) - new Date(a.date_gmt || a.date));
const categoryById = new Map(categories.map((category) => [category.id, category]));
const articleEditsBySlug = new Map(ARTICLE_EDITS.map((entry) => [entry.slug, entry]));
for (const post of posts) articleEditsBySlug.set(post.slug, post);
const pageEditsBySlug = new Map(PAGE_EDITS.map((entry) => [entry.slug, entry.replacements]));
const articleSlugs = new Set(allPosts.map((post) => post.slug));
const missingEditorialReviews = allPosts.filter((post) => !articleEditsBySlug.has(post.slug));
const orphanedEditorialReviews = ARTICLE_EDITS.filter((entry) => !articleSlugs.has(entry.slug));
if (missingEditorialReviews.length || orphanedEditorialReviews.length) {
  throw new Error(`Editorial review index is out of sync. Missing: ${missingEditorialReviews.map((post) => post.slug).join(", ") || "none"}. Orphaned: ${orphanedEditorialReviews.map((entry) => entry.slug).join(", ") || "none"}.`);
}

const CATEGORY_LABELS = new Map([[1, "Other"]]);
const GA_MEASUREMENT_ID = "G-PVX09PD3ZZ";
const GA_HEAD = `
  <script async fetchpriority="low" src="https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}"></script>
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag("js",new Date());gtag("config","${GA_MEASUREMENT_ID}");</script>`;
const MATH_HEAD = `
  <link rel="stylesheet" href="/assets/katex/katex.min.css">
  <script defer src="/assets/katex/katex.min.js"></script>
  <script defer src="/assets/katex/auto-render.min.js"></script>`;
const SUBSCRIBE_ENDPOINT = process.env.SUBSCRIBE_ENDPOINT || "https://rivka-subscribe.rivkalipko.workers.dev/subscribe";
const DEFAULT_SOCIAL = "/assets/media/2025/06/20250306_-Lipkovitz_Rivka_CasualPortraits_0005_KR-scaled.jpg";
const IMAGE_MAX_SIDE = 1600;
const imageMeta = new Map();

function decodeEntities(value = "") {
  const named = {
    amp: "&", apos: "'", gt: ">", hellip: "…", laquo: "«", ldquo: "“",
    lsquo: "‘", lt: "<", mdash: "—", nbsp: " ", ndash: "–", quot: '"',
    raquo: "»", rdquo: "”", rsquo: "’"
  };
  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (match, name) => named[name.toLowerCase()] ?? match);
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function stripHtml(value = "") {
  return decodeEntities(value)
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function truncateWords(value, maximum = 54) {
  const words = value.split(/\s+/).filter(Boolean);
  return words.length <= maximum ? words.join(" ") : `${words.slice(0, maximum).join(" ")}…`;
}

function titleOf(record) {
  return decodeEntities(record?.title?.rendered || "");
}

function mediaInfo(rawUrl) {
  if (!rawUrl) return null;
  const decoded = decodeEntities(rawUrl).replace(/^\/\//, "https://");
  let match = decoded.match(/^https?:\/\/i\d\.wp\.com\/rivka\.me\/wp-content\/uploads\/([^?"'<>\s]+)/i);
  if (!match) match = decoded.match(/^https?:\/\/rivka\.me\/wp-content\/uploads\/([^?"'<>\s]+)/i);
  if (!match) return null;
  const relative = decodeURIComponent(match[1]).replace(/^\/+/, "");
  if (relative.includes("..")) return null;
  return {
    source: `${WORDPRESS_URL}/wp-content/uploads/${relative.split("/").map(encodeURIComponent).join("/")}`,
    relative,
    publicPath: `/assets/media/${relative.split("/").map(encodeURIComponent).join("/")}`
  };
}

function localizeUrl(rawUrl) {
  const media = mediaInfo(rawUrl);
  if (media) return media.publicPath;
  const decoded = decodeEntities(rawUrl);
  const proxied = decoded.match(/^https?:\/\/i\d\.wp\.com\/([^?"'<>\s]+)(?:\?.*)?$/i);
  return proxied ? `https://${proxied[1]}` : decoded;
}

function mediaRecord(publicPath) {
  if (!publicPath) return null;
  return imageMeta.get(publicPath) || imageMeta.get(decodeURIComponent(publicPath)) || null;
}

function mediaHref(publicPath) {
  return mediaRecord(publicPath)?.href || publicPath;
}

function smallestSrc(record, fallback = "") {
  if (record?.srcset) return record.srcset.split(",")[0].trim().split(/\s+/)[0];
  return record?.href || fallback;
}

function fileToPublicPath(absFile) {
  const rel = path.relative(path.join(OUTPUT, "assets", "media"), absFile);
  return `/assets/media/${rel.split(path.sep).map(encodeURIComponent).join("/")}`;
}

function rememberImage(publicPath, record) {
  imageMeta.set(publicPath, record);
  if (record.href !== publicPath) imageMeta.set(record.href, record);
  // Preloads may start from the small fallback src of a responsive image.
  if (record.srcset) imageMeta.set(smallestSrc(record), record);
}

function fingerprintMediaUrl(publicPath, mediaRoot) {
  const cleanPath = publicPath.split("?", 1)[0];
  const prefix = "/assets/media/";
  if (!cleanPath.startsWith(prefix)) return publicPath;
  const relative = decodeURIComponent(cleanPath.slice(prefix.length));
  const file = path.join(mediaRoot, relative);
  if (!fs.existsSync(file)) return publicPath;
  const digest = createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 12);
  return `${cleanPath}?v=${digest}`;
}

function readPngSize(buffer) {
  if (buffer.length < 24 || buffer.toString("ascii", 1, 4) !== "PNG") return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function readJpegSize(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    if (offset + 4 >= buffer.length) break;
    const length = buffer.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xc3) {
      return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
    }
    offset += 2 + length;
  }
  return null;
}

function readTiffOrientation(tiff) {
  if (tiff.length < 10) return 1;
  const little = tiff[0] === 0x49 && tiff[1] === 0x49;
  const big = tiff[0] === 0x4d && tiff[1] === 0x4d;
  if (!little && !big) return 1;
  const u16 = (offset) => (little ? tiff.readUInt16LE(offset) : tiff.readUInt16BE(offset));
  const u32 = (offset) => (little ? tiff.readUInt32LE(offset) : tiff.readUInt32BE(offset));
  if (u16(2) !== 42) return 1;
  const ifd = u32(4);
  if (ifd + 2 > tiff.length) return 1;
  const count = u16(ifd);
  for (let i = 0; i < count; i += 1) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > tiff.length) break;
    if (u16(entry) === 0x0112 && u16(entry + 2) === 3) {
      const value = u16(entry + 8);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}

function readJpegOrientation(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return 1;
  let offset = 2;
  while (offset + 4 < buffer.length) {
    if (buffer[offset] !== 0xff) break;
    const marker = buffer[offset + 1];
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    if (offset + 4 >= buffer.length) break;
    const length = buffer.readUInt16BE(offset + 2);
    if (length < 2) break;
    if (marker === 0xe1 && offset + 10 <= buffer.length) {
      const payload = offset + 4;
      if (buffer.toString("ascii", payload, payload + 4) === "Exif" && buffer[payload + 4] === 0 && buffer[payload + 5] === 0) {
        const orientation = readTiffOrientation(buffer.subarray(payload + 6, offset + 2 + length));
        if (orientation !== 1) return orientation;
      }
    }
    if (marker >= 0xc0 && marker <= 0xc3) break;
    offset += 2 + length;
  }
  return 1;
}

function readWebpSize(buffer) {
  if (buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WEBP") return null;
  const type = buffer.toString("ascii", 12, 16);
  if (type === "VP8X" && buffer.length >= 30) {
    return {
      width: 1 + buffer[24] + (buffer[25] << 8) + (buffer[26] << 16),
      height: 1 + buffer[27] + (buffer[28] << 8) + (buffer[29] << 16)
    };
  }
  if (type === "VP8 " && buffer.length >= 30) {
    return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
  }
  if (type === "VP8L" && buffer.length >= 25) {
    const bits = buffer.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return null;
}

function readImageSize(file) {
  const ext = path.extname(file).toLowerCase();
  const fd = fs.openSync(file, "r");
  const size = Math.min(fs.fstatSync(fd).size, 1024 * 1024);
  const buffer = Buffer.alloc(size);
  fs.readSync(fd, buffer, 0, size, 0);
  fs.closeSync(fd);
  if (ext === ".png") return readPngSize(buffer);
  if (ext === ".jpg" || ext === ".jpeg") return readJpegSize(buffer);
  if (ext === ".webp") return readWebpSize(buffer);
  return null;
}

function walkFiles(directory, acc = []) {
  if (!fs.existsSync(directory)) return acc;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) walkFiles(full, acc);
    else acc.push(full);
  }
  return acc;
}

function resolveCwebp() {
  for (const bin of ["cwebp", "/Users/rivka/miniconda3/bin/cwebp", "/opt/homebrew/bin/cwebp", "/usr/local/bin/cwebp", "/usr/bin/cwebp"]) {
    try {
      execFileSync(bin, ["-version"], { stdio: "ignore" });
      return bin;
    } catch {
      /* try the next candidate */
    }
  }
  return "";
}

function resolveJpegtran() {
  for (const bin of ["jpegtran", "/Users/rivka/miniconda3/bin/jpegtran", "/opt/homebrew/bin/jpegtran", "/usr/local/bin/jpegtran", "/usr/bin/jpegtran"]) {
    try {
      execFileSync(bin, ["-help"], { stdio: "ignore" });
      return bin;
    } catch (error) {
      if (error?.code === "ENOENT") continue;
      return bin;
    }
  }
  return "";
}

const JPEG_ORIENT_TRANSFORMS = {
  2: ["-flip", "horizontal"],
  3: ["-rotate", "180"],
  4: ["-flip", "vertical"],
  5: ["-transpose"],
  6: ["-rotate", "90"],
  7: ["-transverse"],
  8: ["-rotate", "270"]
};

function bakeJpegOrientation(file) {
  const fd = fs.openSync(file, "r");
  const size = Math.min(fs.fstatSync(fd).size, 1024 * 1024);
  const buffer = Buffer.alloc(size);
  fs.readSync(fd, buffer, 0, size, 0);
  fs.closeSync(fd);
  const orientation = readJpegOrientation(buffer);
  const transform = JPEG_ORIENT_TRANSFORMS[orientation];
  if (!transform) return;
  const jpegtran = resolveJpegtran();
  if (!jpegtran) {
    throw new Error(`JPEG ${path.relative(ROOT, file)} has EXIF orientation ${orientation}, but jpegtran is not available to auto-orient it`);
  }
  const tmp = `${file}.${process.pid}.oriented.jpg`;
  try {
    execFileSync(jpegtran, ["-copy", "none", ...transform, "-outfile", tmp, file], { stdio: "ignore" });
    fs.renameSync(tmp, file);
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}

function outputDimensions(width, height) {
  const max = Math.max(width, height);
  if (max <= IMAGE_MAX_SIDE) return { width, height };
  const scale = IMAGE_MAX_SIDE / max;
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

function convertWebp(cwebp, input, dest, resize, quality = 90) {
  const args = ["-quiet", "-mt", "-q", String(quality), "-m", "4"];
  if (resize) args.push("-resize", String(resize.width), String(resize.height));
  execFileSync(cwebp, [...args, input, "-o", dest], { stdio: "ignore" });
  return fs.existsSync(dest) ? fs.statSync(dest).size : Number.POSITIVE_INFINITY;
}

const HOME_PORTRAIT = "/assets/media/2025/06/20250306_-Lipkovitz_Rivka_CasualPortraits_0005_KR.jpg";

function optimizeCopiedMedia() {
  const covers = new Set(allPosts.map(featuredImage).filter(Boolean));
  const mediaRoot = path.join(OUTPUT, "assets", "media");
  const cwebp = resolveCwebp();
  const files = walkFiles(mediaRoot).filter((file) => /\.(jpe?g|png|webp)$/i.test(file));
  let converted = 0;
  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (ext === ".jpg" || ext === ".jpeg") bakeJpegOrientation(file);
    const publicPath = fileToPublicPath(file);
    const size = readImageSize(file) || { width: 0, height: 0 };
    const originalBytes = fs.statSync(file).size;
    let href = publicPath;
    let width = size.width;
    let height = size.height;
    let srcset = "";
    if (cwebp && (ext === ".jpg" || ext === ".jpeg" || ext === ".png") && originalBytes > 4096) {
      const destFull = `${file}.webp`;
      const full = outputDimensions(width || IMAGE_MAX_SIDE, height || IMAGE_MAX_SIDE);
      const resized = width && height && Math.max(width, height) > IMAGE_MAX_SIDE
        ? { width: full.width, height: full.height }
        : null;
      try {
        const fullBytes = convertWebp(cwebp, file, destFull, resized);
        if (fullBytes < originalBytes) {
          href = `${publicPath}.webp`;
          if (resized) {
            width = full.width;
            height = full.height;
          }
          const candidates = [`${href} ${width || full.width}w`];
          if (size.width > 960) {
            const small = { width: 800, height: Math.max(1, Math.round(size.height * (800 / size.width))) };
            const destSmall = `${file}.w800.webp`;
            const smallBytes = convertWebp(cwebp, file, destSmall, small);
            if (smallBytes < originalBytes) {
              candidates.unshift(`${publicPath}.w800.webp 800w`);
            } else if (fs.existsSync(destSmall)) {
              fs.unlinkSync(destSmall);
            }
          }
          // The portrait and card covers are much narrower than article figures.
          if (size.width > 800 && (publicPath === HOME_PORTRAIT || covers.has(publicPath))) {
            const width = publicPath === HOME_PORTRAIT ? 560 : 420;
            const dest = `${file}.w${width}.webp`;
            const bytes = convertWebp(cwebp, file, dest, {
              width, height: Math.round(size.height * width / size.width)
            }, 80);
            if (bytes < fullBytes) candidates.unshift(`${publicPath}.w${width}.webp ${width}w`);
            else fs.unlinkSync(dest);
          }
          srcset = candidates.join(", ");
          fs.unlinkSync(file);
          converted += 1;
        } else if (fs.existsSync(destFull)) {
          fs.unlinkSync(destFull);
        }
      } catch {
        if (fs.existsSync(destFull)) fs.unlinkSync(destFull);
        const destSmall = `${file}.w800.webp`;
        if (fs.existsSync(destSmall)) fs.unlinkSync(destSmall);
        href = publicPath;
        width = size.width;
        height = size.height;
        srcset = "";
      }
    }
    href = fingerprintMediaUrl(href, mediaRoot);
    if (srcset) {
      srcset = srcset.split(",").map((candidate) => {
        const [url, descriptor] = candidate.trim().split(/\s+/, 2);
        return `${fingerprintMediaUrl(url, mediaRoot)} ${descriptor}`;
      }).join(", ");
    }
    rememberImage(publicPath, { href, width, height, srcset });
  }
  return converted;
}

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function firstImageSrc(html) {
  return html.match(/<img\b[^>]*\ssrc=(['"])(.*?)\1/i)?.[2] || "";
}

function preloadImageTag(href, sizes = "") {
  if (!href) return "";
  const record = mediaRecord(href);
  const imageHref = record?.href || href;
  const type = imageHref.split("?", 1)[0].endsWith(".webp") ? ' type="image/webp"' : "";
  if (record?.srcset) {
    const imagesizes = sizes || "(max-width: 820px) 100vw, 820px";
    const fallback = record.srcset.split(",")[0].trim().split(/\s+/)[0];
    return `<link rel="preload" as="image"${type} href="${escapeHtml(fallback)}" imagesrcset="${escapeHtml(record.srcset)}" imagesizes="${escapeHtml(imagesizes)}" fetchpriority="high">`;
  }
  return `<link rel="preload" as="image"${type} href="${escapeHtml(imageHref)}" fetchpriority="high">`;
}

function markFirstImagePriority(html, sizes = "") {
  let done = false;
  return html.replace(/<img\b[^>]*>/i, (tag) => {
    if (done) return tag;
    done = true;
    let next = tag
      .replace(/\sloading=(['"])[^'"]*\1/i, "")
      .replace(/\sfetchpriority=(['"])[^'"]*\1/i, "");
    if (sizes) {
      next = next.replace(/\ssizes=(['"])[^'"]*\1/i, "");
      next = next.replace(/<img/i, `<img sizes="${sizes}"`);
    }
    return next.replace(/<img/i, '<img loading="eager" fetchpriority="high"');
  });
}

function cleanImageTag(tag) {
  const dataSource = tag.match(/\sdata-src=(['"])(.*?)\1/i)?.[2];
  const regularSource = tag.match(/\ssrc=(['"])(.*?)\1/i)?.[2];
  const chosenSource = dataSource || regularSource;
  let output = tag
    .replace(/\s(?:data-src|data-srcset|data-sizes|data-recalc-dims)=(['"])[\s\S]*?\1/gi, "")
    .replace(/\ssrcset=(['"])[\s\S]*?\1/gi, "")
    .replace(/\ssizes=(['"])[\s\S]*?\1/gi, "")
    .replace(/\ssrc=(['"])[\s\S]*?\1/gi, "")
    .replace(/\sclass=(['"])(.*?)\1/i, (_, quote, classes) => {
      const cleaned = classes.split(/\s+/).filter((name) => name && name !== "lazyload").join(" ");
      return cleaned ? ` class=${quote}${cleaned}${quote}` : "";
    })
    .replace(/\sstyle=(['"])(.*?)\1/i, (_, quote, style) => {
      const cleaned = style.replace(/--smush-[^;]+;?/gi, "").trim();
      return cleaned ? ` style=${quote}${cleaned}${quote}` : "";
    });

  if (chosenSource && !chosenSource.startsWith("data:image/svg+xml")) {
    const localized = localizeUrl(chosenSource);
    const record = mediaRecord(localized);
    const href = smallestSrc(record, record?.href || localized);
    output = output.replace(/<img/i, `<img src="${escapeHtml(href)}"`);
    if (record?.width && record?.height && !/\swidth=/i.test(output)) {
      output = output.replace(/<img/i, `<img width="${record.width}" height="${record.height}"`);
    }
    if (record?.srcset && !/\ssrcset=/i.test(output)) {
      output = output.replace(/<img/i, `<img srcset="${escapeHtml(record.srcset)}"`);
    }
  }
  if (!/\sdecoding=/i.test(output)) output = output.replace(/<img/i, '<img decoding="async"');
  if (!/\ssizes=/i.test(output)) output = output.replace(/<img/i, '<img sizes="(max-width: 820px) 100vw, 820px"');
  if (!/\sloading=/i.test(output)) output = output.replace(/<img/i, '<img loading="lazy"');
  return output;
}

function cleanIframeTag(tag) {
  const dataSource = tag.match(/\sdata-src=(['"])(.*?)\1/i)?.[2];
  const regularSource = tag.match(/\ssrc=(['"])(.*?)\1/i)?.[2];
  const chosenSource = dataSource || regularSource;
  let output = tag
    .replace(/\sdata-src=(['"])[\s\S]*?\1/gi, "")
    .replace(/\sdata-load-mode=(['"])[\s\S]*?\1/gi, "")
    .replace(/\ssrc=(['"])[\s\S]*?\1/gi, "")
    .replace(/\sclass=(['"])(.*?)\1/i, (_, quote, classes) => {
      const cleaned = classes.split(/\s+/).filter((name) => name && name !== "lazyload").join(" ");
      return cleaned ? ` class=${quote}${cleaned}${quote}` : "";
    });

  if (chosenSource) output = output.replace(/<iframe/i, `<iframe src="${escapeHtml(decodeEntities(chosenSource))}"`);
  if (!/\sloading=/i.test(output)) output = output.replace(/<iframe/i, '<iframe loading="lazy"');
  return output;
}

function applyValidatedReplacements(value, replacements, label) {
  let output = value;
  for (const [from, to] of replacements || []) {
    if (!output.includes(from)) throw new Error(`Editorial edit did not match in ${label}: ${from}`);
    output = output.replace(from, to);
  }
  return output;
}

function editedPostContent(post) {
  return applyValidatedReplacements(post.content.rendered, articleEditsBySlug.get(post.slug).replacements, post.slug);
}

function editedPageContent(page) {
  return applyValidatedReplacements(page.content.rendered, pageEditsBySlug.get(page.slug), page.slug);
}

// KaTeX is three CDN requests, so only the articles that actually carry math pay for it.
function hasMath(html) {
  return /\\\(|\\\[/.test(html);
}

function normalizeProseHeadings(html) {
  const used = [...new Set([...html.matchAll(/<h([2-6])\b/gi)].map((match) => Number(match[1])))].sort((a, b) => a - b);
  if (!used.length) return html;
  const map = new Map();
  let next = 2;
  for (const level of used) {
    map.set(level, next);
    next += 1;
  }
  if ([...map.entries()].every(([from, to]) => from === to)) return html;
  return html.replace(/<\/?h([2-6])\b([^>]*)>/gi, (full, level, attrs) => {
    const source = Number(level);
    const dest = map.get(source);
    if (full.startsWith("</")) return `</h${dest}>`;
    if (/class=(['"])(.*?)\1/i.test(attrs)) {
      return `<h${dest}${attrs.replace(/class=(['"])(.*?)\1/i, (_, quote, classes) => `class=${quote}${classes} is-h${source}${quote}`)}>`;
    }
    return `<h${dest}${attrs} class="is-h${source}">`;
  });
}

function enhanceTables(html) {
  return html.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (table) => {
    if (/<th\b/i.test(table)) return table;
    const open = table.match(/^<table\b[^>]*>/i)?.[0];
    if (!open) return table;
    const inner = table
      .replace(/^<table\b[^>]*>/i, "")
      .replace(/<\/table>$/i, "")
      .replace(/<\/?t(?:head|body|foot)\b[^>]*>/gi, "");
    const rows = inner.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
    if (rows.length < 2) return table;
    const isShortHeader = (row) => {
      const texts = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((match) => stripHtml(match[1]).trim());
      return texts.some(Boolean) && texts.every((text) => text.length <= 40);
    };
    let headerCount = 0;
    while (headerCount < Math.min(2, rows.length - 1) && isShortHeader(rows[headerCount])) headerCount += 1;
    if (!headerCount) return table;
    const toHeaderRow = (row) => row.replace(/<td(\b[^>]*)>/gi, '<th$1 scope="col">').replace(/<\/td>/gi, "</th>");
    return `${open}<thead>${rows.slice(0, headerCount).map(toHeaderRow).join("")}</thead><tbody>${rows.slice(headerCount).join("")}</tbody></table>`;
  });
}

function annotateVagueLinks(html) {
  return html.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (full, attrs, inner) => {
    if (/aria-label=/i.test(attrs) || /aria-hidden=(['"])true\1/i.test(attrs)) return full;
    const text = stripHtml(inner).replace(/\s+/g, " ").trim();
    const href = attrs.match(/href=(['"])(.*?)\1/i)?.[2] || "";
    if (/^(here|click here)$/i.test(text)) {
      const capitalized = text[0] === "H" || text[0] === "C";
      let replacement = capitalized ? "This source" : "this source";
      if (/docs\.google\.com\/spreadsheets/i.test(href)) replacement = capitalized ? "This spreadsheet" : "this spreadsheet";
      else if (href.startsWith("/")) replacement = capitalized ? "This article" : "this article";
      return `<a${attrs}>${replacement}</a>`;
    }
    if (/^\[(\d+)\]$/.test(text)) {
      return `<a${attrs} aria-label="Reference ${text.slice(1, -1)}">${inner}</a>`;
    }
    return full;
  });
}

function cleanContent(value = "") {
  return annotateVagueLinks(enhanceTables(normalizeProseHeadings(value
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<img\b[^>]*>/gi, cleanImageTag)
    .replace(/<iframe\b[^>]*>/gi, cleanIframeTag)
    .replace(/\srel=(['"])noopener nofollow\1/gi, ' rel="noopener noreferrer nofollow"')
    .replace(/https?:\/\/i\d\.wp\.com\/rivka\.me\/wp-content\/uploads\/([^?"'<>\s]+)(?:\?[^"'<>\s]*)?/gi, (_, relative) => `/assets/media/${decodeURIComponent(relative)}`)
    .replace(/https?:\/\/rivka\.me\/wp-content\/uploads\/([^?"'<>\s]+)(?:\?[^"'<>\s]*)?/gi, (_, relative) => `/assets/media/${decodeURIComponent(relative)}`)
    .replace(/https?:\/\/i\d\.wp\.com\/([^?"'<>\s]+)(?:\?[^"'<>\s]*)?/gi, "https://$1")
    .replace(/https?:\/\/rivka\.me\//gi, "/")
    .replace(/\s(?:data-recalc-dims|data-image-caption|data-image-description)=(['"])[\s\S]*?\1/gi, "")
    .replace(/<p>\s*<\/p>/gi, "")
    .replace(/\bp\s+-values\b/g, "p-values")
    .replace(/\bp\s+-value\b/g, "p-value")
    .replace(/often a p-value &lt; 0\.05/g, "often a p-value &gt; 0.05")
    .replace(/\b(\d{4})-(\d{4})\b/g, "$1–$2")
    .trim())));
}

function featuredImage(record) {
  const raw = record?._embedded?.["wp:featuredmedia"]?.[0]?.source_url;
  return raw ? mediaHref(localizeUrl(raw)) : "";
}

function recordCategories(post) {
  return (post.categories || []).map((id) => categoryById.get(id)).filter(Boolean);
}

function categoryLabel(category) {
  return CATEGORY_LABELS.get(category.id) || category.name;
}

function formatDate(post) {
  return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })
    .format(new Date(post.date_gmt || post.date));
}

function isoDate(post) {
  return new Date(post.date_gmt || post.date).toISOString();
}

function descriptionOf(record, maximum = 36) {
  const articleContent = articleEditsBySlug.has(record?.slug) ? editedPostContent(record) : record?.content?.rendered;
  return truncateWords(stripHtml(record?.excerpt?.rendered || articleContent || ""), maximum);
}

function ensureDir(directory) {
  fs.mkdirSync(directory, { recursive: true });
}

function writeRoute(route, html) {
  const normalized = route === "/" ? "" : route.replace(/^\/+|\/+$/g, "");
  const directory = path.join(OUTPUT, normalized);
  ensureDir(directory);
  fs.writeFileSync(path.join(directory, "index.html"), html);
}

function canonical(route) {
  return `${SITE_URL}${route.startsWith("/") ? route : `/${route}`}`;
}

function jsonLd(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

function icon(paths, className = "") {
  return `<svg class="${className}" aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
}

const SEARCH_ICON = icon('<circle cx="10.5" cy="10.5" r="7.4"/><path d="m16 16 5 5"/>');
const CLOSE_ICON = icon('<path d="M5 5l14 14M5 19 19 5"/>');
const MOON = icon('<path d="M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z"/>', "moon");
const SUN = icon('<circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4"/>', "sun");
const NEXT = icon('<path d="M3 12h17m-7-7 7 7-7 7"/>', "next");
const EXTERNAL = icon('<path d="M5 19 19 5M6 5h13v13"/>');

function header(route) {
  return `
    <a class="skip-link" href="#content">Skip to content</a>
    <header class="site-header">
      <div class="header-inner">
        <a class="brand" href="/" rel="home">Rivka Lipkovitz</a>
        <nav class="main-nav" aria-label="Primary navigation">
          <a href="/"${route === "/" ? ' aria-current="page"' : ""}>Home</a>
          <a href="/blog/"${route === "/blog/" ? ' aria-current="page"' : ""}>Blog</a>
          <a href="/projects/"${route === "/projects/" ? ' aria-current="page"' : ""}>Projects</a>
          <span class="nav-divider" aria-hidden="true"></span>
          <button class="icon-button" id="search-open" type="button" aria-label="Search" aria-haspopup="dialog">${SEARCH_ICON}</button>
          <button class="icon-button" id="theme-toggle" type="button" aria-label="Switch color theme">${MOON}${SUN}</button>
        </nav>
      </div>
    </header>`;
}

function footer() {
  return `
    <footer class="site-footer">
      <div class="footer-inner">
        <p>© ${new Date().getUTCFullYear()} Rivka Lipkovitz</p>
        <a class="text-link" href="#top">Back to top ${NEXT}</a>
      </div>
    </footer>
    <dialog class="search-dialog" id="search-dialog" aria-labelledby="search-heading">
      <form method="dialog" class="search-bar">
        <label id="search-heading" for="search-input">Search Rivka’s writing</label>
        <button class="icon-button" value="cancel" aria-label="Close search">${CLOSE_ICON}</button>
      </form>
      <input id="search-input" type="search" autocomplete="off" enterkeyhint="search" placeholder="Try “causal inference”" />
      <div id="search-results" class="search-results" aria-live="polite"></div>
    </dialog>`;
}

function layout({ route, title, description, body, image = "", type = "website", published = "", modified = "", extraHead = "", bodyClass = "", preload = "" }) {
  const pageTitle = route === "/" ? "Rivka Lipkovitz" : `${title} — Rivka Lipkovitz`;
  const pageUrl = canonical(route);
  const socialImage = canonical(mediaHref(image || DEFAULT_SOCIAL));
  const articleMeta = type === "article" ? `
  <meta property="article:published_time" content="${escapeHtml(published)}">
  <meta property="article:modified_time" content="${escapeHtml(modified || published)}">` : "";
  return `<!doctype html>
<html lang="en" class="no-js">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="theme-color" content="#faf9f5">
  <link rel="canonical" href="${pageUrl}">
  ${preload}
  <link rel="icon" href="/assets/icon.png">
  <link rel="preload" href="/assets/fonts/albert-sans-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/assets/fonts/newsreader-headings.woff2" as="font" type="font/woff2" crossorigin>
  <style>${STYLES_CSS}</style>
  <link rel="alternate" type="application/rss+xml" title="Rivka Lipkovitz" href="/feed.xml">
  <meta property="og:type" content="${type}">
  <meta property="og:site_name" content="Rivka Lipkovitz">
  <meta property="og:title" content="${escapeHtml(pageTitle)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${pageUrl}">
  <meta property="og:image" content="${socialImage}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(pageTitle)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${socialImage}">${articleMeta}
  <script>document.documentElement.classList.replace("no-js","js");try{document.documentElement.dataset.theme=localStorage.getItem("theme")||"light"}catch(e){}</script>
  ${route === "/" ? `<script>if(location.hash==="#games")location.replace("/projects/"+location.search+"#games")</script>` : ""}
  ${GA_HEAD}
  ${extraHead}
</head>
<body id="top" class="${escapeHtml(bodyClass)}">
  ${header(route)}
  <main id="content">${body}</main>
  ${footer()}
  <script src="${SCRIPT_HREF}" defer></script>
</body>
</html>`;
}

function categoryLinks(post) {
  return recordCategories(post).map((category) => `<a href="/blog/?category=${encodeURIComponent(category.slug)}">${escapeHtml(categoryLabel(category))}</a>`).join(", ");
}

function archiveExcerpt(post) {
  const summary = articleEditsBySlug.get(post.slug).summary?.trim();
  if (!summary) throw new Error(`Missing post summary for ${post.slug}`);
  return summary;
}

function postThumbnail(post, priority = false) {
  const image = featuredImage(post);
  if (!image) return "";
  const record = mediaRecord(image);
  const src = smallestSrc(record, image);
  const loading = priority
    ? 'loading="eager" fetchpriority="high" decoding="async"'
    : 'loading="lazy" decoding="async"';
  const dims = record?.width && record?.height ? ` width="${record.width}" height="${record.height}"` : "";
  const srcset = record?.srcset ? ` srcset="${escapeHtml(record.srcset)}" sizes="(max-width: 760px) 88vw, (max-width: 959px) 43vw, 360px"` : "";
  return `<img src="${escapeHtml(src)}" alt="" ${loading}${dims}${srcset}>`;
}

function postCard(post, { priority = false, hidden = false, compact = false } = {}) {
  const heading = compact ? "h3" : "h2";
  const thumbnail = postThumbnail(post, priority);
  const categorySlugs = recordCategories(post).map((category) => category.slug).join(" ");
  return `<article class="post-card"${hidden ? " hidden" : ""} data-categories="${escapeHtml(categorySlugs)}">
    ${thumbnail ? `<a class="post-card-image" href="/${post.slug}/" tabindex="-1" aria-hidden="true">${thumbnail}</a>` : ""}
    <div class="post-card-body">
      <p class="post-meta">${postMeta(post)}</p>
      <${heading}><a href="/${post.slug}/">${escapeHtml(titleOf(post))}</a></${heading}>
      ${compact ? "" : `<p class="excerpt">${escapeHtml(archiveExcerpt(post))}</p>`}
    </div>
  </article>`;
}

function archiveBody(title, posts) {
  return `<section class="archive-shell">
    <header class="archive-header"><h1>${escapeHtml(title)}</h1></header>
    <div class="post-list">${posts.map((post, index) => postCard(post, { priority: index === 0 })).join("\n") || "<p>No posts yet.</p>"}</div>
  </section>`;
}

function subscribeBlock() {
  return `<section class="subscribe" id="subscribe" aria-label="Subscribe">
    <h2>Get new posts by email</h2>
    ${SUBSCRIBE_ENDPOINT ? `<form class="subscribe-form" action="${escapeHtml(SUBSCRIBE_ENDPOINT)}" method="post" data-subscribe-form>
      <label class="screen-reader-text" for="subscribe-email">Email address</label>
      <input id="subscribe-email" name="email" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com" required>
      <input class="subscribe-trap" name="website" type="text" tabindex="-1" autocomplete="off" aria-label="Company website">
      <button type="submit">Subscribe</button>
      <p class="subscribe-status" data-subscribe-status aria-live="polite"></p>
    </form>` : `<p class="subscribe-status">Subscription setup is being connected.</p>`}
  </section>`;
}

function categoryFilters() {
  const ORDER = ["fencing", "causal-inference", "regeneron-sts", "uncategorized"];
  const filter = (slug, label, count, pressed) =>
    `<button type="button" data-category-filter="${escapeHtml(slug)}" aria-pressed="${pressed}">${escapeHtml(label)} <span>${count}</span></button>`;
  const used = categories
    .filter((category) => allPosts.some((post) => (post.categories || []).includes(category.id)))
    .sort((a, b) => ORDER.indexOf(a.slug) - ORDER.indexOf(b.slug));
  return [
    filter("all", "All", allPosts.length, "true"),
    ...used.map((category) => filter(
      category.slug,
      categoryLabel(category),
      allPosts.filter((post) => (post.categories || []).includes(category.id)).length,
      "false"
    ))
  ].join("");
}

function blogBody() {
  return `<section class="archive-shell">
    <header class="archive-header">
      <h1>Blog</h1>
      <a class="text-link" href="/feed.xml">RSS ${icon('<circle cx="5" cy="19" r="1.4" fill="currentColor"/><path d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16"/>')}</a>
    </header>
    <div class="category-filters" role="group" aria-label="Filter by category">${categoryFilters()}</div>
    <div class="post-list" data-infinite-list>${allPosts.map((post, index) => postCard(post, { priority: index === 0, hidden: index >= 9 })).join("\n")}</div>
    <div class="infinite-loader">
      <button class="load-more" type="button" data-load-more>Load more</button>
      <span class="scroll-sentinel" data-scroll-sentinel aria-hidden="true"></span>
    </div>
    ${subscribeBlock()}
  </section>`;
}

function readNext(currentPost) {
  const recent = allPosts.filter((post) => post.id !== currentPost.id).slice(0, 4);
  return `<aside class="read-next" aria-label="More writing">
    <div class="read-next-grid">
      <div>
        <h2>Read next</h2>
        <ul>${recent.map((post) => `<li><a href="/${post.slug}/">${escapeHtml(titleOf(post))}</a></li>`).join("")}</ul>
      </div>
      <div>
        <h2>Categories</h2>
        <ul>${categories.filter((category) => category.count > 0).map((category) => `<li><a href="/blog/?category=${encodeURIComponent(category.slug)}">${escapeHtml(categoryLabel(category))}</a> <span>${allPosts.filter((post) => (post.categories || []).includes(category.id)).length}</span></li>`).join("")}</ul>
      </div>
    </div>
  </aside>`;
}

function postMeta(post) {
  const parts = [`<time datetime="${isoDate(post)}">${formatDate(post)}</time>`];
  const inCategories = categoryLinks(post);
  if (inCategories) parts.push(inCategories);
  return parts.join('<span aria-hidden="true"> / </span>');
}

function postBody(post) {
  return `<div class="post-layout">
    <article class="post-article">
      <header class="post-header">
        <h1>${escapeHtml(titleOf(post))}</h1>
        <p class="post-meta"><a href="/" rel="author">Rivka Lipkovitz</a><span aria-hidden="true"> / </span>${postMeta(post)}</p>
      </header>
      <div class="prose">${markFirstImagePriority(cleanContent(editedPostContent(post)))}</div>
      <div class="post-end">
        <nav class="back-to-blog"><a href="/blog/">← Back to the blog</a></nav>
        ${subscribeBlock()}
      </div>
    </article>
    ${readNext(post)}
  </div>`;
}

function homeBody(about) {
  // Retain the edited bio, social profiles and photo from the original about page.
  const html = cleanContent(editedPageContent(about));
  const portrait = html.match(/<img\b[^>]*>/)?.[0];
  const socials = html.match(/<ul class="wp-block-social-links[\s\S]*?<\/ul>/)?.[0];
  const paragraphs = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map(match => match[1]);
  const credit = stripHtml(paragraphs.pop());
  const [, intro, research] = paragraphs.shift()?.match(/^(.+?\.) (.+)$/) || [];
  if (!portrait || !socials || !research || !credit.includes("Photo Credit") || !paragraphs.length) {
    throw new Error("Check the home page layout against the edited about page.");
  }
  return `<div class="home-shell">
    <section class="intro" aria-labelledby="greeting">
      <div class="hello">
        <h1 id="greeting">Hi, I’m <em>Rivka!<svg aria-hidden="true" viewBox="0 0 260 22" preserveAspectRatio="none"><path fill="currentColor" d="M3 14C61 1 182 -4 252 9q9 2 5 5c-85-10-172-5-249 5q-10 1-5-5ZM48 19Q132 5 218 13q5 1 1 2Q147 11 54 21Z"/></svg></em></h1>
        <p>${intro}</p>
        <p>${research}</p>
      </div>
      <figure class="portrait">
        <div class="print">${portrait}</div>
        <svg aria-hidden="true" class="rays" viewBox="0 0 76 78" fill="currentColor">
          <path d="M4 39Q2 39 2 35L11 4Q12-1 18 2Q22 3 19 9L8 37Q7 40 4 39ZM23 50Q19 47 23 43L50 16Q54 12 58 17Q61 20 57 24L27 49Q24 52 23 50ZM34 68Q32 65 37 63L69 54Q76 52 75 60Q74 63 70 63L38 70Q35 71 34 68Z"/>
        </svg>
        <svg aria-hidden="true" class="pointer" viewBox="0 0 168 106" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
          <path stroke-width="4.5" d="M9 85Q111 104 150 6"/>
          <path stroke-width="4.8" d="M120 23q21-9 30-19 0 13 9 31"/>
        </svg>
      </figure>
      <div class="intro-actions">
        <details class="bio">
          <summary><span class="show-more">More about me</span><span class="show-less">Show less</span>${icon('<path d="m6 9 6 6 6-6"/>')}</summary>
          <div class="bio-copy">${paragraphs.map(copy => `<p>${copy}</p>`).join("")}</div>
        </details>
        ${socials}
      </div>
    </section>
    <section class="latest" aria-labelledby="latest-title">
      <div class="section-heading">
        <h2 id="latest-title">Latest writing</h2>
        <a class="text-link" href="/blog/">All posts ${NEXT}</a>
      </div>
      <div class="post-list">${allPosts.slice(0, 3).map(post => postCard(post, { compact: true })).join("")}</div>
    </section>
    <p class="credit">${escapeHtml(credit)}</p>
  </div>`;
}

function buildHome() {
  const about = pages.find((page) => page.slug === "about");
  const description = "MIT sophomore studying mathematics, computer science, and economics, interested in causal inference and currently researching applications of machine learning to econometrics.";
  const sizes = "(max-width: 500px) 72vw, (max-width: 760px) 347px, (max-width: 1200px) 34vw, 450px";
  const body = markFirstImagePriority(homeBody(about), sizes);
  const extraHead = `<script type="application/ld+json">${jsonLd({
    "@context": "https://schema.org",
    "@type": "Person",
    name: "Rivka Lipkovitz",
    url: SITE_URL,
    image: canonical(featuredImage(about)),
    sameAs: ["https://github.com/rivkalipko", "https://www.linkedin.com/in/rivkalipkovitz/", "https://x.com/rivkalipko"]
  })}</script>`;
  writeRoute("/", layout({
    route: "/",
    title: "Rivka Lipkovitz",
    description,
    body,
    image: featuredImage(about),
    extraHead,
    preload: preloadImageTag(firstImageSrc(body), sizes),
    bodyClass: "home-page"
  }));
}

function buildProjects() {
  const route = "/projects/";
  const body = `<div class="archive-shell">
    <header class="archive-header">
      <h1>Projects</h1>
      <nav class="project-nav" aria-label="Project sections">
        <a href="#games">Games ${NEXT}</a>
        <a href="#research">Research ${NEXT}</a>
      </nav>
    </header>
    <section id="games" aria-labelledby="games-title">
      <h2 id="games-title">Games</h2>
      <div class="game-list">
        <a href="/updraft/">
          <svg class="game-art" aria-hidden="true" viewBox="0 0 540 275" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
            <g stroke-width="2" opacity=".5">
              <path d="M-5 91h121q0-20-21-18c-3-31-53-34-59 0q-23-4-25 18M399 213h159m-26 0a22 22 0 0 0-28-21c-5-46-66-38-66 1q-27-5-28 20M412 228h38M62 106h27"/>
              <path d="M455 45v24m-12-12h24M125 140v14m-7-7h14M355 202v16m-8-8h16"/>
            </g>
            <path d="M-5 201C93 164 106 271 160 232c43-32-25-64-29-20-3 39 56 23 104-42" stroke-dasharray="6 9"/>
            <g fill="var(--bg)" stroke-width="4">
              <path d="M172 113 376 44l-68 176-55-55-42 28 10-58Z"/>
              <path d="M221 135 376 44 244 156l-33 37Z" fill="currentColor" fill-opacity=".18"/>
              <path d="m244 156 9 9M286 197l48-89m-58 80 21-36"/>
            </g>
            <path d="m363 143 22-20m-30 47 49-43m-40 50 19-16M182 135l-15 7"/>
          </svg>
          <h3>Updraft ${EXTERNAL}</h3>
          <p>Deliver mail across floating islands. Play with your keyboard, swipes, or body movements.</p>
        </a>
        <a href="https://rivka.me/mitsimulator/">
          <svg class="game-art" aria-hidden="true" viewBox="0 0 540 275" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
            <g opacity=".42" stroke-width="2">
              <path d="M-5 183 79 157l23-46 55-23 91 13 114-27 85 59 100-46M-5 207l97-30 27-50 52-17 73 15 114-27 85 59 100-46"/>
              <path d="m-4 103 50 29 41-79 52 27 44-84m235 288 22-62 107-30M-5 66l40 22 51-94m354 5-15 49 37 12 22-65M64 282l20-57 106-32m256 87 13-39 94-27"/>
            </g>
            <g transform="rotate(-7 270 138)" stroke-width="4">
              <path d="M177 75 239 48l62 27 62-27v151l-62 27-62-27-62 27z" fill="var(--bg)"/>
              <path d="M239 48v151l62 27V75Z" fill="currentColor" fill-opacity=".14"/>
              <path d="m195 94 25-11m-25 25 25-11m100 86 26-12m-26 25 26-12" stroke-width="3"/>
              <path d="M199 182c32-77 56 15 78-44s36 7 58-32" stroke-dasharray="5 9"/>
              <circle cx="199" cy="182" r="5" fill="currentColor"/>
              <path d="m324 85 21 21m0-21-21 21" stroke-width="6"/>
            </g>
            <path d="m137 115-23-7m27-8-17-19m28 8-4-20m253 88 20-9m-19 25 29 4m-33 9 16 15"/>
          </svg>
          <h3>MIT Simulator ${EXTERNAL}</h3>
          <p>Explore MIT’s campus in 3D.</p>
        </a>
      </div>
    </section>
    <section id="research" aria-labelledby="research-title">
      <h2 id="research-title">Research</h2>
      <div class="research-list">
        <article>
          <div class="project-note">Research &amp; Politics <span>2025</span></div>
          <div>
            <h3>Strict voter ID laws and turnout</h3>
            <p>Do strict voter ID laws keep people from voting? I looked at how the answer depends on the type of election and when the law took effect.</p>
            <div class="project-links">
              <a href="https://doi.org/10.1177/20531680251401762">Paper ${EXTERNAL}</a>
              <a href="/when-voter-id-laws-decrease-turnout-and-when-they-dont/">Blog post ${NEXT}</a>
            </div>
          </div>
        </article>
        <article>
          <div class="project-note">Wharton Sports Analytics Journal <span>2024</span></div>
          <div>
            <h3>Referee bias in USA Fencing</h3>
            <p>Are you more likely to win if the referee is from your region or has refereed your bouts before? I used Division I fencing results to test both ideas.</p>
            <div class="project-links">
              <a href="https://wsb.wharton.upenn.edu/examining-regional-and-familiarity-bias-of-referees-in-usa-fencing-division-i-bouts/">Paper ${EXTERNAL}</a>
              <a href="/a-statistical-stab-at-referee-bias/">Blog post ${NEXT}</a>
            </div>
          </div>
        </article>
        <article>
          <div class="project-note">Public economics <span>In progress</span></div>
          <div>
            <h3>Employment shocks and mortality</h3>
            <p>I’m working with Amy Finkelstein to see whether employment shocks affect mortality differently for workers in manufacturing and workers in other industries.</p>
          </div>
        </article>
        <article>
          <div class="project-note">Causal inference <span>2024–2025</span></div>
          <div>
            <h3>Difference-in-differences tools in R</h3>
            <p>While working with Yiqing Xu, I built an R package for factorial difference-in-differences and added confidence intervals, cumulative effects, sensitivity analyses, and plots to <code>fect</code>.</p>
          </div>
        </article>
      </div>
    </section>
  </div>`;
  writeRoute(route, layout({
    route, title: "Projects", body, bodyClass: "projects-page",
    description: "Games and research by Rivka Lipkovitz, including Updraft, MIT Simulator, and studies of voter turnout, fencing, and causal inference."
  }));
}

function buildBlog() {
  const route = "/blog/";
  writeRoute(route, layout({
    route,
    title: "Blog",
    description: "Writing by Rivka Lipkovitz on data science, causal inference, learning, and fencing.",
    body: blogBody(),
    preload: preloadImageTag(featuredImage(allPosts[0]), "(max-width: 760px) 88vw, (max-width: 959px) 43vw, 360px"),
    bodyClass: "archive-page blog-page"
  }));
}

function buildLegacyRedirects() {
  const blog = canonical("/blog/");
  const home = canonical("/");
  const redirect = (route, target, title, message) => writeRoute(route, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="0; url=${target}"><link rel="canonical" href="${target}"><title>${escapeHtml(title)}</title></head><body><p>${message}</p></body></html>`);
  for (let page = 2; page <= Math.ceil(generalPosts.length / 7); page += 1) {
    redirect(`/blog/page/${page}/`, blog, "Writing — Rivka Lipkovitz", `This archive moved to <a href="${blog}">the blog</a>.`);
  }
  redirect("/games/", canonical("/projects/") + "#games", "Games", 'Find the games on the <a href="/projects/#games">projects page</a>.');
  redirect("/tag/featured/", blog, "Writing — Rivka Lipkovitz", `This archive moved to <a href="${blog}">the blog</a>.`);
  redirect("/prez/", home, "Rivka Lipkovitz", `This page is no longer published. <a href="${home}">Continue to the home page</a>.`);
}

function buildPosts() {
  for (const post of allPosts) {
    const route = `/${post.slug}/`;
    const description = descriptionOf(post, 34);
    const body = postBody(post);
    const extraHead = `${hasMath(body) ? MATH_HEAD : ""}<script type="application/ld+json">${jsonLd({
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: titleOf(post),
      datePublished: isoDate(post),
      dateModified: new Date(post.modified_gmt || post.modified || post.date_gmt || post.date).toISOString(),
      author: { "@type": "Person", name: "Rivka Lipkovitz", url: SITE_URL },
      mainEntityOfPage: canonical(route),
      image: featuredImage(post) ? canonical(featuredImage(post)) : undefined,
      description
    })}</script>`;
    writeRoute(route, layout({
      route,
      title: titleOf(post),
      description,
      body,
      image: featuredImage(post),
      type: "article",
      published: isoDate(post),
      modified: new Date(post.modified_gmt || post.modified || post.date_gmt || post.date).toISOString(),
      extraHead,
      preload: preloadImageTag(firstImageSrc(body), "(max-width: 820px) 100vw, 820px"),
      bodyClass: "post-page"
    }));
  }
}

function buildTaxonomies() {
  for (const category of categories.filter((item) => item.count > 0)) {
    const posts = allPosts.filter((post) => (post.categories || []).includes(category.id));
    const route = `/${category.slug}/`;
    const body = archiveBody(categoryLabel(category), posts);
    writeRoute(route, layout({ route, title: categoryLabel(category), description: `${categoryLabel(category)} articles by Rivka Lipkovitz.`, body, bodyClass: "archive-page" }));
  }

  const authorRoute = "/author/rivka/";
  writeRoute(authorRoute, layout({
    route: authorRoute,
    title: "Rivka Lipkovitz",
    description: "All writing by Rivka Lipkovitz.",
    body: archiveBody("Rivka Lipkovitz", allPosts),
    bodyClass: "archive-page"
  }));
}

function buildGlossary() {
  for (const entry of glossary) {
    const route = `/glossary/${entry.slug}/`;
    const description = truncateWords(stripHtml(entry.description), 30);
    const descriptionHtml = applyValidatedReplacements(entry.description, GLOSSARY_EDITS.filter((edit) => edit.slug === entry.slug).flatMap((edit) => edit.replacements), `glossary:${entry.slug}`);
    const body = `<article class="glossary-page"><p class="eyebrow">Glossary</p><h1>${escapeHtml(entry.title)}</h1><div class="prose">${cleanContent(descriptionHtml)}</div><p><a href="/blog/">Browse the blog →</a></p></article>`;
    writeRoute(route, layout({ route, title: entry.title, description, body, bodyClass: "standalone" }));
  }
}

function buildFeeds() {
  const items = allPosts.map((post) => `
    <item>
      <title>${escapeHtml(titleOf(post))}</title>
      <link>${canonical(`/${post.slug}/`)}</link>
      <guid>${canonical(`/${post.slug}/`)}</guid>
      <pubDate>${new Date(post.date_gmt || post.date).toUTCString()}</pubDate>
      <description>${escapeHtml(descriptionOf(post, 60))}</description>
    </item>`).join("");
  fs.writeFileSync(path.join(OUTPUT, "feed.xml"), `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0"><channel><title>Rivka Lipkovitz</title><link>${SITE_URL}/blog/</link><description>Writing on data, causal inference, learning, and fencing.</description>${items}</channel></rss>\n`);

  const routes = [
    "/", "/blog/", "/projects/", "/author/rivka/",
    ...allPosts.map((post) => `/${post.slug}/`),
    ...categories.filter((category) => category.count > 0).map((category) => `/${category.slug}/`),
    ...glossary.map((entry) => `/glossary/${entry.slug}/`)
  ];
  fs.writeFileSync(path.join(OUTPUT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...new Set(routes)].map((route) => `<url><loc>${canonical(route)}</loc></url>`).join("")}</urlset>\n`);
  fs.writeFileSync(path.join(OUTPUT, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`);
}

function buildSearch() {
  const records = allPosts.map((post) => ({
    title: titleOf(post),
    url: `/${post.slug}/`,
    date: formatDate(post),
    categories: recordCategories(post).map((category) => category.name),
    excerpt: descriptionOf(post, 38),
    text: truncateWords(stripHtml(editedPostContent(post)), 220)
  }));
  fs.writeFileSync(path.join(OUTPUT, "search.json"), JSON.stringify(records));
}

function buildNotFound() {
  const body = `<section class="not-found"><p class="eyebrow">404</p><h1>Page not found</h1><p>This page may have moved or never existed.</p><p><a class="button" href="/">Home</a> <a class="button secondary" href="/blog/">Blog</a></p></section>`;
  fs.writeFileSync(path.join(OUTPUT, "404.html"), layout({ route: "/404.html", title: "Page not found", description: "Page not found.", body, bodyClass: "standalone" }));
}

function collectMedia() {
  const media = new Map();
  const values = [
    ...allPosts.flatMap((post) => [post.content.rendered, post.excerpt.rendered, post._embedded?.["wp:featuredmedia"]?.[0]?.source_url || ""]),
    ...pages.filter((page) => page.slug !== "prez").flatMap((page) => [page.content.rendered, page._embedded?.["wp:featuredmedia"]?.[0]?.source_url || ""]),
    ...glossary.map((entry) => entry.description),
    "https://rivka.me/wp-content/uploads/2024/05/cropped-android-chrome-512x512-1.png"
  ];
  const matcher = /https?:\/\/(?:i\d\.wp\.com\/rivka\.me|rivka\.me)\/wp-content\/uploads\/[^?"'<>\s]+(?:\?[^"'<>\s]*)?/gi;
  for (const value of values) {
    for (const match of String(value).matchAll(matcher)) {
      const info = mediaInfo(match[0]);
      if (info) media.set(info.relative, info);
    }
  }
  const manifest = [...media.values()].sort((a, b) => a.relative.localeCompare(b.relative));
  fs.writeFileSync(path.join(SOURCE, "media-manifest.tsv"), manifest.map((item) => `${item.source}\t${item.relative}`).join("\n") + "\n");
  return manifest;
}

function copyStatic() {
  fs.cpSync(path.join(ROOT, "src", "updraft"), path.join(OUTPUT, "updraft"), { recursive: true });
  const gameIndex = path.join(OUTPUT, "updraft", "index.html");
  const gameHtml = fs.readFileSync(gameIndex, "utf8");
  // Keep the browser's cached module graph in sync when a release changes
  // both the game UI and engine. Only refetch files whose contents changed.
  const gameDir = path.dirname(gameIndex);
  const versioned = name => {
    const digest = createHash("sha256").update(fs.readFileSync(path.join(gameDir, name))).digest("hex").slice(0, 12);
    return "./" + name + "?v=" + digest;
  };
  const imports = {};
  for (const name of fs.readdirSync(gameDir).sort()) {
    if (name.endsWith(".js")) imports["./" + name] = versioned(name);
  }
  const importMap = '<script type="importmap">' + JSON.stringify({ imports }) + '</script>';
  fs.writeFileSync(gameIndex, gameHtml.replace("./style.css", versioned("style.css"))
    .replace("./app.js", imports["./app.js"])
    .replace("</head>", importMap + "\n" + GA_HEAD + "\n</head>"));
  // Keep previous game links working without counting another page view.
  for (const oldName of ["brushbolt", "foxfire"]) {
    ensureDir(path.join(OUTPUT, oldName));
    fs.writeFileSync(path.join(OUTPUT, oldName, "index.html"), '<!doctype html><meta charset="utf-8"><title>Updraft</title><link rel="canonical" href="/updraft/"><meta http-equiv="refresh" content="0; url=/updraft/"><script>location.replace("/updraft/"+location.search+location.hash)</script><a href="/updraft/">Play Updraft</a>\n');
  }
  ensureDir(path.join(OUTPUT, "assets"));
  fs.writeFileSync(path.join(OUTPUT, "assets", "styles.css"), minifyCss(fs.readFileSync(path.join(ROOT, "src", "static", "styles.css"), "utf8")));
  fs.copyFileSync(path.join(ROOT, "src", "static", "site.js"), path.join(OUTPUT, "assets", "site.js"));
  fs.copyFileSync(path.join(ROOT, "src", "static", "paper.svg"), path.join(OUTPUT, "assets", "paper.svg"));
  const fonts = path.join(ROOT, "src", "static", "fonts");
  if (fs.existsSync(fonts)) fs.cpSync(fonts, path.join(OUTPUT, "assets", "fonts"), { recursive: true });
  const katex = path.join(ROOT, "src", "vendor", "katex");
  if (fs.existsSync(katex)) {
    fs.cpSync(katex, path.join(OUTPUT, "assets", "katex"), { recursive: true });
    const katexCss = path.join(OUTPUT, "assets", "katex", "katex.min.css");
    if (fs.existsSync(katexCss)) {
      fs.writeFileSync(katexCss, fs.readFileSync(katexCss, "utf8")
        .replace(/,url\(fonts\/[^)]+\.woff\) format\("woff"\)/g, "")
        .replace(/,url\(fonts\/[^)]+\.ttf\) format\("truetype"\)/g, ""));
    }
  }
  if (fs.existsSync(MEDIA_SOURCE)) fs.cpSync(MEDIA_SOURCE, path.join(OUTPUT, "assets", "media"), { recursive: true });
  const icon = path.join(MEDIA_SOURCE, "2024", "05", "cropped-android-chrome-512x512-1.png");
  if (fs.existsSync(icon)) fs.copyFileSync(icon, path.join(OUTPUT, "assets", "icon.png"));
  fs.writeFileSync(path.join(OUTPUT, "CNAME"), `${new URL(SITE_URL).hostname}\n`);
  fs.writeFileSync(path.join(OUTPUT, ".nojekyll"), "");
}

fs.rmSync(OUTPUT, { recursive: true, force: true });
ensureDir(OUTPUT);
const mediaManifest = collectMedia();
copyStatic();
const convertedImages = optimizeCopiedMedia();
buildHome();
buildProjects();
buildBlog();
buildLegacyRedirects();
buildPosts();
buildTaxonomies();
buildGlossary();
buildFeeds();
buildSearch();
buildNotFound();

const missingMedia = mediaManifest.filter((item) => !fs.existsSync(path.join(MEDIA_SOURCE, item.relative)));
console.log(`Built ${allPosts.length} posts, ${glossary.length} glossary entries, and ${categories.filter((category) => category.count > 0).length} category archives.`);
console.log(`${mediaManifest.length - missingMedia.length}/${mediaManifest.length} local media files present.`);
console.log(`Wrote ${convertedImages} WebP derivatives.`);
if (missingMedia.length) console.log(`Run the media download step; ${missingMedia.length} files are still missing.`);
