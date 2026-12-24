const select = s => document.querySelector(s);
const menu = select('#menu');
function toggle(open) {
  menu.setAttribute('aria-expanded',open);
  select('nav').classList.toggle('open',open);
}
menu.onclick = () => toggle(menu.getAttribute('aria-expanded') !== 'true');
document.addEventListener('click', e => { if (!menu.contains(e.target)) toggle(false); });
document.addEventListener('keydown', e => { if(e.key==='Escape') toggle(false); });
const photos = [
  ['welcome',select('#heroPhoto').alt],
  ['protocol','Zayelle protocol team at a formal reception'],
  ['registration','The registration desk at the Global Off-Grid Solar Forum']
];
let page = 0;
document.querySelectorAll('.arrows button').forEach((button,i) => {
  button.onclick = () => {
    page = (page + (i ? 1 : -1) + photos.length) % photos.length;
    const photo = select('#heroPhoto');
    photo.src = ''+photos[page][0]+'.webp';
    photo.alt = photos[page][1];
    select('#count').textContent = '0'+(page+1);
    select('.track').style.setProperty('--length',(page+1)*100/3+'%');
  };
});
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
