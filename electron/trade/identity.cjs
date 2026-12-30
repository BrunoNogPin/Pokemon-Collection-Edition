// Quem é quem nas trocas: um par de chaves por launcher. O código de amigo sai delas, então ninguém se passa por outro.
const crypto = require('node:crypto');

const CODE = /^\d{12}$/;
const raw = key => key.export({ format: 'der', type: 'spki' }).toString('base64');
const publicKey = data => crypto.createPublicKey({ key: Buffer.from(data, 'base64'), format: 'der', type: 'spki' });
const privateKey = data => crypto.createPrivateKey({ key: Buffer.from(data, 'base64'), format: 'der', type: 'pkcs8' });

function createKeys() {
  const make = type => { const pair = crypto.generateKeyPairSync(type); return { open: raw(pair.publicKey), secret: pair.privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64') }; };
  return { sign: make('ed25519'), box: make('x25519') };
}
const card = keys => ({ s: keys.sign.open, b: keys.box.open });
/** Doze números tirados das duas chaves públicas. */
function codeOf({ s, b }) {
  const hash = crypto.createHash('sha256').update(`${s}|${b}`).digest();
  return (hash.readBigUInt64BE(0) % 1_000_000_000_000n).toString().padStart(12, '0');
}
const isCard = value => typeof value?.s === 'string' && typeof value?.b === 'string' && value.s.length < 100 && value.b.length < 100;
const shared = (keys, peer) => Buffer.from(crypto.hkdfSync('sha256', crypto.diffieHellman({ privateKey: privateKey(keys.box.secret), publicKey: publicKey(peer.b) }), '', 'trocas-1', 32));

/** Recado que só o destinatário lê, e que só o remetente poderia ter escrito. */
function seal(keys, peer, message) {
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', shared(keys, peer), nonce);
  const body = Buffer.concat([cipher.update(JSON.stringify(message), 'utf8'), cipher.final()]);
  return Buffer.from(JSON.stringify({ f: card(keys), n: nonce.toString('base64'), c: Buffer.concat([body, cipher.getAuthTag()]).toString('base64') }));
}
/** { from, message } ou null se não é para nós ou foi mexido. */
function open(keys, data) {
  try {
    const { f, n, c } = JSON.parse(data.toString('utf8'));
    if (!isCard(f)) return null;
    const body = Buffer.from(c, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', shared(keys, f), Buffer.from(n, 'base64'));
    decipher.setAuthTag(body.subarray(-16));
    const message = JSON.parse(Buffer.concat([decipher.update(body.subarray(0, -16)), decipher.final()]).toString('utf8'));
    return message && typeof message === 'object' ? { from: { ...f, code: codeOf(f) }, message } : null;
  } catch { return null; }
}

/** Aviso público assinado (ofertas do GTS e quem espera uma troca surpresa). */
function sign(keys, content) {
  const body = JSON.stringify(content);
  return Buffer.from(JSON.stringify({ f: card(keys), m: body, g: crypto.sign(null, Buffer.from(body), privateKey(keys.sign.secret)).toString('base64') }));
}
function verify(data) {
  try {
    const { f, m, g } = JSON.parse(data.toString('utf8'));
    if (!isCard(f) || !crypto.verify(null, Buffer.from(m), publicKey(f.s), Buffer.from(g, 'base64'))) return null;
    return { from: { ...f, code: codeOf(f) }, message: JSON.parse(m) };
  } catch { return null; }
}

module.exports = { CODE, createKeys, card, codeOf, seal, open, sign, verify };
