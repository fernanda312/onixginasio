/* Fecho funcional ÔNIX (design aprovado intacto): conta real Supabase com
   fallback local, reserva/adesão/visita ligadas a site_orders, mensagem e
   chat ligados a site_chat_messages, admin só para a proprietária. */
(function(){
var _openAccount=openAccount,_logout=logout;
doAuth=async function(e){e.preventDefault();
  var email=$('#aEmail').value.trim().toLowerCase(),pass=$('#aPass').value,err=$('#authErr');
  var nome=(typeof loginMode!=='undefined'&&loginMode)?'':($('#aNome')?$('#aNome').value.trim():'');
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||pass.length<6){err.textContent='Indique e-mail válido e palavra-passe (mín. 6).';return false;}
  if(typeof loginMode!=='undefined'&&!loginMode&&!nome){err.textContent='Escreva o seu nome.';return false;}
  var users=store.get('users',{}),local=users[email];
  var ok=await sbAuth(nome||(local&&local.nome)||'',email,pass);
  if(!ok&&local&&local.pass&&local.pass!==pass){err.textContent='E-mail ou palavra-passe incorretos.';return false;}
  nome=nome||(local&&local.nome)||localStorage.getItem(SITE+'_nome')||email.split('@')[0];
  if(!local){users[email]={nome:nome};store.set('users',users);}
  store.set('session',{nome:nome,email:email});refreshAccountBtn();
  if(pending){var p=pending;pending=null;p();}else openAccount();
  return false;};
logout=function(){sbSair();_logout();};
openAccount=function(){_openAccount();
  if(user()){var pad=document.querySelector('#sheet .pad');if(pad){var p=document.createElement('p');p.style.marginTop='14px';
    p.innerHTML='<button class="btn ghost" onclick="openChat()">Chat com o clube</button>';pad.appendChild(p);}}};
window.openChat=async function(){
  if(!user()){pending=function(){openChat()};openAuth('Para falar no chat, entre ou crie a sua conta.');return;}
  show('<div class="pad"><div class="kicker">Chat</div><h3>Fale connosco</h3>'
    +'<div id="chatHist" style="margin:16px 0"></div>'
    +'<form onsubmit="return sendChat(event)"><div class="row"><label>Mensagem</label>'
    +'<textarea id="chatTexto" rows="3" required placeholder="Escreva a sua mensagem"></textarea></div>'
    +'<button class="btn" style="width:100%">Enviar</button></form></div>');
  var rows=await sbChatLoad(),h=document.getElementById('chatHist');
  if(h)h.innerHTML=rows.length?rows.map(function(r){return '<div class="item"><div><b>'+(r.sender==='admin'?'ÔNIX':'Você')+'</b><span>'+String(r.message).replace(/</g,'&lt;')+'</span></div></div>'}).join(''):'<p>Sem mensagens ainda.</p>';
};
window.sendChat=async function(e){e.preventDefault();
  var t=document.getElementById('chatTexto').value.trim();if(!t)return false;
  await sbChatSend(t,user().email);openChat();return false;};
reserve=async function(id){
  if(!user()){pending=function(){reserve(id)};openAuth('Para reservar, entre ou crie a sua conta.');return;}
  var a=AULAS.find(function(x){return x.id===id});
  var r=await sbOrder({name:user().nome,email:user().email,phone:'',address:a.clube,pay:'M-Pesa',
    items:[{id:a.id,name:'Reserva — '+a.nome,price:a.preco}],total:a.preco,
    notes:'Reserva de aula: '+a.nome+' · '+a.horario+' · '+a.clube});
  var lista=store.get('reservas',[]);
  lista.unshift({id:Date.now(),tipo:'Aula',nome:a.nome,detalhe:a.horario+' · '+a.clube+' · '+r.code,estado:'Reservada',quem:user().email,data:new Date().toLocaleDateString('pt-PT')});
  store.set('reservas',lista);
  show('<div class="pad"><div class="kicker">Reserva confirmada</div><h3>'+a.nome+'</h3>'
    +'<p class="ok">O seu lugar está reservado.</p><p style="margin-top:10px">'+a.horario+'<br>'+a.clube+'. Chegue 10 minutos antes e apresente o seu nome na receção.</p>'
    +'<p style="margin-top:26px"><button class="btn" onclick="openAccount()">Ver as minhas reservas</button></p></div>');};
confirmJoin=async function(e,id){e.preventDefault();
  if(!user()){pending=function(){openJoin(id)};openAuth('Para aderir, entre ou crie a sua conta.');return false;}
  var p=PLANOS.find(function(x){return x.id===id}),pay=e.target.pay.value;
  var inputs=e.target.querySelectorAll('input'),phone=inputs.length>1?inputs[1].value.trim():'';
  var total=p.preco+(p.id==='trimestral'?0:750);
  var r=await sbOrder({name:user().nome,email:user().email,phone:phone,address:'Maputo',pay:pay,
    items:[{id:p.id,name:'Plano '+p.nome,price:p.preco},{id:'inscricao',name:'Inscrição única',price:p.id==='trimestral'?0:750}],
    total:total,notes:'Adesão ao plano '+p.nome+' · pagamento '+pay+' pendente de confirmação'});
  var lista=store.get('reservas',[]);
  lista.unshift({id:Date.now(),tipo:'Plano',nome:'Plano '+p.nome,detalhe:fmt(p.preco)+' · '+pay+' · '+r.code,estado:'A aguardar confirmação no telefone',quem:user().email,data:new Date().toLocaleDateString('pt-PT')});
  store.set('reservas',lista);
  show('<div class="pad"><div class="kicker">Pedido registado</div><h3>Plano '+p.nome+'</h3>'
    +'<p class="ok">Pedido registado com sucesso.</p>'
    +'<p style="margin-top:10px">Confirme o pagamento '+pay+' no seu telefone. Depois da confirmação, a sua conta fica ativa e pode reservar aulas de imediato.</p>'
    +'<p style="margin-top:26px"><button class="btn" onclick="openAccount()">Ir para a minha conta</button></p></div>');
  return false;};
saveVisit=async function(e){e.preventDefault();
  if(!user()){pending=openVisit;openAuth('Para agendar a visita, entre ou crie a sua conta.');return false;}
  var clube=$('#vClube').value,dia=$('#vDia').value,hora=$('#vHora').value;
  var r=await sbOrder({name:user().nome,email:user().email,phone:'',address:clube,pay:'M-Pesa',
    items:[{id:'visita',name:'Visita ao clube '+clube,price:0}],total:0,notes:'Visita agendada: '+clube+' · '+dia+' às '+hora});
  var lista=store.get('reservas',[]);
  lista.unshift({id:Date.now(),tipo:'Visita',nome:'Visita ao clube '+clube,detalhe:dia+' às '+hora+' · '+r.code,estado:'Agendada',quem:user().email,data:new Date().toLocaleDateString('pt-PT')});
  store.set('reservas',lista);
  show('<div class="pad"><div class="kicker">Visita agendada</div><h3>Até já.</h3>'
    +'<p class="ok">A sua visita está agendada.</p><p style="margin-top:10px">Apresente o seu nome na receção do clube escolhido.</p>'
    +'<p style="margin-top:26px"><button class="btn" onclick="closeModal()">Fechar</button></p></div>');return false;};
saveMessage=async function(e){e.preventDefault();
  if(!user()){pending=openMessage;openAuth('Para enviar mensagem, entre ou crie a sua conta.');return false;}
  var assunto=$('#mAssunto').value,texto=$('#mTexto').value;
  await sbChatSend('['+assunto+'] '+texto,user().email);
  var m=store.get('mensagens',[]);
  m.unshift({id:Date.now(),assunto:assunto,texto:texto,quem:user().email,data:new Date().toLocaleDateString('pt-PT')});
  store.set('mensagens',m);
  show('<div class="pad"><div class="kicker">Mensagem enviada</div><h3>Obrigado.</h3>'
    +'<p class="ok">Mensagem enviada. Respondemos no mesmo dia útil.</p>'
    +'<p style="margin-top:26px"><button class="btn" onclick="closeModal()">Fechar</button></p></div>');return false;};
openAdmin=function(){
  show('<div class="pad"><div class="kicker">Área da equipa</div><h3>Acesso protegido</h3>'
    +'<form onsubmit="return doAdmin(event)" style="margin-top:20px">'
    +'<div class="row"><label>E-mail da proprietária</label><input id="admEmail" type="email" required autocomplete="email" placeholder="E-mail da proprietária"></div>'
    +'<div class="row"><label>Palavra-passe</label><input id="admPass" type="password" required autocomplete="current-password" placeholder="••••••••"></div>'
    +'<p id="admErr" style="color:#c0392b;font-size:13px;margin:8px 0"></p>'
    +'<button class="btn" style="width:100%">Entrar</button></form></div>');};
doAdmin=async function(e){e.preventDefault();
  var email=$('#admEmail').value.trim().toLowerCase(),pass=$('#admPass').value;
  if(email!==ADMIN_EMAIL){$('#admErr').textContent='Acesso só para a proprietária.';return false;}
  var ok=await sbAuth('Admin',email,pass);
  if(!ok||!sbLogado()){$('#admErr').textContent='Não foi possível entrar. Confirme a palavra-passe.';return false;}
  sessionStorage.setItem('onix_admin','1');adminPanel();return false;};
adminPanel=async function(){
  var r=store.get('reservas',[]),m=store.get('mensagens',[]),u=Object.keys(store.get('users',{})),remotos=[];
  try{remotos=await api('/rest/v1/site_orders?site=eq.'+SITE+'&select=order_number,customer_name,email,phone,total,status,notes,created_at&order=created_at.desc&limit=50','GET',null,sbToken())||[];}catch(e){}
  show('<div class="pad"><div class="kicker">Área da equipa</div><h3>Gestão do clube</h3>'
    +'<div class="meta"><div><b>'+u.length+'</b><span>Contas</span></div>'
    +'<div><b>'+r.length+'</b><span>Reservas e planos</span></div>'
    +'<div><b>'+remotos.length+'</b><span>No Supabase</span></div></div>'
    +'<p style="font-size:13px;color:#888">'+sbFila().length+' registo(s) por sincronizar neste aparelho.</p>'
    +'<h3 style="font-size:13px;margin:10px 0 14px">Pedidos no Supabase</h3>'
    +(remotos.length?remotos.map(function(x){return '<div class="item"><div><b>'+x.order_number+'</b><span>'+(x.customer_name||'')+' · '+(x.email||'')+'<br>'+fmt(x.total||0)+' · '+x.status+'<br>'+String(x.notes||'').replace(/</g,'&lt;')+'</span></div></div>'}).join(''):'<p>Sem pedidos visíveis (RLS ou ainda nenhum).</p>')
    +'<h3 style="font-size:13px;margin:26px 0 14px">Reservas, planos e visitas (aparelho)</h3>'
    +(r.length?r.map(function(x){return '<div class="item"><div><b>'+x.nome+'</b><span>'+x.quem+' · '+x.detalhe+'<br>'+x.estado+' · '+x.data+'</span></div></div>'}).join(''):'<p>Sem registos.</p>')
    +'<h3 style="font-size:13px;margin:26px 0 14px">Mensagens</h3>'
    +(m.length?m.map(function(x){return '<div class="item"><div><b>'+x.assunto+'</b><span>'+x.quem+' · '+x.data+'<br>'+String(x.texto).replace(/</g,'&lt;')+'</span></div></div>'}).join(''):'<p>Sem mensagens.</p>')
    +'<p style="margin-top:26px"><button class="btn ghost" onclick="sbSair();sessionStorage.removeItem(\'onix_admin\');closeModal()">Sair da área da equipa</button></p></div>');};
})();
