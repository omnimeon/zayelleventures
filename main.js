const select = s => document.querySelector(s);
const menu = select('#menu');
function toggle(open) {
  menu.setAttribute('aria-expanded',open);
  select('nav').classList.toggle('open',open);
}
menu.onclick = () => toggle(menu.getAttribute('aria-expanded') !== 'true');
document.addEventListener('click', e => { if (!menu.contains(e.target)) toggle(false); });
document.addEventListener('keydown', e => { if(e.key==='Escape') toggle(false); });
const slides = [...document.querySelectorAll('.hero-slide')];
const toggleButton = select('#slideToggle');
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const interval = 6500;
let page = 0;
let playing = !motion.matches;
let timer;
function schedule() {
  clearTimeout(timer);
  if (playing && !document.hidden && slides.length > 1) {
    timer = setTimeout(() => showSlide(page + 1), interval);
  }
}
function showSlide(next) {
  page = (next + slides.length) % slides.length;
  slides.forEach((slide,index) => slide.classList.toggle('is-active',index === page));
  select('#count').textContent = String(page + 1).padStart(2,'0');
  schedule();
}
function updatePlayback() {
  toggleButton.setAttribute('aria-label',playing ? 'Pause slideshow' : 'Play slideshow');
  toggleButton.querySelector('span').textContent = playing ? 'Ⅱ' : '▶';
  schedule();
}
select('#total').textContent = String(slides.length).padStart(2,'0');
select('#prevSlide').onclick = () => showSlide(page - 1);
select('#nextSlide').onclick = () => showSlide(page + 1);
toggleButton.onclick = () => { playing = !playing; updatePlayback(); };
document.addEventListener('visibilitychange',schedule);
motion.addEventListener('change',e => { if(e.matches){ playing = false; updatePlayback(); } });
updatePlayback();
const dialog = select('dialog');
document.querySelectorAll('figure button').forEach(b => {
  b.setAttribute('aria-label','Enlarge photo of '+b.firstElementChild.alt);
  b.onclick = () => {
    select('dialog img').src = b.firstElementChild.src;
    select('dialog img').alt = b.firstElementChild.alt;
    dialog.showModal();
  };
});
dialog.onclick = () => dialog.close();
