(() => {
  'use strict';
  const $ = s=>document.querySelector(s);
  const body=document.body, html=document.documentElement, standalone=!!$('#guidePublic'), desktop=!!$('#workspace')&&!!$('#auth');
  if(standalone){
    let lang=new URL(location.href).searchParams.get('lang');
    if(!lang){try{lang=localStorage.getItem('lh-lang-v2')}catch{}}
    html.lang=lang==='zh'?'zh-CN':'ru';
  }
  const zh=()=>html.lang.startsWith('zh'), tr=(cn,ru)=>zh()?cn:ru;
  const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const title=()=>tr('使用指南','Инструкция');
  const login=()=>!standalone && (desktop?$('#workspace').hidden:body.dataset.portal!=='client');
  const role=()=>standalone||login()?'all':(['agent','child'].includes(body.dataset.fw)?body.dataset.fw:'owner');
  const captions=()=>({
    all:tr('全部','Все'),owner:tr('普通客户','Клиент'),agent:tr('货代','Экспедитор'),child:tr('下游客户','Клиент экспедитора')
  });
  function chapters(){
    const list=[];
    const add=(id,group,cn,ru)=>{
      const [name,hint,...steps]=tr(cn,ru).split('|');
      list.push({id,group,name,hint,steps});
    };
    add('login','any',
      '登录与完整唛头|下游客户请填 LH999-SA1110，单填 SA1110 无法登录。|登录账号就是分配给你的完整唛头。按开户通知原样复制，保留前缀、短横线和前导零。|输入自己设置的密码。收到临时密码时，请在有效期内登录并按提示改密。|首次登录若显示待审核，请等开户方通过。忘记唛头时联系开户方核对，请勿重复注册。',
      'Вход по полной маркировке|Введите LH999-SA1110 целиком. Одного SA1110 недостаточно.|Скопируйте полный код из подтверждения регистрации. Сохраните префикс, дефисы и начальные нули.|Введите свой пароль. Если вы получили временный пароль, войдите до истечения срока и задайте новый.|Если заявка на проверке, дождитесь одобрения. Забыли код? Уточните его у того, кто открыл вам аккаунт. Повторно регистрироваться не нужно.');
    add('remember','any',
      '记住密码与自动登录|只在自己的设备上开启。直接关闭应用即可保留下次自动登录。|电脑和安卓应用在登录前勾选「记住密码」和「自动登录」，再成功登录一次。只勾选记住密码时，下次仍需点登录。|网页可勾选自动登录，最长 30 天。仅记住唛头不会自动登录。保存密码请使用浏览器自己的密码管理器。|换人使用时先退出登录，清除本机保存的信息。浏览器保存的密码需在浏览器中另行删除。|改密、关闭自动登录或会话失效后，按提示重新登录。请勿向任何人发送密码或预留短语。',
      'Сохранение пароля и автовход|Включайте только на личном устройстве. По окончании работы просто закройте приложение.|На компьютере или Android отметьте сохранение пароля и автоматический вход, затем войдите. Если сохранить только пароль, при следующем запуске нужно нажать кнопку входа.|На сайте автовход действует до 30 дней. Запоминание кода само по себе не включает автовход. Пароль можно сохранить в менеджере паролей браузера.|Перед передачей устройства выйдите из аккаунта и удалите сохранённые данные. Если пароль запомнил браузер, удалите его и там.|После смены пароля, отключения автовхода или истечения сеанса войдите заново. Никому не передавайте пароль и секретную фразу.');
    add('register','main',
      '申请开户|已有仓库分配的唛头可直接注册。收到货代链接请按邀请步骤操作。|点「注册」，填写仓库给你的唛头和联系电话。如果还没有唛头，先联系仓库。|设置至少 8 位、含数字和字母的密码。另设至少 6 个字符的预留短语，不用纯数字、电话、唛头或登录密码。将短语保存在安全处。|提交后由仓库审核。通过后用原唛头和自己设置的密码登录，无需等待临时密码。',
      'Регистрация на складе|Есть код от склада? Зарегистрируйтесь сами. Если есть ссылка экспедитора, откройте её.|Нажмите «Регистрация». Укажите выданную складом маркировку и телефон. Если кода нет, сначала обратитесь на склад.|Задайте пароль от 8 символов с буквами и цифрами. Придумайте отдельную секретную фразу от 6 символов. Не используйте только цифры, телефон, маркировку или пароль. Сохраните фразу в надёжном месте.|Дождитесь одобрения склада и войдите со своей маркировкой и выбранным паролем. Временный пароль не нужен.');
    add('invite','child',
      '用货代链接开通账号|打开货代发来的专属链接，按页面提示激活或提交审核。|若页面显示已分配的完整唛头，先核对归属，再按提示设置密码和预留短语。链接失效请让货代重新生成。|若是邀请注册，请填写资料并提交给货代审核，保存申请进度链接。请不要转发个人链接。|开通后复制分配的完整唛头。例如货代 LH999 分配 SA1110，登录和包裹标签都使用 LH999-SA1110。|你可以登记和查询自己的包裹。需要发货时请联系货代，由货代统一申请。',
      'Регистрация по ссылке экспедитора|Откройте ссылку от экспедитора для активации или подачи заявки.|Если полная маркировка уже указана, проверьте её, задайте пароль и секретную фразу. Если ссылка устарела, запросите новую у экспедитора.|При регистрации по приглашению заполните форму и отправьте её экспедитору. Сохраните ссылку для проверки статуса и никому её не пересылайте.|После одобрения скопируйте код целиком. Например, для экспедитора LH999 и кода SA1110 используйте LH999-SA1110 при входе и на упаковке.|Вы можете добавлять и отслеживать свои посылки. Для отправки свяжитесь с экспедитором. Заявку оформляет он.');
    add('recover','any',
      '忘记密码或更换密码|用完整唛头和预留短语重设密码，电话用于核实身份。|登录页点「忘记密码」，按提示填写完整唛头、预留短语和新密码。|忘记短语时请联系开户方核实身份。管理员重置后，临时密码只有 30 分钟有效，首次登录必须改密。|在账户安全里修改密码或设置预留短语。改密后其他设备需重新登录。',
      'Восстановление и смена пароля|Для сброса нужны полная маркировка и секретная фраза. Телефон помогает подтвердить личность.|Нажмите «Забыли пароль?» на странице входа. Укажите полный код, секретную фразу и новый пароль.|Не помните фразу? Обратитесь для проверки личности к тому, кто открыл аккаунт. Временный пароль, выданный администратором, действует 30 минут. При входе замените его.|Сменить пароль или задать фразу можно в настройках безопасности. После смены пароля на других устройствах потребуется повторный вход.');
    add('add','any',
      '添加与批量登记单号|每行一个快递单号，最多 100 条。请保留开头的零。|给卖家发完整唛头，请他标在每件包裹上。卖家发货后，复制快递公司的运单号。|在添加单号处粘贴，单号之间换行。检查是否把两个号码连在一起，避免填入购物订单号。需要验货时，逐件勾选「验货拍照」或全选。所有快递单号合计免费 2 张验货照片，从第 3 张起每张 1 元人民币。保存后可在对应单号详情查看仓库上传的照片。|提交后核对成功和未添加的号码。只修改失败项。仓库已签收的未匹配件可按单号自动关联，归属冲突请联系开户方。',
      'Добавление трек-номеров|По одному номеру на строку, до 100 за раз. Сохраните начальные нули.|Попросите продавца указать полную маркировку на каждой посылке. После отправки получите трек-номер перевозчика.|Вставьте номера в поле добавления, каждый с новой строки. Проверьте, не склеились ли номера. Номер заказа магазина не подходит. Отметьте нужные посылки в разделе «Проверка и фото» или выберите все. На все посылки вместе — 2 бесплатных фото. Начиная с третьего, каждое фото стоит 1 юань. Фото появятся в карточке посылки.|Проверьте результат и исправьте только отклонённые строки. Ранее принятые неопознанные посылки могут привязаться по трек-номеру. При несовпадении владельца обратитесь за помощью.');
    add('status','any',
      '跟踪到仓、照片与纠错|登记成功后还需等仓库扫码。填错的未到仓单号可以删除重填。|搜索完整快递单号。「尚未到仓」表示系统还没有入库扫码记录。旧件可能已在仓库，请凭单号向仓库或货代核实。|输错时核对末几位，点「删除」并确认，再添加正确单号。已签收或进入发货流程的包裹请联系开户方核对。|点开包裹查看可用的状态和照片。称重与照片由仓库上传，空白表示尚无记录。|「已扫出库」只统计已扫描的单号。仓库核对后显示「正在合箱」，发送正式报价单后显示「发货完成」，24 小时后自动显示「运输中」。刷新列表查看进度。发货后请在「发货记录」查单号。',
      'Статусы, фото и исправления|Регистрация ещё не означает приёмку. Ошибочный номер до приёмки можно удалить и ввести заново.|Найдите посылку по трек-номеру. Если отметки о приёмке нет, посылка может уже быть на складе. Уточните это на складе или у экспедитора по трек-номеру.|Проверьте последние цифры, нажмите «Удалить», подтвердите и добавьте верный номер. Если посылка уже принята или оформляется к отправке, обратитесь к обслуживающему вас специалисту.|Откройте доступные сведения и фото посылки. Вес и снимки появятся после загрузки складом.|«Скан на отправку» означает, что склад отсканировал посылку. После сверки появится «Консолидация», после отправки расчёта — «Отправлено», ещё через 24 часа — «В пути». Обновите список. История доступна в разделе «Отправки».');
    add('ship','main',
      '选择包裹申请发货|勾选已到仓且可发货的包裹。提交申请后还需要仓库扫码出库。|在包裹列表筛选已到仓，勾选本次要发的单号，核对件数和备注，再确认申请。|在发货记录查看处理进度。仓库开始处理前，如有「取消申请」按钮可以撤回，重新勾选。|打开货号，逐个核对已扫、待扫和仓库补入的单号。进度只统计该票清单，漏填的单号可能未计入。如有差异，请把货号和单号发给仓库。',
      'Заявка на отправку|Отметьте доступные посылки на складе. После заявки склад сканирует их при отгрузке.|В списке выберите принятые посылки, отметьте нужные номера, проверьте количество и комментарий. Подтвердите заявку.|Отслеживайте её в отправках. До начала обработки, если доступна кнопка отмены, можно отменить заявку и выбрать посылки заново.|Когда склад присвоит номер партии, откройте её и сверьте отсканированные, оставшиеся и дополнительно включённые посылки. Счётчик учитывает только номера этой партии. Если посылка пропущена, сообщите складу номер партии и трек-номер.');
    add('bills','main',
      '货号、账单与下载清单|货号对应一次发货，点开可查这票包含哪些快递。|打开发货明细或货号账单，查看快递单号、货物照片、称重照片和报价单。货号变更后，请以新货号为准。|在待付账单点「查看付款方式」，核对收款人后仅支付一次。使用 USDT 请先联系客服确认金额，并核对网络和地址。|点「下载清单」，按设备提示选择保存位置或在下载目录中查找。金额或重量有疑问，请凭货号联系客服。',
      'Партия, счёт и выгрузка|Откройте номер партии, чтобы проверить состав конкретной отправки.|Откройте отправку или счёт, чтобы сверить трек-номера, фото груза, взвешивание и расчёт. Если номер партии изменился, используйте новый.|В неоплаченном счёте выберите «Способы оплаты», сверьте получателя и оплатите один раз. Для USDT уточните сумму у менеджера, проверьте сеть и адрес.|Скачайте список и выберите место сохранения или проверьте папку загрузок. По вопросам веса и оплаты укажите менеджеру номер партии.');
    add('alerts','main',
      '消息、问题与 Telegram 通知|在账户设置里绑定 Telegram，及时接收到仓和发货通知。|点「绑定 Telegram」，打开机器人并点「开始」或 Start。返回客户中心刷新，确认显示已绑定。|在消息或问题列表中打开相关记录，按提示提供单号、货号和情况说明。|换 Telegram 账号时先解除旧绑定。若没有收到提醒，请检查绑定状态和手机的通知权限。',
      'Уведомления, обращения и Telegram|Подключите Telegram в настройках для уведомлений о приёмке и отправке.|Выберите подключение Telegram, откройте бота и нажмите Start. Вернитесь в кабинет, обновите данные и проверьте привязку.|Откройте нужное сообщение или проблему. Укажите трек-номер, номер партии и опишите ситуацию.|Для смены аккаунта Telegram сначала отвяжите старый. Если уведомления не приходят, проверьте привязку и разрешения на телефоне.');
    add('direct','agent',
      '货代为客户直接开户|在货代工作台点「直接开户」。|点「生成唛头和专属链接」，所有字段都可留空。已有客户请先查看「我的客户」，避免重复开户。|固定唛头可填写后缀，例如 SA1110。预留电话时，客户激活必须使用同一个号码。|复制俄语或中文说明，只发给该客户。客户在 7 天内设置密码和预留短语后即可登录，无需再次审核。|用完整唛头登录并交给卖家贴箱。客户添加快递单号后，你在「管理仓」查看和安排发货。',
      'Открыть аккаунт клиенту|На странице «Обзор» выберите «Открыть аккаунт».|Нажмите «Создать код и ссылку». Все поля необязательны. Сначала проверьте, нет ли клиента в списке.|При необходимости укажите суффикс, например SA1110. Если вы указали телефон, клиент должен ввести его при активации.|Скопируйте инструкцию только для этого клиента. В течение 7 дней он задаст пароль и секретную фразу. Повторное одобрение не нужно.|Полный код нужен для входа и маркировки коробок. Добавленные клиентом номера появятся в разделе «Склад».');
    add('review','agent',
      '邀请注册与开户审核|希望客户自己填资料时，从「开户审核」生成邀请链接。|点「邀请客户」，将邀请链接或二维码发给客户。客户设置密码后提交申请。|在「开户审核」查看申请。已有档案先核实身份与电话，确认唛头。新客户可填写字母数字后缀或留空自动分配。|通过后请客户从申请进度页复制完整唛头，用原密码登录。资料不符请核实后再决定是否拒绝。',
      'Приглашения и проверка заявок|Чтобы клиент сам заполнил данные, создайте приглашение в разделе «Регистрации».|Нажмите «Пригласить клиента», отправьте ссылку или QR-код. Клиент задаст пароль и отправит заявку.|Проверьте заявку. Перед привязкой к имеющейся карточке сверьте личность, телефон и код. Для новой карточки укажите суффикс из букв и цифр или оставьте поле пустым для автоматической нумерации.|После одобрения клиент копирует полный код на странице статуса и входит со своим паролем. При несовпадении данных проверьте их до принятия решения.');
    add('customers','agent',
      '批量导入、标签与客户资料|从「我的客户」导入客户，核对预览后再保存。|使用 XLSX 首个工作表或 UTF-8 CSV，最多 100 行。列依次为唛头、名称、别名、电话。号码用文本格式保留前导零。|核对每个唛头、跳过或报错的行，确认导入。导入档案后，分别给客户生成专属激活链接。|在客户资料中维护联系方式和别名，打印唛头标签。暂停客户访问前先核实客户与在途货物。',
      'Импорт, этикетки и карточки|Импортируйте список в разделе «Клиенты». Перед сохранением проверьте предпросмотр.|Первый лист XLSX или CSV в UTF-8, до 100 строк. Порядок столбцов — маркировка, имя, псевдоним, телефон. Храните номера как текст для сохранения нулей.|Проверьте коды и пропущенные строки. Подтвердите импорт и создайте для каждого клиента отдельную ссылку активации.|В карточке обновляйте контакты и псевдоним, печатайте этикетки. Перед отключением доступа проверьте клиента и его посылки в пути.');
    add('agentShip','agent',
      '代客登记与统一发货|客户登记后，在「管理仓」按唛头查看单号。|漏填时，点「代客添加单号」，先选客户，每行填一个单号。主唛头下的货物请核实归属后再分配。|待入库的包裹暂时不能发货。签收后在「我的客户」点「选货发货」，勾选单号，核对后提交。切换客户和分页时保留勾选。|在「货号记录」查看仓库扫码、补入件和照片。提交申请后仍需等待仓库实际出库。',
      'Посылки клиентов и общая отправка|Зарегистрированные номера видны в разделе «Склад».|Если клиент не внёс номер, выберите «Добавить трек-номера» и укажите клиента. Вводите по одному номеру в строке. Перед распределением проверьте владельца.|Дождитесь приёмки. В разделе «Клиенты» нажмите «Выбрать для отправки», отметьте номера и подайте заявку. При смене страницы и клиента выбор сохраняется.|В разделе «Партии» проверьте сканирование, добавленные посылки и фотографии. После сверки склад объединяет посылки. Отправка завершается после отправки расчёта.');
    add('ledger','agent',
      '内部账本、公司与操作日志|「内部账本」供货代自己核对费用，下游客户看不到。|在「内部账本」核对客户与货号，录入费用并核对金额，再保存。|在「公司设置」维护对外名称、标志和联系方式，方便客户联系你。|如有疑问，在「操作日志」按时间核对开户、资料和货物操作。',
      'Учёт, компания и журнал|Внутренние расчёты видны экспедитору, его клиенты их не видят.|В разделе «Учёт» проверьте клиента и партию, внесите расходы и сверьте итог перед сохранением.|В разделе «Компания» обновите название, логотип и контактные данные для связи с клиентами.|Проверяйте действия с аккаунтами и посылками по времени в разделе «Журнал».');
    add('device','any',
      '网页、电脑和手机使用|所有设备使用同一个完整唛头和密码。|电脑可在官网下载 Windows 或 Mac 版。Mac 安装前请确认电脑使用 Apple 芯片。|安卓请从官网下载 APK。iPhone 用 Safari 打开网页登录页，点分享，再选「添加到主屏幕」。|更新前先保存未提交的内容。若数据未更新，请检查网络，再刷新当前页面或重新打开应用。',
      'Сайт, компьютер и телефон|На всех устройствах используйте один и тот же полный код и пароль.|Скачайте приложение для Windows или Mac на сайте. Для версии Mac нужен компьютер с чипом Apple.|На Android загрузите APK с сайта. На iPhone откройте страницу входа в Safari, нажмите «Поделиться» и выберите «На экран Домой».|Сохраните черновики перед обновлением. Если данные не меняются, проверьте сеть, обновите страницу или откройте приложение заново.');
    return list;
  }
  const element=(tag,cls,parent)=>{
    const node=document.createElement(tag);
    node.className=cls;
    if(parent)parent.append(node);
    return node;
  };
  const icon='<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Zm0 0v14"/></svg>';
  const host=standalone?$('#guidePublic'):element('dialog','cg-panel',body);
  host.id=standalone?'guidePublic':'cargoGuide';
  host.setAttribute('aria-labelledby','cgTitle');
  let active='login', audience=role();
  const contents=()=>chapters().filter(t=>audience==='all'||t.group==='any'||t.group===audience||(t.group==='main'&&audience!=='child'));
  function display(){
    const input=host.querySelector('input'), term=input.value.trim().toLowerCase();
    const topics=contents().filter(t=>!term||[t.name,t.hint,...t.steps].join(' ').toLowerCase().includes(term));
    const main=host.querySelector('.cg-list');
    if(!topics.length){
      main.innerHTML='<p class="cg-none">'+tr('没有匹配的说明，请换个关键词或清除搜索。','Совпадений нет. Измените запрос или очистите поиск.')+'</p>';
      return;
    }
    const current=topics.find(t=>t.id===active)||topics[0];
    main.innerHTML=topics.map((topic,i)=>{
      const steps=topic.steps.slice();
      if(audience==='child'&&topic.id==='status'){
        topic.name=tr('查询到仓与纠错','Статусы и исправления');
        steps[2]=tr('在货物状态列表查看入库和出库扫码时间。需要发货时，把唛头和单号发给你的货代。','Проверьте время приёмки и сканирования на отправку в списке. Для отправки передайте экспедитору маркировку и трек-номер.');
      }
      const next=topics[i+1];
      return '<details data-cg-topic="'+topic.id+'" '+(topic===current?'open':'')+'><summary><span>'+String(i+1).padStart(2,'0')+'</span>'+safe(topic.name)+'</summary><div class="cg-text"><p>'+safe(topic.hint)+'</p><ol>'+steps.map(s=>'<li>'+safe(s).replace(/LH999-SA1110/g,'<bdi dir="ltr" class="cg-mark">LH999-SA1110</bdi>')+'</li>').join('')+'</ol>'+
        (next?'<button type="button" class="cg-next" data-cg-next="'+next.id+'">'+tr('下一步 · ','Далее · ')+safe(next.name)+' →</button>':'')+'</div></details>';
    }).join('');
    const reveal=(target,scroll)=>{
      active=target.dataset.cgTopic;
      main.querySelectorAll('details').forEach(d=>{d.open=d===target});
      if(scroll)target.scrollIntoView({block:'start'});
      else if(!standalone)main.scrollTop=Math.max(0,target.offsetTop-4);
    };
    main.querySelectorAll('summary').forEach(s=>s.addEventListener('click',ev=>{
      if(!s.parentElement.open){ev.preventDefault();reveal(s.parentElement,true)}
    }));
    main.querySelectorAll('[data-cg-next]').forEach(b=>b.onclick=()=>{
      const d=main.querySelector('[data-cg-topic="'+b.dataset.cgNext+'"]');
      reveal(d,true);d.querySelector('summary').focus({preventScroll:true});
    });
    if(!standalone)reveal(main.querySelector('details[open]'),false);
  }
  function populate(){
    const pick=role()==='all';
    host.innerHTML='<div class="cg-header"><div><small>Cargo-1226</small><h2 id="cgTitle">'+title()+'</h2></div>'+
      (standalone?'<div class="cg-langs"><a href="?lang=ru" aria-current="'+(!zh())+'">RU</a><a href="?lang=zh" aria-current="'+zh()+'">中文</a></div>':'<button type="button" class="cg-x" aria-label="'+tr('关闭','Закрыть')+'">×</button>')+
      '</div><div class="cg-search"><input type="search" maxlength="100" aria-label="'+tr('搜索指南','Поиск по инструкции')+'" placeholder="'+tr('搜索步骤，如登录、单号、发货…','Поиск по инструкции…')+'">'+
      (pick?'<div class="cg-switch">'+Object.entries(captions()).map(([key,label])=>'<button type="button" data-cg-role="'+key+'" aria-pressed="'+(key===audience)+'">'+label+'</button>').join('')+'</div>':'')+'</div><div class="cg-list"></div>';
    host.querySelector('input').oninput=display;
    host.querySelectorAll('[data-cg-role]').forEach(b=>b.onclick=()=>{
      audience=b.dataset.cgRole;active=({child:'invite',agent:'direct',owner:'register'})[audience]||'login';
      host.querySelector('input').value='';
      host.querySelectorAll('[data-cg-role]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn===b)));
      display();
      if(standalone)host.querySelector('details[open] summary')?.scrollIntoView({block:'nearest'});
    });
    if(!standalone)host.querySelector('.cg-x').onclick=()=>host.close();
    display();
  }
  if(standalone){
    document.title=title()+' · Cargo-1226';
    document.querySelector('#cgEnter').textContent=tr('网页登录','Войти');
    document.querySelector('#cgGet').textContent=tr('下载应用','Скачать');
    for(const a of document.querySelectorAll('.cg-brand a'))a.href+='?lang='+(zh()?'zh':'ru');
    populate();return;
  }
  host.addEventListener('click',ev=>{if(ev.target===host){
    const r=host.getBoundingClientRect();
    if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)host.close();
  }ev.stopPropagation()});
  host.addEventListener('keydown',ev=>ev.stopPropagation());
  host.addEventListener('close',()=>{host.replaceChildren()});
  function current(){
    if(login())return {apply:'register',invite:'invite'}[body.dataset.portal]||'login';
    const panel=$('#forwarder');
    if(role()==='child')return panel&&!panel.hidden?'add':'remember';
    if(role()==='agent'&&panel&&!panel.hidden){
      const page=panel.dataset.guideView;
      return ({file:'customers',label:'customers',edit:'customers',clients:'direct',review:'review',invite:'review',parcels:'agentShip',register:'agentShip',tickets:'agentShip',requests:'agentShip',settings:'ledger',finance:'ledger',bill:'ledger',logs:'ledger'})[page]||'direct';
    }
    const page=$(desktop?'#workspace section.view:not([hidden])':'[data-screen]:not([hidden])')?.id;
    return ({parcels:'status',packages:'status',tickets:desktop?'bills':'ship',shipments:'ship',bills:'bills',cases:'alerts',messages:'alerts',issues:'alerts',caseCenter:'alerts',account:'remember',settings:'remember'})[page]||(role()==='agent'?'direct':'add');
  }
  function open(key){
    active=key||current();audience=role();
    if(!host.open)host.showModal();
    populate();host.querySelector('.cg-x').focus({preventScroll:true});
  }
  const links=[];
  function link(parent,key,after=false){
    if(!parent)return;
    const btn=element('button','cg-link'+(after?' cg-inline':''));
    btn.type='button';
    btn.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();open(key)});
    if(after)parent.after(btn);else parent.append(btn);
    links.push(btn);
  }
  link($(desktop?'#auth .auth-actions':'.panel .panel__lead'),null,true);
  const bar=$(desktop?'#globalMsg':'.client-title');
  let quick;
  if(bar){
    quick=element('aside','cg-tip');bar.after(quick);
    quick.innerHTML='<button class="cg-link" type="button"></button><button type="button" class="cg-hint"></button>';
    links.push(quick.firstElementChild);
    quick.onclick=ev=>{if(ev.target.closest('button'))open()};
  }
  const windows={applyDialog:'register',recoverDialog:'recover',changeDialog:'recover',setRecoveryDialog:'recover',addDialog:'add',requestDialog:'ship',detailDialog:'status',sheetDialog:'bills',recoverModal:'recover',packageModal:'add',detailModal:'status',passwordModal:'recover',securityModal:'recover',shipmentDetailModal:'bills',shipmentConfirm:'ship'};
  for(const [id,key] of Object.entries(windows)){
    const label=$('#'+id+' .modal__head')||$('#'+id+' h2')||$('#'+id+' h3');
    link(label,key,true);
  }
  let last='';
  function update(){
    const key=current(),token=[key,role(),html.lang].join('/');
    if(token===last)return;
    last=token;
    if(host.open)host.close();
    links.forEach(b=>b.innerHTML=icon+'<span>'+title()+'</span>');
    if(quick){
      const chapter=chapters().find(t=>t.id===key);
      if(key==='remember')chapter.hint=tr('只在个人设备开启自动登录。退出或换号前请清除保存的密码。','Включайте автовход только на личном устройстве. Перед сменой аккаунта удалите сохранённый пароль.');
      quick.lastElementChild.textContent=(role()==='child'&&key==='add'?tr('登记单号后可查询状态，发货请联系你的货代。','Добавляйте и отслеживайте посылки. Отправку оформляет ваш экспедитор.'):chapter.hint);
      quick.lastElementChild.title=chapter.name;
    }
  }
  const watch=new MutationObserver(update);
  for(const n of [body,html,...document.querySelectorAll('#workspace,#auth,section.view,[data-screen]')])watch.observe(n,{attributes:true,attributeFilter:['hidden','lang','data-fw','data-guide-view','data-portal']});
  update();
})();

