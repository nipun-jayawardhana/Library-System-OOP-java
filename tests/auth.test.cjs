const { spawn, spawnSync } = require('node:child_process');
const { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const assert = require('node:assert/strict');
const { pbkdf2Sync } = require('node:crypto');

const dir = mkdtempSync(join(tmpdir(), 'library-test-'));
const stateFile = join(dir, 'accounts.properties');
let server, base;
async function start() {
    server = spawn('java', ['-cp', dir, 'com.library.AuthServer', '0', stateFile], {
        env: { ...process.env, LIBRARY_ADMIN_EMAIL: 'admin@example.com', APP_ORIGIN: 'http://localhost:3000', SMTP_HOST: '' }
    });
    base = await new Promise((resolve, reject) => {
        let output = '', errors = '';
        const timer = setTimeout(() => reject(new Error('Backend startup timed out: ' + errors)), 10000);
        server.stderr.on('data', data => { errors += data; });
        server.stdout.on('data', data => {
            output += data;
            const match = output.match(/http:\/\/localhost:(\d+)/);
            if (match) { clearTimeout(timer); resolve(`http://127.0.0.1:${match[1]}/api/`); }
        });
        server.once('error', error => { clearTimeout(timer); reject(error); });
        server.once('exit', code => { clearTimeout(timer); reject(new Error(`Backend exited ${code}: ${errors}`)); });
    });
}
async function stop() {
    if (server && server.exitCode === null) await new Promise(resolve => { server.once('exit', resolve); server.kill(); });
}
const call = (route, data, cookie, origin = 'http://localhost:3000') => fetch(base + route, {
    method: data === undefined ? 'GET' : 'POST',
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(origin ? { Origin: origin } : {}) },
    body: data === undefined ? undefined : new URLSearchParams(data)
});
async function status(route, data, cookie, expected) {
    const response = await call(route, data, cookie);
    const body = await response.text();
    assert.equal(response.status, expected, `${route}: ${body}`);
    return body;
}
function mailToken(email, purpose) {
    const messages = readdirSync(join(dir, 'outbox')).map(name => readFileSync(join(dir, 'outbox', name), 'utf8'));
    const message = messages.find(body => body.startsWith(`To: ${email}\n`) && body.includes(`#${purpose}=`));
    assert.ok(message, `Missing ${purpose} email for ${email}`);
    return message.match(new RegExp(`#${purpose}=([A-Za-z0-9_-]+)`))[1];
}
async function login(email, password = 'test-password-123') {
    const response = await call('login', { email, password });
    const text = await response.text();
    assert.equal(response.status, 200, text);
    assert.match(response.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
    return { cookie: response.headers.get('set-cookie').split(';')[0], user: JSON.parse(text) };
}
async function register(email, memberType = 'student') {
    await status('register', { email, memberType, name: 'Reader <img src=x onerror=alert(1)>', password: 'test-password-123' }, null, 200);
    return login(email);
}

(async () => {
    try {
        const sources = readdirSync('com/library').filter(name => name.endsWith('.java')).map(name => resolve('com/library', name));
        const compiled = spawnSync('javac', ['-Xlint:all', '-d', dir, ...sources], { encoding: 'utf8' });
        assert.equal(compiled.status, 0, compiled.stderr);
        // Seed an account from the old version to test non-destructive migration.
        const salt = Buffer.alloc(16, 7);
        const oldHash = pbkdf2Sync('test-password-123', salt, 210000, 32, 'sha256').toString('base64');
        writeFileSync(stateFile, `legacy@example.com=${salt.toString('base64')}:${oldHash}\n`);
        await start();
        const beforeSecondBackend = readFileSync(stateFile, 'utf8');
        const secondBackend = spawnSync('java', ['-cp', dir, 'com.library.AuthServer', '0', stateFile], { encoding: 'utf8', timeout: 5000 });
        assert.equal(secondBackend.status, 1, 'a second backend cannot open the same store');
        assert.match(secondBackend.stderr, /already in use/);
        assert.equal(readFileSync(stateFile, 'utf8'), beforeSecondBackend, 'rejected startup leaves records unchanged');
        await status('session', undefined, null, 401);
        await status('library', undefined, null, 401);
        assert.equal((await call('register', { email: 'x@example.com' }, null, 'https://untrusted.example')).status, 403);
        assert.equal((await call('login', {}, null, null)).status, 403);
        await status('register', { email: 'invalid', name: 'Name', password: 'test-password-123' }, null, 400);
        await status('register', { email: 'x@example.com', name: ' ', password: 'test-password-123' }, null, 400);
        await status('register', { email: 'x@example.com', name: 'Name', password: 'short' }, null, 400);
        const admin = await register('admin@example.com');
        for (let i = 0; i < 10; i++) await login('admin@example.com');
        const member = await register('reader@example.com');
        const other = await register('other@example.com');
        await status('register', { email: 'bad-type@example.com', name: 'Name', memberType: 'admin', password: 'test-password-123' }, null, 400);
        const staff = await register('staff@example.com', 'staff');
        assert.equal(staff.user.role, 'member', 'staff selection cannot grant administrator access');
        const pending = JSON.parse(await status('library', undefined, staff.cookie, 200)).members[0];
        assert.equal(pending.type, 'student'); assert.equal(pending.requestedType, 'staff');
        await status('approve-staff', { memberId: staff.user.memberId }, staff.cookie, 403);
        await status('approve-staff', { memberId: staff.user.memberId }, admin.cookie, 200);
        assert.equal(JSON.parse(await status('library', undefined, staff.cookie, 200)).members[0].type, 'staff');
        await status('approve-staff', { memberId: staff.user.memberId }, admin.cookie, 409);
        const batch = { count: '2', '0.memberId': 'BULK1', '0.name': 'Bulk Student', '0.type': 'student', '1.memberId': 'BULK2', '1.name': 'Bulk Staff', '1.type': 'staff' };
        await status('members/bulk', batch, member.cookie, 403);
        await status('members/bulk', { ...batch, '1.type': 'admin' }, admin.cookie, 400);
        let adminState = JSON.parse(await status('library', undefined, admin.cookie, 200));
        assert.ok(!adminState.members.some(member => member.memberId === 'BULK1'), 'failed batch is atomic');
        await status('members/bulk', { ...batch, '1.memberId': 'BULK1' }, admin.cookie, 409);
        await status('members/bulk', batch, admin.cookie, 200);
        await status('members/bulk', { ...batch, count: '51' }, admin.cookie, 400);
        adminState = JSON.parse(await status('library', undefined, admin.cookie, 200));
        assert.equal(adminState.members.filter(member => member.memberId.startsWith('BULK')).length, 2);
        assert.equal(admin.user.role, 'admin');
        assert.equal(member.user.role, 'member');
        await status('register', { email: 'READER@example.com', name: 'Duplicate', password: 'test-password-123' }, null, 409);
        await status('login', { email: 'reader@example.com', password: 'wrong-password' }, null, 401);
        const profile = JSON.parse(await status('library', undefined, member.cookie, 200));
        assert.equal(profile.members.length, 1);
        assert.equal(profile.members[0].memberId, member.user.memberId);
        assert.ok(profile.members[0].name.includes('<img'));
        const book = { type: 'book', itemId: 'X1', title: '<img src=x onerror=alert(1)>', creator: 'A & B', isbn: '123', pageCount: '10' };
        for (let index = 0; index < 11; index++) {
            await status('items', { ...book, itemId: 'LIMIT' + index }, admin.cookie, 200);
            await status('borrow', { memberId: staff.user.memberId, itemId: 'LIMIT' + index }, staff.cookie, index < 10 ? 200 : 409);
        }
        await status('items', book, member.cookie, 403);
        await status('members', { memberId: 'X', name: 'Staff', type: 'staff' }, member.cookie, 403);
        await status('reset', {}, member.cookie, 403);
        await status('items', { ...book, pageCount: '-1' }, admin.cookie, 400);
        await status('items', { ...book, pageCount: '1.5' }, admin.cookie, 400);
        await status('items', book, admin.cookie, 200);
        await status('items', book, admin.cookie, 409);
        await status('members', { memberId: 'STAFF', name: 'Librarian', type: 'staff' }, admin.cookie, 200);
        await status('items', { type: 'magazine', itemId: 'MAG', title: 'Magazine', creator: 'Publisher', issueNumber: '1', publicationDate: 'December 2026' }, admin.cookie, 200);
        await status('borrow', { memberId: other.user.memberId, itemId: 'B01' }, member.cookie, 403);
        await status('borrow', { memberId: member.user.memberId, itemId: 'B01' }, member.cookie, 200);
        await status('borrow', { memberId: other.user.memberId, itemId: 'B01' }, other.cookie, 409);
        await status('return', { memberId: other.user.memberId, itemId: 'B01' }, other.cookie, 409);
        await status('borrow', { memberId: member.user.memberId, itemId: 'B02' }, member.cookie, 200);
        await status('borrow', { memberId: member.user.memberId, itemId: 'B03' }, member.cookie, 200);
        await status('borrow', { memberId: member.user.memberId, itemId: 'B04' }, member.cookie, 409);
        await status('return', { memberId: member.user.memberId, itemId: 'B01' }, member.cookie, 200);
        await status('borrow', { memberId: other.user.memberId, itemId: 'B01' }, other.cookie, 200);
        const race = await Promise.all([
            call('borrow', { memberId: member.user.memberId, itemId: 'B04' }, member.cookie),
            call('borrow', { memberId: other.user.memberId, itemId: 'B04' }, other.cookie)
        ]);
        assert.deepEqual(race.map(response => response.status).sort(), [200, 409], 'exactly one simultaneous borrow succeeds');
        const winner = race[0].status === 200 ? member : other;
        await status('return', { memberId: winner.user.memberId, itemId: 'B04' }, winner.cookie, 200);
        await stop(); await start();
        await status('session', undefined, member.cookie, 401);
        const again = await login('reader@example.com');
        const persisted = JSON.parse(await status('library', undefined, again.cookie, 200));
        assert.ok(persisted.items.some(item => item.itemId === 'X1'));
        assert.equal(persisted.members[0].borrowedItems.length, 2);
        assert.equal(again.user.memberId, member.user.memberId);
        const adminAgain = await login('admin@example.com');
        const restartedState = JSON.parse(await status('library', undefined, adminAgain.cookie, 200));
        assert.ok(restartedState.members.some(member => member.memberId === 'BULK2' && member.type === 'staff'));
        assert.ok(restartedState.members.some(member => member.memberId === staff.user.memberId && member.type === 'staff' && !member.requestedType));
        assert.ok(JSON.parse(await status('library', undefined, adminAgain.cookie, 200)).members.some(member => member.memberId === 'STAFF'));
        await login('legacy@example.com');
        const known = await status('forgot', { email: 'reader@example.com' }, null, 200);
        assert.equal(await status('forgot', { email: 'absent@example.com' }, null, 200), known);
        const reset = mailToken('reader@example.com', 'reset');
        await status('verify', { token: reset }, null, 401);
        await status('reset-password', { token: reset, password: 'new-password-456' }, null, 200);
        await status('reset-password', { token: reset, password: 'new-password-456' }, null, 400);
        await status('session', undefined, again.cookie, 401);
        await status('login', { email: 'reader@example.com', password: 'test-password-123' }, null, 401);
        const changed = await login('reader@example.com', 'new-password-456');
        await status('logout', {}, changed.cookie, 200);
        await status('session', undefined, changed.cookie, 401);
        await status('reset', {}, adminAgain.cookie, 200);
        const resetState = JSON.parse(await status('library', undefined, adminAgain.cookie, 200));
        assert.ok(!resetState.items.some(item => item.itemId === 'X1'));
        assert.ok(!resetState.members.some(member => member.memberId === 'STAFF'));
        assert.ok(resetState.members.some(member => member.memberId === again.user.memberId));
        assert.ok(resetState.members.every(member => member.borrowedItems.length === 0));
        for (let i = 0; i < 8; i++) await status('login', { email: 'limited@example.com', password: 'wrong-password' }, null, 401);
        const limited = await call('login', { email: 'limited@example.com', password: 'wrong-password' });
        assert.equal(limited.status, 429); assert.equal(limited.headers.get('retry-after'), '900');
        const saved = readFileSync(stateFile, 'utf8');
        assert.ok(!saved.includes('test-password-123') && !saved.includes('new-password-456') && !saved.includes(reset));
        const consoleRun = spawnSync('java', ['-cp', dir, 'com.library.Main'], { input: '8\n\n9\n', encoding: 'utf8' });
        assert.equal(consoleRun.status, 0, consoleRun.stderr);
        assert.ok(!consoleRun.stdout.includes('already exists') && !consoleRun.stdout.includes('already registered'));
        console.log('PASS: Java compilation, legacy migration, login without verification, token reuse, validation, roles, privacy, persistent items/members/loans, loan limits, reset, recovery, session invalidation, rate limiting, console reset.');
    } finally { await stop(); rmSync(dir, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });
