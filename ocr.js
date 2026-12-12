window.NGOCR = { text: '', number: '', expiry: '' };

async function runOCR(file) {
  if (!window.Tesseract || !file) return;
  try {
    const { data } = await Tesseract.recognize(file, 'eng');
    const t = (data.text || '').replace(/\s+/g, ' ').trim();
    window.NGOCR.text = t.slice(0, 600);
    const dl = /(?:DL|LIC|LICENSE|NO)[^A-Z0-9]{0,4}([A-Z]{1,2}\d{6,8}|\d{7,9})/i.exec(t);
    if (dl) window.NGOCR.number = dl[1].toUpperCase();
    const exp = /(\d{2}\/\d{2}\/\d{4})/.exec(t);
    if (exp) window.NGOCR.expiry = exp[1];
    const m = NGX.get(NGX.K.meta) || {};
    m.dl_ocr = window.NGOCR.text;
    m.dl_number = window.NGOCR.number;
    m.dl_expiry = window.NGOCR.expiry;
    NGX.set(NGX.K.meta, m);
    const f = document.getElementById('dl_number');
    if (f && !f.value && window.NGOCR.number) f.value = window.NGOCR.number;
  } catch (e) { console.warn('ocr', e); }
}

document.addEventListener('DOMContentLoaded', () => {
  const el = document.querySelector('[data-key="dl_front"]');
  if (el) el.addEventListener('change', () => { if (el.files[0]) runOCR(el.files[0]); });
});
