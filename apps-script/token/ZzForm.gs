/**
 * Token form download for the customer token page - 15 Dec 2026.
 * After a token is issued the customer gets the CM-KAMAL intake form as a PDF
 * (token number, name and the registered mobile printed on it) and the page
 * tells them to bring it to the centre. A second, clearly marked EXAMPLE form
 * is shown on the page. A warning above the mobile field tells the customer to
 * use the Aadhaar-linked number.
 *
 * Nothing existing is edited: doGet is wrapped and the page is patched in place,
 * so whichever customer page is live (plain or OTP) gets the same block.
 * The PDF is drawn and assembled in the customer's own browser: no Drive scope,
 * no extra service, and Hindi text uses the phone's own font.
 */
var ZZ_FORM_MARK = 'zzform-block';

var zzPrevDoGet_ = (typeof doGet === 'function') ? doGet : null;

doGet = function (e) {
  var p = (e && e.parameter) || {};
  if (p.page === 'list' || p.page === 'json') return zzPrevDoGet_ ? zzPrevDoGet_(e) : null;
  var out = zzPrevDoGet_ ? zzPrevDoGet_(e) : null;
  if (!out) return out;
  try {
    var html = out.getContent();
    html = html.replace(/(Today's Token)[^<]*(<\/div>)/, '$1 · ' + zzDateHi_() + '$2');
    if (html.indexOf(ZZ_FORM_MARK) < 0 && html.indexOf('</body>') >= 0) {
      html = html.replace('</body>', zzFormBlock_() + '</body>');
    }
    var fresh = HtmlService.createHtmlOutput(html);
    try { var t = out.getTitle(); if (t) fresh.setTitle(t); } catch (e1) {}
    try { fresh.addMetaTag('viewport', 'width=device-width, initial-scale=1'); } catch (e2) {}
    try { fresh.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL); } catch (e3) {}
    return fresh;
  } catch (err) {
    return out;
  }
};

function zzFormBlock_() {
  return '<div id="' + ZZ_FORM_MARK + '"></div>\n' + ZZ_BLOCK_HTML;
}

var ZZ_BLOCK_HTML = '<style>\n'
  + '#zzsec{display:none;margin-top:14px;background:#fff;border-radius:16px;padding:16px;box-shadow:0 2px 12px rgba(0,0,0,.07);text-align:left}\n'
  + '#zzsec h3{margin:0 0 8px;font-size:17px;color:#1a365d}\n'
  + '#zzsec p{margin:0 0 10px;font-size:14px;color:#2d3748;line-height:1.5}\n'
  + '#zzsec button{width:100%;margin-top:6px;font-size:16px;font-weight:700;padding:13px;border:0;border-radius:12px;background:#1f7a45;color:#fff}\n'
  + '#zzsec .exbtn{background:#edf2f7;color:#1a365d}\n'
  + '#zzex{display:none;margin-top:10px}\n'
  + '#zzex img{width:100%;border:1px solid #cbd5e0;border-radius:10px;display:block}\n'
  + '#zzex .exnote{font-size:12px;color:#b3261e;font-weight:700;margin-bottom:6px}\n'
  + '#zzwarn{margin:16px 0 2px;padding:10px 12px;border-radius:10px;background:#fff4e5;border-left:5px solid #c2410c;color:#9a2c00;font-size:14px;font-weight:700;line-height:1.45}\n'
  + '#zzsvc{width:100%;font-size:17px;padding:13px 12px;border:1.5px solid #cbd5e0;border-radius:10px;background:#fff;margin-top:6px;color:#111}\n'
  + '#zzcharge{margin-top:10px;font-size:14px;color:#1a365d;background:#ebf8ff;border-radius:10px;padding:10px 12px;line-height:1.45}\n'
  + '#zzsvcinfo{margin:0 0 10px}\n'
  + '#zzsvcinfo .svcline{font-size:14px;color:#2d3748;line-height:1.55}\n'
  + '</style>\n'
  + '<script>\n'
  + 'var ZZ_TOK=null, ZZ_NAME="", ZZ_MOB="", ZZ_SVC=null;\n'
  + '\n'
  + '/* Service list. The server (ZzForm.gs) is the authority: it is asked first and its\n'
  + '   list replaces this one. This copy is only the fallback when that call fails, so\n'
  + '   the page still works; both must list the same ids. */\n'
  + 'var ZZ_SERVICES=[\n'
  + '  {id:"pan",name:"PAN कार्ड सेवा",amount:"₹150"},\n'
  + '  {id:"voter",name:"Voter ID सेवा",amount:"₹50"},\n'
  + '  {id:"voter-print-plain",name:"Voter ID — plain printout",amount:"₹10"},\n'
  + '  {id:"voter-print-lam",name:"Voter ID — laminated card",amount:"₹50"},\n'
  + '  {id:"voter-print-pvc",name:"Voter ID — Smart/PVC card",amount:"₹100"},\n'
  + '  {id:"aadhaar-print-plain",name:"आधार — plain printout",amount:"₹10"},\n'
  + '  {id:"aadhaar-print-lam",name:"आधार — laminated card",amount:"₹50"},\n'
  + '  {id:"aadhaar-print-pvc",name:"आधार — PVC card",amount:"₹100"},\n'
  + '  {id:"idprint-plain",name:"ID print (कोई भी ID) — plain",amount:"₹10"},\n'
  + '  {id:"idprint-lam",name:"ID print — laminated",amount:"₹50"},\n'
  + '  {id:"idprint-pvc",name:"ID print — PVC",amount:"₹100"},\n'
  + '  {id:"kamal",name:"CM कमल योजना",amount:"₹0 (निःशुल्क)",kamal:true},\n'
  + '  {id:"rail",name:"रेल टिकट बुकिंग",amount:"MRP + ₹20"},\n'
  + '  {id:"insurance",name:"बीमा सेवा",amount:"कोई extra charge नहीं"},\n'
  + '  {id:"ayushman",name:"आयुष्मान सहायता",amount:"दुकान पर पूछें"},\n'
  + '  {id:"passport",name:"पासपोर्ट आवेदन सहायता",amount:"₹3000"},\n'
  + '  {id:"puc",name:"वाहन प्रदूषण / PUC",amount:"printed price + ₹10"},\n'
  + '  {id:"rto",name:"ड्राइविंग लाइसेंस व RTO",amount:"₹50 – ₹200"},\n'
  + '  {id:"print",name:"Print out",amount:"₹10/पेज, ₹7/शीट"},\n'
  + '  {id:"consulting",name:"Consulting (30 मिनट)",amount:"₹200"},\n'
  + '  {id:"police",name:"Police Verification (UP)",amount:"₹100"},\n'
  + '  {id:"caste",name:"Caste Certificate",amount:"₹100"},\n'
  + '  {id:"income",name:"Income Certificate",amount:"₹100"},\n'
  + '  {id:"domicile",name:"Domicile Certificate",amount:"₹100"},\n'
  + '  {id:"jeevan",name:"जीवन प्रमाण / Jeevan Pramaan",amount:"दुकान पर पूछें"},\n'
  + '  {id:"website",name:"वेबसाइट / ऐप सेवा",amount:"दुकान पर पूछें"},\n'
  + '  {id:"other",name:"अन्य / Other",amount:"दुकान पर पूछें"}\n'
  + '];\n'
  + '/* CM KAMAL free window ends 23 Dec 2026 00:00 IST; the server list decides, this\n'
  + '   filter only keeps the offline fallback from showing a closed service. */\n'
  + 'var ZZ_KAMAL_UNTIL=Date.parse("2026-12-23T00:00:00+05:30");\n'
  + 'ZZ_SERVICES=ZZ_SERVICES.filter(function(s){return !(s.kamal&&Date.now()>=ZZ_KAMAL_UNTIL);});\n'
  + '\n'
  + 'function zzWarn(){\n'
  + '  if(document.getElementById("zzwarn"))return;\n'
  + '  var inp=document.getElementById("mb");if(!inp)return;\n'
  + '  var anchor=inp,p=inp.previousElementSibling;if(p&&p.tagName==="LABEL")anchor=p;\n'
  + '  var d=document.createElement("div");d.id="zzwarn";\n'
  + '  d.innerHTML="आधार से जुड़ा हुआ मोबाइल नंबर ही लिखें। कोई दूसरा नंबर न डालें।";\n'
  + '  anchor.parentNode.insertBefore(d,anchor);\n'
  + '}\n'
  + '\n'
  + 'function zzSvcById(id){\n'
  + '  for(var i=0;i<ZZ_SERVICES.length;i++)if(ZZ_SERVICES[i].id===id)return ZZ_SERVICES[i];\n'
  + '  return null;\n'
  + '}\n'
  + '\n'
  + 'function zzRenderServices(){\n'
  + '  var sel=document.getElementById("zzsvc");\n'
  + '  if(!sel)return;\n'
  + '  var keep=sel.value;\n'
  + '  sel.innerHTML="";\n'
  + '  var o0=document.createElement("option");o0.value="";o0.textContent="— सेवा चुनें / Choose a service —";sel.appendChild(o0);\n'
  + '  for(var i=0;i<ZZ_SERVICES.length;i++){\n'
  + '    var s=ZZ_SERVICES[i];\n'
  + '    var o=document.createElement("option");o.value=s.id;o.textContent=s.name+" — "+s.amount;\n'
  + '    sel.appendChild(o);\n'
  + '  }\n'
  + '  if(keep)sel.value=keep;\n'
  + '}\n'
  + '\n'
  + 'function zzServiceBlock(){\n'
  + '  if(document.getElementById("zzsvc"))return;\n'
  + '  var mb=document.getElementById("mb");\n'
  + '  if(!mb)return;\n'
  + '  var card=mb.parentNode;\n'
  + '  var nameInput=document.getElementById("nm");\n'
  + '  var anchor=nameInput?nameInput:mb;\n'
  + '  var p=anchor.previousElementSibling;\n'
  + '  if(p&&p.tagName==="LABEL")anchor=p;\n'
  + '\n'
  + '  var lab=document.createElement("label");\n'
  + '  lab.innerHTML="सेवा चुनें <span class=\\"en\\">/ Which service</span>";\n'
  + '  var sel=document.createElement("select");\n'
  + '  sel.id="zzsvc";\n'
  + '  var note=document.createElement("div");\n'
  + '  note.id="zzcharge";\n'
  + '  note.style.display="none";\n'
  + '  var err=document.createElement("div");\n'
  + '  err.id="zzsvcerr";\n'
  + '  err.className="err";\n'
  + '  card.insertBefore(lab,anchor);\n'
  + '  card.insertBefore(sel,anchor);\n'
  + '  card.insertBefore(note,anchor);\n'
  + '  card.insertBefore(err,anchor);\n'
  + '\n'
  + '  sel.onchange=function(){\n'
  + '    ZZ_SVC=zzSvcById(sel.value);\n'
  + '    if(ZZ_SVC){\n'
  + '      note.innerHTML="<b>शुल्क: "+ZZ_SVC.amount+"</b> · भुगतान दुकान पर होगा (ऑनलाइन नहीं)।";\n'
  + '      note.style.display="block";\n'
  + '      err.style.display="none";\n'
  + '    }else{\n'
  + '      note.style.display="none";\n'
  + '    }\n'
  + '  };\n'
  + '  zzRenderServices();\n'
  + '}\n'
  + '\n'
  + 'function zzLoadServices(){\n'
  + '  try{\n'
  + '    google.script.run.withSuccessHandler(function(r){\n'
  + '      if(r&&r.ok&&r.services&&r.services.length){ZZ_SERVICES=r.services;zzRenderServices();}\n'
  + '    }).withFailureHandler(function(){}).getServices();\n'
  + '  }catch(e){}\n'
  + '}\n'
  + '\n'
  + 'function zzInit(){\n'
  + '  zzWarn();\n'
  + '  zzServiceBlock();\n'
  + '  zzLoadServices();\n'
  + '  zzCancelBlock();\n'
  + '  var sec=document.getElementById("zzsec");\n'
  + '  var wrap=document.querySelector(".wrap");\n'
  + '  if(sec&&wrap&&sec.parentNode!==wrap)wrap.appendChild(sec);\n'
  + '}\n'
  + '\n'
  + '/* Block a token until a service is chosen. The page\'s own submitForm stays untouched. */\n'
  + 'var zzPrevSubmit=window.submitForm;\n'
  + 'window.submitForm=function(){\n'
  + '  var sel=document.getElementById("zzsvc");\n'
  + '  var err=document.getElementById("zzsvcerr");\n'
  + '  if(sel){\n'
  + '    ZZ_SVC=zzSvcById(sel.value);\n'
  + '    if(!ZZ_SVC){\n'
  + '      if(err){err.textContent="पहले सेवा चुनें / Please choose the service first";err.style.display="block";}\n'
  + '      try{sel.scrollIntoView({block:"center"});}catch(e){}\n'
  + '      return;\n'
  + '    }\n'
  + '    if(err)err.style.display="none";\n'
  + '  }\n'
  + '  if(zzPrevSubmit)zzPrevSubmit();\n'
  + '};\n'
  + '\n'

  + 'function zzCancelBlock(){\n'
  + '  if(document.getElementById("zzcxbtn"))return;\n'
  + '  var wrap=document.querySelector(".wrap");if(!wrap)return;\n'
  + '  var b=document.createElement("button");b.type="button";b.id="zzcxbtn";\n'
  + '  b.textContent="मेरा टोकन रद्द करें / Cancel my token";\n'
  + '  b.style.cssText="width:100%;margin-top:16px;font-size:16px;font-weight:600;padding:13px;border:0;border-radius:12px;background:#edf2f7;color:#2d3748";\n'
  + '  wrap.appendChild(b);\n'
  + '  var card=document.createElement("div");card.id="zzcxcard";\n'
  + '  card.style.cssText="display:none;background:#fff;border-radius:16px;padding:18px;margin-top:12px;box-shadow:0 2px 12px rgba(0,0,0,.07)";\n'
  + '  card.innerHTML="<div style=\\"font-size:17px;font-weight:700;margin-bottom:4px\\">टोकन रद्द करें</div>"\n'
  + '    +"<div style=\\"font-size:13px;color:#718096;margin-bottom:10px\\">वही जानकारी भरें जो टोकन लेते समय दी थी। / Fill the same details you gave.</div>"\n'
  + '    +"<label style=\\"display:block;font-size:14px;font-weight:600;margin:12px 0 6px\\">टोकन नंबर / Token number</label><input id=\\"zzcxn\\" type=\\"tel\\" inputmode=\\"numeric\\" style=\\"width:100%;font-size:17px;padding:12px;border:1.5px solid #cbd5e0;border-radius:10px\\">"\n'
  + '    +"<label style=\\"display:block;font-size:14px;font-weight:600;margin:12px 0 6px\\">आपका नाम / Your name</label><input id=\\"zzcxname\\" type=\\"text\\" style=\\"width:100%;font-size:17px;padding:12px;border:1.5px solid #cbd5e0;border-radius:10px\\">"\n'
  + '    +"<label style=\\"display:block;font-size:14px;font-weight:600;margin:12px 0 6px\\">मोबाइल नंबर / Mobile</label><input id=\\"zzcxmb\\" type=\\"tel\\" inputmode=\\"numeric\\" maxlength=\\"10\\" style=\\"width:100%;font-size:17px;padding:12px;border:1.5px solid #cbd5e0;border-radius:10px\\">"\n'
  + '    +"<label style=\\"display:block;font-size:14px;font-weight:600;margin:12px 0 6px\\">सेवा / Service</label><select id=\\"zzcxsvc\\" style=\\"width:100%;font-size:16px;padding:12px;border:1.5px solid #cbd5e0;border-radius:10px\\"></select>"\n'
  + '    +"<div id=\\"zzcxmsg\\" style=\\"font-size:14px;margin-top:12px;display:none\\"></div>"\n'
  + '    +"<button type=\\"button\\" id=\\"zzcxgo\\" style=\\"width:100%;margin-top:14px;font-size:17px;font-weight:700;padding:14px;border:0;border-radius:12px;background:#2b6cb0;color:#fff\\">आगे बढ़ें / Continue</button>"\n'
  + '    +"<div id=\\"zzcxcbox\\" style=\\"display:none;margin-top:14px;padding:14px;background:#fffaf0;border:1.5px solid #f6ad55;border-radius:12px\\">"\n'
  + '    +"<div id=\\"zzcxcq\\" style=\\"font-size:15px;font-weight:700\\"></div>"\n'
  + '    +"<div style=\\"display:flex;gap:10px;margin-top:10px\\">"\n'
  + '    +"<button type=\\"button\\" id=\\"zzcxyes\\" style=\\"flex:1;padding:12px;border:0;border-radius:10px;background:#c53030;color:#fff;font-size:16px;font-weight:700\\">हाँ / Yes</button>"\n'
  + '    +"<button type=\\"button\\" id=\\"zzcxno\\" style=\\"flex:1;padding:12px;border:0;border-radius:10px;background:#edf2f7;color:#2d3748;font-size:16px;font-weight:600\\">नहीं / No</button>"\n'
  + '    +"</div></div>";\n'
  + '  wrap.appendChild(card);\n'
  + '  function fillSvc(){var sel=document.getElementById("zzcxsvc");if(!sel)return;var keep=sel.value;sel.innerHTML="";var o0=document.createElement("option");o0.value="";o0.textContent="— सेवा चुनें / Choose a service —";sel.appendChild(o0);for(var i=0;i<ZZ_SERVICES.length;i++){var s=ZZ_SERVICES[i];var o=document.createElement("option");o.value=s.id;o.textContent=s.name;sel.appendChild(o);}if(keep)sel.value=keep;}\n'
  + '  fillSvc();\n'
  + '  b.onclick=function(){var on=card.style.display==="none";card.style.display=on?"block":"none";if(on){fillSvc();window.scrollTo(0,document.body.scrollHeight);}};\n'
  + '  var pending=null;\n'
  + '  function msg(t,col){var m=document.getElementById("zzcxmsg");m.textContent=t;m.style.color=col||"#c53030";m.style.display=t?"block":"none";}\n'
  + '  function vals(){return {n:document.getElementById("zzcxn").value.replace(/[^0-9]/g,""),nm:document.getElementById("zzcxname").value.trim(),mb:document.getElementById("zzcxmb").value.replace(/[^0-9]/g,""),sv:document.getElementById("zzcxsvc").value};}\n'
  + '  document.getElementById("zzcxgo").onclick=function(){\n'
  + '    var v=vals();document.getElementById("zzcxcbox").style.display="none";msg("");\n'
  + '    if(!v.n||v.nm.length<2||v.mb.length!==10||!v.sv){msg("चारों जानकारी भरें / Fill all four details");return;}\n'
  + '    var btn=this;btn.disabled=true;btn.textContent="जाँच हो रही है... / Checking...";\n'
  + '    google.script.run.withSuccessHandler(function(r){\n'
  + '      btn.disabled=false;btn.textContent="आगे बढ़ें / Continue";\n'
  + '      if(!r||!r.ok){msg("details match nahi hui");return;}\n'
  + '      if(r.already){msg("टोकन नंबर "+r.token+" पहले ही रद्द है","#2d3748");return;}\n'
  + '      pending=v;\n'
  + '      document.getElementById("zzcxcq").textContent="पक्का रद्द करना है? टोकन नंबर "+r.token;\n'
  + '      document.getElementById("zzcxcbox").style.display="block";\n'
  + '    }).withFailureHandler(function(){btn.disabled=false;btn.textContent="आगे बढ़ें / Continue";msg("कुछ गड़बड़ हुई, दोबारा कोशिश करें");}).cancelByCustomer(v.n,v.nm,v.mb,v.sv,true);\n'
  + '  };\n'
  + '  document.getElementById("zzcxno").onclick=function(){document.getElementById("zzcxcbox").style.display="none";};\n'
  + '  document.getElementById("zzcxyes").onclick=function(){\n'
  + '    if(!pending)return;var v=pending;var btn=this;btn.disabled=true;\n'
  + '    google.script.run.withSuccessHandler(function(r){\n'
  + '      btn.disabled=false;document.getElementById("zzcxcbox").style.display="none";\n'
  + '      if(!r||!r.ok){msg((r&&r.error)||"रद्द नहीं हो सका");return;}\n'
  + '      msg("टोकन नंबर "+r.token+" रद्द हो गया। / Token "+r.token+" cancelled.","#276749");\n'
  + '    }).withFailureHandler(function(){btn.disabled=false;msg("कुछ गड़बड़ हुई, दोबारा कोशिश करें");}).cancelByCustomer(v.n,v.nm,v.mb,v.sv,false);\n'
  + '  };\n'
  + '}\n'
  + '\n'
  + 'if(document.readyState==="loading"){document.addEventListener("DOMContentLoaded",zzInit);}else{zzInit();}\n'
  + 'setTimeout(zzInit,900);\n'
  + '\n'
  + 'function zzPad(n){return (n<10?"0":"")+n;}\n'
  + 'function zzToday(){var d=new Date();return d.getDate()+"-"+(d.getMonth()+1)+"-"+d.getFullYear();}\n'
  + '\n'
  + 'function zzForm(data,example){\n'
  + '  var LW=1240,LH=1754,SC=1.3339;\n'
  + '  var c=document.createElement("canvas");\n'
  + '  c.width=Math.round(LW*SC);c.height=Math.round(LH*SC);\n'
  + '  var ctx=c.getContext("2d");\n'
  + '  ctx.scale(SC,SC);\n'
  + '  ctx.fillStyle="#ffffff";ctx.fillRect(0,0,LW,LH);\n'
  + '  var ink="#111827",grey="#4b5563",hintCol="#6b7280",fill=example?"#1d4ed8":"#111827",bandCol="#e8ecf1";\n'
  + '  var M=60,R=1180,W=R-M;\n'
  + '  var y=0;\n'
  + '\n'
  + '  function font(size,bold){ctx.font=(bold?"700 ":"500 ")+size+"px sans-serif";}\n'
  + '  function T(t,x,yy,size,bold,col,align){font(size,bold);ctx.fillStyle=col||ink;ctx.textAlign=align||"left";ctx.fillText(t,x,yy);ctx.textAlign="left";}\n'
  + '  function tw(t,size,bold){font(size,bold);return ctx.measureText(t).width;}\n'
  + '  function rule(x1,x2,yy,w){ctx.strokeStyle="#8d97a5";ctx.lineWidth=w||1.5;ctx.beginPath();ctx.moveTo(x1,yy);ctx.lineTo(x2,yy);ctx.stroke();}\n'
  + '  function rect(x1,y1,w1,h1,fc,sc){if(fc){ctx.fillStyle=fc;ctx.fillRect(x1,y1,w1,h1);}if(sc){ctx.strokeStyle=sc;ctx.lineWidth=1.5;ctx.strokeRect(x1,y1,w1,h1);}}\n'
  + '  function chk(cx,cy,on){ctx.strokeStyle="#4b5563";ctx.lineWidth=1.4;ctx.strokeRect(cx,cy,14,14);if(on){ctx.beginPath();ctx.strokeStyle=fill;ctx.lineWidth=2.4;ctx.moveTo(cx+3,cy+7.5);ctx.lineTo(cx+6,cy+11);ctx.lineTo(cx+12,cy+3);ctx.stroke();}}\n'
  + '  function wrap(t,maxw,size,bold){var words=String(t).split(" "),lines=[],cur="";for(var i=0;i<words.length;i++){var nxt=cur?cur+" "+words[i]:words[i];if(tw(nxt,size,bold)>maxw&&cur){lines.push(cur);cur=words[i];}else{cur=nxt;}}if(cur)lines.push(cur);return lines;}\n'
  + '  function fit(t,maxw,size,bold){var s=size;while(s>8&&tw(t,s,bold)>maxw){s-=0.5;}return s;}\n'
  + '\n'
  + '  /* ---------- header ---------- */\n'
  + '  T("मुख्यमंत्री कर्मशील आत्मनिर्भर महिला लाभ योजना (CM-KAMAL)",LW/2,52,26,true,ink,"center");\n'
  + '  T("आवेदन हेतु ऑफ़लाइन इंटेक फॉर्म — ग्राहक स्वयं भरें",LW/2,78,18,true,ink,"center");\n'
  + '  rect(M,90,W,56,"#f4f5f7","#4b5563");\n'
  + '  T("यह केंद्र का इंटेक फॉर्म है — सरकारी फॉर्म नहीं।",LW/2,114,17,true,ink,"center");\n'
  + '  T("इससे केवल ऑनलाइन आवेदन भरने में मदद ली जाएगी।",LW/2,136,17,true,ink,"center");\n'
  + '\n'
  + '  /* ---------- token band ---------- */\n'
  + '  rect(M,158,W,74,"#eaf1fb","#9db7d8");\n'
  + '  T("टोकन नंबर / Token",M+16,180,15,true,grey);\n'
  + '  T(String(data.token),M+16,224,44,true,"#1a365d");\n'
  + '  T("दिनांक / Date",R-16,180,15,true,grey,"right");\n'
  + '  T(String(data.date),R-16,214,24,true,fill,"right");\n'
  + '\n'
  + '  y=250;\n'
  + '\n'
  + '  function sec(n,title){\n'
  + '    y+=4;\n'
  + '    rect(M,y,W,30,bandCol,null);\n'
  + '    T(n+". "+title,M+8,y+21,17,true,ink);\n'
  + '    y+=40;\n'
  + '  }\n'
  + '  function label(txt){T(txt,M,y+20,16,true,ink);return M+tw(txt,16,true)+8;}\n'
  + '  function lineField(txt,val,hintTxt){\n'
  + '    var x1=label(txt);\n'
  + '    var x2=hintTxt?R-tw(hintTxt,14,false)-10:R;\n'
  + '    rule(x1,x2,y+26);\n'
  + '    if(val)T(String(val),x1+4,y+21,fit(String(val),x2-x1-8,16,false),false,fill);\n'
  + '    if(hintTxt)T(hintTxt,R-tw(hintTxt,14,false),y+21,14,false,hintCol);\n'
  + '    y+=34;\n'
  + '  }\n'
  + '  function boxes(x0,n,val,bw,bh,gap){\n'
  + '    for(var i=0;i<n;i++){\n'
  + '      var bx=x0+i*(bw+gap);\n'
  + '      ctx.strokeStyle="#6b7280";ctx.lineWidth=1.4;\n'
  + '      ctx.strokeRect(bx,y+6,bw,bh);\n'
  + '      var ch=val?String(val).charAt(i):"";\n'
  + '      if(ch)T(ch,bx+bw/2,y+6+bh-9,Math.min(20,bh-8),true,fill,"center");\n'
  + '    }\n'
  + '    return x0+n*bw+(n-1)*gap;\n'
  + '  }\n'
  + '  function digitField(txt,n,val,hintTxt,bw,bh,gap){\n'
  + '    var x1=label(txt);\n'
  + '    var end=boxes(x1,n,val,bw||38,bh||28,gap||6);\n'
  + '    if(hintTxt)T(hintTxt,end+10,y+26,14,false,hintCol);\n'
  + '    y+=(bh||28)+18;\n'
  + '  }\n'
  + '  function twoFields(l1,v1,l2,v2){\n'
  + '    var mid=M+W/2-10;\n'
  + '    T(l1,M,y+20,16,true,ink);\n'
  + '    var a1=M+tw(l1,16,true)+8;\n'
  + '    rule(a1,mid-20,y+26);\n'
  + '    if(v1)T(String(v1),a1+4,y+21,fit(String(v1),mid-20-a1-8,16,false),false,fill);\n'
  + '    T(l2,mid+20,y+20,16,true,ink);\n'
  + '    var a2=mid+20+tw(l2,16,true)+8;\n'
  + '    rule(a2,R,y+26);\n'
  + '    if(v2)T(String(v2),a2+4,y+21,fit(String(v2),R-a2-8,16,false),false,fill);\n'
  + '    y+=34;\n'
  + '  }\n'
  + '  function chkRow(items,onIndexes){\n'
  + '    var cx=M;\n'
  + '    for(var i=0;i<items.length;i++){\n'
  + '      var on=onIndexes&&onIndexes.indexOf(i)>=0;\n'
  + '      chk(cx,y+8,on);\n'
  + '      T(items[i].t,cx+20,y+20,15,items[i].bold!==false,ink);\n'
  + '      cx+=20+tw(items[i].t,15,items[i].bold!==false)+22;\n'
  + '    }\n'
  + '    y+=30;\n'
  + '  }\n'
  + '\n'
  + '  /* ---------- 1. personal ---------- */\n'
  + '  sec(1,"व्यक्तिगत विवरण (आधार कार्ड के अनुसार)");\n'
  + '  lineField("नाम (हिंदी में):",data.name);\n'
  + '  lineField("Name (in English):",example?"Seema Devi":"");\n'
  + '  lineField("पिता / पति का नाम:",example?"रामलाल":"");\n'
  + '\n'
  + '  var a1=label("आधार संख्या:");\n'
  + '  var aEnd=boxes(a1,12,example?"123456789012":"",38,28,6);\n'
  + '  T("(12 अंक)",aEnd+10,y+26,14,false,hintCol);\n'
  + '  y+=46;\n'
  + '\n'
  + '  var m1=label("आधार में पंजीकृत मोबाइल नंबर:");\n'
  + '  var mEnd=boxes(m1,10,data.mobile?String(data.mobile).replace(/\\D/g,""):(example?"9876543210":""),38,28,6);\n'
  + '  T("(OTP इसी नंबर पर आएगा)",mEnd+10,y+26,14,false,hintCol);\n'
  + '  y+=46;\n'
  + '\n'
  + '  var b1=label("बात करने का मोबाइल नंबर:");\n'
  + '  var bEnd=boxes(b1,10,example?"9876543211":"",38,28,6);\n'
  + '  T("(अगर ऊपर वाले से अलग हो)",bEnd+10,y+26,14,false,hintCol);\n'
  + '  y+=42;\n'
  + '\n'
  + '  /* ---------- 2. voter ---------- */\n'
  + '  sec(2,"वोटर आईडी (EPIC) विवरण — तीन में से एक पर टिक करें");\n'
  + '  (function(){\n'
  + '    var i0=example?0:-1;\n'
  + '    chk(M,y+6,example);\n'
  + '    T("EPIC नंबर उपलब्ध है",M+22,y+18,15,true,ink);\n'
  + '    var lx=M+22+tw("EPIC नंबर उपलब्ध है",15,true)+26;\n'
  + '    T("EPIC नंबर:",lx,y+18,15,true,ink);\n'
  + '    var sx=lx+tw("EPIC नंबर:",15,true)+8;\n'
  + '    rule(sx,R,y+24);\n'
  + '    if(example)T("ABC1234567",sx+4,y+19,15,false,fill);\n'
  + '    y+=30;\n'
  + '    chk(M,y+6,false);\n'
  + '    T("फॉर्म-6 का पंजीकरण संख्या उपलब्ध है",M+22,y+18,15,true,ink);\n'
  + '    var fx=M+22+tw("फॉर्म-6 का पंजीकरण संख्या उपलब्ध है",15,true)+26;\n'
  + '    T("संख्या:",fx,y+18,15,true,ink);\n'
  + '    var gx=fx+tw("संख्या:",15,true)+8;\n'
  + '    rule(gx,R,y+24);\n'
  + '    y+=30;\n'
  + '    chk(M,y+6,false);\n'
  + '    T("उपरोक्त दोनों उपलब्ध नहीं हैं",M+22,y+18,15,true,ink);\n'
  + '    y+=34;\n'
  + '  })();\n'
  + '\n'
  + '  /* ---------- 3. address ---------- */\n'
  + '  sec(3,"पता");\n'
  + '  (function(){\n'
  + '    T("क्षेत्र:",M,y+18,15,true,ink);\n'
  + '    var cx=M+tw("क्षेत्र:",15,true)+12;\n'
  + '    var opts=["ग्रामीण","शहरी"];\n'
  + '    for(var i=0;i<opts.length;i++){\n'
  + '      chk(cx,y+5,example&&i===0);\n'
  + '      T(opts[i],cx+20,y+17,15,false,ink);\n'
  + '      cx+=20+tw(opts[i],15,false)+30;\n'
  + '    }\n'
  + '    y+=30;\n'
  + '  })();\n'
  + '  lineField("मकान नं. / गाँव–मोहल्ला:",example?"12, बारा":"");\n'
  + '  twoFields("ग्राम पंचायत / वार्ड:",example?"बारा":"","विकासखंड (ब्लॉक):",example?"कोरांव":"");\n'
  + '  (function(){\n'
  + '    T("तहसील:",M,y+20,16,true,ink);\n'
  + '    var t1=M+tw("तहसील:",16,true)+8;\n'
  + '    var c1=M+W*0.34;\n'
  + '    rule(t1,c1,y+26);\n'
  + '    if(example)T("सदर",t1+4,y+21,16,false,fill);\n'
  + '    T("जनपद:",c1+16,y+20,16,true,ink);\n'
  + '    var t2=c1+16+tw("जनपद:",16,true)+8;\n'
  + '    var c2=M+W*0.68;\n'
  + '    rule(t2,c2,y+26);\n'
  + '    if(example)T("प्रयागराज",t2+4,y+21,16,false,fill);\n'
  + '    T("पिन कोड:",c2+16,y+20,16,true,ink);\n'
  + '    var p1=c2+16+tw("पिन कोड:",16,true)+8;\n'
  + '    boxes(p1,6,example?"212501":"",30,26,5);\n'
  + '    y+=42;\n'
  + '  })();\n'
  + '\n'
  + '  /* ---------- 4. marital / category ---------- */\n'
  + '  sec(4,"वैवाहिक स्थिति एवं वर्ग");\n'
  + '  (function(){\n'
  + '    T("वैवाहिक स्थिति:",M,y+18,15,true,ink);\n'
  + '    var cx=M+tw("वैवाहिक स्थिति:",15,true)+12;\n'
  + '    var items=["विवाहित","अविवाहित","तलाकशुदा","विधवा"];\n'
  + '    for(var i=0;i<items.length;i++){\n'
  + '      chk(cx,y+5,example&&i===0);\n'
  + '      T(items[i],cx+20,y+17,15,false,ink);\n'
  + '      cx+=20+tw(items[i],15,false)+26;\n'
  + '    }\n'
  + '    y+=30;\n'
  + '    T("वर्ग:",M,y+18,15,true,ink);\n'
  + '    var dx=M+tw("वर्ग:",15,true)+12;\n'
  + '    var cats=["सामान्य","अन्य पिछड़ा वर्ग (OBC)","अनुसूचित जाति (SC)","अनुसूचित जनजाति (ST)","आर्थिक रूप से कमजोर वर्ग (EWS)"];\n'
  + '    for(var k=0;k<cats.length;k++){\n'
  + '      chk(dx,y+5,example&&k===0);\n'
  + '      T(cats[k],dx+20,y+17,14,false,ink);\n'
  + '      dx+=20+tw(cats[k],14,false)+18;\n'
  + '    }\n'
  + '    y+=34;\n'
  + '  })();\n'
  + '\n'
  + '  /* ---------- 5. work sector ---------- */\n'
  + '  sec(5,"कार्य क्षेत्र एवं व्यवसाय — आप किस सेक्टर में काम करना चाहती हैं? (एक पर टिक करें)");\n'
  + '  (function(){\n'
  + '    var left=["कृषि","एमएसएमई एवं स्थानीय कारीगरी","सेवा एवं तकनीकी क्षेत्र","खाद्य प्रसंस्करण एवं सूखे खाद्य पदार्थ","स्नैक्स, बेकरी एवं रेडी-टू-ईट","खाद्य सेवाएँ एवं स्ट्रीट वेंडिंग","डेयरी एवं ताज़ा खाद्य व्यापार","कृषि, बागवानी एवं नर्सरी"];\n'
  + '    var right=["पशुपालन, कुक्कुट पालन एवं संबंधित व्यापार","सिलाई, वस्त्र एवं परिधान","हस्तशिल्प, उपहार एवं सजावटी उत्पाद","सौंदर्य एवं व्यक्तिगत देखभाल","सफ़ाई, स्वच्छता एवं गृह देखभाल","कागज़, पैकेजिंग एवं पर्यावरण-अनुकूल उत्पाद","खुदरा एवं ग्रामीण वितरण","अन्य"];\n'
  + '    var col2=M+W*0.5;\n'
  + '    for(var i=0;i<8;i++){\n'
  + '      chk(M,y+4,false);\n'
  + '      T(left[i],M+20,y+16,14,false,ink);\n'
  + '      chk(col2,y+4,example&&i===1);\n'
  + '      T(right[i],col2+20,y+16,14,false,ink);\n'
  + '      y+=24;\n'
  + '    }\n'
  + '    y+=6;\n'
  + '    lineField("व्यवसाय / काम (जो अभी करती हैं या शुरू करना चाहती हैं):",example?"सिलाई का काम":"");\n'
  + '  })();\n'
  + '\n'
  + '  /* ---------- 6. bank ---------- */\n'
  + '  sec(6,"बैंक विवरण (अनुदान DBT से आएगा)");\n'
  + '  twoFields("बैंक का नाम:",example?"भारतीय स्टेट बैंक":"","खाता संख्या:",example?"3XXXXXXXX123":"");\n'
  + '  (function(){\n'
  + '    T("IFSC कोड:",M,y+20,16,true,ink);\n'
  + '    var x1=M+tw("IFSC कोड:",16,true)+8;\n'
  + '    var end=boxes(x1,11,example?"SBIN0001234":"",34,26,5);\n'
  + '    T("खाता आधार से जुड़ा (आधार सीडेड) एवं DBT सक्रिय होना आवश्यक है।",end+10,y+24,13,false,hintCol);\n'
  + '    y+=44;\n'
  + '  })();\n'
  + '\n'
  + '  /* ---------- 7. declaration ---------- */\n'
  + '  sec(7,"स्व-घोषणा — मैं शपथपूर्वक बयान करती हूँ कि (सभी पर टिक करें)");\n'
  + '  (function(){\n'
  + '    var st=["मैं उत्तर प्रदेश की निवासी हूँ और मेरा नाम उत्तर प्रदेश की विधानसभा की वोटर लिस्ट में ऊपर दिए गए विवरण के अनुसार अंकित है।",\n'
  + '      "मैं या मेरे पति इनकम टैक्स दाता नहीं हैं।",\n'
  + '      "मैं स्वयं अथवा मेरे परिवार का कोई सदस्य किसी सरकारी सेवा (केंद्र / राज्य सरकार अथवा उनके किसी सार्वजनिक उपक्रम / स्थानीय निकाय) में कार्यरत नहीं है।",\n'
  + '      "मैं स्वयं संविदा / आउटसोर्सिंग / मानदेय के आधार पर किसी सरकारी विभाग में कार्यरत नहीं हूँ।",\n'
  + '      "मैं स्वयं अथवा मेरे पति किसी निर्वाचित पद (ग्राम पंचायत सदस्य को छोड़कर) पर आसीन जनप्रतिनिधि नहीं हैं।",\n'
  + '      "मेरे परिवार की किसी अन्य महिला सदस्य द्वारा इस योजना के अंतर्गत आवेदन नहीं किया गया है।",\n'
  + '      "मेरे आधार व वोटर आईडी के नाम में भिन्नता नहीं है / यदि कुछ भिन्नता है तो वह मेरा ही नाम है और आधार में दर्ज नाम सही माना जाए।",\n'
  + '      "मेरे द्वारा दी गई ऊपर की सभी सूचनाएँ सत्य एवं सही हैं। सूचना असत्य पाए जाने पर मेरा आवेदन निरस्त किया जा सकता है।"];\n'
  + '    for(var i=0;i<st.length;i++){\n'
  + '      chk(M,y+3,example);\n'
  + '      var lines=wrap(st[i],W-34,14,false);\n'
  + '      for(var j=0;j<lines.length;j++)T(lines[j],M+24,y+14+j*18,14,false,ink);\n'
  + '      y+=Math.max(24,lines.length*18+8);\n'
  + '    }\n'
  + '    y+=6;\n'
  + '    T("दिनांक:",M,y+20,16,true,ink);\n'
  + '    var d1=M+tw("दिनांक:",16,true)+8;\n'
  + '    rule(d1,d1+190,y+26);\n'
  + '    T(String(data.date),d1+4,y+21,15,false,fill);\n'
  + '    T("आवेदिका का हस्ताक्षर:",M+W*0.42,y+20,16,true,ink);\n'
  + '    var s1=M+W*0.42+tw("आवेदिका का हस्ताक्षर:",16,true)+8;\n'
  + '    rule(s1,R,y+26);\n'
  + '    if(example)T("(यहाँ हस्ताक्षर)",s1+4,y+21,14,false,fill);\n'
  + '    y+=40;\n'
  + '  })();\n'
  + '\n'
  + '  /* ---------- footer ---------- */\n'
  + '  rect(M,y+4,W,58,"#f4f5f7","#4b5563");\n'
  + '  T("केंद्र: प्रयागी स्टोर एंड सर्विसेज (जन सेवा केंद्र) | पता: ______________________________________ | फोन: 9235939809",M+12,y+26,13,false,ink);\n'
  + '  T("सेवा शुल्क ₹100 — यह सरकारी शुल्क नहीं है। सरकारी पोर्टल पर आवेदन नि:शुल्क है।",M+12,y+46,13,false,ink);\n'
  + '  y+=66;\n'
  + '\n'
  + '  T("टोकन "+String(data.token)+"  ·  "+data.date+"  ·  प्रयागी स्टोर एंड सर्विसेज",LW/2,Math.min(y+16,LH-12),12,false,hintCol,"center");\n'
  + '\n'
  + '  if(example){\n'
  + '    ctx.save();ctx.translate(LW/2,LH/2);ctx.rotate(-0.35);ctx.globalAlpha=0.13;ctx.fillStyle="#b3261e";ctx.font="700 150px sans-serif";ctx.textAlign="center";ctx.fillText("उदाहरण",0,0);ctx.font="700 90px sans-serif";ctx.fillText("EXAMPLE",0,110);ctx.restore();\n'
  + '    ctx.globalAlpha=1;ctx.fillStyle="#b3261e";ctx.font="700 20px sans-serif";ctx.textAlign="center";\n'
  + '    ctx.fillText("यह उदाहरण है — इसे भरकर न लाएँ / This is only an example",LW/2,20);\n'
  + '    ctx.textAlign="left";\n'
  + '  }\n'
  + '  return c;\n'
  + '}\n'
  + '\n'
  + 'function zzPdf(jpegDataUrl,pw,ph,iw,ih){\n'
  + '  var b64=jpegDataUrl.split(",")[1],bin=atob(b64),n=bin.length,img=new Uint8Array(n);\n'
  + '  for(var i=0;i<n;i++)img[i]=bin.charCodeAt(i);\n'
  + '  var enc=function(s){var o=new Uint8Array(s.length);for(var i=0;i<s.length;i++)o[i]=s.charCodeAt(i)&0xff;return o;};\n'
  + '  var parts=[],offsets=[],len=0;\n'
  + '  function push(u){parts.push(u);len+=u.length;}\n'
  + '  push(enc("%PDF-1.4\\n"));\n'
  + '  var objs=[\n'
  + '    "<< /Type /Catalog /Pages 2 0 R >>",\n'
  + '    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",\n'
  + '    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+pw+" "+ph+"] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>"\n'
  + '  ];\n'
  + '  for(var k=0;k<objs.length;k++){offsets.push(len);push(enc((k+1)+" 0 obj\\n"+objs[k]+"\\nendobj\\n"));}\n'
  + '  offsets.push(len);push(enc("4 0 obj\\n<< /Type /XObject /Subtype /Image /Width "+iw+" /Height "+ih+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+n+" >>\\nstream\\n"));push(img);push(enc("\\nendstream\\nendobj\\n"));\n'
  + '  var cont="q "+pw+" 0 0 "+ph+" 0 0 cm /Im0 Do Q";\n'
  + '  offsets.push(len);push(enc("5 0 obj\\n<< /Length "+cont.length+" >>\\nstream\\n"+cont+"\\nendstream\\nendobj\\n"));\n'
  + '  var xref=len;\n'
  + '  var xs="xref\\n0 6\\n0000000000 65535 f \\n";\n'
  + '  for(var j=0;j<offsets.length;j++){var o=("0000000000"+offsets[j]).slice(-10);xs+=o+" 00000 n \\n";}\n'
  + '  push(enc(xs));\n'
  + '  push(enc("trailer\\n<< /Size 6 /Root 1 0 R >>\\nstartxref\\n"+xref+"\\n%%EOF"));\n'
  + '  var out=new Uint8Array(len),p=0;\n'
  + '  for(var m=0;m<parts.length;m++){out.set(parts[m],p);p+=parts[m].length;}\n'
  + '  return out;\n'
  + '}\n'
  + '\n'
  + 'function zzSave(canvas,name){\n'
  + '  var url=canvas.toDataURL("image/jpeg",0.88);\n'
  + '  var bytes=zzPdf(url,595.28,841.89,canvas.width,canvas.height);\n'
  + '  var blob=new Blob([bytes],{type:"application/pdf"});\n'
  + '  if(window.navigator&&window.navigator.msSaveOrOpenBlob){window.navigator.msSaveOrOpenBlob(blob,name);return;}\n'
  + '  var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.rel="noopener";\n'
  + '  document.body.appendChild(a);a.click();\n'
  + '  setTimeout(function(){URL.revokeObjectURL(a.href);if(a.parentNode)a.parentNode.removeChild(a);},4000);\n'
  + '}\n'
  + '\n'
  + 'function zzDownloadForm(){\n'
  + '  if(ZZ_TOK===null)return;\n'
  + '  var cv=zzForm({token:ZZ_TOK,name:ZZ_NAME,mobile:ZZ_MOB,date:zzToday()},false);\n'
  + '  zzSave(cv,"token-"+ZZ_TOK+"-form.pdf");\n'
  + '}\n'
  + '\n'
  + 'function zzShowExample(){\n'
  + '  var box=document.getElementById("zzex");\n'
  + '  if(!box)return;\n'
  + '  var img=document.getElementById("zzeximg");\n'
  + '  if(img&&img.getAttribute("src")){box.style.display="block";return;}\n'
  + '  var cv=zzForm({token:"27",name:"सीमा देवी",mobile:"9876543210",date:zzToday()},true);\n'
  + '  if(img){img.src=cv.toDataURL("image/png");box.style.display="block";}\n'
  + '}\n'
  + '\n'
  + 'var zzDownloaded=false;\n'
  + '\n'
  + 'function zzPanelFor(res){\n'
  + '  var sec=document.getElementById("zzsec");\n'
  + '  if(!sec)return;\n'
  + '  var info=document.getElementById("zzsvcinfo");\n'
  + '  var h=document.getElementById("zzsec_h"),p=document.getElementById("zzsec_p");\n'
  + '  var btns=document.getElementById("zzformbtns");\n'
  + '  var svc=(res&&res.service)?res.service:(ZZ_SVC?ZZ_SVC.name:"");\n'
  + '  var amt=(res&&res.amount)?res.amount:(ZZ_SVC?ZZ_SVC.amount:"");\n'
  + '  var kamal=(res&&res.kamal)?true:(ZZ_SVC&&ZZ_SVC.kamal?true:false);\n'
  + '  if(info){\n'
  + '    info.innerHTML=svc?("<div class=\\"svcline\\">सेवा: <b>"+svc+"</b></div><div class=\\"svcline\\">शुल्क: <b>"+amt+"</b> &middot; भुगतान दुकान पर</div>"):"";\n'
  + '  }\n'
  + '  if(kamal){\n'
  + '    if(h)h.textContent="फॉर्म डाउनलोड हो गया";\n'
  + '    if(p)p.innerHTML="आपका टोकन नंबर इस फॉर्म पर छपा है। <b>इस फॉर्म को भरकर टोकन के साथ केंद्र पर ले जाएँ।</b> फॉर्म न दिखे तो नीचे वाले बटन से दोबारा डाउनलोड करें।";\n'
  + '    if(btns)btns.style.display="block";\n'
  + '    if(!zzDownloaded){zzDownloaded=true;try{zzDownloadForm();}catch(e){}}\n'
  + '  }else{\n'
  + '    if(h)h.textContent="आपका टोकन तैयार है";\n'
  + '    if(p)p.innerHTML="काउंटर पर यह टोकन नंबर बताएँ और सेवा का शुल्क दुकान पर दें। कोई फॉर्म डाउनलोड नहीं होता &mdash; CM कमल योजना चुनने पर ही फॉर्म मिलता है।";\n'
  + '    if(btns)btns.style.display="none";\n'
  + '  }\n'
  + '  sec.style.display="block";\n'
  + '  try{var r=sec.getBoundingClientRect();if(r.top>window.innerHeight-80)sec.scrollIntoView({block:"center"});}catch(e){}\n'
  + '}\n'
  + '\n'
  + 'function zzAfterToken(){\n'
  + '  var svc=ZZ_SVC;\n'
  + '  try{\n'
  + '    google.script.run.withSuccessHandler(function(r){zzPanelFor(r||{});})\n'
  + '      .withFailureHandler(function(){zzPanelFor({});})\n'
  + '      .setTokenService(ZZ_TOK,svc?svc.id:"");\n'
  + '  }catch(e){zzPanelFor({});}\n'
  + '}\n'
  + '\n'
  + 'var zzPrevOnOk=window.onOk;\n'
  + 'window.onOk=function(res){\n'
  + '  if(zzPrevOnOk)zzPrevOnOk(res);\n'
  + '  if(!res||!res.ok)return;\n'
  + '  ZZ_TOK=res.token;ZZ_NAME=res.name||"";ZZ_MOB=(document.getElementById("mb")||{}).value||"";\n'
  + '  var sel=document.getElementById("zzsvc");if(sel)sel.disabled=true;\n'
  + '  zzAfterToken();\n'
  + '};\n'
  + '</script>\n'
  + '<div id="zzsec">\n'
  + '  <h3 id="zzsec_h">फॉर्म डाउनलोड हो गया</h3>\n'
  + '  <p id="zzsec_p">आपका टोकन नंबर इस फॉर्म पर छपा है। <b>इस फॉर्म को भरकर टोकन के साथ केंद्र पर ले जाएँ।</b> फॉर्म न दिखे तो नीचे वाले बटन से दोबारा डाउनलोड करें।</p>\n'
  + '  <div id="zzsvcinfo"></div>\n'
  + '  <div id="zzformbtns">\n'
  + '    <button onclick="zzDownloadForm()">फॉर्म फिर से डाउनलोड करें / Download form again</button>\n'
  + '    <button class="exbtn" onclick="zzShowExample()">उदाहरण फॉर्म देखें / See the example form</button>\n'
  + '    <div id="zzex"><div class="exnote">यह सिर्फ उदाहरण है — इसे भरकर न लाएँ / This is only an example</div><img id="zzeximg" alt="example form"></div>\n'
  + '  </div>\n'
  + '</div>\n';

/* ---- services (server side) ----------------------------------------------
   The page asks for this list and sends back only an id. The name and the
   amount written on the row always come from here, never from the browser.
   The same ids must exist in the staff backend (apps-script/Tokens.gs) and in
   the page's fallback copy at the top of ZZ_BLOCK_HTML.
--------------------------------------------------------------------------- */
var ZZ_SERVICES = [
  { id: 'pan', name: 'PAN कार्ड सेवा', amount: '₹150' },
  { id: 'voter', name: 'Voter ID सेवा', amount: '₹50' },
  { id: 'voter-print-plain', name: 'Voter ID — plain printout', amount: '₹10' },
  { id: 'voter-print-lam', name: 'Voter ID — laminated card', amount: '₹50' },
  { id: 'voter-print-pvc', name: 'Voter ID — Smart/PVC card', amount: '₹100' },
  { id: 'aadhaar-print-plain', name: 'आधार — plain printout', amount: '₹10' },
  { id: 'aadhaar-print-lam', name: 'आधार — laminated card', amount: '₹50' },
  { id: 'aadhaar-print-pvc', name: 'आधार — PVC card', amount: '₹100' },
  { id: 'idprint-plain', name: 'ID print (कोई भी ID) — plain', amount: '₹10' },
  { id: 'idprint-lam', name: 'ID print — laminated', amount: '₹50' },
  { id: 'idprint-pvc', name: 'ID print — PVC', amount: '₹100' },
  { id: 'kamal', name: 'CM कमल योजना', amount: '₹0 (निःशुल्क)', kamal: true },
  { id: 'rail', name: 'रेल टिकट बुकिंग', amount: 'MRP + ₹20' },
  { id: 'insurance', name: 'बीमा सेवा', amount: 'कोई extra charge नहीं' },
  { id: 'ayushman', name: 'आयुष्मान सहायता', amount: 'दुकान पर पूछें' },
  { id: 'passport', name: 'पासपोर्ट आवेदन सहायता', amount: '₹3000' },
  { id: 'puc', name: 'वाहन प्रदूषण / PUC', amount: 'printed price + ₹10' },
  { id: 'rto', name: 'ड्राइविंग लाइसेंस व RTO', amount: '₹50 – ₹200' },
  { id: 'print', name: 'Print out', amount: '₹10/पेज, ₹7/शीट' },
  { id: 'consulting', name: 'Consulting (30 मिनट)', amount: '₹200' },
  { id: 'police', name: 'Police Verification (UP)', amount: '₹100' },
  { id: 'caste', name: 'Caste Certificate', amount: '₹100' },
  { id: 'income', name: 'Income Certificate', amount: '₹100' },
  { id: 'domicile', name: 'Domicile Certificate', amount: '₹100' },
  { id: 'jeevan', name: 'जीवन प्रमाण / Jeevan Pramaan', amount: 'दुकान पर पूछें' },
  { id: 'website', name: 'वेबसाइट / ऐप सेवा', amount: 'दुकान पर पूछें' },
  { id: 'other', name: 'अन्य / Other', amount: 'दुकान पर पूछें' }
];

/* CM KAMAL free window (owner, 21 Dec 2026): no charge, and the service must
   disappear from the portal by itself once 22 Dec 2026 ends. The check uses the
   server clock (Apps Script), never the visitor's device. */
var ZZ_KAMAL_UNTIL_MS = Date.parse('2026-12-23T00:00:00+05:30');
function zzKamalOpen_() { return new Date().getTime() < ZZ_KAMAL_UNTIL_MS; }

function getServices() {
  var out = [];
  for (var i = 0; i < ZZ_SERVICES.length; i++) {
    var s = ZZ_SERVICES[i];
    if (s.id === 'kamal' && !zzKamalOpen_()) continue;   // auto-expired, server-side
    out.push({ id: s.id, name: s.name, amount: s.amount, kamal: !!s.kamal });
  }
  return { ok: true, services: out };
}

function zzService_(id) {
  var want = String(id || '');
  if (want === 'kamal' && !zzKamalOpen_()) return null;   // closed after 22 Dec 2026
  for (var i = 0; i < ZZ_SERVICES.length; i++) {
    if (ZZ_SERVICES[i].id === want) return ZZ_SERVICES[i];
  }
  return null;
}

/* Column headers F..J once: Type, Staff, Service, Amount, Payment. Existing
   rows keep their values; only an empty header row gets written. */
function zzHeaders_(sh) {
  try {
    var h = sh.getRange(1, 6, 1, 5).getValues()[0];
    if (String(h[0] || '') === '' && String(h[2] || '') === '') {
      sh.getRange(1, 6, 1, 5).setValues([['Type', 'Staff', 'Service', 'Amount', 'Payment']]);
      sh.getRange(1, 6, 1, 5).setFontWeight('bold');
    }
  } catch (e) {}
}

/* Called by the page right after a token is issued. Finds today's row for that
   token and writes the service, its charge and Payment = Pending. A row that
   already carries a service is left alone; its service is returned instead. */
function setTokenService(token, serviceId) {
  var svc = zzService_(serviceId);
  if (!svc) return { ok: false, error: 'unknown service' };
  var tok = parseInt(token, 10);
  if (!tok) return { ok: false, error: 'bad token' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'busy' }; }
  try {
    var sh = getSheet_();
    zzHeaders_(sh);
    var last = sh.getLastRow();
    if (last < 2) return { ok: false, error: 'no rows' };
    var width = Math.max(sh.getLastColumn(), 10);
    var rows = sh.getRange(2, 1, last - 1, width).getValues();
    var pick = -1;
    for (var i = rows.length - 1; i >= 0; i--) {
      if (Number(rows[i][0]) === tok && String(rows[i][7] || '').trim() === '') { pick = i; break; }
    }
    if (pick < 0) {
      for (var j = rows.length - 1; j >= 0; j--) {
        if (Number(rows[j][0]) === tok) { pick = j; break; }
      }
    }
    if (pick < 0) return { ok: false, error: 'token not found' };
    var existing = String(rows[pick][7] || '').trim();
    var kamalName = zzService_('kamal').name;
    if (existing) {
      return {
        ok: true, token: tok, service: existing, amount: String(rows[pick][8] || ''),
        already: true, kamal: existing === kamalName
      };
    }
    sh.getRange(pick + 2, 8, 1, 3).setValues([[svc.name, svc.amount, 'Pending']]);
    return { ok: true, token: tok, service: svc.name, amount: svc.amount, kamal: !!svc.kamal };
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

// The page header date, rebuilt on every request so it can never go stale. It was a
// hardcoded string in the served HTML until 16 Dec 2026 and stayed on 15 December.
function zzDateHi_() {
  var s = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd').split('-');
  var months = ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
  return Number(s[2]) + ' ' + months[Number(s[1]) - 1] + ' ' + s[0];
}

/* ---- Customer self-cancel (Deepak, 16 Dec 2026) -------------------------
   The customer page offers "टोकन लें" and "टोकन रद्द करें". To cancel, the
   customer re-enters the token number, name, mobile and the service; all four
   must match today's row. A wrong detail gets the same reply as a token that
   does not exist, so nobody can probe which numbers exist. */

var ZZ_EVENTS_TAB = 'Events';

function zzEventsSheet_() {
  var ss = getSheet_().getParent();
  var ev = ss.getSheetByName(ZZ_EVENTS_TAB);
  if (!ev) {
    ev = ss.insertSheet(ZZ_EVENTS_TAB);
    ev.appendRow(['ts', 'token', 'kind', 'name']);
    ev.getRange(1, 1, 1, 4).setFontWeight('bold');
  }
  return ev;
}

function zzLogEvent_(token, kind, name) {
  try {
    zzEventsSheet_().appendRow([new Date(), Number(token) || 0, String(kind || ''), String(name || '')]);
  } catch (e) {}
}

function zzNormName_(v) { return String(v || '').replace(/\s+/g, ' ').trim().toLowerCase(); }
function zzDigits_(v) { return String(v || '').replace(/\D/g, ''); }

function zzRowDay_(row) {
  var raw = row[4];
  if (raw instanceof Date) return Utilities.formatDate(raw, 'Asia/Kolkata', 'yyyy-MM-dd');
  var m = String(row[3] || '').match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  if (!m) return '';
  var mo = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[2].toLowerCase()) + 1;
  if (!mo) return '';
  return m[3] + '-' + ('0' + mo).slice(-2) + '-' + ('0' + m[1]).slice(-2);
}

/* dry = true checks the four details without touching the row, so the page can
   show the confirm step before anything changes. */
function cancelByCustomer(tokenNo, name, mobile, serviceId, dry) {
  var generic = { ok: false, error: 'details match nahi hui' };
  var tok = parseInt(tokenNo, 10);
  if (!tok) return generic;
  var svc = zzService_(serviceId);
  if (!svc) return generic;
  var nm = zzNormName_(name), mb = zzDigits_(mobile);
  if (nm.length < 2 || mb.length !== 10) return generic;
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'busy' }; }
  try {
    var sh = getSheet_();
    var last = sh.getLastRow();
    if (last < 2) return generic;
    var width = Math.max(sh.getLastColumn(), 11);
    var rows = sh.getRange(2, 1, last - 1, width).getValues();
    var today = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
    for (var i = 0; i < rows.length; i++) {
      if (Number(rows[i][0]) !== tok) continue;
      if (zzRowDay_(rows[i]) !== today) continue;
      if (zzNormName_(rows[i][1]) !== nm) continue;
      if (zzDigits_(rows[i][2]) !== mb) continue;
      if (String(rows[i][7] || '').trim() !== String(svc.name).trim()) continue;
      var st = String(rows[i][10] || '').trim().toLowerCase();
      var fullName = String(rows[i][1] || '').trim();
      var first = fullName.split(/\s+/)[0];
      if (st === 'cancelled') return { ok: true, token: tok, name: fullName, first: first, already: true };
      if (st === 'done') return { ok: false, error: 'token poora ho chuka hai' };
      if (dry) return { ok: true, token: tok, name: fullName, first: first, dry: true };
      sh.getRange(1, 11).setValue('Status');
      sh.getRange(i + 2, 11).setValue('Cancelled');
      zzLogEvent_(tok, 'cancelled', first);
      return { ok: true, token: tok, name: fullName, first: first };
    }
    return generic;
  } finally { try { lock.releaseLock(); } catch (e2) {} }
}
