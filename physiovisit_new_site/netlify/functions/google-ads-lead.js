'use strict';

/*
 * Webhook voor Google Ads-leadformulieren.
 * Endpoint: /api/google-ads-lead  (rewrite naar /.netlify/functions/google-ads-lead)
 *
 * - Accepteert HTTP POST met JSON van Google Ads.
 * - Controleert payload.google_key tegen env var GOOGLE_ADS_WEBHOOK_KEY (403 bij mismatch).
 * - Leest user_column_data, lead_id en is_test.
 * - Mailt alle ingevulde gegevens naar LEAD_NOTIFICATION_TO (default info.physiovisit@gmail.com)
 *   via Gmail SMTP. "[TEST]" in het onderwerp als is_test true is.
 * - Geeft HTTP 200 terug bij succes.
 *
 * Benodigde environment variables (in Netlify > Site settings > Environment variables):
 *   GOOGLE_ADS_WEBHOOK_KEY  - gedeelde sleutel, ook in te vullen in Google Ads
 *   GMAIL_USER              - info.physiovisit@gmail.com
 *   GMAIL_APP_PASSWORD      - Google app-wachtwoord (16 tekens, geen gewoon wachtwoord)
 *   LEAD_NOTIFICATION_TO    - (optioneel) ontvanger, default info.physiovisit@gmail.com
 */

const nodemailer = require('nodemailer');

const LEAD_TO = process.env.LEAD_NOTIFICATION_TO || 'info.physiovisit@gmail.com';

// Nettere Nederlandse labels voor de standaard Google Ads-kolommen (fallback als
// Google geen column_name meestuurt).
const COLUMN_LABELS = {
  FULL_NAME: 'Naam',
  FIRST_NAME: 'Voornaam',
  LAST_NAME: 'Achternaam',
  EMAIL: 'E-mail',
  PHONE_NUMBER: 'Telefoon',
  POSTAL_CODE: 'Postcode',
  CITY: 'Gemeente',
  REGION: 'Provincie',
  COUNTRY: 'Land',
  STREET_ADDRESS: 'Adres',
  COMPANY_NAME: 'Bedrijf',
  JOB_TITLE: 'Functie',
};

function labelFor(col) {
  if (col && col.column_name) return col.column_name;
  if (col && col.column_id && COLUMN_LABELS[col.column_id]) return COLUMN_LABELS[col.column_id];
  return (col && col.column_id) || 'Veld';
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function findEmail(columns) {
  const col = columns.find(
    (c) => c.column_id === 'EMAIL' || /e-?mail/i.test(c.column_name || '')
  );
  return col && col.string_value ? col.string_value : null;
}

exports.handler = async (event) => {
  // 1) Alleen POST toestaan.
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  // 2) JSON-body parsen.
  let payload;
  try {
    const raw = event.isBase64Encoded && event.body
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : (event.body || '');
    payload = JSON.parse(raw);
  } catch (e) {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  // 3) Gedeelde sleutel controleren.
  const expectedKey = process.env.GOOGLE_ADS_WEBHOOK_KEY;
  if (!expectedKey || payload.google_key !== expectedKey) {
    return { statusCode: 403, body: 'Forbidden' };
  }

  // 4) Gegevens uitlezen.
  const columns = Array.isArray(payload.user_column_data) ? payload.user_column_data : [];
  const isTest = payload.is_test === true || payload.is_test === 'true';
  const leadId = payload.lead_id || '(geen lead_id)';

  const fieldLines = columns.map(
    (c) => `${labelFor(c)}: ${c.string_value != null ? c.string_value : ''}`
  );

  const metaLines = [
    `Lead-ID: ${leadId}`,
    payload.campaign_id ? `Campagne-ID: ${payload.campaign_id}` : null,
    payload.adgroup_id ? `Advertentiegroep-ID: ${payload.adgroup_id}` : null,
    payload.form_id ? `Formulier-ID: ${payload.form_id}` : null,
    payload.gcl_id ? `GCLID: ${payload.gcl_id}` : null,
  ].filter(Boolean);

  const subject = `${isTest ? '[TEST] ' : ''}Nieuwe Google Ads lead — PhysioVisit`;

  const textBody = [
    isTest ? '*** DIT IS EEN TESTLEAD VAN GOOGLE ADS ***\n' : '',
    'Je hebt een nieuwe lead ontvangen via je Google Ads-leadformulier.',
    '',
    'Ingevulde gegevens:',
    fieldLines.length ? fieldLines.join('\n') : '(geen velden ontvangen)',
    '',
    '-----',
    metaLines.join('\n'),
  ].join('\n');

  const htmlRows = columns
    .map(
      (c) =>
        `<tr><td style="padding:4px 14px 4px 0;font-weight:bold;vertical-align:top;white-space:nowrap;">${escapeHtml(
          labelFor(c)
        )}</td><td style="padding:4px 0;">${escapeHtml(c.string_value)}</td></tr>`
    )
    .join('');

  const htmlBody = `
    <div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#2F2F2F;line-height:1.6;">
      ${isTest
        ? '<p style="background:#fff3cd;border:1px solid #ffe08a;padding:8px 12px;border-radius:6px;"><strong>Dit is een testlead van Google Ads.</strong></p>'
        : ''}
      <p>Je hebt een nieuwe lead ontvangen via je Google Ads-leadformulier.</p>
      <table style="border-collapse:collapse;">${htmlRows || '<tr><td>(geen velden ontvangen)</td></tr>'}</table>
      <hr style="border:none;border-top:1px solid #ddd;margin:16px 0;">
      <p style="font-size:12px;color:#777;">${metaLines.map(escapeHtml).join('<br>')}</p>
    </div>`;

  // 5) E-mail configuratie controleren.
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    console.error('Configuratiefout: GMAIL_USER of GMAIL_APP_PASSWORD ontbreekt in de environment.');
    return { statusCode: 500, body: 'Email not configured' };
  }

  // 6) E-mail versturen via Gmail SMTP.
  try {
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
    });

    await transporter.sendMail({
      from: `"PhysioVisit leads" <${process.env.GMAIL_USER}>`,
      to: LEAD_TO,
      replyTo: findEmail(columns) || undefined,
      subject,
      text: textBody,
      html: htmlBody,
    });
  } catch (err) {
    console.error('Lead-e-mail versturen mislukt:', err && err.message ? err.message : err);
    // 500 zodat Google Ads het opnieuw probeert en de fout zichtbaar is in de functielogs.
    return { statusCode: 500, body: 'Email sending failed' };
  }

  // 7) Ontvangst bevestigen aan Google Ads.
  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ received: true }),
  };
};
