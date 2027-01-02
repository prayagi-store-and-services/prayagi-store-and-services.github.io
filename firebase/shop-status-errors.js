/* Status save fail hone par kaunsa step toota — saaf shabdon me.
   (Owner report 29 Dec: "स्टेटस सेव नहीं हुआ" se pata nahi chalta tha kya hua.) */
export function statusErrorText(err) {
  const code = String((err && err.code) || '');
  const msg = String((err && err.message) || '');
  if (msg === 'Staff sign-in required') {
    return 'स्टाफ साइन-इन नहीं है — OTP से दोबारा साइन इन करें।';
  }
  if (msg === 'Staff OTP claim missing') {
    return 'OTP की अनुमति (claim) नहीं मिली — सर्वर पुराना है या यह नंबर स्टाफ सूची में नहीं है। दोबारा OTP माँगें।';
  }
  if (code === 'permission-denied' || code === 'firestore/permission-denied') {
    return 'Firestore ने अनुमति नहीं दी — नियम (rules) में स्टाफ OTP की अनुमति publish होना बाकी है।';
  }
  if (code === 'unavailable' || code === 'firestore/unavailable') {
    return 'नेटवर्क नहीं मिला — इंटरनेट जाँचकर दोबारा कोशिश करें।';
  }
  if (code === 'unauthenticated' || code === 'firestore/unauthenticated') {
    return 'सेशन समाप्त हो गया — दोबारा साइन इन करें।';
  }
  return 'स्टेटस सेव नहीं हुआ, दोबारा कोशिश करें।';
}
