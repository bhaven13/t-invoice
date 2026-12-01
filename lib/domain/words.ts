/** Amount in words, Indian numbering (lakh / crore). */
const ONES = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
// Indian numbering scale, applied right-to-left after the first group of 3.
const SCALES = ['', 'Thousand', 'Lakh', 'Crore', 'Arab', 'Kharab', 'Neel', 'Padma', 'Shankh'];

const twoDigitWords = (num: number): string => {
    if (num === 0) return '';
    if (num < 20) return ONES[num];
    const t = Math.floor(num / 10);
    const o = num % 10;
    return o === 0 ? TENS[t] : `${TENS[t]} ${ONES[o]}`;
};

const threeDigitWords = (num: number): string => {
    const hundreds = Math.floor(num / 100);
    const rest = num % 100;
    const parts: string[] = [];
    if (hundreds) parts.push(`${ONES[hundreds]} Hundred`);
    if (rest) parts.push(twoDigitWords(rest));
    return parts.join(' ');
};

const integerToWords = (value: number): string => {
    if (value === 0) return 'Zero';

    // Indian grouping: rightmost 3 digits, then 2-digit groups (thousand, lakh, crore, ...).
    let rest = Math.round(value).toString();
    const groups: number[] = [parseInt(rest.slice(-3), 10)];
    rest = rest.slice(0, -3);
    while (rest.length > 0) {
        groups.push(parseInt(rest.slice(-2), 10));
        rest = rest.slice(0, -2);
    }

    const words: string[] = [];
    for (let i = groups.length - 1; i >= 0; i--) {
        const g = groups[i];
        if (!g) continue;
        const scale = SCALES[i] || '';
        const chunk = i === 0 ? threeDigitWords(g) : twoDigitWords(g);
        words.push(scale ? `${chunk} ${scale}` : chunk);
    }
    return words.join(' ').replace(/\s+/g, ' ').trim();
};

export const toWords = (amount: number): string => {
    const safe = Number.isFinite(amount) ? Math.abs(amount) : 0;
    let rupees = Math.floor(safe);
    let paise = Math.round((safe - rupees) * 100);
    if (paise === 100) { rupees += 1; paise = 0; } // float rounding guard

    if (rupees === 0 && paise === 0) return 'Zero Rupees Only';

    let result = integerToWords(rupees) + ' Rupees';
    if (paise > 0) {
        result += ` and ${twoDigitWords(paise)} Paise`;
    }
    return result + ' Only';
};
