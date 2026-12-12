// Exercise the actual rendering and action handlers with a small DOM adapter.
// This is not a substitute for a browser layout/click-through test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

class Element {
    constructor() {
        this.value = ''; this.hidden = false; this.children = []; this.listeners = {};
        this.style = {}; this.checked = true;
        const classes = new Set();
        this.classList = { add: value => classes.add(value), remove: value => classes.delete(value) };
    }
    set innerHTML(value) { this.html = value; this.children = []; }
    get innerHTML() { return this.html ?? ''; }
    appendChild(child) { this.children.push(child); }
    add(option) { this.children.push(option); }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    querySelector() { return null; }
    reset() { this.resetCalled = true; }
}
const elements = new Map();
const get = id => { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); };
let nextState, lastRequest, fail = false, requestCount = 0;
const document = {
    getElementById: get,
    querySelectorAll: () => [],
    querySelector: selector => ({ value: selector.includes('memberType') ? 'student' : 'book' }),
    createElement: () => new Element(), body: new Element()
};
const context = vm.createContext({
    document, console, Option: function(text, value) { this.text = text; this.value = value; },
    setTimeout() {}, window: { addEventListener() {}, confirm: () => true },
    api: async (route, fields) => {
        lastRequest = { route, fields };
        requestCount++;
        if (fail) throw new Error('Save failed');
        return nextState;
    }
});
let apiSource = fs.readFileSync('frontend/api.js', 'utf8');
apiSource = apiSource.slice(apiSource.indexOf('export function escapeHtml')).replace('export function', 'function');
let source = fs.readFileSync('frontend/app.js', 'utf8')
    .replace(/^import .*;\r?\n/gm, '')
    .replace(/initializeAuth\(async[\s\S]*$/, '');
const registrationSource = fs.readFileSync('frontend/registration.js', 'utf8').replace('export function', 'function');
vm.runInContext(apiSource + '\n' + registrationSource + '\n' + source, context);
const malicious = '<img src=x onerror="alert(1)"> & \'quote\'';
nextState = {
    user: { email: 'reader@example.com', role: 'member', memberId: 'U1' },
    items: [{ itemId: 'B1', type: 'book', title: malicious, creator: malicious, isbn: malicious, pageCount: '12', isBorrowed: false }],
    members: [{ memberId: 'U1', name: malicious, type: 'student', borrowedItems: [] }]
};
context.state = nextState;
vm.runInContext('hydrate(state); updateUI();', context);
for (const id of ['catalog-grid', 'members-list-grid', 'dashboard-recent-items', 'dashboard-recent-members']) {
    const html = get(id).children.map(child => child.innerHTML).join('');
    assert.ok(!html.includes('<img'), `${id}: raw HTML escaped`);
    assert.ok(html.includes('&lt;img'), `${id}: original text preserved`);
}
assert.equal(get('btn-add-item-trigger').hidden, true);
assert.equal(get('btn-add-member-trigger').hidden, true);
assert.equal(get('btn-seed-data').hidden, true);
assert.equal(get('btn-action-borrow').hidden, true, 'members use catalog actions instead of admin member selectors');
assert.equal(get('nav-members-label').textContent, 'My membership');
assert.equal(get('member-loans-panel').hidden, false);
assert.equal(get('my-capacity').textContent, '0 of 3 borrowed');
assert.ok(get('select-borrow-item').children[0].text.includes('<img'), 'native Option receives literal text');
assert.equal(get('select-return-item').disabled, true);
nextState.user.role = 'admin';
vm.runInContext('hydrate(state); updateUI();', context);
assert.equal(get('btn-add-item-trigger').hidden, false);
assert.equal(get('btn-seed-data').hidden, false);
assert.equal(get('stat-borrowed-label').textContent, 'On loan', 'admin labels reset after a member session');
assert.equal(get('stat-members-label').textContent, 'Members');
get('input-item-id').value = 'B2'; get('input-item-title').value = 'New book';
get('input-item-creator').value = 'Author'; get('input-book-isbn').value = '123'; get('input-book-pages').value = '20';

(async () => {
    await get('form-add-item').listeners.submit({ preventDefault() {} });
    assert.equal(lastRequest.route, 'items'); assert.equal(lastRequest.fields.itemId, 'B2');
    assert.equal(get('form-add-item').resetCalled, true);
    const before = requestCount;
    await Promise.all([
        get('form-add-item').listeners.submit({ preventDefault() {} }),
        get('form-add-item').listeners.submit({ preventDefault() {} })
    ]);
    assert.equal(requestCount - before, 1, 'repeated submit sends a single request');
    assert.equal(vm.runInContext("myLibrary.items.has('B2')", context), false, 'only server response becomes local state');
    nextState.user.role = 'member';
    get('search-members-input').value = 'previous admin search';
    nextState.items[0].isBorrowed = true;
    nextState.members[0].borrowedItems = [];
    vm.runInContext('hydrate(state); updateUI();', context);
    assert.equal(get('search-members-input').value, '', 'hidden admin search does not hide own membership');
    assert.ok(get('catalog-grid').children[0].innerHTML.includes('disabled>Checked out'));
    nextState.members[0].borrowedItems = ['B1'];
    vm.runInContext('hydrate(state); updateUI();', context);
    assert.equal(get('my-capacity').textContent, '1 of 3 borrowed');
    assert.ok(get('my-loans-list').children[0].innerHTML.includes('Return item'));
    assert.ok(!get('my-loans-list').children[0].innerHTML.includes('<img'));
    assert.ok(get('catalog-grid').children[0].innerHTML.includes('quick-return'));
    // Refresh preserves valid selections and removes items no longer borrowed.
    get('select-return-member').value = 'U1';
    get('select-return-member').listeners.change();
    assert.equal(get('select-return-item').disabled, false);
    get('select-return-item').value = 'B1';
    vm.runInContext('updateUI()', context);
    assert.equal(get('select-return-item').disabled, false);
    assert.equal(get('select-return-item').value, 'B1');
    nextState.members[0].borrowedItems = [];
    vm.runInContext('hydrate(state); updateUI()', context);
    assert.equal(get('select-return-item').disabled, true);
    assert.equal(get('select-return-item').value, '');
    nextState.members[0].requestedType = 'staff';
    nextState.user.role = 'admin';
    vm.runInContext('hydrate(state); updateUI()', context);
    assert.ok(get('members-list-grid').children[0].innerHTML.includes('approve-staff'));
    nextState.user.role = 'member';
    nextState.members[0].borrowedItems = ['B1'];
    vm.runInContext('hydrate(state); updateUI()', context);
    assert.ok(!get('members-list-grid').children[0].innerHTML.includes('approve-staff'));
    const batch = vm.runInContext("parseMemberBatch('S1 | Alice | Student\\nT1 | Sarah | Staff')", context);
    assert.equal(batch.count, '2'); assert.equal(batch['1.type'], 'staff');
    assert.throws(() => vm.runInContext("parseMemberBatch('S1 | Alice | student\\nS1 | Bob | staff')", context), /duplicate/);
    assert.throws(() => vm.runInContext("parseMemberBatch('bad row')", context), /Row 1/);
    get('input-bulk-members').value = 'S1 | Alice | student\nT1 | Sarah | staff';
    await get('form-bulk-members').listeners.submit({ preventDefault() {} });
    assert.equal(lastRequest.route, 'members/bulk'); assert.equal(lastRequest.fields.count, '2');
    fail = true;
    const result = await vm.runInContext("myLibrary.borrowItem('U1', 'B1')", context);
    assert.equal(result, false);
    assert.equal(vm.runInContext("myLibrary.members.get('U1').borrowedItems.length", context), 1, 'failed mutations do not corrupt local loans');
    console.log('PASS: HTML escaping, role visibility, staff approval controls, bulk registration, duplicate submission prevention, preserved/invalid loan selections, failed mutation handling.');
})().catch(error => { console.error(error); process.exitCode = 1; });
