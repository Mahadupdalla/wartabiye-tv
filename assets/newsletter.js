/*! © 2026 Wartabiye TV. All Rights Reserved. This code, design, text and branding are the property of Wartabiye TV; copying, reuse or redistribution without written permission is prohibited. */
/* Wartabiye TV daily news email: the signup box above the footer of every page ("Geli email-kaaga si aad wararka u hesho").
   The address goes ONLY to the Wartabiye TV newsletter service (workers/newsletter, a Cloudflare Worker), whose address is
   in this script's data-endpoint (filled in by .github/workflows/newsletter-deploy.yml once email sending works; empty =
   no box). The reader then gets one email to confirm; nothing is sent before they confirm. Nothing is stored in the browser. */
(function(){
  'use strict';
  var me=document.currentScript,API=me&&me.getAttribute('data-endpoint');
  if(!API||!/^https:\/\//.test(API)||!document.querySelector('footer'))return;
  var T={
    so:{title:'Wararka maanta email-kaaga',text:'Geli email-kaaga si aad wararka u hesho. Subax kasta 5-ta war ee ugu muhiimsan.',ph:'Email-kaaga',btn:'Isdiiwaangeli',busy:'Waa la dirayaa…',ok:'Fadlan fur email-kaaga oo riix link-ga xaqiijinta. (Eeg sidoo kale Spam.)',bad:'Fadlan geli email sax ah.',err:'Ma suurtagelin. Fadlan mar kale isku day.',slow:'Fadlan isku day mar dambe.',note:'Email-kaaga cid kale lalama wadaago. Waad ka bixi kartaa goor kasta.'},
    en:{title:'Today’s news in your inbox',text:'Enter your email to get the news. Every morning, the 5 most important stories.',ph:'Your email',btn:'Sign up',busy:'Sending…',ok:'Please open your email and click the confirmation link. (Check your Spam folder too.)',bad:'Please enter a valid email address.',err:'That did not work. Please try again.',slow:'Please try again later.',note:'Your email is never shared. You can unsubscribe at any time.'},
    ar:{title:'أخبار اليوم في بريدك',text:'أدخل بريدك الإلكتروني لتصلك الأخبار. كل صباح، أهم 5 أخبار.',ph:'بريدك الإلكتروني',btn:'اشترك',busy:'جارٍ الإرسال…',ok:'يرجى فتح بريدك الإلكتروني والضغط على رابط التأكيد. (تحقق أيضًا من مجلد الرسائل غير المرغوب فيها.)',bad:'يرجى إدخال بريد إلكتروني صحيح.',err:'لم ينجح ذلك. يرجى المحاولة مرة أخرى.',slow:'يرجى المحاولة لاحقًا.',note:'لا نشارك بريدك مع أي جهة. يمكنك إلغاء الاشتراك في أي وقت.'},
    fr:{title:'L’actualité du jour dans votre boîte mail',text:'Entrez votre e-mail pour recevoir les infos. Chaque matin, les 5 informations les plus importantes.',ph:'Votre e-mail',btn:'S’inscrire',busy:'Envoi…',ok:'Ouvrez votre messagerie et cliquez sur le lien de confirmation. (Vérifiez aussi les spams.)',bad:'Veuillez saisir une adresse e-mail valide.',err:'Cela n’a pas fonctionné. Veuillez réessayer.',slow:'Veuillez réessayer plus tard.',note:'Votre e-mail n’est jamais partagé. Désinscription possible à tout moment.'},
    nl:{title:'Het nieuws van vandaag in je inbox',text:'Vul je e-mailadres in om het nieuws te ontvangen. Elke ochtend de 5 belangrijkste berichten.',ph:'Je e-mailadres',btn:'Aanmelden',busy:'Bezig…',ok:'Open je e-mail en klik op de bevestigingslink. (Kijk ook in je spammap.)',bad:'Vul een geldig e-mailadres in.',err:'Dat is niet gelukt. Probeer het opnieuw.',slow:'Probeer het later opnieuw.',note:'Je e-mailadres wordt nooit gedeeld. Je kunt je altijd afmelden.'},
    it:{title:'Le notizie di oggi nella tua e-mail',text:'Inserisci la tua e-mail per ricevere le notizie. Ogni mattina, le 5 notizie più importanti.',ph:'La tua e-mail',btn:'Iscriviti',busy:'Invio…',ok:'Apri la tua e-mail e clicca sul link di conferma. (Controlla anche lo spam.)',bad:'Inserisci un indirizzo e-mail valido.',err:'Non è andata a buon fine. Riprova.',slow:'Riprova più tardi.',note:'La tua e-mail non viene mai condivisa. Puoi annullare l’iscrizione in qualsiasi momento.'},
    de:{title:'Die Nachrichten des Tages per E-Mail',text:'Geben Sie Ihre E-Mail-Adresse ein, um die Nachrichten zu erhalten. Jeden Morgen die 5 wichtigsten Meldungen.',ph:'Ihre E-Mail-Adresse',btn:'Anmelden',busy:'Wird gesendet…',ok:'Bitte öffnen Sie Ihre E-Mails und klicken Sie auf den Bestätigungslink. (Prüfen Sie auch den Spam-Ordner.)',bad:'Bitte geben Sie eine gültige E-Mail-Adresse ein.',err:'Das hat nicht geklappt. Bitte versuchen Sie es erneut.',slow:'Bitte versuchen Sie es später erneut.',note:'Ihre E-Mail-Adresse wird nie weitergegeben. Sie können sich jederzeit abmelden.'},
    tr:{title:'Günün haberleri e-postanızda',text:'Haberleri almak için e-posta adresinizi girin. Her sabah en önemli 5 haber.',ph:'E-posta adresiniz',btn:'Kaydol',busy:'Gönderiliyor…',ok:'Lütfen e-postanızı açıp onay bağlantısına tıklayın. (Spam klasörünü de kontrol edin.)',bad:'Lütfen geçerli bir e-posta adresi girin.',err:'Olmadı. Lütfen tekrar deneyin.',slow:'Lütfen daha sonra tekrar deneyin.',note:'E-postanız kimseyle paylaşılmaz. İstediğiniz zaman abonelikten çıkabilirsiniz.'},
    es:{title:'Las noticias de hoy en tu correo',text:'Escribe tu correo para recibir las noticias. Cada mañana, las 5 noticias más importantes.',ph:'Tu correo electrónico',btn:'Suscribirme',busy:'Enviando…',ok:'Abre tu correo y pulsa el enlace de confirmación. (Revisa también la carpeta de spam.)',bad:'Escribe una dirección de correo válida.',err:'No ha funcionado. Inténtalo de nuevo.',slow:'Inténtalo más tarde.',note:'Tu correo nunca se comparte. Puedes darte de baja cuando quieras.'}
  };
  function L(){var l=(document.documentElement.lang||'so').slice(0,2);return T[l]?l:'en'}
  var box=document.createElement('section');
  box.className='nlbox';box.id='email-wararka';
  box.innerHTML='<div class="wrap"><div class="nlin">'+
    '<div class="nlic" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="m3.5 6.5 8.5 7 8.5-7"/></svg></div>'+
    '<div class="nltx"><h2 class="nlt"></h2><p class="nlp"></p></div>'+
    '<form class="nlf" novalidate><label class="nlsr" for="nl-email"></label>'+
    '<input id="nl-email" type="email" name="email" autocomplete="email" inputmode="email" required maxlength="254">'+
    '<input class="nlhp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">'+
    '<button type="submit"></button>'+
    '<p class="nlmsg" role="status" aria-live="polite"></p><p class="nlnote"></p></form>'+
  '</div></div>';
  var q=function(s){return box.querySelector(s)},form=q('.nlf'),inp=q('#nl-email'),btn=q('button'),msg=q('.nlmsg'),state='';
  function paint(){
    var t=T[L()];
    q('.nlt').textContent=t.title;q('.nlp').textContent=t.text;q('.nlsr').textContent=t.ph;q('.nlnote').textContent=t.note;
    inp.placeholder=t.ph;btn.textContent=state==='busy'?t.busy:t.btn;
    msg.textContent=state&&state!=='busy'?t[state]:'';msg.className='nlmsg'+(state==='ok'?' ok':state&&state!=='busy'?' bad':'');
  }
  function set(s){state=s;btn.disabled=s==='busy';paint()}
  form.addEventListener('submit',function(e){
    e.preventDefault();
    var v=(inp.value||'').trim();
    if(!/^[^\s@<>]+@[^\s@<>]+\.[A-Za-z]{2,}$/.test(v)||v.length>254){set('bad');inp.focus();return}
    set('busy');
    fetch(API.replace(/\/$/,'')+'/v1/subscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:v,lang:L(),website:q('.nlhp').value})})
      .then(function(r){return r.json().catch(function(){return {}}).then(function(j){
        if(r.ok&&j.ok){set('ok');inp.value='';return}
        set(j.error==='email'?'bad':(r.status===429||j.error==='busy')?'slow':'err');
      })},function(){set('err')});
  });
  paint();
  var f=document.querySelector('footer');f.parentNode.insertBefore(box,f);
  // the site can switch language without a reload
  try{new MutationObserver(paint).observe(document.documentElement,{attributes:true,attributeFilter:['lang']})}catch(e){}
})();
