// The first language follows the device until the player picks one (owner 2027-01-01). Run: node tests/lang-default.test.mjs
import { deviceLang } from '../engine/core/i18n.js';
const cases = [['th-TH', 'th'], ['th', 'th'], ['TH-th', 'th'], ['en-US', 'en'], ['en-GB', 'en'], ['ja-JP', 'en'], ['', 'en']];
let ok = 0; for (const [l, want] of cases){ const got = deviceLang({ language: l }); if (got === want) ok++; else console.log('FAIL', l, got, want); }
if (deviceLang({ languages: ['th-TH'] }) === 'th') ok++; else console.log('FAIL languages[]');
if (deviceLang(null) === 'en') ok++; else console.log('FAIL no navigator');
console.log(`passed ${ok} of ${cases.length + 2}`); process.exit(ok === cases.length + 2 ? 0 : 1);
