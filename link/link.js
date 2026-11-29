(function(){
'use strict';
var $=function(id){return document.getElementById(id)};

function esc(s){var d=document.createElement('div');d.textContent=s;return d.innerHTML}

fetch('link-config.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(cfg){
  document.title=cfg.shop+' - Links';
  $('tagline').textContent=cfg.tagline;
  var wa='https://wa.me/'+cfg.whatsapp+'?text='+encodeURIComponent('Namaste, mujhe jaankari chahiye.');
  var links=[
    ['WhatsApp',wa,'WhatsApp par baat karein'],
    ['Call',cfg.landline,'Landline 0532-2972822'],
    ['Email','mailto:'+cfg.email,cfg.email],
    ['Instagram',cfg.instagram,'@prayagijanseva'],
    ['Facebook',cfg.facebook,'@prayagijanseva'],
    ['Website',cfg.website,'Poori jaankari'],
    ['Location',cfg.maps,'Naini, Prayagraj']
  ];
  $('links').innerHTML=links.map(function(l){
    return '<a class="link-btn" href="'+l[1]+'" target="_blank" rel="noopener"><strong>'+l[0]+'</strong><span>'+l[2]+'</span></a>';
  }).join('');
  var off=cfg.offers||[];
  if(off.length){
    $('offers-list').innerHTML=off.map(function(o){
      return '<li class="offer"><strong>'+esc(o.title)+'</strong><p>'+esc(o.text)+'</p></li>';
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
