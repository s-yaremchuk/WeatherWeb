const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 12 bytes is standard for GCM

function getEncryptionKey() {
    const keyHex = process.env.ENCRYPTION_KEY;
    if (!keyHex) {
        throw new Error('ENCRYPTION_KEY environment variable is not defined.');
    }
    return Buffer.from(keyHex, 'hex');
}

/**
 * Encrypts an object or string
 * @param {Object|string} data 
 * @returns {string} iv:encryptedText:tag
 */
function encrypt(data) {
    const text = typeof data === 'object' ? JSON.stringify(data) : data;
    const iv = crypto.randomBytes(IV_LENGTH);
    const key = getEncryptionKey();
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const tag = cipher.getAuthTag().toString('hex');
    
    return `${iv.toString('hex')}:${encrypted}:${tag}`;
}

/**
 * Decrypts a string formatted as iv:encryptedText:tag
 * @param {string} encryptedString 
 * @returns {Object|string} decrypted object or string
 */
function decrypt(encryptedString) {
    if (!encryptedString || !encryptedString.includes(':')) {
        return null;
    }
    
    const [ivHex, encryptedHex, tagHex] = encryptedString.split(':');
    if (!ivHex || !encryptedHex || !tagHex) {
        return null;
    }
    
    const iv = Buffer.from(ivHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    
    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    try {
        return JSON.parse(decrypted);
    } catch (e) {
        return decrypted;
    }
}

module.exports = { encrypt, decrypt };
