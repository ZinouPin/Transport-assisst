const fs = require('fs');
const c = fs.readFileSync('src/components/FleetLogModals.tsx', 'utf-8');
const lines = c.split('\n');
console.log('=== Lines 288-300 ===');
for (let i = 288; i < 300; i++) { console.log(i+1 + ':', lines[i].substring(0, 100)) }
console.log('---');
console.log('=== Lines 608-620 ===');
for (let i = 608; i < 620; i++) { console.log(i+1 + ':', lines[i].substring(0, 100)) }
console.log('---');
console.log('=== Lines 628-642 ===');
for (let i = 628; i < 642; i++) { console.log(i+1 + ':', lines[i].substring(0, 100)) }
console.log('---');
console.log('=== Lines 688-702 ===');
for (let i = 688; i < 702; i++) { console.log(i+1 + ':', lines[i].substring(0, 100)) }
