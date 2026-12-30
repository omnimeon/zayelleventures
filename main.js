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
const interval = 4500;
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
dialog.querySelector('button').onclick = () => dialog.close();
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

/* The Cloudflare site submits directly; GitHub Pages and local files prepare an email. */
const bookingForm = select('#bookingForm');
if (bookingForm) {
  const floatingContact = select('.whatsapp-float');
  if (floatingContact && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      floatingContact.classList.toggle('booking-in-view', entries[0].isIntersecting);
    });
    observer.observe(select('#booking'));
  }
  const preview = document.documentElement.dataset.bookingMode === 'email-draft' || !['https://zayelleventures.com','https://www.zayelleventures.com'].includes(location.origin);
  const sendPanel = select('#bookingSend');
  const sendEmail = select('#bookingEmail');
  const status = select('#bookingStatus');
  const buttonLabel = select('#bookingButtonLabel');
  const submit = bookingForm.querySelector('button[type=submit]');
  const dateInput = bookingForm.elements.date;
  const phoneInput = bookingForm.elements.phone;
  const todayParts = new Intl.DateTimeFormat('en-GB', {timeZone:'Africa/Nairobi',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const part = name => todayParts.find(p => p.type === name).value;
  dateInput.min = [part('year'),part('month'),part('day')].join('-');
  if (preview) {
    select('.booking-description').textContent = 'Fill in your details, then send the prepared request through your email app.';
    buttonLabel.textContent = 'Prepare booking request';
  }
  const idleLabel = buttonLabel.textContent;
  function showStatus(message, state = '') {
    status.textContent = message;
    status.dataset.state = state;
  }
  function clearPreparedRequest() {
    sendPanel.hidden = true;
    sendEmail.removeAttribute('href');
    showStatus('');
  }
  bookingForm.addEventListener('input', () => {
    phoneInput.setCustomValidity('');
    clearPreparedRequest();
  });
  bookingForm.addEventListener('change', clearPreparedRequest);
  bookingForm.addEventListener('submit', async e => {
    e.preventDefault();
    if (submit.disabled) return;
    const fields = Object.fromEntries(new FormData(bookingForm).entries());
    const value = name => String(fields[name] || '').trim();
    const phone = value('phone');
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15 || !/^\+?[0-9 .()\-]+$/.test(phone)) {
      phoneInput.setCustomValidity('Please enter a valid phone number.');
      phoneInput.reportValidity();
      return;
    }
    if (!bookingForm.reportValidity()) return;
    clearPreparedRequest();
    if (preview) {
      const eventDate = new Intl.DateTimeFormat('en-KE', {year:'numeric',month:'long',day:'numeric',timeZone:'Africa/Nairobi'}).format(new Date(value('date')+'T12:00:00+03:00'));
      const message = [
        'Hello Zayelle Ventures, I would like to enquire about booking your services.',
        '', 'Full name: '+value('name'), 'Organisation: '+(value('organisation') || 'Individual / not specified'),
        'Email: '+value('email'), 'Telephone: '+phone, 'Service required: '+value('service'),
        'Preferred date: '+eventDate, 'Event location: '+value('location'),
        'No. of personnel required: '+(value('personnel') || 'To be confirmed'),
        '', 'Please confirm availability and advise on the next steps. Thank you.'
      ].join('\r\n');
      sendEmail.href = 'mailto:info@zayelleventures.com?subject='+encodeURIComponent('Booking enquiry – '+value('service'))+'&body='+encodeURIComponent(message);
      showStatus('Your email is ready. Open your email app and tap Send to complete your enquiry.');
      sendPanel.hidden = false;
      sendEmail.focus({preventScroll:true});
      sendPanel.scrollIntoView({block:'nearest',behavior:motion.matches?'instant':'smooth'});
      return;
    }

    submit.disabled = true;
    bookingForm.setAttribute('aria-busy','true');
    buttonLabel.textContent = 'Submitting…';
    const inputs = [...bookingForm.querySelectorAll('input,select,textarea')];
    inputs.forEach(input => input.disabled = true);
    showStatus('Sending your enquiry…');
    try {
      const response = await fetch(bookingForm.action, {
        method:'POST', credentials:'same-origin', redirect:'error', cache:'no-store',
        headers:{'Content-Type':'application/json','Accept':'application/json'},
        body:JSON.stringify(fields), signal:typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(30000) : undefined
      });
      const result = await response.json();
      if (!response.ok || result.ok !== true) {
        showStatus(typeof result.message === 'string' ? result.message : 'We could not send your enquiry. Please try again or email us directly.', 'error');
        return;
      }
      bookingForm.reset();
      showStatus('Thank you! Your enquiry has been sent. Our team will be in touch to confirm availability.', 'success');
    } catch (_) {
      showStatus('We could not confirm your submission. Please email us directly or try again.', 'error');
    } finally {
      inputs.forEach(input => input.disabled = false);
      submit.disabled = false;
      buttonLabel.textContent = idleLabel;
      bookingForm.removeAttribute('aria-busy');
    }
  });
}

