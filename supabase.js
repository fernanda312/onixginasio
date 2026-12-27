/* Ligação ao Supabase partilhado — dados separados por site=onixginasio.
   Pedido/reserva/chat/cliente tentam gravar no Supabase; se as policies RLS
   ainda não incluírem 'onixginasio', fica em fila local (pending) e tenta de
   novo em cada visita, sem perder o registo no aparelho. */
const SB_URL='https://ebinlqzyeisityniwjwd.supabase.co';
const SB_KEY='sb_publishable_g-R4BDd6LBR1qf9T7-tVEQ_hHpawejQ';
const SITE='onixginasio';
const ADMIN_EMAIL='rafaelcosta.884@outlook.com';
async function api(p,m,b,t,prefer){let r=await fetch(SB_URL+p,{method:m,headers:{apikey:SB_KEY,Authorization:'Bearer '+(t||SB_KEY),'Content-Type':'application/json',Prefer:prefer||'return=minimal'},body:b?JSON.stringify(b):undefined});let x=await r.text();let j=null;try{j=x?JSON.parse(x):null}catch(e){}if(!r.ok)throw new Error((j&&(j.message||j.msg||j.error_description||j.hint))||x||r.status);return j;}
function sbNum(p){let d=new Date();return p+'-'+d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')+'-'+Math.random().toString(36).slice(2,6).toUpperCase();}
function sbToken(){return localStorage.getItem(SITE+'_token')||''}
function sbLogado(){var t=sbToken();if(!t)return false;try{var p=JSON.parse(atob(t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));if(p.exp&&p.exp*1000>Date.now())return true;}catch(e){}localStorage.removeItem(SITE+'_token');return false}
function sbGuardarSessao(j,email,nome){if(j&&j.access_token){localStorage.setItem(SITE+'_token',j.access_token);localStorage.setItem(SITE+'_email',email);if(nome)localStorage.setItem(SITE+'_nome',nome);return true}return false}
/* Entrar/criar conta real no Supabase Auth. Se a confirmação de e-mail ou o
   limite de e-mails bloquear, devolve false e o site usa sessão local,
   mantendo pedido/reserva/chat em fila para sincronizar depois. */
async function sbAuth(nome,email,pass){
  email=String(email||'').trim().toLowerCase();
  try{let j=await api('/auth/v1/token?grant_type=password','POST',{email:email,password:pass});if(sbGuardarSessao(j,email,nome))return true;}catch(e){}
  try{let j=await api('/auth/v1/signup','POST',{email:email,password:pass,data:{name:nome||'',site:SITE}});if(sbGuardarSessao(j,email,nome))return true;
    let j2=await api('/auth/v1/token?grant_type=password','POST',{email:email,password:pass});if(sbGuardarSessao(j2,email,nome))return true;}catch(e){}
  return false;
}
function sbSair(){localStorage.removeItem(SITE+'_token');localStorage.removeItem(SITE+'_email');}
function sbFila(){try{return JSON.parse(localStorage.getItem(SITE+'_pending')||'[]')}catch(e){return[]}}
function sbEnfileirar(op){let q=sbFila();q.push(op);localStorage.setItem(SITE+'_pending',JSON.stringify(q));}
async function sbExecutar(op){
  if(op.tipo==='order'){await api('/rest/v1/site_orders','POST',op.order,sbToken()||undefined);
    if(op.payment&&op.payment.amount>0){try{await api('/rest/v1/site_payments','POST',op.payment,sbToken()||undefined);}catch(e){}}
    try{await api('/rest/v1/rpc/upsert_site_customer','POST',{p_site:SITE,p_name:op.order.customer_name,p_email:op.order.email||'',p_phone:op.order.phone||'',p_address:op.order.address||'Maputo'});}catch(e){}
    return true;}
  if(op.tipo==='chat'){await api('/rest/v1/site_chat_messages','POST',op.msg,sbToken()||undefined);return true;}
  return true;
}
async function sbEnviar(op){try{await sbExecutar(op);return true}catch(e){sbEnfileirar(op);return false}}
async function sbFlush(){let q=sbFila();if(!q.length)return;let rest=[];for(let op of q){try{await sbExecutar(op)}catch(e){rest.push(op)}}localStorage.setItem(SITE+'_pending',JSON.stringify(rest));}
/* Pedido/reserva/adesão: grava em site_orders (+ site_payments pendente e
   cliente). Nunca cobra aqui: pagamento M-Pesa/e-Mola só após confirmação. */
async function sbOrder(o){
  let code=o.code||sbNum('ONX');
  let order={site:SITE,order_number:code,customer_name:o.name||'',phone:o.phone||'',email:o.email||'',address:o.address||'Maputo',payment_method:o.pay||'M-Pesa',items:o.items||[],subtotal:o.total||0,total:o.total||0,status:'pendente',notes:o.notes||''};
  let payment={site:SITE,order_number:code,provider:o.pay||'M-Pesa',phone:o.phone||'',amount:o.total||0,status:'pendente'};
  let synced=await sbEnviar({tipo:'order',order:order,payment:payment});
  return {code:code,synced:synced};
}
function sbConv(){let c=localStorage.getItem(SITE+'_conv');if(!/^[0-9a-f-]{36}$/.test(c||'')){c=crypto.randomUUID();localStorage.setItem(SITE+'_conv',c);}return c;}
async function sbChatSend(texto,email){
  let msg={site:SITE,conversation_id:sbConv(),sender:'cliente',message:(email||localStorage.getItem(SITE+'_email')||'Cliente')+': '+texto};
  let hist=[];try{hist=JSON.parse(localStorage.getItem(SITE+'_chat_local')||'[]')}catch(e){}
  hist.push({sender:'cliente',message:texto});localStorage.setItem(SITE+'_chat_local',JSON.stringify(hist));
  return sbEnviar({tipo:'chat',msg:msg});
}
async function sbChatLoad(){
  try{let rows=await api('/rest/v1/rpc/get_site_chat_messages','POST',{p_site:SITE,p_conversation:sbConv()});
    if(rows&&rows.length)return rows.map(function(r){return{sender:r.sender,message:String(r.message).replace(/^[^:]{1,60}:\s*/,'')}});}catch(e){}
  try{return JSON.parse(localStorage.getItem(SITE+'_chat_local')||'[]')}catch(e){return[]}
}
document.addEventListener('DOMContentLoaded',function(){sbFlush();});
