(function(){
'use strict';
if(typeof module!=='undefined'&&module.exports&&typeof document==='undefined'){module.exports={appUrl:appUrl};return}
var $=function(id){return document.getElementById(id)};

function esc(s){var d=document.createElement('div');d.textContent=s;return d.innerHTML}

// App deep links: on phones, open the dedicated app first; fall back to the web URL.
// Android uses intent:// with browser_fallback_url; iOS uses the app scheme with a timer fallback.
function appUrl(name,web,ua){
  ua=ua||'';var enc=encodeURIComponent(web);
  var android=/Android/i.test(ua),ios=/iPhone|iPad|iPod/i.test(ua);
  if(name==='Instagram'){
    var u=(web.match(/instagram\.com\/([^\/?#]+)/)||[])[1]||'prayagijanseva';
    if(android)return 'intent://user?username='+u+'#Intent;scheme=instagram;package=com.instagram.android;S.browser_fallback_url='+enc+';end';
    if(ios)return 'instagram://user?username='+u;
  }
  if(name==='Facebook'){
    if(android)return 'intent://facewebmodal/f?href='+enc+'#Intent;scheme=fb;package=com.facebook.katana;S.browser_fallback_url='+enc+';end';
    if(ios)return 'fb://facewebmodal/f?href='+enc;
  }
  if(name==='Location'&&android){
    return web.replace(/^https?:\/\//,'intent://')+'#Intent;scheme=https;package=com.google.android.apps.maps;S.browser_fallback_url='+enc+';end';
  }
  return null;
}

function wireAppTap(a,target){
  a.addEventListener('click',function(e){
    e.preventDefault();
    var t=setTimeout(function(){window.location.href=a.href},1600);
    document.addEventListener('visibilitychange',function v(){
      if(document.hidden){clearTimeout(t);document.removeEventListener('visibilitychange',v)}
    });
    window.location.href=target;
  });
}

var IC={
WhatsApp:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1-.2.2-.6.8-.8 1-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4 0-.5.1-.7l.4-.5c.1-.2.1-.3 0-.5l-.8-1.9c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.3-.9.9-.9 2.2s.9 2.5 1.1 2.7c.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.5-.3z"/></svg>',
Call:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.6 10.8a15.6 15.6 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.2.4 2.4.6 3.7.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.9 21 3 13.1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.7.1.3 0 .7-.2 1l-2.3 2.1z"/></svg>',
Email:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm8 7L4 6v12h16V6l-8 5z"/></svg>',
Instagram:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c2.7 0 3 0 4.1.1 1.1.1 1.9.2 2.6.5.7.3 1.3.6 1.9 1.2.5.6.9 1.2 1.2 1.9.3.7.4 1.5.5 2.6.1 1.1.1 1.4.1 4.1s0 3-.1 4.1c-.1 1.1-.2 1.9-.5 2.6a5.2 5.2 0 0 1-3.1 3.1c-.7.3-1.5.4-2.6.5-1.1.1-1.4.1-4.1.1s-3 0-4.1-.1c-1.1-.1-1.9-.2-2.6-.5a5.2 5.2 0 0 1-3.1-3.1c-.3-.7-.4-1.5-.5-2.6C2 15 2 14.7 2 12s0-3 .1-4.1c.1-1.1.2-1.9.5-2.6.3-.7.6-1.3 1.2-1.9.6-.5 1.2-.9 1.9-1.2.7-.3 1.5-.4 2.6-.5C9 2 9.3 2 12 2zm0 1.8c-2.7 0-3 0-4 .1-1 .1-1.5.2-1.9.3-.5.2-.8.4-1.2.8-.4.4-.6.7-.8 1.2-.1.4-.2.9-.3 1.9-.1 1-.1 1.3-.1 4s0 3 .1 4c.1 1 .2 1.5.3 1.9.2.5.4.8.8 1.2.4.4.7.6 1.2.8.4.1.9.2 1.9.3 1 .1 1.3.1 4 .1s3 0 4-.1c1-.1 1.5-.2 1.9-.3.5-.2.8-.4 1.2-.8.4-.4.6-.7.8-1.2.1-.4.2-.9.3-1.9.1-1 .1-1.3.1-4s0-3-.1-4c-.1-1-.2-1.5-.3-1.9-.2-.5-.4-.8-.8-1.2a2.9 2.9 0 0 0-1.2-.8c-.4-.1-.9-.2-1.9-.3-1-.1-1.3-.1-4-.1zm0 3.1a5.1 5.1 0 1 1 0 10.2 5.1 5.1 0 0 1 0-10.2zm0 8.4a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6zm6.5-8.6a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 0 1 2.4 0z"/></svg>',
Facebook:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 21v-8h2.7l.4-3.2h-3.1V7.7c0-.9.3-1.6 1.7-1.6h1.5V3.2c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.7H7.8V13h2.7v8h3z"/></svg>',
Website:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm7.9 9h-3a15.6 15.6 0 0 0-1.3-5.4A8 8 0 0 1 19.9 11zM12 4.1c.8 1.1 1.7 3.1 1.9 6.9h-3.8c.2-3.8 1.1-5.8 1.9-6.9zM8.4 5.6A15.6 15.6 0 0 0 7.1 11h-3a8 8 0 0 1 4.3-5.4zM4.1 13h3c.2 2.4.7 4.2 1.3 5.4A8 8 0 0 1 4.1 13zM12 19.9c-.8-1.1-1.7-3.1-1.9-6.9h3.8c-.2 3.8-1.1 5.8-1.9 6.9zm3.6-1.5c.6-1.2 1.1-3 1.3-5.4h3a8 8 0 0 1-4.3 5.4z"/></svg>',
Location:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>'
};

fetch('link-config.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(cfg){
  document.title=cfg.shop+' - Links';
  $('tagline').textContent=cfg.tagline;
  var wa='https://wa.me/'+cfg.whatsapp+'?text='+encodeURIComponent('Namaste, mujhe jaankari chahiye.');
  var links=[
    ['WhatsApp',wa,'WhatsApp par baat karein',1],
    ['Call',cfg.call||cfg.landline,(cfg.call_label||'Call karein'),0],
    ['Email','mailto:'+cfg.email,cfg.email,0],
    ['Instagram',cfg.instagram,'@prayagijanseva',0],
    ['Facebook',cfg.facebook,'@prayagijanseva',0],
    ['Website',cfg.website,'Poori jaankari',0],
    ['Location',cfg.maps,'Naini, Prayagraj',0]
  ];
  $('links').innerHTML=links.map(function(l){
    return '<a class="link-btn'+(l[3]?' wa':'')+'" data-name="'+l[0]+'" href="'+l[1]+'" target="_blank" rel="noopener"><span class="ic">'+(IC[l[0]]||'')+'</span><span class="tx"><strong>'+l[0]+'</strong><span>'+l[2]+'</span></span></a>';
  }).join('');
  Array.prototype.forEach.call($('links').querySelectorAll('a'),function(a){
    var t=appUrl(a.getAttribute('data-name'),a.href,navigator.userAgent);
    if(t)wireAppTap(a,t);
  });
  var hrs=cfg.hours||[];
  if(hrs.length){
    var now=new Date(),dy=now.getDay(),mn=now.getHours()*60+now.getMinutes();
    var isOpen=dy!==0&&((mn>=570&&mn<840)||(mn>=990&&mn<1200));
    var hs=$('hours-status');
    hs.textContent=isOpen?'Abhi khula hai':'Abhi band hai';
    hs.className='hstatus '+(isOpen?'open':'closed');
    $('hours-list').innerHTML=hrs.map(function(h){
      return '<li class="hrow"><strong>'+esc(h.d)+'</strong><span>'+esc(h.t)+'</span></li>';
    }).join('');
  } else {
    $('hours').style.display='none';
  }
  var off=cfg.offers||[];
  if(off.length){
    $('offers-list').innerHTML=off.map(function(o){
      var chip=o.price?'<span class="chip">'+esc(o.price)+'</span>':'';
      return '<li class="offer"><div class="row"><strong>'+esc(o.title)+'</strong>'+chip+'</div><p>'+esc(o.text)+'</p></li>';
    }).join('');
  } else {
    $('offers').style.display='none';
  }
}).catch(function(){
  $('links').innerHTML='<p class="err">Links abhi load nahi ho paye. Thodi der baad try karein.</p>';
});

var f=$('doc-form'),out=$('doc-result'),sending=false;
f.addEventListener('submit',function(e){
  e.preventDefault();
  if(sending||!f.reportValidity())return;
  var file=f.attachment.files[0];
  if(file){
    if(!/\.(pdf|jpe?g|png)$/i.test(file.name)){out.textContent='Sirf PDF ya photo (JPG/PNG) bhejein.';return}
    if(file.size>8*1024*1024){out.textContent='File bahut badi hai. Chhoti file bhejein ya WhatsApp use karein.';return}
  }
  var data=new FormData(f);
  data.set('_subject','[Prayagi Link] '+(f.work.value||'inquiry')+' - '+(f.name.value||''));
  data.set('_template','table');
  sending=true;var b=f.querySelector('button');b.disabled=true;out.textContent='Bheja ja raha hai...';
  fetch('https://formsubmit.co/ajax/prayagideepak@gmail.com',{method:'POST',headers:{Accept:'application/json'},body:data})
  .then(function(r){if(!r.ok)throw 0;return r.json()})
  .then(function(j){
    if(j.success!==true&&j.success!=='true')throw 0;
    out.textContent='Bhej diya gaya ✅ Shukriya. Hum jald jawab denge.';
    f.reset();
  }).catch(function(){
    out.textContent='Bheja nahi ja saka. Kripya WhatsApp se bhejein - upar ka WhatsApp button dabayen.';
  }).finally(function(){sending=false;b.disabled=false});
});
})();
