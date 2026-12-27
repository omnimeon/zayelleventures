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

/* Prepare an enquiry locally; clients choose a channel and send in their own app. */
const bookingForm = select('#bookingForm');
if (bookingForm) {
  const sendPanel = select('#bookingSend');
  const sendWa = select('#bookingWhatsApp');
  const sendEmail = select('#bookingEmail');
  const status = select('#bookingStatus');
  const dateInput = bookingForm.elements.date;
  const phoneInput = bookingForm.elements.phone;
  const todayParts = new Intl.DateTimeFormat('en-GB', {timeZone:'Africa/Nairobi',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const part = name => todayParts.find(p => p.type === name).value;
  dateInput.min = [part('year'),part('month'),part('day')].join('-');
  function invalidatePreparedRequest() {
    sendPanel.hidden = true;
    sendWa.removeAttribute('href');
    sendEmail.removeAttribute('href');
    status.textContent = '';
  }
  bookingForm.addEventListener('input', () => {
    phoneInput.setCustomValidity('');
    invalidatePreparedRequest();
  });
  bookingForm.addEventListener('change', invalidatePreparedRequest);
  bookingForm.addEventListener('submit', e => {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(bookingForm).entries());
    const value = name => String(fields[name] || '').trim();
    const phone = value('phone');
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15 || /[a-z]/i.test(phone)) {
      phoneInput.setCustomValidity('Please enter a valid phone number.');
      phoneInput.reportValidity();
      return;
    }
    if (!bookingForm.reportValidity()) return;
    const eventDate = new Intl.DateTimeFormat('en-KE', {year:'numeric',month:'long',day:'numeric',timeZone:'Africa/Nairobi'}).format(new Date(value('date')+'T12:00:00+03:00'));
    const message = [
      'Hello Zayelle Ventures, I would like to enquire about booking your services.',
      '',
      'Name: '+value('name'),
      'Phone: '+phone,
      'Email: '+value('email'),
      'Service: '+value('service'),
      'Event date: '+eventDate,
      'Event location: '+value('location'),
      'Expected guests: '+(value('guests') || 'To be confirmed'),
      'Additional requirements: '+(value('notes') || 'None'),
      '',
      'Please confirm availability and advise on the next steps. Thank you.'
    ].join('\n');
    sendWa.href = 'https://wa.me/254701635074?text='+encodeURIComponent(message);
    sendEmail.href = 'mailto:zayelleventuresltd@gmail.com?subject='+encodeURIComponent('Booking enquiry – '+value('service'))+'&body='+encodeURIComponent(message.replace(/\n/g,'\r\n'));
    status.textContent = 'Your request is ready. Open WhatsApp or your email app and tap Send. You can use both channels.';
    sendPanel.hidden = false;
    sendWa.focus({preventScroll:true});
    sendPanel.scrollIntoView({block:'nearest',behavior:motion.matches?'instant':'smooth'});
  });
}
