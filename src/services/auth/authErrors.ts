/** Turn raw Firebase auth errors into friendly, plain-language messages. */
export const friendlyAuthError = (err: any): string => {
  const code: string = err?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'That email already has an account. Try logging in instead. 🙂';
    case 'auth/invalid-email':
      return 'Hmm, that email doesn\'t look right. Please check it.';
    case 'auth/weak-password':
      return 'Please pick a password with at least 6 characters.';
    case 'auth/missing-password':
      return 'Please enter a password.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Wrong login or password. Check the spelling and try again.';
    case 'auth/child-login-reset':
      return 'A child’s password can’t be emailed. Ask the grown-up who made your login to help. 🙂';
    case 'auth/too-many-requests':
      return 'Too many tries — please wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'Network problem. Please check your internet and try again.';
    case 'auth/operation-not-allowed':
      return 'Email sign-up isn\'t turned on yet for this app. Ask the person who set up the app for help.';
    default:
      return 'We could not sign in. Please try again with your grown-up.';
  }
};
