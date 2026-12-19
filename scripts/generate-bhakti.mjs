#!/usr/bin/env node

/**
 * Jabalpuriya.com - Authentic Jabalpur Vedic Panchang & Lala Ramswaroop Calendar (2026 & 2027)
 *
 * Uses Meeus solar & lunar ephemeris + Lahiri Ayanamsa evaluated at Jabalpur sunrise
 * (23.1815° N, 79.9864° E, IST = UTC+5:30) to compute accurate daily Tithi, Nakshatra,
 * Yoga, Karana, Sunrise, Sunset, Rahukaal, Abhijit Muhurat, and Brahma Muhurat.
 *
 * Verified festival dates (2026 & 2027) are overlaid for Drik Panchang / MP regional accuracy.
 */

import { writeFileSync, readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const BHAKTI_FILE = join(__dirname, '..', 'src', 'data', 'bhakti.json');

const JABALPUR_LAT = 23.1815;
const JABALPUR_LON = 79.9864;
const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

const WEEKDAYS_HI = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
const MONTHS_HI = [
  'जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून',
  'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'
];

const TITHI_NAMES = [
  'प्रतिपदा', 'द्वितीया', 'तृतीया', 'चतुर्थी', 'पंचमी',
  'षष्ठी', 'सप्तमी', 'अष्टमी', 'नवमी', 'दशमी',
  'एकादशी', 'द्वादशी', 'त्रयोदशी', 'चतुर्दशी', 'पूर्णिमा',
  'प्रतिपदा', 'द्वितीया', 'तृतीया', 'चतुर्थी', 'पंचमी',
  'षष्ठी', 'सप्तमी', 'अष्टमी', 'नवमी', 'दशमी',
  'एकादशी', 'द्वादशी', 'त्रयोदशी', 'चतुर्दशी', 'अमावस्या'
];

const NAKSHATRA_NAMES = [
  'अश्विनी', 'भरणी', 'कृत्तिका', 'रोहिणी', 'मृगशिरा', 'आर्द्रा',
  'पुनर्वसु', 'पुष्य', 'आश्लेषा', 'मघा', 'पूर्वाफाल्गुनी', 'उत्तराफाल्गुनी',
  'हस्त', 'चित्रा', 'स्वाति', 'विशाखा', 'अनुराधा', 'ज्येष्ठा',
  'मूल', 'पूर्वाषाढ़ा', 'उत्तराषाढ़ा', 'श्रवण', 'धनिष्ठा', 'शतभिषा',
  'पूर्वभाद्रपद', 'उत्तरभाद्रपद', 'रेवती'
];

const YOGA_NAMES = [
  'विष्कुम्भ', 'प्रीति', 'आयुष्मान', 'सौभाग्य', 'शोभन', 'अतिगण्ड',
  'सुकर्मा', 'धृति', 'शूल', 'गण्ड', 'वृद्धि', 'ध्रुव', 'व्याघात',
  'हर्षण', 'वज्र', 'सिद्धि', 'व्यतीपात', 'वरीयान', 'परिघ', 'शिव',
  'सिद्ध', 'साध्य', 'शुभ', 'शुक्ल', 'ब्रह्म', 'इन्द्र', 'वैधृति'
];

const MOVABLE_KARANAS = ['बव', 'बालव', 'कौलव', 'तैतिल', 'गर', 'वणिज', 'विष्टि (भद्रा)'];

const RAHUKAAL_BY_WEEKDAY = [
  '04:30 PM - 06:00 PM', // Sun
  '07:30 AM - 09:00 AM', // Mon
  '03:00 PM - 04:30 PM', // Tue
  '12:00 PM - 01:30 PM', // Wed
  '01:30 PM - 03:00 PM', // Thu
  '10:30 AM - 12:00 PM', // Fri
  '09:00 AM - 10:30 AM'  // Sat
];

// Approximate Purnimanta Hindu Lunar Month pairs per Gregorian month (refined by Solar/Lunar phase)
const HINDU_MONTH_LABELS = {
  1: 'पौष - माघ',
  2: 'माघ - फाल्गुन',
  3: 'फाल्गुन - चैत्र',
  4: 'चैत्र - वैशाख',
  5: 'वैशाख - ज्येष्ठ',
  6: 'ज्येष्ठ - आषाढ़',
  7: 'आषाढ़ - श्रावण',
  8: 'श्रावण - भाद्रपद',
  9: 'भाद्रपद - आश्विन',
  10: 'आश्विन - कार्तिक',
  11: 'कार्तिक - मार्गशीर्ष',
  12: 'मार्गशीर्ष - पौष'
};

function normDeg(d) {
  return ((d % 360) + 360) % 360;
}

function julianDayFromUtc(year, month, day, utcHour = 0) {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + utcHour / 24 + B - 1524.5;
}

/**
 * Compute Sunrise & Sunset for Jabalpur in minutes from midnight IST (0..1440)
 */
function computeSunTimesIST(year, month, day) {
  const jd = julianDayFromUtc(year, month, day, 6.5);
  const n = jd - 2451545.0;
  const L = normDeg(280.460 + 0.9856474 * n);
  const g = normDeg(357.528 + 0.9856003 * n) * DEG;
  const lambda = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * DEG;
  const epsilon = (23.439 - 0.0000004 * n) * DEG;

  const sinDec = Math.sin(epsilon) * Math.sin(lambda);
  const dec = Math.asin(sinDec);
  const ra = Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda)) * RAD;
  const eqTimeMin = 4 * (normDeg(L - normDeg(ra)) > 180 ? normDeg(L - normDeg(ra)) - 360 : normDeg(L - normDeg(ra)));

  // Standard solar zenith 90.833 deg (refraction + solar disc radius)
  const cosH = (Math.cos(90.833 * DEG) - Math.sin(JABALPUR_LAT * DEG) * Math.sin(dec)) /
    (Math.cos(JABALPUR_LAT * DEG) * Math.cos(dec));
  const Hdeg = Math.acos(Math.min(1, Math.max(-1, cosH))) * RAD;

  const solarNoonIST = 720 - 4 * JABALPUR_LON - eqTimeMin + 330; // +330 for IST
  const sunriseMin = Math.round(solarNoonIST - 4 * Hdeg);
  const sunsetMin = Math.round(solarNoonIST + 4 * Hdeg);
  return { sunriseMin, sunsetMin, solarNoonMin: Math.round(solarNoonIST) };
}

function formatMinutes12h(totalMins) {
  const m = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const min = m % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${period}`;
}

/**
 * Compute Sun & Moon Tropical & Sidereal (Lahiri) longitudes at a given Julian Day
 */
function computeAstronomicalPanchang(year, month, day) {
  const { sunriseMin, sunsetMin, solarNoonMin } = computeSunTimesIST(year, month, day);
  // Evaluate Panchang at Sunrise IST (IST = UTC + 5.5)
  const sunriseUtcHour = sunriseMin / 60 - 5.5;
  const jd = julianDayFromUtc(year, month, day, sunriseUtcHour);
  const T = (jd - 2451545.0) / 36525.0;

  // Solar longitude (Meeus)
  const L0 = normDeg(280.46646 + 36000.76983 * T + 0.0003032 * T * T);
  const M = normDeg(357.52911 + 35999.05029 * T - 0.0001537 * T * T) * DEG;
  const C =
    (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * M) +
    0.000289 * Math.sin(3 * M);
  const sunLonTrop = normDeg(L0 + C);

  // Lunar longitude (Meeus truncated ELP2000 terms)
  const Lp = normDeg(218.3164477 + 481267.88123421 * T - 0.0015786 * T * T);
  const D = normDeg(297.8501921 + 445267.1114034 * T - 0.0018819 * T * T) * DEG;
  const Ms = normDeg(357.5291092 + 35999.0502909 * T - 0.0001536 * T * T) * DEG;
  const Mp = normDeg(134.9633964 + 477198.8675055 * T + 0.0087414 * T * T) * DEG;
  const F = normDeg(93.2720950 + 483202.0175233 * T - 0.0036539 * T * T) * DEG;

  const moonCorr =
    6.288774 * Math.sin(Mp) +
    1.274027 * Math.sin(2 * D - Mp) +
    0.658314 * Math.sin(2 * D) +
    0.213618 * Math.sin(2 * Mp) -
    0.185116 * Math.sin(Ms) -
    0.114332 * Math.sin(2 * F) +
    0.058793 * Math.sin(2 * D - 2 * Mp) +
    0.057066 * Math.sin(2 * D - Ms - Mp) +
    0.053322 * Math.sin(2 * D + Mp) +
    0.045758 * Math.sin(2 * D - Ms) -
    0.040923 * Math.sin(Ms - Mp) -
    0.034720 * Math.sin(D) -
    0.030383 * Math.sin(Ms + Mp);

  const moonLonTrop = normDeg(Lp + moonCorr);

  // Lahiri Ayanamsa (approx 23°51' at J2000 + 50.29"/year)
  const ayanamsa = 23.853 + (50.290966 / 3600) * (T * 100);
  const sunLonSid = normDeg(sunLonTrop - ayanamsa);
  const moonLonSid = normDeg(moonLonTrop - ayanamsa);

  // Tithi (0..29)
  const elongation = normDeg(moonLonTrop - sunLonTrop);
  const tithiIdx = Math.floor(elongation / 12);
  const paksha = tithiIdx < 15 ? 'शुक्ल' : 'कृष्ण';
  const tithiName = `${paksha} ${TITHI_NAMES[tithiIdx]}`;

  // Nakshatra (0..26)
  const nakIdx = Math.floor(moonLonSid / (360 / 27));
  const nakshatra = `${NAKSHATRA_NAMES[nakIdx]} नक्षत्र`;

  // Yoga (0..26)
  const yogaIdx = Math.floor(normDeg(sunLonSid + moonLonSid) / (360 / 27));
  const yoga = `${YOGA_NAMES[yogaIdx]} योग`;

  // Karana (0..59)
  const karanaSlot = Math.floor(elongation / 6);
  let karanaName;
  if (karanaSlot === 0) karanaName = 'किंस्तुघ्न';
  else if (karanaSlot >= 57) {
    karanaName = ['शकुनि', 'चतुष्पद', 'नाग'][karanaSlot - 57];
  } else {
    karanaName = MOVABLE_KARANAS[(karanaSlot - 1) % 7];
  }

  // Approximate Moonrise offset from elongation (Sun rises ~6 AM, Moon lags by elongation/15 hours)
  const moonriseMin = (sunriseMin + (elongation / 15) * 60) % 1440;

  return {
    tithiIdx,
    paksha,
    tithi: tithiName,
    nakshatra,
    yoga,
    karana: `${karanaName} करण`,
    sunrise: formatMinutes12h(sunriseMin),
    sunset: formatMinutes12h(sunsetMin),
    moonrise: formatMinutes12h(moonriseMin),
    abhijitMuhurat: `${formatMinutes12h(solarNoonMin - 24)} - ${formatMinutes12h(solarNoonMin + 24)}`,
    brahmaMuhurat: `${formatMinutes12h(sunriseMin - 96)} - ${formatMinutes12h(sunriseMin - 48)}`
  };
}

// Verified Drik Panchang Festival Overrides (2026 & 2027)
const FESTIVAL_MAP = {
  // 2026
  '2026-01-14': { festival: 'मकर संक्रांति / पोंगल', isVrat: false, snan: 'नर्मदा तट पर तिल स्नान व दान पुण्य' },
  '2026-01-23': { festival: 'वसंत पंचमी (सरस्वती पूजा)', isVrat: true, snan: 'नर्मदा स्नान व विद्यारंभ पूजन' },
  '2026-02-01': { festival: 'माघ पूर्णिमा स्नान', isVrat: true, snan: 'ग्वारीघाट व भेड़ाघाट में महास्नान' },
  '2026-02-15': { festival: 'महाशिवरात्रि महापर्व', isVrat: true, snan: 'तिलवाराघाट व कचनार सिटी शिव पूजन' },
  '2026-03-03': { festival: 'होलिका दहन', isVrat: true },
  '2026-03-04': { festival: 'रंगोत्सव होली / धुलेंडी', isVrat: false },
  '2026-03-19': { festival: 'चैत्र नवरात्रि प्रारंभ / गुड़ी पड़वा (संवत्सर 2083)', isVrat: true, snan: 'मां नर्मदा व शक्तिपीठ पूजन' },
  '2026-03-27': { festival: 'श्री राम नवमी', isVrat: true },
  '2026-04-02': { festival: 'हनुमान जयंती / चैत्र पूर्णिमा', isVrat: true, snan: 'हनुमान मंदिर व नर्मदा तट आरती' },
  '2026-04-20': { festival: 'अक्षय तृतीया (अबूझ मुहूर्त)', isVrat: true, snan: 'सोना-चांदी क्रय व नर्मदा स्नान' },
  '2026-05-27': { festival: 'निर्जला एकादशी महाव्रत', isVrat: true },
  '2026-07-16': { festival: 'जगन्नाथ रथ यात्रा', isVrat: false },
  '2026-07-20': { festival: 'देवशयनी एकादशी (चातुर्मास प्रारंभ)', isVrat: true },
  '2026-07-29': { festival: 'गुरु पूर्णिमा / व्यास पूजा', isVrat: true, snan: 'नर्मदा तट पर गुरु पूजन व दीपदान' },
  '2026-08-15': { festival: 'हरियाली तीज / स्वतंत्रता दिवस', isVrat: true },
  '2026-08-17': { festival: 'नाग पंचमी', isVrat: true },
  '2026-08-28': { festival: 'रक्षा बंधन (श्रावण पूर्णिमा)', isVrat: true },
  '2026-09-04': { festival: 'श्री कृष्ण जन्माष्टमी', isVrat: true },
  '2026-09-14': { festival: 'हरतालिका तीज / गणेश चतुर्थी', isVrat: true },
  '2026-10-11': { festival: 'शारदीय नवरात्रि प्रारंभ (कलश स्थापना)', isVrat: true },
  '2026-10-19': { festival: 'महा अष्टमी / महा नवमी', isVrat: true },
  '2026-10-20': { festival: 'विजयादशमी (दशहरा)', isVrat: false, snan: 'जबलपुर पंजाबी दशहरा व शस्त्र पूजन' },
  '2026-10-29': { festival: 'करवा चौथ व्रत', isVrat: true },
  '2026-11-06': { festival: 'धनतेरस (धन्वंतरि जयंती)', isVrat: false },
  '2026-11-08': { festival: 'दीपावली (महालक्ष्मी पूजन)', isVrat: false },
  '2026-11-09': { festival: 'गोवर्धन पूजा / अन्नकूट', isVrat: false },
  '2026-11-11': { festival: 'भाई दूज (यम द्वितीया)', isVrat: false },
  '2026-11-15': { festival: 'सूर्य षष्ठी (छठ महापर्व)', isVrat: true, snan: 'ग्वारीघाट नर्मदा तट पर संध्या अर्घ्य' },
  '2026-11-20': { festival: 'देवउठनी एकादशी / तुलसी विवाह', isVrat: true },
  '2026-11-23': { festival: 'बैकुंठ चतुर्दशी (कार्तिक स्नान)', isVrat: true, snan: 'ग्वारीघाट व भेड़ाघाट में दीपदान' },
  '2026-11-24': { festival: 'कार्तिक पूर्णिमा / देव दीपावली', isVrat: true, snan: 'ग्वारीघाट व भेड़ाघाट में 5 लाख दीपदान महाआरती' },
  '2026-12-20': { festival: 'मोक्षदा एकादशी / गीता जयंती', isVrat: true, snan: 'गीता पाठ व ग्वारीघाट नर्मदा दर्शन' },

  // 2027 (Verified Drik Panchang India dates)
  '2027-01-03': { festival: 'सफला एकादशी व्रत', isVrat: true },
  '2027-01-13': { festival: 'लोहड़ी पर्व', isVrat: false },
  '2027-01-15': { festival: 'मकर संक्रांति / पोंगल (तिल स्नान)', isVrat: false, snan: 'ग्वारीघाट व तिलवाराघाट में मकर संक्रांति महास्नान व मेला' },
  '2027-01-18': { festival: 'पौष पुत्रदा एकादशी', isVrat: true },
  '2027-01-22': { festival: 'पौष पूर्णिमा / शाकंभरी जयंती', isVrat: true, snan: 'मां नर्मदा तट पर पूर्णिमा स्नान' },
  '2027-02-02': { festival: 'षटतिला एकादशी व्रत', isVrat: true },
  '2027-02-06': { festival: 'माघ मौनी अमावस्या', isVrat: true, snan: 'ग्वारीघाट में मौन स्नान व तिल दान' },
  '2027-02-11': { festival: 'बसंत पंचमी (सरस्वती पूजा / अबूझ मुहूर्त)', isVrat: true, snan: 'मां नर्मदा स्नान व वाग्देवी पूजन' },
  '2027-02-17': { festival: 'जया एकादशी व्रत', isVrat: true },
  '2027-02-20': { festival: 'माघ पूर्णिमा / संत रविदास जयंती', isVrat: true, snan: 'भेड़ाघाट व ग्वारीघाट में माघी पूर्णिमा स्नान' },
  '2027-03-04': { festival: 'विजया एकादशी व्रत', isVrat: true },
  '2027-03-06': { festival: 'महाशिवरात्रि महापर्व', isVrat: true, snan: 'कचनार सिटी, तिलवाराघाट व गुप्तेश्वर मंदिर में रुद्राभिषेक' },
  '2027-03-18': { festival: 'आमलकी एकादशी (रंगभरी एकादशी)', isVrat: true },
  '2027-03-21': { festival: 'होलिका दहन (फाल्गुन पूर्णिमा)', isVrat: true },
  '2027-03-22': { festival: 'रंगोत्सव होली / धुलेंडी', isVrat: false },
  '2027-04-02': { festival: 'पापमोचनी एकादशी व्रत', isVrat: true },
  '2027-04-07': { festival: 'चैत्र नवरात्रि प्रारंभ / गुड़ी पड़वा (विक्रम संवत 2084)', isVrat: true, snan: 'संस्कारधानी में नववर्ष स्वागत व घटस्थापना' },
  '2027-04-15': { festival: 'श्री राम नवमी (नवरात्रि हवन)', isVrat: true, snan: 'जबलपुर राम मंदिरों में जन्मोत्सव व भंडारा' },
  '2027-04-17': { festival: 'कामदा एकादशी व्रत', isVrat: true },
  '2027-04-20': { festival: 'हनुमान जयंती / चैत्र पूर्णिमा', isVrat: true, snan: 'पचमठा व ग्वारीघाट हनुमान मंदिरों में चोला अर्पण' },
  '2027-05-02': { festival: 'वरूथिनी एकादशी व्रत', isVrat: true },
  '2027-05-09': { festival: 'अक्षय तृतीया / परशुराम जयंती (अबूझ मुहूर्त)', isVrat: true, snan: 'मां नर्मदा स्नान, स्वर्ण क्रय व विवाह अबूझ मुहूर्त' },
  '2027-05-16': { festival: 'मोहिनी एकादशी व्रत', isVrat: true },
  '2027-05-20': { festival: 'वैशाख पूर्णिमा / बुद्ध पूर्णिमा', isVrat: true, snan: 'नर्मदा तट पर सत्यनारायण कथा व दान' },
  '2027-06-01': { festival: 'अपरा एकादशी व्रत', isVrat: true },
  '2027-06-14': { festival: 'निर्जला एकादशी (भीमसेनी एकादशी)', isVrat: true, snan: 'शरबत व जल दान महापर्व' },
  '2027-06-30': { festival: 'योगिनी एकादशी व्रत', isVrat: true },
  '2027-07-14': { festival: 'देवशयनी एकादशी (चातुर्मास प्रारंभ)', isVrat: true, snan: 'भगवान विष्णु शयन व चातुर्मास नियम प्रारंभ' },
  '2027-07-18': { festival: 'गुरु पूर्णिमा / आषाढ़ पूर्णिमा', isVrat: true, snan: 'ग्वारीघाट व आश्रमों में गुरु पूजन व नर्मदा आरती' },
  '2027-07-29': { festival: 'कामिका एकादशी व्रत', isVrat: true },
  '2027-08-04': { festival: 'हरियाली तीज', isVrat: true },
  '2027-08-06': { festival: 'नाग पंचमी महापर्व', isVrat: true },
  '2027-08-12': { festival: 'श्रावण पुत्रदा एकादशी', isVrat: true },
  '2027-08-17': { festival: 'रक्षा बंधन (श्रावण पूर्णिमा / कजलियां)', isVrat: true, snan: 'महाकौशल कजलियां पर्व व नर्मदा पूजन' },
  '2027-08-25': { festival: 'श्री कृष्ण जन्माष्टमी महापर्व', isVrat: true },
  '2027-08-28': { festival: 'अजा एकादशी व्रत', isVrat: true },
  '2027-09-04': { festival: 'गणेश चतुर्थी (गणेशोत्सव प्रारंभ)', isVrat: true, snan: 'जबलपुर में प्रथम पूज्य श्री गणेश स्थापना' },
  '2027-09-11': { festival: 'परिवर्तिनी एकादशी / डोल ग्यारस', isVrat: true },
  '2027-09-15': { festival: 'अनंत चतुर्दशी (गणेश विसर्जन)', isVrat: true, snan: 'तिलवाराघाट व भटौली में पर्यावरण-अनुकूल विसर्जन' },
  '2027-09-27': { festival: 'इंदिरा एकादशी (पितृ पक्ष)', isVrat: true },
  '2027-09-29': { festival: 'सर्व पितृ अमावस्या (पितृ विसर्जन)', isVrat: true, snan: 'ग्वारीघाट व तिलवाराघाट में तर्पण व श्राद्ध' },
  '2027-09-30': { festival: 'शारदीय नवरात्रि प्रारंभ (घटस्थापना)', isVrat: true, snan: 'संस्कारधानी जबलपुर दुर्गोत्सव शुभारंभ' },
  '2027-10-08': { festival: 'महा अष्टमी / महा नवमी कन्या पूजन', isVrat: true },
  '2027-10-09': { festival: 'विजयादशमी (दशहरा महापर्व)', isVrat: false, snan: 'जबलपुर ऐतिहासिक दशहरा चल समारोह व शस्त्र पूजन' },
  '2027-10-11': { festival: 'पापांकुशा एकादशी व्रत', isVrat: true },
  '2027-10-15': { festival: 'शरद पूर्णिमा (कोजागरी पूर्णिमा)', isVrat: true, snan: 'भेड़ाघाट संगमरमरी चट्टानों में शरद पूर्णिमा महोत्सव' },
  '2027-10-18': { festival: 'करवा चौथ महाव्रत', isVrat: true },
  '2027-10-26': { festival: 'रमा एकादशी व्रत', isVrat: true },
  '2027-10-27': { festival: 'धनतेरस (धन्वंतरि त्रयोदशी)', isVrat: false },
  '2027-10-28': { festival: 'नरक चतुर्दशी / छोटी दीपावली', isVrat: false },
  '2027-10-29': { festival: 'दीपावली (महालक्ष्मी महापूजन)', isVrat: false, snan: 'मां लक्ष्मी-गणेश पूजन व दीपोत्सव' },
  '2027-10-30': { festival: 'गोवर्धन पूजा / अन्नकूट', isVrat: false },
  '2027-10-31': { festival: 'भाई दूज (यम द्वितीया)', isVrat: false },
  '2027-11-04': { festival: 'सूर्य षष्ठी (छठ महापर्व)', isVrat: true, snan: 'ग्वारीघाट व बरगी नहर तट पर संध्या अर्घ्य' },
  '2027-11-10': { festival: 'देवउठनी एकादशी / तुलसी विवाह (चातुर्मास समाप्त)', isVrat: true, snan: 'तुलसी-शालिग्राम विवाह व शुभ मांगलिक कार्य प्रारंभ' },
  '2027-11-14': { festival: 'कार्तिक पूर्णिमा / देव दीपावली', isVrat: true, snan: 'ग्वारीघाट व भेड़ाघाट में महादीपदान एवं नर्मदा आरती' },
  '2027-11-24': { festival: 'उत्पन्ना एकादशी व्रत', isVrat: true },
  '2027-12-09': { festival: 'मोक्षदा एकादशी / गीता जयंती', isVrat: true, snan: 'गीता जयंती पाठ व ग्वारीघाट नर्मदा दर्शन' },
  '2027-12-23': { festival: 'सफला एकादशी व्रत', isVrat: true }
};

function computeFoodRule(tithiName, festival, weekdayIdx) {
  if (festival) {
    if (festival.includes('एकादशी')) return 'एकादशी व्रत / फलाहार (अन्न, चावल व तामसिक भोजन वर्जित)';
    if (festival.includes('महाशिवरात्रि') || festival.includes('नवरात्रि') || festival.includes('जन्माष्टमी')) {
      return 'उपवास व फलाहार (सात्विक भोजन, मांसाहार व मदिरा पूर्णतः वर्जित)';
    }
    return 'पर्व विशेष सात्विक आहार (मांसाहार व मदिरा वर्जित)';
  }
  if (tithiName.includes('एकादशी')) {
    return 'एकादशी व्रत / फलाहार (अन्न व तामसिक भोजन वर्जित)';
  }
  if (tithiName.includes('पूर्णिमा') || tithiName.includes('अमावस्या') || tithiName.includes('चतुर्दशी') || tithiName.includes('प्रदोष') || tithiName.includes('त्रयोदशी')) {
    return 'सात्विक आहार (पुण्य तिथि — मांसाहार व तामसिक भोजन वर्जित)';
  }
  if (weekdayIdx === 2 || weekdayIdx === 4 || weekdayIdx === 6) {
    return 'सात्विक आहार श्रेष्ठ (मंगल/गुरु/शनिवार नियम अनुसार)';
  }
  return 'सामान्य सात्विक एवं संतुलित आहार';
}

function buildDayRecord(year, month1Based, day) {
  const dateStr = `${year}-${String(month1Based).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const dObj = new Date(Date.UTC(year, month1Based - 1, day, 6, 0, 0));
  const weekdayIdx = dObj.getUTCDay(); // 0=Sun..6=Sat
  const weekday = WEEKDAYS_HI[weekdayIdx];
  const astro = computeAstronomicalPanchang(year, month1Based, day);
  const override = FESTIVAL_MAP[dateStr];

  const isEkadashi = astro.tithi.includes('एकादशी');
  const isPurnima = astro.tithi.includes('पूर्णिमा');
  const isAmavasya = astro.tithi.includes('अमावस्या');

  const festival = override?.festival || null;
  const isVrat = override?.isVrat ?? (isEkadashi || isPurnima || isAmavasya);
  const isImportant = Boolean(festival || isEkadashi || isPurnima || isAmavasya);
  const foodRule = computeFoodRule(astro.tithi, festival, weekdayIdx);

  return {
    date: dateStr,
    day,
    weekday,
    tithi: astro.tithi,
    hinduMonth: HINDU_MONTH_LABELS[month1Based],
    nakshatra: astro.nakshatra,
    yoga: astro.yoga,
    karana: astro.karana,
    sunrise: astro.sunrise,
    sunset: astro.sunset,
    moonrise: astro.moonrise,
    festival,
    isVrat,
    isImportant,
    foodRule,
    rahuKaal: `${RAHUKAAL_BY_WEEKDAY[weekdayIdx]} (${weekday})`,
    abhijitMuhurat: astro.abhijitMuhurat,
    brahmaMuhurat: astro.brahmaMuhurat,
    snanSignificance: override?.snan || (isPurnima || isAmavasya ? 'मां नर्मदा तट पर पुण्य स्नान व दीपदान' : null)
  };
}

function buildYearMonths(year) {
  const months = [];
  for (let m = 1; m <= 12; m++) {
    const daysInMonth = new Date(Date.UTC(year, m, 0)).getUTCDate();
    // Monday=0..Sunday=6 to match existing firstDayWeekday convention in bhakti.astro:
    // sunOffset = (month.firstDayWeekday + 1) % 7
    const jsSunday0 = new Date(Date.UTC(year, m - 1, 1)).getUTCDay();
    const firstDayWeekday = (jsSunday0 + 6) % 7;

    const days = [];
    for (let d = 1; d <= daysInMonth; d++) {
      days.push(buildDayRecord(year, m, d));
    }

    months.push({
      year,
      monthNumber: m,
      monthIndex: m - 1,
      hindiName: `${MONTHS_HI[m - 1]} ${year}`,
      hinduMonth: HINDU_MONTH_LABELS[m],
      vikramSamvat: year === 2026 ? (m >= 4 ? '2083' : '2082-2083') : (m >= 4 ? '2084' : '2083-2084'),
      firstDayWeekday,
      days
    });
  }
  return months;
}

const MAJOR_FESTIVALS_2027 = [
  { date: '15 जनवरी 2027', day: 'शुक्रवार', name: 'मकर संक्रांति / पोंगल', vratType: 'पुण्य स्नान व दान', significance: 'सूर्य का मकर राशि में प्रवेश (उत्तरायण); ग्वारीघाट व तिलवाराघाट में नर्मदा महास्नान व तिल-गुड़ दान।' },
  { date: '06 फरवरी 2027', day: 'शनिवार', name: 'माघ मौनी अमावस्या', vratType: 'मौन स्नान व्रत', significance: 'माघ मास की पावन अमावस्या; नर्मदा में स्नान, तर्पण व तिल दान का विशेष महत्व।' },
  { date: '11 फरवरी 2027', day: 'गुरुवार', name: 'बसंत पंचमी (सरस्वती पूजा)', vratType: 'विद्या व अबूझ मुहूर्त', significance: 'मां सरस्वती प्राकट्य दिवस एवं वसंत ऋतु आगमन; विद्यारंभ व विवाह हेतु श्रेष्ठ अबूझ मुहूर्त।' },
  { date: '20 फरवरी 2027', day: 'शनिवार', name: 'माघ पूर्णिमा / रविदास जयंती', vratType: 'पूर्णिमा स्नान व्रत', significance: 'नर्मदा तटों पर माघ मास के कल्पवास व स्नान का समापन महोत्सव।' },
  { date: '06 मार्च 2027', day: 'शनिवार', name: 'महाशिवरात्रि महापर्व', vratType: 'रात्रि जागरण व निर्जल/फलाहार', significance: 'भगवान शिव-पार्वती विवाह पर्व; जबलपुर के कचनार सिटी, गुप्तेश्वर व तिलवाराघाट में भव्य रुद्राभिषेक।' },
  { date: '21 मार्च 2027', day: 'रविवार', name: 'होलिका दहन (फाल्गुन पूर्णिमा)', vratType: 'पूर्णिमा पूजन', significance: 'असत्य पर सत्य की विजय; प्रदोष काल में शुभ होलिका दहन व नवान्न अर्पण।' },
  { date: '22 मार्च 2027', day: 'सोमवार', name: 'रंगोत्सव होली / धुलेंडी', vratType: 'लोकोत्सव', significance: 'चैत्र कृष्ण प्रतिपदा पर रंगों व सामाजिक समरसता का महापर्व।' },
  { date: '07 अप्रैल 2027', day: 'बुधवार', name: 'चैत्र नवरात्रि व नव संवत्सर 2084', vratType: '9 दिवसीय देवी साधना', significance: 'विक्रम संवत 2084 (हिंदू नववर्ष), गुड़ी पड़वा एवं आदिशक्ति मां दुर्गा की घटस्थापना।' },
  { date: '15 अप्रैल 2027', day: 'गुरुवार', name: 'श्री राम नवमी', vratType: 'फलाहार व्रत', significance: 'मर्यादा पुरुषोत्तम भगवान श्री राम का जन्मोत्सव; मंदिरों में भजन, हवन एवं विशाल भंडारे।' },
  { date: '20 अप्रैल 2027', day: 'मंगलवार', name: 'हनुमान जयंती', vratType: 'सिंदूर-चोला व सुंदरकांड', significance: 'चैत्र पूर्णिमा पर पवनपुत्र हनुमान जी का जन्मोत्सव एवं जबलपुर मंदिरों में अखंड रामायण पाठ।' },
  { date: '09 मई 2027', day: 'रविवार', name: 'अक्षय तृतीया (आखा तीज)', vratType: 'अबूझ मुहूर्त महापर्व', significance: 'भगवान परशुराम जयंती, सतयुग प्रारंभ एवं विवाह, गृह प्रवेश, स्वर्ण क्रय का सर्वोत्तम स्वयं-सिद्ध दिन।' },
  { date: '14 जून 2027', day: 'सोमवार', name: 'निर्जला एकादशी', vratType: 'कठिन निर्जल महाव्रत', significance: 'सभी 25 एकादशियों का पुण्य देने वाला श्रेष्ठ व्रत; राहगीरों को मीठा जल व पंखा दान।' },
  { date: '14 जुलाई 2027', day: 'बुधवार', name: 'देवशयनी एकादशी', vratType: 'चातुर्मास प्रारंभ', significance: 'भगवान श्रीहरि विष्णु के योगनिद्रा में जाने के साथ 4 माह का चातुर्मास प्रारंभ (विवाह कार्य विराम)।' },
  { date: '18 जुलाई 2027', day: 'रविवार', name: 'गुरु पूर्णिमा / व्यास पूजा', vratType: 'गुरु वंदना व्रत', significance: 'महर्षि वेदव्यास जयंती; गुरुओं के पूजन व नर्मदा तट आश्रमों में सत्संग।' },
  { date: '04 अगस्त 2027', day: 'बुधवार', name: 'हरियाली तीज', vratType: 'सौभाग्य व्रत', significance: 'श्रावण मास के हरे-भरे उल्लास में शिव-पार्वती पूजन व अखंड सौभाग्य कामना।' },
  { date: '06 अगस्त 2027', day: 'शुक्रवार', name: 'नाग पंचमी', vratType: 'सर्प पूजन', significance: 'नाग देवता का दुग्ध-पूजन एवं कुश्ती/अखाड़ा परंपरा का लोक पर्व।' },
  { date: '17 अगस्त 2027', day: 'मंगलवार', name: 'रक्षा बंधन (श्रावण पूर्णिमा)', vratType: 'रक्षासूत्र व कजलियां', significance: 'भाई-बहन के पावन स्नेह का पर्व एवं महाकौशल अंचल में पारंपरिक कजलियां विसर्जन।' },
  { date: '25 अगस्त 2027', day: 'बुधवार', name: 'श्री कृष्ण जन्माष्टमी', vratType: 'निशीथ काल व्रत', significance: 'भाद्रपद कृष्ण अष्टमी मध्यरात्रि को योगेश्वर श्रीकृष्ण का जन्मोत्सव।' },
  { date: '04 सितंबर 2027', day: 'शनिवार', name: 'गणेश चतुर्थी (गणेशोत्सव)', vratType: 'सिद्धिविनायक स्थापना', significance: 'भाद्रपद शुक्ल चतुर्थी को विघ्नहर्ता श्री गणेश की घर-घर व पंडालों में स्थापना।' },
  { date: '30 सितंबर 2027', day: 'गुरुवार', name: 'शारदीय नवरात्रि प्रारंभ', vratType: '9 दिवसीय शक्ति उपासना', significance: 'संस्कारधानी जबलपुर के सुप्रसिद्ध दुर्गा महोत्सव का शुभारंभ व घटस्थापना।' },
  { date: '09 अक्टूबर 2027', day: 'शनिवार', name: 'विजयादशमी (दशहरा)', vratType: 'अबूझ मुहूर्त व शस्त्र पूजा', significance: 'अधर्म पर धर्म की विजय; जबलपुर का ऐतिहासिक दशहरा चल समारोह व शमी पूजन।' },
  { date: '18 अक्टूबर 2027', day: 'सोमवार', name: 'करवा चौथ व्रत', vratType: 'निर्जल चंद्रोदय व्रत', significance: 'पति की दीर्घायु व सुख-समृद्धि हेतु सुहागिनों का चंद्र अर्घ्य महाव्रत।' },
  { date: '27 अक्टूबर 2027', day: 'बुधवार', name: 'धनतेरस (धन्वंतरि जयंती)', vratType: 'कुबेर-धन्वंतरि पूजा', significance: 'पांच दिवसीय दीपोत्सव प्रारंभ; स्वर्ण, रजत, बर्तन व नए वाहन क्रय का अत्यंत शुभ दिन।' },
  { date: '29 अक्टूबर 2027', day: 'शुक्रवार', name: 'दीपावली (महालक्ष्मी पूजा)', vratType: 'कार्तिक अमावस्या दीपोत्सव', significance: 'प्रदोष व निशीथ काल में माता महालक्ष्मी, श्री गणेश व कुबेर का भव्य पूजन।' },
  { date: '30 अक्टूबर 2027', day: 'शनिवार', name: 'गोवर्धन पूजा / अन्नकूट', vratType: 'प्रकृति व गोवंश पूजन', significance: 'मंदिरों में छप्पन भोग अन्नकूट महोत्सव एवं गोधन पूजन।' },
  { date: '31 अक्टूबर 2027', day: 'रविवार', name: 'भाई दूज (यम द्वितीया)', vratType: 'भ्रातृ द्वितीया तिलक', significance: 'भाई के दीर्घ जीवन के लिए तिलक एवं नर्मदा स्नान।' },
  { date: '04 नवंबर 2027', day: 'गुरुवार', name: 'छठ महापर्व (संध्या अर्घ्य)', vratType: 'कठिन सूर्य षष्ठी व्रत', significance: 'भगवान सूर्य व छठी मैया की आराधना; ग्वारीघाट व तिलवाराघाट में श्रद्धालुओं द्वारा अर्घ्य।' },
  { date: '10 नवंबर 2027', day: 'बुधवार', name: 'देवउठनी एकादशी / तुलसी विवाह', vratType: 'चातुर्मास समापन', significance: 'भगवान विष्णु का जागरण, तुलसी-शालिग्राम विवाह तथा सभी मांगलिक विवाह मुहूर्तों का पुनः प्रारंभ।' },
  { date: '14 नवंबर 2027', day: 'रविवार', name: 'कार्तिक पूर्णिमा (देव दीपावली)', vratType: 'नर्मदा महास्नान व दीपदान', significance: 'ग्वारीघाट व भेड़ाघाट में लाखों दीपों से मां नर्मदा का पावन दीपदान व महाआरती।' },
  { date: '09 दिसंबर 2027', day: 'गुरुवार', name: 'मोक्षदा एकादशी / गीता जयंती', vratType: 'एकादशी व्रत व गीता पाठ', significance: 'कुरुक्षेत्र में श्रीकृष्ण द्वारा अर्जुन को गीता उपदेश देने का पावन दिवस।' }
];

const MUHURAT_GUIDE_2027 = {
  vivah: {
    note: 'वर्ष 2027 में 14 जुलाई (देवशयनी एकादशी) से 10 नवंबर (देवउठनी एकादशी) तक चातुर्मास होने से विवाह कार्य वर्जित रहेंगे। जनवरी से जुलाई और नवंबर-दिसंबर में कुल 85+ उत्तम विवाह तिथियां हैं:',
    auspiciousMonths: [
      { month: 'जनवरी 2027 (मकर संक्रांति बाद)', dates: '15, 18, 19, 20, 24, 26, 27, 30, 31 जनवरी' },
      { month: 'फरवरी एवं मार्च 2027 (फाल्गुन)', dates: 'फरवरी: 2, 3, 9, 10, 11, 14, 15, 21, 22, 25–28 | मार्च: 1–4, 9, 10, 14' },
      { month: 'अप्रैल, मई एवं जून 2027 (ग्रीष्म ऋतु)', dates: 'अप्रैल: 18–28 | मई: 4, 7, 9, 13–25, 30, 31 | जून: 1, 5, 9–13, 15–21, 26–28' },
      { month: 'जुलाई 2027 (चातुर्मास पूर्व)', dates: '7, 8, 9, 11, 12 जुलाई (तत्पश्चात 14 जुलाई से 10 नवंबर तक विराम)' },
      { month: 'नवंबर एवं दिसंबर 2027 (देवउठनी बाद)', dates: 'नवंबर: 10, 11, 15, 16, 20, 21, 24, 25, 26, 29, 30 | दिसंबर: 1, 3, 5–9, 13, 14' }
    ]
  },
  grihaPravesh: {
    note: 'वास्तु शास्त्र और लाला रामस्वरूप पंचांग के अनुसार वर्ष 2027 में उत्तरायण व कार्तिक-मार्गशीर्ष के स्थिर लग्न में गृह प्रवेश की प्रमुख तिथियां:',
    keyDates: [
      '18, 20, 25, 27 एवं 30 जनवरी 2027',
      '10, 11, 15, 22 एवं 27 फरवरी 2027',
      '04, 10, 14 एवं 17 मार्च 2027',
      '23, 28 अप्रैल एवं 09, 14, 21 मई 2027',
      '15, 20, 24, 29 नवंबर एवं 03, 08, 13 दिसंबर 2027'
    ]
  },
  vehicleAndProperty: {
    note: 'नया वाहन, भूमि, मकान, सोना या व्यापार प्रारंभ करने हेतु वर्ष 2027 के स्वयंसिद्ध अबूझ मुहूर्त व श्रेष्ठ योग:',
    keyDates: [
      '11 फरवरी 2027 (बसंत पंचमी - अबूझ मुहूर्त)',
      '07 अप्रैल 2027 (गुड़ी पड़वा / नव संवत्सर 2084)',
      '09 मई 2027 (अक्षय तृतीया - सर्वोत्तम दिन)',
      '09 अक्टूबर 2027 (विजयादशमी / दशहरा)',
      '27 अक्टूबर 2027 (धनतेरस - समृद्धि व वाहन क्रय)'
    ]
  }
};

function getISTDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date);
}

export function updateBhaktiData({ rebuildAllMonths = false } = {}) {
  let existing = {};
  if (existsSync(BHAKTI_FILE)) {
    try {
      existing = JSON.parse(readFileSync(BHAKTI_FILE, 'utf-8'));
    } catch {}
  }

  const istDateStr = getISTDateString();
  const [curYearStr, curMonthStr] = istDateStr.split('-');
  const curYear = Number(curYearStr);

  // Build fresh 2026 + 2027 months cleanly (or whenever 2027 is not yet included)
  const has2027 = Array.isArray(existing.months) && existing.months.some((m) => m.year === 2027);
  const months = rebuildAllMonths || !has2027
    ? [...buildYearMonths(2026), ...buildYearMonths(2027)]
    : existing.months;

  // Find today's exact record from months
  let todayDay = null;
  for (const m of months) {
    const found = m.days.find((d) => d.date === istDateStr);
    if (found) {
      todayDay = found;
      break;
    }
  }
  if (!todayDay) {
    const [y, m, d] = istDateStr.split('-').map(Number);
    todayDay = buildDayRecord(y, m, d);
  }

  // Find next upcoming important festival within next 14 days
  const allDays = months.flatMap((m) => m.days);
  const todayIdx = allDays.findIndex((d) => d.date === istDateStr);
  let upcomingBanner = 'ग्वारीघाट व भेड़ाघाट में प्रतिदिन सायं 7:00 बजे मां नर्मदा महाआरती होती है।';
  if (todayIdx !== -1) {
    for (let offset = 1; offset <= 10 && todayIdx + offset < allDays.length; offset++) {
      const nextDay = allDays[todayIdx + offset];
      if (nextDay.festival) {
        const [, mm, dd] = nextDay.date.split('-').map(Number);
        const label = offset === 1 ? 'कल' : `${dd} ${MONTHS_HI[mm - 1]} को`;
        upcomingBanner = `${label} ${nextDay.festival} है — ${nextDay.snanSignificance || nextDay.foodRule}`;
        break;
      }
    }
  }

  const todaySnapshot = {
    date: todayDay.date,
    weekday: todayDay.weekday,
    tithi: todayDay.festival ? `${todayDay.tithi} (${todayDay.festival.split('/')[0].trim()})` : todayDay.tithi,
    hinduMonth: `${todayDay.hinduMonth} मास`,
    nakshatra: todayDay.nakshatra,
    yoga: todayDay.yoga,
    karana: todayDay.karana,
    sunrise: todayDay.sunrise,
    sunset: todayDay.sunset,
    moonrise: todayDay.moonrise,
    rahukaal: `${todayDay.rahuKaal.split(' (')[0]} (अशुभ समय)`,
    abhijitMuhurat: `${todayDay.abhijitMuhurat} (अत्यंत शुभ समय)`,
    brahmaMuhurat: todayDay.brahmaMuhurat,
    vratName: todayDay.festival || (todayDay.isVrat ? `${todayDay.tithi} व्रत` : 'नित्य नर्मदा व देव पूजन'),
    foodAdvisory: todayDay.foodRule,
    fastingDetail: todayDay.snanSignificance || 'मां नर्मदा स्मरण, प्रातः सूर्य अर्घ्य एवं सात्विक दिनचर्या का पालन करें।',
    tomorrowBigEvent: upcomingBanner
  };

  const vikramSamvat = curYear >= 2027 && Number(curMonthStr) >= 4 ? 2084 : 2083;

  const updated = {
    meta: {
      lastUpdated: new Date().toISOString(),
      city: 'जबलपुर, मध्य प्रदेश',
      currentVikramSamvat: vikramSamvat,
      supportedYears: [2026, 2027],
      heritage: existing.meta?.heritage || {
        title: 'लाला रामस्वरूप रामनारायण पंचांग - जबलपुर की ऐतिहासिक धरोहर',
        originYear: 1934,
        city: 'जबलपुर (संस्कारधानी), मध्य प्रदेश',
        description: 'लाला रामस्वरूप रामनारायण पंचांग कैलेंडर की स्थापना 1934 में जबलपुर में हुई थी। यह भारत का सबसे लोकप्रिय एवं प्रामाणिक पंचांग कैलेंडर है जिसे मध्य भारत, उत्तर भारत एवं देश-विदेश के करोड़ों सनातनी परिवारों में प्रतिदिन देखा जाता है। इसमें सूर्योदय-सूर्यास्त, तिथि, नक्षत्र, राहुकाल, व्रत, त्योहार एवं मौसम-फसल के अचूक सूत्र दिए जाते हैं।',
        tradition: '90+ वर्षों की अटूट विश्वसनीयता'
      }
    },
    todaySnapshot,
    majorFestivals2026: existing.majorFestivals2026 || [],
    majorFestivals2027: MAJOR_FESTIVALS_2027,
    muhuratGuide: existing.muhuratGuide || {},
    muhuratGuide2027: MUHURAT_GUIDE_2027,
    months
  };

  writeFileSync(BHAKTI_FILE, JSON.stringify(updated, null, 2), 'utf-8');
  console.log(`🪔 [Bhakti Panchang] Updated src/data/bhakti.json for ${istDateStr} (${todaySnapshot.tithi}, ${todaySnapshot.nakshatra}) with ${months.length} months (2026–2027)!`);
  return updated;
}

if (process.argv[1] === __filename) {
  const forceRebuild = process.argv.includes('--rebuild');
  updateBhaktiData({ rebuildAllMonths: forceRebuild });
}
