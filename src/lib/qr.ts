import QRCode from 'qrcode';

const RE = /\{\{\s*([\w.-]+)\s*\}\}/g;
const PLACEHOLDER = /\{\{\s*verifyQr\s*\}\}/;

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Public verification link for a certificate record (its Drive file id). */
export const verifyUrl = (fileId: string) => `${location.origin}/verify/${fileId}`;

/** Inline SVG QR code for the verification link. */
export const verifyQrSvg = (url: string) =>
	QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });

/**
 * Fills a certificate template. `{{verifyQr}}` gets the QR SVG; if the template has no
 * such placeholder, a QR is added in the bottom-right corner of the certificate.
 */
export function fillCertificate(html: string, data: Record<string, string>, qrSvg?: string): string {
	const filled = html.replace(RE, (_, p: string) => (p === 'verifyQr' ? (qrSvg ?? '') : esc(data[p] ?? '')));
	if (!qrSvg || PLACEHOLDER.test(html)) return filled;
	const block = `<div style="position:absolute;right:36px;bottom:36px;width:92px;background:#fff;padding:4px;line-height:0">${qrSvg}</div>`;
	return /<\/body>/i.test(filled) ? filled.replace(/<\/body>/i, block + '</body>') : filled + block;
}
