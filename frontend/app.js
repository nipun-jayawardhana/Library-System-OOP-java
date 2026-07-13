// ==========================================
// 1. OOP Core Domain Classes (Mirroring Java)
// ==========================================

class LibraryItem {
    constructor(itemId, title, creator) {
        if (this.constructor === LibraryItem) {
            throw new TypeError("Cannot instantiate abstract class LibraryItem directly.");
        }
        this._itemId = itemId;
        this._title = title;
        this._creator = creator;
        this._isBorrowed = false;
    }

    // Encapsulated getters
    get itemId() { return this._itemId; }
    get title() { return this._title; }
    get creator() { return this._creator; }
    get isBorrowed() { return this._isBorrowed; }

    borrowItem() {
        if (!this._isBorrowed) {
            this._isBorrowed = true;
            return true;
        }
        return false;
    }

    returnItem() {
        if (this._isBorrowed) {
            this._isBorrowed = false;
            return true;
        }
        return false;
    }

    // Abstract-like method to be overridden
    getDetails() {
        throw new Error("Method 'getDetails()' must be implemented.");
    }
}

class Book extends LibraryItem {
    constructor(itemId, title, author, isbn, pageCount) {
        super(itemId, title, author);
        this._isbn = isbn;
        this._pageCount = pageCount;
    }

    get isbn() { return this._isbn; }
    get pageCount() { return this._pageCount; }

    getDetails() {
        return `Type: Book | ID: ${this.itemId} | Title: ${this.title} | Author: ${this.creator} | ISBN: ${this.isbn} | Pages: ${this.pageCount}`;
    }
}

class Magazine extends LibraryItem {
    constructor(itemId, title, publisher, issueNumber, publicationDate) {
        super(itemId, title, publisher);
        this._issueNumber = issueNumber;
        this._publicationDate = publicationDate;
    }

    get issueNumber() { return this._issueNumber; }
    get publicationDate() { return this._publicationDate; }

    getDetails() {
        return `Type: Magazine | ID: ${this.itemId} | Title: ${this.title} | Publisher: ${this.creator} | Issue: ${this.issueNumber} | Date: ${this.publicationDate}`;
    }
}

class Member {
    constructor(memberId, name) {
        if (this.constructor === Member) {
            throw new TypeError("Cannot instantiate abstract class Member directly.");
        }
        this._memberId = memberId;
        this._name = name;
        this._borrowedItems = [];
    }

    get memberId() { return this._memberId; }
    get name() { return this._name; }
    get borrowedItems() { return [...this._borrowedItems]; } // return copy

    getMaxBorrowLimit() {
        throw new Error("Method 'getMaxBorrowLimit()' must be implemented.");
    }

    getMemberType() {
        throw new Error("Method 'getMemberType()' must be implemented.");
    }

    borrowItem(item) {
        if (this._borrowedItems.length >= this.getMaxBorrowLimit()) {
            showNotification(`Borrow limit reached for ${this.name} (${this.getMaxBorrowLimit()} items).`, 'error');
            return false;
        }
        if (item.isBorrowed) {
            showNotification(`Item "${item.title}" is already borrowed.`, 'error');
            return false;
        }
        if (item.borrowItem()) {
            this._borrowedItems.push(item);
            return true;
        }
        return false;
    }

    returnItem(item) {
        const index = this._borrowedItems.findIndex(i => i.itemId === item.itemId);
        if (index !== -1) {
            if (item.returnItem()) {
                this._borrowedItems.splice(index, 1);
                return true;
            }
        }
        return false;
    }
}

class StudentMember extends Member {
    getMaxBorrowLimit() { return 3; }
    getMemberType() { return "Student"; }
}

class StaffMember extends Member {
    getMaxBorrowLimit() { return 10; }
    getMemberType() { return "Staff"; }
}

class Library {
    constructor() {
        this.items = new Map();
        this.members = new Map();
    }

    addItem(item) {
        if (this.items.has(item.itemId)) {
            showNotification(`Error: Item ID already exists: ${item.itemId}`, 'error');
            return false;
        }
        this.items.set(item.itemId, item);
        showNotification(`Successfully added: "${item.title}"`, 'success');
        return true;
    }

    registerMember(member) {
        if (this.members.has(member.memberId)) {
            showNotification(`Error: Member ID already exists: ${member.memberId}`, 'error');
            return false;
        }
        this.members.set(member.memberId, member);
        showNotification(`Successfully registered member: ${member.name}`, 'success');
        return true;
    }

    borrowItem(memberId, itemId) {
        const member = this.members.get(memberId);
        if (!member) {
            showNotification("Error: Member not found.", "error");
            return false;
        }
        const item = this.items.get(itemId);
        if (!item) {
            showNotification("Error: Item not found in catalog.", "error");
            return false;
        }

        if (member.borrowItem(item)) {
            showNotification(`${member.name} borrowed "${item.title}" successfully!`, 'success');
            return true;
        }
        return false;
    }

    returnItem(memberId, itemId) {
        const member = this.members.get(memberId);
        if (!member) {
            showNotification("Error: Member not found.", "error");
            return false;
        }
        const item = this.items.get(itemId);
        if (!item) {
            showNotification("Error: Item not found in catalog.", "error");
            return false;
        }

        if (member.returnItem(item)) {
            showNotification(`Successfully returned: "${item.title}" from ${member.name}`, 'success');
            return true;
        } else {
            showNotification("Error: This item was not borrowed by this member.", "error");
            return false;
        }
    }

    searchItems(query) {
        const results = [];
        const lowerQuery = query.toLowerCase();
        for (const item of this.items.values()) {
            if (item.title.toLowerCase().includes(lowerQuery) || 
                item.creator.toLowerCase().includes(lowerQuery) ||
                item.itemId.toLowerCase().includes(lowerQuery)) {
                results.push(item);
            }
        }
        return results;
    }
}

// Instantiate Global Database
const myLibrary = new Library();

// ==========================================
// 2. Interactive DOM Rendering & State Link
// ==========================================

// Views management
const views = {
    dashboard: document.getElementById('view-dashboard'),
    catalog: document.getElementById('view-catalog'),
    members: document.getElementById('view-members')
};

const navLinks = {
    dashboard: document.getElementById('nav-dash-link'),
    catalog: document.getElementById('nav-catalog-link'),
    members: document.getElementById('nav-members-link')
};

function navigateTo(viewId) {
    // Toggle active section
    Object.keys(views).forEach(k => {
        if (k === viewId) {
            views[k].classList.add('active');
            navLinks[k].classList.add('active');
        } else {
            views[k].classList.remove('active');
            navLinks[k].classList.remove('active');
        }
    });

    // Update page title header
    const titles = {
        dashboard: "Dashboard Overview",
        catalog: "Catalog Catalog",
        members: "Members Directory"
    };
    document.getElementById('page-title').textContent = titles[viewId] || "Library System";
    
    // Auto-update rendering on navigations
    updateUI();
}

// Attach Nav Links
Object.keys(navLinks).forEach(viewId => {
    navLinks[viewId].addEventListener('click', (e) => {
        e.preventDefault();
        navigateTo(viewId);
    });
});
document.getElementById('link-more-items').addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo('catalog');
});
document.getElementById('link-more-members').addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo('members');
});

// Seed Data helper
function seedData() {
    // Clear first to prevent duplicates
    myLibrary.items.clear();
    myLibrary.members.clear();

    // Books
    myLibrary.addItem(new Book("B01", "Effective Java", "Joshua Bloch", "978-0134685991", 412));
    myLibrary.addItem(new Book("B02", "Clean Code", "Robert C. Martin", "978-0132350884", 464));
    myLibrary.addItem(new Book("B03", "Design Patterns", "Erich Gamma", "978-0201633610", 395));
    myLibrary.addItem(new Book("B04", "Head First Java", "Kathy Sierra", "978-1492037255", 720));

    // Magazines
    myLibrary.addItem(new Magazine("M01", "Wired Magazine", "Condé Nast", 342, "June 2026"));
    myLibrary.addItem(new Magazine("M02", "National Geographic", "Disney Publishing", 1089, "May 2026"));

    // Members
    myLibrary.addItem(new Book("B05", "The Pragmatic Programmer", "Andy Hunt", "978-0135957059", 352));
    const student1 = new StudentMember("S01", "Alice Smith");
    const student2 = new StudentMember("S02", "Bob Johnson");
    const staff1 = new StaffMember("T01", "Dr. Sarah Conner");

    myLibrary.registerMember(student1);
    myLibrary.registerMember(student2);
    myLibrary.registerMember(staff1);

    // Initial Borrows
    student1.borrowItem(myLibrary.items.get("B02")); // Alice borrows Clean Code
    staff1.borrowItem(myLibrary.items.get("M01")); // Dr. Sarah borrows Wired

    updateUI();
}

// Add event listener to seed data button
document.getElementById('btn-seed-data').addEventListener('click', () => {
    seedData();
    showNotification("Demo environment populated with default mock books, magazines and members!", "success");
});

// Update Statistics & Elements
function updateUI() {
    const allItems = Array.from(myLibrary.items.values());
    const allMembers = Array.from(myLibrary.members.values());

    const borrowedCount = allItems.filter(i => i.isBorrowed).length;

    // Stat Values
    document.getElementById('stat-total-items').textContent = allItems.length;
    document.getElementById('stat-borrowed-items').textContent = borrowedCount;
    document.getElementById('stat-active-members').textContent = allMembers.length;

    // Render lists
    renderRecentItems(allItems);
    renderRecentMembers(allMembers);
    renderCatalogGrid();
    renderMembersGrid();
    populateFormDropdowns();
}

// Dashboard recent panels
function renderRecentItems(items) {
    const container = document.getElementById('dashboard-recent-items');
    container.innerHTML = '';
    
    if (items.length === 0) {
        container.innerHTML = '<p class="empty-state">No items added yet.</p>';
        return;
    }

    // Show top 4 newest items
    const recent = items.slice(-4).reverse();
    recent.forEach(item => {
        const div = document.createElement('div');
        div.className = 'compact-item';
        div.innerHTML = `
            <div class="compact-meta">
                <span class="compact-title">${item.title}</span>
                <span class="compact-subtitle">${item.creator} (${item instanceof Book ? 'Book' : 'Magazine'})</span>
            </div>
            <span class="badge ${item.isBorrowed ? 'badge-magazine' : 'badge-book'}">${item.isBorrowed ? 'Borrowed' : 'Available'}</span>
        `;
        container.appendChild(div);
    });
}

function renderRecentMembers(members) {
    const container = document.getElementById('dashboard-recent-members');
    container.innerHTML = '';
    
    if (members.length === 0) {
        container.innerHTML = '<p class="empty-state">No members registered yet.</p>';
        return;
    }

    const recent = members.slice(-4).reverse();
    recent.forEach(member => {
        const div = document.createElement('div');
        div.className = 'compact-item';
        div.innerHTML = `
            <div class="compact-meta">
                <span class="compact-title">${member.name}</span>
                <span class="compact-subtitle">ID: ${member.memberId} | Limit: ${member.getMaxBorrowLimit()}</span>
            </div>
            <span class="member-type-badge ${member instanceof StudentMember ? 'type-student' : 'type-staff'}">${member.getMemberType()}</span>
        `;
        container.appendChild(div);
    });
}

// Catalog lists with filters and search
let currentFilter = 'all';
const searchInput = document.getElementById('search-catalog-input');

searchInput.addEventListener('input', () => renderCatalogGrid());

document.querySelectorAll('.btn-filter').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.btn-filter').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        currentFilter = e.target.getAttribute('data-filter');
        renderCatalogGrid();
    });
});

function renderCatalogGrid() {
    const grid = document.getElementById('catalog-grid');
    grid.innerHTML = '';

    const query = searchInput.value;
    let items = myLibrary.searchItems(query);

    // Apply Filter
    if (currentFilter === 'book') {
        items = items.filter(i => i instanceof Book);
    } else if (currentFilter === 'magazine') {
        items = items.filter(i => i instanceof Magazine);
    } else if (currentFilter === 'borrowed') {
        items = items.filter(i => i.isBorrowed);
    }

    if (items.length === 0) {
        grid.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 3rem;">
                <p class="empty-state">No library items match current query/filters.</p>
            </div>
        `;
        return;
    }

    items.forEach(item => {
        const isBook = item instanceof Book;
        const card = document.createElement('div');
        card.className = `item-card ${isBook ? 'type-book' : 'type-magazine'}`;
        
        const extraInfo = isBook 
            ? `<span>ISBN: ${item.isbn}</span><span>Pages: ${item.pageCount}</span>` 
            : `<span>Issue #: ${item.issueNumber}</span><span>Published: ${item.publicationDate}</span>`;

        card.innerHTML = `
            <div class="item-badge-row">
                <span class="badge ${isBook ? 'badge-book' : 'badge-magazine'}">${isBook ? 'Book' : 'Magazine'}</span>
                <span class="badge-status ${item.isBorrowed ? 'status-borrowed' : 'status-available'}">
                    <span class="status-dot"></span>
                    ${item.isBorrowed ? 'Borrowed' : 'Available'}
                </span>
            </div>
            <div class="item-main-details">
                <h3>${item.title}</h3>
                <p class="item-author">${isBook ? 'By' : 'Pub:'} ${item.creator}</p>
                <div class="item-extra-info">
                    <span>ID: ${item.itemId}</span>
                    ${extraInfo}
                </div>
            </div>
            <div class="item-card-actions">
                ${item.isBorrowed 
                    ? `<button class="btn btn-secondary btn-block quick-return" data-id="${item.itemId}">Return</button>`
                    : `<button class="btn btn-primary btn-block quick-borrow" data-id="${item.itemId}">Borrow</button>`
                }
            </div>
        `;

        // Bind quick actions
        card.querySelector('.quick-return')?.addEventListener('click', () => triggerQuickReturn(item.itemId));
        card.querySelector('.quick-borrow')?.addEventListener('click', () => triggerQuickBorrow(item.itemId));

        grid.appendChild(card);
    });
}

// Members Directory
const searchMembersInput = document.getElementById('search-members-input');
searchMembersInput.addEventListener('input', () => renderMembersGrid());

function renderMembersGrid() {
    const grid = document.getElementById('members-list-grid');
    grid.innerHTML = '';

    const query = searchMembersInput.value.toLowerCase();
    const members = Array.from(myLibrary.members.values()).filter(m => 
        m.name.toLowerCase().includes(query) || m.memberId.toLowerCase().includes(query)
    );

    if (members.length === 0) {
        grid.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 3rem;">
                <p class="empty-state">No members matched the search terms.</p>
            </div>
        `;
        return;
    }

    members.forEach(member => {
        const isStudent = member instanceof StudentMember;
        const limit = member.getMaxBorrowLimit();
        const borrowedCount = member.borrowedItems.length;
        const progressPercent = Math.min((borrowedCount / limit) * 100, 100);
        const limitReached = borrowedCount >= limit;

        const card = document.createElement('div');
        card.className = 'member-card';

        // Initial letters of name for Avatar icon
        const initials = member.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

        // Render list of borrowed items
        let itemsListHtml = '<p class="empty-state" style="padding:0.5rem 0; font-size:0.75rem; text-align:left;">No items checked out.</p>';
        if (borrowedCount > 0) {
            itemsListHtml = `
                <ul>
                    ${member.borrowedItems.map(item => `
                        <li>
                            <span>${item.title}</span>
                            <span class="item-id">${item.itemId}</span>
                        </li>
                    `).join('')}
                </ul>
            `;
        }

        card.innerHTML = `
            <div class="member-header">
                <div class="member-avatar">${initials}</div>
                <span class="member-type-badge ${isStudent ? 'type-student' : 'type-staff'}">${member.getMemberType()}</span>
            </div>
            <div>
                <h3>${member.name}</h3>
                <span class="member-id">Member ID: ${member.memberId}</span>
            </div>
            <div class="borrow-progress-section">
                <div class="progress-header">
                    <span>Borrowing capacity</span>
                    <span>${borrowedCount} / ${limit}</span>
                </div>
                <div class="progress-bar-container">
                    <div class="progress-bar ${limitReached ? 'limit-reached' : ''}" style="width: ${progressPercent}%"></div>
                </div>
            </div>
            <div class="member-borrowed-list">
                <h4>Borrowed Catalog Items</h4>
                ${itemsListHtml}
            </div>
        `;

        grid.appendChild(card);
    });
}

// Populate Modals Dropdowns
function populateFormDropdowns() {
    const borrowMemberSelect = document.getElementById('select-borrow-member');
    const borrowItemSelect = document.getElementById('select-borrow-item');
    const returnMemberSelect = document.getElementById('select-return-member');

    // Members dropdowns
    const membersList = Array.from(myLibrary.members.values());
    
    // Reset but keep first option
    borrowMemberSelect.innerHTML = '<option value="">-- Choose Member --</option>';
    returnMemberSelect.innerHTML = '<option value="">-- Choose Member --</option>';
    
    membersList.forEach(m => {
        const optionText = `${m.name} (${m.memberId} - ${m.getMemberType()})`;
        borrowMemberSelect.add(new Option(optionText, m.memberId));
        returnMemberSelect.add(new Option(optionText, m.memberId));
    });

    // Available Items dropdown (for borrowing)
    const availableItems = Array.from(myLibrary.items.values()).filter(i => !i.isBorrowed);
    borrowItemSelect.innerHTML = '<option value="">-- Choose Item --</option>';
    availableItems.forEach(item => {
        const typeStr = item instanceof Book ? 'Book' : 'Magazine';
        borrowItemSelect.add(new Option(`${item.title} [ID: ${item.itemId}] (${typeStr})`, item.itemId));
    });
}

// ==========================================
// 3. Transactions & Actions Handlers
// ==========================================

// When member changes in return modal, populate their specific borrowed items
const returnMemberSelect = document.getElementById('select-return-member');
const returnItemSelect = document.getElementById('select-return-item');

returnMemberSelect.addEventListener('change', () => {
    const memberId = returnMemberSelect.value;
    returnItemSelect.innerHTML = '';
    
    if (!memberId) {
        returnItemSelect.add(new Option('-- Choose Member First --', ''));
        returnItemSelect.disabled = true;
        return;
    }

    const member = myLibrary.members.get(memberId);
    if (!member || member.borrowedItems.length === 0) {
        returnItemSelect.add(new Option('-- No Borrowed Items --', ''));
        returnItemSelect.disabled = true;
        return;
    }

    returnItemSelect.disabled = false;
    returnItemSelect.add(new Option('-- Select Item to Return --', ''));
    member.borrowedItems.forEach(item => {
        returnItemSelect.add(new Option(item.title, item.itemId));
    });
});

// Quick card actions
function triggerQuickBorrow(itemId) {
    openModal(modalBorrow);
    document.getElementById('select-borrow-item').value = itemId;
}

function triggerQuickReturn(itemId) {
    // Find who borrowed it
    let borrowingMember = null;
    for (const member of myLibrary.members.values()) {
        if (member.borrowedItems.some(item => item.itemId === itemId)) {
            borrowingMember = member;
            break;
        }
    }
    
    if (borrowingMember) {
        openModal(modalReturn);
        document.getElementById('select-return-member').value = borrowingMember.memberId;
        
        // Trigger select event manually to populate items list
        const event = new Event('change');
        document.getElementById('select-return-member').dispatchEvent(event);
        
        document.getElementById('select-return-item').value = itemId;
    } else {
        // Fallback fallback return
        const item = myLibrary.items.get(itemId);
        if (item) {
            item.returnItem();
            updateUI();
            showNotification(`Item "${item.title}" status reset to available.`, 'success');
        }
    }
}

// ==========================================
// 4. Modal Overlays & Form Management
// ==========================================

const modalAddItem = document.getElementById('modal-add-item');
const modalAddMember = document.getElementById('modal-add-member');
const modalBorrow = document.getElementById('modal-borrow');
const modalReturn = document.getElementById('modal-return');

// Open/Close triggers
function openModal(modalEl) {
    modalEl.classList.add('active');
}

function closeModal(modalEl) {
    modalEl.classList.remove('active');
}

// Trigger buttons
document.getElementById('btn-add-item-trigger').addEventListener('click', () => openModal(modalAddItem));
document.getElementById('btn-add-member-trigger').addEventListener('click', () => openModal(modalAddMember));
document.getElementById('btn-action-borrow').addEventListener('click', () => openModal(modalBorrow));
document.getElementById('btn-action-return').addEventListener('click', () => openModal(modalReturn));

// Close buttons
document.getElementById('btn-close-item-modal').addEventListener('click', () => closeModal(modalAddItem));
document.getElementById('btn-cancel-item-modal').addEventListener('click', () => closeModal(modalAddItem));

document.getElementById('btn-close-member-modal').addEventListener('click', () => closeModal(modalAddMember));
document.getElementById('btn-cancel-member-modal').addEventListener('click', () => closeModal(modalAddMember));

document.getElementById('btn-close-borrow-modal').addEventListener('click', () => closeModal(modalBorrow));
document.getElementById('btn-cancel-borrow-modal').addEventListener('click', () => closeModal(modalBorrow));

document.getElementById('btn-close-return-modal').addEventListener('click', () => closeModal(modalReturn));
document.getElementById('btn-cancel-return-modal').addEventListener('click', () => closeModal(modalReturn));

// Toggle form fields (Book vs Magazine radio logic)
const radBook = document.getElementById('type-book');
const radMag = document.getElementById('type-magazine');
const sectBook = document.getElementById('section-book-fields');
const sectMag = document.getElementById('section-magazine-fields');
const lblCreator = document.getElementById('lbl-creator');
const inputCreator = document.getElementById('input-item-creator');

function toggleAddItemFields() {
    if (radBook.checked) {
        sectBook.classList.remove('hidden');
        sectMag.classList.add('hidden');
        lblCreator.textContent = "Author";
        inputCreator.placeholder = "e.g. Joshua Bloch";
        
        document.getElementById('input-book-isbn').required = true;
        document.getElementById('input-book-pages').required = true;
        document.getElementById('input-mag-issue').required = false;
        document.getElementById('input-mag-date').required = false;
    } else {
        sectBook.classList.add('hidden');
        sectMag.classList.remove('hidden');
        lblCreator.textContent = "Publisher";
        inputCreator.placeholder = "e.g. Condé Nast";
        
        document.getElementById('input-book-isbn').required = false;
        document.getElementById('input-book-pages').required = false;
        document.getElementById('input-mag-issue').required = true;
        document.getElementById('input-mag-date').required = true;
    }
}

radBook.addEventListener('change', toggleAddItemFields);
radMag.addEventListener('change', toggleAddItemFields);
toggleAddItemFields(); // initial call

// Submit Form: Add Item
document.getElementById('form-add-item').addEventListener('submit', (e) => {
    e.preventDefault();
    const itemId = document.getElementById('input-item-id').value.trim();
    const title = document.getElementById('input-item-title').value.trim();
    const creator = document.getElementById('input-item-creator').value.trim();
    const type = document.querySelector('input[name="itemType"]:checked').value;

    let newItem;
    if (type === 'book') {
        const isbn = document.getElementById('input-book-isbn').value.trim();
        const pages = parseInt(document.getElementById('input-book-pages').value, 10);
        newItem = new Book(itemId, title, creator, isbn, pages);
    } else {
        const issue = parseInt(document.getElementById('input-mag-issue').value, 10);
        const date = document.getElementById('input-mag-date').value.trim();
        newItem = new Magazine(itemId, title, creator, issue, date);
    }

    if (myLibrary.addItem(newItem)) {
        document.getElementById('form-add-item').reset();
        toggleAddItemFields();
        closeModal(modalAddItem);
        updateUI();
    }
});

// Submit Form: Register Member
document.getElementById('form-add-member').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = document.getElementById('input-member-id').value.trim();
    const name = document.getElementById('input-member-name').value.trim();
    const type = document.querySelector('input[name="memberType"]:checked').value;

    let newMember;
    if (type === 'student') {
        newMember = new StudentMember(id, name);
    } else {
        newMember = new StaffMember(id, name);
    }

    if (myLibrary.registerMember(newMember)) {
        document.getElementById('form-add-member').reset();
        closeModal(modalAddMember);
        updateUI();
    }
});

// Submit Form: Borrow Item
document.getElementById('form-borrow').addEventListener('submit', (e) => {
    e.preventDefault();
    const memberId = document.getElementById('select-borrow-member').value;
    const itemId = document.getElementById('select-borrow-item').value;

    if (myLibrary.borrowItem(memberId, itemId)) {
        document.getElementById('form-borrow').reset();
        closeModal(modalBorrow);
        updateUI();
    }
});

// Submit Form: Return Item
document.getElementById('form-return').addEventListener('submit', (e) => {
    e.preventDefault();
    const memberId = document.getElementById('select-return-member').value;
    const itemId = document.getElementById('select-return-item').value;

    if (myLibrary.returnItem(memberId, itemId)) {
        document.getElementById('form-return').reset();
        closeModal(modalReturn);
        updateUI();
    }
});

// ==========================================
// 5. Toast Notifications Helper (Self-Contained Styling)
// ==========================================
function showNotification(message, type = 'info') {
    // Find or create toast container
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        Object.assign(container.style, {
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: '9999',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
        });
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;

    // Theme values
    const colors = {
        success: { border: '#10b981', bg: '#10b9811c' },
        error: { border: '#ef4444', bg: '#ef44441c' },
        info: { border: '#3b82f6', bg: '#3b82f61c' }
    };
    const activeColor = colors[type] || colors.info;

    Object.assign(toast.style, {
        padding: '12px 18px',
        backgroundColor: '#1e293b',
        borderLeft: `4px solid ${activeColor.border}`,
        borderRadius: '6px',
        color: '#f8fafc',
        fontSize: '0.85rem',
        fontWeight: '600',
        boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3)',
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        opacity: '0',
        transform: 'translateX(50px)'
    });

    container.appendChild(toast);

    // Animate in
    setTimeout(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateX(0)';
    }, 10);

    // Remove toast after delay
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(-10px)';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

// Initialise System
seedData();
navigateTo('dashboard');
updateUI();
