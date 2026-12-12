(function(){
  const state=document.getElementById('telegramState'),button=document.getElementById('telegram');
  if(!state||!button)return;
  async function paint(){
    if(document.getElementById('app')?.classList.contains('hidden'))return;
    try{
      const data=await window.client.me(),zh=(localStorage.lang||'ru')==='zh',linked=!!data.user.telegramLinked;
      state.textContent=linked?(zh?'● Telegram 已绑定':'● Telegram подключён'):(zh?'Telegram 未绑定':'Telegram не подключён');
      button.textContent=zh?'绑定 Telegram':'Подключить Telegram';
      button.classList.toggle('hidden',linked);
    }catch{}
  }
  document.querySelectorAll('[data-lang],#langSwitch,#refresh').forEach(x=>x.addEventListener('click',()=>setTimeout(paint,250)));
  setInterval(paint,10000);setTimeout(paint,600);
})();
