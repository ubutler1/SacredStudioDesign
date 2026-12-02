'use strict';
const data = window.studioData || {email:'',artworks:[]};
// Anchor jumps and keyboard focus must clear the navigation, including when it
// wraps on a small screen or grows with larger text.
const navigation = document.getElementById('nav-bar');
if (navigation) {
 const measureNavigation = () => document.documentElement.style.setProperty(
  '--studio-header-height', Math.ceil(navigation.getBoundingClientRect().height) + 'px');
 measureNavigation();
 if (typeof ResizeObserver === 'function') new ResizeObserver(measureNavigation).observe(navigation);
}
const works = Array.isArray(data.artworks) ? data.artworks.filter(work=>work && typeof work.title==='string' && typeof work.image==='string') : [];
const artworkPage = work => '/artwork/' + work.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const grid = document.querySelector('#artwork-grid');
const originalPrice = work => work.originalAvailable === true && Number.isFinite(work.priceUSD)
 ? '$' + work.priceUSD.toLocaleString('en-US') + ' USD' : '';
// Structured collector details use only artist-confirmed fields. Omit unknowns.
const detailsFor = work => [
 ['Year', work.year],
 ['Medium', work.materials || work.medium],
 ['Support', [work.support, work.canvasDepth].filter(Boolean).join(' · ')],
 ['Dimensions', work.dimensions ? work.dimensions + ' (width × height)' : ''],
 ['Framing', work.framing],
 ['Finish', work.finish],
 ['Status', work.completion],
 ['Original', typeof work.originalAvailable === 'boolean' ? (work.originalAvailable ? 'Available' : 'Unavailable') : ''],
 ['Price', originalPrice(work) ? originalPrice(work) + ' · unframed; delivery and applicable tax additional' : '']
].filter(([, value]) => value !== undefined && value !== null && value !== '');
const dialog = document.getElementById('artwork-dialog');
const closeup = document.getElementById('painting-closeup');
// These are copying deterrents, not access control. A public image and screenshots
// remain retrievable. Do not disable navigation, text copying or browser shortcuts.
const artSelector = '[data-studio-artwork]';
const artSurfaceSelector = '.studio-artwork-surface';
function protectArtwork(image) {
 image.setAttribute('data-studio-artwork', '');
 image.draggable = false;
 image.parentElement?.classList.add('studio-artwork-surface');
}
for (const image of document.querySelectorAll('img')) {
 if (works.some(work => image.getAttribute('src') === work.image)) protectArtwork(image);
}
function isArtworkTarget(target) {
 return target instanceof Element && Boolean(target.closest(artSelector + ',' + artSurfaceSelector));
}
let artworkNotice;
function explainImageRights() {
 if (!artworkNotice) {
  artworkNotice = document.createElement('p');
  artworkNotice.className = 'studio-artwork-notice';
  artworkNotice.setAttribute('role', 'status');
 }
 const container = closeup?.open ? closeup : dialog?.open ? dialog : document.body;
 if (artworkNotice.parentElement !== container) container.append(artworkNotice);
 artworkNotice.textContent = 'Artwork © Uriel Alexander. Please contact the studio for image permission.';
}
document.addEventListener('contextmenu', event => {
 if (!isArtworkTarget(event.target)) return;
 event.preventDefault(); explainImageRights();
});
document.addEventListener('dragstart', event => {
 if (isArtworkTarget(event.target)) { event.preventDefault(); explainImageRights(); }
});
document.addEventListener('copy', event => {
 if (event.target instanceof Element && event.target.closest('input,textarea,[contenteditable]:not([contenteditable="false"])')) return;
 const selection = window.getSelection();
 const includesArtwork = selection && Array.from({length:selection.rangeCount}, (_, i) => selection.getRangeAt(i))
  .some(range => Array.from(document.querySelectorAll(artSelector)).some(image => range.intersectsNode(image)));
 if (!isArtworkTarget(event.target) && !includesArtwork) return;
 // Preserve selected text, omitting embedded images from ordinary clipboard HTML.
 event.clipboardData?.setData('text/plain', selection?.toString() || 'Artwork © Uriel Alexander');
 event.preventDefault(); explainImageRights();
});
document.addEventListener('pointerdown', event => {
 if (artworkNotice && !isArtworkTarget(event.target)) artworkNotice.textContent = '';
});
// Paintings open in place. Fit shows all four edges; actual size uses the
// existing public photograph and native scrolling, including on touchscreens.
function setupCloseup() {
 if (!closeup || typeof closeup.showModal !== 'function') return null;
 const image = closeup.querySelector('#closeup-image');
 const stage = closeup.querySelector('#closeup-stage');
 const heading = closeup.querySelector('#closeup-title');
 const zoom = closeup.querySelector('#closeup-zoom');
 const close = closeup.querySelector('#closeup-close');
 const status = closeup.querySelector('#closeup-status');
 const hint = closeup.querySelector('#closeup-hint');
 const retry = closeup.querySelector('#closeup-retry');
 let opener, source, originalPicture;
 function fit() {
  stage.classList.remove('is-zoomed');
  stage.tabIndex = -1;
  hint.hidden = true;
  stage.scrollTop = stage.scrollLeft = 0;
  zoom.textContent = 'Zoom in';
 }
 function canZoom() {
  return image.complete && image.naturalWidth > 0 &&
   (image.naturalWidth > stage.clientWidth || image.naturalHeight > stage.clientHeight);
 }
 function measure() {
  if (!closeup.open) return;
  zoom.disabled = !canZoom();
  if (zoom.disabled) fit();
 }
 function syncImage() {
  if (!closeup.open) return;
  const failed = image.complete && !image.naturalWidth;
  image.hidden = !image.complete || failed;
  status.textContent = failed ? 'The painting could not be loaded.' : image.complete ? '' : 'Loading painting…';
  retry.hidden = !failed;
  if (image.complete && image.naturalWidth && originalPicture?.src === source &&
      originalPicture.complete && !originalPicture.naturalWidth) originalPicture.src = source;
  measure();
 }
 function toggleZoom() {
  if (!canZoom()) return;
  if (stage.classList.contains('is-zoomed')) { fit(); zoom.focus({preventScroll:true}); return; }
  stage.classList.add('is-zoomed');
  stage.tabIndex = 0;
  hint.hidden = false;
  zoom.textContent = 'Fit painting';
  stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
  stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
  stage.focus({preventScroll:true});
 }
 image.addEventListener('load', syncImage);
 image.addEventListener('error', syncImage);
 zoom.addEventListener('click', toggleZoom);
 image.addEventListener('click', () => { if (!stage.classList.contains('is-zoomed')) toggleZoom(); });
 close.addEventListener('click', () => closeup.close());
 retry.addEventListener('click', () => {
  close.focus({preventScroll:true}); image.src = source; syncImage();
 });
 closeup.addEventListener('close', () => {
  if (closeup.open) return;
  fit(); image.removeAttribute('src');
  if (artworkNotice) artworkNotice.textContent = '';
  if (opener?.isConnected) opener.focus({preventScroll:true});
  opener = originalPicture = null;
 });
 closeup.addEventListener('keydown', event => {
  if (event.key !== 'Tab') return;
  const stops = [zoom, close, stage, retry].filter(el => !el.disabled && !el.hidden && el.tabIndex >= 0);
  const first = stops[0], last = stops[stops.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
 });
 if (typeof ResizeObserver === 'function') new ResizeObserver(measure).observe(stage);
 else window.addEventListener('resize', measure);
 return (trigger, picture, title) => {
  if (closeup.open || !picture) return;
  opener = trigger; originalPicture = picture; source = picture.src;
  heading.textContent = title;
  image.alt = picture.alt;
  fit(); image.hidden = true; zoom.disabled = true; retry.hidden = true;
  status.textContent = 'Loading painting…';
  closeup.showModal(); close.focus({preventScroll:true});
  image.src = source; syncImage();
 };
}
const openCloseup = setupCloseup();
const inlineView = document.querySelector('.studio-inline-view');
if (openCloseup && inlineView) {
 const summary = inlineView.querySelector('summary');
 const trigger = document.createElement('button');
 const title = document.getElementById('work-title').textContent;
 trigger.type = 'button'; trigger.className = summary.className;
 trigger.setAttribute('aria-label', 'Enlarge painting: ' + title);
 trigger.setAttribute('aria-haspopup', 'dialog');
 trigger.append(...Array.from(summary.childNodes));
 inlineView.replaceWith(trigger);
 trigger.addEventListener('click', () => openCloseup(trigger, trigger.querySelector('img'), title));
}
// Keep the built, linked gallery if data or native dialogs are unavailable.
if(grid && works.length && dialog && typeof dialog.showModal === 'function'){
 const galleryWorks = [...works].sort((a,b)=>Number(b.originalAvailable===true)-Number(a.originalAvailable===true));
 const filters = document.querySelector('.filter-row');
 const status = document.querySelector('#gallery-status');
 let shown = [...galleryWorks],currentIndex = 0,lastFocus=null;
 filters.hidden=works.length===0;
 const img = document.getElementById('dialog-image');
 const enlarge = document.getElementById('dialog-enlarge');
 const imageStatus = document.getElementById('dialog-image-status');
 let displayedWork;
 function updateOverviewImage() {
  if (!displayedWork) return;
  const ready = img.complete && img.naturalWidth > 0;
  const failed = img.complete && !ready;
  img.hidden = !ready;
  imageStatus.hidden = ready;
  imageStatus.textContent = ready ? '' : failed ? 'The painting could not be loaded.' : 'Loading painting…';
  enlarge.querySelector('.studio-enlarge-label').textContent = failed ? 'Retry in enlarged viewer' : 'Enlarge painting';
  enlarge.setAttribute('aria-label',(failed ? 'Retry painting: ' : 'Enlarge painting: ')+displayedWork.title);
 }
 img.addEventListener('load',updateOverviewImage);
 img.addEventListener('error',updateOverviewImage);
 const dialogTitle=document.getElementById('dialog-title');
 const dialogLink=document.getElementById('dialog-inquire');
 const dialogDetails=document.getElementById('dialog-details');
 const dialogDescription=document.getElementById('dialog-description');
 const label = work => [work.year,work.medium,work.dimensions].filter(Boolean).join(' · ');
 const availability = work => typeof work.originalAvailable==='boolean' ?
  (work.originalAvailable ? 'Original inquiries welcome' : 'Original unavailable') : '';
 const inquiry = work => '/contact?topic='+(work.originalAvailable===false?'general':'artwork')+'&work='+encodeURIComponent(work.title);
 const inquiryLabel = work => work.originalAvailable===false ? 'Contact the studio ↗' : 'Inquire about this work ↗';
 function selectImage(index){
  if(!shown.length) return;
  currentIndex=(index+shown.length)%shown.length;
  const work=shown[currentIndex];
  displayedWork=work;
  img.src='/'+work.image;img.alt=work.alt||work.title+' by Uriel Alexander';
  updateOverviewImage();
  img.width=work.imageWidth;img.height=work.imageHeight;
  protectArtwork(img);
  dialogTitle.textContent=work.title;dialogLink.href=inquiry(work);dialogLink.textContent=inquiryLabel(work);
  const pageLink = document.getElementById('dialog-artwork-page');
  if (pageLink) { pageLink.href = artworkPage(work); pageLink.setAttribute('aria-label','View '+work.title+': complete painting and details'); }
  dialogDetails.replaceChildren(...detailsFor(work).map(([name, detail]) => {
   const row=document.createElement('div'),term=document.createElement('dt'),value=document.createElement('dd');
   row.className='launch-work-detail';term.textContent=name;value.textContent=String(detail);
   if(name==='Original')value.id='dialog-availability';
   if(name==='Status')value.id='dialog-condition';
   row.append(term,value);return row;
  }));
  dialogDescription.textContent=work.description||'';dialogDescription.hidden=!work.description;
  document.getElementById('dialog-story').hidden=!work.description;
  dialog.scrollTop=0;
 }
 function openImage(index,trigger){
  if(!dialog || typeof dialog.showModal!=='function')return;
  lastFocus=trigger;selectImage(index);dialog.showModal();document.getElementById('dialog-close').focus();
 }
 document.getElementById('dialog-close')?.addEventListener('click',()=>dialog.close());
 enlarge.addEventListener('click',()=>{const work=shown[currentIndex];if(openCloseup)openCloseup(enlarge,img,work.title);else location.assign(artworkPage(work));});
 document.getElementById('dialog-next')?.addEventListener('click',()=>selectImage(currentIndex+1));
 document.getElementById('dialog-prev')?.addEventListener('click',()=>selectImage(currentIndex-1));
 dialog?.addEventListener('close',()=>{if(lastFocus?.isConnected)lastFocus.focus();lastFocus=null});
 dialog?.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 dialog?.addEventListener('keydown',e=>{
  if(e.key==='Tab'){
   const first=document.getElementById('dialog-close'),last=document.getElementById('dialog-next');
   const active=document.activeElement;
   if(e.shiftKey&&(active===first||active===dialog)){e.preventDefault();last.focus()}
   else if(!e.shiftKey&&(active===last||active===dialog)){e.preventDefault();first.focus()}
  }
  if(e.key==='ArrowRight'){e.preventDefault();selectImage(currentIndex+1)}
  if(e.key==='ArrowLeft'){e.preventDefault();selectImage(currentIndex-1)}
 });
 function render(category){
  shown=galleryWorks.filter(w=>category==='all'||(category==='originals' ? w.originalAvailable===true : Array.isArray(w.categories)&&w.categories.includes(category)));
  grid.replaceChildren();
  status.textContent=shown.length?shown.length+(shown.length===1?' painting':' paintings'):'No paintings match this selection.';
  shown.forEach((work,index)=>{
   const card=document.createElement('article');card.className='art-card launch-art-card';
   if(work.originalAvailable===true)card.setAttribute('data-original-inquiry','');
   const open=document.createElement('button');open.type='button';open.className='launch-art-image-button';open.setAttribute('aria-label','View complete painting: '+work.title);
   const photo=document.createElement('img');photo.className='artwork-photo';photo.src='/'+work.image;photo.alt=work.alt||work.title+' by Uriel Alexander';photo.loading=index<2?'eager':'lazy';photo.decoding='async';
   photo.width=work.imageWidth;photo.height=work.imageHeight;
   photo.setAttribute('data-studio-artwork','');photo.draggable=false;open.classList.add('studio-artwork-surface');
   photo.addEventListener('error',()=>{const notice=document.createElement('span');notice.className='image-notice';notice.textContent='Artwork photograph temporarily unavailable.';photo.replaceWith(notice)},{once:true});
   const zoom=document.createElement('span');zoom.className='launch-art-zoom';zoom.textContent='View full artwork & details ↗';open.append(photo,zoom);
   open.addEventListener('click',()=>openImage(index,open));
   const meta=document.createElement('div');meta.className='art-meta';
   const text=document.createElement('div'),title=document.createElement('h2'),detail=document.createElement('p'),original=document.createElement('p'),link=document.createElement('a');
   title.className='art-title';title.textContent=work.title;detail.className='art-details';
   detail.textContent=label(work)||'Original artwork · Uriel Alexander';
   original.className='art-details launch-art-availability';original.textContent=availability(work);original.hidden=!original.textContent;
   const pageLink=document.createElement('a');pageLink.href=artworkPage(work);pageLink.className='studio-artwork-page-link';pageLink.textContent='Artwork page ↗';pageLink.setAttribute('aria-label','View '+work.title+': complete painting and details');
   text.append(title,detail,original);link.href=inquiry(work);link.className='launch-art-inquire';link.textContent=inquiryLabel(work);meta.append(text,pageLink,link);card.append(open,meta);grid.append(card);
  });
 }
 filters.addEventListener('click',e=>{
  const button=e.target.closest('button[data-filter]');if(!button)return;
  for(const b of filters.querySelectorAll('button[data-filter]')){const active=b===button;b.classList.toggle('is-active',active);b.setAttribute('aria-pressed',String(active))}
  render(button.dataset.filter);
 });
 render('all');
 const requested=new URLSearchParams(location.search).get('work');
 const position=shown.findIndex(w=>w.title===requested);
 if(position>=0){const btn=grid.querySelectorAll('.launch-art-image-button')[position];if(btn)openImage(position,btn)}
}

// The native Cloudflare handler processes HTML forms. Do not intercept the POST or fake a successful submission.
const form = document.querySelector('#inquiry-form');
if (form) {
  const params = new URLSearchParams(location.search);
  const topic = params.get('topic');
  if (['commission','artwork','prints','collaboration','general'].includes(topic)) form.elements.topic.value = topic;
  const work = params.get('work');
  const known = Array.isArray(data.artworks) && data.artworks.some(item => item.title === work);
  if (work && known) form.elements.message.value = 'I am interested in “' + work + '”.\n\n';
}

// Prevent an unsightly broken-image icon before web photographs are uploaded.
for (const image of document.querySelectorAll('.artwork-managed-image')) {
  image.addEventListener('error', () => {
    const notice = document.createElement('span');
    notice.className = 'home-image-unavailable';
    notice.textContent = 'Artwork image being prepared';
    image.replaceWith(notice);
  }, { once: true });
}
