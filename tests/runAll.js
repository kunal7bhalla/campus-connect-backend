const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const testDir = __dirname;
const testFiles = fs
  .readdirSync(testDir)
  .filter((f) => f.endsWith('.test.js'))
  .sort();

console.log('====================================================');
console.log('🚀 Running Open Connect Automated Edge-Case Test Suite');
console.log('====================================================\n');

let totalPassed = 0;
let totalFailed = 0;
const results = [];

for (const file of testFiles) {
  const filePath = path.join(testDir, file);
  process.stdout.write(`⏳ Running ${file}... `);

  const start = Date.now();
  const run = spawnSync('node', ['--test', '--test-force-exit', filePath], {
    encoding: 'utf8',
    env: process.env,
  });
  const duration = ((Date.now() - start) / 1000).toFixed(2);

  const isSuccess = run.status === 0;
  if (isSuccess) {
    console.log(`✅ PASSED (${duration}s)`);
    totalPassed++;
    results.push({ file, status: 'PASSED', duration });
  } else {
    console.log(`❌ FAILED (${duration}s)`);
    console.error(run.stderr || run.stdout);
    totalFailed++;
    results.push({ file, status: 'FAILED', duration });
  }
}

console.log('\n====================================================');
console.log('📊 Test Summary Report:');
console.log('====================================================');
results.forEach((r) => {
  console.log(`  ${r.status === 'PASSED' ? '✅' : '❌'} ${r.file.padEnd(25)} ${r.status} (${r.duration}s)`);
});
console.log('====================================================');
console.log(`Total Suites: ${testFiles.length} | Passed: ${totalPassed} | Failed: ${totalFailed}`);
console.log('====================================================\n');

if (totalFailed > 0) {
  process.exit(1);
} else {
  console.log('🎉 All tests passed successfully with zero edge-case failures!\n');
  process.exit(0);
}
