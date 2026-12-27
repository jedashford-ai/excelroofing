export function contactValue(value) {
  if (!value || value.length > 160) return null;
  const email = value.toLowerCase();
  if (/^[^\s@<>(),;:]+@(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,63}$/.test(email)
    && !email.includes('..') && !email.startsWith('.') && !email.includes('.@')) {
    return { type: 'email', key: email };
  }
  if (!/^\+?[\d ().-]+$/.test(value)) return null;
  const number = value.replace(/[ ().-]/g,'').replace(/^00/,'+').replace(/^\+440?/, '0');
  if (!/^\+?\d{7,15}$/.test(number) || /^(?:\+|0)?(\d)\1+$/.test(number)) return null;
  if (number.startsWith('0') && !/^0[1-9]\d{8,9}$/.test(number)) return null;
  return { type: 'phone', key: number };
}
