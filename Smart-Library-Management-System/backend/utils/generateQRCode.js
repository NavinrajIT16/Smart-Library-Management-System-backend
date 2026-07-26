const QRCode = require('qrcode');

// Generates a data-URL QR code encoding a JSON payload for a borrow transaction.
// The frontend can render this directly in an <img src="..."> tag, and a
// librarian can scan it to quickly look up / confirm the transaction.
const generateQRCode = async (payload) => {
  try {
    const dataString = JSON.stringify(payload);
    const dataUrl = await QRCode.toDataURL(dataString, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 300,
    });
    return dataUrl;
  } catch (error) {
    console.error('QR code generation failed:', error.message);
    return null;
  }
};

module.exports = generateQRCode;
