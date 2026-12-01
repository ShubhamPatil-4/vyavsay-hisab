// DEMO MODE (npm run demo): no Firebase at all. Fixed login admin / admin123,
// sample Marathi data kept in this browser's localStorage. For looking at the screens only.
export const environment = {
  production: false,
  useEmulators: false,
  demo: true,
  firebase: {
    apiKey: 'demo-key',
    authDomain: 'demo-spray-hisab.firebaseapp.com',
    projectId: 'demo-spray-hisab',
    appId: 'demo-app',
    messagingSenderId: '0',
  },
  emailDomain: 'sprayhisab.app',
};
