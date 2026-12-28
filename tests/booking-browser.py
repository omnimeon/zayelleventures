from playwright.sync_api import sync_playwright
from pathlib import Path
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from urllib.parse import urlparse,parse_qs
import json,mimetypes
root=Path(__file__).resolve().parents[1]
artifacts=root/'qa-artifacts'; artifacts.mkdir(exist_ok=True)
date=(datetime.now(ZoneInfo('Africa/Nairobi'))+timedelta(days=2)).date().isoformat()
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,args=['--no-sandbox'])
 for width in [1440,1024,390,320]:
  for preview in [True,False]:
   page=browser.new_page(viewport={'width':width,'height':900}, reduced_motion='reduce')
   error=[]; calls=[]; fail=[True]
   page.on('pageerror',lambda e:error.append(str(e)))
   def route(r):
    url=urlparse(r.request.url)
    if url.path.endswith('/api/booking.php'):
     calls.append(r.request.post_data_json)
     r.fulfill(status=503 if fail[0] else 200,content_type='application/json',body=json.dumps({'ok':not fail[0],'message':'Could not send. Try again.' if fail[0] else 'Sent'}));return
    name=url.path.split('/')[-1] or 'index.html'
    file=root/name
    if file.is_file():r.fulfill(status=200,content_type=mimetypes.guess_type(str(file))[0] or 'application/octet-stream',body=file.read_bytes())
    else:r.fulfill(status=404,body='')
   page.route('**/*',route)
   page.goto('https://omnimeon.github.io/zayelleventures/' if preview else 'https://zayelle.example/')
   if preview:
    assert page.locator('.hero h1').inner_text().replace('\n',' ') == 'Driven by Service, Defined by Excellence.'
    assert page.locator('.hero-slide').count()==3
    hero_sources=page.locator('.hero-slide').evaluate_all('(images)=>images.map(i=>i.getAttribute("src"))')
    gallery_sources=page.locator('#work figure img').evaluate_all('(images)=>images.map(i=>i.getAttribute("src"))')
    assert len(gallery_sources)==18 and len(set(gallery_sources))==18
    assert not set(hero_sources)&set(gallery_sources)
    assert hero_sources[1]=='hero-client-ushers.webp'
    assert page.locator('.hero-slide').nth(1).evaluate('(img)=>{const s=getComputedStyle(img);const m=new DOMMatrix(s.transform);return s.objectFit==="cover" && Math.abs(Math.hypot(m.a,m.b)-1)<.001 && Math.abs(Math.atan2(m.b,m.a)*180/Math.PI+.45)<.05}')
    assert page.locator('.hero-slide').evaluate_all('(imgs)=>imgs.every(img=>{const s=getComputedStyle(img);const m=new DOMMatrix(s.transform);const roll=Math.atan2(m.b,m.a)*180/Math.PI;return s.objectFit==="cover" && Math.abs(roll)<1})')
    assert page.locator('.hero-slide').nth(1).evaluate('(img)=>{const p=img.parentElement.getBoundingClientRect();const r=img.getBoundingClientRect();return Math.abs((r.left+r.right)/2-(p.left+p.right)/2)<2}')
    for selector in ['header a[href="#booking"]','.hero a[href="#booking"]']:
     cta=page.locator(selector)
     assert cta.locator('.cta-arrow').inner_text()=='↓'
     cta.click()
     assert page.evaluate('location.hash')=='#booking'
     assert page.locator('#booking').evaluate('(e)=>e.getBoundingClientRect().top >= -5 && e.getBoundingClientRect().top < innerHeight * .5')
     page.evaluate('window.scrollTo({top:0,behavior:"instant"})')
    assert page.locator('.booking-prepare .cta-arrow').inner_text()=='→'
    assert page.locator('#work .gallery-group').first.locator('figure').count()==8
    assert page.locator('.social-links a').count()==3
    assert page.locator('.social-links a').evaluate_all('(links)=>links.map(a=>a.href)')==['https://www.instagram.com/zayelleventures/','https://www.facebook.com/profile.php?id=61575104482711','https://www.tiktok.com/@zayelleventures']
    assert page.locator('#services h2').inner_text()=='How can we support your next experience?'
    assert 'translation services' in page.locator('#about p').first.inner_text()
    assert page.locator('#about p').nth(1).inner_text()=='Founded by Patricia Chika, Zayelle Ventures is built on over a decade of industry experience, delivering exceptional event and hospitality solutions while championing youth empowerment through skills development and professional growth.'
    assert 'Brighter Monday Mall activation' in page.locator('figure:has(img[src="activation-promotion.webp"]) figcaption').inner_text()
    assert page.locator('nav .mobile-contact').is_hidden()
    desktop_contact=page.locator('header .desktop-contact')
    if width>760:
     assert desktop_contact.is_visible() and 'Contact Us' in desktop_contact.inner_text()
     assert desktop_contact.get_attribute('href')=='#contact'
     assert page.locator('header .header-actions').evaluate('(el)=>{const a=el.children[0].getBoundingClientRect(),b=el.children[1].getBoundingClientRect(),n=document.querySelector("header nav").getBoundingClientRect();return b.left>=a.right && Math.abs(a.top-b.top)<1 && n.right<=a.left && b.right<=innerWidth}')
     page.locator('header').screenshot(path=artifacts/f'desktop-header-{width}.png')
     desktop_contact.click()
     assert page.evaluate('location.hash')=='#contact'
     assert page.locator('#contact').evaluate('(e)=>Math.abs(e.getBoundingClientRect().top)<30')
     page.evaluate('window.scrollTo({top:0,behavior:"instant"})')
     if width==1024:
      page.set_viewport_size({'width':768,'height':900})
      assert page.locator('header .header-actions').evaluate('(el)=>{const a=el.children[0].getBoundingClientRect(),b=el.children[1].getBoundingClientRect(),n=document.querySelector("header nav").getBoundingClientRect(),brand=document.querySelector("header .brand").getBoundingClientRect();return b.left>=a.right && n.right<=a.left && brand.right<=n.left && b.right<=innerWidth}')
      page.locator('header').screenshot(path=artifacts/'desktop-header-768.png')
      page.set_viewport_size({'width':width,'height':900})
    else:
     assert desktop_contact.is_hidden()
    if width<=760:
     page.locator('#menu').click()
     cta=page.locator('nav .mobile-contact')
     assert cta.is_visible() and 'Contact Us' in cta.inner_text()
     page.screenshot(path=artifacts/f'menu-{width}.png')
     cta.click()
     assert page.evaluate('location.hash')=='#contact'
     assert page.locator('#menu').get_attribute('aria-expanded')=='false'
     assert page.locator('#contact').evaluate('(e)=>Math.abs(e.getBoundingClientRect().top)<30')
     page.evaluate('window.scrollTo({top:0,behavior:"instant"})')
    page.locator('img').evaluate_all('(images)=>images.forEach(i=>i.loading="eager")')
    page.wait_for_function('''()=>[...document.querySelectorAll(".hero-slide,#work figure img")].every(i=>i.complete && i.naturalWidth>0)''')
    page.locator('.hero-slide').evaluate_all('(images)=>Promise.all(images.map(i=>i.decode()))')
    page.mouse.move(width//2,0)
    for slide in range(3):
     assert page.locator('.hero-slide.is-active').get_attribute('src')==hero_sources[slide]
     page.locator('.hero-slide.is-active').evaluate('(img)=>img.decode()')
     page.wait_for_timeout(300)
     page.locator('.hero').screenshot(path=artifacts/f'hero-{width}-{slide+1}.png')
     page.locator('#nextSlide').click()
    if width==1440:
     page.locator('#slideToggle').click()
     page.wait_for_function("document.querySelector('#count').textContent==='02'", timeout=5500)
     page.locator('#slideToggle').click()
     assert page.locator('#slideToggle').get_attribute('aria-label')=='Play slideshow'
     page.locator('#prevSlide').click()
    if width in [1440,390]:
     for group_index, label in enumerate(['activations','events']):
      group=page.locator('#work .gallery-group').nth(group_index)
      group.locator('img').evaluate_all('(images)=>Promise.all(images.map(i=>i.decode()))')
      height=group.evaluate('(el)=>Math.ceil(el.getBoundingClientRect().height)+40')
      page.set_viewport_size({'width':width,'height':max(900,height)})
      group.scroll_into_view_if_needed()
      group.evaluate('(el)=>el.scrollIntoView({block:"start",behavior:"instant"})')
      page.wait_for_timeout(450)
      group.screenshot(path=artifacts/f'{label}-{width}.png')
     page.set_viewport_size({'width':width,'height':900})
    page.locator('#work figure button').first.click()
    page.locator('dialog[open]').wait_for(state='attached')
    page.wait_for_function('()=>document.querySelector("dialog img").naturalWidth > 0')
    assert page.locator('dialog').is_visible()
    assert page.locator('dialog img').get_attribute('src').endswith(gallery_sources[0])
    page.locator('dialog button').click()
   page.locator('#booking').scroll_into_view_if_needed()
   assert page.locator('#bookingWhatsApp').count()==0
   assert page.locator('.whatsapp-float').get_attribute('href')=='https://wa.me/254701635074'
   assert page.locator('#bookingForm').evaluate('(form)=>form.checkValidity()') == False
   for key,val in {'name':'Test Client','organisation':'Example Organisation','phone':'+254 700 000000','email':'test@example.com','date':date,'personnel':'10','location':'Nairobi'}.items():page.locator('[name='+key+']').fill(val)
   page.locator('[name=service]').select_option('Ushering & protocol')
   page.locator('[name=phone]').fill('bogus')
   page.locator('.booking-prepare').click()
   assert not page.locator('[name=phone]').evaluate('(el)=>el.validity.valid')
   page.locator('[name=phone]').fill('+254 700 000000')
   page.locator('.booking-prepare').click()
   if preview:
    page.locator('#bookingEmail').wait_for(state='visible')
    href=page.locator('#bookingEmail').get_attribute('href')
    assert href.startswith('mailto:zayelleventuresltd@gmail.com?')
    body=parse_qs(urlparse(href).query)['body'][0]
    assert all(x in body for x in ['Test Client','Organisation: Example Organisation','No. of personnel required: 10'])
    assert 'Expected guests' not in body and 'Additional requirements' not in body
    assert not calls
    page.locator('#booking').screenshot(path=artifacts/f'preview-{width}.png')
    page.locator('[name=name]').fill('Changed')
    assert page.locator('#bookingSend').is_hidden() and page.locator('#bookingEmail').get_attribute('href') is None
   else:
    page.locator('#bookingStatus[data-state=error]').wait_for()
    assert page.locator('[name=name]').input_value()=='Test Client'
    assert calls[0]['name']=='Test Client' and calls[0]['organisation']=='Example Organisation' and calls[0]['personnel']=='10'
    fail[0]=False
    page.locator('.booking-prepare').click()
    page.locator('#bookingStatus[data-state=success]').wait_for()
    assert len(calls)==2 and page.locator('[name=name]').input_value()==''
    assert page.locator('#bookingEmail').is_hidden()
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
   assert not error,error
   print(width,'preview' if preview else 'production mocked', 'passed')
   page.close()
 browser.close()

