var ZZ_TOK=null, ZZ_NAME="", ZZ_MOB="";

function zzWarn(){
  if(document.getElementById("zzwarn"))return;
  var inp=document.getElementById("mb");if(!inp)return;
  var anchor=inp,p=inp.previousElementSibling;if(p&&p.tagName==="LABEL")anchor=p;
  var d=document.createElement("div");d.id="zzwarn";
  d.innerHTML="आधार से जुड़ा हुआ मोबाइल नंबर ही लिखें। कोई दूसरा नंबर न डालें — OTP उसी नंबर पर आएगा।";
  anchor.parentNode.insertBefore(d,anchor);
}
zzWarn();setTimeout(zzWarn,800);

function zzPad(n){return (n<10?"0":"")+n;}
function zzToday(){var d=new Date();return d.getDate()+"-"+(d.getMonth()+1)+"-"+d.getFullYear();}

function zzForm(data,example){
  var LW=1240,LH=1754,SC=1.3339;
  var c=document.createElement("canvas");
  c.width=Math.round(LW*SC);c.height=Math.round(LH*SC);
  var ctx=c.getContext("2d");
  ctx.scale(SC,SC);
  ctx.fillStyle="#ffffff";ctx.fillRect(0,0,LW,LH);
  var ink="#111827",grey="#4b5563",hintCol="#6b7280",fill=example?"#1d4ed8":"#111827",bandCol="#e8ecf1";
  var M=60,R=1180,W=R-M;
  var y=0;

  function font(size,bold){ctx.font=(bold?"700 ":"500 ")+size+"px sans-serif";}
  function T(t,x,yy,size,bold,col,align){font(size,bold);ctx.fillStyle=col||ink;ctx.textAlign=align||"left";ctx.fillText(t,x,yy);ctx.textAlign="left";}
  function tw(t,size,bold){font(size,bold);return ctx.measureText(t).width;}
  function rule(x1,x2,yy,w){ctx.strokeStyle="#8d97a5";ctx.lineWidth=w||1.5;ctx.beginPath();ctx.moveTo(x1,yy);ctx.lineTo(x2,yy);ctx.stroke();}
  function rect(x1,y1,w1,h1,fc,sc){if(fc){ctx.fillStyle=fc;ctx.fillRect(x1,y1,w1,h1);}if(sc){ctx.strokeStyle=sc;ctx.lineWidth=1.5;ctx.strokeRect(x1,y1,w1,h1);}}
  function chk(cx,cy,on){ctx.strokeStyle="#4b5563";ctx.lineWidth=1.4;ctx.strokeRect(cx,cy,14,14);if(on){ctx.beginPath();ctx.strokeStyle=fill;ctx.lineWidth=2.4;ctx.moveTo(cx+3,cy+7.5);ctx.lineTo(cx+6,cy+11);ctx.lineTo(cx+12,cy+3);ctx.stroke();}}
  function wrap(t,maxw,size,bold){var words=String(t).split(" "),lines=[],cur="";for(var i=0;i<words.length;i++){var nxt=cur?cur+" "+words[i]:words[i];if(tw(nxt,size,bold)>maxw&&cur){lines.push(cur);cur=words[i];}else{cur=nxt;}}if(cur)lines.push(cur);return lines;}
  function fit(t,maxw,size,bold){var s=size;while(s>8&&tw(t,s,bold)>maxw){s-=0.5;}return s;}

  /* ---------- header ---------- */
  T("मुख्यमंत्री कर्मशील आत्मनिर्भर महिला लाभ योजना (CM-KAMAL)",LW/2,52,26,true,ink,"center");
  T("आवेदन हेतु ऑफ़लाइन इंटेक फॉर्म — ग्राहक स्वयं भरें",LW/2,78,18,true,ink,"center");
  rect(M,90,W,56,"#f4f5f7","#4b5563");
  T("यह केंद्र का इंटेक फॉर्म है — सरकारी फॉर्म नहीं।",LW/2,114,17,true,ink,"center");
  T("इससे केवल ऑनलाइन आवेदन भरने में मदद ली जाएगी।",LW/2,136,17,true,ink,"center");

  /* ---------- token band ---------- */
  rect(M,158,W,74,"#eaf1fb","#9db7d8");
  T("टोकन नंबर / Token",M+16,180,15,true,grey);
  T(String(data.token),M+16,224,44,true,"#1a365d");
  T("दिनांक / Date",R-16,180,15,true,grey,"right");
  T(String(data.date),R-16,214,24,true,fill,"right");

  y=250;

  function sec(n,title){
    y+=4;
    rect(M,y,W,30,bandCol,null);
    T(n+". "+title,M+8,y+21,17,true,ink);
    y+=40;
  }
  function label(txt){T(txt,M,y+20,16,true,ink);return M+tw(txt,16,true)+8;}
  function lineField(txt,val,hintTxt){
    var x1=label(txt);
    var x2=hintTxt?R-tw(hintTxt,14,false)-10:R;
    rule(x1,x2,y+26);
    if(val)T(String(val),x1+4,y+21,fit(String(val),x2-x1-8,16,false),false,fill);
    if(hintTxt)T(hintTxt,R-tw(hintTxt,14,false),y+21,14,false,hintCol);
    y+=34;
  }
  function boxes(x0,n,val,bw,bh,gap){
    for(var i=0;i<n;i++){
      var bx=x0+i*(bw+gap);
      ctx.strokeStyle="#6b7280";ctx.lineWidth=1.4;
      ctx.strokeRect(bx,y+6,bw,bh);
      var ch=val?String(val).charAt(i):"";
      if(ch)T(ch,bx+bw/2,y+6+bh-9,Math.min(20,bh-8),true,fill,"center");
    }
    return x0+n*bw+(n-1)*gap;
  }
  function digitField(txt,n,val,hintTxt,bw,bh,gap){
    var x1=label(txt);
    var end=boxes(x1,n,val,bw||38,bh||28,gap||6);
    if(hintTxt)T(hintTxt,end+10,y+26,14,false,hintCol);
    y+=(bh||28)+18;
  }
  function twoFields(l1,v1,l2,v2){
    var mid=M+W/2-10;
    T(l1,M,y+20,16,true,ink);
    var a1=M+tw(l1,16,true)+8;
    rule(a1,mid-20,y+26);
    if(v1)T(String(v1),a1+4,y+21,fit(String(v1),mid-20-a1-8,16,false),false,fill);
    T(l2,mid+20,y+20,16,true,ink);
    var a2=mid+20+tw(l2,16,true)+8;
    rule(a2,R,y+26);
    if(v2)T(String(v2),a2+4,y+21,fit(String(v2),R-a2-8,16,false),false,fill);
    y+=34;
  }
  function chkRow(items,onIndexes){
    var cx=M;
    for(var i=0;i<items.length;i++){
      var on=onIndexes&&onIndexes.indexOf(i)>=0;
      chk(cx,y+8,on);
      T(items[i].t,cx+20,y+20,15,items[i].bold!==false,ink);
      cx+=20+tw(items[i].t,15,items[i].bold!==false)+22;
    }
    y+=30;
  }

  /* ---------- 1. personal ---------- */
  sec(1,"व्यक्तिगत विवरण (आधार कार्ड के अनुसार)");
  lineField("नाम (हिंदी में):",data.name);
  lineField("Name (in English):",example?"Seema Devi":"");
  lineField("पिता / पति का नाम:",example?"रामलाल":"");

  var a1=label("आधार संख्या:");
  var aEnd=boxes(a1,12,example?"123456789012":"",38,28,6);
  T("(12 अंक)",aEnd+10,y+26,14,false,hintCol);
  y+=46;

  var m1=label("आधार में पंजीकृत मोबाइल नंबर:");
  var mEnd=boxes(m1,10,data.mobile?String(data.mobile).replace(/\D/g,""):(example?"9876543210":""),38,28,6);
  T("(OTP इसी नंबर पर आएगा)",mEnd+10,y+26,14,false,hintCol);
  y+=46;

  var b1=label("बात करने का मोबाइल नंबर:");
  var bEnd=boxes(b1,10,example?"9876543211":"",38,28,6);
  T("(अगर ऊपर वाले से अलग हो)",bEnd+10,y+26,14,false,hintCol);
  y+=42;

  /* ---------- 2. voter ---------- */
  sec(2,"वोटर आईडी (EPIC) विवरण — तीन में से एक पर टिक करें");
  (function(){
    var i0=example?0:-1;
    chk(M,y+6,example);
    T("EPIC नंबर उपलब्ध है",M+22,y+18,15,true,ink);
    var lx=M+22+tw("EPIC नंबर उपलब्ध है",15,true)+26;
    T("EPIC नंबर:",lx,y+18,15,true,ink);
    var sx=lx+tw("EPIC नंबर:",15,true)+8;
    rule(sx,R,y+24);
    if(example)T("ABC1234567",sx+4,y+19,15,false,fill);
    y+=30;
    chk(M,y+6,false);
    T("फॉर्म-6 का पंजीकरण संख्या उपलब्ध है",M+22,y+18,15,true,ink);
    var fx=M+22+tw("फॉर्म-6 का पंजीकरण संख्या उपलब्ध है",15,true)+26;
    T("संख्या:",fx,y+18,15,true,ink);
    var gx=fx+tw("संख्या:",15,true)+8;
    rule(gx,R,y+24);
    y+=30;
    chk(M,y+6,false);
    T("उपरोक्त दोनों उपलब्ध नहीं हैं",M+22,y+18,15,true,ink);
    y+=34;
  })();

  /* ---------- 3. address ---------- */
  sec(3,"पता");
  (function(){
    T("क्षेत्र:",M,y+18,15,true,ink);
    var cx=M+tw("क्षेत्र:",15,true)+12;
    var opts=["ग्रामीण","शहरी"];
    for(var i=0;i<opts.length;i++){
      chk(cx,y+5,example&&i===0);
      T(opts[i],cx+20,y+17,15,false,ink);
      cx+=20+tw(opts[i],15,false)+30;
    }
    y+=30;
  })();
  lineField("मकान नं. / गाँव–मोहल्ला:",example?"12, बारा":"");
  twoFields("ग्राम पंचायत / वार्ड:",example?"बारा":"","विकासखंड (ब्लॉक):",example?"कोरांव":"");
  (function(){
    T("तहसील:",M,y+20,16,true,ink);
    var t1=M+tw("तहसील:",16,true)+8;
    var c1=M+W*0.34;
    rule(t1,c1,y+26);
    if(example)T("सदर",t1+4,y+21,16,false,fill);
    T("जनपद:",c1+16,y+20,16,true,ink);
    var t2=c1+16+tw("जनपद:",16,true)+8;
    var c2=M+W*0.68;
    rule(t2,c2,y+26);
    if(example)T("प्रयागराज",t2+4,y+21,16,false,fill);
    T("पिन कोड:",c2+16,y+20,16,true,ink);
    var p1=c2+16+tw("पिन कोड:",16,true)+8;
    boxes(p1,6,example?"212501":"",30,26,5);
    y+=42;
  })();

  /* ---------- 4. marital / category ---------- */
  sec(4,"वैवाहिक स्थिति एवं वर्ग");
  (function(){
    T("वैवाहिक स्थिति:",M,y+18,15,true,ink);
    var cx=M+tw("वैवाहिक स्थिति:",15,true)+12;
    var items=["विवाहित","अविवाहित","तलाकशुदा","विधवा"];
    for(var i=0;i<items.length;i++){
      chk(cx,y+5,example&&i===0);
      T(items[i],cx+20,y+17,15,false,ink);
      cx+=20+tw(items[i],15,false)+26;
    }
    y+=30;
    T("वर्ग:",M,y+18,15,true,ink);
    var dx=M+tw("वर्ग:",15,true)+12;
    var cats=["सामान्य","अन्य पिछड़ा वर्ग (OBC)","अनुसूचित जाति (SC)","अनुसूचित जनजाति (ST)","आर्थिक रूप से कमजोर वर्ग (EWS)"];
    for(var k=0;k<cats.length;k++){
      chk(dx,y+5,example&&k===0);
      T(cats[k],dx+20,y+17,14,false,ink);
      dx+=20+tw(cats[k],14,false)+18;
    }
    y+=34;
  })();

  /* ---------- 5. work sector ---------- */
  sec(5,"कार्य क्षेत्र एवं व्यवसाय — आप किस सेक्टर में काम करना चाहती हैं? (एक पर टिक करें)");
  (function(){
    var left=["कृषि","एमएसएमई एवं स्थानीय कारीगरी","सेवा एवं तकनीकी क्षेत्र","खाद्य प्रसंस्करण एवं सूखे खाद्य पदार्थ","स्नैक्स, बेकरी एवं रेडी-टू-ईट","खाद्य सेवाएँ एवं स्ट्रीट वेंडिंग","डेयरी एवं ताज़ा खाद्य व्यापार","कृषि, बागवानी एवं नर्सरी"];
    var right=["पशुपालन, कुक्कुट पालन एवं संबंधित व्यापार","सिलाई, वस्त्र एवं परिधान","हस्तशिल्प, उपहार एवं सजावटी उत्पाद","सौंदर्य एवं व्यक्तिगत देखभाल","सफ़ाई, स्वच्छता एवं गृह देखभाल","कागज़, पैकेजिंग एवं पर्यावरण-अनुकूल उत्पाद","खुदरा एवं ग्रामीण वितरण","अन्य"];
    var col2=M+W*0.5;
    for(var i=0;i<8;i++){
      chk(M,y+4,false);
      T(left[i],M+20,y+16,14,false,ink);
      chk(col2,y+4,example&&i===1);
      T(right[i],col2+20,y+16,14,false,ink);
      y+=24;
    }
    y+=6;
    lineField("व्यवसाय / काम (जो अभी करती हैं या शुरू करना चाहती हैं):",example?"सिलाई का काम":"");
  })();

  /* ---------- 6. bank ---------- */
  sec(6,"बैंक विवरण (अनुदान DBT से आएगा)");
  twoFields("बैंक का नाम:",example?"भारतीय स्टेट बैंक":"","खाता संख्या:",example?"3XXXXXXXX123":"");
  (function(){
    T("IFSC कोड:",M,y+20,16,true,ink);
    var x1=M+tw("IFSC कोड:",16,true)+8;
    var end=boxes(x1,11,example?"SBIN0001234":"",34,26,5);
    T("खाता आधार से जुड़ा (आधार सीडेड) एवं DBT सक्रिय होना आवश्यक है।",end+10,y+24,13,false,hintCol);
    y+=44;
  })();

  /* ---------- 7. declaration ---------- */
  sec(7,"स्व-घोषणा — मैं शपथपूर्वक बयान करती हूँ कि (सभी पर टिक करें)");
  (function(){
    var st=["मैं उत्तर प्रदेश की निवासी हूँ और मेरा नाम उत्तर प्रदेश की विधानसभा की वोटर लिस्ट में ऊपर दिए गए विवरण के अनुसार अंकित है।",
      "मैं या मेरे पति इनकम टैक्स दाता नहीं हैं।",
      "मैं स्वयं अथवा मेरे परिवार का कोई सदस्य किसी सरकारी सेवा (केंद्र / राज्य सरकार अथवा उनके किसी सार्वजनिक उपक्रम / स्थानीय निकाय) में कार्यरत नहीं है।",
      "मैं स्वयं संविदा / आउटसोर्सिंग / मानदेय के आधार पर किसी सरकारी विभाग में कार्यरत नहीं हूँ।",
      "मैं स्वयं अथवा मेरे पति किसी निर्वाचित पद (ग्राम पंचायत सदस्य को छोड़कर) पर आसीन जनप्रतिनिधि नहीं हैं।",
      "मेरे परिवार की किसी अन्य महिला सदस्य द्वारा इस योजना के अंतर्गत आवेदन नहीं किया गया है।",
      "मेरे आधार व वोटर आईडी के नाम में भिन्नता नहीं है / यदि कुछ भिन्नता है तो वह मेरा ही नाम है और आधार में दर्ज नाम सही माना जाए।",
      "मेरे द्वारा दी गई ऊपर की सभी सूचनाएँ सत्य एवं सही हैं। सूचना असत्य पाए जाने पर मेरा आवेदन निरस्त किया जा सकता है।"];
    for(var i=0;i<st.length;i++){
      chk(M,y+3,example);
      var lines=wrap(st[i],W-34,14,false);
      for(var j=0;j<lines.length;j++)T(lines[j],M+24,y+14+j*18,14,false,ink);
      y+=Math.max(24,lines.length*18+8);
    }
    y+=6;
    T("दिनांक:",M,y+20,16,true,ink);
    var d1=M+tw("दिनांक:",16,true)+8;
    rule(d1,d1+190,y+26);
    T(String(data.date),d1+4,y+21,15,false,fill);
    T("आवेदिका का हस्ताक्षर:",M+W*0.42,y+20,16,true,ink);
    var s1=M+W*0.42+tw("आवेदिका का हस्ताक्षर:",16,true)+8;
    rule(s1,R,y+26);
    if(example)T("(यहाँ हस्ताक्षर)",s1+4,y+21,14,false,fill);
    y+=40;
  })();

  /* ---------- footer ---------- */
  rect(M,y+4,W,58,"#f4f5f7","#4b5563");
  T("केंद्र: प्रयागी स्टोर एंड सर्विसेज (जन सेवा केंद्र) | पता: ______________________________________ | फोन: 9235939809",M+12,y+26,13,false,ink);
  T("सेवा शुल्क ₹100 — यह सरकारी शुल्क नहीं है। सरकारी पोर्टल पर आवेदन नि:शुल्क है।",M+12,y+46,13,false,ink);
  y+=66;

  T("टोकन "+String(data.token)+"  ·  "+data.date+"  ·  प्रयागी स्टोर एंड सर्विसेज",LW/2,Math.min(y+16,LH-12),12,false,hintCol,"center");

  if(example){
    ctx.save();ctx.translate(LW/2,LH/2);ctx.rotate(-0.35);ctx.globalAlpha=0.13;ctx.fillStyle="#b3261e";ctx.font="700 150px sans-serif";ctx.textAlign="center";ctx.fillText("उदाहरण",0,0);ctx.font="700 90px sans-serif";ctx.fillText("EXAMPLE",0,110);ctx.restore();
    ctx.globalAlpha=1;ctx.fillStyle="#b3261e";ctx.font="700 20px sans-serif";ctx.textAlign="center";
    ctx.fillText("यह उदाहरण है — इसे भरकर न लाएँ / This is only an example",LW/2,20);
    ctx.textAlign="left";
  }
  return c;
}

function zzPdf(jpegDataUrl,pw,ph,iw,ih){
  var b64=jpegDataUrl.split(",")[1],bin=atob(b64),n=bin.length,img=new Uint8Array(n);
  for(var i=0;i<n;i++)img[i]=bin.charCodeAt(i);
  var enc=function(s){var o=new Uint8Array(s.length);for(var i=0;i<s.length;i++)o[i]=s.charCodeAt(i)&0xff;return o;};
  var parts=[],offsets=[],len=0;
  function push(u){parts.push(u);len+=u.length;}
  push(enc("%PDF-1.4\n"));
  var objs=[
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+pw+" "+ph+"] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>"
  ];
  for(var k=0;k<objs.length;k++){offsets.push(len);push(enc((k+1)+" 0 obj\n"+objs[k]+"\nendobj\n"));}
  offsets.push(len);push(enc("4 0 obj\n<< /Type /XObject /Subtype /Image /Width "+iw+" /Height "+ih+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+n+" >>\nstream\n"));push(img);push(enc("\nendstream\nendobj\n"));
  var cont="q "+pw+" 0 0 "+ph+" 0 0 cm /Im0 Do Q";
  offsets.push(len);push(enc("5 0 obj\n<< /Length "+cont.length+" >>\nstream\n"+cont+"\nendstream\nendobj\n"));
  var xref=len;
  var xs="xref\n0 6\n0000000000 65535 f \n";
  for(var j=0;j<offsets.length;j++){var o=("0000000000"+offsets[j]).slice(-10);xs+=o+" 00000 n \n";}
  push(enc(xs));
  push(enc("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF"));
  var out=new Uint8Array(len),p=0;
  for(var m=0;m<parts.length;m++){out.set(parts[m],p);p+=parts[m].length;}
  return out;
}

function zzSave(canvas,name){
  var url=canvas.toDataURL("image/jpeg",0.88);
  var bytes=zzPdf(url,595.28,841.89,canvas.width,canvas.height);
  var blob=new Blob([bytes],{type:"application/pdf"});
  if(window.navigator&&window.navigator.msSaveOrOpenBlob){window.navigator.msSaveOrOpenBlob(blob,name);return;}
  var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.rel="noopener";
  document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);if(a.parentNode)a.parentNode.removeChild(a);},4000);
}

function zzDownloadForm(){
  if(ZZ_TOK===null)return;
  var cv=zzForm({token:ZZ_TOK,name:ZZ_NAME,mobile:ZZ_MOB,date:zzToday()},false);
  zzSave(cv,"token-"+ZZ_TOK+"-form.pdf");
}

function zzShowExample(){
  var box=document.getElementById("zzex");
  if(!box)return;
  var img=document.getElementById("zzeximg");
  if(img&&img.getAttribute("src")){box.style.display="block";return;}
  var cv=zzForm({token:"27",name:"सीमा देवी",mobile:"9876543210",date:zzToday()},true);
  if(img){img.src=cv.toDataURL("image/png");box.style.display="block";}
}

var zzPrevOnOk=window.onOk;
window.onOk=function(res){
  if(zzPrevOnOk)zzPrevOnOk(res);
  if(!res||!res.ok)return;
  ZZ_TOK=res.token;ZZ_NAME=res.name||"";ZZ_MOB=(document.getElementById("mb")||{}).value||"";
  var s=document.getElementById("zzsec");if(s)s.style.display="block";
  try{zzDownloadForm();}catch(e){}
};
