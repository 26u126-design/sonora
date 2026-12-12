import CryptoJS from 'crypto-js';

const DES_KEY = CryptoJS.enc.Utf8.parse('38346591');

/**
 * Decrypts JioSaavn's encrypted_media_url into a playable MP4/AAC stream URL.
 * Pure JS via crypto-js so it works reliably on modern Node (OpenSSL 3+).
 */
export function decryptSaavnUrl(encryptedUrl, quality = '320') {
  if (!encryptedUrl) return null;
  try {
    const decrypted = CryptoJS.DES.decrypt(
      { ciphertext: CryptoJS.enc.Base64.parse(encryptedUrl.trim()) },
      DES_KEY,
      { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.Pkcs7 }
    );
    let url = decrypted.toString(CryptoJS.enc.Utf8);
    if (!url) return null;

    // Normalize bitrate suffix
    const targetBitrate = ['320', '160', '96'].includes(String(quality)) ? quality : '320';
    url = url.replace(/_(96|160|320)\.mp4/i, `_${targetBitrate}.mp4`);
    // Prefer HTTPS
    if (url.startsWith('http://')) {
      url = 'https://' + url.slice(7);
    }
    return url;
  } catch {
    return null;
  }
}

export function upgradeSaavnImage(url, size = 500) {
  if (!url) return '';
  return url
    .replace('http://', 'https://')
    .replace(/-\d+x\d+\.(jpg|jpeg|png|webp)/i, `-${size}x${size}.$1`)
    .replace(/_(50x50|150x150)\.(jpg|jpeg|png|webp)/i, `_${size}x${size}.$2`);
}

export function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}
