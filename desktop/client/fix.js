const showPassword=document.getElementById('showPassword');
const passwordInput=document.querySelector('#loginForm [name="password"]');
const showLabel=showPassword?.nextElementSibling;
if(showPassword&&passwordInput){
  showPassword.addEventListener('change',()=>{passwordInput.type=showPassword.checked?'text':'password'});
  const update=()=>{if(showLabel)showLabel.textContent=(localStorage.lang||'ru')==='zh'?'显示密码':'Показать пароль'};
  document.querySelectorAll('[data-lang],#langSwitch').forEach(x=>x.addEventListener('click',()=>setTimeout(update)));
  update();
}
