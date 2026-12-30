const ORIGINS = new Set(['https://zayelleventures.com', 'https://www.zayelleventures.com']);
const RECIPIENT = 'zayelleventuresltd@gmail.com';
const SENDER = 'info@zayelleventures.com';
const MAX_BYTES = 12288;
const SERVICES = new Set([
  'Ushering & protocol', 'Event planning & coordination', 'Brand activations',
  'Meet & assist', 'Concierge & VIP services', 'Transport & accommodation',
  'Professional staffing', 'Translation & interpretation', 'Multiple services / Other'
]);
const LENGTHS = {name:100, organisation:160, email:120, phone:35, service:100, date:10, personnel:6, location:150, website:100};
const REQUIRED = ['name', 'email', 'phone', 'service', 'date', 'location'];
class BookingError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function json(status, message, extra = {}) {
  return new Response(JSON.stringify({ok:status === 200, message}), {
    status, headers: {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer', 'X-Robots-Tag':'noindex', ...extra}
  });
}
async function readJson(request) {
  const size = Number(request.headers.get('Content-Length') || 0);
  if (size > MAX_BYTES) throw new BookingError(413, 'Your enquiry is too long.');
  if (!request.body) throw new BookingError(400, 'Invalid request.');
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', {fatal:true});
  let count = 0, raw = '';
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      count += value.byteLength;
      if (count > MAX_BYTES) {
        await reader.cancel();
        throw new BookingError(413, 'Your enquiry is too long.');
      }
      raw += decoder.decode(value, {stream:true});
    }
    raw += decoder.decode();
    return JSON.parse(raw);
  } catch (error) {
    if (error instanceof BookingError) throw error;
    throw new BookingError(400, 'Invalid request.');
  } finally { reader.releaseLock(); }
}
function nairobiToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone:'Africa/Nairobi', year:'numeric', month:'2-digit', day:'2-digit'
  }).formatToParts(now);
  return ['year','month','day'].map(type=>parts.find(p=>p.type===type).value).join('-');
}
export function validate(data, now = new Date()) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new BookingError(400, 'Invalid request.');
  const fields = {};
  for (const [key,max] of Object.entries(LENGTHS)) {
    const value = data[key] ?? '';
    if (typeof value !== 'string' || value.length > max || /[\u0000-\u001f\u007f\u2028\u2029]/u.test(value)) {
      throw new BookingError(422, 'Please check the information you entered.');
    }
    fields[key] = value.trim();
  }
  if (fields.website) throw new BookingError(422, 'Please check the information you entered.');
  if (REQUIRED.some(key=>!fields[key])) throw new BookingError(422, 'Please fill in all required fields.');
  const phoneDigits = fields.phone.replace(/\D/g,'');
  if (!/^\+?[0-9 .()\-]+$/.test(fields.phone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
    throw new BookingError(422, 'Please enter a valid phone number.');
  }
  if (!/^[A-Z0-9.!#$%&'*+/=?^_~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i.test(fields.email) ||
      fields.email.split('@')[0].length > 64 || fields.email.split('@')[0].startsWith('.') ||
      fields.email.split('@')[0].endsWith('.') || fields.email.includes('..')) {
    throw new BookingError(422, 'Please enter a valid email address.');
  }
  if (!SERVICES.has(fields.service)) throw new BookingError(422, 'Please select a service.');
  const date = new Date(fields.date+'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.date) || !Number.isFinite(date.valueOf()) ||
      date.toISOString().slice(0,10) !== fields.date || fields.date < nairobiToday(now)) {
    throw new BookingError(422, 'Please select a valid event date that is not in the past.');
  }
  if (fields.personnel && (!/^\d{1,6}$/.test(fields.personnel) || Number(fields.personnel) < 1 || Number(fields.personnel) > 100000)) {
    throw new BookingError(422, 'Please enter a valid number of personnel.');
  }
  delete fields.website;
  return fields;
}
function message(fields) {
  const date = new Intl.DateTimeFormat('en-KE', {
    timeZone:'Africa/Nairobi', year:'numeric', month:'long', day:'numeric'
  }).format(new Date(fields.date+'T12:00:00+03:00'));
  return [
    'New booking enquiry from the Zayelle Ventures website', '',
    'Full name: '+fields.name,
    'Organisation: '+(fields.organisation || 'Individual / not specified'),
    'Email: '+fields.email,
    'Telephone: '+fields.phone,
    'Service required: '+fields.service,
    'Preferred date: '+date,
    'Event location: '+fields.location,
    'No. of personnel required: '+(fields.personnel || 'To be confirmed'),
    '', 'Reply to this email to contact the person who submitted the enquiry.'
  ].join('\n');
}
async function handleBooking(request, env, url) {
  if (request.method !== 'POST') return json(405,'Method not allowed.',{Allow:'POST'});
  if (!ORIGINS.has(url.origin) || request.headers.get('Origin') !== url.origin ||
      (request.headers.has('Sec-Fetch-Site') && request.headers.get('Sec-Fetch-Site') !== 'same-origin')) {
    return json(403,'Please submit your enquiry from the Zayelle website.');
  }
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) {
    return json(415,'Unsupported request format.');
  }
  try {
    // Validate before hitting the mail service or global quota.
    const fields = validate(await readJson(request));
    const ip = request.headers.get('CF-Connecting-IP');
    if (!ip) return json(403,'Please submit your enquiry from the Zayelle website.');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip));
    const key = Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    if (!(await env.BOOKING_IP_LIMIT.limit({key})).success ||
        !(await env.BOOKING_TOTAL_LIMIT.limit({key:'booking'})).success) {
      return json(429,'Too many enquiries. Please try again in a minute or email us directly.',{'Retry-After':'60'});
    }
    // The binding also restricts the destination. Never send to an address supplied by a visitor.
    await env.BOOKING_EMAIL.send({
      from:{email:SENDER,name:'Zayelle Ventures website'},
      to:RECIPIENT,
      replyTo:fields.email,
      subject:'New booking enquiry – '+fields.service,
      text:message(fields)
    });
    return json(200,'Your booking enquiry has been submitted.');
  } catch (error) {
    if (error instanceof BookingError) return json(error.status,error.message);
    // Never log form values, email body, or provider error text.
    console.error('Booking delivery or rate limit service unavailable', {code:typeof error?.code === 'string' && /^E_[A-Z_]+$/.test(error.code) ? error.code : 'UNAVAILABLE'});
    return json(503,'We could not confirm your enquiry was sent. Please email us directly or try again.');
  }
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/booking') return handleBooking(request,env,url);
    if (url.pathname.startsWith('/api/')) return json(404,'Not found.');
    const isRead = request.method === 'GET' || request.method === 'HEAD';
    const canonicalHost = 'zayelleventures.com';
    const isHomeAlias = ['/index', '/index.html', '/index/'].includes(url.pathname);
    // Canonicalize page and discovery URLs; do not redirect booking POSTs or disrupt existing assets.
    if (isRead && ORIGINS.has(url.origin) &&
        (isHomeAlias || (url.hostname === 'www.'+canonicalHost && ['/', '/robots.txt', '/sitemap.xml'].includes(url.pathname)))) {
      url.hostname = canonicalHost;
      if (isHomeAlias) url.pathname = '/';
      return new Response(null, {status:301, headers:{Location:url.toString(), 'Cache-Control':'public, max-age=300'}});
    }
    // Public Workers preview hosts remain crawlable but not indexable. GitHub Pages uses the source noindex meta tag.
    if (url.hostname !== canonicalHost && url.pathname === '/robots.txt' && isRead) {
      return new Response(request.method === 'HEAD' ? null : 'User-agent: *\nAllow: /\nDisallow: /api/\n',
        {headers:{'Content-Type':'text/plain; charset=utf-8','X-Robots-Tag':'noindex'}});
    }
    const response = await env.ASSETS.fetch(request);
    if (url.hostname !== canonicalHost && (response.headers.get('Content-Type')?.includes('text/html') || url.pathname === '/sitemap.xml')) {
      const preview = new Response(response.body, response);
      preview.headers.set('X-Robots-Tag','noindex');
      return preview;
    }
    return response;
  }
};

