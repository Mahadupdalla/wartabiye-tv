/*! © 2026 Wartabiye TV. All Rights Reserved. This code, design, text and branding are the property of Wartabiye TV; copying, reuse or redistribution without written permission is prohibited. */
/* Wartabiye TV notification bell, update banner and optional browser push (Web Push).
   Reads data/notifications.json (built by tools/build_notifications.py from PUBLISHED articles and the owner's alerts)
   and the verified LIVE TV status (assets/media.js). Never shows anything that is not a real page of the site.
   What the visitor has read or cleared stays in this browser only (localStorage "wartabiye-nt"); no account, no tracking.
   Push: the browser asks for permission ONLY after the visitor presses "Enable notifications" (bell) or "Yes" on the
   polite invitation card (never in the first seconds, again only after 3 days). The subscription is sent to
   the Wartabiye TV push service (a Cloudflare Worker, address in /admin/ -> Ogeysiisyada); it can be turned off here. */
(function(){
  'use strict';
  var T={
    so:{news:'Wararka',bell:'Ogeysiisyada',markAll:'Dhammaan akhriyay',clear:'Nadiifi',empty:'Ogeysiis cusub ma jiro.',lastUpdate:'Cusbooneysiintii u dambeysay: {t}',hourly:'Ilaha wararka dhowrkii daqiiqoba mar ayaa la hubiyaa, 24/7.',
      breaking:'Degdeg',eastAfrica:'Bariga Afrika',world:'Caalamka',sports:'Ciyaaraha',live:'LIVE TV',unread:'{n} aan la akhrin',banner:'{n} war cusub tan iyo booqashadaadii u dambeysay',bannerOne:'War cusub: {t}',
      show:'Eeg',close:'Xir',liveNow:'Hadda waa toos: {t}',pushTitle:'Ogeysiisyada browser-ka',enable:'Shid ogeysiisyada',disable:'Dami ogeysiisyada',
      pushIntro:'Hel wararka muhiimka ah xitaa marka bogga xiran yahay. Browser-ku wuxuu oggolaansho ku weydiinayaa kaliya marka aad badhanka riixdo.',
      pushOn:'Ogeysiisyadu way shidan yihiin. Degdeg had iyo jeer; dooro qaybaha kale:',pushNA:'Ogeysiisyada browser-ka weli lama diyaarin. Wararka cusub waxay ka muuqanayaan gambaleelka.',
      unsupported:'Browser-kan ma taageero ogeysiisyada.',denied:'Ogeysiisyada waa la xannibay. Si aad u oggolaato, fur goobaha (settings) browser-ka ee wartabiyetv.com.',
      ios:'iPhone / iPad (iOS 16.4 ama ka dambe): riix Share (□↑) → "Add to Home Screen", ka fur Wartabiye TV shaashadda hore, kadibna riix "Subscribe".',
      err:'Lama shidi karin: {e}',limits:'Dhowr ogeysiis oo keliya maalintii; Degdeg kaliya ayaa isla markiiba la diraa.',now:'hadda',min:'{n} daqiiqo kahor',hr:'{n} saac kahor',day:'{n} maalin kahor',busy:'Fadlan sug…',
      askTitle:'Ha seegin wararka degdegga ah',askBody:'Ma rabtaa in aan ogeysiis kuu soo dirno marka war weyn dhaco? Waad dami kartaa goor kasta.',askYes:'Haa, i ogeysii',askNo:'Hadda maya',askDone:'Waa la shiday. Waxaad heli doontaa wararka waaweyn.',sub:'Subscribe',subOn:'Waad subscribe-gareysay',askTitleAll:'Hel war kasta oo cusub',askBodyAll:'Ma rabtaa in aan ogeysiis kuu soo dirno mar kasta oo war cusub lagu daabaco Wartabiye TV? Waad dami kartaa goor kasta.',askDoneAll:'Waa la shiday. Waxaad ogeysiis u heli doontaa war kasta oo cusub.',pushIntroAll:'Hel ogeysiis mar kasta oo war cusub soo baxo, xitaa marka bogga xiran yahay. Browser-ku wuxuu oggolaansho ku weydiinayaa kaliya marka aad badhanka riixdo.',iosShort:'iPhone-ka: riix ⋯ → “Add to Home Screen”, kadib halkaas ka riix Subscribe.'},
    en:{news:'News',bell:'Notifications',markAll:'Mark all as read',clear:'Clear',empty:'No new notifications.',lastUpdate:'Last update: {t}',hourly:'News sources are checked every few minutes, 24/7.',
      breaking:'Breaking',eastAfrica:'East Africa',world:'World',sports:'Sport',live:'LIVE TV',unread:'{n} unread',banner:'{n} new stories since your last visit',bannerOne:'New: {t}',
      show:'View',close:'Close',liveNow:'Live now: {t}',pushTitle:'Browser alerts',enable:'Enable notifications',disable:'Turn off notifications',
      pushIntro:'Get important stories even when the site is closed. Your browser asks for permission only after you press the button.',
      pushOn:'Notifications are on. Breaking news always; choose other sections:',pushNA:'Browser alerts are not available yet. New stories still appear in the bell.',
      unsupported:'This browser does not support notifications.',denied:'Notifications are blocked. To allow them, open your browser\'s site settings for wartabiyetv.com.',
      ios:'iPhone / iPad (iOS 16.4 or later): tap Share (□↑) → "Add to Home Screen", open Wartabiye TV from your Home Screen, then tap "Subscribe".',
      err:'Could not turn on: {e}',limits:'Only a few alerts a day; only breaking news is sent immediately.',busy:'Please wait…',
      askTitle:'Don’t miss breaking news',askBody:'Want an alert when a major story breaks? You can turn it off at any time.',askYes:'Yes, notify me',askNo:'Not now',askDone:'Done. You will get alerts for major stories.',sub:'Subscribe',subOn:'Subscribed',askTitleAll:'Get every new story',askBodyAll:'Want a notification each time a new story is published on Wartabiye TV? You can turn it off at any time.',askDoneAll:'Done. You will get a notification for every new story.',pushIntroAll:'Get a notification for every new story, even when the site is closed. Your browser asks for permission only after you press the button.',iosShort:'On iPhone: tap ⋯ → “Add to Home Screen”, then tap Subscribe there.'},
    ar:{news:'أخبار',bell:'الإشعارات',markAll:'تحديد الكل كمقروء',clear:'مسح',empty:'لا توجد إشعارات جديدة.',lastUpdate:'آخر تحديث: {t}',hourly:'يتم التحقق من مصادر الأخبار كل بضع دقائق، على مدار الساعة.',
      breaking:'عاجل',eastAfrica:'شرق أفريقيا',world:'العالم',sports:'الرياضة',live:'بث مباشر',unread:'{n} غير مقروءة',banner:'{n} أخبار جديدة منذ زيارتك الأخيرة',bannerOne:'جديد: {t}',
      show:'عرض',close:'إغلاق',liveNow:'مباشر الآن: {t}',pushTitle:'تنبيهات المتصفح',enable:'تفعيل الإشعارات',disable:'إيقاف الإشعارات',
      pushIntro:'تلقَّ الأخبار المهمة حتى عندما يكون الموقع مغلقًا. يطلب المتصفح الإذن فقط بعد الضغط على الزر.',
      pushOn:'الإشعارات مفعّلة. الأخبار العاجلة دائمًا؛ اختر أقسامًا أخرى:',pushNA:'تنبيهات المتصفح غير متاحة بعد. تظهر الأخبار الجديدة في الجرس.',
      unsupported:'هذا المتصفح لا يدعم الإشعارات.',denied:'الإشعارات محظورة. للسماح بها افتح إعدادات الموقع wartabiyetv.com في المتصفح.',
      ios:'آيفون / آيباد (iOS 16.4 أو أحدث): اضغط مشاركة (□↑) ← "إضافة إلى الشاشة الرئيسية"، افتح Wartabiye TV من الشاشة الرئيسية، ثم اضغط "اشترك".',
      err:'تعذّر التفعيل: {e}',limits:'عدد قليل من التنبيهات يوميًا؛ الأخبار العاجلة فقط تُرسل فورًا.',busy:'يرجى الانتظار…',
      askTitle:'لا تفوّت الأخبار العاجلة',askBody:'هل تريد تنبيهًا عند وقوع خبر مهم؟ يمكنك إيقافه في أي وقت.',askYes:'نعم، نبّهني',askNo:'ليس الآن',askDone:'تم. ستصلك تنبيهات بالأخبار المهمة.',sub:'اشترك',subOn:'مشترك',askTitleAll:'احصل على كل خبر جديد',askBodyAll:'هل تريد إشعارًا في كل مرة يُنشر فيها خبر جديد على Wartabiye TV؟ يمكنك إيقافه في أي وقت.',askDoneAll:'تم. سيصلك إشعار بكل خبر جديد.',pushIntroAll:'احصل على إشعار بكل خبر جديد حتى عندما يكون الموقع مغلقًا. يطلب المتصفح الإذن فقط بعد الضغط على الزر.',iosShort:'على آيفون: اضغط ⋯ ← «إضافة إلى الشاشة الرئيسية»، ثم اضغط «اشترك» هناك.'},
    fr:{news:'Actualités',bell:'Notifications',markAll:'Tout marquer comme lu',clear:'Effacer',empty:'Aucune nouvelle notification.',lastUpdate:'Dernière mise à jour : {t}',hourly:'Les sources d’information sont vérifiées toutes les quelques minutes, 24 h/24.',
      breaking:'Urgent',eastAfrica:'Afrique de l\'Est',world:'Monde',sports:'Sport',live:'LIVE TV',unread:'{n} non lues',banner:'{n} nouveaux articles depuis votre dernière visite',bannerOne:'Nouveau : {t}',
      show:'Voir',close:'Fermer',liveNow:'En direct : {t}',pushTitle:'Alertes du navigateur',enable:'Activer les notifications',disable:'Désactiver les notifications',
      pushIntro:'Recevez les informations importantes même lorsque le site est fermé. Le navigateur demande l\'autorisation seulement après avoir appuyé sur le bouton.',
      pushOn:'Les notifications sont activées. Les urgences toujours ; choisissez d\'autres rubriques :',pushNA:'Les alertes du navigateur ne sont pas encore disponibles. Les nouveaux articles apparaissent dans la cloche.',
      unsupported:'Ce navigateur ne prend pas en charge les notifications.',denied:'Les notifications sont bloquées. Pour les autoriser, ouvrez les paramètres du site wartabiyetv.com dans votre navigateur.',
      ios:'iPhone / iPad (iOS 16.4 ou plus récent) : touchez Partager (□↑) → « Sur l\'écran d\'accueil », ouvrez Wartabiye TV depuis l\'écran d\'accueil, puis touchez « S’abonner ».',
      err:'Activation impossible : {e}',limits:'Quelques alertes par jour seulement ; seules les urgences sont envoyées immédiatement.',busy:'Veuillez patienter…',
      askTitle:'Ne manquez pas l’actualité urgente',askBody:'Recevoir une alerte quand une grande information tombe ? Vous pouvez la désactiver à tout moment.',askYes:'Oui, m’alerter',askNo:'Pas maintenant',askDone:'C’est fait. Vous recevrez les alertes des grandes informations.',sub:'S’abonner',subOn:'Abonné',askTitleAll:'Recevez chaque nouvel article',askBodyAll:'Voulez-vous une notification à chaque nouvel article publié sur Wartabiye TV ? Vous pouvez la désactiver à tout moment.',askDoneAll:'C’est fait. Vous recevrez une notification pour chaque nouvel article.',pushIntroAll:'Recevez une notification pour chaque nouvel article, même lorsque le site est fermé. Le navigateur demande l’autorisation seulement après avoir appuyé sur le bouton.',iosShort:'Sur iPhone : touchez ⋯ → « Sur l’écran d’accueil », puis touchez S’abonner.'},
    nl:{news:'Nieuws',bell:'Meldingen',markAll:'Alles als gelezen markeren',clear:'Wissen',empty:'Geen nieuwe meldingen.',lastUpdate:'Laatste update: {t}',hourly:'Nieuwsbronnen worden om de paar minuten gecontroleerd, 24/7.',
      breaking:'Breaking',eastAfrica:'Oost-Afrika',world:'Wereld',sports:'Sport',live:'LIVE TV',unread:'{n} ongelezen',banner:'{n} nieuwe berichten sinds je laatste bezoek',bannerOne:'Nieuw: {t}',
      show:'Bekijken',close:'Sluiten',liveNow:'Nu live: {t}',pushTitle:'Browsermeldingen',enable:'Meldingen inschakelen',disable:'Meldingen uitschakelen',
      pushIntro:'Ontvang belangrijk nieuws ook als de site gesloten is. Je browser vraagt pas toestemming nadat je op de knop drukt.',
      pushOn:'Meldingen staan aan. Breaking news altijd; kies andere rubrieken:',pushNA:'Browsermeldingen zijn nog niet beschikbaar. Nieuwe berichten verschijnen in de bel.',
      unsupported:'Deze browser ondersteunt geen meldingen.',denied:'Meldingen zijn geblokkeerd. Open de site-instellingen van wartabiyetv.com in je browser om ze toe te staan.',
      ios:'iPhone / iPad (iOS 16.4 of nieuwer): tik op Deel (□↑) → "Zet op beginscherm", open Wartabiye TV vanaf je beginscherm en tik op "Abonneren".',
      err:'Inschakelen mislukt: {e}',limits:'Slechts enkele meldingen per dag; alleen breaking news wordt direct verstuurd.',busy:'Even geduld…',
      askTitle:'Mis geen breaking news',askBody:'Wil je een melding bij groot nieuws? Je kunt het altijd weer uitzetten.',askYes:'Ja, meld het me',askNo:'Niet nu',askDone:'Klaar. Je krijgt meldingen bij groot nieuws.',sub:'Abonneren',subOn:'Geabonneerd',askTitleAll:'Ontvang elk nieuw bericht',askBodyAll:'Wil je een melding telkens wanneer er een nieuw bericht op Wartabiye TV verschijnt? Je kunt het altijd weer uitzetten.',askDoneAll:'Klaar. Je krijgt een melding bij elk nieuw bericht.',pushIntroAll:'Ontvang een melding bij elk nieuw bericht, ook als de site gesloten is. Je browser vraagt pas toestemming nadat je op de knop drukt.',iosShort:'Op iPhone: tik op ⋯ → “Zet op beginscherm” en tik daar op Abonneren.'},
    it:{news:'Notizie',bell:'Notifiche',markAll:'Segna tutte come lette',clear:'Cancella',empty:'Nessuna nuova notifica.',lastUpdate:'Ultimo aggiornamento: {t}',hourly:'Le fonti delle notizie vengono controllate ogni pochi minuti, 24 ore su 24.',
      breaking:'Ultim\'ora',eastAfrica:'Africa orientale',world:'Mondo',sports:'Sport',live:'LIVE TV',unread:'{n} non lette',banner:'{n} nuove notizie dall\'ultima visita',bannerOne:'Nuovo: {t}',
      show:'Vedi',close:'Chiudi',liveNow:'In diretta ora: {t}',pushTitle:'Avvisi del browser',enable:'Attiva le notifiche',disable:'Disattiva le notifiche',
      pushIntro:'Ricevi le notizie importanti anche quando il sito è chiuso. Il browser chiede il permesso solo dopo che premi il pulsante.',
      pushOn:'Le notifiche sono attive. Ultim\'ora sempre; scegli altre sezioni:',pushNA:'Gli avvisi del browser non sono ancora disponibili. Le nuove notizie compaiono nella campanella.',
      unsupported:'Questo browser non supporta le notifiche.',denied:'Le notifiche sono bloccate. Per consentirle apri le impostazioni del sito wartabiyetv.com nel browser.',
      ios:'iPhone / iPad (iOS 16.4 o successivo): tocca Condividi (□↑) → "Aggiungi alla schermata Home", apri Wartabiye TV dalla schermata Home, poi tocca "Iscriviti".',
      err:'Impossibile attivare: {e}',limits:'Solo pochi avvisi al giorno; solo l\'ultim\'ora viene inviata subito.',busy:'Attendere…',
      askTitle:'Non perdere le ultime notizie',askBody:'Vuoi un avviso quando arriva una notizia importante? Puoi disattivarlo quando vuoi.',askYes:'Sì, avvisami',askNo:'Non ora',askDone:'Fatto. Riceverai avvisi per le notizie importanti.',sub:'Iscriviti',subOn:'Iscritto',askTitleAll:'Ricevi ogni nuova notizia',askBodyAll:'Vuoi una notifica ogni volta che una nuova notizia viene pubblicata su Wartabiye TV? Puoi disattivarla quando vuoi.',askDoneAll:'Fatto. Riceverai una notifica per ogni nuova notizia.',pushIntroAll:'Ricevi una notifica per ogni nuova notizia, anche quando il sito è chiuso. Il browser chiede il permesso solo dopo che premi il pulsante.',iosShort:'Su iPhone: tocca ⋯ → “Aggiungi alla schermata Home”, poi tocca Iscriviti.'},
    de:{news:'Nachrichten',bell:'Benachrichtigungen',markAll:'Alle als gelesen markieren',clear:'Löschen',empty:'Keine neuen Benachrichtigungen.',lastUpdate:'Letzte Aktualisierung: {t}',hourly:'Die Nachrichtenquellen werden rund um die Uhr alle paar Minuten geprüft.',
      breaking:'Eilmeldung',eastAfrica:'Ostafrika',world:'Welt',sports:'Sport',live:'LIVE TV',unread:'{n} ungelesen',banner:'{n} neue Meldungen seit Ihrem letzten Besuch',bannerOne:'Neu: {t}',
      show:'Ansehen',close:'Schließen',liveNow:'Jetzt live: {t}',pushTitle:'Browser-Benachrichtigungen',enable:'Benachrichtigungen aktivieren',disable:'Benachrichtigungen deaktivieren',
      pushIntro:'Erhalten Sie wichtige Meldungen auch bei geschlossener Seite. Der Browser fragt erst nach Ihrer Erlaubnis, wenn Sie auf die Schaltfläche tippen.',
      pushOn:'Benachrichtigungen sind aktiv. Eilmeldungen immer; weitere Rubriken wählen:',pushNA:'Browser-Benachrichtigungen sind noch nicht verfügbar. Neue Meldungen erscheinen in der Glocke.',
      unsupported:'Dieser Browser unterstützt keine Benachrichtigungen.',denied:'Benachrichtigungen sind blockiert. Erlauben Sie sie in den Website-Einstellungen Ihres Browsers für wartabiyetv.com.',
      ios:'iPhone / iPad (iOS 16.4 oder neuer): Teilen (□↑) → „Zum Home-Bildschirm“, Wartabiye TV vom Home-Bildschirm öffnen und dann „Abonnieren“ tippen.',
      err:'Aktivierung fehlgeschlagen: {e}',limits:'Nur wenige Hinweise pro Tag; nur Eilmeldungen werden sofort gesendet.',busy:'Bitte warten…',
      askTitle:'Keine Eilmeldung verpassen',askBody:'Möchten Sie bei wichtigen Nachrichten benachrichtigt werden? Sie können das jederzeit abschalten.',askYes:'Ja, benachrichtigen',askNo:'Nicht jetzt',askDone:'Erledigt. Sie erhalten Hinweise zu wichtigen Meldungen.',sub:'Abonnieren',subOn:'Abonniert',askTitleAll:'Jede neue Meldung erhalten',askBodyAll:'Möchten Sie bei jeder neuen Meldung auf Wartabiye TV benachrichtigt werden? Sie können das jederzeit abschalten.',askDoneAll:'Erledigt. Sie erhalten bei jeder neuen Meldung eine Benachrichtigung.',pushIntroAll:'Erhalten Sie bei jeder neuen Meldung eine Benachrichtigung, auch bei geschlossener Seite. Der Browser fragt erst nach Ihrer Erlaubnis, wenn Sie auf die Schaltfläche tippen.',iosShort:'Auf dem iPhone: ⋯ → „Zum Home-Bildschirm“, dann dort auf Abonnieren tippen.'},
    tr:{news:'Haberler',bell:'Bildirimler',markAll:'Tümünü okundu say',clear:'Temizle',empty:'Yeni bildirim yok.',lastUpdate:'Son güncelleme: {t}',hourly:'Haber kaynakları 7/24, birkaç dakikada bir kontrol edilir.',
      breaking:'Son dakika',eastAfrica:'Doğu Afrika',world:'Dünya',sports:'Spor',live:'LIVE TV',unread:'{n} okunmamış',banner:'Son ziyaretinizden bu yana {n} yeni haber',bannerOne:'Yeni: {t}',
      show:'Gör',close:'Kapat',liveNow:'Şimdi canlı: {t}',pushTitle:'Tarayıcı bildirimleri',enable:'Bildirimleri aç',disable:'Bildirimleri kapat',
      pushIntro:'Site kapalıyken bile önemli haberleri alın. Tarayıcınız izni yalnızca düğmeye bastıktan sonra ister.',
      pushOn:'Bildirimler açık. Son dakika her zaman; diğer bölümleri seçin:',pushNA:'Tarayıcı bildirimleri henüz kullanılamıyor. Yeni haberler zil simgesinde görünür.',
      unsupported:'Bu tarayıcı bildirimleri desteklemiyor.',denied:'Bildirimler engellendi. İzin vermek için tarayıcınızda wartabiyetv.com site ayarlarını açın.',
      ios:'iPhone / iPad (iOS 16.4 veya üstü): Paylaş (□↑) → "Ana Ekrana Ekle"ye dokunun, Wartabiye TV\'yi ana ekrandan açın, ardından "Abone ol"a dokunun.',
      err:'Açılamadı: {e}',limits:'Günde yalnızca birkaç bildirim; yalnızca son dakika haberleri hemen gönderilir.',busy:'Lütfen bekleyin…',
      askTitle:'Son dakika haberlerini kaçırmayın',askBody:'Önemli bir haber olduğunda bildirim almak ister misiniz? İstediğiniz zaman kapatabilirsiniz.',askYes:'Evet, bildir',askNo:'Şimdi değil',askDone:'Tamam. Önemli haberler için bildirim alacaksınız.',sub:'Abone ol',subOn:'Abone olundu',askTitleAll:'Her yeni haberi alın',askBodyAll:'Wartabiye TV’de her yeni haber yayımlandığında bildirim almak ister misiniz? İstediğiniz zaman kapatabilirsiniz.',askDoneAll:'Tamam. Her yeni haber için bildirim alacaksınız.',pushIntroAll:'Site kapalıyken bile her yeni haber için bildirim alın. Tarayıcınız izni yalnızca düğmeye bastıktan sonra ister.',iosShort:'iPhone’da: ⋯ → “Ana Ekrana Ekle”ye dokunun, sonra orada Abone ol’a dokunun.'},
    es:{news:'Noticias',bell:'Notificaciones',markAll:'Marcar todo como leído',clear:'Borrar',empty:'No hay notificaciones nuevas.',lastUpdate:'Última actualización: {t}',hourly:'Las fuentes de noticias se revisan cada pocos minutos, las 24 horas.',
      breaking:'Última hora',eastAfrica:'África Oriental',world:'Mundo',sports:'Deportes',live:'LIVE TV',unread:'{n} sin leer',banner:'{n} noticias nuevas desde tu última visita',bannerOne:'Nuevo: {t}',
      show:'Ver',close:'Cerrar',liveNow:'En directo: {t}',pushTitle:'Avisos del navegador',enable:'Activar notificaciones',disable:'Desactivar notificaciones',
      pushIntro:'Recibe las noticias importantes incluso con la web cerrada. El navegador pide permiso solo después de pulsar el botón.',
      pushOn:'Las notificaciones están activadas. Última hora siempre; elige otras secciones:',pushNA:'Los avisos del navegador aún no están disponibles. Las noticias nuevas aparecen en la campana.',
      unsupported:'Este navegador no admite notificaciones.',denied:'Las notificaciones están bloqueadas. Para permitirlas, abre la configuración del sitio wartabiyetv.com en tu navegador.',
      ios:'iPhone / iPad (iOS 16.4 o posterior): toca Compartir (□↑) → "Añadir a pantalla de inicio", abre Wartabiye TV desde la pantalla de inicio y toca "Suscribirse".',
      err:'No se pudo activar: {e}',limits:'Solo unos pocos avisos al día; solo la última hora se envía al momento.',busy:'Espera…',
      askTitle:'No te pierdas la última hora',askBody:'¿Quieres un aviso cuando haya una noticia importante? Puedes desactivarlo cuando quieras.',askYes:'Sí, avísame',askNo:'Ahora no',askDone:'Listo. Recibirás avisos de las noticias importantes.',sub:'Suscribirse',subOn:'Suscrito',askTitleAll:'Recibe cada noticia nueva',askBodyAll:'¿Quieres un aviso cada vez que se publique una noticia nueva en Wartabiye TV? Puedes desactivarlo cuando quieras.',askDoneAll:'Listo. Recibirás un aviso por cada noticia nueva.',pushIntroAll:'Recibe un aviso por cada noticia nueva, incluso con la web cerrada. El navegador pide permiso solo después de pulsar el botón.',iosShort:'En iPhone: toca ⋯ → “Añadir a pantalla de inicio” y luego toca Suscribirse.'},
    zh:{news:'新闻',bell:'通知',markAll:'全部标为已读',clear:'清除',empty:'没有新通知。',lastUpdate:'最后更新：{t}',hourly:'新闻来源每隔几分钟检查一次，全天候 24 小时。',breaking:'突发',eastAfrica:'东非',world:'国际',sports:'体育',live:'电视直播',unread:'{n} 条未读',banner:'自您上次访问以来有 {n} 条新报道',bannerOne:'新：{t}',show:'查看',close:'关闭',liveNow:'正在直播：{t}',pushTitle:'浏览器提醒',enable:'开启通知',disable:'关闭通知',pushIntro:'即使网站已关闭，也能收到重要新闻。只有在您点击按钮后，浏览器才会请求许可。',pushOn:'通知已开启。突发新闻始终推送；请选择其他栏目：',pushNA:'浏览器提醒暂不可用。新报道仍会显示在铃铛中。',unsupported:'此浏览器不支持通知。',denied:'通知已被阻止。如需允许，请打开浏览器中 wartabiyetv.com 的网站设置。',ios:'iPhone / iPad（iOS 16.4 或更高版本）：点击“分享”（□↑）→“添加到主屏幕”，从主屏幕打开 Wartabiye TV，然后点击“订阅”。',err:'无法开启：{e}',limits:'每天只有少量提醒；只有突发新闻会立即发送。',busy:'请稍候…',sub:'订阅',subOn:'已订阅',askTitleAll:'获取每一条新报道',askBodyAll:'希望在 Wartabiye TV 每发布一条新报道时收到通知吗？您可以随时关闭。',askDoneAll:'已开启。每有新报道您都会收到通知。',pushIntroAll:'即使网站已关闭，也能在每条新报道发布时收到通知。只有在您点击按钮后，浏览器才会请求许可。',iosShort:'iPhone：点击 ⋯ →“添加到主屏幕”，然后在那里点击“订阅”。'},
    ru:{news:'Новости',bell:'Уведомления',markAll:'Отметить все как прочитанные',clear:'Очистить',empty:'Новых уведомлений нет.',lastUpdate:'Последнее обновление: {t}',hourly:'Источники новостей проверяются каждые несколько минут, круглосуточно.',breaking:'Срочно',eastAfrica:'Восточная Африка',world:'Мир',sports:'Спорт',live:'ТВ ОНЛАЙН',unread:'Непрочитанных: {n}',banner:'Новых материалов с вашего последнего визита: {n}',bannerOne:'Новое: {t}',show:'Открыть',close:'Закрыть',liveNow:'Сейчас в эфире: {t}',pushTitle:'Оповещения браузера',enable:'Включить уведомления',disable:'Отключить уведомления',pushIntro:'Получайте важные новости, даже когда сайт закрыт. Браузер запросит разрешение только после нажатия кнопки.',pushOn:'Уведомления включены. Срочные новости приходят всегда; выберите другие разделы:',pushNA:'Оповещения браузера пока недоступны. Новые материалы по-прежнему появляются в колокольчике.',unsupported:'Этот браузер не поддерживает уведомления.',denied:'Уведомления заблокированы. Чтобы разрешить их, откройте настройки сайта wartabiyetv.com в браузере.',ios:'iPhone / iPad (iOS 16.4 или новее): нажмите «Поделиться» (□↑) → «На экран „Домой“», откройте Wartabiye TV с экрана «Домой» и нажмите «Подписаться».',err:'Не удалось включить: {e}',limits:'Всего несколько оповещений в день; сразу отправляются только срочные новости.',busy:'Подождите…',sub:'Подписаться',subOn:'Вы подписаны',askTitleAll:'Получайте каждую новость',askBodyAll:'Хотите получать уведомление о каждом новом материале Wartabiye TV? Отключить можно в любой момент.',askDoneAll:'Готово. Вы будете получать уведомление о каждом новом материале.',pushIntroAll:'Получайте уведомление о каждом новом материале, даже когда сайт закрыт. Браузер запросит разрешение только после нажатия кнопки.',iosShort:'На iPhone: нажмите ⋯ → «На экран „Домой“», затем нажмите «Подписаться».'}
  };
  var KINDS=['breaking','eastAfrica','world','sports','live'];
  var LSK='wartabiye-nt', POLL_MS=5*60e3, FIRST_WINDOW=24*3600e3;
  var $=function(id){return document.getElementById(id)};
  function L(){var l=document.documentElement.lang;return T[l]?l:'so'}
  function tr(k,o){var s=(T[L()]&&T[L()][k])||T.so[k]||k;return o?s.replace(/\{(\w+)\}/g,function(_,x){return o[x]!=null?o[x]:''}):s}
  function el(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
  function ms(t){var d=new Date(t);return isNaN(d)?NaN:d.getTime()}
  function load(){try{var s=JSON.parse(localStorage.getItem(LSK)||'{}');return s&&typeof s==='object'?s:{}}catch(e){return {}}}
  function save(){try{localStorage.setItem(LSK,JSON.stringify(S))}catch(e){}}
  var S=load();var now=Date.now();
  if(!S.first)S.first=now;if(!Array.isArray(S.read))S.read=[];
  var prevVisit=S.lastVisit||0;S.lastVisit=now;save();
  var FEED=null,LIVE=null,ITEMS=[],shownBanner=false,knownIds=null;

  function ago(t){var d=(Date.now()-ms(t))/1000;if(isNaN(d))return '';var l=L();
    if(l==='so'){if(d<90)return tr('now');if(d<3600)return tr('min',{n:Math.round(d/60)});if(d<86400)return tr('hr',{n:Math.round(d/3600)});return tr('day',{n:Math.round(d/86400)})}
    try{var rf=new Intl.RelativeTimeFormat(l==='ar'?'ar-u-nu-latn':l,{numeric:'auto'});if(d<60)return rf.format(0,'second');if(d<3600)return rf.format(-Math.round(d/60),'minute');if(d<86400)return rf.format(-Math.round(d/3600),'hour');return rf.format(-Math.round(d/86400),'day')}catch(e){return new Date(ms(t)).toLocaleString()}}
  function clock(t){try{return new Intl.DateTimeFormat(L()==='ar'?'ar-u-nu-latn':(L()==='so'?'en-GB':L()),{timeZone:'Africa/Nairobi',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(ms(t)))+' EAT'}catch(e){return ''}}
  function txt(it){var x=it.t&&it.t[L()];return x&&x.title?{title:x.title,summary:x.summary||'',so:false}:{title:it.title,summary:it.summary||'',so:L()!=='so'}}
  function added(it){var a=ms(it.addedAt||it.time);return isNaN(a)?0:a}
  // a story not yet translated into the reader's language is left out of the bell, the count and the banner (as in every
  // list of the site), so a reader in English never gets Somali headlines mixed in (7 Dec 2026). LIVE TV is always shown.
  function inLang(it){var l=L();return l==='so'||!!it.live||!!(it.t&&it.t[l]&&it.t[l].title)}
  function visible(it){return added(it)>(S.cleared||0)&&inLang(it)}
  function unread(it){return visible(it)&&S.read.indexOf(it.id)<0&&added(it)>S.first-FIRST_WINDOW}
  function href(u){try{return new URL(u,document.baseURI).href}catch(e){return u}}

  // ---------- data ----------
  function fetchFeed(){return fetch('data/notifications.json?v='+Date.now(),{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()})}
  function liveItem(){if(!LIVE||!LIVE.live)return null;var since=LIVE.since||LIVE.status&&LIVE.status.checkedAt||new Date().toISOString();
    var vid=LIVE.status&&LIVE.status.videoId||(LIVE.pv&&LIVE.pv.id)||since;
    return {id:'live-'+vid,kind:'live',title:tr('liveNow',{t:LIVE.title||'Wartabiye TV'}),summary:'',t:null,url:'toos/',time:since,addedAt:since,live:true}}
  function rebuild(){var list=(FEED&&Array.isArray(FEED.items)?FEED.items:[]).filter(function(i){return i&&i.id&&i.title&&i.url&&KINDS.indexOf(i.kind)>=0&&!isNaN(ms(i.time))});
    var lv=liveItem();ITEMS=(lv?[lv]:[]).concat(list);
    // keep the read list small: only ids that still exist
    var ids=ITEMS.map(function(i){return i.id});S.read=S.read.filter(function(id){return ids.indexOf(id)>=0}).slice(0,200);save()}
  function refresh(first){
    var p=[fetchFeed().then(function(j){FEED=j}).catch(function(e){console.warn('Wartabiye notifications:',e)})];
    if(window.WT_MEDIA&&WT_MEDIA.liveState)p.push(WT_MEDIA.liveState().then(function(s){LIVE=s}).catch(function(){}));
    return Promise.all(p).then(function(){rebuild();badge();if(!panel.hidden)draw();announce(first)})}

  // ---------- bell ----------
  var btn=$('bellBtn');if(!btn)return;
  var badgeEl=btn.querySelector('.badge');
  var panel=el('div','ntpanel');panel.id='ntPanel';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','false');
  document.body.append(panel);
  function badge(){var n=ITEMS.filter(unread).length;badgeEl.textContent=n>9?'9+':String(n);badgeEl.hidden=!n;
    var lab=tr('bell')+(n?' ('+tr('unread',{n:n})+')':'');btn.setAttribute('aria-label',lab);btn.title=lab;btn.classList.toggle('has',!!n)}
  function place(){var r=btn.getBoundingClientRect();var nav=document.querySelector('nav.menu');var nb=nav?nav.getBoundingClientRect().bottom:r.bottom;
    panel.style.top=Math.max(0,Math.round(nb))+'px';panel.style.left=panel.style.right='';
    if(innerWidth<=640){panel.style.left='0';panel.style.right='0';return}
    if(document.documentElement.dir==='rtl')panel.style.left=Math.max(8,Math.round(r.left))+'px';else panel.style.right=Math.max(8,Math.round(innerWidth-r.right))+'px'}
  function open(v){panel.hidden=!v;btn.setAttribute('aria-expanded',String(v));if(v){draw();place();var f=panel.querySelector('button,a');if(f)f.focus({preventScroll:true})}}
  btn.addEventListener('click',function(e){e.stopPropagation();open(panel.hidden)});
  // (a button inside the panel may already be redrawn and detached: only a click on the page outside closes it)
  document.addEventListener('click',function(e){if(!panel.hidden&&document.contains(e.target)&&!panel.contains(e.target)&&!e.target.closest('#bellBtn'))open(false)});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!panel.hidden){open(false);btn.focus()}});
  window.addEventListener('resize',function(){if(!panel.hidden)place()});
  window.addEventListener('scroll',function(){if(!panel.hidden)place()},{passive:true});

  function markRead(id){if(S.read.indexOf(id)<0){S.read.unshift(id);save()}badge()}
  function draw(){
    panel.innerHTML='';panel.setAttribute('aria-label',tr('bell'));
    var hd=el('div','nthead');hd.append(el('h2',null,tr('bell')));
    var acts=el('div','ntacts');
    var bAll=el('button','ntlink',tr('markAll'));bAll.type='button';bAll.addEventListener('click',function(){ITEMS.forEach(function(i){if(S.read.indexOf(i.id)<0)S.read.unshift(i.id)});save();badge();draw()});
    var bClr=el('button','ntlink',tr('clear'));bClr.type='button';bClr.addEventListener('click',function(){S.cleared=Date.now();S.read=[];save();badge();draw()});
    var bX=el('button','ntx');bX.type='button';bX.setAttribute('aria-label',tr('close'));bX.title=tr('close');bX.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';bX.addEventListener('click',function(){open(false);btn.focus()});
    acts.append(bAll,bClr,bX);hd.append(acts);panel.append(hd);
    var list=ITEMS.filter(visible);
    if(!list.length)panel.append(el('p','ntempty',tr('empty')));
    else{var ul=el('ul','ntlist');list.slice(0,30).forEach(function(it){var li=el('li'+'');var a=el('a','ntitem'+(unread(it)?' unread':'')+' k-'+it.kind);a.href=href(it.url);
      var x=txt(it);var th=el('span','ntth');if(it.thumb&&/^img\//.test(it.thumb)){var im=new Image();im.src=encodeURI(it.thumb);im.alt='';im.loading='lazy';im.decoding='async';th.append(im)}else{th.classList.add('none');th.innerHTML=it.kind==='live'?'<i class="ntlive"></i>':'<img src="img/logo-160.webp" alt="">'}
      var bd=el('span','ntbd');var tag=el('span','nttag',tr(it.tag==='news'?'news':it.kind));bd.append(tag);var h=el('b','nth',x.title);if(x.so){h.lang='so';h.dir='ltr'}bd.append(h);
      var tm=el('time','nttime');tm.dateTime=it.time;tm.textContent=it.live?clock(it.time):ago(it.time);tm.title=clock(it.time);bd.append(tm);
      a.append(th,bd);if(unread(it)){var dot=el('span','ntdot');dot.setAttribute('aria-label',tr('unread',{n:1}));a.append(dot)}
      a.addEventListener('click',function(){markRead(it.id);open(false)});li.append(a);ul.append(li)});panel.append(ul)}
    var ft=el('div','ntfoot');var lu=FEED&&(FEED.lastSuccessAt||FEED.lastRunAt);
    if(lu)ft.append(el('p','ntupd',tr('lastUpdate',{t:clock(lu)+' · '+ago(lu)})));ft.append(el('p','ntupd',tr('hourly')));panel.append(ft);
    panel.append(pushBox());
  }

  // ---------- banner (only for genuinely new content, once) ----------
  var bar=null;
  function banner(text,url){if(askEl&&document.contains(askEl))return;if(bar)bar.remove();bar=el('div','ntbanner');bar.setAttribute('role','status');var p=el('span',null,text);
    var v=el('a','ntbtn',tr('show'));v.href=url?href(url):'#';v.addEventListener('click',function(e){if(!url){e.preventDefault();open(true)}bar.remove();bar=null});
    var x=el('button','ntx');x.type='button';x.setAttribute('aria-label',tr('close'));x.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';x.addEventListener('click',function(){bar.remove();bar=null});
    bar.append(el('i','ntbell'),p,v,x);document.body.append(bar);setTimeout(function(){if(bar){bar.classList.add('out');setTimeout(function(){if(bar){bar.remove();bar=null}},400)}},12000)}
  function announce(first){var ids=ITEMS.map(function(i){return i.id});
    if(first){knownIds=ids;if(shownBanner||!prevVisit)return;
      var fresh=ITEMS.filter(function(i){return unread(i)&&added(i)>prevVisit&&!i.live});
      if(fresh.length){shownBanner=true;var x=txt(fresh[0]);banner(fresh.length===1?tr('bannerOne',{t:x.title}):tr('banner',{n:fresh.length}),fresh.length===1?fresh[0].url:null)}return}
    // while the page is open: a story that just arrived
    var nw=ITEMS.filter(function(i){return knownIds&&knownIds.indexOf(i.id)<0&&unread(i)});knownIds=ids;
    if(nw.length){var y=txt(nw[0]);banner(nw.length===1?tr('bannerOne',{t:y.title}):tr('banner',{n:nw.length}),nw.length===1?nw[0].url:null)}}

  // ---------- push ----------
  function pushCfg(){var p=FEED&&FEED.push;return p&&p.enabled&&p.workerUrl&&p.publicKey?p:null}
  // every new story goes to every subscriber (owner's choice, data/notify-settings.json everyStory): say so in the texts
  function ta(k){return pushCfg()&&pushCfg().everyStory?tr(k+'All'):tr(k)}
  function ios(){var u=navigator.userAgent||'';return /iPad|iPhone|iPod/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1)}
  function standalone(){try{return navigator.standalone===true||matchMedia('(display-mode: standalone)').matches}catch(e){return false}}
  function supported(){return 'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window}
  function key(b){var p='='.repeat((4-b.length%4)%4);var s=atob((b+p).replace(/-/g,'+').replace(/_/g,'/'));var a=new Uint8Array(s.length);for(var i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return a}
  function api(path,body){var p=pushCfg();return fetch(p.workerUrl.replace(/\/+$/,'')+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json().then(function(j){if(!r.ok||!j.ok)throw new Error(j.error||('HTTP '+r.status));return j})})}
  function cats(){var c=Array.isArray(S.cats)?S.cats:['eastAfrica'];var allowed=pushCfg()?pushCfg().categories||KINDS:KINDS;return c.filter(function(k){return allowed.indexOf(k)>=0})}
  var busy=false,msg='';
  function swReg(){return navigator.serviceWorker.register('sw.js',{scope:'./'}).then(function(){return navigator.serviceWorker.ready})}
  function enable(after){if(busy)return;busy=true;msg='';draw();subBtn();
    Notification.requestPermission().then(function(perm){if(perm!=='granted')throw new Error(perm==='denied'?'denied':'dismissed');return swReg()})
      .then(function(reg){return reg.pushManager.getSubscription().then(function(s){return s||reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key(pushCfg().publicKey)})})})
      .then(function(sub){return api('/v1/subscribe',{subscription:sub.toJSON(),categories:cats(),lang:L()}).then(function(j){S.push=true;S.cats=j.categories.filter(function(k){return k!=='breaking'});save();welcome()})})
      .catch(function(e){msg=e&&e.message==='denied'?tr('denied'):e&&e.message==='dismissed'?'':tr('err',{e:e&&e.message||e})})
      .then(function(){busy=false;if(!panel.hidden)draw();subBtn();if(typeof after==='function')after(!!S.push)})}
  // a first notification at once, from this browser, so the visitor SEES that notifications reach this device (if the
  // computer or phone itself has notifications for the browser switched off, nothing appears and they know where to look)
  function welcome(){try{navigator.serviceWorker.ready.then(function(reg){return reg.showNotification('Wartabiye TV',{body:ta('askDone'),icon:'img/icon-192.png',badge:'img/icon-192.png',tag:'wt-welcome',lang:L(),dir:L()==='ar'?'rtl':'auto',data:{url:href('./')}})}).catch(function(){})}catch(e){}}
  function disable(){if(busy)return;busy=true;draw();
    navigator.serviceWorker.getRegistration('./').then(function(reg){return reg&&reg.pushManager.getSubscription()}).then(function(sub){if(!sub)return;var ep=sub.endpoint;return sub.unsubscribe().then(function(){return api('/v1/unsubscribe',{endpoint:ep}).catch(function(){})})})
      .catch(function(e){msg=tr('err',{e:e&&e.message||e})}).then(function(){S.push=false;save();busy=false;if(!panel.hidden)draw();subBtn()})}
  function setCats(k,on){var c=cats().filter(function(x){return x!==k});if(on)c.push(k);S.cats=c;save();
    if(!S.push)return;navigator.serviceWorker.getRegistration('./').then(function(reg){return reg&&reg.pushManager.getSubscription()}).then(function(sub){if(sub)return api('/v1/subscribe',{subscription:sub.toJSON(),categories:c,lang:L()})}).catch(function(e){msg=tr('err',{e:e&&e.message||e});draw()})}
  function pushBox(){var b=el('div','ntpush');b.append(el('h3',null,tr('pushTitle')));
    var cfg=pushCfg();
    if(!cfg){b.append(el('p',null,tr('pushNA')));return b}
    if(ios()&&!standalone()){b.append(el('p',null,tr('pushIntro')),el('p','ntios',tr('ios')));return b}
    if(!supported()){b.append(el('p',null,tr('unsupported')));return b}
    if(Notification.permission==='denied'){b.append(el('p','nterr',tr('denied')));return b}
    var on=S.push&&Notification.permission==='granted';
    if(!on){b.append(el('p',null,ta('pushIntro')));var e=el('button','ntbtn',busy?tr('busy'):tr('enable'));e.type='button';e.disabled=busy;e.addEventListener('click',function(){enable()});b.append(e)}
    else if(cfg.everyStory){b.append(el('p',null,ta('askDone')));var d0=el('button','ntlink',busy?tr('busy'):tr('disable'));d0.type='button';d0.disabled=busy;d0.addEventListener('click',disable);b.append(d0)}
    else{b.append(el('p',null,tr('pushOn')));var g=el('div','ntcats');(cfg.categories||KINDS).filter(function(k){return k!=='breaking'}).forEach(function(k){var lab=el('label');var c=document.createElement('input');c.type='checkbox';c.checked=cats().indexOf(k)>=0;c.addEventListener('change',function(){setCats(k,c.checked)});lab.append(c,document.createTextNode(' '+tr(k)));g.append(lab)});b.append(g);
      var d=el('button','ntlink',busy?tr('busy'):tr('disable'));d.type='button';d.disabled=busy;d.addEventListener('click',disable);b.append(d)}
    if(!cfg.everyStory)b.append(el('p','ntsmall',tr('limits')));if(msg)b.append(el('p','nterr',msg));return b}

  // ---------- Subscribe box (owner's request, 28 Dec 2026) ----------
  // Every visitor who has not subscribed sees the Subscribe box at the bottom of the screen on EVERY page, 1.5 s after
  // the page is ready, and it STAYS there until they press Subscribe or close it ("Not now" closes it for this page
  // only; it comes back on the next page). Not shown to subscribers, when notifications are blocked in the browser, or
  // where the browser cannot receive them. On an iPhone outside the Home Screen app, Subscribe opens the bell panel
  // with the steps. The browser's own permission prompt appears ONLY after Subscribe is pressed.
  S.views=(S.views||0)+1;save();
  var ASK_DELAY=1500,askEl=null;
  function iosTab(){return ios()&&!standalone()}
  // (28 Dec 2026, owner: removed) the Subscribe box and the header Subscribe button are switched off; the bell panel
  // still has "Enable notifications" for visitors who want them.
  var SUB_UI=false;
  function canAsk(){if(!SUB_UI)return false;try{if(!pushCfg()||S.push||(askEl&&document.contains(askEl)))return false;
    if(iosTab())return true;return supported()&&Notification.permission==='default'}catch(e){return false}}
  function card(cls,label){var c=el('div','ntbanner ntask'+(cls?' '+cls:''));c.setAttribute('role','dialog');c.setAttribute('aria-label',label);return c}
  function drop(c){if(!c)return;c.classList.add('out');setTimeout(function(){c.remove()},400);if(c===askEl)askEl=null}
  function ask(){if(!canAsk())return;
    if(!panel.hidden||document.visibilityState!=='visible'){setTimeout(ask,3e3);return}
    if(bar){bar.remove();bar=null}
    askEl=card('ntstay',ta('askTitle'));var tx=el('span','ntasktx');tx.append(el('b',null,ta('askTitle')),el('small',null,ta('askBody')));
    var y=el('button','ntbtn',tr('sub'));y.type='button';var n=el('button','ntlink ntno',tr('askNo'));n.type='button';
    var bt=el('span','ntaskbt');bt.append(y,n);askEl.append(el('i','ntbell'),tx,bt);document.body.append(askEl);
    n.addEventListener('click',function(){drop(askEl)});
    y.addEventListener('click',function(e){e.stopPropagation();drop(askEl);if(iosTab()){iosSheet();return}enable(function(on){done(on);if(!on&&canAsk())setTimeout(ask,msg?16e3:ASK_DELAY)})})}
  // iPhone / iPad in Safari (not the Home Screen app): Apple only allows notifications from the Home Screen app, so
  // Subscribe shows the steps in a box that stays on screen until it is closed (28 Dec 2026: the steps were at the
  // bottom of the bell panel and the owner did not see them)
  var iosEl=null;
  function iosSheet(){if(iosEl&&document.contains(iosEl))return;iosEl=card('ntstay ntiossheet',ta('askTitle'));
    var tx=el('span','ntasktx');tx.append(el('b',null,ta('askTitle')),el('small',null,tr('iosShort')));
    var ok=el('button','ntbtn',tr('close'));ok.type='button';ok.addEventListener('click',function(){drop(iosEl);iosEl=null});
    var bt=el('span','ntaskbt');bt.append(ok);iosEl.append(el('i','ntbell'),tx,bt);document.body.append(iosEl)}
  function done(on){if(!on){if(msg){var f=card('ntdone nterrcard',msg);f.setAttribute('role','alert');f.append(el('i','ntbell'),el('span',null,msg));var fx=el('button','ntx');fx.type='button';fx.setAttribute('aria-label',tr('close'));fx.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';fx.addEventListener('click',function(){drop(f)});f.append(fx);document.body.append(f);setTimeout(function(){drop(f)},15000)}return}var d=card('ntdone',ta('askDone'));d.setAttribute('role','status');d.append(el('i','ntbell'),el('span',null,ta('askDone')));document.body.append(d);setTimeout(function(){drop(d)},6000)}

  // ---------- Subscribe button (28 Dec 2026, owner's request) ----------
  // A clear "Subscribe" button in the header (beside the light/dark switch) on every page, once browser push is ready.
  // Pressed: the browser asks for permission and the visitor gets a notification for every new story. Already
  // subscribed or blocked: it opens the bell panel (turn off / explanation); an iPhone outside the Home Screen app: the steps box.
  var sb=null;
  function subBtn(){var host=$('hctl');if(!host)return;if(!SUB_UI){if(sb){sb.remove();sb=null}return}var cfg=pushCfg();
    var show=!!cfg&&((ios()&&!standalone())||supported());
    if(!show){if(sb){sb.remove();sb=null}return}
    if(!sb){sb=el('button','ntsub');sb.type='button';sb.id='subBtn';
      sb.addEventListener('click',function(e){e.stopPropagation();
        if(S.push&&Notification.permission==='granted'){open(panel.hidden);return}
        if(iosTab()){iosSheet();return}
        if(!supported()||Notification.permission==='denied'){open(panel.hidden);return}
        drop(askEl);enable(done)});
      var t=$('themeBtn');if(t&&t.parentNode===host)host.insertBefore(sb,t);else host.prepend(sb)}
    var on=!!S.push&&supported()&&Notification.permission==='granted';
    sb.classList.toggle('on',on);sb.disabled=busy;sb.setAttribute('aria-pressed',String(on));
    sb.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+(on?'<path d="M5 12.5l4.2 4.2L19 7"/>':'<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10.3 20a1.9 1.9 0 0 0 3.4 0"/>')+'</svg>';
    sb.append(el('span',null,busy?tr('busy'):on?tr('subOn'):tr('sub')));sb.title=on?tr('subOn'):ta('askTitle')}

  // a visitor who already subscribed: keep the service worker registered (no prompt is shown)
  if(S.push&&supported()&&Notification.permission==='granted'){try{navigator.serviceWorker.register('sw.js',{scope:'./'}).catch(function(){})}catch(e){}}
  if(supported()&&S.push&&Notification.permission!=='granted'){S.push=false;save()}

  // language change: re-label
  new MutationObserver(function(){badge();subBtn();if(!panel.hidden)draw()}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  badge();
  // the bell's list is asked for once the page has finished loading (22 Dec 2026), so on a phone it does not compete
  // with the news and the photos of the first view
  function start(){refresh(true).then(function(){subBtn();if(canAsk())setTimeout(ask,ASK_DELAY)})}
  // (24 Dec 2026) and, for a reader in another language, only once the stories are shown in that language (html.wt-wait gone)
  function later(){if(/(^| )wt-wait( |$)/.test(document.documentElement.className))return setTimeout(later,400);setTimeout(start,0)}
  if(document.readyState==='complete')later();else window.addEventListener('load',later,{once:true});
  setInterval(function(){if(document.visibilityState==='visible')refresh(false)},POLL_MS);
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible'&&FEED&&Date.now()-ms(FEED.generatedAt||0)>POLL_MS)refresh(false)});
  window.WT_NOTIFY={refresh:refresh,items:function(){return ITEMS},open:open,ask:ask};
})();
