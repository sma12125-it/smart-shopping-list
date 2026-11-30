const FA = '۰۱۲۳۴۵۶۷۸۹';
const AR = '٠١٢٣٤٥٦٧٨٩';

export const toLatin = s => s.replace(/[۰-۹٠-٩]/g, d => String(FA.includes(d) ? FA.indexOf(d) : AR.indexOf(d))).replace(/٫/g, '.');
export const toFa = v => String(v).replace(/\d/g, d => FA[d]).replace('.', '٫');

export const round = (v, places = 3) => Math.round(v * 10 ** places) / 10 ** places;
