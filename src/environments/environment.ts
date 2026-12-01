// Production config — paste the values from Firebase console →
// Project settings → General → Your apps → Web app → "SDK setup and configuration" (Config).
// These web config values are not secrets (they identify the project); security comes from firestore.rules.
export const environment = {
  production: true,
  useEmulators: false,
  demo: false,
  firebase: {
    apiKey: 'AIzaSyBg0uTWF9rmMuLk5jEGmt_XrIvdpJdK2Vs',
    authDomain: 'patil-farm-f7bfa.firebaseapp.com',
    projectId: 'patil-farm-f7bfa',
    appId: '1:152537997997:web:267cff59b67b063634dc24',
    messagingSenderId: '152537997997',
  },
  emailDomain: 'sprayhisab.app',
};
