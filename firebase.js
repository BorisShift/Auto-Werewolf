/* ============================================================
   Configuración de Firebase (Realtime Database, Auth anónimo y App Check).
   ============================================================ */
import {initializeApp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {getDatabase,ref,set,get,update,onValue,onDisconnect,runTransaction} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";
import {getAuth,signInAnonymously,setPersistence,browserSessionPersistence} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {initializeAppCheck,ReCaptchaEnterpriseProvider} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-check.js";

const fbApp=initializeApp({
  apiKey:"AIzaSyDwKIjMLTvIJKpgyTOdXvrWIE4Ixh-HbR4",authDomain:"werewolf-79fe9.firebaseapp.com",
  databaseURL:"https://werewolf-79fe9-default-rtdb.firebaseio.com",projectId:"werewolf-79fe9",
  storageBucket:"werewolf-79fe9.firebasestorage.app",messagingSenderId:"592082394436",appId:"1:592082394436:web:315c70746291582fa88b11"
});

/* Firebase App Check: certifica que las peticiones vienen de esta app y no de un script que copió la clave pública.
   En localhost queda apagado salvo con ?appcheck (que imprime un debug token en consola). */
export const APPCHECK_SITE_KEY='6Lc9lzguAAAAAL05n82lafqiaJPmHKar2eNP1hVm';
const LOCAL=/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
if(APPCHECK_SITE_KEY&&(!LOCAL||/[?&]appcheck(=|&|$)/.test(location.search))){
  if(LOCAL)self.FIREBASE_APPCHECK_DEBUG_TOKEN=true;
  try{initializeAppCheck(fbApp,{provider:new ReCaptchaEnterpriseProvider(APPCHECK_SITE_KEY),isTokenAutoRefreshEnabled:true})}catch(e){console.warn('App Check',e)}
}

export const db=getDatabase(fbApp);
export const auth=getAuth(fbApp);
export {ref,set,get,update,onValue,onDisconnect,runTransaction,signInAnonymously,setPersistence,browserSessionPersistence};
