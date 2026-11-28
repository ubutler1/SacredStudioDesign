'use strict';
// Exercise built URLs, metadata and graph relationships, including nested pages.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const build = spawnSync(process.execPath, [path.join(root, 'scripts/build-cloudflare.cjs')], {encoding:'utf8'});
assert.equal(build.status, 0, build.stderr);
const dist = path.join(root, 'cloudflare-dist');
const context = {window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root, 'site-data.js'), 'utf8'), context);
const works = context.window.studioData.artworks;
const origin = 'https://urielalexanderstudio.com';
const artworkFiles = works.map(work => 'artwork/' + work.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.html');
const pages = fs.readdirSync(dist).filter(file=>file.endsWith('.html')).concat(artworkFiles);
const urlFor = file => origin + (file === 'index.html' ? '/' : '/' + file.replace(/\.html$/, ''));
const excluded = new Set(['404.html','thank-you.html','updates-confirmed.html']);
const sitemap = fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8');
const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
assert.deepEqual(new Set(listed), new Set(pages.filter(file=>!excluded.has(file)).map(urlFor)));
assert.equal(listed.length, 17);
assert.equal(new Set(listed).size, listed.length, 'no duplicate sitemap URLs');
assert.doesNotMatch(sitemap, /<lastmod>|<priority>|<changefreq>/, 'no invented freshness or ignored signals');
const imageUrls = [...sitemap.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map(m=>m[1]);
for (const work of works) {
  assert.ok(imageUrls.includes(origin + '/' + work.image), work.title + ' has an image sitemap entry');
  const size = require('../scripts/artwork-pages.cjs').sizes[work.image];
  assert.deepEqual([work.imageWidth,work.imageHeight],size,work.title + ' intrinsic dimensions agree');
}
for (const url of imageUrls) assert.ok(fs.existsSync(path.join(dist,new URL(url).pathname)), 'sitemap image exists');
let links = 0;
const titles = new Set(), descriptions = new Set();
for (const file of pages) {
  const html = fs.readFileSync(path.join(dist,file),'utf8');
  assert.equal((html.match(/<h1\b/g)||[]).length,1,file + ' has one main heading');
  for (const [,value] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value)) continue;
    assert.ok(value.startsWith('/'),file + ' uses root-relative local URLs');
    const url = new URL(value.replaceAll('&amp;','&'),urlFor(file));
    assert.ok(!url.pathname.endsWith('.html'),file + ' links directly to a canonical page');
    const resource = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const target = path.join(dist,path.extname(resource) ? resource : resource + '.html');
    assert.ok(fs.existsSync(target),file + ' resolves ' + value);
    if (url.hash) {
      const body = fs.readFileSync(target,'utf8');
      assert.ok(body.includes('id="' + url.hash.slice(1) + '"'),file + ' has a working section link ' + value);
    }
    links++;
  }
  if (excluded.has(file)) {
    assert.match(html,/<meta name="robots" content="noindex/);
    assert.ok(!listed.includes(urlFor(file)));
    continue;
  }
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  const meta = name => html.match(new RegExp('<meta (?:name|property)="'+name+'" content="([^"]*)"'))?.[1];
  const description = meta('description');
  assert.ok(!titles.has(title),file + ' title is unique'); titles.add(title);
  assert.ok(!descriptions.has(description),file + ' description is unique'); descriptions.add(description);
  for (const name of ['og:title','twitter:title']) assert.equal(meta(name),title);
  for (const name of ['og:description','twitter:description']) assert.equal(meta(name),description);
  assert.equal(meta('og:url'),urlFor(file));
  assert.ok(html.includes('<link rel="canonical" href="'+urlFor(file)+'">'));
  const graph = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
    .map(m=>JSON.parse(m[1])).flatMap(data=>data['@graph']||[data]);
  const entity = graph.find(data=>data['@id']===urlFor(file)+'#webpage');
  assert.ok(entity,file + ' has page structured data');
  assert.equal(entity.isPartOf['@id'],origin+'/#website');
  assert.equal(graph.filter(data=>data['@id']===origin+'/#artist').length,1,'one consistent artist identity per page');
  assert.doesNotMatch(JSON.stringify(graph),/"(?:offers|aggregateRating|review)":/,'no invented commerce or ratings');
  if (file==='about.html') assert.equal(entity.mainEntity['@id'],origin+'/#artist');
  if (file==='gallery.html') {
    const list=graph.find(data=>data['@type']==='ItemList');
    assert.equal(list.numberOfItems,9); assert.equal(list.itemListElement.length,9);
    for (const item of list.itemListElement) assert.ok(listed.includes(item.url));
    for (const work of works) assert.ok(html.includes('src="/'+work.image+'" width="'+work.imageWidth+'" height="'+work.imageHeight+'"'));
  }
  if (file.startsWith('artwork/')) {
    const work=works[artworkFiles.indexOf(file)];
    const art=graph.find(data=>data['@type']==='VisualArtwork');
    assert.equal(art.name,work.title); assert.equal(art.description,work.description);
    assert.equal(art.creator['@id'],origin+'/#artist');
    assert.equal(art.dateCreated,String(work.year));
    const [width,height]=work.dimensions.match(/\d+/g).map(Number);
    assert.equal(art.width.value,width); assert.equal(art.height.value,height);
    const crumb=graph.find(data=>data['@type']==='BreadcrumbList');
    assert.deepEqual(crumb.itemListElement.map(item=>item.name),['Gallery',work.title]);
    assert.match(html,/<nav class="studio-work-breadcrumb" aria-label="Breadcrumb">/);
    assert.ok(html.includes('aria-current="page">'+work.title));
    assert.ok(description.includes(work.title)&&description.includes('Uriel Alexander'));
  }
}
const client=fs.readFileSync(path.join(root,'site.js'),'utf8');
const clientUrl=vm.runInNewContext(client+'\nartworkPage;', {
  window:context.window,document:{querySelector:()=>null,getElementById:()=>null,querySelectorAll:()=>[],addEventListener:()=>{}}
});
for(const [index,work] of works.entries()) assert.equal(origin+clientUrl(work),urlFor(artworkFiles[index]),'interactive gallery keeps the canonical URL');
const {canonicalLinks}=require('../scripts/seo.cjs');
assert.equal(canonicalLinks('<a href="../contact.html?topic=artwork&amp;work=Self%20Portrait#main">Inquire</a>','artwork/self-portrait.html'),
  '<a href="/contact?topic=artwork&amp;work=Self%20Portrait#main">Inquire</a>','query and fragment survive URL normalization');
for(const name of ['wrangler.json','wrangler.preview.json']) assert.equal(JSON.parse(fs.readFileSync(path.join(root,name),'utf8')).assets.not_found_handling,'404-page');
assert.match(fs.readFileSync(path.join(dist,'_headers'),'utf8'),/\/assets\/uriel-alexander-artist-cv\.pdf\n  Link: <https:\/\/urielalexanderstudio\.com\/about>; rel="canonical"/);
console.log('Passed technical SEO checks for 17 public pages, confirmations, branded 404, image sitemap, linked schema, catalog dimensions and '+links+' direct resource links.');
