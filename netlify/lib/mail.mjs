import { roofingPages } from '../../src/data/roofing-pages.mjs';

const inbox = 'contact@excelroofingltd.com';
const from = 'Excel Roofing Ltd <enquiries@mail.excelroofingltd.com>';
const website = 'https://excelroofingltd.com';
const whatsapp = 'https://wa.me/447973673255';
const escape = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

function layout(title, body) {
  return `<!doctype html><html lang="en"><body style="margin:0;background:#eff6fb">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:22px 10px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:white;border-top:5px solid #8ed6ff;border-radius:10px">
  <tr><td style="padding:24px;font:16px/1.55 Arial,sans-serif;color:#10264d;overflow-wrap:anywhere">
  <img src="${website}/images/email-logo.png" width="135" alt="Excel Roofing Ltd">
  <h1 style="font-size:25px;line-height:1.2;margin:22px 0 18px">${title}</h1>
  ${body}
  </td></tr><tr><td style="padding:18px 24px;background:#10264d;color:white;font:14px/1.55 Arial,sans-serif">Excel Roofing Ltd &middot; Flat roofing specialists since 1989<br>
  <a href="${website}" style="color:#a7e0ff">excelroofingltd.com</a></td></tr></table></td></tr></table></body></html>`;
}

export function notification({ name, contact, message, page, email }) {
  const source = website + (Object.hasOwn(roofingPages, page) ? page : '/');
  return {
    from, to: [inbox], ...(email && { reply_to: contact }),
    subject: 'New roofing enquiry from the Excel Roofing website',
    text: [name, contact, '', message, '', source].join('\n'),
    html: layout('New roofing enquiry', `<p><strong>${escape(name)}</strong><br>${escape(contact)}</p>
      <p style="padding:16px;background:#eff6fb;white-space:pre-wrap">${escape(message)}</p>
      <p>${email ? 'Reply to this email to contact the customer.' : 'The customer provided a phone number only.'}</p>
      <a style="color:#185074" href="${source}">${source}</a>`)
  };
}

export function confirmation({ name, contact }) {
  // Never forward user-provided messages or links to an unverified address.
  const first = name.trim().split(/\s+/)[0];
  const hello = /^[\p{L}’'-]{1,24}$/u.test(first) ? 'Hi ' + first + ',' : 'Hello,';
  const thanks = 'Thanks for getting in touch with Excel Roofing. I’ve received your enquiry and will get back to you as soon as I can.';
  const photos = 'If you have photos of the roof, you can reply to this email or send them on WhatsApp. Please only take photos from somewhere safe.';
  const call = 'If your roof is leaking, you can call me on 07973 673255.';
  return {
    from, to: [contact], reply_to: inbox, subject: 'We’ve received your enquiry | Excel Roofing Ltd',
    text: [hello, thanks, photos, whatsapp, call, 'Kind regards,\nStuart\nExcel Roofing Ltd'].join('\n\n'),
    html: layout('Thanks for your enquiry', `<p>${hello}</p><p>${thanks}</p><p>${photos}</p>
      <a href="${whatsapp}" style="display:inline-block;background:#10264d;color:white;text-decoration:none;padding:12px 17px;border-radius:7px;font-weight:bold">Send photos on WhatsApp</a>
      <p>If your roof is leaking, you can call me on <a href="tel:+447973673255" style="color:#185074;font-weight:bold">07973 673255</a>.</p>
      <p style="margin-bottom:0">Kind regards,<br><strong>Stuart</strong></p>`)
  };
}

export async function sendMail(mail, key) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST', signal: AbortSignal.timeout(6000), body: JSON.stringify(mail),
    headers: {
      Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
      'Content-Type': 'application/json', 'Idempotency-Key': key
    }
  });
  if (!response.ok || !(await response.json()).id) throw new Error('Mail request failed ' + response.status);
}
