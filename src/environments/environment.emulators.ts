// npm run start:emulators — talks to the Firebase Emulator Suite (Auth :9099, Firestore :8080).
// "demo-" project ids never touch a real Firebase project.
export const environment = {
  production: false,
  useEmulators: true,
  demo: false,
  firebase: {
    apiKey: 'demo-key',
    authDomain: 'demo-spray-hisab.firebaseapp.com',
    projectId: 'demo-spray-hisab',
    appId: 'demo-app',
    messagingSenderId: '0',
  },
  emailDomain: 'sprayhisab.app',
};
