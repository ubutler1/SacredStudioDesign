'use strict';
// One canonical URL policy for built pages, navigation, structured data and XML.
const fs = require('node:fs');
const path = require('node:path');
const {slug, page: artworkPage} = require('./artwork-pages.cjs');
const origin = 'https://urielalexanderstudio.com';
const publicPages = ['index.html', 'gallery.html', 'shop.html', 'about.html',
  'commissions.html', 'contact.html', 'privacy.html', 'studio-updates.html'];
const urlFor = file => origin + (file === 'index.html' ? '/' : '/' + file.replace(/\.html$/, ''));
const xml = value => String(value).replace(/[&<>"']/g, c =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;'}[c]));
const decode = value => value.replace(/&(?:amp|lt|gt|quot|apos|#39|#x27);/g, entity =>
  ({'&amp;':'&', '&lt;':'<', '&gt;':'>', '&quot;':'"', '&apos;':"'", '&#39;':"'", '&#x27;':"'"}[entity]));

function canonicalLinks(html, file) {
  return html.replace(/\b(href|src)="([^"\s]+)"/g, (attribute, name, value) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value)) return attribute;
    const [, pathname, suffix] = value.match(/^([^?#]*)(.*)$/);
    let target = pathname ? path.posix.resolve('/', path.posix.dirname(file), pathname) : '/' + file;
    if (name === 'href' && target.endsWith('.html')) {
      target = target === '/index.html' ? '/' : target.slice(0, -5);
    }
    return name + '="' + target + suffix + '"';
  });
}

function identity() {
  return [
    {'@type':'WebSite', '@id':origin + '/#website', url:origin + '/',
      name:'Uriel Alexander Art Studio', inLanguage:'en-US', creator:{'@id':origin + '/#artist'}},
    {'@type':'Person', '@id':origin + '/#artist', name:'Uriel Alexander',
      url:origin + '/about', jobTitle:'Visual artist',
      sameAs:['https://www.instagram.com/urielalexanderstudio/',
        'https://www.facebook.com/profile.php?id=61596042123399',
        'https://www.pinterest.com/urielalexanderstudio/']}
  ];
}

function pageGraph(html, file, works) {
  if (!publicPages.includes(file) && !works.some(work => artworkPage(work) === file)) return [];
  const url = urlFor(file);
  const name = decode(html.match(/<title>([^<]+)<\/title>/)[1]);
  const description = decode(html.match(/<meta name="description" content="([^"]+)"/)[1]);
  const type = {'gallery.html':'CollectionPage', 'about.html':'ProfilePage', 'contact.html':'ContactPage'}[file] || 'WebPage';
  const page = {'@type':type, '@id':url + '#webpage', url, name, description,
    inLanguage:'en-US', isPartOf:{'@id':origin + '/#website'}, about:{'@id':origin + '/#artist'}};
  const graph = [...identity(), page];
  if (file === 'about.html') page.mainEntity = {'@id':origin + '/#artist'};
  if (file === 'gallery.html') {
    page.mainEntity = {'@id':url + '#paintings'};
    graph.push({'@type':'ItemList', '@id':url + '#paintings', name:'Paintings by Uriel Alexander',
      numberOfItems:works.length,
      itemListElement:[...works].sort((a,b)=>Number(b.originalAvailable === true)-Number(a.originalAvailable === true))
        .map((work,i)=>({'@type':'ListItem',position:i + 1,name:work.title,url:urlFor(artworkPage(work))}))});
  }
  const work = works.find(work => artworkPage(work) === file);
  if (work) {
    page.mainEntity = {'@id':url + '#artwork'};
    page.breadcrumb = {'@id':url + '#breadcrumb'};
    graph.push({'@type':'BreadcrumbList', '@id':url + '#breadcrumb', itemListElement:[
      {'@type':'ListItem',position:1,name:'Gallery',item:origin + '/gallery'},
      {'@type':'ListItem',position:2,name:work.title,item:url}
    ]});
  }
  return graph;
}

function sitemap(works) {
  const entries = publicPages.map(file => ({url:urlFor(file),images:file === 'gallery.html' ? works.map(w=>w.image) : []}));
  for (const work of works) entries.push({url:origin + '/artwork/' + slug(work),
    images:[work.image, ...(work.views || []).map(view=>view.image)]});
  // Omit lastmod: build time is not a verified content modification date.
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
    entries.map(entry => '  <url>\n    <loc>' + xml(entry.url) + '</loc>\n' +
      entry.images.map(image=>'    <image:image><image:loc>' + xml(origin + '/' + image) + '</image:loc></image:image>\n').join('') +
      '  </url>\n').join('') + '</urlset>\n';
}

function finalize(output, pages, works) {
  for (const file of pages) {
    const target = path.join(output, file);
    let html = canonicalLinks(fs.readFileSync(target, 'utf8'), file);
    const graph = pageGraph(html, file, works);
    if (graph.length) {
      const json = JSON.stringify({'@context':'https://schema.org','@graph':graph}).replace(/</g,'\\u003c');
      html = html.replace('</head>', '<script type="application/ld+json" id="studio-page-schema">' + json + '</script>\n</head>');
    }
    fs.writeFileSync(target, html);
  }
  fs.writeFileSync(path.join(output, 'sitemap.xml'), sitemap(works));
}

module.exports = {origin, publicPages, urlFor, canonicalLinks, sitemap, finalize};
