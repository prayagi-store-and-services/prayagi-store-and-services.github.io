/**
 * Token form download for the customer token page - 15 Dec 2026.
 * After a token is issued the customer gets a filled-in intake form as a PDF
 * (token number, name, mobile, date printed) and the page tells them to bring it
 * to the centre. A second, clearly marked EXAMPLE form is shown on the page.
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
  + '</style>\n'
  + '<script>\n'
  + 'var ZZ_TOK=null, ZZ_NAME="", ZZ_MOB="";\n'
  + 'function zzWarn(){\n'
  + '  if(document.getElementById("zzwarn"))return;\n'
  + '  var inp=document.getElementById("mb");if(!inp)return;\n'
  + '  var anchor=inp,p=inp.previousElementSibling;if(p&&p.tagName==="LABEL")anchor=p;\n'
  + '  var d=document.createElement("div");d.id="zzwarn";\n'
  + '  d.innerHTML="आधार से जुड़ा हुआ मोबाइल नंबर ही लिखें। कोई दूसरा नंबर न डालें — OTP उसी नंबर पर आएगा।";\n'
  + '  anchor.parentNode.insertBefore(d,anchor);\n'
  + '}\n'
  + 'zzWarn();setTimeout(zzWarn,800);\n'
  + 'function zzPad(n){return (n<10?"0":"")+n;}\n'
  + 'function zzToday(){var d=new Date();return d.getDate()+"-"+(d.getMonth()+1)+"-"+d.getFullYear();}\n'
  + 'function zzWrap(ctx,text,maxw){var words=String(text).split(" "),lines=[],cur="";for(var i=0;i<words.length;i++){var t=cur?cur+" "+words[i]:words[i];if(ctx.measureText(t).width>maxw&&cur){lines.push(cur);cur=words[i];}else{cur=t;}}if(cur)lines.push(cur);return lines;}\n'
  + 'function zzForm(data,example){\n'
  + '  var W=1240,H=1754,c=document.createElement("canvas");c.width=W;c.height=H;var x=c.getContext("2d");\n'
  + '  x.fillStyle="#ffffff";x.fillRect(0,0,W,H);\n'
  + '  var ink="#111827",grey="#4b5563",fill=example?"#1d4ed8":"#111827";\n'
  + '  function center(t,y,size,bold,col){x.textAlign="center";x.fillStyle=col||ink;x.font=(bold?"700 ":"")+size+"px sans-serif";x.fillText(t,W/2,y);x.textAlign="left";}\n'
  + '  function left(t,y,size,bold,col){x.textAlign="left";x.fillStyle=col||ink;x.font=(bold?"700 ":"")+size+"px sans-serif";x.fillText(t,90,y);}\n'
  + '  function rule(y){x.strokeStyle="#9aa4b2";x.lineWidth=2;x.beginPath();x.moveTo(90,y);x.lineTo(W-90,y);x.stroke();}\n'
  + '  function box(y,h){x.strokeStyle="#cbd5e0";x.lineWidth=2;x.strokeRect(80,y,W-160,h);}\n'
  + '  center("प्रयागी स्टोर एंड सर्विसेज",96,44,true);\n'
  + '  center("जन सेवा केंद्र, नैनी, प्रयागराज  ·  92359 39809",138,26,false,grey);\n'
  + '  rule(168);\n'
  + '  center("CM कमल योजना — आवेदन हेतु जानकारी फॉर्म",214,38,true);\n'
  + '  center("केंद्र पर सहायता के लिए यह फॉर्म भरकर टोकन के साथ लाएँ",252,24,false,grey);\n'
  + '  box(282,150);\n'
  + '  left("टोकन नंबर",320,26,false,grey);\n'
  + '  x.textAlign="right";x.fillStyle=grey;x.font="26px sans-serif";x.fillText("दिनांक",W-100,320);x.fillStyle=fill;x.font="700 32px sans-serif";x.fillText(data.date,W-100,364);x.textAlign="left";\n'
  + '  x.fillStyle="#1a365d";x.font="700 86px sans-serif";x.fillText(String(data.token),300,412);\n'
  + '  left("यह सरकारी फॉर्म नहीं है। सरकारी पोर्टल cmkamal.up.gov.in पर आवेदन होता है; केंद्र सिर्फ सहायता करता है।",470,22,false,grey);\n'
  + '  var y=500;\n'
  + '  function labelAt(lx,ly,txt){x.textAlign="left";x.fillStyle=ink;x.font="700 26px sans-serif";x.fillText(txt,lx,ly);}\n'
  + '  function valAt(lx,ly,val){if(val){x.fillStyle=fill;x.font="600 26px sans-serif";x.fillText(val,lx,ly);}}\n'
  + '  function uline(a,by,b){x.strokeStyle="#6b7280";x.lineWidth=2;x.beginPath();x.moveTo(a,by);x.lineTo(b,by);x.stroke();}\n'
  + '  function full(label,val){labelAt(90,y+20,label);uline(90,y+54,W-90);valAt(100,y+44,val);y+=58;}\n'
  + '  function half(l1,v1,l2,v2){var mid=W/2+6;labelAt(90,y+20,l1);uline(90,y+54,mid-24);valAt(100,y+44,v1);labelAt(mid+34,y+20,l2);uline(mid+34,y+54,W-90);valAt(mid+44,y+44,v2);y+=58;}\n'
  + '  function digits(label,count,val){labelAt(90,y+22,label);var bw=70,gap=16,total=count*bw+(count-1)*gap,sx=(W-total)/2,by=y+30;for(var i=0;i<count;i++){var bx=sx+i*(bw+gap);x.strokeStyle="#94a3b8";x.lineWidth=2;x.strokeRect(bx,by,bw,52);var ch=val?String(val).charAt(i):"";if(ch){x.fillStyle=fill;x.font="600 32px sans-serif";x.textAlign="center";x.fillText(ch,bx+bw/2,by+38);x.textAlign="left";}}y=by+66;}\n'
  + '  full("नाम (आधार के अनुसार)",data.name);\n'
  + '  full("मोबाइल नंबर (जिस पर OTP आया)",data.mobile);\n'
  + '  digits("आधार नंबर (12 अंक)",12,example?"123456789012":"");\n'
  + '  full("वोटर आईडी (EPIC) नंबर  /  फॉर्म-6 पंजीकरण संख्या",example?"ABC1234567":"");\n'
  + '  half("राज्य",example?"उत्तर प्रदेश":"","जिला",example?"प्रयागराज":"");\n'
  + '  full("विधानसभा क्षेत्र",example?"सोरांव":"");\n'
  + '  half("भाग संख्या",example?"112":"","क्रम संख्या",example?"450":"");\n'
  + '  full("तहसील / ब्लॉक / ग्राम पंचायत",example?"सदर / कोरांव / बारा":"");\n'
  + '  half("वैवाहिक स्थिति",example?"विवाहित":"","वर्ग",example?"सामान्य":"");\n'
  + '  full("काम का क्षेत्र (जैसे: सिलाई, ब्यूटी पार्लर, छोटी दुकान)",example?"सिलाई":"");\n'
  + '  full("बैंक का पूरा नाम",example?"भारतीय स्टेट बैंक":"");\n'
  + '  full("बैंक खाता संख्या (आधार से जुड़ा)",example?"3XXXXXXXX123":"");\n'
  + '  digits("IFSC कोड (11 अक्षर)",11,example?"SBIN0001234":"");\n'
  + '  full("हस्ताक्षर",example?"(यहाँ हस्ताक्षर)":"");\n'
  + '  box(1408,162);\n'
  + '  left("केंद्र पर लाने से पहले",1438,24,true);\n'
  + '  var notes=["1. यह फॉर्म हाथ से भरें और टोकन नंबर के साथ केंद्र पर लाएँ।",\n'
  + '             "2. वोटर लिस्ट से राज्य, जिला, विधानसभा, भाग संख्या और क्रम संख्या भरें।",\n'
  + '             "3. आधार की ताज़ा e-Aadhaar प्रति (15 दिन से पुरानी न हो) साथ रखें।",\n'
  + '             "4. पंजीकरण निःशुल्क है। किसी को भी OTP, आधार नंबर या पैसा न दें।"];\n'
  + '  for(var i=0;i<notes.length;i++){left(notes[i],1470+i*28,23,false,grey);}\n'
  + '  box(1582,126);\n'
  + '  left("केंद्र के लिए / For office use",1612,24,true);\n'
  + '  left("फॉर्म मिला (तारीख): ______________________",1650,23,false,grey);\n'
  + '  left("द्वारा जाँचा: ______________________   हस्ताक्षर: ______________________",1690,23,false,grey);\n'
  + '  center("टोकन "+String(data.token)+"  ·  "+data.date+"  ·  प्रयागी स्टोर एंड सर्विसेज",1740,22,false,"#6b7280");\n'
  + '  if(example){\n'
  + '    x.save();x.translate(W/2,H/2);x.rotate(-0.35);x.globalAlpha=0.16;x.fillStyle="#b3261e";x.font="700 150px sans-serif";x.textAlign="center";x.fillText("उदाहरण",0,0);x.font="700 90px sans-serif";x.fillText("EXAMPLE",0,110);x.restore();\n'
  + '    x.globalAlpha=1;x.fillStyle="#b3261e";x.font="700 26px sans-serif";x.textAlign="center";x.fillText("यह उदाहरण है — इसे भरकर न लाएँ",W/2,32);x.textAlign="left";\n'
  + '  }\n'
  + '  return c;\n'
  + '}\n'
  + 'function zzPdf(jpegDataUrl,w,h){\n'
  + '  var b64=jpegDataUrl.split(",")[1],bin=atob(b64),n=bin.length,img=new Uint8Array(n);\n'
  + '  for(var i=0;i<n;i++)img[i]=bin.charCodeAt(i);\n'
  + '  var enc=function(s){var o=new Uint8Array(s.length);for(var i=0;i<s.length;i++)o[i]=s.charCodeAt(i)&0xff;return o;};\n'
  + '  var parts=[],offsets=[],len=0;\n'
  + '  function push(u){parts.push(u);len+=u.length;}\n'
  + '  push(enc("%PDF-1.4\\n"));\n'
  + '  var objs=[\n'
  + '    "<< /Type /Catalog /Pages 2 0 R >>",\n'
  + '    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",\n'
  + '    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+w+" "+h+"] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>"\n'
  + '  ];\n'
  + '  for(var k=0;k<objs.length;k++){offsets.push(len);push(enc((k+1)+" 0 obj\\n"+objs[k]+"\\nendobj\\n"));}\n'
  + '  offsets.push(len);push(enc("4 0 obj\\n<< /Type /XObject /Subtype /Image /Width "+w+" /Height "+h+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+n+" >>\\nstream\\n"));push(img);push(enc("\\nendstream\\nendobj\\n"));\n'
  + '  var cont="q "+w+" 0 0 "+h+" 0 0 cm /Im0 Do Q";\n'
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
  + 'function zzSave(canvas,name){\n'
  + '  var url=canvas.toDataURL("image/jpeg",0.92);\n'
  + '  var bytes=zzPdf(url,canvas.width,canvas.height);\n'
  + '  var blob=new Blob([bytes],{type:"application/pdf"});\n'
  + '  if(window.navigator&&window.navigator.msSaveOrOpenBlob){window.navigator.msSaveOrOpenBlob(blob,name);return;}\n'
  + '  var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.rel="noopener";\n'
  + '  document.body.appendChild(a);a.click();\n'
  + '  setTimeout(function(){URL.revokeObjectURL(a.href);if(a.parentNode)a.parentNode.removeChild(a);},4000);\n'
  + '}\n'
  + 'function zzDownloadForm(){\n'
  + '  if(ZZ_TOK===null)return;\n'
  + '  var cv=zzForm({token:ZZ_TOK,name:ZZ_NAME,mobile:ZZ_MOB,date:zzToday()},false);\n'
  + '  zzSave(cv,"token-"+ZZ_TOK+"-form.pdf");\n'
  + '}\n'
  + 'function zzShowExample(){\n'
  + '  var box=document.getElementById("zzex");\n'
  + '  if(!box)return;\n'
  + '  var img=document.getElementById("zzeximg");\n'
  + '  if(img&&img.getAttribute("src")){box.style.display="block";return;}\n'
  + '  var cv=zzForm({token:"27",name:"सीमा देवी",mobile:"98765 43210",date:zzToday()},true);\n'
  + '  if(img){img.src=cv.toDataURL("image/png");box.style.display="block";}\n'
  + '}\n'
  + 'var zzPrevOnOk=window.onOk;\n'
  + 'window.onOk=function(res){\n'
  + '  if(zzPrevOnOk)zzPrevOnOk(res);\n'
  + '  if(!res||!res.ok)return;\n'
  + '  ZZ_TOK=res.token;ZZ_NAME=res.name||"";ZZ_MOB=(document.getElementById("mb")||{}).value||"";\n'
  + '  var s=document.getElementById("zzsec");if(s)s.style.display="block";\n'
  + '  try{zzDownloadForm();}catch(e){}\n'
  + '};\n'
  + '</script>\n'
  + '<div id="zzsec">\n'
  + '  <h3>फॉर्म डाउनलोड हो गया</h3>\n'
  + '  <p>आपका टोकन नंबर इस फॉर्म पर छपा है। <b>इस फॉर्म को भरकर टोकन के साथ केंद्र पर ले जाएँ।</b> फॉर्म न दिखे तो नीचे वाले बटन से दोबारा डाउनलोड करें।</p>\n'
  + '  <button onclick="zzDownloadForm()">फॉर्म फिर से डाउनलोड करें / Download form again</button>\n'
  + '  <button class="exbtn" onclick="zzShowExample()">उदाहरण फॉर्म देखें / See the example form</button>\n'
  + '  <div id="zzex"><div class="exnote">यह सिर्फ उदाहरण है — इसे भरकर न लाएँ / This is only an example</div><img id="zzeximg" alt="example form"></div>\n'
  + '</div>\n';
