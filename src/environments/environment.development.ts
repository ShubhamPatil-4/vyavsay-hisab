// npm start (default local run) = DEMO MODE: no Firebase, no Java needed.
// Fixed login admin / admin123, sample Marathi data kept in this browser's localStorage.
// For the real local database use `npm run start:emulators` (environment.emulators.ts).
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
