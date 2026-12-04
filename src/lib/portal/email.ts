import 'server-only'
import { Resend } from 'resend'
import { escapeHtml } from '@/lib/email'
import { siteUrl } from './site'

/**
 * Emails the portal sends: sign-in links and short notices. They follow the
 * same rules as the consult email (src/lib/email.ts): table layout, inline
 * styles, a bgcolor on every cell, dark only, palette written out as hex.
 *
 * Health-data rule: a portal email NEVER contains a health value, a lab
 * result, a check-in answer or a coach's words. It says that something is
 * waiting and links to the portal, where the person signs in to read it.
 */

const ASSETS = 'https://blacklinemethod.com'
const FROM = 'Blackline Method <hello@blacklinemethod.com>'

const C = { black: '#080808', hairline: '#262624', offwhite: '#F2F1EC', tan: '#D0AE82', label: '#8C8A84', body: '#B9B8B2' }
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"
const SERIF = "Georgia, 'Times New Roman', Times, serif"

const label = (text: string, color = C.label) =>
  `<span style="font-family:${SANS};font-size:11px;line-height:16px;font-weight:600;letter-spacing:2.2px;text-transform:uppercase;color:${color};">${text}</span>`

export interface PortalEmail {
  /** small tan label, top right */
  tag: string
  heading: string
  /** plain sentences; escaped here */
  lines: string[]
  cta: { label: string; url: string }
  /** a quiet line under the button */
  note?: string
}

export function portalEmail({ tag, heading, lines, cta, note }: PortalEmail) {
  const h = escapeHtml(heading)
  const url = escapeHtml(cta.url)
  const paragraphs = lines
    .map((line) => `<p style="margin:0 0 14px 0;font-family:${SANS};font-size:15px;line-height:25px;color:${C.body};">${escapeHtml(line)}</p>`)
    .join('')

  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${h}</title>
<style>
  :root { color-scheme: dark; supported-color-schemes: dark; }
  body { margin: 0; padding: 0; }
  a { text-decoration: none; }
  img { border: 0; outline: none; text-decoration: none; }
  @media (max-width: 620px) {
    .bl-pad { padding-left: 24px !important; padding-right: 24px !important; }
    .bl-head { font-size: 21px !important; line-height: 29px !important; }
  }
  [data-ogsc] .bl-ink, [data-ogsb] .bl-ink { background-color: ${C.black} !important; }
  u + .body .bl-ink { background-color: ${C.black} !important; }
</style>
</head>
<body class="body" bgcolor="${C.black}" style="margin:0;padding:0;background-color:${C.black};-webkit-text-size-adjust:100%;">
<table role="presentation" class="bl-ink" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.black}" style="background-color:${C.black};">
  <tr>
    <td class="bl-ink" align="center" bgcolor="${C.black}" style="padding:24px 12px 40px 12px;background-color:${C.black};">
      <table role="presentation" class="bl-ink" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.black}" style="max-width:600px;background-color:${C.black};border:1px solid ${C.hairline};">
        <tr>
          <td class="bl-ink bl-pad" bgcolor="${C.black}" style="padding:30px 40px 6px 40px;background-color:${C.black};">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td bgcolor="${C.black}" valign="middle" style="background-color:${C.black};">
                  <img src="${ASSETS}/email/wordmark.png" width="143" height="28" alt="BLACKLINE" style="display:block;width:143px;height:28px;border:0;font-family:${SERIF};font-size:15px;letter-spacing:6px;color:${C.offwhite};">
                </td>
                <td bgcolor="${C.black}" align="right" valign="middle" style="background-color:${C.black};">${label(escapeHtml(tag), C.tan)}</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td class="bl-ink" bgcolor="${C.black}" style="padding:0;background-color:${C.black};font-size:0;line-height:0;">
            <img src="${ASSETS}/email/gene.png" width="598" height="130" alt="" style="display:block;width:100%;max-width:598px;height:auto;border:0;">
          </td>
        </tr>
        <tr>
          <td class="bl-ink bl-pad" bgcolor="${C.black}" style="padding:10px 40px 8px 40px;background-color:${C.black};">
            <h1 class="bl-head" style="margin:0 0 18px 0;font-family:${SERIF};font-weight:400;font-size:24px;line-height:32px;letter-spacing:2px;text-transform:uppercase;color:${C.offwhite};">${h}</h1>
            ${paragraphs}
          </td>
        </tr>
        <tr>
          <td class="bl-ink bl-pad" bgcolor="${C.black}" style="padding:10px 40px 36px 40px;background-color:${C.black};">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td bgcolor="${C.offwhite}" align="center" style="background-color:${C.offwhite};">
                  <a href="${url}" style="display:inline-block;padding:15px 28px;font-family:${SANS};font-size:11px;line-height:16px;font-weight:700;letter-spacing:2.2px;text-transform:uppercase;color:${C.black};text-decoration:none;">${escapeHtml(cta.label)}</a>
                </td>
              </tr>
            </table>
            ${note ? `<p style="margin:16px 0 0 0;font-family:${SANS};font-size:13px;line-height:20px;color:${C.label};">${escapeHtml(note)}</p>` : ''}
          </td>
        </tr>
        <tr>
          <td class="bl-ink bl-pad" bgcolor="${C.black}" style="padding:22px 40px 26px 40px;border-top:1px solid ${C.hairline};background-color:${C.black};">
            <p style="margin:0 0 6px 0;">${label('Blackline &nbsp;&middot;&nbsp; Dallas, Texas', C.body)}</p>
            <p style="margin:0;font-family:${SANS};font-size:12px;line-height:18px;color:${C.label};">This message was sent from the Blackline client portal.</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`

  const text = ['BLACKLINE', tag, '', heading, '', ...lines, '', `${cta.label}: ${cta.url}`, ...(note ? ['', note] : []), '', '--', 'Blackline · Dallas, Texas'].join('\n')
  return { html, text }
}

function resendClient() {
  const key = process.env.RESEND_API_KEY
  if (!key || key.includes('placeholder')) return null
  return new Resend(key)
}

/**
 * Sends one portal email. Returns false when it could not be sent. Outside
 * production, with no Resend key, the link is written to the server log so
 * the flows can be tested locally without sending mail.
 */
export async function sendPortalEmail(to: string, subject: string, message: PortalEmail) {
  const resend = resendClient()
  const { html, text } = portalEmail(message)
  if (!resend) {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`\n[portal email, not sent: no Resend key]\n  to: ${to}\n  subject: ${subject}\n  link: ${message.cta.url}\n`)
      return true
    }
    console.error('[portal email] RESEND_API_KEY is not set; email not sent.')
    return false
  }
  try {
    const { error } = await resend.emails.send({ from: FROM, to: [to], subject, html, text })
    if (error) console.error('[portal email] send failed:', error.name)
    return !error
  } catch {
    console.error('[portal email] send failed.')
    return false
  }
}

/** The address a link in a portal email points at. Token hash, never a raw confirmation URL. */
export function confirmUrl(tokenHash: string, type: 'invite' | 'recovery' | 'magiclink') {
  return `${siteUrl()}/portal/auth/confirm?token_hash=${encodeURIComponent(tokenHash)}&type=${type}`
}

export const emails = {
  invite: (name: string, url: string): [string, PortalEmail] => [
    'Your Blackline portal is ready',
    {
      tag: 'Client portal',
      heading: `${name}, your portal is ready.`,
      lines: [
        'Your coach has opened a private portal for you. It holds your plan, your labs, your weekly check-in and your billing in one place.',
        'Use the button below to set your password and sign in.',
      ],
      cta: { label: 'Set up your portal', url },
      note: 'This link works once. If it has expired, choose "Set or reset your password" on the sign-in page to get a new one.',
    },
  ],
  adminInvite: (url: string): [string, PortalEmail] => [
    'Set up your Blackline portal access',
    {
      tag: 'Portal access',
      heading: 'Set up your access.',
      lines: ['Use the button below to choose a password and sign in to the Blackline portal.'],
      cta: { label: 'Choose a password', url },
      note: 'This link works once. If it has expired, request a new one from the sign-in page.',
    },
  ],
  recovery: (url: string): [string, PortalEmail] => [
    'Your Blackline sign-in link',
    {
      tag: 'Sign-in link',
      heading: 'Choose a new password.',
      lines: ['Someone asked for a link to set a password for this email address. If that was you, use the button below.', 'If it was not you, ignore this message. Nothing has changed.'],
      cta: { label: 'Set your password', url },
      note: 'This link works once and expires soon.',
    },
  ],
  coachReplied: (name: string): [string, PortalEmail] => [
    'Your coach replied to your check-in',
    {
      tag: 'Check-in',
      heading: 'Your coach replied.',
      lines: [`${name}, your coach has replied to your check-in. Sign in to read it.`],
      cta: { label: 'Open the portal', url: `${siteUrl()}/portal/checkin` },
    },
  ],
  checkinSubmitted: (clientName: string, clientId: string): [string, PortalEmail] => [
    'A check-in is waiting for review',
    {
      tag: 'Check-in',
      heading: 'A check-in is waiting.',
      lines: [`${clientName} submitted a weekly check-in. Sign in to review it.`],
      cta: { label: 'Review check-in', url: `${siteUrl()}/portal/admin/clients/${clientId}/checkins` },
    },
  ],
  labsPosted: (name: string): [string, PortalEmail] => [
    'New lab results are in your portal',
    {
      tag: 'Labs',
      heading: 'New results are posted.',
      lines: [`${name}, your coach has added lab results to your portal. Sign in to see them.`],
      cta: { label: 'Open the portal', url: `${siteUrl()}/portal/labs` },
    },
  ],
  paymentRequested: (name: string): [string, PortalEmail] => [
    'A payment is waiting in your portal',
    {
      tag: 'Billing',
      heading: 'A payment is waiting.',
      lines: [`${name}, there is a payment waiting for you in the portal. Sign in to review and pay it.`],
      cta: { label: 'Open billing', url: `${siteUrl()}/portal/billing` },
    },
  ],
}
