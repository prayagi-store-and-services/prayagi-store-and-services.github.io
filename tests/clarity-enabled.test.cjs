const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const shipped=readFileSync(process.argv[2],'utf8');
assert(/CLARITY_PROJECT_ID = "";/.test(shipped)||/CLARITY_PROJECT_ID = "[a-z0-9]{8,12}";/.test(shipped),'project id is empty or a shop id');
assert(!shipped.includes('z7sg7c01gf'),'shared Netra Clarity id is not used on the shop site');
const source=shipped.replace(/CLARITY_PROJECT_ID = "[^"]*";/,'CLARITY_PROJECT_ID = "abcd1234ef";');
function run(saved,action){
 const requests=[],nodes=[],store={netra_analytics_consent:saved},masked=[];
 const fields=[1,2,3].map(()=>({setAttribute(k,v){masked.push([k,v]);}}));
 const mk=tag=>({tag,style:{},children:[],setAttribute(){},appendChild(n){this.children.push(n);},addEventListener(k,fn){this[k]=fn;},remove(){}});
 const document={readyState:'complete',head:{appendChild(n){requests.push(n.src);}},body:{appendChild(n){nodes.push(n);}},createElement:mk,getElementById(){return null;},querySelectorAll(){return fields;}};
 const window={};
 let observed=0;
 vm.runInNewContext(source,{window,document,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v},Date,encodeURIComponent,MutationObserver:function(){this.observe=()=>{observed++;};}});
 const find=(n,t)=>{if(!n)return null;if(n.textContent===t)return n;for(const c of n.children||[]){const f=find(c,t);if(f)return f;}return null;};
 if(action)find(nodes[0],action).click();
 return {requests,masked,observed};
}
const clarity=r=>r.requests.filter(u=>/clarity\.ms/.test(u));
for(const [saved,action] of [[null,null],['no',null],[null,'No thanks']]){
 const r=run(saved,action);assert.equal(r.requests.length,0);assert.equal(r.masked.length,0);
}
for(const [saved,action] of [[null,'Accept'],['yes',null]]){
 const r=run(saved,action);
 assert.deepEqual(clarity(r),['https://www.clarity.ms/tag/abcd1234ef']);
 assert(r.masked.length>=3&&r.masked.every(m=>m[0]==='data-clarity-mask'&&m[1]==='true'),'fields masked');
 assert(r.observed>=1,'late-added forms are masked too');
}
console.log('PASS Clarity loads only after consent, only with a shop id, fields masked, no shared Netra id');
